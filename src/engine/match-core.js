// Core of the live 7-a-side match engine: setup, time, active player
// selection, player movement integration, ratings and match summaries.
// Actions, AI and ball physics live in sibling mixins (see match.js).

import { mulberry32, hashSeed } from './rng.js';
import { getPreset } from '../data/gameplay.js';
import {
  FIELD, BASE_X, clamp, dist2, normalizeInput, makeRuntimePlayer, makeTeamStats, round1,
} from './match-helpers.js';
import { staminaDrainMul, goalRatingWeight, assistRatingWeight } from './trait-effects.js';

const KICKOFF_PROGRESS = { GK: 0.03, DEF: 0.27, MID: 0.42, FWD: 0.455 };
// Goal replay: a rolling ~4 s snapshot buffer sampled at 30 Hz, trimmed to the
// last 3 s before the goal and played back in slow motion after the celebration.
const REPLAY_RATE = 1 / 30;
const REPLAY_KEEP = 4.2;
const REPLAY_CLIP = 3.0;
const REPLAY_PLAY = 3.7;
const REPLAY_MIN_FRAMES = 12;

export class MatchCore {
  constructor(config) {
    this.config = config;
    this.userTeam = config.userTeam;
    this.oppTeam = config.oppTeam;
    this.minutes = config.minutes ?? 4;
    this.totalSeconds = this.minutes * 60;
    this.difficultyId = config.difficultyId ?? 'pro';
    this.diff = config.difficulty ?? {
      id: 'pro', aiSpeed: 1, aiReaction: 1, aiAccuracy: 1, aiPress: 1, userAssist: 1,
    };
    this.preset = getPreset(config.preset);
    this.userControl = config.userControl ?? 'team'; // 'team' | 'pro' | 'ai' | 'gk'
    this.userIsHome = config.userIsHome !== false;
    this.rivalryName = config.rivalryName ?? null;
    this.seed = config.seed ?? 1;
    this.rng = mulberry32(hashSeed(`match-${config.userTeam.clubId}-${config.oppTeam.clubId}-${this.seed}`));

    this.events = [];
    this.time = 0;
    this.elapsed = 0;
    this.half = 1;
    this.halfDone = false;
    this.phase = 'play'; // play | goal | halftime | fulltime
    this.goalTimer = 0;
    this.celebration = null;
    this.lastGoal = null;
    this.replayBuffer = [];
    this.replayAcc = 0;
    this.lastReplay = null;
    this.replayTimer = 0;
    this.kickoffTeam = 0;
    this.secondHalfKickoffTeam = 1;
    this.activeId = null;
    this.userCharge = 0;
    this.userShootArmed = false;
    this.userShotType = 'normal';
    this.manualSwitchTimer = 0;
    this.callCooldown = 0;
    this.forcePass = null;
    this.setPiece = null;
    this.cards = [];
    this.foulCooldown = 0;
    this.blockSeq = null;
    this.wallBlockSeq = null;
    this.lastSentOff = null;
    this.lastCompletedPass = null;
    this.teamInPossession = null;
    this.onTargetSeq = null;
    this.postSeq = null;
    this.assignments = [{ pressers: new Set() }, { pressers: new Set() }];

    this.ball = {
      x: 0, y: FIELD.ballR, z: 0, vx: 0, vy: 0, vz: 0,
      owner: null, inPass: false, passTeam: null, passTargetId: null, passFromId: null,
      passKind: null, passTargetX: 0, passTargetZ: 0, isShot: false, shotBy: null, shotTeam: null, shotSeq: 0,
      shotRange: 0, assistCandidate: null, lastTouchTeam: null, lastTouchId: null,
      pickupLockId: null, pickupLockUntil: 0, lastSavedSeq: null, curve: 0,
      // Extra ball spin for drawn free kicks: a late second curve (knuckleball)
      // and a late downward dip (knuckleball dip), both timed from the strike.
      curveLate: 0, curveLateAt: 0, dip: 0, dipAt: 0, flightT: 0, knuckle: false,
      // Set-piece shot markers: a direct free kick or penalty goal is credited
      // to the taker and tracked for career titles.
      setPieceType: null, setPieceBy: null, setPieceWall: null,
    };

    this.teams = [config.userTeam, config.oppTeam].map((cfg, index) => {
      const attackDir = index === 0 ? 1 : -1;
      const team = {
        ...cfg,
        index,
        attackDir,
        score: 0,
        stats: makeTeamStats(),
        counterTimer: 0,
        players: [],
        outfield: [],
        gk: null,
      };
      cfg.players.forEach((src, i) => {
        const slot = src.slot ?? (src.role === 'GK' ? 0 : (src.role === 'DEF' ? i % 2 : i % 2));
        const p = makeRuntimePlayer(src, team, index, attackDir, slot);
        team.players.push(p);
        if (p.role === 'GK') team.gk = p; else team.outfield.push(p);
      });
      return team;
    });

    this.players = [...this.teams[0].players, ...this.teams[1].players];
    this.playersById = Object.fromEntries(this.players.map((p) => [p.id, p]));
    this.proPlayer = this.players.find((p) => p.teamIndex === 0 && p.isPro) ?? null;
    if (this.userControl === 'pro' && !this.proPlayer) this.userControl = 'team';
    if (this.userControl === 'gk' && !this.teams[0].gk) this.userControl = 'team';
    // Goalkeeper mode: the user's keeper is your character, not the first forward.
    if (this.userControl === 'gk') {
      for (const p of this.teams[0].players) p.userStar = false;
      if (this.teams[0].gk) this.teams[0].gk.userKeeper = true;
    }
    // Exactly one "your character" per match: the career pro, the keeper in
    // Goalkeeper mode, or the first forward in the other live modes.
    for (const p of this.players) p.userChar = !!(p.isPro || p.userKeeper || (p.userStar && !this.proPlayer));
    // A Heartbeat character lifts every team-mate on his team.
    if (this.teams[0].players.some((p) => p.userChar && p.personality === 'heartbeat')) {
      for (const p of this.teams[0].outfield) {
        if (p.userChar) continue;
        for (const k of Object.keys(p.attrs)) p.attrs[k] = clamp(p.attrs[k] + 2, 25, 97);
      }
    }

    this.resetKickoff(0, true);
  }

  emit(ev) {
    this.events.push(ev);
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  getPossTeam() {
    const b = this.ball;
    if (b.owner) return b.owner.teamIndex;
    if (b.inPass && b.passTeam !== null && b.passTeam !== undefined) return b.passTeam;
    return null;
  }

  getMinute() {
    return Math.min(90, Math.floor((this.elapsed / this.totalSeconds) * 90));
  }

  activePlayer() {
    return this.activeId ? this.playersById[this.activeId] ?? null : null;
  }

  markActiveFlags() {
    for (const p of this.players) p.isActive = p.id === this.activeId;
  }

  updateActiveSelection(force = false) {
    if (this.userControl === 'ai' || !this.teams[0]) {
      if (this.activeId !== null) { this.activeId = null; this.userCharge = 0; this.userShootArmed = false; }
      this.markActiveFlags();
      return;
    }
    if (this.userControl === 'gk' && this.teams[0].gk) {
      const gk = this.teams[0].gk;
      if (this.activeId !== gk.id) { this.activeId = gk.id; this.userCharge = 0; this.userShootArmed = false; }
      this.markActiveFlags();
      return;
    }
    if (this.userControl === 'pro' && this.proPlayer && !this.proPlayer.sentOff) {
      if (this.activeId !== this.proPlayer.id) { this.activeId = this.proPlayer.id; this.userCharge = 0; this.userShootArmed = false; }
      this.markActiveFlags();
      return;
    }
    // A free kick or penalty for your team locks the cursor on the taker.
    const lockedSp = this.setPiece;
    if (lockedSp && lockedSp.team === 0 && (lockedSp.type === 'freekick' || lockedSp.type === 'penalty')) {
      const taker = this.playersById[lockedSp.takerId];
      if (taker && !taker.sentOff) {
        if (this.activeId !== taker.id) {
          this.activeId = taker.id; this.userCharge = 0; this.userShootArmed = false; this.forcePass = null;
        }
        this.markActiveFlags();
        return;
      }
    }
    const t = this.teams[0];
    const outfield = t.outfield;
    const b = this.ball;
    let next = null;
    if (b.owner && b.owner.teamIndex === 0 && b.owner.role !== 'GK' && !b.owner.sentOff) {
      next = b.owner;
      this.manualSwitchTimer = 0;
    } else if (b.inPass && b.passTeam === 0 && b.passTargetId) {
      const tgt = this.playersById[b.passTargetId];
      if (tgt && tgt.teamIndex === 0 && !tgt.sentOff) { next = tgt.role === 'GK' ? null : tgt; this.manualSwitchTimer = 0; }
    }
    if (!next) {
      let nearest = null;
      let nearestD = Infinity;
      const px = b.x + b.vx * 0.15;
      const pz = b.z + b.vz * 0.15;
      for (const p of outfield) {
        const d = dist2(p.x, p.z, px, pz);
        if (d < nearestD) { nearestD = d; nearest = p; }
      }
      const cur = this.activePlayer();
      if (!force && this.manualSwitchTimer > 0 && cur && cur.teamIndex === 0 && cur.role !== 'GK') {
        next = cur;
      } else if (!force && cur && cur.teamIndex === 0 && cur.role !== 'GK' && (cur.lungeTimer > 0 || cur.slideTimer > 0)) {
        next = cur;
      } else if (!force && cur && cur.teamIndex === 0 && cur.role !== 'GK' && dist2(cur.x, cur.z, px, pz) <= nearestD + 1.4) {
        next = cur;
      } else {
        next = nearest;
      }
    }
    const nextId = next ? next.id : null;
    if (nextId !== this.activeId) {
      this.activeId = nextId;
      this.userCharge = 0;
      this.userShootArmed = false;
      this.forcePass = null;
    }
    this.markActiveFlags();
  }

  manualSwitch() {
    if (this.userControl !== 'team') return;
    const b = this.ball;
    if (b.owner && b.owner.teamIndex === 0 && b.owner.role !== 'GK') return;
    const cands = [...this.teams[0].outfield].sort((a, c) => dist2(a.x, a.z, b.x, b.z) - dist2(c.x, c.z, b.x, b.z));
    if (!cands.length) return;
    const cur = this.activePlayer();
    let idx = cands.findIndex((p) => p === cur);
    const next = cands[(idx + 1) % cands.length];
    this.activeId = next.id;
    this.manualSwitchTimer = 2.2;
    this.userCharge = 0;
    this.userShootArmed = false;
    this.markActiveFlags();
    this.emit({ type: 'switch' });
  }

  // -------------------------------------------------------------------------
  // Goal replay
  // -------------------------------------------------------------------------

  /** Save one lightweight snapshot of the ball and every player. */
  recordReplayFrame() {
    const b = this.ball;
    this.replayBuffer.push({
      t: this.time,
      ball: { x: b.x, y: b.y, z: b.z, vx: b.vx, vz: b.vz },
      players: this.players.map((p) => ({
        id: p.id, x: p.x, z: p.z, vx: p.vx, vz: p.vz, dirX: p.dirX, dirZ: p.dirZ,
        kickTimer: p.kickTimer, slideTimer: p.slideTimer, diveTimer: p.diveTimer, diveDirX: p.diveDirX,
        divePower: p.divePower, diveUp: p.diveUp, diveDirZ: p.diveDirZ,
        saveTimer: p.saveTimer, saveKind: p.saveKind, saveDirX: p.saveDirX, saveHigh: p.saveHigh,
        headerTimer: p.headerTimer,
      })),
    });
    const keepFrom = this.time - REPLAY_KEEP;
    while (this.replayBuffer.length && this.replayBuffer[0].t < keepFrom) this.replayBuffer.shift();
  }

  /** Called the moment a goal is scored: cut the last seconds into a replay clip. */
  captureReplay(goalTeam) {
    this.recordReplayFrame();
    const buf = this.replayBuffer;
    const endT = this.time;
    const from = endT - REPLAY_CLIP;
    const clip = buf.filter((f) => f.t >= from);
    const t0 = clip[0]?.t ?? endT;
    const frames = clip.map((f) => ({ t: f.t - t0, ball: f.ball, players: f.players }));
    const duration = frames.length ? frames[frames.length - 1].t : 0;
    if (frames.length < REPLAY_MIN_FRAMES || duration < 0.6) {
      this.lastReplay = null;
      return;
    }
    const b = this.ball;
    this.lastReplay = {
      team: goalTeam,
      dir: this.teams[goalTeam]?.attackDir ?? (b.z >= 0 ? 1 : -1),
      frames,
      duration,
      playTime: REPLAY_PLAY,
      goalX: b.x, goalY: b.y, goalZ: b.z,
    };
  }

  /** Jump straight from the replay to the kickoff (tap, key or Skip button). */
  skipReplay() {
    if (this.phase !== 'replay') return false;
    this.resetKickoff(this.kickoffTeam);
    return true;
  }

  // -------------------------------------------------------------------------
  // Kickoffs and phases
  // -------------------------------------------------------------------------

  resetKickoff(teamIndex, opening = false) {
    const b = this.ball;
    this.phase = 'play';
    this.userCharge = 0;
    this.userShootArmed = false;
    this.userShotType = 'normal';
    this.forcePass = null;
    this.setPiece = null;
    if (this.clearWallFlags) this.clearWallFlags();
    this.celebration = null;
    this.replayBuffer = [];
    this.replayAcc = 0;
    this.lastReplay = null;
    this.replayTimer = 0;
    this.lastCompletedPass = null;
    this.callCooldown = 0;
    this.manualSwitchTimer = 0;
    b.owner = null; b.inPass = false; b.isShot = false;
    b.passTeam = null; b.passTargetId = null; b.passFromId = null; b.passKind = null;
    b.passTargetX = 0; b.passTargetZ = 0;
    b.isCornerCross = false; b.aerialRolls = null;
    b.shotBy = null; b.shotTeam = null; b.assistCandidate = null;
    b.setPieceType = null; b.setPieceBy = null; b.setPieceWall = null;
    b.pickupLockId = null; b.lastSavedSeq = null;
    b.lastTouchTeam = null; b.lastTouchId = null;
    b.vx = 0; b.vy = 0; b.vz = 0; b.x = 0; b.z = 0; b.y = FIELD.ballR; b.curve = 0;
    b.curveLate = 0; b.curveLateAt = 0; b.dip = 0; b.dipAt = 0; b.flightT = 0; b.knuckle = false;

    for (const team of this.teams) {
      const dir = team.attackDir;
      for (const p of team.players) {
        // Sent-off players stay off the pitch for the rest of the match.
        if (p.sentOff) { p.vx = 0; p.vz = 0; p.sprinting = false; continue; }
        const prog = KICKOFF_PROGRESS[p.role] ?? 0.45;
        const bx = (BASE_X[p.role]?.[p.slot] ?? 0) * 0.92;
        const relZ = -FIELD.halfL + prog * FIELD.halfL * 2;
        p.x = clamp(bx * dir, -FIELD.halfW + 2, FIELD.halfW - 2);
        p.z = clamp(relZ * dir, -FIELD.halfL + 0.9, FIELD.halfL - 0.9);
        p.vx = 0; p.vz = 0;
        p.dirX = 0; p.dirZ = dir;
        p.lungeTimer = 0; p.slideTimer = 0; p.slideResolved = false; p.slideSucceeded = false;
        p.lungeResolved = false; p.stunTimer = 0; p.tackleCooldown = 0; p.kickTimer = 0;
        p.diveTimer = 0; p.divePower = 0; p.diveUp = 0; p.diveDirZ = 0; p.diveCooldown = 0;
        p.saveTimer = 0; p.saveKind = null; p.saveDirX = 0; p.saveHigh = false;
        p.headerTimer = 0; p.aerialCooldown = 0;
        p.outOfPosition = false; p.misTimer = 0; p.ratingTick = 0;
        p.holdTimer = 0; p.controlUntil = 0; p.receivedAt = -10;
        p.celebrate = false; p.celebrateMode = null; p.celebrateTX = 0; p.celebrateTZ = 0; p.dejected = false;
        p.shotReadTimer = 0; p.shotSeqSeen = null;
        p.decisionTimer = 0.2 + this.rng() * 0.3;
        p.sprinting = false;
      }
    }

    const kickTeam = this.teams[teamIndex];
    const kicker = kickTeam.players.find((p) => p.role === 'FWD' && p.slot === 0 && !p.sentOff) ?? kickTeam.outfield[0];
    if (kicker) {
      kicker.x = 0;
      kicker.z = -0.95 * kickTeam.attackDir;
      kicker.dirX = 0; kicker.dirZ = kickTeam.attackDir;
      b.owner = kicker;
      b.lastTouchTeam = 0 === teamIndex ? 0 : 1;
      b.lastTouchId = kicker.id;
      kicker.controlUntil = this.time + 1.0;
      kicker.decisionTimer = 0.35;
    }
    this.teamInPossession = teamIndex;
    this.kickoffTeam = teamIndex;
    this.updateActiveSelection(true);
    this.emit({ type: 'kickoff', team: teamIndex, opening });
  }

  enterHalftime() {
    this.phase = 'halftime';
    this.userCharge = 0;
    this.userShootArmed = false;
    this.setPiece = null;
    this.clearWallFlags();
    for (const p of this.players) { p.vx = 0; p.vz = 0; p.sprinting = false; }
    this.emit({ type: 'halftime', score: [this.teams[0].score, this.teams[1].score] });
  }

  resumeSecondHalf() {
    if (this.phase !== 'halftime') return;
    this.half = 2;
    this.halfDone = true;
    this.phase = 'play';
    this.resetKickoff(this.secondHalfKickoffTeam);
  }

  enterFulltime() {
    this.phase = 'fulltime';
    this.userCharge = 0;
    this.userShootArmed = false;
    this.setPiece = null;
    this.clearWallFlags();
    for (const p of this.players) { p.vx = 0; p.vz = 0; p.sprinting = false; }
    this.finalizeRatings();
    this.emit({
      type: 'fulltime',
      score: [this.teams[0].score, this.teams[1].score],
      motmId: this.getMotm()?.id ?? null,
    });
  }

  // -------------------------------------------------------------------------
  // Main step
  // -------------------------------------------------------------------------

  step(dtRaw, rawInput) {
    const dt = clamp(Number(dtRaw) || 0, 0, 0.05);
    if (dt <= 0) return;
    if (this.phase === 'halftime' || this.phase === 'fulltime') return;

    if (this.phase === 'goal') {
      this.time += dt;
      this.elapsed += dt;
      this.goalTimer -= dt;
      this.updateCelebration(dt);
      if (this.goalTimer <= 0) {
        // Cut to the goal replay, or go straight to the kickoff if the clip is too short.
        if (this.lastReplay && this.lastReplay.frames.length >= REPLAY_MIN_FRAMES) {
          this.phase = 'replay';
          this.replayTimer = this.lastReplay.playTime;
          this.replayBuffer = [];
          this.replayAcc = 0;
          this.userCharge = 0;
          this.userShootArmed = false;
          this.emit({ type: 'replay', team: this.lastReplay.team });
        } else {
          this.resetKickoff(this.kickoffTeam);
        }
      }
      return;
    }

    if (this.phase === 'replay') {
      this.time += dt;
      this.replayTimer -= dt;
      const raw = rawInput ?? {};
      // Any action button (or a tap on the pitch, handled in main.js) skips the replay.
      if (this.replayTimer <= 0 || raw.pass || raw.through || raw.shootDown || raw.shootUp || raw.switchPlayer) {
        this.resetKickoff(this.kickoffTeam);
      }
      return;
    }

    // While you line up a free kick or penalty the game is stopped: players
    // freeze and the match clock waits for your shot.
    const userSetPiece = typeof this.isUserSetPiece === 'function' && this.isUserSetPiece();
    this.time += dt;
    if (!userSetPiece) {
      this.elapsed += dt;
      if (this.half === 1 && !this.halfDone && this.elapsed >= this.totalSeconds / 2) {
        this.enterHalftime();
        return;
      }
      if (this.elapsed >= this.totalSeconds) {
        this.enterFulltime();
        return;
      }
    }

    for (const t of this.teams) if (t.counterTimer > 0) t.counterTimer = Math.max(0, t.counterTimer - dt);
    if (this.setPiece && this.time > this.setPiece.until) {
      this.setPiece = null;
      this.clearWallFlags();
    }
    if (this.manualSwitchTimer > 0) this.manualSwitchTimer = Math.max(0, this.manualSwitchTimer - dt);

    const input = normalizeInput(rawInput);
    this.updateActiveSelection(false);
    this.handleUserActions(input, dt);
    // A penalty taker who waits too long loses the chance: the kick is taken for them.
    // The user takes his own penalty and free kicks with the drawn aim line, never automatically.
    if (this.setPiece?.type === 'penalty' && this.time > this.setPiece.takeAt + 5 && !this.isUserSetPiece()) {
      const taker = this.playersById[this.setPiece.takerId];
      if (taker && this.ball.owner === taker) this.shoot(taker, 0.7, 0, !taker.userChar, { shotType: 'normal' });
    }

    const possTeam = this.getPossTeam();
    this.assignments = [
      this.computeAssignments(this.teams[0], possTeam),
      this.computeAssignments(this.teams[1], possTeam),
    ];

    this.movePlayers(dt, input);
    // Snapshot the live match at ~30 Hz so every goal has a replay ready.
    this.replayAcc += dt;
    if (this.replayAcc >= REPLAY_RATE) {
      this.replayAcc = 0;
      this.recordReplayFrame();
    }
    this.updateBall(dt);
    this.resolveUserTackle();
    this.resolveAITackles();
    this.finishFrameTimers(dt);

    const pt = this.getPossTeam();
    if (pt !== null) this.teams[pt].stats.possession += dt;

    this.updateDefenderPosition(dt);
    this.updateActiveSelection(false);
  }

  /**
   * Defender mode: the user's defender must hold his station while the team
   * defends. Staying far out of position for a while costs rating points.
   */
  updateDefenderPosition(dt) {
    const p = this.proPlayer;
    if (!p || this.userControl !== 'pro' || p.role !== 'DEF' || p.isGK) return;
    if (this.phase !== 'play' || p.sentOff || this.setPiece) {
      p.outOfPosition = false; p.misTimer = 0; p.ratingTick = 0;
      return;
    }
    const team = this.teams[p.teamIndex];
    if (this.getPossTeam() === p.teamIndex) {
      p.outOfPosition = false; p.misTimer = 0; p.ratingTick = 0;
      return;
    }
    const target = this.formationTarget(p, false, team);
    // A defender is also fine if he holds a sensible spot on the defensive
    // line, even when the man-marking target has been dragged wide.
    const dir = team.attackDir;
    const ownGoalZ = -dir * FIELD.halfL;
    const ballProg = clamp((this.ball.z - ownGoalZ) * dir, 0, FIELD.halfL * 2);
    const lineZ = ownGoalZ + dir * clamp(ballProg - 12, 6, 30);
    const lineX = (BASE_X[p.role]?.[p.slot] ?? 0) * 0.86 + this.ball.x * 0.3;
    const dFormation = Math.hypot(p.x - target.x, p.z - target.z);
    const dLine = Math.hypot(p.x - lineX, p.z - lineZ);
    const d = Math.min(dFormation, dLine);
    const ballD = Math.hypot(p.x - this.ball.x, p.z - this.ball.z);
    // Chasing the ball is fine; drifting away from the line with the ball far
    // away is not. One second of grace before the rating starts to drop.
    if (d > 10.5 && ballD > 3.4) p.misTimer = Math.min(3, (p.misTimer ?? 0) + dt);
    else p.misTimer = Math.max(0, (p.misTimer ?? 0) - dt * 1.5);
    const out = p.misTimer > 1.0;
    if (out) {
      p.stats.misposition = Math.min(10, (p.stats.misposition ?? 0) + dt);
      p.ratingTick = (p.ratingTick ?? 0) + dt;
    } else {
      p.ratingTick = 0;
    }
    if (out !== p.outOfPosition) {
      p.outOfPosition = out;
      this.recalcRating(p);
    } else if (out && p.ratingTick >= 0.6) {
      p.ratingTick = 0;
      this.recalcRating(p);
    }
  }

  // -------------------------------------------------------------------------
  // Goal celebration
  // -------------------------------------------------------------------------

  // During the goal pause the scorer runs for the corner flag, drops into a
  // knee slide, then stands with his arms out while team-mates sprint over to
  // mob him. The rest of his team jumps on the spot and the conceding side
  // slumps. The ball keeps moving so it drops into the net instead of hanging
  // in mid-air.
  updateCelebration(dt) {
    this.updateGoalNetBall(dt);
    const cel = this.celebration;
    if (!cel) return;
    cel.t += dt;
    const halfW = FIELD.halfW;
    const halfL = FIELD.halfL;
    const scorer = cel.scorerId ? this.playersById[cel.scorerId] : null;

    if (scorer && scorer.celebrate) {
      if (scorer.celebrateMode === 'run') {
        const dx = scorer.celebrateTX - scorer.x;
        const dz = scorer.celebrateTZ - scorer.z;
        const d = Math.hypot(dx, dz) || 0.001;
        if (cel.t >= 1.15 || d < 1.3) {
          // Drop into a knee slide along the current run.
          const ux = dx / d;
          const uz = dz / d;
          scorer.celebrateMode = 'slide';
          cel.slideAt = cel.t;
          cel.slideVx = ux * 6.4;
          cel.slideVz = uz * 6.4;
          scorer.dirX = ux; scorer.dirZ = uz;
        } else {
          const sp = Math.min(6.3, 2.4 + cel.t * 5.6);
          scorer.vx = (dx / d) * sp;
          scorer.vz = (dz / d) * sp;
          scorer.x = clamp(scorer.x + scorer.vx * dt, -halfW + 1.1, halfW - 1.1);
          scorer.z = clamp(scorer.z + scorer.vz * dt, -halfL + 1.2, halfL - 1.2);
          scorer.dirX = dx / d; scorer.dirZ = dz / d;
          scorer.sprinting = true;
        }
      }
      if (scorer.celebrateMode === 'slide') {
        const since = cel.t - (cel.slideAt ?? cel.t);
        const fade = Math.exp(-3.1 * since);
        scorer.vx = (cel.slideVx ?? 0) * fade;
        scorer.vz = (cel.slideVz ?? 0) * fade;
        scorer.x = clamp(scorer.x + scorer.vx * dt, -halfW + 1.1, halfW - 1.1);
        scorer.z = clamp(scorer.z + scorer.vz * dt, -halfL + 1.2, halfL - 1.2);
        scorer.dirX = (cel.slideVx ?? 0) / 6.4;
        scorer.dirZ = (cel.slideVz ?? 0) / 6.4;
        scorer.sprinting = false;
        if (since > 0.72 || Math.hypot(scorer.vx, scorer.vz) < 0.8) {
          scorer.celebrateMode = 'arms';
          scorer.vx = 0; scorer.vz = 0;
        }
      }
    }

    // Team-mates sprint to a ring around the scorer and bounce there.
    const mates = cel.mobIds ?? [];
    for (let i = 0; i < mates.length; i++) {
      const m = this.playersById[mates[i]];
      if (!m || !m.celebrate || m.celebrateMode !== 'mob') continue;
      const sx = scorer ? scorer.x : m.x;
      const sz = scorer ? scorer.z : m.z;
      const ang = (i / Math.max(1, mates.length)) * Math.PI * 2 + 0.5 + cel.t * 0.35;
      const tx = clamp(sx + Math.cos(ang) * 1.75, -halfW + 1.2, halfW - 1.2);
      const tz = clamp(sz + Math.sin(ang) * 1.75, -halfL + 1.3, halfL - 1.3);
      const dx = tx - m.x;
      const dz = tz - m.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.55 || cel.t > 3.05) {
        m.celebrateMode = 'jump';
        m.vx = 0; m.vz = 0; m.sprinting = false;
      } else {
        const sp = Math.min(7.0, 2.4 + d * 1.3);
        m.vx = (dx / d) * sp;
        m.vz = (dz / d) * sp;
        m.x = clamp(m.x + m.vx * dt, -halfW + 1.1, halfW - 1.1);
        m.z = clamp(m.z + m.vz * dt, -halfL + 1.2, halfL - 1.2);
        m.dirX = dx / d; m.dirZ = dz / d;
        m.sprinting = d > 3;
      }
    }

    // Everyone else in the scoring team turns to face the scorer and jumps.
    for (const p of this.players) {
      if (p.teamIndex !== cel.team) continue;
      if (p.celebrateMode === 'run' || p.celebrateMode === 'slide' || p.celebrateMode === 'mob') continue;
      p.vx = 0; p.vz = 0; p.sprinting = false;
      if (scorer && p !== scorer) {
        const dx = scorer.x - p.x;
        const dz = scorer.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01) { p.dirX = dx / d; p.dirZ = dz / d; }
      }
    }
  }

  updateGoalNetBall(dt) {
    const b = this.ball;
    const g = this.lastGoal;
    if (!g) return;
    const dir = this.teams[g.team].attackDir;
    const goalZ = dir * FIELD.halfL;
    const backZ = goalZ + dir * (FIELD.goalDepth - 0.42);
    const sideX = FIELD.goalHalfW - 0.3;
    b.vy -= 20 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.y < FIELD.ballR) {
      b.y = FIELD.ballR;
      b.vy = b.vy < -1.6 ? -b.vy * 0.42 : 0;
      const roll = Math.exp(-2.4 * dt);
      b.vx *= roll; b.vz *= roll;
    }
    if (b.y > FIELD.goalH - 0.25) {
      b.y = FIELD.goalH - 0.25;
      if (b.vy > 0) b.vy = -b.vy * 0.2;
    }
    if ((b.z - backZ) * dir > 0) {
      b.z = backZ;
      if (b.vz * dir > 0) b.vz = -b.vz * 0.12;
      b.vx *= 0.55;
    }
    // Keep the ball inside the net instead of rolling back out onto the pitch.
    if ((b.z - goalZ) * dir < 0.15) {
      b.z = goalZ + dir * 0.15;
      if (b.vz * dir < 0) b.vz = 0;
    }
    if (Math.abs(b.x) > sideX) {
      const s = Math.sign(b.x) || 1;
      b.x = s * sideX;
      if (b.vx * s > 0) b.vx = -b.vx * 0.15;
    }
    if (b.y <= FIELD.ballR + 0.001 && Math.abs(b.vy) < 0.6) b.vy = 0;
    b.curve = 0; b.curveLate = 0; b.dip = 0;
  }

  // -------------------------------------------------------------------------
  // Movement integration
  // -------------------------------------------------------------------------

  movePlayers(dt, input) {
    const userActive = this.userControl !== 'ai' ? this.activePlayer() : null;
    // Set piece waiting: nobody moves except the taker. In Goalkeeper mode the
    // user keeper keeps his save controls, so only outfield play is frozen there.
    const waitSp = this.setPiece;
    const spHold = this.phase === 'play' && !!waitSp && (waitSp.type === 'freekick' || waitSp.type === 'penalty');
    const freezeWait = spHold && this.userControl !== 'gk';
    const spTakerId = freezeWait ? waitSp.takerId : null;
    for (const p of this.players) {
      if (p.sentOff) { p.vx = 0; p.vz = 0; p.sprinting = false; p.x = p.sentOffX ?? p.x; p.z = p.sentOffZ ?? p.z; continue; }
      if (freezeWait && p.id !== spTakerId) {
        p.vx = 0; p.vz = 0; p.sprinting = false;
        continue;
      }
      if (p === userActive) this.userControlPlayer(p, dt, input);
      else this.aiControlPlayer(p, dt);
      p.x += p.vx * dt;
      p.z += p.vz * dt;
    }

    // Soft player-player separation (paused on a set piece so the wall holds).
    if (!spHold) {
      for (let i = 0; i < this.players.length; i++) {
        const a = this.players[i];
        if (a.sentOff) continue;
        for (let j = i + 1; j < this.players.length; j++) {
          const c = this.players[j];
          if (c.sentOff) continue;
          let dx = c.x - a.x;
          let dz = c.z - a.z;
          let d = Math.hypot(dx, dz);
          if (d < 0.86) {
            if (d < 0.001) { dx = this.rng() - 0.5; dz = this.rng() - 0.5; d = Math.hypot(dx, dz) || 0.01; }
            const push = (0.86 - d) / 2;
            const nx = dx / d, nz = dz / d;
            a.x -= nx * push; a.z -= nz * push;
            c.x += nx * push; c.z += nz * push;
          }
        }
      }
    }

    for (const p of this.players) {
      if (p.sentOff) continue;
      if (p.isGK) {
        p.x = clamp(p.x, -FIELD.halfW + 1.2, FIELD.halfW - 1.2);
        p.z = clamp(p.z, -FIELD.halfL + 0.55, FIELD.halfL - 0.55);
      } else {
        p.x = clamp(p.x, -FIELD.halfW + 0.8, FIELD.halfW - 0.8);
        p.z = clamp(p.z, -FIELD.halfL + 0.95, FIELD.halfL - 0.95);
      }
      const moving = Math.hypot(p.vx, p.vz);
      if (!p.isGK) {
        if (p.sprinting && moving > 1.2) p.stamina -= dt * 1.4 * p.team.style.stamina * staminaDrainMul(p);
        else p.stamina += dt * 0.85;
        p.stamina = clamp(p.stamina, 0, p.staminaMax);
      }
      if (moving > 0.4) {
        p.dirX = p.vx / moving;
        p.dirZ = p.vz / moving;
      } else if (p.isGK) {
        const dx = this.ball.x - p.x;
        const dz = this.ball.z - p.z;
        const l = Math.hypot(dx, dz) || 1;
        p.dirX = dx / l; p.dirZ = dz / l;
      }
    }
  }

  finishFrameTimers(dt) {
    for (const p of this.players) {
      if (p.lungeTimer > 0) p.lungeTimer = Math.max(0, p.lungeTimer - dt);
      if (p.slideTimer > 0) {
        p.slideTimer -= dt;
        if (p.slideTimer <= 0) {
          p.slideTimer = 0;
          if (!p.slideSucceeded) p.stunTimer = Math.max(p.stunTimer, 0.55);
        }
      }
      if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
      if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      if (p.kickTimer > 0) p.kickTimer = Math.max(0, p.kickTimer - dt);
      if (p.diveTimer > 0) p.diveTimer = Math.max(0, p.diveTimer - dt);
      if (p.diveCooldown > 0) p.diveCooldown = Math.max(0, p.diveCooldown - dt);
      if (p.saveTimer > 0) p.saveTimer = Math.max(0, p.saveTimer - dt);
      if (p.headerTimer > 0) p.headerTimer = Math.max(0, p.headerTimer - dt);
      if (p.aerialCooldown > 0) p.aerialCooldown = Math.max(0, p.aerialCooldown - dt);
      if (p.shotReadTimer > 0) p.shotReadTimer = Math.max(0, p.shotReadTimer - dt);
    }
    if (this.foulCooldown > 0) this.foulCooldown = Math.max(0, this.foulCooldown - dt);
  }

  // -------------------------------------------------------------------------
  // Ratings and summaries
  // -------------------------------------------------------------------------

  recalcRating(p) {
    const s = p.stats;
    const opp = this.teams[1 - p.teamIndex];
    const conceded = opp.score;
    let r;
    if (p.isGK) {
      // Cap the saves bonus so a busy keeper does not auto-win MOTM every match.
      // Every goal conceded costs the keeper rating straight away.
      r = 6.25 + Math.min(s.saves, 8) * 0.30 + s.passesCompleted * 0.018 - conceded * 0.45 + (s.blocks ?? 0) * 0.05;
    } else {
      r = 6.0
        + s.goals * goalRatingWeight(p)
        + s.assists * assistRatingWeight(p)
        + s.keyPasses * 0.16
        + s.shotsOnTarget * 0.1
        - Math.max(0, s.shots - s.shotsOnTarget) * 0.035
        + Math.min(s.passesCompleted, 50) * 0.014
        + s.tackles * (p.role === 'DEF' ? 0.17 : 0.13)
        + s.interceptions * 0.11
        + (s.blocks ?? 0) * 0.06;
      if (p.role === 'DEF') {
        r -= conceded * 0.24;
        r -= Math.min(s.misposition ?? 0, 10) * 0.04;
      }
    }
    // Discipline: a booking or a red card costs rating points.
    r -= (p.sentOff ? 0.8 : 0) + (p.yellow ? 0.2 : 0);
    p.rating = round1(clamp(r, 4.5, 9.9));
  }

  finalizeRatings() {
    for (const p of this.players) {
      this.recalcRating(p);
      const teamScore = p.team.score;
      const oppScore = this.teams[1 - p.teamIndex].score;
      let bonus = 0;
      if (teamScore > oppScore) bonus += 0.15;
      else if (teamScore < oppScore) bonus -= 0.12;
      if (p.isGK || p.role === 'DEF') {
        if (oppScore === 0) bonus += 0.3;
      }
      p.rating = round1(clamp(p.rating + bonus, 4.5, 10));
    }
  }

  getMotm() {
    if (!this.players.length) return null;
    return [...this.players].sort((a, b) =>
      b.rating - a.rating
      || b.stats.goals - a.stats.goals
      || this.teams[b.teamIndex].score - this.teams[a.teamIndex].score)[0];
  }

  getUserRatings() {
    return this.teams[0].players.map((p) => ({
      id: p.id, name: p.name, number: p.number, role: p.role, pos: p.pos,
      rating: p.rating, goals: p.stats.goals, assists: p.stats.assists,
      passes: p.stats.passesCompleted, tackles: p.stats.tackles, saves: p.stats.saves, isPro: p.isPro,
      yellow: p.yellow, red: p.sentOff ? 1 : 0, sentOff: p.sentOff,
    }));
  }

  getMatchStats() {
    const [a, b] = this.teams;
    const totalPoss = a.stats.possession + b.stats.possession;
    const posA = totalPoss > 0 ? Math.round((a.stats.possession / totalPoss) * 100) : 50;
    const passPct = (t) => (t.stats.passes > 0 ? Math.round((t.stats.passesCompleted / t.stats.passes) * 100) : 0);
    return {
      possession: [posA, 100 - posA],
      shots: [a.stats.shots, b.stats.shots],
      shotsOnTarget: [a.stats.shotsOnTarget, b.stats.shotsOnTarget],
      passAccuracy: [passPct(a), passPct(b)],
      passes: [a.stats.passesCompleted, b.stats.passesCompleted],
      corners: [a.stats.corners, b.stats.corners],
      saves: [a.stats.saves, b.stats.saves],
      tackles: [a.stats.tackles, b.stats.tackles],
      fouls: [a.stats.fouls, b.stats.fouls],
      yellow: [a.stats.yellow, b.stats.yellow],
      red: [a.stats.red, b.stats.red],
    };
  }

  getGoalEvents() {
    return this.events.filter((e) => e.type === 'goal');
  }
}

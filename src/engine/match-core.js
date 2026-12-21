// Core of the live 7-a-side match engine: setup, time, active player
// selection, player movement integration, ratings and match summaries.
// Actions, AI and ball physics live in sibling mixins (see match.js).

import { mulberry32, hashSeed } from './rng.js';
import { getPreset } from '../data/gameplay.js';
import {
  FIELD, BASE_X, clamp, dist2, normalizeInput, makeRuntimePlayer, makeTeamStats, round1,
} from './match-helpers.js';

const KICKOFF_PROGRESS = { GK: 0.03, DEF: 0.27, MID: 0.42, FWD: 0.455 };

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
    this.userControl = config.userControl ?? 'team'; // 'team' | 'pro' | 'ai'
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
    this.kickoffTeam = 0;
    this.secondHalfKickoffTeam = 1;
    this.activeId = null;
    this.userCharge = 0;
    this.userShootArmed = false;
    this.manualSwitchTimer = 0;
    this.callCooldown = 0;
    this.forcePass = null;
    this.setPiece = null;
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
      pickupLockId: null, pickupLockUntil: 0, lastSavedSeq: null,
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
    if (this.userControl === 'pro' && this.proPlayer) {
      if (this.activeId !== this.proPlayer.id) { this.activeId = this.proPlayer.id; this.userCharge = 0; this.userShootArmed = false; }
      this.markActiveFlags();
      return;
    }
    const t = this.teams[0];
    const outfield = t.outfield;
    const b = this.ball;
    let next = null;
    if (b.owner && b.owner.teamIndex === 0 && b.owner.role !== 'GK') {
      next = b.owner;
      this.manualSwitchTimer = 0;
    } else if (b.inPass && b.passTeam === 0 && b.passTargetId) {
      const tgt = this.playersById[b.passTargetId];
      if (tgt && tgt.teamIndex === 0) { next = tgt.role === 'GK' ? null : tgt; this.manualSwitchTimer = 0; }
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
  // Kickoffs and phases
  // -------------------------------------------------------------------------

  resetKickoff(teamIndex, opening = false) {
    const b = this.ball;
    this.phase = 'play';
    this.userCharge = 0;
    this.userShootArmed = false;
    this.forcePass = null;
    this.setPiece = null;
    this.lastCompletedPass = null;
    this.callCooldown = 0;
    this.manualSwitchTimer = 0;
    b.owner = null; b.inPass = false; b.isShot = false;
    b.passTeam = null; b.passTargetId = null; b.passFromId = null; b.passKind = null;
    b.passTargetX = 0; b.passTargetZ = 0;
    b.shotBy = null; b.shotTeam = null; b.assistCandidate = null;
    b.pickupLockId = null; b.lastSavedSeq = null;
    b.lastTouchTeam = null; b.lastTouchId = null;
    b.vx = 0; b.vy = 0; b.vz = 0; b.x = 0; b.z = 0; b.y = FIELD.ballR;

    for (const team of this.teams) {
      const dir = team.attackDir;
      for (const p of team.players) {
        const prog = KICKOFF_PROGRESS[p.role] ?? 0.45;
        const bx = (BASE_X[p.role]?.[p.slot] ?? 0) * 0.92;
        const relZ = -FIELD.halfL + prog * FIELD.halfL * 2;
        p.x = clamp(bx * dir, -FIELD.halfW + 2, FIELD.halfW - 2);
        p.z = clamp(relZ * dir, -FIELD.halfL + 0.9, FIELD.halfL - 0.9);
        p.vx = 0; p.vz = 0;
        p.dirX = 0; p.dirZ = dir;
        p.lungeTimer = 0; p.slideTimer = 0; p.slideResolved = false; p.slideSucceeded = false;
        p.lungeResolved = false; p.stunTimer = 0; p.tackleCooldown = 0; p.kickTimer = 0;
        p.diveTimer = 0; p.holdTimer = 0; p.controlUntil = 0; p.celebrate = false;
        p.decisionTimer = 0.2 + this.rng() * 0.3;
        p.sprinting = false;
      }
    }

    const kickTeam = this.teams[teamIndex];
    const kicker = kickTeam.players.find((p) => p.role === 'FWD' && p.slot === 0) ?? kickTeam.outfield[0];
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
      if (this.goalTimer <= 0) {
        this.resetKickoff(this.kickoffTeam);
      }
      return;
    }

    this.time += dt;
    this.elapsed += dt;
    if (this.half === 1 && !this.halfDone && this.elapsed >= this.totalSeconds / 2) {
      this.enterHalftime();
      return;
    }
    if (this.elapsed >= this.totalSeconds) {
      this.enterFulltime();
      return;
    }

    for (const t of this.teams) if (t.counterTimer > 0) t.counterTimer = Math.max(0, t.counterTimer - dt);
    if (this.setPiece && this.time > this.setPiece.until) this.setPiece = null;
    if (this.manualSwitchTimer > 0) this.manualSwitchTimer = Math.max(0, this.manualSwitchTimer - dt);

    const input = normalizeInput(rawInput);
    this.updateActiveSelection(false);
    this.handleUserActions(input, dt);

    const possTeam = this.getPossTeam();
    this.assignments = [
      this.computeAssignments(this.teams[0], possTeam),
      this.computeAssignments(this.teams[1], possTeam),
    ];

    this.movePlayers(dt, input);
    this.updateBall(dt);
    this.resolveUserTackle();
    this.resolveAITackles();
    this.finishFrameTimers(dt);

    const pt = this.getPossTeam();
    if (pt !== null) this.teams[pt].stats.possession += dt;

    this.updateActiveSelection(false);
  }

  // -------------------------------------------------------------------------
  // Movement integration
  // -------------------------------------------------------------------------

  movePlayers(dt, input) {
    const userActive = this.userControl !== 'ai' ? this.activePlayer() : null;
    for (const p of this.players) {
      if (p === userActive) this.userControlPlayer(p, dt, input);
      else this.aiControlPlayer(p, dt);
      p.x += p.vx * dt;
      p.z += p.vz * dt;
    }

    // Soft player-player separation.
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i];
      for (let j = i + 1; j < this.players.length; j++) {
        const c = this.players[j];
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

    for (const p of this.players) {
      if (p.isGK) {
        p.x = clamp(p.x, -FIELD.halfW + 1.2, FIELD.halfW - 1.2);
        p.z = clamp(p.z, -FIELD.halfL + 0.55, FIELD.halfL - 0.55);
      } else {
        p.x = clamp(p.x, -FIELD.halfW + 0.8, FIELD.halfW - 0.8);
        p.z = clamp(p.z, -FIELD.halfL + 0.95, FIELD.halfL - 0.95);
      }
      const moving = Math.hypot(p.vx, p.vz);
      if (!p.isGK) {
        if (p.sprinting && moving > 1.2) p.stamina -= dt * 1.4 * p.team.style.stamina;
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
    }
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
      r = 6.1 + Math.min(s.saves, 8) * 0.26 + s.passesCompleted * 0.018 - conceded * 0.34;
    } else {
      r = 6.0
        + s.goals * 1.05
        + s.assists * 0.65
        + s.keyPasses * 0.16
        + s.shotsOnTarget * 0.1
        - Math.max(0, s.shots - s.shotsOnTarget) * 0.035
        + Math.min(s.passesCompleted, 50) * 0.014
        + s.tackles * 0.13
        + s.interceptions * 0.11;
      if (p.role === 'DEF' && conceded === 0) r += 0.22;
    }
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
    };
  }

  getGoalEvents() {
    return this.events.filter((e) => e.type === 'goal');
  }
}

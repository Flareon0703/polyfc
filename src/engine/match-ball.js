// Ball physics, goals, saves, posts, out-of-bounds restarts and pickups for the
// live match engine. Methods are mixed into MatchEngine.prototype by match.js.

import { FIELD, clamp, keeperSkill, pointSegment, gkAttr, wallBlocksPath } from './match-helpers.js';
import {
  blockChance, receiveReachBonus, interceptRadiusBonus, gkReachBonus, gkStandingBonus,
  gkDiveReachBonus, gkPickupRadiusBonus, gkSaveChanceBonus, wantsThrowIn,
} from './trait-effects.js';

const GRAVITY = 20;

/**
 * Predict where the ball crosses a goal plane (z = planeZ) in flight.
 * `curveScale` lets the keeper read only part of a curve shot's bend.
 */
function predictAtPlane(b, planeZ, curveScale = 1) {
  if (Math.abs(b.vz) < 0.5) return null;
  const t = (planeZ - b.z) / b.vz;
  if (t < -0.02 || t > 1.5) return null;
  const curve = (b.curve ?? 0) * curveScale;
  const tNow = b.flightT ?? 0;
  let x = b.x + b.vx * t + 0.5 * curve * t * t;
  let y = b.y + b.vy * t - 0.5 * GRAVITY * t * t;
  // Late second curve (knuckleball): starts at curveLateAt after the strike.
  if (b.curveLate) {
    const tl = Math.max(0, (b.curveLateAt ?? 0) - tNow);
    if (t > tl) x += 0.5 * b.curveLate * curveScale * (t - tl) * (t - tl);
  }
  // Late dip (knuckleball dip and outside-of-the-foot shots).
  if (b.dip) {
    const td = Math.max(0, (b.dipAt ?? 0) - tNow);
    if (t > td) y -= 0.5 * b.dip * (t - td) * (t - td);
  }
  return { t, x, y };
}

export default {
  // -----------------------------------------------------------------------
  // Per-frame ball update
  // -----------------------------------------------------------------------

  updateBall(dt) {
    const b = this.ball;

    if (b.owner) {
      const o = b.owner;
      const lead = o.isGK ? 0.45 : 0.6;
      b.x = clamp(o.x + o.dirX * lead, -FIELD.halfW - 0.25, FIELD.halfW + 0.25);
      b.z = clamp(o.z + o.dirZ * lead, -FIELD.halfL - 0.25, FIELD.halfL + 0.25);
      b.y = FIELD.ballR;
      b.vx = 0; b.vy = 0; b.vz = 0; b.curve = 0;
      b.curveLate = 0; b.dip = 0; b.knuckle = false; b.flightT = 0;
      return;
    }

    const prevX = b.x;
    const prevY = b.y;
    const prevZ = b.z;
    // Knuckleballs and dipping shots spin late. While that spin is active the
    // flight steps at up to 1/120 s, so the live ball matches the drawn
    // preview and the launch solver (which use 1/120 s steps).
    const spinTricks = !!(b.curveLate || b.dip);
    const subSteps = spinTricks ? Math.max(1, Math.ceil(dt / (1 / 120) - 1e-6)) : 1;
    const h = dt / subSteps;
    for (let sub = 0; sub < subSteps; sub++) {
      b.flightT = (b.flightT ?? 0) + h;
      b.vy -= GRAVITY * h;
      if (b.dip && b.flightT >= (b.dipAt ?? 0) - 1e-6) b.vy -= b.dip * h;
      if (b.curve) {
        // Lateral bend on a curve shot. It fades slowly in the air and dies on
        // the turf so a parried or rolling ball stops curling.
        b.vx += b.curve * h;
        b.curve *= Math.exp(-0.35 * h);
        if (Math.abs(b.curve) < 0.1) b.curve = 0;
      }
      if (b.curveLate && b.flightT >= (b.curveLateAt ?? 0) - 1e-6) {
        // Second bend of a knuckleball: the ball swings back the other way late.
        b.vx += b.curveLate * h;
        b.curveLate *= Math.exp(-0.35 * h);
        if (Math.abs(b.curveLate) < 0.1) b.curveLate = 0;
      }
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.z += b.vz * h;

      const drag = Math.exp(-0.16 * h);
      b.vx *= drag; b.vz *= drag;

      if (b.y <= FIELD.ballR) {
        b.y = FIELD.ballR;
        if (b.vy < -1.4) b.vy = -b.vy * 0.5; else b.vy = 0;
        const roll = Math.exp(-1.15 * h);
        b.vx *= roll; b.vz *= roll;
        if (b.curve) b.curve *= Math.exp(-3 * h);
        // Spin dies on the turf: a bouncing or rolling ball stops swerving.
        b.curveLate = 0; b.dip = 0; b.knuckle = false;
        if (Math.abs(b.vx) < 0.05) b.vx = 0;
        if (Math.abs(b.vz) < 0.05) b.vz = 0;
      }
    }

    this.resolvePosts();

    // A defender with the Block PlayStyle can throw himself in front of a shot.
    this.tryBlocks();
    // A free kick struck straight into the defensive wall is blocked by it.
    this.tryWallBlocks(prevX, prevY, prevZ);
    // Attackers can head or volley a cross/lofted pass before it lands.
    this.tryAerialShots();
    this.checkGoalkeeperSaves();
    if (b.owner) return;

    const goal = this.checkGoalCrossing(prevX, prevY, prevZ);
    if (goal) { this.handleGoal(goal.team); return; }

    if (this.checkOutOfBounds()) return;

    this.tryPickups();
  },

  // -----------------------------------------------------------------------
  // Posts
  // -----------------------------------------------------------------------

  resolvePosts() {
    const b = this.ball;
    if (b.y > FIELD.goalH + 0.5) return;
    for (const gz of [-FIELD.halfL, FIELD.halfL]) {
      if (Math.abs(b.z - gz) > FIELD.goalDepth + 0.5) continue;
      for (const sx of [-FIELD.goalHalfW, FIELD.goalHalfW]) {
        const dx = b.x - sx;
        const dz = b.z - gz;
        const d = Math.hypot(dx, dz);
        const minD = FIELD.ballR + FIELD.postR;
        if (d < minD && d > 0.0001) {
          const nx = dx / d;
          const nz = dz / d;
          const overlap = minD - d;
          b.x += nx * overlap;
          b.z += nz * overlap;
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= 1.65 * vn * nx;
            b.vz -= 1.65 * vn * nz;
            b.vx *= 0.86; b.vz *= 0.86;
            if (b.shotSeq && this.postSeq !== b.shotSeq) {
              this.postSeq = b.shotSeq;
              this.emit({ type: 'post', side: sx < 0 ? 'left' : 'right' });
            }
          }
        }
      }
    }
  },

  // -----------------------------------------------------------------------
  // Goalkeeper saves
  // -----------------------------------------------------------------------

  checkGoalkeeperSaves() {
    const b = this.ball;
    if (!b.isShot || b.shotSeq == null || b.lastSavedSeq === b.shotSeq || b.owner) return;
    const defTeam = this.teams[1 - b.shotTeam];
    const gk = defTeam.gk;
    if (!gk) return;
    const ownGoalZ = -defTeam.attackDir * FIELD.halfL;
    if ((ownGoalZ - b.z) * b.vz <= 0) return;

    const pred = predictAtPlane(b, ownGoalZ, 1);
    if (!pred) return;
    const onTarget = Math.abs(pred.x) <= FIELD.goalHalfW + 0.35 && pred.y <= FIELD.goalH + 0.3 && pred.y >= -1.5;
    if (!onTarget) return;

    // Goalkeeper attributes shape every save: diving reaches further, handling
    // adds safe hands, reflexes react to close shots, positioning covers the
    // right spot and kicking is used when he distributes (passTo/clearBall).
    const gkDiving = gkAttr(gk, 'gkDiving');
    const gkHandling = gkAttr(gk, 'gkHandling');
    const gkReflexes = gkAttr(gk, 'gkReflexes');
    const gkPositioning = gkAttr(gk, 'gkPositioning');
    const speed = Math.hypot(b.vx, b.vz, b.vy);
    const hd = Math.hypot(b.x - gk.x, b.z - gk.z);
    const isUserGk = this.userControl === 'gk' && gk === this.teams[0].gk;
    let reach = 1.05 + (gkDiving - 60) * 0.010 + (gkPositioning - 60) * 0.004 + (speed > 27 ? 0.18 : 0) + gkReachBonus(gk);
    let vertReach = 1.95 + (gkDiving - 60) * 0.006 + (speed > 24 ? 0.12 : 0);
    if (isUserGk) {
      // Your keeper saves with his hands, his body and the direction he dives.
      // A dive towards the ball adds reach (and height when the stick is pushed
      // up); standing still only covers the middle of the goal.
      reach = 1.15 + (gkPositioning - 60) * 0.012 + (gkDiving - 60) * 0.006 + (gkHandling - 60) * 0.003 + gkReachBonus(gk) + gkStandingBonus(gk);
      vertReach = 2.05 + (gkDiving - 60) * 0.003;
      if (gk.diveTimer > 0) {
        reach += 0.50 + (gk.divePower ?? 0) * 0.6 + (gkDiving - 60) * 0.010 + gkDiveReachBonus(gk);
        vertReach += 0.35 + (gk.diveUp ?? 0) * 1.0 + (gkDiving - 60) * 0.003;
      }
    }
    if (hd > reach) return;
    // A keeper can only get a hand to a ball within his vertical reach. A chip
    // that sails over his head is out of reach until it drops back down.
    if (b.y > vertReach) return;

    // One attempt per shot.
    b.lastSavedSeq = b.shotSeq;
    const shooter = b.shotBy ? this.playersById[b.shotBy] : null;
    if (shooter) this.markShotOnTarget(shooter);

    // Better keepers read more of a curve. A keeper who misreads the bend
    // dives the wrong way and finds it harder to keep the shot out.
    const read = clamp(0.22 + keeperSkill(gk) * 0.352, 0.2, 0.8);
    const readPred = predictAtPlane(b, ownGoalZ, read);
    const readX = readPred ? readPred.x : pred.x;
    // A knuckleball swerves both ways and dips: even a good keeper reads it badly.
    let wrongFooted = Math.min(Math.abs(readX - pred.x), 1.2);
    if (b.knuckle) wrongFooted = Math.min(1.2, wrongFooted + 0.4);

    let chance = 0.68 + (gkReflexes - 68) * 0.008 + (gkHandling - 68) * 0.004 + (gkPositioning - 68) * 0.004;
    chance -= clamp((speed - 19) * 0.011, 0, 0.26);
    chance -= (Math.abs(pred.x) / FIELD.goalHalfW) * 0.13;
    chance -= wrongFooted * clamp(0.12 - (gkPositioning - 60) * 0.0008, 0.04, 0.16);
    chance -= clamp(hd / Math.max(reach, 0.1), 0, 1) * 0.04;
    // Sharp reflexes give a keeper a better chance on close-range shots.
    chance += (1 - clamp(pred.t, 0, 0.8)) * (0.04 + Math.max(0, gkReflexes - 70) * 0.002);
    if (gk.teamIndex === 1) chance *= Math.sqrt(this.diff.aiAccuracy);
    else chance /= Math.sqrt(this.diff.aiAccuracy);
    chance += gkSaveChanceBonus(gk, { speed, shotRange: b.shotRange ?? 99 });
    if (b.knuckle) chance -= 0.12;
    chance = clamp(chance, 0.22, 0.93);

    // The dive animation starts on every attempt, saved or not.
    const wasDiving = gk.diveTimer > 0.08;
    if (!wasDiving) {
      gk.diveDirX = Math.sign(readX - gk.x) || 1;
      gk.diveDirZ = 0;
      gk.divePower = clamp(hd / Math.max(reach, 0.1), 0.4, 1);
      gk.diveUp = clamp((pred.y - 0.7) / 1.6, 0, 1);
    }
    gk.diveTimer = Math.max(gk.diveTimer, 0.42);

    if (this.rng() >= chance) return;

    gk.stats.saves++;
    defTeam.stats.saves++;
    this.recalcRating(gk);

    const canCatch = this.rng() < clamp((0.40 + (gkHandling - 70) * 0.010 - (speed - 19) * 0.012) * (this.preset?.keeperCatch ?? 1), 0.15, 0.86);
    // Save pose: a clean catch hugs the ball, a parry pushes it away.
    gk.saveTimer = canCatch ? 0.70 : 0.55;
    gk.saveKind = canCatch ? 'catch' : 'parry';
    gk.saveDirX = Math.sign(pred.x - gk.x) || 1;
    gk.saveHigh = pred.y > 1.2;
    gk.diveTimer = Math.max(gk.diveTimer, 0.50);
    if (canCatch) {
      this.giveBall(gk, 'save');
      gk.holdTimer = 0.9;
      this.emit({ type: 'save', playerId: gk.id, team: gk.teamIndex, catch: true });
    } else {
      const side = (pred.x - gk.x) >= 0 ? 1 : -1;
      b.isShot = false;
      b.setPieceType = null; b.setPieceBy = null; b.setPieceWall = null;
      b.passTeam = null;
      b.passTargetId = null;
      b.passFromId = null;
      b.shotBy = null;
      b.shotTeam = null;
      b.assistCandidate = null;
      b.curve = 0;
      const pushBehind = Math.abs(pred.x) > 2.0 && this.rng() < 0.4;
      if (pushBehind) {
        // Turned behind for a corner.
        b.vx = Math.sign(pred.x) * (10 + this.rng() * 6);
        b.vz = -defTeam.attackDir * (5 + this.rng() * 5);
      } else {
        b.vx = side * (8 + this.rng() * 6);
        b.vz = defTeam.attackDir * (8 + this.rng() * 7);
      }
      b.vy = 3 + this.rng() * 2;
      b.pickupLockId = gk.id;
      b.pickupLockUntil = this.time + 0.28;
      b.lastTouchTeam = gk.teamIndex;
      b.lastTouchId = gk.id;
      this.emit({ type: 'save', playerId: gk.id, team: gk.teamIndex, catch: false });
    }
  },

  // -----------------------------------------------------------------------
  // Goals
  // -----------------------------------------------------------------------

  checkGoalCrossing(prevX, prevY, prevZ) {
    const b = this.ball;
    if (b.owner) return null;
    for (const gz of [-FIELD.halfL, FIELD.halfL]) {
      if (prevZ === b.z) continue;
      const crossed = gz > 0
        ? (prevZ < gz && b.z >= gz)
        : (prevZ > gz && b.z <= gz);
      if (!crossed) continue;
      const t = (gz - prevZ) / (b.z - prevZ);
      if (t < 0 || t > 1) continue;
      const cx = prevX + (b.x - prevX) * t;
      const cy = prevY + (b.y - prevY) * t;
      if (Math.abs(cx) <= FIELD.goalHalfW - 0.12 && cy <= FIELD.goalH - 0.12) {
        return { team: gz > 0 ? 0 : 1, cx, cy };
      }
    }
    return null;
  },

  handleGoal(teamIndex) {
    const b = this.ball;
    const t = this.teams[teamIndex];
    t.score++;

    const shotShooter = b.isShot && b.shotBy ? this.playersById[b.shotBy] : null;
    const lastTouch = b.lastTouchId ? this.playersById[b.lastTouchId] : null;
    let scorer = null;
    let ownGoal = false;
    if (shotShooter && shotShooter.teamIndex === teamIndex) scorer = shotShooter;
    else if (lastTouch && lastTouch.teamIndex === teamIndex) scorer = lastTouch;
    else {
      // Deflected in by the defending side: credit the nearest attacker.
      ownGoal = !!lastTouch;
      let bestD = Infinity;
      for (const p of t.outfield) {
        const d = Math.hypot(p.x - b.x, p.z - b.z);
        if (d < bestD) { bestD = d; scorer = p; }
      }
    }

    let assist = null;
    if (scorer) {
      if (shotShooter === scorer) this.markShotOnTarget(scorer);
      scorer.stats.goals++;
      if (b.assistCandidate && b.assistCandidate !== scorer.id && !ownGoal) {
        const ap = this.playersById[b.assistCandidate];
        if (ap && ap.teamIndex === teamIndex) {
          assist = ap;
          ap.stats.assists++;
          this.recalcRating(ap);
        }
      }
      this.recalcRating(scorer);
    }

    // A goal straight from a free kick or penalty is credited to the taker and
    // counted for the career titles (deflections and rebounds are not).
    let setPieceGoal = null;
    if (scorer && shotShooter === scorer && !ownGoal && b.setPieceType) {
      if (b.setPieceType === 'freekick') {
        setPieceGoal = 'freekick';
        scorer.stats.freeKickGoals = (scorer.stats.freeKickGoals ?? 0) + 1;
      } else if (b.setPieceType === 'penalty') {
        setPieceGoal = 'penalty';
        scorer.stats.penaltyGoals = (scorer.stats.penaltyGoals ?? 0) + 1;
      }
    }

    // Conceding hurts the keeper and the defenders at once, so the rating
    // drops on the HUD the moment the goal goes in.
    const conceding = this.teams[1 - teamIndex];
    for (const p of conceding.players) {
      if (p.isGK || p.role === 'DEF') this.recalcRating(p);
    }

    const goal = {
      type: 'goal',
      team: teamIndex,
      scorerId: scorer?.id ?? null,
      scorerName: scorer?.name ?? 'Unknown',
      assistId: assist?.id ?? null,
      assistName: assist?.name ?? null,
      ownGoal,
      setPiece: setPieceGoal,
      minute: this.getMinute(),
      score: [this.teams[0].score, this.teams[1].score],
    };

    // The ball keeps its velocity and drops into the net during the
    // celebration (updateGoalNetBall).
    b.owner = null;
    b.inPass = false;
    b.isShot = false;
    b.passTeam = null;
    b.passTargetId = null;
    b.passFromId = null;
    b.passKind = null;
    b.pickupLockId = null;
    b.setPieceType = null;
    b.setPieceBy = null;
    b.setPieceWall = null;

    this.phase = 'goal';
    this.goalTimer = 4.4;
    this.kickoffTeam = 1 - teamIndex;
    this.lastCompletedPass = null;
    this.lastGoal = goal;
    // Freeze the last seconds of play for the slow-motion goal replay.
    this.captureReplay(teamIndex);
    this.setPiece = null;
    this.clearWallFlags();
    this.userCharge = 0;
    this.userShootArmed = false;

    // Celebrations: the scorer runs to the nearest corner flag and slides;
    // the three nearest team-mates chase him to mob him; the conceding side
    // slumps where it stands.
    const dir = t.attackDir;
    const corner = {
      x: (scorer && scorer.x >= 0 ? 1 : -1) * (FIELD.halfW - 2.2),
      z: dir * (FIELD.halfL - 2.0),
    };
    const mob = scorer
      ? t.outfield
        .filter((q) => q !== scorer)
        .sort((a, c) => Math.hypot(a.x - scorer.x, a.z - scorer.z) - Math.hypot(c.x - scorer.x, c.z - scorer.z))
        .slice(0, 3)
      : [];
    this.celebration = {
      team: teamIndex,
      scorerId: scorer?.id ?? null,
      t: 0,
      corner,
      mobIds: mob.map((q) => q.id),
      slideAt: null,
      slideVx: 0,
      slideVz: 0,
    };
    for (const p of this.players) {
      p.vx = 0; p.vz = 0; p.sprinting = false;
      p.lungeTimer = 0; p.slideTimer = 0; p.stunTimer = 0; p.kickTimer = 0; p.diveTimer = 0;
      p.saveTimer = 0; p.saveKind = null; p.headerTimer = 0;
      p.outOfPosition = false; p.misTimer = 0; p.ratingTick = 0;
      p.controlUntil = 0;
      if (p.teamIndex === teamIndex) {
        p.celebrate = true;
        p.dejected = false;
        p.celebrateMode = 'jump';
      } else {
        p.celebrate = false;
        p.dejected = true;
        p.celebrateMode = 'sulk';
      }
    }
    if (scorer) {
      const dx = corner.x - scorer.x;
      const dz = corner.z - scorer.z;
      const d = Math.hypot(dx, dz) || 1;
      scorer.celebrateMode = 'run';
      scorer.celebrateTX = corner.x;
      scorer.celebrateTZ = corner.z;
      scorer.dirX = dx / d;
      scorer.dirZ = dz / d;
    }
    for (const m of mob) m.celebrateMode = 'mob';

    this.emit(goal);
  },

  // -----------------------------------------------------------------------
  // Out of bounds and restarts
  // -----------------------------------------------------------------------

  checkOutOfBounds() {
    const b = this.ball;
    if (b.owner) return false;
    const halfW = FIELD.halfW;
    const halfL = FIELD.halfL;

    if (Math.abs(b.x) > halfW + 0.05) {
      const side = Math.sign(b.x);
      const team = 1 - (b.lastTouchTeam ?? 0);
      this.restartThrowIn(team, side);
      return true;
    }

    if (b.z > halfL + 0.05 || b.z < -halfL - 0.05) {
      const defending = b.z > 0 ? 1 : 0;
      const attacking = 1 - defending;
      const last = b.lastTouchTeam ?? defending;
      const bx = clamp(b.x, -halfW + 0.6, halfW - 0.6);
      const side = bx >= 0 ? 1 : -1;
      if (last === defending) {
        this.restartCorner(attacking, side);
      } else {
        this.restartGoalKick(defending);
      }
      return true;
    }
    return false;
  },

  placeBall(x, z) {
    const b = this.ball;
    b.owner = null;
    b.inPass = false;
    b.isShot = false;
    b.passTeam = null;
    b.passTargetId = null;
    b.passFromId = null;
    b.passKind = null;
    b.shotBy = null;
    b.shotTeam = null;
    b.assistCandidate = null;
    b.vx = 0; b.vy = 0; b.vz = 0; b.curve = 0;
    b.curveLate = 0; b.curveLateAt = 0; b.dip = 0; b.dipAt = 0; b.flightT = 0; b.knuckle = false;
    b.x = x; b.z = z; b.y = FIELD.ballR;
    b.pickupLockId = null;
    b.isCornerCross = false;
    b.aerialRolls = null;
    b.lastTouchTeam = null;
    b.lastTouchId = null;
    b.setPieceType = null;
    b.setPieceBy = null;
    b.setPieceWall = null;
  },

  restartThrowIn(teamIndex, side) {
    const t = this.teams[teamIndex];
    const halfW = FIELD.halfW;
    const halfL = FIELD.halfL;
    const bx = side * (halfW - 0.3);
    const bz = clamp(this.ball.z, -halfL + 2.5, halfL - 2.5);
    let taker = null;
    let bd = Infinity;
    for (const p of t.outfield) {
      // A Long Throw specialist takes his team's throw-ins.
      if (wantsThrowIn(p)) { taker = p; break; }
      const d = Math.hypot(p.x - bx, p.z - bz) + (p.role === 'DEF' ? 2 : 0);
      if (d < bd) { bd = d; taker = p; }
    }
    if (!taker) return;
    // Give the taker room.
    for (const o of this.teams[1 - teamIndex].outfield) {
      const dx = o.x - bx;
      const dz = o.z - bz;
      const d = Math.hypot(dx, dz) || 1;
      if (d < 3.2) {
        const push = 3.2 - d;
        o.x = clamp(o.x + (dx / d) * push, -halfW + 1, halfW - 1);
        o.z = clamp(o.z + (dz / d) * push, -halfL + 1, halfL - 1);
      }
    }
    this.placeBall(bx, bz);
    taker.x = clamp(bx - side * 1.1, -halfW + 1, halfW - 1);
    taker.z = clamp(bz, -halfL + 1.2, halfL - 1.2);
    taker.dirX = -side; taker.dirZ = 0;
    taker.kickTimer = 0;
    this.giveBall(taker, 'throwin');
    taker.controlUntil = this.time + 0.3;
    taker.decisionTimer = 0.22;
    this.setPiece = { type: 'throwin', team: teamIndex, takerId: taker.id, until: this.time + 3.2 };
    this.emit({ type: 'throwin', team: teamIndex });
  },

  restartGoalKick(teamIndex) {
    const t = this.teams[teamIndex];
    const gk = t.gk;
    const halfW = FIELD.halfW;
    const halfL = FIELD.halfL;
    const dir = t.attackDir;
    const ownGoalZ = -dir * halfL;
    const bx = clamp(this.rng() < 0.5 ? -4.5 : 4.5, -6, 6);
    const bz = ownGoalZ + dir * 3.4;

    // Push opponents out of the penalty box.
    for (const o of this.teams[1 - teamIndex].outfield) {
      const inBox = Math.abs(o.x) < FIELD.boxHalfW && Math.abs(o.z - ownGoalZ) < FIELD.boxDepth;
      if (inBox) o.z = clamp(ownGoalZ + dir * (FIELD.boxDepth + 1.6), -halfL + 1.2, halfL - 1.2);
    }

    this.placeBall(bx, bz);
    const taker = gk ?? t.outfield.find((p) => p.role === 'DEF') ?? t.outfield[0];
    if (!taker) return;
    taker.x = clamp(bx, -halfW + 1.2, halfW - 1.2);
    taker.z = clamp(ownGoalZ + dir * 2.1, -halfL + 0.8, halfL - 0.8);
    taker.dirX = 0; taker.dirZ = dir;
    taker.kickTimer = 0;
    this.giveBall(taker, 'goalkick');
    taker.holdTimer = 0.4;
    taker.controlUntil = this.time + 0.5;
    taker.decisionTimer = 0.3;
    this.setPiece = { type: 'goalkick', team: teamIndex, takerId: taker.id, until: this.time + 3.2 };
    this.emit({ type: 'goalkick', team: teamIndex });
  },

  restartCorner(teamIndex, side) {
    const t = this.teams[teamIndex];
    const halfW = FIELD.halfW;
    const halfL = FIELD.halfL;
    const dir = t.attackDir;
    const oppGoalZ = dir * halfL;
    const bx = side * (halfW - 0.35);
    const bz = oppGoalZ - dir * 0.35;

    let taker = null;
    let best = -Infinity;
    for (const p of t.outfield) {
      const d = Math.hypot(p.x - bx, p.z - bz);
      const score = p.attrs.passing - d * 0.8 + (p.role === 'MID' ? 6 : 0);
      if (score > best) { best = score; taker = p; }
    }
    if (!taker) return;

    // Set-piece routine: attackers take their stations in and around the box
    // and defenders pick up their posts, so the cross has real targets.
    for (const p of t.outfield) {
      if (p === taker) continue;
      if (p.role === 'FWD') {
        p.x = p.slot === 0 ? -2.6 : 2.8;
        p.z = dir * (halfL - (p.slot === 0 ? 5.2 : 7.2));
      } else if (p.role === 'MID') {
        p.x = p.slot === 0 ? 0.4 : p.slot === 1 ? -6.6 : 6.4;
        p.z = dir * (halfL - (p.slot === 0 ? 10.5 : 13.5));
      } else {
        p.x = p.slot === 0 ? -8 : 8;
        p.z = dir * (halfL - 17);
      }
      p.x = clamp(p.x, -halfW + 1, halfW - 1);
      p.z = clamp(p.z, -halfL + 1.2, halfL - 1.2);
      p.vx = 0; p.vz = 0;
    }
    for (const o of this.teams[1 - teamIndex].outfield) {
      if (o.role === 'FWD') {
        o.x = o.slot === 0 ? -2.2 : 2.6;
        o.z = oppGoalZ - dir * (5.2 + o.slot * 1.3);
      } else if (o.role === 'MID') {
        o.x = o.slot === 0 ? -4.8 : 5.4;
        o.z = oppGoalZ - dir * (7.6 + o.slot * 0.8);
      } else {
        o.x = o.slot === 0 ? -1.6 : 1.8;
        o.z = oppGoalZ - dir * (o.slot === 0 ? 1.6 : 2.8);
      }
      o.x = clamp(o.x, -halfW + 1, halfW - 1);
      o.z = clamp(o.z, -halfL + 1.2, halfL - 1.2);
      o.vx = 0; o.vz = 0;
    }

    this.placeBall(bx, bz);
    taker.x = clamp(bx - side * 1.2, -halfW + 1, halfW - 1);
    taker.z = clamp(bz - dir * 0.8, -halfL + 1.2, halfL - 1.2);
    taker.dirX = -side; taker.dirZ = dir;
    taker.kickTimer = 0;
    t.stats.corners++;
    this.giveBall(taker, 'corner');
    taker.controlUntil = this.time + 0.32;
    taker.decisionTimer = 0.24;
    this.setPiece = { type: 'corner', team: teamIndex, takerId: taker.id, until: this.time + 5.5 };
    this.emit({ type: 'corner', team: teamIndex });
  },

  // -----------------------------------------------------------------------
  // Blocked shots and pickups
  // -----------------------------------------------------------------------

  /** Block PlayStyle: a defender close to the flight of a shot can deflect it. */
  tryBlocks() {
    const b = this.ball;
    if (!b.isShot || b.shotSeq == null || this.blockSeq === b.shotSeq) return;
    const speed = Math.hypot(b.vx, b.vz);
    if (speed < 6) return;
    const defTeam = this.teams[1 - b.shotTeam];
    const t = 0.16;
    const px = b.x + b.vx * t;
    const pz = b.z + b.vz * t;
    const py = b.y + b.vy * t - 0.5 * GRAVITY * t * t;
    if (py > 2.15) return;
    for (const p of defTeam.outfield) {
      if (p.sentOff || p.id === b.shotBy || p.stunTimer > 0) continue;
      const chance = blockChance(p);
      if (!chance) continue;
      const { d, t: seg } = pointSegment(p.x, p.z, b.x, b.z, px, pz);
      if (seg < 0.05 || seg > 0.95 || d > 1.15) continue;
      this.blockSeq = b.shotSeq;
      if (this.rng() >= chance) continue;
      // Deflect the ball away from goal.
      const side = p.x >= 0 ? 1 : -1;
      b.isShot = false; b.shotBy = null; b.shotTeam = null; b.assistCandidate = null; b.curve = 0;
      b.setPieceType = null; b.setPieceBy = null; b.setPieceWall = null;
      b.vx = side * (4 + this.rng() * 5) - b.vx * 0.25;
      b.vz = -b.vz * 0.35;
      b.vy = 2 + this.rng() * 2;
      b.pickupLockId = p.id; b.pickupLockUntil = this.time + 0.25;
      b.lastTouchTeam = p.teamIndex; b.lastTouchId = p.id;
      p.kickTimer = 0.2;
      p.stats.blocks = (p.stats.blocks ?? 0) + 1;
      this.emit({ type: 'block', playerId: p.id, team: p.teamIndex });
      return;
    }
  },

  /** A free kick struck straight into the defensive wall is blocked by it. */
  tryWallBlocks(prevX, prevY, prevZ) {
    const b = this.ball;
    if (!b.isShot || b.setPieceType !== 'freekick' || !b.setPieceWall?.length) return false;
    if (this.wallBlockSeq === b.shotSeq) return false;
    for (const w of b.setPieceWall) {
      const p = this.playersById[w.id];
      if (!p || p.sentOff) continue;
      if (!wallBlocksPath(w.x, w.z, prevX, prevY, prevZ, b.x, b.y, b.z)) continue;
      this.wallBlockSeq = b.shotSeq;
      // Deflect the ball off the wall and back into play.
      const side = w.x >= 0 ? 1 : -1;
      b.isShot = false;
      b.shotBy = null; b.shotTeam = null; b.assistCandidate = null; b.curve = 0;
      b.setPieceType = null; b.setPieceBy = null; b.setPieceWall = null;
      b.vx = side * (2.5 + this.rng() * 3) - b.vx * 0.2;
      b.vz = -Math.abs(b.vz) * 0.3;
      b.vy = 1.8 + this.rng() * 1.8;
      b.pickupLockId = p.id; b.pickupLockUntil = this.time + 0.25;
      b.lastTouchTeam = p.teamIndex; b.lastTouchId = p.id;
      p.kickTimer = 0.2;
      p.stats.blocks = (p.stats.blocks ?? 0) + 1;
      this.emit({ type: 'block', playerId: p.id, team: p.teamIndex, wall: true });
      return true;
    }
    return false;
  },

  /** AI attackers attack crosses and lofted passes with their head or a volley. */
  tryAerialShots() {
    const b = this.ball;
    if (b.owner || b.isShot || !b.inPass) return;
    if (b.passKind !== 'cross' && b.passKind !== 'loft') return;
    if (b.y < 0.6 || b.y > 2.9) return;
    const active = this.userControl !== 'ai' ? this.activePlayer() : null;
    if (!b.aerialRolls) b.aerialRolls = {};
    for (const p of this.players) {
      if (p.isGK || p.sentOff || p.stunTimer > 0 || (p.aerialCooldown ?? 0) > 0) continue;
      if (p === active) continue; // the user's player gets the chance to press SHOOT
      if (p.id === b.passFromId) continue; // the passer cannot head his own cross
      if (b.passTeam !== null && b.passTeam !== undefined && p.teamIndex !== b.passTeam) continue;
      if (b.aerialRolls[p.id]) continue;
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d > 2.6) continue;
      const goalDist = Math.abs(p.attackDir * FIELD.halfL - p.z);
      if (goalDist > 16) continue;
      b.aerialRolls[p.id] = true;
      let chance = 0.25 + (p.role === 'FWD' ? 0.2 : 0);
      if (p.playstyles?.includes('header') || p.playstyles?.includes('aerialfortress')) chance += 0.1;
      if (this.rng() >= chance) continue;
      if (this.tryAerialShot(p, 0, true)) return;
    }
  },

  tryPickups() {
    const b = this.ball;
    if (b.owner) return;
    const wasPass = b.inPass;
    const passTeam = b.passTeam;
    const targetId = b.passTargetId;
    // A through ball is chased into space: the intended receiver cannot claim
    // it while it is still flying past them toward the target point.
    const through = wasPass && b.passKind === 'through' && b.passTargetX != null;
    const throughSettled = !through
      || Math.hypot(b.x - b.passTargetX, b.z - b.passTargetZ) <= 2.5
      || Math.hypot(b.vx, b.vz) < 11;

    const activeUser = this.userControl !== 'ai' ? this.activePlayer() : null;
    const canUse = (p) => {
      if (p.sentOff || p.stunTimer > 0 || p.kickTimer > 0 || p.lungeTimer > 0) return false;
      if (b.pickupLockId === p.id && this.time < b.pickupLockUntil) return false;
      // A free-kick wall blocks the shot; it does not catch it.
      if (b.isShot && b.setPieceType === 'freekick' && b.setPieceWall?.some((w) => w.id === p.id)) return false;
      // Do not trap a high cross for the user: leave it in the air so a SHOOT
      // press can turn it into a header or a volley.
      if (p === activeUser && b.inPass && b.passKind === 'cross' && b.y > 1.0) return false;
      // A keeper cannot pluck a high cross or lofted pass out of the air at
      // full stretch: he can only claim those once they drop to him.
      let maxH = p.isGK ? 1.85 : 2.2;
      if (p.isGK && b.inPass && (b.passKind === 'cross' || b.passKind === 'loft')) maxH = 1.05;
      return b.y - FIELD.ballR <= maxH;
    };

    // Intended receiver gets first claim.
    if (wasPass && targetId && throughSettled) {
      const tgt = this.playersById[targetId];
      if (tgt && b.passTeam === tgt.teamIndex && canUse(tgt)) {
        const reach = 1.3 + (tgt.attrs.dribbling - 60) * 0.004 + (b.passKind === 'cross' ? 0.25 : 0)
          + receiveReachBonus(tgt, { high: b.y > 1.1, pass: true });
        if (Math.hypot(b.x - tgt.x, b.z - tgt.z) <= reach) {
          this.handleReception(tgt, false);
          return;
        }
      }
    }

    let cand = null;
    let candD = Infinity;
    let candIntercept = false;
    for (const p of this.players) {
      if (!canUse(p)) continue;
      if (through && !throughSettled && p.id === targetId) continue;
      let radius = 0.86;
      let intercept = false;
      if (p.isGK) {
        const ownGoalZ = -p.attackDir * FIELD.halfL;
        const inBox = Math.abs(p.x) < FIELD.boxHalfW && Math.abs(b.z - ownGoalZ) < FIELD.boxDepth;
        if (!inBox) continue;
        // Live shots belong to the save logic, so a keeper does not silently
        // vacuum up a shot (or a chip dropping over him). Once the ball hits
        // the post, he can claim the rebound.
        if (b.isShot && this.postSeq !== b.shotSeq) continue;
        radius = 1.0 + gkPickupRadiusBonus(p);
      } else if (wasPass && p.teamIndex !== passTeam) {
        // Interceptions need a close read of the lane: a tight radius, no "magnet".
        radius = 0.42 + (p.attrs.defending - 60) * 0.004 + ((p.team.style.intercept ?? 1) - 1) * 0.85;
        radius += interceptRadiusBonus(p);
        radius += receiveReachBonus(p, { high: b.y > 1.1 });
        radius = Math.max(0.26, radius * (this.preset?.aiIntercept ?? 1));
        if (b.y - FIELD.ballR > 0.85 && radius < 0.86) continue;
        intercept = true;
      } else if (!p.isGK) {
        radius += receiveReachBonus(p, { high: b.y > 1.1, pass: wasPass && p.teamIndex === passTeam });
      }
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d <= radius && d < candD) {
        cand = p; candD = d; candIntercept = intercept;
      }
    }
    if (cand) {
      // If the ball was passed to a team-mate but an opponent is closer, it is an interception.
      const isIntercept = wasPass && cand.teamIndex !== passTeam && candIntercept;
      this.handleReception(cand, isIntercept);
    }
  },

  handleReception(p, intercepted) {
    const b = this.ball;
    const wasPass = b.inPass;
    const passTeam = b.passTeam;
    const fromId = b.passFromId;

    this.giveBall(p, intercepted ? 'intercept' : 'receive');

    if (wasPass && fromId) {
      const passer = this.playersById[fromId];
      if (p.teamIndex === passTeam) {
        if (passer && passer !== p) {
          passer.stats.passesCompleted++;
          passer.team.stats.passesCompleted++;
          this.recalcRating(passer);
          this.lastCompletedPass = { fromId, toId: p.id, team: p.teamIndex, time: this.time };
        }
      } else if (intercepted) {
        p.stats.interceptions++;
        p.team.stats.interceptions++;
        this.recalcRating(p);
        this.emit({ type: 'intercept', playerId: p.id, fromId, team: p.teamIndex });
      }
    }
  },
};

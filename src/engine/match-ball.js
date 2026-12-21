// Ball physics, goals, saves, posts, out-of-bounds restarts and pickups for the
// live match engine. Methods are mixed into MatchEngine.prototype by match.js.

import { FIELD, clamp } from './match-helpers.js';

const GRAVITY = 20;

/** Predict where the ball crosses a goal plane (z = planeZ) in flight. */
function predictAtPlane(b, planeZ) {
  if (Math.abs(b.vz) < 0.5) return null;
  const t = (planeZ - b.z) / b.vz;
  if (t < -0.02 || t > 1.2) return null;
  return {
    t,
    x: b.x + b.vx * t,
    y: b.y + b.vy * t - 0.5 * GRAVITY * t * t,
  };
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
      b.vx = 0; b.vy = 0; b.vz = 0;
      return;
    }

    const prevX = b.x;
    const prevY = b.y;
    const prevZ = b.z;

    b.vy -= GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;

    const drag = Math.exp(-0.16 * dt);
    b.vx *= drag; b.vz *= drag;

    if (b.y <= FIELD.ballR) {
      b.y = FIELD.ballR;
      if (b.vy < -1.4) b.vy = -b.vy * 0.5; else b.vy = 0;
      const roll = Math.exp(-1.15 * dt);
      b.vx *= roll; b.vz *= roll;
      if (Math.abs(b.vx) < 0.05) b.vx = 0;
      if (Math.abs(b.vz) < 0.05) b.vz = 0;
    }

    this.resolvePosts();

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

    const pred = predictAtPlane(b, ownGoalZ);
    if (!pred) return;
    const onTarget = Math.abs(pred.x) <= FIELD.goalHalfW + 0.35 && pred.y <= FIELD.goalH + 0.3 && pred.y >= -0.3;
    if (!onTarget) return;

    const speed = Math.hypot(b.vx, b.vz, b.vy);
    const hd = Math.hypot(b.x - gk.x, b.z - gk.z);
    const reach = 1.28 + (gk.attrs.defending - 60) * 0.012 + (speed > 26 ? 0.28 : 0);
    if (hd > reach) return;

    // One attempt per shot.
    b.lastSavedSeq = b.shotSeq;
    const shooter = b.shotBy ? this.playersById[b.shotBy] : null;
    if (shooter) this.markShotOnTarget(shooter);

    let chance = 0.72 + (gk.attrs.defending - 68) * 0.008;
    chance -= clamp((speed - 22) * 0.01, 0, 0.16);
    chance -= (Math.abs(pred.x) / FIELD.goalHalfW) * 0.12;
    chance += (1 - clamp(pred.t, 0, 0.8)) * 0.05;
    if (gk.teamIndex === 1) chance *= Math.sqrt(this.diff.aiAccuracy);
    else chance /= Math.sqrt(this.diff.aiAccuracy);
    chance = clamp(chance, 0.3, 0.94);

    gk.diveTimer = 0.38;
    gk.diveDirX = Math.sign(pred.x - gk.x) || 1;

    if (this.rng() >= chance) return;

    gk.stats.saves++;
    defTeam.stats.saves++;
    this.recalcRating(gk);

    const canCatch = this.rng() < clamp((0.68 - (speed - 20) * 0.015) * (this.preset?.keeperCatch ?? 1), 0.32, 0.88);
    if (canCatch) {
      this.giveBall(gk, 'save');
      gk.holdTimer = 0.9;
      this.emit({ type: 'save', playerId: gk.id, team: gk.teamIndex, catch: true });
    } else {
      const side = (pred.x - gk.x) >= 0 ? 1 : -1;
      b.isShot = false;
      b.passTeam = null;
      b.passTargetId = null;
      b.passFromId = null;
      b.shotBy = null;
      b.shotTeam = null;
      b.assistCandidate = null;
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

    const goal = {
      type: 'goal',
      team: teamIndex,
      scorerId: scorer?.id ?? null,
      scorerName: scorer?.name ?? 'Unknown',
      assistId: assist?.id ?? null,
      assistName: assist?.name ?? null,
      ownGoal,
      minute: this.getMinute(),
      score: [this.teams[0].score, this.teams[1].score],
    };

    b.owner = null;
    b.inPass = false;
    b.isShot = false;
    b.passTeam = null;
    b.passTargetId = null;
    b.passFromId = null;
    b.passKind = null;
    b.vx = 0; b.vy = 0; b.vz = 0;

    this.phase = 'goal';
    this.goalTimer = 2.4;
    this.kickoffTeam = 1 - teamIndex;
    this.lastCompletedPass = null;
    this.lastGoal = goal;
    for (const p of this.players) p.celebrate = p.teamIndex === teamIndex;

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
    b.vx = 0; b.vy = 0; b.vz = 0;
    b.x = x; b.z = z; b.y = FIELD.ballR;
    b.pickupLockId = null;
    b.lastTouchTeam = null;
    b.lastTouchId = null;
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

    for (const o of this.teams[1 - teamIndex].outfield) {
      const dx = o.x - bx;
      const dz = o.z - bz;
      const d = Math.hypot(dx, dz) || 1;
      if (d < 3.4) {
        const push = 3.4 - d;
        o.x = clamp(o.x + (dx / d) * push, -halfW + 1, halfW - 1);
        o.z = clamp(o.z + (dz / d) * push, -halfL + 1, halfL - 1);
      }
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
    this.setPiece = { type: 'corner', team: teamIndex, takerId: taker.id, until: this.time + 4.2 };
    this.emit({ type: 'corner', team: teamIndex });
  },

  // -----------------------------------------------------------------------
  // Pickups and receptions
  // -----------------------------------------------------------------------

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

    const canUse = (p) => {
      if (p.stunTimer > 0 || p.kickTimer > 0 || p.lungeTimer > 0) return false;
      if (b.pickupLockId === p.id && this.time < b.pickupLockUntil) return false;
      const maxH = p.isGK ? 2.5 : 2.2;
      return b.y - FIELD.ballR <= maxH;
    };

    // Intended receiver gets first claim.
    if (wasPass && targetId && throughSettled) {
      const tgt = this.playersById[targetId];
      if (tgt && b.passTeam === tgt.teamIndex && canUse(tgt)) {
        const reach = 1.3 + (tgt.attrs.dribbling - 60) * 0.004 + (b.passKind === 'cross' ? 0.25 : 0);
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
        radius = 1.0;
      } else if (wasPass && p.teamIndex !== passTeam) {
        // Interceptions need a close read of the lane: a tight radius, no "magnet".
        radius = 0.42 + (p.attrs.defending - 60) * 0.004 + ((p.team.style.intercept ?? 1) - 1) * 0.85;
        radius = Math.max(0.26, radius * (this.preset?.aiIntercept ?? 1));
        if (b.y - FIELD.ballR > 0.85) continue;
        intercept = true;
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

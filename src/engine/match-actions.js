// Player input actions and ball-striking / tackling for the live match engine.
// Methods are mixed into MatchEngine.prototype by match.js.

import {
  FIELD, clamp, dist2, baseSpeed, staminaFactor, laneStats, norm2,
} from './match-helpers.js';
import { TIMED_ZONE, SHOT_TYPES } from '../data/gameplay.js';

export default {
  // -----------------------------------------------------------------------
  // User input
  // -----------------------------------------------------------------------

  handleUserActions(input, dt) {
    const p = this.activePlayer();
    if (!p) return;
    if (p.stunTimer > 0) { this.userCharge = 0; this.userShootArmed = false; return; }

    if (input.switchPlayer && this.userControl === 'team') this.manualSwitch();

    const hasBall = this.ball.owner === p;
    const possTeam = this.getPossTeam();

    if (hasBall) {
      // Only a shoot press that started while this player had the ball can
      // release a shot; holding a shoot key off the ball and releasing on
      // possession does nothing. Each shoot button sets the shot type.
      if (input.shootDown) {
        this.userShootArmed = true;
        this.userShotType = SHOT_TYPES[input.shotType] ? input.shotType : 'normal';
      }
      if (input.shootHeld) this.userCharge = Math.min(1, this.userCharge + dt / 0.8);
      if (input.shootUp) {
        const armed = this.userShootArmed || this.userCharge > 0.01;
        this.userShootArmed = false;
        if (armed) {
          // Timed finishing: release inside the green window for a cleaner strike.
          const timed = this.userCharge >= TIMED_ZONE.min && this.userCharge <= TIMED_ZONE.max;
          const charge = Math.max(0.22, this.userCharge);
          const shotType = SHOT_TYPES[this.userShotType] ? this.userShotType : 'normal';
          this.userCharge = 0;
          this.shoot(p, charge, input.mx, false, { timed, shotType });
        }
      } else if (input.through) {
        this.userThroughPass(p, input);
      } else if (input.pass) {
        this.userPass(p, input);
      }
      return;
    }

    this.userCharge = 0;
    this.userShootArmed = false;
    const defending = possTeam !== 0;

    if (input.shootDown && defending) {
      this.startSlideTackle(p, input);
    }
    if (input.pass || (input.through && this.userControl === 'pro')) {
      if (this.userControl === 'pro' && this.ball.owner && this.ball.owner.teamIndex === 0 && this.ball.owner !== p) {
        this.callForPass(p);
      } else if (defending) {
        this.startLungeTackle(p, input);
      }
    }
  },

  userControlPlayer(p, dt, input) {
    const hasBall = this.ball.owner === p;
    if (p.stunTimer > 0) {
      p.vx = 0; p.vz = 0; p.sprinting = false;
      return;
    }
    if (p.lungeTimer > 0) {
      const sp = baseSpeed(p) * 1.55 * staminaFactor(p) + 1.2;
      p.vx = p.lungeDirX * sp;
      p.vz = p.lungeDirZ * sp;
      p.sprinting = true;
      return;
    }
    if (p.slideTimer > 0) {
      const sp = baseSpeed(p) * 1.85 * staminaFactor(p) + 1.5;
      p.vx = p.slideDirX * sp;
      p.vz = p.slideDirZ * sp;
      p.sprinting = true;
      return;
    }
    const mx = input.mx;
    const mz = input.mz;
    if (mx !== 0 || mz !== 0) {
      const n = norm2(mx, mz);
      const sprint = !!input.sprint && p.stamina > 2;
      let sp = baseSpeed(p) * staminaFactor(p) * (hasBall ? 0.94 : 1.0);
      if (sprint) sp *= 1.24;
      p.vx = n.x * sp;
      p.vz = n.z * sp;
      p.dirX = n.x;
      p.dirZ = n.z;
      p.sprinting = sprint;
    } else {
      const damp = Math.max(0, 1 - dt * 13);
      p.vx *= damp;
      p.vz *= damp;
      p.sprinting = false;
    }
  },

  callForPass(p) {
    if (this.time < this.callCooldown) return;
    const owner = this.ball.owner;
    if (!owner || owner.teamIndex !== 0 || owner === p) return;
    const d = dist2(owner.x, owner.z, p.x, p.z);
    if (d > 34) {
      this.emit({ type: 'callDenied', reason: 'far' });
      return;
    }
    this.callCooldown = this.time + 1.1;
    this.forcePass = { targetId: p.id, until: this.time + 0.85 };
    if (owner.isGK) owner.holdTimer = Math.min(owner.holdTimer, 0.12);
    this.emit({ type: 'call', playerId: p.id });
  },

  // -----------------------------------------------------------------------
  // Passing
  // -----------------------------------------------------------------------

  userPass(p, input) {
    const target = this.pickUserPassTarget(p, input);
    if (!target) return;
    const d = dist2(p.x, p.z, target.x, target.z);
    const lofted = d > 23 || (target.role === 'FWD' && d > 16 && Math.abs(target.z - p.z) > 9);
    this.passTo(p, target, { lofted, user: true });
  },

  userThroughPass(p, input) {
    const target = this.pickThroughTarget(p, input);
    if (!target) {
      // No forward option: fall back to a normal pass so the button always does something.
      this.userPass(p, input);
      return;
    }
    const d = dist2(p.x, p.z, target.x, target.z);
    this.passTo(p, target, { through: true, lofted: false, user: true, loftHint: d > 26 });
  },

  pickThroughTarget(p, input) {
    const opps = this.teams[1 - p.teamIndex].outfield;
    let ux = input.mx;
    let uz = input.mz;
    if (Math.hypot(ux, uz) < 0.15) { ux = p.dirX; uz = p.dirZ; }
    const desired = norm2(ux, uz);
    let best = null;
    let bestScore = -Infinity;
    for (const tm of p.team.players) {
      if (tm === p || tm.isGK) continue;
      const dx = tm.x - p.x;
      const dz = tm.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 3.6 || d > 38) continue;
      const run = tm.role === 'FWD' ? 8.2 : 5.8;
      const tx = clamp(tm.x * 0.82 + p.x * 0.18, -FIELD.halfW + 1.2, FIELD.halfW - 1.2);
      const tz = clamp(tm.z + p.attackDir * run, -FIELD.halfL + 1.4, FIELD.halfL - 1.4);
      const lane = laneStats(p.x, p.z, tx, tz, opps);
      const dot = (dx * desired.x + dz * desired.z) / d;
      const forward = (dz * p.attackDir) / d;
      const open = Math.min(lane.open, 9);
      let score = dot * 3.0 + forward * 2.2 - lane.risk * 1.35 + open * 0.18 - d * 0.02;
      if (tm.role === 'FWD') score += 0.55;
      if (tm.role === 'MID') score += 0.15;
      if (forward < 0.05) score -= 1.4;
      if (d > 30) score -= 0.8;
      if (lane.open < 2.4) score -= 0.7;
      if (score > bestScore) { bestScore = score; best = tm; }
    }
    return bestScore > -0.6 ? best : null;
  },

  pickUserPassTarget(p, input) {
    const b = this.ball;
    const opps = this.teams[1 - p.teamIndex].outfield;
    let ux = input.mx;
    let uz = input.mz;
    if (Math.hypot(ux, uz) < 0.15) { ux = p.dirX; uz = p.dirZ; }
    const desired = norm2(ux, uz);
    let best = null;
    let bestScore = -Infinity;
    for (const tm of p.team.players) {
      if (tm === p || tm.isGK) continue;
      const dx = tm.x - p.x;
      const dz = tm.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.3 || d > 36) continue;
      const tx = tm.x + tm.vx * 0.3;
      const tz = tm.z + tm.vz * 0.3;
      const lane = laneStats(p.x, p.z, tx, tz, opps);
      const dot = (dx * desired.x + dz * desired.z) / d;
      const forward = (dz * p.attackDir) / d;
      let score = dot * 4.3 - d * 0.03 + Math.min(lane.open, 7) * 0.2 - lane.risk * 1.15 + forward * 0.85;
      // Slightly favour progressive passes into the final third.
      if (tm.role === 'FWD' && forward > 0.3) score += 0.35;
      if (d > 28) score -= 1.2;
      if (score > bestScore) { bestScore = score; best = tm; }
    }
    if (!best) return null;
    // If the ball is in flight or at a set piece, still allow.
    void b;
    return best;
  },

  passTo(from, to, opts = {}) {
    if (!from || !to) return;
    const b = this.ball;
    const lofted = !!opts.lofted;
    const cross = !!opts.cross;
    const through = !!opts.through;
    const user = !!opts.user;

    let dx = to.x - from.x;
    let dz = to.z - from.z;
    let dist = Math.hypot(dx, dz) || 1;
    const lead = clamp(dist / 22, 0.12, 0.78);
    let tx = to.x + to.vx * lead;
    let tz = to.z + to.vz * lead;
    if (cross) tz += from.attackDir * 0.8;
    // Through balls are played into the space ahead of the runner, never at their feet.
    if (through) {
      const run = clamp(5.8 + dist * 0.14, 6.2, 10.5);
      tx = clamp(to.x + to.vx * lead * 1.2 + (0 - to.x) * 0.07, -FIELD.halfW + 0.8, FIELD.halfW - 0.8);
      tz = clamp(to.z + to.vz * lead + from.attackDir * run, -FIELD.halfL + 1, FIELD.halfL - 1);
    }
    tx = clamp(tx, -FIELD.halfW + 0.5, FIELD.halfW - 0.5);
    tz = clamp(tz, -FIELD.halfL + 0.7, FIELD.halfL - 0.7);
    dx = tx - from.x;
    dz = tz - from.z;
    dist = Math.hypot(dx, dz) || 1;

    let ux = dx / dist;
    let uz = dz / dist;

    const pressure = this.pressureCount(from.teamIndex, from.x, from.z, 2.6);
    const tidy = clamp((from.attrs.passing / 100) * (0.8 + 0.2 * staminaFactor(from)), 0.25, 1);
    let errMag;
    if (user) {
      errMag = 0.036 * (1.3 - tidy) * (1 + pressure * 0.32) * (lofted ? 1.28 : 1) * (through ? 1.16 : 1) / this.diff.userAssist;
    } else {
      errMag = 0.072 * (1.3 - tidy) * (1 + pressure * 0.4) * (lofted ? 1.55 : 1) * (through ? 1.22 : 1) * (0.8 + (from.team.style.passRisk ?? 0.7) * 0.35);
      if (from.teamIndex === 1) errMag /= this.diff.aiAccuracy;
    }
    const err = (this.rng() * 2 - 1) * Math.max(0.004, errMag);
    const cs = Math.cos(err);
    const sn = Math.sin(err);
    const rx = ux * cs - uz * sn;
    const rz = ux * sn + uz * cs;
    ux = rx; uz = rz;

    let speed;
    let vy;
    const aiSpeedMod = from.teamIndex === 1 ? Math.sqrt(this.diff.aiAccuracy) : 1;
    const presetPass = this.preset?.passSpeed ?? 1;
    if (cross) {
      speed = clamp(13 + dist * 0.55, 14.5, 22) * aiSpeedMod * presetPass;
      vy = clamp(4.2 + dist * 0.075, 4.6, 6.6);
    } else if (through) {
      speed = clamp(12.5 + dist * 0.95, 15.5, 29) * aiSpeedMod * presetPass;
      vy = opts.loftHint ? 1.9 : 0;
    } else if (lofted) {
      speed = clamp(10 + dist * 0.72, 13, 25) * aiSpeedMod * presetPass;
      vy = clamp(3.0 + dist * 0.075, 3.2, 6.3);
    } else {
      speed = clamp(10 + dist * 0.95, 12.5, 27) * aiSpeedMod * presetPass;
      vy = 0;
    }

    from.stats.passes++;
    from.team.stats.passes++;
    from.kickTimer = 0.24;
    from.dirX = ux;
    from.dirZ = uz;
    from.controlUntil = 0;
    from.decisionTimer = 0.35;

    b.owner = null;
    b.inPass = true;
    b.passTeam = from.teamIndex;
    b.passTargetId = to.id;
    b.passFromId = from.id;
    b.passKind = cross ? 'cross' : through ? 'through' : lofted ? 'loft' : 'ground';
    b.passTargetX = tx;
    b.passTargetZ = tz;
    b.isShot = false;
    b.shotBy = null;
    b.shotTeam = null;
    b.assistCandidate = null;
    b.curve = 0;
    b.vx = ux * speed;
    b.vz = uz * speed;
    b.vy = vy;
    if (vy > 0) b.y = Math.max(b.y, FIELD.ballR + 0.04);
    b.pickupLockId = from.id;
    b.pickupLockUntil = this.time + 0.34;
    b.lastTouchTeam = from.teamIndex;
    b.lastTouchId = from.id;

    this.teamInPossession = from.teamIndex;
    this.forcePass = null;
    this.userCharge = 0;
    this.emit({ type: 'pass', playerId: from.id, team: from.teamIndex, user, cross, lofted, through });
  },

  pressureCount(teamIndex, x, z, radius) {
    const opps = this.teams[1 - teamIndex].outfield;
    let n = 0;
    for (const o of opps) if (dist2(o.x, o.z, x, z) < radius) n++;
    return n;
  },

  // -----------------------------------------------------------------------
  // Shooting
  // -----------------------------------------------------------------------

  shoot(p, charge = 0.5, aimX = 0, isAI = false, opts = {}) {
    const timed = !!opts.timed && !isAI;
    const shotType = SHOT_TYPES[opts.shotType] ? opts.shotType : 'normal';
    const b = this.ball;
    const dir = p.attackDir;
    const goalZ = dir * FIELD.halfL;
    const oppIdx = 1 - p.teamIndex;
    const gk = this.teams[oppIdx].gk;
    const dxG = 0 - p.x;
    const dzG = goalZ - p.z;
    const dGoal = Math.hypot(dxG, dzG) || 1;

    let targetX;
    if (isAI) {
      const gx = gk ? gk.x : 0;
      let side;
      if (gx > 0.45) side = -1;
      else if (gx < -0.45) side = 1;
      else side = this.rng() < 0.5 ? -1 : 1;
      const corner = 0.9 + this.rng() * (FIELD.goalHalfW - 1.7);
      const aimSkill = clamp((p.attrs.shooting - 55) / 55, 0.2, 0.85);
      targetX = side * corner * (0.75 + aimSkill * 0.25);
    } else {
      const noAimJitter = Math.abs(aimX) < 0.12 ? (this.rng() - 0.5) * 1.2 : 0;
      targetX = clamp(aimX * 2.6 + p.dirX * 0.55 + noAimJitter, -FIELD.goalHalfW + 0.62, FIELD.goalHalfW - 0.62);
    }

    const pressure = this.pressureCount(p.teamIndex, p.x, p.z, 2.4);
    const tidy = clamp((p.attrs.shooting / 100) * (0.8 + 0.2 * staminaFactor(p)), 0.2, 1);
    const typeError = shotType === 'power' ? 1.42 : shotType === 'chip' ? 0.86 : shotType === 'curve' ? 1.12 : 1;
    let err = (isAI ? 0.26 : 0.105) * (1.38 - tidy)
      * (1 + pressure * 0.32 + dGoal * 0.017 + (1 - staminaFactor(p)) * 0.6)
      * (this.preset?.shotError ?? 1) * typeError;
    if (isAI) {
      if (p.teamIndex === 1) err /= this.diff.aiAccuracy;
    } else {
      err /= this.diff.userAssist;
      if (timed) err *= 0.62; // green timed finish: much tighter spread
    }

    // Speed and loft depend on the shot button. Curve shots also bend in the
    // air (lateral acceleration applied by updateBall), starting slightly
    // off-target so they curl back toward the aim point.
    let speed;
    let vy;
    let curveAccel = 0;
    let aimTargetX = targetX;
    if (isAI) {
      if (shotType === 'chip') {
        vy = clamp(8.4 + dGoal * 0.06 + this.rng() * 1.0, 8.6, 11);
        const tof = (2 * vy) / 20;
        speed = clamp((dGoal / Math.max(0.35, tof)) * 1.06, 10, 23);
      } else {
        speed = 23 + p.attrs.shooting * 0.07 + this.rng() * 2.5;
        if (shotType === 'power') speed *= 1.16;
        if (shotType === 'curve') speed *= 0.97;
        if (dGoal > 17) vy = this.rng() < 0.4 ? 2.8 + this.rng() * 1.5 : 0.7 + this.rng() * 1.3;
        else vy = 0.5 + this.rng() * 1.3;
        if (shotType === 'power') vy *= 0.72;
      }
      if (p.teamIndex === 1) speed *= Math.sqrt(this.diff.aiAccuracy);
    } else if (shotType === 'chip') {
      // Slow lofted shot that drops under the bar. It sails over a keeper who
      // has rushed off his line but is an easy catch if he stays home.
      vy = clamp(8.2 + charge * 1.8 + dGoal * 0.05, 8.4, 11.5);
      const tof = (2 * vy) / 20;
      speed = clamp((dGoal / Math.max(0.35, tof)) * 1.07, 10, 26);
    } else {
      speed = 20.5 + p.attrs.shooting * 0.06 + 8.5 * charge;
      if (shotType === 'power') {
        speed += 5.5 + charge * 2.0;
        vy = 0.5 + charge * 1.05;
      } else if (shotType === 'curve') {
        speed *= 0.96;
        vy = dGoal > 19 ? 1.5 + charge * 1.6 : 0.65 + charge * 1.35;
      } else {
        vy = dGoal > 19 ? 1.6 + charge * 1.8 : 0.7 + charge * 1.5;
      }
    }

    if (shotType === 'curve') {
      const tof = Math.min(1.0, dGoal / Math.max(speed, 8));
      const bend = clamp(8.5 + charge * 6 + (p.attrs.shooting - 60) * 0.05, 8, 15);
      // Bend away from the keeper when possible, so the ball curls past him.
      let side = Math.sign(targetX) || 1;
      if (gk) {
        const off = targetX - gk.x;
        side = Math.abs(off) > 0.25 ? Math.sign(off) : (this.rng() < 0.5 ? -1 : 1);
      }
      curveAccel = side * bend;
      const shift = Math.min(2.5, 0.46 * bend * tof * tof);
      aimTargetX = clamp(targetX - side * shift, -FIELD.goalHalfW - 0.2, FIELD.goalHalfW + 0.2);
    }

    let ux = (aimTargetX - p.x);
    let uz = (goalZ - p.z);
    const ul = Math.hypot(ux, uz) || 1;
    ux /= ul; uz /= ul;

    const a = (this.rng() * 2 - 1) * Math.max(0.006, err);
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    const rx = ux * cs - uz * sn;
    const rz = ux * sn + uz * cs;

    // Key pass & assist candidate from the last completed pass.
    const lcp = this.lastCompletedPass;
    if (lcp && lcp.team === p.teamIndex && this.time - lcp.time < 8 && lcp.fromId !== p.id) {
      const ap = this.playersById[lcp.fromId];
      if (ap) {
        ap.stats.keyPasses++;
        this.recalcRating(ap);
        b.assistCandidate = ap.id;
      }
    } else {
      b.assistCandidate = null;
    }

    p.stats.shots++;
    p.team.stats.shots++;
    p.kickTimer = 0.3;
    p.dirX = rx; p.dirZ = rz;
    p.controlUntil = 0;

    b.owner = null;
    b.inPass = false;
    b.passTeam = null;
    b.passTargetId = null;
    b.passFromId = null;
    b.passKind = null;
    b.isShot = true;
    b.shotBy = p.id;
    b.shotTeam = p.teamIndex;
    b.shotSeq = (b.shotSeq ?? 0) + 1;
    b.shotRange = dGoal;
    b.shotType = shotType;
    b.lastSavedSeq = null;
    b.curve = curveAccel;
    b.vx = rx * speed;
    b.vz = rz * speed;
    b.vy = vy;
    b.y = Math.max(b.y, FIELD.ballR + 0.04);
    b.pickupLockId = p.id;
    b.pickupLockUntil = this.time + 0.5;
    b.lastTouchTeam = p.teamIndex;
    b.lastTouchId = p.id;

    this.teamInPossession = p.teamIndex;
    this.userCharge = 0;
    this.emit({ type: 'shot', playerId: p.id, team: p.teamIndex, user: !isAI, timed, shotType });
  },

  markShotOnTarget(shooter) {
    if (!shooter) return;
    const seq = this.ball.shotSeq;
    if (seq == null || this.onTargetSeq === seq) return;
    this.onTargetSeq = seq;
    shooter.stats.shotsOnTarget++;
    shooter.team.stats.shotsOnTarget++;
    this.recalcRating(shooter);
  },

  clearBall(p) {
    const b = this.ball;
    const dir = p.attackDir;
    b.owner = null;
    b.inPass = false;
    b.passTeam = null;
    b.passTargetId = null;
    b.passFromId = null;
    b.isShot = false;
    b.shotBy = null;
    b.shotTeam = null;
    b.assistCandidate = null;
    b.vx = (this.rng() - 0.5) * 10;
    b.vz = dir * (17 + this.rng() * 4);
    b.vy = 5.2 + this.rng() * 1.2;
    b.curve = 0;
    b.y = Math.max(b.y, FIELD.ballR + 0.05);
    b.pickupLockId = p.id;
    b.pickupLockUntil = this.time + 0.45;
    b.lastTouchTeam = p.teamIndex;
    b.lastTouchId = p.id;
    p.kickTimer = 0.28;
    this.teamInPossession = p.teamIndex;
    this.emit({ type: 'pass', playerId: p.id, team: p.teamIndex, clear: true });
  },

  // -----------------------------------------------------------------------
  // Tackling
  // -----------------------------------------------------------------------

  startLungeTackle(p, input) {
    if (p.tackleCooldown > 0 || p.lungeTimer > 0 || p.slideTimer > 0 || p.stunTimer > 0) return;
    const b = this.ball;
    let dx = b.x + b.vx * 0.12 - p.x;
    let dz = b.z + b.vz * 0.12 - p.z;
    const bl = Math.hypot(dx, dz);
    if (bl > 0.01) { dx /= bl; dz /= bl; } else { dx = p.dirX; dz = p.dirZ; }
    if (Math.hypot(input.mx, input.mz) > 0.2) {
      const n = norm2(input.mx, input.mz);
      dx = dx * 0.55 + n.x * 0.45;
      dz = dz * 0.55 + n.z * 0.45;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
    }
    p.lungeTimer = 0.26;
    p.lungeResolved = false;
    p.lungeDirX = dx;
    p.lungeDirZ = dz;
    p.dirX = dx; p.dirZ = dz;
    p.tackleCooldown = 0.65;
    p.controlUntil = 0;
    p.kickTimer = 0;
    this.emit({ type: 'tackleStart', kind: 'lunge', playerId: p.id });
  },

  startSlideTackle(p, input) {
    if (p.tackleCooldown > 0 || p.lungeTimer > 0 || p.slideTimer > 0 || p.stunTimer > 0) return;
    const b = this.ball;
    let dx = b.x + b.vx * 0.22 - p.x;
    let dz = b.z + b.vz * 0.22 - p.z;
    const bl = Math.hypot(dx, dz);
    if (bl > 0.01) { dx /= bl; dz /= bl; } else { dx = p.dirX; dz = p.dirZ; }
    if (Math.hypot(input.mx, input.mz) > 0.2) {
      const n = norm2(input.mx, input.mz);
      dx = dx * 0.75 + n.x * 0.25;
      dz = dz * 0.75 + n.z * 0.25;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
    }
    p.slideTimer = 0.44;
    p.slideResolved = false;
    p.slideSucceeded = false;
    p.slideDirX = dx;
    p.slideDirZ = dz;
    p.dirX = dx; p.dirZ = dz;
    p.tackleCooldown = 0.95;
    p.controlUntil = 0;
    p.kickTimer = 0;
    this.emit({ type: 'tackleStart', kind: 'slide', playerId: p.id });
  },

  resolveUserTackle() {
    if (this.userControl === 'ai') return;
    const p = this.activePlayer();
    if (!p) return;
    const b = this.ball;
    const owner = b.owner;

    const tryTackle = (kind) => {
      if (!owner || owner.teamIndex === p.teamIndex || owner.isGK) return;
      const reach = kind === 'slide' ? 2.35 : 2.05;
      const d = dist2(p.x, p.z, b.x, b.z);
      if (d > reach) return;
      if (this.time < owner.controlUntil) return;
      const base = kind === 'slide' ? 0.68 : 0.58;
      const styleBonus = p.team.style.tackleBonus ?? 0;
      let chance = base + (p.attrs.defending - owner.attrs.dribbling) * 0.006 + styleBonus
        + (this.preset?.manualTackle ?? 0) + (this.diff.userAssist - 1) * 0.12;
      if (owner.isPro) chance *= 0.92;
      chance = clamp(chance, 0.25, 0.93);
      if (kind === 'slide') p.slideResolved = true; else p.lungeResolved = true;
      if (this.rng() < chance) {
        if (kind === 'slide') {
          p.slideSucceeded = true;
          p.slideTimer = 0;
          p.stunTimer = Math.max(p.stunTimer, 0.24);
        } else {
          p.lungeTimer = 0;
        }
        this.stealBall(p, owner, kind);
      } else if (kind === 'lunge') {
        p.lungeTimer = Math.min(p.lungeTimer, 0.08);
        p.tackleCooldown += 0.3;
      }
    };

    if (p.lungeTimer > 0 && !p.lungeResolved) tryTackle('lunge');
    if (p.slideTimer > 0 && !p.slideResolved && !p.slideSucceeded) tryTackle('slide');
  },

  resolveAITackles() {
    const owner = this.ball.owner;
    if (!owner || owner.isGK) return;
    const oppTeam = this.teams[1 - owner.teamIndex];
    const userActive = this.userControl !== 'ai' ? this.activePlayer() : null;
    for (const p of oppTeam.outfield) {
      if (p === userActive) continue;
      if (p.tackleCooldown > 0 || p.stunTimer > 0 || p.lungeTimer > 0 || p.slideTimer > 0) continue;
      if (this.time < owner.controlUntil) continue;
      const d = dist2(p.x, p.z, this.ball.x, this.ball.z);
      if (d > 1.45) continue;
      p.tackleCooldown = 1.15 + this.rng() * 0.4;
      let chance = 0.25 + (p.attrs.defending - owner.attrs.dribbling) * 0.006 + (p.team.style.tackleBonus ?? 0);
      chance *= this.preset?.aiAutoTackle ?? 1;
      if (oppTeam.index === 1) chance += 0.035 * (this.diff.aiPress - 1);
      if (owner.isPro) chance *= 0.9;
      chance = clamp(chance, 0.06, 0.5);
      if (this.rng() < chance) {
        this.stealBall(p, owner, 'tackle');
        return;
      }
      p.kickTimer = 0.12;
    }
  },

  stealBall(p, from, kind) {
    const b = this.ball;
    p.stats.tackles++;
    p.team.stats.tackles++;
    from.kickTimer = 0.2;
    from.controlUntil = 0;
    from.tackleCooldown = Math.max(from.tackleCooldown, 0.8);
    p.tackleCooldown = Math.max(p.tackleCooldown, 0.75);
    b.inPass = false;
    b.isShot = false;
    b.passTargetId = null;
    b.passFromId = null;
    b.passTeam = null;
    b.shotBy = null;
    b.shotTeam = null;
    b.assistCandidate = null;
    this.giveBall(p, 'steal');
    p.controlUntil = this.time + 0.5;
    this.recalcRating(p);
    this.emit({ type: 'steal', playerId: p.id, fromId: from.id, team: p.teamIndex, kind });
  },

  giveBall(p, reason = 'pickup') {
    const b = this.ball;
    const prevTeam = this.teamInPossession;
    b.owner = p;
    b.vx = 0; b.vy = 0; b.vz = 0; b.curve = 0;
    b.y = FIELD.ballR;
    b.inPass = false;
    b.passTeam = null;
    b.passTargetId = null;
    b.passFromId = null;
    b.passKind = null;
    b.isShot = false;
    b.shotBy = null;
    b.shotTeam = null;
    b.assistCandidate = null;
    b.pickupLockId = null;
    b.lastTouchTeam = p.teamIndex;
    b.lastTouchId = p.id;

    p.stats.touches++;
    p.controlUntil = this.time + (p.isGK ? 0.9 : 0.42);
    p.decisionTimer = 0.12 + this.rng() * 0.22;
    if (p.isGK) p.holdTimer = 0.9;

    this.teamInPossession = p.teamIndex;
    this.userCharge = 0;

    if (prevTeam !== null && prevTeam !== p.teamIndex) {
      if (this.setPiece && this.setPiece.team !== p.teamIndex) this.setPiece = null;
      if (p.team.style.id === 'counter' && (b.z * p.attackDir) < 8) p.team.counterTimer = 2.8;
      for (const q of this.teams[prevTeam].outfield) {
        q.tackleCooldown = Math.max(q.tackleCooldown, 0.22);
      }
      this.lastCompletedPass = null;
    }
    void reason;
  },
};

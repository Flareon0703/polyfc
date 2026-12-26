// Player input actions and ball-striking / tackling for the live match engine.
// Methods are mixed into MatchEngine.prototype by match.js.

import {
  FIELD, clamp, dist2, baseSpeed, staminaFactor, laneStats, norm2, isUserChar, gkAttr,
  freeKickAttr, wallBlocksPath, classifyFreeKickShot, FREEKICK_SHOT_LABELS,
} from './match-helpers.js';
import { normalizeFoot } from '../data/players.js';
import { TIMED_ZONE, SHOT_TYPES } from '../data/gameplay.js';
import {
  shotErrorMul, shotSpeedMul, shotBendMul, lowDrivenActive,
  passErrorMul, passSpeedMul, tackleChanceBonus, foulChanceMul, stealResistMul,
  moveSpeedMul, controlHoldBonus, wantsThrowIn,
  gkDiveSpeedMul, gkMoveMul, gkHoldTimeMul,
} from './trait-effects.js';

const GRAVITY = 20;
const SET_PIECE_DRAG = 0.16;
const SET_PIECE_CURVE_DECAY = 0.35;
// Free kick shot types: speed, accuracy error, bow and late dip for each
// technique made by the drawn line.
const FREEKICK_SHOT_MODS = {
  normal: { speedMul: 1, errorMul: 1, bendMul: 1, dipAcc: 0, dipStart: 0.55 },
  inside: { speedMul: 1, errorMul: 0.92, bendMul: 1.08, dipAcc: 0, dipStart: 0.55 },
  outside: { speedMul: 1.07, errorMul: 1.08, bendMul: 0.92, dipAcc: 9, dipStart: 0.55 },
  knuckle: { speedMul: 1.09, errorMul: 1.18, bendMul: 1, dipAcc: 10, dipStart: 0.5 },
  knuckleDip: { speedMul: 1.05, errorMul: 1.24, bendMul: 1, dipAcc: 36, dipStart: 0.5 },
};
export { FREEKICK_SHOT_LABELS };

/** Solve a 3x3 linear system with Cramer's rule (null when singular). */
function solve3x3(r1, r2, r3, b) {
  const m = [r1, r2, r3];
  const det = (a) => a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1])
    - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0])
    + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const d = det(m);
  if (!Number.isFinite(d) || Math.abs(d) < 1e-12) return null;
  const rep = (col) => m.map((row, i) => row.map((v, j) => (j === col ? b[i] : v)));
  return [det(rep(0)) / d, det(rep(1)) / d, det(rep(2)) / d];
}

/**
 * Solve the launch for a drawn set-piece shot so the ball reaches
 * (targetX, targetY) on the goal plane while bowing sideways by `bend` metres
 * at mid-flight. A small numeric solve matches the engine's drag, curve decay
 * and discrete integration; the preview uses this same launch.
 */
function solveSetPieceLaunch({ ballX, ballY, ballZ, goalZ, targetX, targetY, bend, speed, dipAcc = 0, dipStartFrac = 0.55 }) {
  const dx0 = targetX - ballX;
  const dz0 = goalZ - ballZ;
  const D = Math.hypot(dx0, dz0) || 1e-6;
  const ux = dx0 / D;
  const uz = dz0 / D;
  // Lateral axis: a shot toward +z with a positive bend bows toward +x.
  const nx = uz;
  const nz = -ux;
  const T = clamp(D / Math.max(speed, 8), 0.12, 2.2);
  // Limit the bow to what a struck ball can bend in this flight time.
  const maxBend = Math.min(10, 5.2 * T);
  const bendWanted = clamp(bend, -maxBend, maxBend);
  const steps = Math.max(8, Math.round(T * 120));
  const dt = T / steps;
  const half = Math.floor(steps / 2);

  // Discrete unit responses of the engine physics (drag 0.16, curve decay 0.35):
  // ax = x response to initial vx, gx = x response to the curve acceleration,
  // zT/zH = z response to initial vz at the goal plane and at half time.
  let axT = 0; let axH = 0; let gxT = 0; let gxH = 0; let zT = 0; let zH = 0;
  {
    let x1 = 0; let v1 = 1;
    let x2 = 0; let v2 = 0; let c2 = 1;
    let z3 = 0; let v3 = 1;
    for (let i = 1; i <= steps; i++) {
      v2 += c2 * dt;
      c2 *= Math.exp(-SET_PIECE_CURVE_DECAY * dt);
      x1 += v1 * dt; x2 += v2 * dt; z3 += v3 * dt;
      const drag = Math.exp(-SET_PIECE_DRAG * dt);
      v1 *= drag; v2 *= drag; v3 *= drag;
      if (i === half) { axH = x1; gxH = x2; zH = z3; }
    }
    axT = x1; gxT = x2; zT = z3;
  }
  // Initial vz so the ball crosses the goal plane exactly at time T.
  const vz0 = dz0 / Math.max(zT, 1e-6);
  // The z path is fixed by T, so only vx and the curve shape the sideways bow.
  // Both are linear: x(T) = dx0 fixes vx for a chosen curve, and the bow at
  // T/2 fixes the curve analytically.
  const chordMidX = dx0 * 0.5;
  const chordMidZ = dz0 * 0.5;
  const ratioA = axH / Math.max(axT, 1e-6);
  const zMid = vz0 * zH;
  const K = gxH - gxT * ratioA;
  const baseLat = (dx0 * ratioA - chordMidX) * nx + (zMid - chordMidZ) * nz;
  const bendPerCurve = K * nx;
  const curveFor = (b) => (Math.abs(bendPerCurve) > 1e-9 ? (b - baseLat) / bendPerCurve : 0);
  let bendEff = bendWanted;
  let curve = curveFor(bendEff);
  let vx0 = (dx0 - curve * gxT) / Math.max(axT, 1e-6);
  const MAX_CURVE = 200; const MAX_VX = 38;
  for (let k = 0; k < 8; k++) {
    if (Number.isFinite(curve) && Math.abs(curve) <= MAX_CURVE && Math.abs(vx0) <= MAX_VX) break;
    bendEff *= 0.65;
    curve = curveFor(bendEff);
    vx0 = (dx0 - curve * gxT) / Math.max(axT, 1e-6);
  }
  if (!Number.isFinite(curve) || Math.abs(curve) > MAX_CURVE || Math.abs(vx0) > MAX_VX) {
    bendEff = 0; curve = 0; vx0 = dx0 / Math.max(axT, 1e-6);
  }
  const vy = (targetY - ballY + 0.5 * GRAVITY * T * T + 0.5 * GRAVITY * T * (1 / 90)) / T;
  // Late dip: the extra downward acceleration starts at tDip and pulls the
  // ball down faster near the end, so the launch rises a little higher.
  const tDip = T * dipStartFrac;
  const dipT = Math.max(0, T - tDip);
  const vyDip = vy + (0.5 * dipAcc * dipT * dipT + dipAcc * dipT * (1 / 120)) / T;
  return {
    vx: vx0, vy: vyDip, vz: vz0, curve, curveLate: 0, curveLateAt: 0,
    dip: dipAcc, dipAt: tDip, T, bend: bendEff,
  };
}

/**
 * Solve the launch for an S-shaped drawn free kick (a knuckleball): the ball
 * bows to `devEarly` at about 30% of the flight and to `devLate` at about 72%,
 * crosses the goal plane at the target, and dips late when `dipAcc` > 0. The
 * sideways physics is linear, so three unit responses (initial vx, early curve,
 * late curve) give a 3x3 system that is solved directly.
 */
function solveSetPieceSCurveLaunch({ ballX, ballY, ballZ, goalZ, targetX, targetY, devEarly, devLate, speed, dipAcc = 0, dipStartFrac = 0.5, flipFrac = 0.64 }) {
  const dx0 = targetX - ballX;
  const dz0 = goalZ - ballZ;
  const D = Math.hypot(dx0, dz0) || 1e-6;
  const nx = dz0 / D;
  const T = clamp(D / Math.max(speed, 8), 0.12, 2.2);
  // Fixed 1/120 s steps, exactly like simulateSetPiecePath, with the flight
  // time snapped to a step. This keeps the preview and the live flight true.
  const dt = 1 / 120;
  const steps = Math.max(8, Math.round(T * 120));
  const flightT = steps * dt;
  // Flip time on a step boundary so the solver, the preview and the live
  // physics switch the late curve on at the same step.
  const iFlip = Math.max(1, Math.min(steps - 1, Math.floor(steps * flipFrac)));
  const flipAt = iFlip * dt;
  // The early bow holds its width through the wall (about half the flight)
  // and the late bow peaks near the goal, so a knuckleball swings around the
  // wall and comes back to the target.
  const iA = Math.max(1, Math.floor(steps * 0.42));
  const iB = Math.min(steps - 1, Math.max(iA + 1, Math.floor(steps * 0.8)));
  // Unit responses of the same discrete physics that simulateSetPiecePath uses.
  const ax = new Array(steps + 1).fill(0);
  const g1 = new Array(steps + 1).fill(0);
  const g2 = new Array(steps + 1).fill(0);
  const az = new Array(steps + 1).fill(0);
  {
    let x1 = 0; let v1 = 1; let x2 = 0; let v2 = 0; let c2 = 1;
    let x3 = 0; let v3 = 0; let c3 = 1; let z3 = 0; let zv = 1;
    for (let i = 1; i <= steps; i++) {
      if (i >= iFlip) { v3 += c3 * dt; c3 *= Math.exp(-SET_PIECE_CURVE_DECAY * dt); }
      v2 += c2 * dt; c2 *= Math.exp(-SET_PIECE_CURVE_DECAY * dt);
      x1 += v1 * dt; x2 += v2 * dt; x3 += v3 * dt; z3 += zv * dt;
      const drag = Math.exp(-SET_PIECE_DRAG * dt);
      v1 *= drag; v2 *= drag; v3 *= drag; zv *= drag;
      ax[i] = x1; g1[i] = x2; g2[i] = x3; az[i] = z3;
    }
  }
  const azT = az[steps] || 1e-6;
  const vz0 = dz0 / azT;
  const safeNx = Math.abs(nx) > 0.05 ? nx : 0.05;
  let eDev = devEarly;
  let lDev = devLate;
  let sol = null;
  for (let k = 0; k < 8; k++) {
    const rA = dx0 * (az[iA] / azT) + eDev / safeNx;
    const rB = dx0 * (az[iB] / azT) + lDev / safeNx;
    sol = solve3x3(
      [ax[steps], g1[steps], g2[steps]],
      [ax[iA], g1[iA], g2[iA]],
      [ax[iB], g1[iB], g2[iB]],
      [dx0, rA, rB],
    );
    if (sol && Math.abs(sol[0]) <= 36 && Math.abs(sol[1]) <= 260 && Math.abs(sol[2]) <= 420) break;
    eDev *= 0.65;
    lDev *= 0.65;
    sol = null;
  }
  if (!sol) {
    // Too extreme to bend both ways in this flight time: fall back to one bend.
    return solveSetPieceLaunch({
      ballX, ballY, ballZ, goalZ, targetX, targetY, bend: (devEarly + devLate) * 0.5, speed, dipAcc, dipStartFrac,
    });
  }
  const tDip = flightT * dipStartFrac;
  const dipT = Math.max(0, flightT - tDip);
  const vy = (targetY - ballY + 0.5 * GRAVITY * flightT * flightT + 0.5 * GRAVITY * flightT * (1 / 90)
    + 0.5 * dipAcc * dipT * dipT + dipAcc * dipT * (1 / 120)) / flightT;
  return {
    vx: sol[0], vy, vz: vz0, curve: sol[1], curveLate: sol[2], curveLateAt: flipAt,
    dip: dipAcc, dipAt: tDip, T: flightT, bend: eDev, bend2: lDev,
  };
}

/** Launch for a drawn free kick with the shot type's speed, bow and dip. */
function buildFreeKickLaunch({ ballX, ballY, ballZ, goalZ, targetX, targetY, aim, shotType, speed }) {
  const mod = FREEKICK_SHOT_MODS[shotType] ?? FREEKICK_SHOT_MODS.normal;
  const effSpeed = speed * mod.speedMul;
  const bendMul = mod.bendMul ?? 1;
  const bend = (aim.bend ?? 0) * bendMul;
  const devEarly = (aim.bendEarly ?? 0) * bendMul;
  const devLate = (aim.bendLate ?? 0) * bendMul;
  const base = { ballX, ballY, ballZ, goalZ, targetX, targetY, speed: effSpeed };
  if (shotType === 'knuckle' || shotType === 'knuckleDip') {
    if (shotType === 'knuckleDip') {
      // Raise the dip until the ball climbs over the crossbar on the way and
      // then drops back under the bar into the goal.
      let launch = null;
      for (const dipAcc of [mod.dipAcc, 46, 58, 72, 90, 110]) {
        launch = solveSetPieceSCurveLaunch({ ...base, devEarly, devLate, dipAcc, dipStartFrac: mod.dipStart });
        const sim = simulateSetPiecePath(ballX, ballY, ballZ, goalZ, launch);
        if (sim.apex >= FIELD.goalH + 0.42) break;
      }
      return launch;
    }
    return solveSetPieceSCurveLaunch({ ...base, devEarly, devLate, dipAcc: mod.dipAcc, dipStartFrac: mod.dipStart });
  }
  return solveSetPieceLaunch({ ...base, bend, dipAcc: mod.dipAcc, dipStartFrac: mod.dipStart });
}

/** Predict a solved set-piece flight with the same physics as updateBall. */
function simulateSetPiecePath(ballX, ballY, ballZ, goalZ, launch, wallPts = []) {
  const dt = 1 / 120;
  let x = ballX; let y = ballY; let z = ballZ;
  let vx = launch.vx; let vy = launch.vy; let vz = launch.vz; let curve = launch.curve ?? 0;
  let curveLate = launch.curveLate ?? 0;
  let dip = launch.dip ?? 0;
  const curveLateAt = launch.curveLateAt ?? 0;
  const dipAt = launch.dipAt ?? 0;
  let flight = 0;
  let apex = y;
  const points = [{ x, y, z }];
  let wallHit = false;
  const maxSteps = Math.ceil((launch.T * 1.15 + 0.15) / dt);
  for (let i = 0; i < maxSteps; i++) {
    flight += dt;
    const px = x; const py = y; const pz = z;
    vy -= GRAVITY * dt;
    if (dip && flight >= dipAt - 1e-6) vy -= dip * dt;
    if (curve) {
      vx += curve * dt;
      curve *= Math.exp(-SET_PIECE_CURVE_DECAY * dt);
      if (Math.abs(curve) < 0.1) curve = 0;
    }
    if (curveLate && flight >= curveLateAt - 1e-6) {
      vx += curveLate * dt;
      curveLate *= Math.exp(-SET_PIECE_CURVE_DECAY * dt);
      if (Math.abs(curveLate) < 0.1) curveLate = 0;
    }
    x += vx * dt;
    y += vy * dt;
    z += vz * dt;
    const drag = Math.exp(-SET_PIECE_DRAG * dt);
    vx *= drag;
    vz *= drag;
    if (y > apex) apex = y;
    if (y <= FIELD.ballR) {
      y = FIELD.ballR;
      if (vy < -1.4) vy = -vy * 0.5; else vy = 0;
    }
    if (wallPts.length) {
      for (const w of wallPts) {
        if (wallBlocksPath(w.x, w.z, px, py, pz, x, y, z)) { wallHit = true; break; }
      }
    }
    if (z >= goalZ) {
      const span = z - pz;
      const t = span > 1e-6 ? (goalZ - pz) / span : 1;
      points.push({ x: px + (x - px) * t, y: Math.max(0, py + (y - py) * t), z: goalZ });
      break;
    }
    if (i % 4 === 0) points.push({ x, y, z });
  }
  return { points, wallHit, apex };
}

export default {
  // -----------------------------------------------------------------------
  // User input
  // -----------------------------------------------------------------------

  handleUserActions(input, dt) {
    const p = this.activePlayer();
    if (!p || p.sentOff) return;
    // Goalkeeper mode: only the keeper, with the save stick and distribution.
    if (this.userControl === 'gk') { this.gkUserActions(p, input, dt); return; }
    if (p.stunTimer > 0) { this.userCharge = 0; this.userShootArmed = false; return; }
    // User free kick or penalty: normal shoot/pass buttons do nothing. The shot
    // comes from the drawn aim line (strikeUserSetPiece).
    if (this.isUserSetPiece()) { this.userCharge = 0; this.userShootArmed = false; return; }

    if (input.switchPlayer && this.userControl === 'team') this.manualSwitch();

    const hasBall = this.ball.owner === p;
    const possTeam = this.getPossTeam();
    // During a penalty only the taker may act, and only to shoot.
    const penaltyLock = this.setPiece?.type === 'penalty';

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
      } else if (!penaltyLock && input.through) {
        this.userThroughPass(p, input);
      } else if (!penaltyLock && input.pass) {
        this.userPass(p, input);
      }
      return;
    }

    this.userCharge = 0;
    this.userShootArmed = false;
    if (penaltyLock) return;
    // A loose ball in the air: SHOOT turns it into a header or a volley.
    if (input.shootDown && this.tryAerialShot(p, input.mx ?? 0, false, { user: true })) return;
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
    if (p.isGK && this.userControl === 'gk') { this.userGkMove(p, dt, input); return; }
    if (p.stunTimer > 0) {
      p.vx = 0; p.vz = 0; p.sprinting = false;
      return;
    }
    // During a penalty the taker stays on the spot until the kick.
    if (this.setPiece?.type === 'penalty' && this.setPiece.takerId === p.id) {
      p.vx = 0; p.vz = 0; p.sprinting = false;
      p.x += (0 - p.x) * 0.3;
      p.z += (this.setPiece.spotZ - p.attackDir * 1.25 - p.z) * 0.3;
      return;
    }
    // User free kick: the taker stays behind the ball while you draw the shot line.
    if (this.isUserSetPiece() && this.setPiece.type === 'freekick' && this.setPiece.takerId === p.id) {
      const sp = this.setPiece;
      p.vx = 0; p.vz = 0; p.sprinting = false;
      p.x += ((sp.spotX ?? p.x) - p.x) * 0.3;
      p.z += ((sp.spotZ - p.attackDir * 0.6) - p.z) * 0.3;
      p.dirX = 0; p.dirZ = p.attackDir;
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
      let sp = baseSpeed(p) * staminaFactor(p) * (hasBall ? 0.94 : 1.0) * moveSpeedMul(p, { hasBall, sprinting: sprint });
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

  // -----------------------------------------------------------------------
  // Goalkeeper mode: user-controlled keeper
  // -----------------------------------------------------------------------

  /** With the ball: PASS rolls it to the best team-mate, SHOOT/THRU punts it clear. */
  gkUserActions(gk, input, dt) {
    const b = this.ball;
    if (gk.sentOff) return;
    if (b.owner === gk) {
      if (input.switchPlayer) { /* nothing to switch */ }
      if (input.pass || input.through) {
        const target = this.chooseGkPassTarget(gk);
        if (target) {
          const d = dist2(gk.x, gk.z, target.x, target.z);
          this.passTo(gk, target, { lofted: d > 18 });
        } else {
          this.clearBall(gk);
        }
      } else if (input.shootDown || input.shootUp) {
        this.clearBall(gk);
      }
      return;
    }
    // The right stick (or arrow keys) sets the dive direction for the save.
    const dv = input.dive;
    if (dv && dv.mag > 0.25 && gk.diveTimer <= 0 && gk.stunTimer <= 0 && gk.tackleCooldown <= 0.15) {
      this.startGkDive(gk, dv);
    }
  },

  startGkDive(gk, dv) {
    let wx = dv.wx ?? 0;
    let wz = dv.wz ?? 0;
    const l = Math.hypot(wx, wz);
    if (l < 0.01) return;
    const power = clamp(dv.mag ?? 1, 0.35, 1);
    gk.diveTimer = 0.42;
    gk.divePower = power;
    gk.diveDirX = wx / l;
    gk.diveDirZ = wz / l;
    gk.diveUp = clamp(dv.y ?? 0, 0, 1);
    gk.dirX = gk.diveDirX; gk.dirZ = gk.diveDirZ;
    gk.sprinting = false;
    gk.tackleCooldown = 0.5;
    this.emit({ type: 'dive', playerId: gk.id, team: gk.teamIndex });
  },

  userGkMove(gk, dt, input) {
    const dir = gk.attackDir;
    const ownGoalZ = -dir * FIELD.halfL;
    const hasBall = this.ball.owner === gk;
    if (gk.stunTimer > 0) { gk.vx = 0; gk.vz = 0; gk.sprinting = false; return; }
    if (gk.diveTimer > 0) {
      const diveAttr = clamp(0.9 + (gkAttr(gk, 'gkDiving') - 60) * 0.004, 0.85, 1.25);
      const sp = (5.5 + (gk.divePower ?? 0) * 6.5) * gkDiveSpeedMul(gk) * diveAttr;
      gk.vx = gk.diveDirX * sp;
      gk.vz = gk.diveDirZ * sp * 0.45;
      gk.sprinting = false;
    } else if (Math.hypot(input.mx, input.mz) > 0.01) {
      const n = norm2(input.mx, input.mz);
      const sprint = !!input.sprint && !hasBall && gk.stamina > 2;
      let sp = baseSpeed(gk) * staminaFactor(gk) * (hasBall ? 0.55 : 0.95) * gkMoveMul(gk) * moveSpeedMul(gk, { hasBall, sprinting: sprint });
      if (sprint) sp *= 1.18;
      gk.vx = n.x * sp;
      gk.vz = n.z * sp;
      gk.dirX = n.x; gk.dirZ = n.z;
      gk.sprinting = sprint;
    } else {
      const damp = Math.max(0, 1 - dt * 12);
      gk.vx *= damp;
      gk.vz *= damp;
      gk.sprinting = false;
    }
    if (gk.diveTimer <= 0 && Math.hypot(gk.vx, gk.vz) < 0.4) {
      const dx = this.ball.x - gk.x;
      const dz = this.ball.z - gk.z;
      const l = Math.hypot(dx, dz) || 1;
      gk.dirX = dx / l; gk.dirZ = dz / l;
    }
    // Stay inside the penalty area: move along the line, come out for the ball, never past the box.
    const prog = (gk.z - ownGoalZ) * dir;
    // On a pending penalty the keeper must stay near his line, like the taker on the spot.
    const penLock = this.setPiece?.type === 'penalty';
    const clampedProg = clamp(prog, 0.55, penLock ? 1.5 : FIELD.boxDepth + 1.4);
    if (clampedProg !== prog) gk.z = ownGoalZ + dir * clampedProg;
    gk.x = clamp(gk.x, -(FIELD.boxHalfW - 1.0), FIELD.boxHalfW - 1.0);
    // Do not hold the ball forever: distribute after a short pause.
    if (hasBall && !this.setPiece && this.time > gk.controlUntil + 3.4 * gkHoldTimeMul(gk)) {
      const target = this.chooseGkPassTarget(gk);
      if (target) {
        const d = dist2(gk.x, gk.z, target.x, target.z);
        this.passTo(gk, target, { lofted: d > 18 });
      } else {
        this.clearBall(gk);
      }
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
    // A corner is a cross into the box: pick the best attacker in there.
    if (this.setPiece?.type === 'corner' && this.setPiece.team === p.teamIndex) {
      const target = this.pickCornerTarget(p);
      if (target) {
        this.passTo(p, target, { lofted: true, cross: true, corner: true, user: true });
        return;
      }
    }
    const target = this.pickUserPassTarget(p, input);
    if (!target) return;
    const d = dist2(p.x, p.z, target.x, target.z);
    const lofted = d > 23 || (target.role === 'FWD' && d > 16 && Math.abs(target.z - p.z) > 9);
    this.passTo(p, target, { lofted, user: true });
  },

  /** Best team-mate to aim a corner at: closest to goal, central, forwards first. */
  pickCornerTarget(p) {
    const dir = p.team.attackDir;
    let best = null;
    let bestScore = -Infinity;
    for (const tm of p.team.outfield) {
      if (tm === p || tm.sentOff || tm.id === this.setPiece?.takerId) continue;
      const score = tm.z * dir + (tm.role === 'FWD' ? 6 : tm.role === 'MID' ? 2 : 0) - Math.abs(tm.x) * 0.3;
      if (score > bestScore) { bestScore = score; best = tm; }
    }
    return best;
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
      if (tm === p || tm.isGK || tm.sentOff) continue;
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
      if (tm === p || tm.isGK || tm.sentOff) continue;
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
    const corner = !!opts.corner;
    const through = !!opts.through;
    const user = !!opts.user;

    let dx = to.x - from.x;
    let dz = to.z - from.z;
    let dist = Math.hypot(dx, dz) || 1;
    const lead = clamp(dist / 22, 0.12, 0.78);
    let tx = to.x + to.vx * lead;
    let tz = to.z + to.vz * lead;
    if (cross && !corner) tz += from.attackDir * 0.8;
    // Corner crosses are aimed into the box, slightly in front of the target
    // so the attacker can run onto it and head or volley it.
    if (corner) {
      tx = tx * 0.85 + (this.rng() - 0.5) * 0.8;
      tz += from.attackDir * 0.3;
    }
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
    const tidyBase = clamp((from.attrs.passing / 100) * (0.8 + 0.2 * staminaFactor(from)), 0.25, 1);
    // A keeper's kicking attribute sharpens his distribution.
    const tidy = from.isGK ? clamp(tidyBase * (0.9 + gkAttr(from, 'gkKicking') * 0.0015), 0.25, 1) : tidyBase;
    const traited = isUserChar(from);
    const passCtx = { through, lofted, cross, dist, pressure, ground: !lofted && !cross && !through };
    let errMag;
    if (user) {
      errMag = 0.036 * (1.3 - tidy) * (1 + pressure * 0.32) * (lofted ? 1.28 : 1) * (through ? 1.16 : 1) / this.diff.userAssist;
    } else {
      errMag = 0.072 * (1.3 - tidy) * (1 + pressure * 0.4) * (lofted ? 1.55 : 1) * (through ? 1.22 : 1) * (0.8 + (from.team.style.passRisk ?? 0.7) * 0.35);
      if (from.teamIndex === 1) errMag /= this.diff.aiAccuracy;
    }
    if (traited) errMag *= passErrorMul(from, passCtx);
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
    if (corner) {
      // A floated cross worked out from the distance: it hangs in the air and
      // drops around head height at the target, even for a long diagonal ball.
      const y0 = Math.max(b.y ?? FIELD.ballR, FIELD.ballR);
      const v0 = clamp(11 + dist * 0.6, 16, 25) * aiSpeedMod * presetPass;
      const kd = Math.min(0.92, 0.16 * dist / Math.max(v0, 1));
      const tf = -Math.log(1 - kd) / 0.16;
      speed = v0;
      vy = clamp((1.8 - y0 + 0.5 * GRAVITY * tf * tf) / Math.max(tf, 0.15), 4, 16);
    } else if (cross) {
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
    if (traited) {
      speed *= passSpeedMul(from, { ...passCtx, throwin: this.setPiece?.type === 'throwin' && this.setPiece.takerId === from.id });
    }
    if (from.isGK) speed *= 0.92 + gkAttr(from, 'gkKicking') * 0.0012;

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
    b.isCornerCross = corner;
    b.aerialRolls = null;
    b.passTargetX = tx;
    b.passTargetZ = tz;
    b.isShot = false;
    b.shotBy = null;
    b.shotTeam = null;
    b.assistCandidate = null;
    b.curve = 0; b.curveLate = 0; b.curveLateAt = 0; b.dip = 0; b.dipAt = 0; b.flightT = 0; b.knuckle = false;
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
    b.setPieceType = null;
    b.setPieceBy = null;
    b.setPieceWall = null;
    if (corner) this.setPiece = null;
    else if (this.setPiece?.type === 'freekick' && this.setPiece.takerId === from.id) this.setPiece = null;
    this.clearWallFlags();
    this.emit({ type: 'pass', playerId: from.id, team: from.teamIndex, user, cross, lofted, through, corner });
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
    const traited = isUserChar(p);
    const setPieceShot = this.setPiece?.type === 'penalty' || (this.setPiece?.type === 'freekick' && this.setPiece.takerId === p.id);
    const shotCtx = { shotType, dGoal, charge, pressure, sinceReceive: this.time - (p.receivedAt ?? -10), setPiece: setPieceShot };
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
    if (traited) err *= shotErrorMul(p, shotCtx);

    // Speed and loft depend on the shot button. Curve shots also bend in the
    // air (lateral acceleration applied by updateBall), starting slightly
    // off-target so they curl back toward the aim point.
    let speed;
    let vy;
    let curveAccel = 0;
    let aimTargetX = targetX;
    if (isAI) {
      if (shotType === 'chip') {
        vy = clamp(7.8 + dGoal * 0.05 + this.rng() * 0.9, 8.0, 10.2);
        const tof = (2 * vy) / GRAVITY;
        speed = clamp((dGoal / Math.max(0.35, tof)) * 1.03, 9, 19.5);
      } else {
        speed = 18.5 + p.attrs.shooting * 0.055 + this.rng() * 2.0;
        if (shotType === 'power') speed *= 1.14;
        if (shotType === 'curve') speed *= 0.96;
        if (dGoal > 17) vy = this.rng() < 0.4 ? 2.8 + this.rng() * 1.5 : 0.7 + this.rng() * 1.3;
        else vy = 0.5 + this.rng() * 1.3;
        if (shotType === 'power') vy *= 0.72;
      }
      if (p.teamIndex === 1) speed *= Math.sqrt(this.diff.aiAccuracy);
    } else if (shotType === 'chip') {
      // Slow lofted shot that drops under the bar. It sails over a keeper who
      // has rushed off his line but is an easy catch if he stays home.
      vy = clamp(7.8 + charge * 1.6 + dGoal * 0.045, 8.0, 10.8);
      const tof = (2 * vy) / GRAVITY;
      speed = clamp((dGoal / Math.max(0.35, tof)) * 1.04, 9, 21.5);
    } else {
      speed = 17.0 + p.attrs.shooting * 0.05 + 6.8 * charge;
      if (shotType === 'power') {
        speed += 4.2 + charge * 1.5;
        vy = 0.5 + charge * 1.05;
      } else if (shotType === 'curve') {
        speed *= 0.95;
        vy = dGoal > 19 ? 1.5 + charge * 1.6 : 0.65 + charge * 1.35;
      } else {
        vy = dGoal > 19 ? 1.6 + charge * 1.8 : 0.7 + charge * 1.5;
      }
    }
    if (traited) {
      speed *= shotSpeedMul(p, shotCtx);
      // Low Driven Shot: normal and power shots stay low.
      if (lowDrivenActive(p, shotType)) vy *= 0.4;
    }

    if (shotType === 'curve') {
      const tof = Math.min(1.0, dGoal / Math.max(speed, 8));
      const bend = clamp(8.5 + charge * 6 + (p.attrs.shooting - 60) * 0.05, 8, 15) * (traited ? shotBendMul(p) : 1);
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
    b.curve = curveAccel; b.curveLate = 0; b.curveLateAt = 0; b.dip = 0; b.dipAt = 0; b.flightT = 0; b.knuckle = false;
    b.vx = rx * speed;
    b.vz = rz * speed;
    b.vy = vy;
    b.y = Math.max(b.y, FIELD.ballR + 0.04);
    b.pickupLockId = p.id;
    b.pickupLockUntil = this.time + 0.5;
    b.lastTouchTeam = p.teamIndex;
    b.lastTouchId = p.id;
    // A penalty or free kick ends the moment the taker strikes the ball.
    const spShot = setPieceShot ? this.setPiece : null;
    b.setPieceType = spShot ? spShot.type : null;
    b.setPieceBy = spShot ? p.id : null;
    b.setPieceWall = spShot?.type === 'freekick' ? this._snapshotWall(spShot) : null;
    if (spShot?.type === 'penalty') { this.setPiece = null; this.penalty = null; }
    else if (spShot?.type === 'freekick' && spShot.takerId === p.id) this.setPiece = null;
    this.clearWallFlags();

    this.teamInPossession = p.teamIndex;
    this.userCharge = 0;
    this.emit({ type: 'shot', playerId: p.id, team: p.teamIndex, user: !isAI, timed, shotType, setPiece: spShot ? spShot.type : null });
  },

  // -----------------------------------------------------------------------
  // Headers and volleys
  // -----------------------------------------------------------------------

  /** True when a loose ball in the air is close enough to strike first time. */
  canAerialShoot(p) {
    const b = this.ball;
    if (!p || !b || p.isGK || p.sentOff || p.stunTimer > 0) return false;
    if ((p.aerialCooldown ?? 0) > 0) return false;
    if (this.phase !== 'play' || b.owner || b.isShot) return false;
    if (this.setPiece?.type === 'penalty') return false;
    if (b.y < 0.55 || b.y > 2.95) return false;
    return Math.hypot(b.x - p.x, b.z - p.z) <= 2.9;
  },

  /**
   * First-time strike on an airborne ball: a header when the ball is high, a
   * volley when it is around waist height. Used by the user's SHOOT button and
   * by AI attackers on crosses and lofted passes.
   */
  tryAerialShot(p, aimX = 0, isAI = false, opts = {}) {
    if (!this.canAerialShoot(p)) return false;
    const b = this.ball;
    const type = opts.type || (b.y >= 1.45 ? 'header' : 'volley');
    if (type !== 'header' && type !== 'volley') return false;
    const dir = p.attackDir;
    const goalZ = dir * FIELD.halfL;
    const oppGk = this.teams[1 - p.teamIndex].gk;

    let targetX;
    if (Math.abs(aimX) > 0.15) {
      targetX = Math.sign(aimX) * (1.2 + Math.abs(aimX) * 1.7);
    } else if (oppGk && Math.abs(oppGk.x) > 0.35) {
      targetX = -Math.sign(oppGk.x) * 2.35;
    } else {
      targetX = (this.rng() < 0.5 ? -1 : 1) * 2.2;
    }
    const skill = type === 'header'
      ? (p.attrs.physical ?? 65) * 0.45 + (p.attrs.shooting ?? 65) * 0.4
      : (p.attrs.shooting ?? 65);
    const errSpan = (isAI ? 0.30 : 0.18) * (1.2 - clamp(skill / 100, 0, 1)) * (this.preset?.shotError ?? 1) * 3.5;
    targetX += (this.rng() * 2 - 1) * errSpan;
    targetX = clamp(targetX, -(FIELD.goalHalfW - 0.5), FIELD.goalHalfW - 0.5);

    const gx = targetX - b.x;
    const gz = goalZ - b.z;
    const dGoal = Math.hypot(gx, gz) || 1;
    let speed;
    if (type === 'header') {
      speed = 10.5 + (p.attrs.physical ?? 65) * 0.04 + (p.attrs.shooting ?? 65) * 0.03 + this.rng() * 1.5;
    } else {
      speed = 13.0 + (p.attrs.shooting ?? 65) * 0.05 + this.rng() * 2.0;
    }
    if (p.teamIndex === 1) speed *= Math.sqrt(this.diff.aiAccuracy);
    if (isUserChar(p)) {
      speed *= shotSpeedMul(p, {
        shotType: type, dGoal, charge: 0.5, pressure: 0,
        sinceReceive: this.time - (p.receivedAt ?? -10), setPiece: false,
      });
    }
    // Compute the vertical kick needed to arrive at a good height at the goal.
    const t = Math.max(0.12, dGoal / speed);
    const aimY = type === 'header' ? 0.35 + this.rng() * 1.1 : 0.5 + this.rng() * 1.2;
    const vy = clamp((aimY - b.y + 0.5 * GRAVITY * t * t) / t, -1.5, 8.5);

    // Pull the striker to the ball so the header or volley looks connected.
    const distP = Math.hypot(b.x - p.x, b.z - p.z);
    if (distP > 1.15) {
      const k = (distP - 1.15) / distP;
      p.x += (b.x - p.x) * k;
      p.z += (b.z - p.z) * k;
    }
    const ux = gx / dGoal;
    const uz = gz / dGoal;
    p.vx = 0; p.vz = 0; p.sprinting = false;
    p.dirX = ux; p.dirZ = uz;
    p.kickTimer = type === 'volley' ? 0.28 : 0;
    p.headerTimer = type === 'header' ? 0.4 : 0;
    p.aerialCooldown = 0.8;
    p.controlUntil = 0;
    p.decisionTimer = Math.max(p.decisionTimer ?? 0, 0.3);

    p.stats.shots++;
    p.team.stats.shots++;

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
    b.shotType = type;
    b.lastSavedSeq = null;
    b.curve = 0;
    b.vx = ux * speed;
    b.vz = uz * speed;
    b.vy = vy;
    b.y = Math.max(b.y, 0.66);
    b.pickupLockId = p.id;
    b.pickupLockUntil = this.time + 0.5;
    b.lastTouchTeam = p.teamIndex;
    b.lastTouchId = p.id;

    this.teamInPossession = p.teamIndex;
    this.forcePass = null;
    this.userCharge = 0;
    this.userShootArmed = false;
    this.emit({ type: 'shot', playerId: p.id, team: p.teamIndex, user: !isAI, shotType: type, aerial: type, timed: false });
    return true;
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
    const kick = p.isGK ? gkAttr(p, 'gkKicking') : 70;
    b.owner = null;
    b.inPass = false;
    b.passTeam = null;
    b.passTargetId = null;
    b.passFromId = null;
    b.passKind = null;
    b.isShot = false;
    b.shotBy = null;
    b.shotTeam = null;
    b.assistCandidate = null;
    b.setPieceType = null;
    b.setPieceBy = null;
    b.setPieceWall = null;
    b.vx = (this.rng() - 0.5) * (p.isGK ? 9 : 10);
    b.vz = dir * (17 + this.rng() * 4 + (kick - 70) * 0.05);
    b.vy = 5.2 + this.rng() * 1.2 + (kick - 70) * 0.008;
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
      chance += tackleChanceBonus(p, kind);
      chance *= stealResistMul(owner, this.pressureCount(owner.teamIndex, owner.x, owner.z, 2.6));
      chance = clamp(chance, 0.25, 0.95);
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
      } else {
        // Mistimed challenge: the referee may see a foul.
        if (kind === 'lunge') {
          p.lungeTimer = Math.min(p.lungeTimer, 0.08);
          p.tackleCooldown += 0.3;
        }
        this.maybeFoul(p, owner, kind);
      }
    };

    if (p.lungeTimer > 0 && !p.lungeResolved) tryTackle('lunge');
    if (p.slideTimer > 0 && !p.slideResolved && !p.slideSucceeded) tryTackle('slide');
  },

  resolveAITackles() {
    const owner = this.ball.owner;
    if (!owner || owner.isGK) return;
    const sp = this.setPiece;
    if (sp && (sp.type === 'freekick' || sp.type === 'penalty')) return;
    const oppTeam = this.teams[1 - owner.teamIndex];
    const userActive = this.userControl !== 'ai' ? this.activePlayer() : null;
    // Horror tackles: the opponent AI lunges in wildly against the user's team,
    // giving away free kicks and penalties instead of defending well. This only
    // happens in the opponent's half, so your free kicks come from that half.
    const oppHalf = owner.z * owner.team.attackDir > 0;
    const horrorMode = oppTeam.index === 1 && owner.teamIndex === 0 && oppHalf
      && (this.userControl === 'team' || this.userControl === 'pro');
    const ownGoalZ = -oppTeam.attackDir * FIELD.halfL;
    for (const p of oppTeam.outfield) {
      if (p === userActive || p.sentOff) continue;
      if (p.tackleCooldown > 0 || p.stunTimer > 0 || p.lungeTimer > 0 || p.slideTimer > 0) continue;
      const d = dist2(p.x, p.z, this.ball.x, this.ball.z);
      if (horrorMode) {
        // In the box the defenders panic: they dive in from further out and do
        // not wait for the attacker to settle the ball, so box fouls are common.
        const goalDist = (owner.z - ownGoalZ) * oppTeam.attackDir;
        const inBox = goalDist < FIELD.boxDepth && Math.abs(owner.x) < FIELD.boxHalfW;
        // Let an attacker who is driving at goal in the final third get into the
        // box: the panic foul comes inside instead of a free kick on the edge.
        const drive = owner.team.attackDir;
        const drivingIn = owner.dirZ * drive > 0.25 && owner.vz * drive > 1.0;
        const atBoxEdge = !inBox && goalDist < FIELD.boxDepth + 16
          && Math.abs(owner.x) < FIELD.boxHalfW + 6;
        if (atBoxEdge && drivingIn) continue;
        if (d > (inBox ? 3.2 : 2.15)) continue;
        if (!inBox && this.time < owner.controlUntil) continue;
        p.tackleCooldown = 0.45 + this.rng() * 0.3;
        p.kickTimer = 0.12;
        const slide = this.rng() < (p.role === 'FWD' ? 0.45 : 0.78);
        const hx = owner.x - p.x; const hz = owner.z - p.z; const hl = Math.hypot(hx, hz) || 1;
        // Very low chance to win the ball: this is a bad defender, not a good one.
        let winChance = 0.04 + (p.attrs.defending - owner.attrs.dribbling) * 0.003;
        winChance = clamp(winChance, 0.02, 0.22);
        if (this.rng() < winChance) {
          if (slide) {
            p.slideTimer = 0.32; p.slideSucceeded = true; p.slideDirX = hx / hl; p.slideDirZ = hz / hl;
          }
          this.stealBall(p, owner, slide ? 'slide' : 'tackle');
          return;
        }
        if (slide) {
          p.slideDirX = hx / hl; p.slideDirZ = hz / hl;
          p.slideTimer = 0.38; p.slideSucceeded = false; p.stunTimer = Math.max(p.stunTimer, 0.42);
          this.emit({ type: 'tackleStart', kind: 'slide', playerId: p.id });
        } else {
          p.lungeDirX = hx / hl; p.lungeDirZ = hz / hl;
          p.lungeTimer = 0.24; p.lungeResolved = true;
          this.emit({ type: 'tackleStart', kind: 'lunge', playerId: p.id });
        }
        // Mistimed horror challenge: almost always a foul (a penalty in the box).
        this.maybeFoul(p, owner, 'horror');
        return;
      }
      if (this.time < owner.controlUntil) continue;
      if (d > 1.45) continue;
      p.tackleCooldown = 1.15 + this.rng() * 0.4;
      let chance = 0.25 + (p.attrs.defending - owner.attrs.dribbling) * 0.006 + (p.team.style.tackleBonus ?? 0);
      chance *= this.preset?.aiAutoTackle ?? 1;
      if (oppTeam.index === 1) chance += 0.035 * (this.diff.aiPress - 1);
      if (owner.isPro) chance *= 0.9;
      chance *= stealResistMul(owner, this.pressureCount(owner.teamIndex, owner.x, owner.z, 2.6));
      chance += tackleChanceBonus(p, 'tackle');
      // Defenders and midfielders sometimes go to ground: a slide wins the ball
      // more often but also gives away more fouls.
      const slide = p.role !== 'FWD' && this.rng() < 0.18;
      if (slide) chance += 0.08;
      chance = clamp(chance, 0.06, 0.55);
      if (p.kickTimer <= 0 && this.rng() < chance) {
        if (slide) {
          const dx = owner.x - p.x; const dz = owner.z - p.z; const l = Math.hypot(dx, dz) || 1;
          p.slideTimer = 0.32; p.slideSucceeded = true; p.slideDirX = dx / l; p.slideDirZ = dz / l;
        }
        this.stealBall(p, owner, slide ? 'slide' : 'tackle');
        return;
      }
      p.kickTimer = 0.12;
      if (slide) {
        // Went to ground and missed: a chance of a foul.
        const dx = owner.x - p.x; const dz = owner.z - p.z; const l = Math.hypot(dx, dz) || 1;
        p.slideDirX = dx / l; p.slideDirZ = dz / l;
        p.slideTimer = 0.4; p.slideSucceeded = false; p.stunTimer = Math.max(p.stunTimer, 0.5);
        if (this.maybeFoul(p, owner, 'slide')) return;
      } else {
        this.maybeFoul(p, owner, 'tackle');
      }
    }
  },

  // -----------------------------------------------------------------------
  // Fouls and cards
  // -----------------------------------------------------------------------

  /** Roll for a foul on a mistimed challenge. Returns true when the whistle goes. */
  maybeFoul(tackler, victim, kind = 'tackle') {
    if (!tackler || !victim || this.phase !== 'play') return false;
    if (this.time < (this.foulCooldown ?? 0)) return false;
    if (tackler.sentOff || victim.sentOff || tackler === victim) return false;
    if (tackler.teamIndex === victim.teamIndex || tackler.isGK) return false;
    if (this.setPiece && (this.setPiece.type === 'freekick' || this.setPiece.type === 'penalty')) return false;
    // Your team only gets free kicks in the opponent's half: an AI foul on your
    // team in your own half is not given (team, pro and goalkeeper control).
    if (victim.teamIndex === 0 && tackler.teamIndex === 1 && this.userControl !== 'ai'
      && victim.z * victim.team.attackDir <= 0) return false;
    if (dist2(tackler.x, tackler.z, victim.x, victim.z) > 3.0) return false;
    const base = kind === 'horror' ? 0.9 : kind === 'slide' ? 0.26 : kind === 'lunge' ? 0.11 : 0.045;
    let prob = base * foulChanceMul(tackler, kind);
    if (kind === 'horror') {
      // In the box almost every horror tackle is a penalty.
      const attackDir = tackler.team.attackDir;
      const ownGoalZ = -attackDir * FIELD.halfL;
      const goalDist = (victim.z - ownGoalZ) * attackDir;
      if (goalDist < FIELD.boxDepth && Math.abs(victim.x) < FIELD.boxHalfW) prob = 0.97;
      prob = clamp(prob, 0, 0.97);
    } else {
      if ((tackler.team.style.press ?? 1) >= 1.2) prob += 0.03;
      prob = clamp(prob, 0, 0.6);
    }
    if (this.rng() >= prob) return false;
    this.commitFoul(tackler, victim, kind);
    return true;
  },

  /** Whistle: decide the card, send the player off if needed, and restart play. */
  commitFoul(fouler, victim, kind = 'tackle') {
    if (!fouler || !victim || this.phase !== 'play') return null;
    if (fouler.sentOff || fouler.teamIndex === victim.teamIndex) return null;
    const attackDir = fouler.team.attackDir;
    const ownGoalZ = -attackDir * FIELD.halfL;
    // Distance of the victim from the fouler's own goal line (0 = on the line, 64 = other goal).
    const goalDist = (victim.z - ownGoalZ) * attackDir;
    const inBox = goalDist < FIELD.boxDepth && Math.abs(victim.x) < FIELD.boxHalfW;
    // Last man: no other defender (besides the fouler and the keeper) is goalside of the carrier.
    let lastMan = true;
    for (const q of fouler.team.outfield) {
      if (q === fouler || q.sentOff) continue;
      if ((q.z - ownGoalZ) * attackDir < goalDist + 1.0) { lastMan = false; break; }
    }
    // Through on goal: a last-man foul outside the box, with the goal in sight.
    const throughOnGoal = lastMan && goalDist > FIELD.boxDepth && goalDist < 34;

    let card = null;
    if (!fouler.isGK) {
      const r = this.rng();
      if (kind === 'horror') {
        // Horror tackles are mostly just fouls; keep cards rare so the AI stays on the pitch.
        if (r < 0.035) card = (fouler.yellow ?? 0) >= 1 ? 'second-yellow' : 'yellow';
      } else if (throughOnGoal && !inBox && kind !== 'tackle' && r < 0.45) card = 'red';
      else if (kind === 'slide' && r > 0.985) card = 'red';
      else if (r < (inBox ? 0.32 : kind === 'slide' ? 0.34 : 0.18)) card = (fouler.yellow ?? 0) >= 1 ? 'second-yellow' : 'yellow';
    }
    const sentOffNow = card === 'red' || card === 'second-yellow';

    fouler.stats.fouls = (fouler.stats.fouls ?? 0) + 1;
    fouler.team.stats.fouls++;
    fouler.lungeTimer = 0; fouler.slideTimer = 0; fouler.lungeResolved = true; fouler.slideResolved = true;
    if (card === 'yellow') {
      fouler.yellow = (fouler.yellow ?? 0) + 1;
      fouler.team.stats.yellow++;
      this.cards.push({ team: fouler.teamIndex, playerId: fouler.id, playerName: fouler.name, card: 'yellow', minute: this.getMinute() });
    } else if (sentOffNow) {
      fouler.sentOff = true;
      fouler.sentOffX = fouler.x; fouler.sentOffZ = fouler.z;
      if (card === 'second-yellow') fouler.yellow = (fouler.yellow ?? 0) + 1;
      fouler.team.stats.red++;
      fouler.team.outfield = fouler.team.outfield.filter((q) => q !== fouler);
      this.cards.push({ team: fouler.teamIndex, playerId: fouler.id, playerName: fouler.name, card: 'red', second: card === 'second-yellow', minute: this.getMinute() });
      this.lastSentOff = { id: fouler.id, playerName: fouler.name, team: fouler.teamIndex, second: card === 'second-yellow', minute: this.getMinute() };
    }

    // Stop play and clear every ball state before the restart.
    const b = this.ball;
    b.owner = null; b.inPass = false; b.isShot = false;
    b.passTeam = null; b.passTargetId = null; b.passFromId = null; b.passKind = null;
    b.shotBy = null; b.shotTeam = null; b.assistCandidate = null;
    b.pickupLockId = null; b.curve = 0; b.vx = 0; b.vy = 0; b.vz = 0;
    b.setPieceType = null; b.setPieceBy = null; b.setPieceWall = null;
    this.setPiece = null;
    this.clearWallFlags();
    this.lastCompletedPass = null;
    this.userCharge = 0; this.userShootArmed = false; this.forcePass = null;
    this.foulCooldown = this.time + 0.8;
    this.teamInPossession = 1 - fouler.teamIndex;

    const ev = {
      type: 'foul', team: fouler.teamIndex, playerId: fouler.id, playerName: fouler.name,
      victimId: victim.id, victimName: victim.name, card, second: card === 'second-yellow', sentOff: sentOffNow,
      inBox, penalty: inBox, kind, minute: this.getMinute(), score: [this.teams[0].score, this.teams[1].score],
    };
    this.emit(ev);
    if (inBox) this.restartPenalty(1 - fouler.teamIndex);
    else this.restartFreeKick(1 - fouler.teamIndex, victim.x, victim.z, victim.id);
    this.updateActiveSelection(true);
    return ev;
  },

  /** Free kick to `teamIndex` at (x, z): taker gets the ball, a wall forms and opponents retreat 9.15 m. */
  restartFreeKick(teamIndex, x, z, preferredId = null) {
    const t = this.teams[teamIndex];
    const halfW = FIELD.halfW; const halfL = FIELD.halfL;
    const dir = t.attackDir;
    const sx = clamp(x, -halfW + 2.0, halfW - 2.0);
    const sz = clamp(z, -halfL + 3.0, halfL - 3.0);
    this.setPiece = null;
    this.clearWallFlags();
    let taker = null;
    // The career pro takes his team's free kicks when he is on the pitch.
    if (teamIndex === 0 && this.userControl === 'pro' && this.proPlayer && !this.proPlayer.sentOff && this.proPlayer.role !== 'GK') {
      taker = this.proPlayer;
    }
    if (!taker && preferredId) taker = t.outfield.find((p) => p.id === preferredId && !p.sentOff) ?? null;
    if (!taker) {
      let bd = Infinity;
      for (const p of t.outfield) {
        const d = Math.hypot(p.x - sx, p.z - sz);
        if (d < bd) { bd = d; taker = p; }
      }
    }
    if (!taker) return;
    this.placeBall(sx, sz);
    taker.x = clamp(sx, -halfW + 1, halfW - 1);
    taker.z = clamp(sz - dir * 1.15, -halfL + 1.1, halfL - 1.1);
    taker.vx = 0; taker.vz = 0;
    taker.dirX = 0; taker.dirZ = dir;
    taker.kickTimer = 0; taker.lungeTimer = 0; taker.slideTimer = 0; taker.stunTimer = 0;
    this.giveBall(taker, 'freekick');
    taker.controlUntil = this.time + 0.35;
    taker.decisionTimer = 0.22;

    // Defensive wall: up to three outfield defenders ~9.15 m from the ball on
    // the line to goal, spread across the shooting angle.
    const opp = this.teams[1 - teamIndex];
    const goalZ = dir * halfL;
    const dGoal = Math.hypot(0 - sx, goalZ - sz);
    const wallIds = [];
    if (dGoal > FIELD.boxDepth && dGoal <= 34 && Math.abs(sx) <= Math.max(14, dGoal * 0.8)) {
      const ux = (0 - sx) / dGoal;
      const uz = (goalZ - sz) / dGoal;
      const nx = uz; const nz = -ux;
      const wallDist = Math.min(9.15, Math.max(4.5, dGoal - 4.5));
      const cx = sx + ux * wallDist;
      const cz = sz + uz * wallDist;
      const order = { DEF: 0, MID: 1, FWD: 2 };
      const cands = opp.outfield
        .filter((p) => !p.sentOff && !p.userChar)
        .sort((a, b) => (order[a.role] ?? 3) - (order[b.role] ?? 3)
          || Math.hypot(a.x - sx, a.z - sz) - Math.hypot(b.x - sx, b.z - sz));
      const wallPlayers = cands.slice(0, 3);
      const spreads = wallPlayers.length === 3 ? [-0.85, 0, 0.85]
        : wallPlayers.length === 2 ? [-0.5, 0.5] : [0];
      wallPlayers.forEach((o, i) => {
        const off = spreads[i] ?? 0;
        o.inWall = true;
        o.wallX = clamp(cx + nx * off, -halfW + 0.8, halfW - 0.8);
        o.wallZ = clamp(cz + nz * off, -halfL + 1.0, halfL - 1.0);
        o.x = o.wallX; o.z = o.wallZ;
        o.vx = 0; o.vz = 0; o.sprinting = false;
        o.lungeTimer = 0; o.slideTimer = 0; o.stunTimer = 0; o.kickTimer = 0;
        const fx = sx - o.x; const fz = sz - o.z; const fl = Math.hypot(fx, fz) || 1;
        o.dirX = fx / fl; o.dirZ = fz / fl;
        wallIds.push(o.id);
      });
    }
    // Everyone else keeps the required distance behind the ball.
    const wallSet = new Set(wallIds);
    for (const o of opp.outfield) {
      if (o.sentOff || wallSet.has(o.id)) continue;
      const dx = o.x - sx; const dz = o.z - sz; const d = Math.hypot(dx, dz) || 1;
      const minDist = dGoal <= 34 ? 9.15 : 4.2;
      if (d < minDist) {
        const push = minDist - d;
        o.x = clamp(o.x + (dx / d) * push, -halfW + 1, halfW - 1);
        o.z = clamp(o.z + (dz / d) * push, -halfL + 1, halfL - 1);
      }
    }
    for (const tm of t.outfield) {
      if (tm === taker || tm.sentOff) continue;
      const dx = tm.x - sx; const dz = tm.z - sz; const d = Math.hypot(dx, dz) || 1;
      if (d < 2.6) {
        const push = 2.6 - d;
        tm.x = clamp(tm.x + (dx / d) * push, -halfW + 1, halfW - 1);
        tm.z = clamp(tm.z + (dz / d) * push, -halfL + 1, halfL - 1);
      }
    }
    const userTakes = teamIndex === 0 && (this.userControl === 'team'
      || (this.userControl === 'pro' && taker === this.proPlayer));
    this.setPiece = {
      type: 'freekick', team: teamIndex, takerId: taker.id, spotX: sx, spotZ: sz,
      wall: wallIds,
      // The user's free kick waits until the shot is drawn; the AI takes it quickly.
      until: userTakes ? Infinity : this.time + 2.8,
    };
    this.emit({ type: 'freekick', team: teamIndex, takerId: taker.id, wall: wallIds.length });
  },

  _pickPenaltyTaker(attTeam) {
    const t = this.teams[attTeam];
    let best = null;
    let bd = -Infinity;
    for (const p of t.outfield) {
      if (p.sentOff) continue;
      // Your character takes it when he is on the pitch; otherwise the best finisher.
      const score = (p.attrs.shooting ?? 50) + (isUserChar(p) ? 100 : 0);
      if (score > bd) { bd = score; best = p; }
    }
    return best;
  },

  /** Penalty kick to `attTeam`: taker and keeper at the spot, everyone else outside the box. */
  restartPenalty(attTeam) {
    const t = this.teams[attTeam];
    const dir = t.attackDir;
    const oppGoalZ = dir * FIELD.halfL;
    const spotZ = oppGoalZ - dir * 7.2;
    const taker = this._pickPenaltyTaker(attTeam);
    this.setPiece = null;
    this.clearWallFlags();
    this.placeBall(0, spotZ);
    // Push every other outfield player outside the penalty box.
    let slot = 0;
    for (const team of this.teams) {
      for (const p of team.players) {
        if (p.sentOff || p.isGK || p === taker) continue;
        p.vx = 0; p.vz = 0; p.sprinting = false;
        p.lungeTimer = 0; p.slideTimer = 0; p.stunTimer = 0; p.kickTimer = 0;
        p.x = clamp(-12 + (slot % 7) * 4, -FIELD.boxHalfW + 1, FIELD.boxHalfW - 1);
        p.z = clamp(oppGoalZ - dir * (FIELD.boxDepth + 2.4 + Math.floor(slot / 7) * 2.4), -FIELD.halfL + 1.5, FIELD.halfL - 1.5);
        slot++;
      }
    }
    const gk = this.teams[1 - attTeam].gk;
    if (gk) {
      gk.x = 0; gk.z = oppGoalZ - dir * 0.55;
      gk.vx = 0; gk.vz = 0; gk.diveTimer = 0; gk.dirX = 0; gk.dirZ = -dir;
    }
    if (!taker) return;
    taker.x = 0; taker.z = spotZ - dir * 1.25;
    taker.vx = 0; taker.vz = 0;
    taker.dirX = 0; taker.dirZ = dir;
    taker.kickTimer = 0; taker.lungeTimer = 0; taker.slideTimer = 0; taker.stunTimer = 0;
    this.giveBall(taker, 'penalty');
    taker.controlUntil = this.time + 0.5;
    taker.decisionTimer = 0.3;
    const userTakes = attTeam === 0 && (this.userControl === 'team'
      || (this.userControl === 'pro' && taker === this.proPlayer));
    this.setPiece = {
      type: 'penalty', team: attTeam, takerId: taker.id,
      // The user's penalty waits for the drawn shot; the AI takes it after its wait.
      until: userTakes ? Infinity : this.time + 9, takeAt: this.time + 0.95,
      spotX: 0, spotZ, wall: [],
    };
    this.emit({ type: 'penalty', team: attTeam, takerId: taker.id, takerName: taker.name });
  },

  // -----------------------------------------------------------------------
  // Drawn free kicks and penalties (user aim line)
  // -----------------------------------------------------------------------

  /** True when the user takes a pending free kick or penalty for team 0. */
  isUserSetPiece() {
    const sp = this.setPiece;
    if (!sp || (sp.type !== 'penalty' && sp.type !== 'freekick')) return false;
    if (sp.team !== 0 || this.phase !== 'play') return false;
    if (this.time > sp.until) return false;
    const taker = this.playersById[sp.takerId];
    if (!taker || taker.sentOff || taker.isGK) return false;
    if (this.userControl === 'team') return true;
    if (this.userControl === 'pro') return taker === this.proPlayer;
    return false;
  },

  /** What the UI needs to draw the free kick / penalty aiming prompt and line. */
  getSetPieceInfo() {
    if (!this.isUserSetPiece()) return null;
    const sp = this.setPiece;
    const taker = this.playersById[sp.takerId];
    const wall = (sp.wall ?? []).map((id) => {
      const p = this.playersById[id];
      if (!p || p.sentOff) return null;
      return { id: p.id, name: p.name, x: p.wallX ?? p.x, z: p.wallZ ?? p.z };
    }).filter(Boolean);
    return {
      type: sp.type,
      takerId: taker.id,
      takerName: taker.name,
      team: 0,
      spotX: sp.spotX ?? this.ball.x,
      spotZ: sp.spotZ ?? this.ball.z,
      goalZ: FIELD.halfL,
      freeKick: freeKickAttr(taker),
      foot: normalizeFoot(taker.foot),
      hasWall: wall.length > 0,
      wall,
      until: sp.until,
      takeAt: sp.takeAt,
    };
  },

  /** Drop every defensive-wall marker (after the kick, on a foul, or at kickoff). */
  clearWallFlags() {
    for (const p of this.players ?? []) {
      p.inWall = false;
      p.wallX = 0;
      p.wallZ = 0;
    }
  },

  /** Wall positions at the moment of the kick (null when there is no wall). */
  _snapshotWall(sp) {
    const wall = (sp?.wall ?? []).map((id) => this.playersById[id])
      .filter((w) => w && w.inWall && !w.sentOff)
      .map((w) => ({ id: w.id, x: w.wallX ?? w.x, z: w.wallZ ?? w.z }));
    return wall.length ? wall : null;
  },

  _setPieceAim(aim = {}) {
    const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
    const flag = (v) => v === true || v === 1 || v === 'true';
    return {
      targetX: clamp(num(aim?.targetX, 0), -(FIELD.goalHalfW + 1.8), FIELD.goalHalfW + 1.8),
      targetY: clamp(num(aim?.targetY, 1.0), 0.5, 4.5),
      bend: clamp(num(aim?.bend, 0), -10, 10),
      bendEarly: clamp(num(aim?.bendEarly, 0), -10, 10),
      bendLate: clamp(num(aim?.bendLate, 0), -10, 10),
      sCurve: flag(aim?.sCurve),
      overBar: flag(aim?.overBar),
      power: clamp(num(aim?.power, 0.8), 0.4, 1),
    };
  },

  _setPieceSkill(p, type) {
    return type === 'penalty' ? (p.attrs.shooting ?? 60) : freeKickAttr(p);
  },

  _setPieceTraitCtx(p, type, power) {
    const dGoal = Math.hypot(0 - p.x, FIELD.halfL - p.z);
    return {
      shotType: 'normal', setPiece: true, dGoal, charge: power,
      pressure: this.pressureCount(p.teamIndex, p.x, p.z, 2.4),
      sinceReceive: this.time - (p.receivedAt ?? -10),
    };
  },

  _setPieceSpeed(p, type, power, ctx) {
    const skill = this._setPieceSkill(p, type);
    const base = type === 'penalty' ? 22.5 + skill * 0.025 : 21.5 + skill * 0.045;
    return clamp((base + (power - 0.8) * 4) * shotSpeedMul(p, ctx), 20, 30);
  },

  /** Free kick shot type from the drawn line (penalties are always plain). */
  _setPieceShotType(p, type, a) {
    if (type !== 'freekick') return 'normal';
    return classifyFreeKickShot({
      foot: p?.foot, bend: a.bend, sCurve: a.sCurve, overBar: a.overBar, targetY: a.targetY,
    });
  },

  /** Turn the drawn aim into a shot: type, aim point, launch and speed (no error). */
  _resolveUserSetPiece(p, type, a) {
    const clean = type === 'freekick'
      ? a
      : { ...a, bend: 0, bendEarly: 0, bendLate: 0, sCurve: false, overBar: false };
    const shotType = this._setPieceShotType(p, type, clean);
    const mod = FREEKICK_SHOT_MODS[shotType] ?? FREEKICK_SHOT_MODS.normal;
    const targetX = clean.targetX;
    let targetY = clean.targetY;
    if (shotType === 'knuckleDip') {
      // Aimed over the bar: the dip drags the ball back under the bar. An
      // S-line drawn up and back down keeps the drawn target inside the goal.
      targetY = clean.targetY > FIELD.goalH
        ? clamp(FIELD.goalH - 0.25 - (clean.targetY - FIELD.goalH) * 0.5, 0.55, FIELD.goalH - 0.2)
        : clamp(clean.targetY, 0.5, FIELD.goalH - 0.25);
    }
    const foot = normalizeFoot(p?.foot);
    const ctx = this._setPieceTraitCtx(p, type, clean.power);
    const speed = this._setPieceSpeed(p, type, clean.power, ctx);
    const launch = buildFreeKickLaunch({
      ballX: this.ball.x, ballY: FIELD.ballR, ballZ: this.ball.z, goalZ: FIELD.halfL,
      targetX, targetY, aim: { ...clean, foot }, shotType, speed,
    });
    return { shotType, mod, targetX, targetY, launch, ctx, speed, foot };
  },

  /** Ideal trajectory for the drawn aim line (no random accuracy error). */
  previewUserSetPiece(aim = {}) {
    if (!this.isUserSetPiece()) return null;
    const sp = this.setPiece;
    const p = this.playersById[sp.takerId];
    if (!p) return null;
    const a = this._setPieceAim(aim);
    const shot = this._resolveUserSetPiece(p, sp.type, a);
    const wallPts = (sp.wall ?? []).map((id) => this.playersById[id])
      .filter((w) => w && w.inWall && !w.sentOff)
      .map((w) => ({ x: w.wallX ?? w.x, z: w.wallZ ?? w.z }));
    const sim = simulateSetPiecePath(this.ball.x, FIELD.ballR, this.ball.z, FIELD.halfL, shot.launch, wallPts);
    return { ...sim, shotType: shot.shotType, foot: shot.foot };
  },

  /** Strike the drawn free kick or penalty: accuracy error, then a real shot. */
  strikeUserSetPiece(aim = {}) {
    if (!this.isUserSetPiece()) return false;
    const sp = this.setPiece;
    const p = this.playersById[sp.takerId];
    if (!p || p.sentOff || this.ball.owner !== p) return false;
    const type = sp.type;
    const a = this._setPieceAim(aim);
    const base = this._resolveUserSetPiece(p, type, a);
    const shotType = base.shotType;
    const ctx = base.ctx;
    const skill = this._setPieceSkill(p, type);
    const accuracy = clamp((skill - 30) / 65, 0, 1);
    const sigma = (type === 'penalty' ? 0.55 : 0.95) * (1 - accuracy) * shotErrorMul(p, ctx) * base.mod.errorMul;
    const sigmaY = sigma * 0.7;
    const rng = this.rng;
    const tx = clamp(base.targetX + (rng() * 2 - 1) * sigma,
      -(FIELD.goalHalfW + 1.8), FIELD.goalHalfW + 1.8);
    const ty = clamp(base.targetY + (rng() * 2 - 1) * sigmaY, 0.5, 4.5);
    const knuckle = shotType === 'knuckle' || shotType === 'knuckleDip';
    // The S-shaped types are not single-bend kicks, so the bow error is skipped.
    const bendErr = type === 'penalty' || knuckle ? 0 : (rng() * 2 - 1) * (1 - accuracy) * 1.2;
    const bend = clamp((type === 'penalty' ? 0 : a.bend + bendErr), -10, 10);
    const cleanAim = type === 'penalty'
      ? { ...a, bend: 0, bendEarly: 0, bendLate: 0, sCurve: false, overBar: false }
      : { ...a, bend };
    const b = this.ball;
    const bx = b.x; const bz = b.z;
    const goalZ = FIELD.halfL;
    const launch = buildFreeKickLaunch({
      ballX: bx, ballY: FIELD.ballR, ballZ: bz,
      goalZ, targetX: tx, targetY: ty, aim: { ...cleanAim, foot: base.foot }, shotType, speed: base.speed,
    });
    const dGoal = Math.hypot(tx - bx, goalZ - bz) || 1;

    p.stats.shots++;
    p.team.stats.shots++;
    p.kickTimer = 0.3;
    const hl = Math.hypot(launch.vx, launch.vz) || 1;
    p.dirX = launch.vx / hl;
    p.dirZ = launch.vz / hl;
    p.controlUntil = 0;

    b.owner = null;
    b.inPass = false;
    b.passTeam = null;
    b.passTargetId = null;
    b.passFromId = null;
    b.passKind = null;
    b.assistCandidate = null;
    b.isShot = true;
    b.shotBy = p.id;
    b.shotTeam = p.teamIndex;
    b.shotSeq = (b.shotSeq ?? 0) + 1;
    b.shotRange = dGoal;
    b.shotType = 'normal';
    b.lastSavedSeq = null;
    b.curve = launch.curve;
    b.curveLate = launch.curveLate ?? 0;
    b.curveLateAt = launch.curveLateAt ?? 0;
    b.dip = launch.dip ?? 0;
    b.dipAt = launch.dipAt ?? 0;
    b.flightT = 0;
    b.knuckle = knuckle;
    b.vx = launch.vx;
    b.vz = launch.vz;
    b.vy = launch.vy;
    b.y = FIELD.ballR + 0.04;
    b.setPieceType = type;
    b.setPieceBy = p.id;
    // Snapshot the wall so the kick is blocked even after the wall breaks.
    b.setPieceWall = this._snapshotWall(sp);
    b.pickupLockId = p.id;
    b.pickupLockUntil = this.time + 0.5;
    b.lastTouchTeam = p.teamIndex;
    b.lastTouchId = p.id;

    this.setPiece = null;
    this.penalty = null;
    this.clearWallFlags();
    this.teamInPossession = p.teamIndex;
    this.userCharge = 0;
    this.userShootArmed = false;
    this.emit({
      type: 'shot', playerId: p.id, team: p.teamIndex, user: true, timed: false,
      shotType: 'normal', setPiece: type, kickType: shotType,
    });
    return true;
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
    b.passKind = null;
    b.shotBy = null;
    b.shotTeam = null;
    b.assistCandidate = null;
    b.setPieceType = null;
    b.setPieceBy = null;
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
    b.curveLate = 0; b.curveLateAt = 0; b.dip = 0; b.dipAt = 0; b.flightT = 0; b.knuckle = false;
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
    b.setPieceType = null;
    b.setPieceBy = null;
    b.setPieceWall = null;
    b.lastTouchTeam = p.teamIndex;
    b.lastTouchId = p.id;

    p.stats.touches++;
    p.receivedAt = this.time;
    p.controlUntil = this.time + (p.isGK ? 0.9 : 0.42 + controlHoldBonus(p));
    p.decisionTimer = 0.12 + this.rng() * 0.22;
    if (p.isGK) p.holdTimer = 0.9;

    this.teamInPossession = p.teamIndex;
    this.userCharge = 0;

    if (prevTeam !== null && prevTeam !== p.teamIndex) {
      if (this.setPiece && this.setPiece.team !== p.teamIndex) { this.setPiece = null; this.clearWallFlags(); }
      if (p.team.style.id === 'counter' && (b.z * p.attackDir) < 8) p.team.counterTimer = 2.8;
      for (const q of this.teams[prevTeam].outfield) {
        q.tackleCooldown = Math.max(q.tackleCooldown, 0.22);
      }
      this.lastCompletedPass = null;
    }
    void reason;
  },
};

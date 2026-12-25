// AI for the live 7-a-side match: pressing assignments, off-ball movement,
// formation shape per playstyle, on-ball dribbling, passing, crossing and
// shooting decisions, plus goalkeeper positioning and distribution.
// Methods are mixed into MatchEngine.prototype by match.js.

import {
  FIELD, BASE_X, clamp, dist2, baseSpeed, staminaFactor, laneStats, norm2, keeperSkill, gkAttr,
} from './match-helpers.js';
import { moveSpeedMul } from './trait-effects.js';

export default {
  // -----------------------------------------------------------------------
  // Off-ball assignments
  // -----------------------------------------------------------------------

  computeAssignments(t, possTeam) {
    const pressers = new Set();
    const res = { pressers, primary: null, cover: null };
    const out = t.outfield;
    if (!out.length || possTeam === t.index) return res;
    const b = this.ball;
    const activeUser = this.userControl !== 'ai' ? this.activePlayer() : null;
    let pool = out.filter((p) => p.stunTimer <= 0.15);
    if (activeUser) {
      const withoutUser = pool.filter((p) => p !== activeUser);
      if (withoutUser.length) pool = withoutUser;
    }
    if (!pool.length) pool = out;
    const px = b.owner ? b.owner.x + b.owner.vx * 0.12 : b.x + b.vx * 0.15;
    const pz = b.owner ? b.owner.z + b.owner.vz * 0.12 : b.z + b.vz * 0.15;
    const sorted = [...pool].sort((a, c) => dist2(a.x, a.z, px, pz) - dist2(c.x, c.z, px, pz));
    const style = t.style;
    // A high press sends a primary hunter after the ball and a second player to
    // cover the nearest passing lane. Other styles send one presser.
    let want = style.press >= 1.25 ? 2 : 1;
    if (possTeam === null) want = 2;
    const setP = this.setPiece;
    if (setP && (setP.type === 'penalty' || (setP.team !== t.index && (setP.type === 'corner' || setP.type === 'goalkick')))) {
      want = 0;
    } else if (setP && setP.team !== t.index) {
      want = 1;
    }
    want = Math.min(want, sorted.length);
    const chosen = [];
    for (let i = 0; i < sorted.length && chosen.length < want; i++) {
      const cand = sorted[i];
      // Try not to pull both centre-backs out of shape on the same press.
      if (chosen.length === 1 && want === 2 && cand.role === 'DEF' && chosen[0].role === 'DEF' && sorted.length > 2) {
        const alt = sorted.find((p, idx) => idx > i && p.role !== 'DEF');
        if (alt) { chosen.push(alt); continue; }
      }
      chosen.push(cand);
    }
    for (const p of chosen) pressers.add(p);
    res.primary = chosen[0] ?? null;
    res.cover = chosen[1] ?? null;
    return res;
  },

  // -----------------------------------------------------------------------
  // Steering helper
  // -----------------------------------------------------------------------

  steer(p, tx, tz, speedMul = 1, sprint = false, arrive = 0.45, dt = 1 / 60) {
    if (p.stunTimer > 0) { p.vx = 0; p.vz = 0; p.sprinting = false; return; }
    if (p.lungeTimer > 0 || p.slideTimer > 0) return;
    let dx = tx - p.x;
    let dz = tz - p.z;
    const d = Math.hypot(dx, dz);
    if (d < arrive) {
      const damp = Math.max(0, 1 - dt * 10);
      p.vx *= damp; p.vz *= damp; p.sprinting = false;
      return;
    }
    dx /= d; dz /= d;
    const style = p.team.style;
    let sp = baseSpeed(p) * staminaFactor(p) * speedMul * (style.sprint ?? 1);
    const canSprint = sprint && p.stamina > 5;
    if (canSprint) sp *= 1.22;
    if (p.teamIndex === 1) sp *= this.diff.aiSpeed;
    if (p.kickTimer > 0) sp *= 0.7;
    sp *= moveSpeedMul(p, { hasBall: this.ball.owner === p, sprinting: canSprint });
    const k = Math.min(1, dt * 14);
    p.vx += (dx * sp - p.vx) * k;
    p.vz += (dz * sp - p.vz) * k;
    p.sprinting = canSprint;
  },

  nearestOppDist(p) {
    let best = Infinity;
    for (const o of this.teams[1 - p.teamIndex].outfield) {
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d < best) best = d;
    }
    return best;
  },

  // -----------------------------------------------------------------------
  // Off-ball movement
  // -----------------------------------------------------------------------

  aiControlPlayer(p, dt) {
    if (p.isGK) { this.gkControl(p, dt); return; }
    if (p.stunTimer > 0) { p.vx = 0; p.vz = 0; p.sprinting = false; return; }
    if (p.lungeTimer > 0 || p.slideTimer > 0) return;
    const b = this.ball;
    const t = p.team;
    // Everyone else stands outside the box and watches a penalty.
    if (this.setPiece?.type === 'penalty' && b.owner !== p) {
      p.vx = 0; p.vz = 0; p.sprinting = false;
      const dx = b.x - p.x; const dz = b.z - p.z; const l = Math.hypot(dx, dz) || 1;
      p.dirX = dx / l; p.dirZ = dz / l;
      return;
    }
    // Wall players stay planted for the first moment of a free kick shot.
    if (b.isShot && b.setPieceType === 'freekick' && b.setPieceWall?.length) {
      const w = b.setPieceWall.find((q) => q.id === p.id);
      if (w) {
        p.vx = 0; p.vz = 0; p.sprinting = false;
        p.x += (w.x - p.x) * 0.35;
        p.z += (w.z - p.z) * 0.35;
        const dx = b.x - p.x; const dz = b.z - p.z; const l = Math.hypot(dx, dz) || 1;
        p.dirX = dx / l; p.dirZ = dz / l;
        return;
      }
    }
    if (b.owner === p) { this.ownerDribble(p, dt); return; }

    // Free kick: wall players hold the wall, everyone else holds shape until the kick.
    if (this.setPiece?.type === 'freekick') {
      p.vx = 0; p.vz = 0; p.sprinting = false;
      if (p.inWall) {
        p.x += ((p.wallX ?? p.x) - p.x) * 0.35;
        p.z += ((p.wallZ ?? p.z) - p.z) * 0.35;
      }
      const dx = b.x - p.x; const dz = b.z - p.z; const l = Math.hypot(dx, dz) || 1;
      p.dirX = dx / l; p.dirZ = dz / l;
      return;
    }

    const possTeam = this.getPossTeam();

    // Run onto an incoming pass aimed at this player.
    if (b.inPass && b.passTeam === t.index && b.passTargetId === p.id) {
      let tx;
      let tz;
      let sprint;
      const through = b.passKind === 'through' && b.passTargetX != null;
      const ballSpeed = Math.hypot(b.vx, b.vz);
      if (through && Math.hypot(b.x - b.passTargetX, b.z - b.passTargetZ) > 2.5 && ballSpeed >= 11) {
        // Through ball still travelling: sprint into the space ahead.
        tx = b.passTargetX;
        tz = b.passTargetZ;
        sprint = Math.hypot(tx - p.x, tz - p.z) > 1.5;
      } else {
        const dist = Math.hypot(b.x - p.x, b.z - p.z);
        const lead = clamp(dist / Math.max(11, ballSpeed || 14), 0.04, through ? 0.12 : 0.75);
        tx = b.x + b.vx * lead;
        tz = b.z + b.vz * lead;
        sprint = dist > (through ? 2.5 : 7);
      }
      this.steer(
        p,
        clamp(tx, -FIELD.halfW + 0.5, FIELD.halfW - 0.5),
        clamp(tz, -FIELD.halfL + 0.7, FIELD.halfL - 0.7),
        1.05, sprint, 0.08, dt,
      );
      return;
    }

    const setP = this.setPiece;

    // Attacking shape and runs.
    if (possTeam === t.index) {
      const ft = this.formationTarget(p, true, t);
      let sprint = false;
      if (setP && setP.type === 'corner' && setP.team === t.index) sprint = p.role === 'FWD';
      else if (t.counterTimer > 0 && p.role !== 'DEF') sprint = true;
      else if (ft.dist > 9 && p.stamina > 35) sprint = true;
      this.steer(p, ft.x, ft.z, 0.96, sprint, 0.7, dt);
      return;
    }

    // Defending / loose ball: assigned pressers hunt the ball.
    const asg = this.assignments[t.index];
    if (asg && asg.pressers?.has(p)) {
      const o = b.owner;
      if (asg.cover === p && o && o.teamIndex !== t.index) {
        // Cover player: block the nearest passing lane to the carrier.
        let mark = null;
        let md = Infinity;
        for (const tm of this.teams[1 - t.index].outfield) {
          if (tm === o) continue;
          const d = Math.hypot(tm.x - o.x, tm.z - o.z);
          if (d < md) { md = d; mark = tm; }
        }
        if (mark && md < 20) {
          this.steer(
            p,
            clamp(mark.x * 0.75 + o.x * 0.25, -FIELD.halfW + 0.6, FIELD.halfW - 0.6),
            clamp(mark.z * 0.75 + o.z * 0.25 - t.attackDir * 0.6, -FIELD.halfL + 0.8, FIELD.halfL - 0.8),
            0.98, md > 6 && p.stamina > 15, 0.35, dt,
          );
          return;
        }
      }
      let tx = b.x + b.vx * 0.2;
      let tz = b.z + b.vz * 0.2;
      if (o) { tx = o.x + o.vx * 0.14; tz = o.z + o.vz * 0.14; }
      const d = Math.hypot(tx - p.x, tz - p.z);
      const pressMul = (0.97 + ((t.style.press ?? 1) - 1) * 0.06) * (this.preset?.aiPress ?? 1);
      this.steer(
        p,
        clamp(tx, -FIELD.halfW + 0.6, FIELD.halfW - 0.6),
        clamp(tz, -FIELD.halfL + 0.8, FIELD.halfL - 0.8),
        pressMul, d > 2.4 && p.stamina > 12, 0.05, dt,
      );
      return;
    }

    const ft = this.formationTarget(p, false, t);
    const ballNear = Math.hypot(b.x - p.x, b.z - p.z) < 6 && possTeam === null;
    this.steer(p, ft.x, ft.z, 0.94, ballNear || (ft.dist > 11 && p.stamina > 40), 0.7, dt);
  },

  formationTarget(p, inPoss, t) {
    const style = t.style;
    const f = style.formation;
    const b = this.ball;
    const dir = t.attackDir;
    const halfL = FIELD.halfL;
    const halfW = FIELD.halfW;
    const table = inPoss ? f.attack : f.defend;
    const prog = table[p.role] ?? 0.45;
    const width = inPoss ? f.width : f.width * 0.86;
    let tx = (BASE_X[p.role]?.[p.slot] ?? 0) * width * dir;
    let tz = (-halfL + prog * 2 * halfL) * dir;
    const setP = this.setPiece;
    let sprint = false;

    if (inPoss) {
      if (setP && setP.team === t.index && setP.type === 'corner' && p.id !== setP.takerId) {
        // Attackers fill the six-yard area and the penalty spot: near post,
        // far post and the edge of the box for rebounds.
        if (p.role === 'FWD') {
          return { x: p.slot === 0 ? -2.6 : 2.8, z: dir * (halfL - (p.slot === 0 ? 5.2 : 7.2)), dist: 0, sprint: true };
        }
        if (p.role === 'MID') {
          const mx = p.slot === 0 ? 0.4 : p.slot === 1 ? -6.6 : 6.4;
          return { x: mx, z: dir * (halfL - (p.slot === 0 ? 10.5 : 13.5)), dist: 0, sprint: false };
        }
        return { x: p.slot === 0 ? -8 : 8, z: dir * (halfL - 17), dist: 0, sprint: false };
      }

      // High-support styles stay close to the ball to offer short options.
      const shift = 0.12 + f.lineShift * 0.2 + Math.max(0, style.support - 1) * 0.22;
      tz += (b.z - tz) * shift;
      if (p.role !== 'DEF') tz += dir * (style.support - 0.8) * 3.0;
      tx += (b.x - tx) * (0.16 + Math.max(0, style.support - 1) * 0.2);
      const finalThird = b.z * dir > 9;

      if (p.role === 'FWD') {
        const deep = b.z * dir;
        if (deep > 17) {
          // Hover around the edge of the box, then attack the six-yard area
          // once the ball is already deep.
          const inBox = deep > 24;
          const targetX = p.slot === 0 ? -2.6 : 3.2;
          const runZ = inBox ? halfL - 6.8 : halfL - 11.6;
          tx += (targetX - tx) * (inBox ? 0.65 : 0.45);
          tz += (dir * runZ - tz) * 0.45;
        } else if (style.width > 1.15) {
          tx = (p.slot === 1 ? 14.8 : -4.5) * dir;
          tz = Math.max(tz * dir, 6) * dir;
        }
        // There is no offside rule here, so keep forwards in line with the ball
        // instead of letting them camp unmarked on the goal line.
        const maxAdvance = 8.5 + (t.counterTimer > 0 ? 5 : 0);
        if ((tz - b.z) * dir > maxAdvance) tz = b.z + dir * maxAdvance;
        if (t.counterTimer > 0) { tz += dir * 2.2; sprint = true; }
      } else if (p.role === 'MID') {
        tz += dir * (style.support - 1) * 9;
        tx += (b.x - tx) * 0.14;
        if (style.cross > 0.7 && p.slot === 1 && !finalThird) tx += dir * (p.x >= b.x ? 4.5 : -4.5);
        if (t.counterTimer > 0) { tz += dir * 4; sprint = true; }
      } else {
        tz += dir * (style.support - 1) * 2.5;
        if (t.counterTimer > 0) tz += dir * 2;
      }

      // Leave room for the ball carrier.
      if (p.role !== 'FWD') {
        const dx = tx - b.x;
        const dz = tz - b.z;
        const dball = Math.hypot(dx, dz);
        if (dball < 4.4) {
          const k = dball < 0.01 ? 4.4 : 4.4 / dball;
          tx = b.x + (dball < 0.01 ? 1 : dx * k);
          tz = b.z + (dball < 0.01 ? 2 : dz * k);
        }
      }
    } else if (setP && setP.team !== t.index && setP.type === 'corner') {
      const ownGoalZ = -dir * halfL;
      if (p.role === 'FWD') {
        tx = p.slot === 0 ? -2.2 : 2.6;
        tz = ownGoalZ + dir * (5.2 + p.slot * 1.3);
      } else if (p.role === 'MID') {
        tx = p.slot === 0 ? -4.8 : 5.4;
        tz = ownGoalZ + dir * (7.6 + p.slot * 0.8);
      } else {
        tx = p.slot === 0 ? -1.6 : 1.8;
        tz = ownGoalZ + dir * (p.slot === 0 ? 1.6 : 2.8);
      }
    } else {
      const shift = 0.1 + f.lineShift * 0.26;
      tz += (b.z - tz) * shift;
      tx += (b.x - tx) * 0.24;
      if (p.role === 'DEF') {
        const ownGoalZ = -dir * halfL;
        const ballProg = (b.z - ownGoalZ) * dir;
        // Man-mark the most dangerous attackers who are in our half.
        if (ballProg < 40) {
          const atts = this.teams[1 - t.index].outfield
            .filter((o) => o.role !== 'DEF' && (o.z - ownGoalZ) * dir < 38)
            .sort((a, c) => (a.z - ownGoalZ) * dir - (c.z - ownGoalZ) * dir);
          if (atts.length) {
            const mark = atts[Math.min(p.slot, atts.length - 1)];
            tx = mark.x * 0.72 + tx * 0.28;
            tz = mark.z - dir * 2.0;
          }
        }
        const maxProg = Math.max(7, Math.min(32, ballProg - 2));
        const myProg = (tz - ownGoalZ) * dir;
        if (myProg > maxProg) tz = ownGoalZ + dir * maxProg;
        if (ballProg < 34) tx += (b.x - tx) * 0.2;
      }
    }

    // Curved runs: forwards and midfielders bend their off-ball runs across the
    // line instead of holding one straight lane. In the final third the far
    // midfielder also underlaps into the half-space.
    if (inPoss) {
      const curveWave = Math.sin(this.time * 1.05 + (p.slot === 1 ? 1.9 : 0.3) + (p.role === 'MID' ? 1.1 : 0));
      const curveAmp = p.role === 'FWD' ? 2.3 : p.role === 'MID' ? 1.5 : 0.45;
      tx += curveWave * curveAmp * (p.slot === 1 ? 0.85 : -0.85) * clamp(style.width, 0.9, 1.3);
      if (p.role === 'MID' && b.z * dir > 10) {
        tx += (p.slot === 0 ? 1 : -1) * 2.2 * Math.max(0, Math.sin(this.time * 0.72 + p.slot * 2.1));
      }
    }

    tx = clamp(tx, -halfW + 1.3, halfW - 1.3);
    tz = clamp(tz, -halfL + 1.3, halfL - 1.3);
    return { x: tx, z: tz, dist: Math.hypot(tx - p.x, tz - p.z), sprint };
  },

  // -----------------------------------------------------------------------
  // On-ball play
  // -----------------------------------------------------------------------

  chooseDribbleDir(p) {
    const t = p.team;
    const style = t.style;
    const dir = t.attackDir;
    const oppGoalZ = dir * FIELD.halfL;
    let vx = 0 - p.x;
    let vz = oppGoalZ - p.z;
    const dl = Math.hypot(vx, vz) || 1;
    vx /= dl; vz /= dl;

    // Drift toward the goal centre when wide.
    vx += (-p.x / FIELD.halfW) * 0.4;

    // Wing play: hold width in build-up.
    if (style.width > 1.15 && p.z * dir < 10 && p.role !== 'DEF') {
      vx += (p.slot === 1 ? 1 : -0.45) * dir * 0.55;
    }

    // Avoid opponents.
    for (const o of this.teams[1 - t.index].outfield) {
      const dx = p.x - o.x;
      const dz = p.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d < 5.6 && d > 0.01) {
        const w = (1 - d / 5.6) * 2.0;
        vx += (dx / d) * w;
        vz += (dz / d) * w * 0.55;
      }
    }

    // Sideline avoidance.
    if (p.x > 16) vx -= (p.x - 16) * 0.25;
    else if (p.x < -16) vx += (-16 - p.x) * 0.25;

    // Direct styles prefer vertical progress.
    vz += dir * (style.direct - 0.5) * 0.45;

    return norm2(vx, vz);
  },

  ownerDribble(p, dt) {
    const b = this.ball;
    const t = p.team;
    const style = t.style;
    p.decisionTimer -= dt;
    const reaction = p.teamIndex === 1 ? this.diff.aiReaction : 1;
    const ready = this.time >= p.controlUntil - 0.14;
    const setP = this.setPiece && this.setPiece.team === t.index && this.setPiece.takerId === p.id ? this.setPiece : null;
    // Penalty: stand still, then strike it once the referee allows it.
    if (setP && setP.type === 'penalty') {
      p.vx = 0; p.vz = 0; p.sprinting = false;
      p.dirX = 0; p.dirZ = t.attackDir;
      p.decisionTimer -= dt;
      if (p.decisionTimer <= 0 && ready) {
        p.decisionTimer = 0.12;
        if (this.time >= setP.takeAt && b.owner === p) {
          this.shoot(p, 0.72, 0, !p.userChar, { shotType: 'normal' });
        }
      }
      return;
    }

    if (p.decisionTimer <= 0 && ready) {
      const decided = this.aiOwnerDecide(p, setP);
      p.decisionTimer = (0.15 + this.rng() * 0.2) * reaction * (decided ? 0.85 : 1.1);
      if (b.owner !== p) return;
    }

    const dir = this.chooseDribbleDir(p);
    const oppGoalZ = t.attackDir * FIELD.halfL;
    const dGoal = Math.hypot(p.x, oppGoalZ - p.z);
    const nearestOpp = this.nearestOppDist(p);
    let mul = 0.9 + style.dribble * 0.06;
    let sprint = false;
    if (style.direct > 0.8) mul += 0.03;
    if (nearestOpp > 3.4 && p.stamina > 22 && (t.counterTimer > 0 || dGoal < 30 || nearestOpp > 6.5)) {
      sprint = true;
      mul = 1.09 + style.dribble * 0.05;
    }
    if (p.kickTimer > 0) mul *= 0.62;
    let sp = baseSpeed(p) * staminaFactor(p) * mul * (style.sprint ?? 1);
    if (p.teamIndex === 1) sp *= this.diff.aiSpeed;
    sp *= moveSpeedMul(p, { hasBall: true, sprinting: sprint });
    const k = Math.min(1, dt * 13);
    p.vx += (dir.x * sp - p.vx) * k;
    p.vz += (dir.z * sp - p.vz) * k;
    p.sprinting = sprint;
    if (dir.len > 0.01) { p.dirX = dir.x; p.dirZ = dir.z; }
  },

  aiOwnerDecide(p, setP = null) {
    const t = p.team;
    const style = t.style;
    const dir = t.attackDir;
    const oppGoalZ = dir * FIELD.halfL;
    const opps = this.teams[1 - t.index].outfield;
    const dGoal = Math.hypot(p.x, oppGoalZ - p.z);
    const pressure = this.pressureCount(t.index, p.x, p.z, 2.5);

    // 1. A team-mate (or the career pro) called for the ball.
    if (this.forcePass && this.time < this.forcePass.until) {
      const tgt = this.playersById[this.forcePass.targetId];
      if (tgt && tgt.teamIndex === t.index && tgt !== p) {
        const d = dist2(p.x, p.z, tgt.x, tgt.z);
        if (d > 2.4 && d < 40) {
          this.passTo(p, tgt, { lofted: d > 24 });
          this.forcePass = null;
          return true;
        }
      }
    }

    // 2. Corner: deliver into the box.
    if (setP && setP.type === 'corner') {
      let target = null;
      let best = -Infinity;
      for (const tm of t.outfield) {
        if (tm === p || tm.id === setP.takerId) continue;
        const score = tm.z * dir + (tm.role === 'FWD' ? 6 : tm.role === 'MID' ? 2 : 0) - Math.abs(tm.x) * 0.3;
        if (score > best) { best = score; target = tm; }
      }
      if (target) { this.passTo(p, target, { lofted: true, cross: true, corner: true }); return true; }
      return false;
    }

    const setHold = !!setP && (setP.type === 'throwin' || setP.type === 'goalkick' || setP.type === 'freekick');

    // 3. Shoot?
    let shotProb = 0;
    if (dGoal < 5.5) shotProb = 0.56;
    else if (dGoal < 8) shotProb = 0.36;
    else if (dGoal < 12) shotProb = 0.21;
    else if (dGoal < 16.5) shotProb = 0.1;
    else if (dGoal < 21) shotProb = 0.03;
    shotProb *= (0.7 + style.shotBias * 0.3) * (0.7 + p.attrs.shooting / 200);
    shotProb /= 1 + pressure * 0.55;
    if (Math.abs(p.x) > 9.5) shotProb *= 0.6;
    if (Math.abs(p.x) > 13.5) shotProb *= 0.6;
    if (p.role === 'DEF') shotProb *= 0.3;
    if (!setHold && this.rng() < shotProb) {
      const oppGk = this.teams[1 - t.index].gk;
      const gkOut = oppGk ? Math.abs(oppGk.z - oppGoalZ) : 0;
      const roll = this.rng();
      // Weighted pick so every shot type turns up in normal play: the chip
      // only shows when the keeper is off his line.
      const chipW = gkOut > 5.2 && dGoal > 6 && dGoal < 20 ? 0.18 : 0;
      const powerW = dGoal > 9.5 ? 0.22 : 0;
      const curveW = dGoal < 21 ? 0.24 : 0;
      let shotType = 'normal';
      if (roll < chipW) shotType = 'chip';
      else if (roll < chipW + powerW) shotType = 'power';
      else if (roll < chipW + powerW + curveW) shotType = 'curve';
      this.shoot(p, 0.62, 0, true, { shotType });
      return true;
    }

    // 4. Cross from wide areas.
    const wide = Math.abs(p.x) > 10.5 && p.z * dir > 10;
    if (wide && !setHold && style.cross > 0.2 && (style.cross > 0.55 || p.role === 'FWD')) {
      let boxT = null;
      let best = -Infinity;
      for (const tm of t.outfield) {
        if (tm === p) continue;
        const prog = tm.z * dir;
        if (prog < 8) continue;
        const sc = prog + (tm.role === 'FWD' ? 6 : tm.role === 'MID' ? 2.5 : 0);
        if (sc > best) { best = sc; boxT = tm; }
      }
      if (boxT && best > 15 && this.rng() < 0.35 + style.cross * 0.45) {
        this.passTo(p, boxT, { lofted: true, cross: true });
        return true;
      }
    }

    // 5. Evaluate passes.
    const wantLen = 9 + style.passLength * 13;
    const minLen = 3.8 + style.passLength * 1.6;
    const maxLen = 14 + style.passLength * 24;
    let best = null;
    let bestScore = -Infinity;
    let bestLofted = false;
    for (const tm of t.players) {
      if (tm === p || tm.isGK || tm.sentOff) continue;
      const dx0 = tm.x - p.x;
      const dz0 = tm.z - p.z;
      const d = Math.hypot(dx0, dz0);
      if (d < minLen || d > maxLen) continue;
      const lead = clamp(d / 22, 0.1, 0.65);
      const tx = clamp(tm.x + tm.vx * lead, -FIELD.halfW + 0.8, FIELD.halfW - 0.8);
      const tz = clamp(tm.z + tm.vz * lead, -FIELD.halfL + 0.8, FIELD.halfL - 0.8);
      const lane = laneStats(p.x, p.z, tx, tz, opps);
      const forward = (dz0 * dir) / d;
      const open = Math.min(lane.open, 9);
      const riskWeight = 1.9 + style.passRisk * 1.3;
      const forwardWeight = 0.7 + style.direct * 0.8;
      let score = -lane.risk * riskWeight + open * 0.32 + forward * forwardWeight
        - Math.abs(d - wantLen) * 0.032 + (tm.role === 'FWD' ? 0.15 : 0)
        + (tm.isPro && tm.teamIndex === 0 && this.userControl !== 'ai' ? 0.32 : 0);
      if (forward > 0.3 && open > 3.5) score += 0.35;
      if (forward < -0.15) score -= 0.55 + pressure * 0.2;
      if (d < 12 && lane.risk < 0.15) score += 0.35;
      if (style.passProb > 0.7 && lane.risk < 0.3 && d < 18) score += 0.3;
      if (style.direct > 0.7 && forward > 0.25 && d > 15) score += 0.45;
      if (open < 2.3) score -= 0.85;
      else if (open < 3.2) score -= 0.3;
      score -= this.pressureCount(t.index, tm.x, tm.z, 2.1) * 0.34;
      if (score > bestScore) {
        bestScore = score;
        best = tm;
        bestLofted = d > 21 || (tm.role === 'FWD' && d > 14 && lane.risk > 0.4);
      }
    }

    const inOwnThird = p.z * dir < -FIELD.halfL * 0.34;
    const dribbleValue = 0.42 + (pressure === 0 ? 0.42 : 0) - pressure * 0.42
      + (dGoal < 19 ? 0.32 : 0) + (style.dribble - 1) * 0.5 - (inOwnThird ? 0.15 : 0);

    let shouldPass = false;
    if (best) {
      if (setHold) shouldPass = bestScore > 0.1;
      else if (pressure >= 1) shouldPass = bestScore > 0.15 || (bestScore > -0.1 && this.rng() < 0.45);
      else shouldPass = bestScore > 0.5 && bestScore > dribbleValue - 0.55;
      if (shouldPass && !setHold && pressure === 0 && bestScore < 0.9) {
        // Free to carry: sometimes keep driving instead of forcing the pass.
        shouldPass = this.rng() < 0.5 + (style.passProb - 0.6) * 0.9;
      }
    }
    if (shouldPass && best) {
      this.passTo(p, best, { lofted: bestLofted });
      return true;
    }

    // 6. Clear the lines when trapped deep with no safe pass.
    if (inOwnThird && pressure >= 1 && (p.role === 'DEF' || style.direct > 0.7) && (!best || bestScore < 0.2)) {
      this.clearBall(p);
      return true;
    }
    if (p.role === 'DEF' && pressure >= 2 && (!best || bestScore < 0.25)) {
      this.clearBall(p);
      return true;
    }
    return false;
  },

  // -----------------------------------------------------------------------
  // Goalkeeper
  // -----------------------------------------------------------------------

  chooseGkPassTarget(gk) {
    const t = gk.team;
    const style = t.style;
    const opps = this.teams[1 - t.index].outfield;
    // A keeper with strong kicking looks for longer, more ambitious outlets.
    const kick = gkAttr(gk, 'gkKicking');
    const wantLen = 10 + style.passLength * 12 + (kick - 70) * 0.12;
    let best = null;
    let bestScore = -Infinity;
    for (const tm of t.outfield) {
      const d = Math.hypot(tm.x - gk.x, tm.z - gk.z);
      if (d < 4 || d > 38) continue;
      const lane = laneStats(gk.x, gk.z, tm.x, tm.z, opps);
      const forward = ((tm.z - gk.z) * t.attackDir) / d;
      const open = Math.min(lane.open, 9);
      let score = open * 0.35 - lane.risk * 1.8
        + forward * (style.direct > 0.7 ? 1.6 : 0.7)
        - Math.abs(d - wantLen) * 0.03;
      if (lane.risk > 0.7) score -= 1.2;
      if (score > bestScore) { bestScore = score; best = tm; }
    }
    return bestScore > -0.6 ? best : null;
  },

  gkControl(gk, dt) {
    const b = this.ball;
    const t = gk.team;
    const dir = t.attackDir;
    const ownGoalZ = -dir * FIELD.halfL;
    const gkPositioning = gkAttr(gk, 'gkPositioning');
    const gkReflexes = gkAttr(gk, 'gkReflexes');

    if (b.owner === gk) {
      // Carry the ball toward a passing angle, then distribute.
      const tx = clamp(b.x * 0.25, -3, 3);
      const tz = ownGoalZ + dir * 2.5;
      this.steer(gk, tx, tz, 0.5, false, 0.45, dt);
      if (gk.holdTimer > 0) gk.holdTimer = Math.max(0, gk.holdTimer - dt);
      if (this.time >= gk.controlUntil && gk.holdTimer <= 0) {
        if (this.forcePass && this.time < this.forcePass.until) {
          const tgt = this.playersById[this.forcePass.targetId];
          if (tgt && tgt.teamIndex === t.index) {
            const d = dist2(gk.x, gk.z, tgt.x, tgt.z);
            this.passTo(gk, tgt, { lofted: d > 20 });
            this.forcePass = null;
            return;
          }
        }
        const target = this.chooseGkPassTarget(gk);
        if (target) {
          const d = dist2(gk.x, gk.z, target.x, target.z);
          this.passTo(gk, target, { lofted: d > 18 || t.style.passLength > 1 });
        } else {
          this.clearBall(gk);
        }
      }
      return;
    }

    // Penalty: stay on the line, slightly off it, and let the save logic react.
    if (this.setPiece?.type === 'penalty') {
      this.steer(gk, 0, ownGoalZ + dir * 0.5, 1.4, false, 0.12, dt);
      return;
    }

    // Positioning: hold the line between the ball and the goal. Better
    // positioning covers the angle more tightly and holds a higher line.
    const ballProg = (b.z - ownGoalZ) * dir;
    let targetX = clamp(b.x * (ballProg < 36 ? 0.38 + (gkPositioning - 60) * 0.002 : 0.12) + b.vx * 0.08, -(FIELD.goalHalfW + 1.8), FIELD.goalHalfW + 1.8);
    let targetZ = ownGoalZ + dir * clamp(3.4 + (gkPositioning - 60) * 0.004 - ballProg * 0.03, 1.1, 3.8);
    let urgent = false;
    let mul = 1.1;

    // Shot incoming: move to the predicted crossing point. A keeper caught off
    // his line needs a beat to read the shot, then backpedals instead of
    // sprinting, so a chip over him has time to drop in.
    if (b.isShot && b.shotTeam !== gk.teamIndex && Math.abs(b.vz) > 1) {
      const tof = (ownGoalZ - b.z) / b.vz;
      if (tof > 0 && tof < 1.4) {
        const t = Math.min(tof, 1.0);
        const isFK = b.setPieceType === 'freekick';
        // A free kick bends in the air and the keeper cannot read the curl:
        // he guesses the straight line, so a curled shot around the wall beats him.
        let predX = b.x + b.vx * t;
        if (!isFK) predX += 0.5 * (b.curve ?? 0) * t * t;
        targetX = clamp(predX, -(FIELD.goalHalfW + 1.0), FIELD.goalHalfW + 1.0);
        targetZ = ownGoalZ + dir * 1.15;
        const offLine = Math.abs(gk.z - ownGoalZ);
        if (gk.shotSeqSeen !== b.shotSeq) {
          gk.shotSeqSeen = b.shotSeq;
          // Reflexes decide how fast the keeper reacts to the shot.
          const readDelay = clamp(0.52 - (gkReflexes - 60) * 0.006, 0.2, 0.5);
          if (b.setPieceType === 'penalty') {
            // From 12 yards the keeper cannot read the shot: he stands, then
            // dives late. Aim at a corner to beat him; a central shot is saved.
            gk.shotReadTimer = Math.min(Math.max(readDelay, 0.15) + 0.05, Math.max(0.08, tof * 0.62));
          } else if (isFK) {
            // The wall blocks his view and the ball swings: late reaction.
            gk.shotReadTimer = Math.min(Math.max(readDelay, 0.2) + 0.12, Math.max(0.1, tof * 0.62));
          } else {
            gk.shotReadTimer = offLine > 2.2 ? Math.min(readDelay, tof * 0.55) : 0;
          }
        }
        if (gk.shotReadTimer > 0) {
          this.steer(gk, gk.x, gk.z, 1, false, 0.2, dt);
          gk.sprinting = false;
          return;
        }
        urgent = offLine <= 2.2 && !isFK;
        mul = isFK ? 0.6 : offLine <= 2.2 ? 1.6 : 0.72;
      }
    }

    // Keeper knowledge: better keepers sense danger earlier and come out
    // further to close the shooting angle.
    const knowledge = keeperSkill(gk);
    const carrier = b.owner && b.owner.teamIndex !== gk.teamIndex ? b.owner : null;

    // Sweeper-keeper: an opponent running at goal in shooting range brings the
    // keeper off his line to narrow the angle and smother the ball at his feet.
    // Set-piece takers are left alone, and a stunned keeper cannot react.
    if (carrier && !this.setPiece && gk.stunTimer <= 0) {
      const carrierProg = (carrier.z - ownGoalZ) * dir;
      const lateral = Math.abs(carrier.x);
      const towardGoal = ((-carrier.x) * carrier.dirX + (ownGoalZ - carrier.z) * carrier.dirZ) > 0;
      if (carrierProg > 0.8 && carrierProg < 16 && lateral < 12 && (towardGoal || carrierProg < 9.5)) {
        const standOff = clamp(1.2 + (16 - carrierProg) * (0.34 + knowledge * 0.26), 2.0, 8.8);
        const advance = Math.min(standOff, Math.max(0.9, carrierProg - 0.45));
        targetZ = ownGoalZ + dir * advance;
        targetX = clamp(
          carrier.x * clamp(advance / Math.max(carrierProg, 1.2), 0, 0.9),
          -(FIELD.goalHalfW + 1.8), FIELD.goalHalfW + 1.8,
        );
        urgent = carrierProg < 11.5;
        mul = 1.22 + knowledge * 0.28;
        const gap = Math.hypot(gk.x - b.x, gk.z - b.z);
        if (gap < 1.25 && this.time >= (gk.smotherReadyAt ?? 0)) {
          gk.smotherReadyAt = this.time + 1.15;
          const gkAvg = (gkPositioning + gkReflexes + gkAttr(gk, 'gkHandling')) / 3;
          let smotherChance = clamp(0.36 + (gkAvg - carrier.attrs.dribbling) * 0.006, 0.18, 0.72);
          if (gk.teamIndex === 1) smotherChance *= Math.sqrt(this.diff.aiAccuracy);
          else smotherChance /= Math.sqrt(this.diff.aiAccuracy);
          if (this.rng() < smotherChance) {
            gk.smotherReadyAt = this.time + 1.5;
            carrier.stunTimer = Math.max(carrier.stunTimer, 0.32);
            this.stealBall(gk, carrier, 'smother');
            gk.holdTimer = 1.0;
            return;
          }
        }
      }
    }

    // Loose ball in the box: come and claim it when no opponent is clearly
    // closer and no team-mate is much better placed.
    if (!carrier && !b.inPass && !b.isShot && ballProg < FIELD.boxDepth - 0.5 && Math.abs(b.x) < FIELD.boxHalfW) {
      let nearestOpp = Infinity;
      let nearestMate = Infinity;
      for (const p of this.players) {
        if (p === gk || p.isGK) continue;
        const d = Math.hypot(p.x - b.x, p.z - b.z);
        if (p.teamIndex === gk.teamIndex) nearestMate = Math.min(nearestMate, d);
        else nearestOpp = Math.min(nearestOpp, d);
      }
      const gd = Math.hypot(gk.x - b.x, gk.z - b.z);
      if (gd <= nearestOpp + 0.45 && gd <= nearestMate + 1.8) {
        this.steer(gk, b.x, b.z, 1.3, true, 0.05, dt);
        return;
      }
    }

    this.steer(gk, targetX, targetZ, mul, urgent, 0.2, dt);
    gk.sprinting = urgent;
  },
};

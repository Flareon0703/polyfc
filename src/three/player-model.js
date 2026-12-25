// Low-poly football player figure with a simple procedural animation rig.

import * as THREE from '../../vendor/three.module.js';
import { LOOK_SKINS, LOOK_HAIRS, LOOK_BOOTS, normalizeLook } from '../data/look.js';

const SKIN_TONES = LOOK_SKINS.map((o) => o.color);
const HAIR_COLORS = LOOK_HAIRS.map((o) => o.color);
const BOOT_COLORS = LOOK_BOOTS.map((o) => o.color);
const KIT_COLOR = '#F2F4EF';

const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));

let sharedNumberCache = new Map();

function numberTexture(number, color = '#F7FBF2') {
  const key = `${number}-${color}`;
  if (sharedNumberCache.has(key)) return sharedNumberCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.font = '800 46px "Bricolage Grotesque", "Manrope", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(4,10,8,0.72)';
  ctx.strokeText(String(number), 32, 34);
  ctx.fillStyle = color;
  ctx.fillText(String(number), 32, 34);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedNumberCache.set(key, tex);
  return tex;
}

export function createPlayerModel({ kit, number = 10, isGK = false, seed = 0, look = null }) {
  const group = new THREE.Group();
  const rig = new THREE.Group(); // tilts and hops
  group.add(rig);

  // The user's character uses the saved look; everyone else gets a seeded look.
  const lk = look ? normalizeLook(look) : null;
  const skin = lk ? SKIN_TONES[lk.skin] : SKIN_TONES[seed % SKIN_TONES.length];
  const hair = lk ? HAIR_COLORS[lk.hair] : HAIR_COLORS[(seed * 3 + 1) % HAIR_COLORS.length];
  const boot = lk ? BOOT_COLORS[lk.boots] : BOOT_COLORS[(seed * 5 + 2) % BOOT_COLORS.length];
  const hairStyle = lk ? lk.style : 'short';
  const accessory = lk ? lk.accessory : 'none';
  const shirtColor = isGK ? kit.keeper : kit.shirt;
  const shirtTrim = isGK ? '#101614' : kit.trim;
  const shortsColor = isGK ? '#101614' : kit.shorts;
  const socksColor = isGK ? kit.keeper : kit.socks;

  const mat = (color) => new THREE.MeshLambertMaterial({ color });
  const mShirt = mat(shirtColor);
  const mTrim = mat(shirtTrim);
  const mShorts = mat(shortsColor);
  const mSocks = mat(socksColor);
  const mSkin = mat(skin);
  const mHair = mat(hair);
  const mBoot = mat(boot);

  // ---- Legs (pivot at hips) ----------------------------------------------
  const hipY = 0.86;
  const legGeo = new THREE.BoxGeometry(0.17, 0.78, 0.2);
  const shortsGeo = new THREE.BoxGeometry(0.21, 0.3, 0.26);
  const bootGeo = new THREE.BoxGeometry(0.18, 0.1, 0.34);

  const makeLeg = (side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.135, hipY, 0);
    const lower = new THREE.Mesh(legGeo, mSocks);
    lower.position.y = -0.4;
    lower.castShadow = true;
    leg.add(lower);
    const shortLeg = new THREE.Mesh(shortsGeo, mShorts);
    shortLeg.position.y = -0.12;
    shortLeg.castShadow = true;
    leg.add(shortLeg);
    const shoe = new THREE.Mesh(bootGeo, mBoot);
    shoe.position.set(0, -0.81, 0.07);
    shoe.castShadow = true;
    leg.add(shoe);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  rig.add(legL, legR);

  // Ankle tape: a white strap just above each boot.
  if (accessory === 'tape') {
    const tapeMat = mat(KIT_COLOR);
    const tapeGeo = new THREE.BoxGeometry(0.2, 0.09, 0.23);
    for (const leg of [legL, legR]) {
      const tape = new THREE.Mesh(tapeGeo, tapeMat);
      tape.position.set(0, -0.71, 0);
      leg.add(tape);
    }
  }

  // ---- Torso --------------------------------------------------------------
  const torsoGeo = new THREE.CylinderGeometry(0.31, 0.25, 0.64, 6);
  const torso = new THREE.Mesh(torsoGeo, mShirt);
  torso.scale.set(1, 1, 0.66);
  torso.position.y = 1.18;
  torso.castShadow = true;
  rig.add(torso);

  const trimGeo = new THREE.CylinderGeometry(0.322, 0.295, 0.14, 6);
  const trim = new THREE.Mesh(trimGeo, mTrim);
  trim.scale.set(1, 1, 0.68);
  trim.position.y = 1.31;
  rig.add(trim);

  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.3), mShorts);
  hips.position.y = 0.86;
  hips.castShadow = true;
  rig.add(hips);

  // ---- Arms (pivot at shoulders) -----------------------------------------
  const armGeo = new THREE.BoxGeometry(0.13, 0.42, 0.15);
  const foreGeo = new THREE.BoxGeometry(0.11, 0.3, 0.12);
  const makeArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.375, 1.43, 0);
    const upper = new THREE.Mesh(armGeo, mShirt);
    upper.position.y = -0.2;
    upper.castShadow = true;
    arm.add(upper);
    const fore = new THREE.Mesh(foreGeo, mSkin);
    fore.position.y = -0.55;
    fore.castShadow = true;
    arm.add(fore);
    arm.rotation.z = side * 0.14;
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  rig.add(armL, armR);

  // Wristbands: white bands on both forearms.
  if (accessory === 'wristbands') {
    const bandMat = mat(KIT_COLOR);
    const bandGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.08, 8);
    for (const arm of [armL, armR]) {
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.set(0, -0.52, 0);
      arm.add(band);
    }
  }

  // ---- Head ---------------------------------------------------------------
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.12, 6), mSkin);
  neck.position.y = 1.55;
  rig.add(neck);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 1), mSkin);
  head.position.y = 1.74;
  head.castShadow = true;
  rig.add(head);

  // Hair by style: short fringe cap, tight buzz, curly afro, long back or shaved.
  if (hairStyle !== 'bald') {
    const capGeo = hairStyle === 'buzz'
      ? new THREE.SphereGeometry(0.198, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.4)
      : new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const hairCap = new THREE.Mesh(capGeo, mHair);
    hairCap.position.set(0, hairStyle === 'buzz' ? 1.79 : 1.775, -0.012);
    hairCap.rotation.x = -0.18;
    hairCap.castShadow = true;
    rig.add(hairCap);
    if (hairStyle === 'curly') {
      const curls = new THREE.Mesh(new THREE.SphereGeometry(0.235, 9, 6), mHair);
      curls.position.set(0, 1.86, -0.035);
      curls.scale.set(1.06, 0.82, 1.04);
      curls.castShadow = true;
      rig.add(curls);
    } else if (hairStyle === 'long') {
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.34, 0.12), mHair);
      back.position.set(0, 1.59, -0.15);
      back.castShadow = true;
      rig.add(back);
    }
  }

  // Headband: a slim ring around the forehead.
  if (accessory === 'headband') {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.196, 0.028, 6, 16),
      mat(KIT_COLOR),
    );
    band.position.set(0, 1.785, -0.01);
    band.rotation.x = Math.PI / 2 + 0.14;
    rig.add(band);
  }

  // ---- Shirt number on the back ------------------------------------------
  const numPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.32),
    new THREE.MeshBasicMaterial({ map: numberTexture(number, shirtTrim === '#101614' ? '#F7FBF2' : '#FFFFFF'), transparent: true, depthWrite: false }),
  );
  numPlane.position.set(0, 1.22, -0.205);
  numPlane.rotation.y = Math.PI;
  rig.add(numPlane);

  const scale = 0.94 + ((seed % 5) * 0.028) + (isGK ? 0.03 : 0);
  group.scale.setScalar(scale);

  // ---- Animation ----------------------------------------------------------
  const anim = { phase: (seed * 1.7) % (Math.PI * 2), run: 0, hop: 0 };

  function update(p, dt) {
    const vx = p.vx || 0;
    const vz = p.vz || 0;
    const speed = Math.hypot(vx, vz);
    const targetRun = Math.min(1, speed / 5.0);
    anim.run += (targetRun - anim.run) * Math.min(1, dt * 10);
    anim.phase += dt * (4.5 + speed * 2.1);
    const swing = Math.sin(anim.phase) * 0.92 * anim.run;

    legL.rotation.set(swing, 0, 0);
    legR.rotation.set(-swing, 0, 0);
    armL.rotation.set(-swing * 0.75, 0, -0.14);
    armR.rotation.set(swing * 0.75, 0, 0.14);
    head.rotation.set(0, 0, 0);

    rig.rotation.set(0.08 * anim.run, 0, 0);
    rig.position.y = Math.abs(Math.sin(anim.phase)) * 0.05 * anim.run;

    if (p.kickTimer > 0) {
      const k = Math.min(1, p.kickTimer / 0.28);
      legR.rotation.x = -1.35 * k;
      armL.rotation.x = 0.7 * k;
    }

    if (p.stunTimer > 0 && !p.slideTimer) {
      rig.rotation.x = -0.25;
    }

    if (p.slideTimer > 0) {
      rig.rotation.x = -1.15;
      rig.position.y = 0.28;
      legL.rotation.x = 0.25;
      legR.rotation.x = -0.35;
      armL.rotation.x = 0.4;
      armR.rotation.x = -0.6;
    }

    // ---- Goalkeeper: full-stretch dive, save hold pose and ready stance ----
    if (p.isGK && p.diveTimer > 0.02) {
      const d = clampNum((0.42 - p.diveTimer) / 0.16, 0, 1);
      const power = clampNum(p.divePower ?? 0.6, 0.35, 1);
      const dir = (p.diveDirX || 1) >= 0 ? 1 : -1;
      const up = clampNum(p.diveUp ?? 0, 0, 1);
      const dz = clampNum(p.diveDirZ ?? 0, -1, 1);
      // Sideways tilt grows with dive power; high balls stretch up and forward
      // less, low balls tilt further and stay closer to the grass.
      rig.rotation.z = -dir * (0.55 + power * 0.7) * d;
      rig.rotation.x = -0.25 * d * (1 - up * 0.45) + dz * 0.25 * d;
      rig.position.y = (0.10 + power * 0.22 + up * 0.30) * d;
      const lead = dir > 0 ? armR : armL;
      const trail = dir > 0 ? armL : armR;
      const leadBase = dir > 0 ? 0.14 : -0.14;
      const trailBase = dir > 0 ? -0.14 : 0.14;
      lead.rotation.x = -(1.45 + up * 0.35) * d;
      lead.rotation.z = leadBase + dir * 0.45 * d;
      trail.rotation.x = -(0.9 + up * 0.2) * d;
      trail.rotation.z = trailBase + dir * 0.12 * d;
      legL.rotation.x = 0.45 * d * (dir > 0 ? 0.6 : 1);
      legR.rotation.x = -0.35 * d * (dir > 0 ? 1 : 0.6);
      head.rotation.x = -0.2 * d * up;
    } else if (p.isGK && p.saveTimer > 0) {
      const t = clampNum(p.saveTimer / 0.35, 0, 1);
      rig.rotation.z = 0;
      rig.position.y = 0.02 * t;
      if (p.saveKind === 'catch') {
        // Secure catch: crouch a little and hug the ball into the chest.
        rig.rotation.x = 0.22 * t;
        armL.rotation.set(-1.05 * t, 0, 0.35 * t);
        armR.rotation.set(-1.05 * t, 0, -0.35 * t);
        legL.rotation.x = 0.18 * t;
        legR.rotation.x = 0.18 * t;
        head.rotation.x = 0.12 * t;
      } else {
        // Parry: both arms push the ball away in front of the body.
        rig.rotation.x = 0.10 * t;
        armL.rotation.set(-1.35 * t, 0, 0.55 * t);
        armR.rotation.set(-1.35 * t, 0, -0.55 * t);
        legL.rotation.x = 0.08 * t;
        legR.rotation.x = -0.05 * t;
      }
    } else if (p.isGK && speed < 1.2 && !p._hasBall && !p.celebrate && !p.dejected) {
      // Ready stance between shots: keeper on his toes with arms out wide.
      rig.rotation.x = 0.14;
      rig.rotation.z = 0;
      armL.rotation.set(-0.35, 0, -0.5);
      armR.rotation.set(-0.35, 0, 0.5);
    }

    // ---- Header: jump and snap the head at the ball ----
    if (!p.isGK && p.headerTimer > 0) {
      const jump = 0.22 * Math.sin(clampNum((0.4 - p.headerTimer) / 0.2, 0, 1) * Math.PI);
      rig.position.y = jump;
      head.rotation.x = -0.35;
      armL.rotation.set(armL.rotation.x, 0, -0.55);
      armR.rotation.set(armR.rotation.x, 0, 0.55);
    }

    if (p.celebrate && p.celebrateMode === 'slide') {
      // Knee slide: low, leaning back, arms wide.
      anim.hop = 0;
      rig.rotation.set(-0.62 + Math.sin(anim.phase * 0.5) * 0.04, 0, 0);
      rig.position.y = -0.36;
      legL.rotation.set(-1.02, 0, -0.12);
      legR.rotation.set(-1.3, 0, 0.16);
      armL.rotation.set(-0.5, 0, -1.22);
      armR.rotation.set(-0.5, 0, 1.22);
      head.rotation.x = -0.15;
    } else if (p.celebrate && p.celebrateMode === 'arms') {
      // Scorer after the slide: arms spread wide, bouncing on the spot.
      anim.hop += dt * 8.4;
      armL.rotation.set(-0.35, 0, -1.28);
      armR.rotation.set(-0.35, 0, 1.28);
      legL.rotation.x = -0.1;
      legR.rotation.x = 0.1;
      rig.position.y = Math.abs(Math.sin(anim.hop)) * 0.38;
      rig.rotation.set(-0.05, 0, 0);
      head.rotation.x = -0.18;
    } else if (p.celebrate) {
      // Team-mates jump with both arms up.
      anim.hop += dt * 9;
      armL.rotation.set(-2.7, 0, -0.42);
      armR.rotation.set(-2.7, 0, 0.42);
      rig.position.y = Math.abs(Math.sin(anim.hop)) * 0.42;
      rig.rotation.set(-0.06, 0, 0);
      head.rotation.x = -0.16;
    } else {
      anim.hop = 0;
    }

    if (p.dejected && !p.celebrate) {
      // Conceding players: heads down, shoulders slumped, arms hanging.
      rig.rotation.set(0.2, 0, 0);
      rig.position.y = 0;
      legL.rotation.x = 0.1;
      legR.rotation.x = -0.08;
      armL.rotation.set(0.08, 0, -0.05);
      armR.rotation.set(0.08, 0, 0.05);
      head.rotation.x = 0.36;
    }

    // Defensive wall: upright, arms guarding in front, feet apart, no run cycle.
    if (p.inWall && !p.isGK && !p.celebrate && !p.dejected && !(p.stunTimer > 0)
      && !(p.slideTimer > 0) && !(p.diveTimer > 0) && !(p.headerTimer > 0)) {
      rig.rotation.set(0.02, 0, 0);
      rig.position.y = 0;
      legL.rotation.set(0.04, 0, 0.07);
      legR.rotation.set(-0.04, 0, -0.07);
      armL.rotation.set(-0.62, 0, 0.16);
      armR.rotation.set(-0.62, 0, -0.16);
      head.rotation.set(0.06, 0, 0);
    }

    group.position.set(p.x, 0, p.z);
    const dx = p.dirX || 0;
    const dz = p.dirZ || 1;
    if (dx !== 0 || dz !== 0) group.rotation.y = Math.atan2(dx, dz);
  }

  function dispose() {
    group.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose?.();
        if (o.material && o.material !== undefined) {
          // Materials are per-model except the number texture (cached).
          if (o.material.map && o.material.transparent && !o.material._shared) o.material.map = null;
          o.material.dispose?.();
        }
      }
    });
  }

  return { group, update, dispose };
}

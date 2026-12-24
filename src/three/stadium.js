// Low-poly night-match stadium built from primitives. One instance per club
// theme; used both behind the menus (showcase) and during live matches.

import * as THREE from '../../vendor/three.module.js';
import { FIELD } from '../engine/match-helpers.js';

const { halfW, halfL, goalHalfW, goalH, goalDepth, boxHalfW, boxDepth, sixHalfW, sixDepth, circleR } = FIELD;

const HOME_SEAT_BIAS = 0.62;

function gradientTexture(stops) {
  const cv = document.createElement('canvas');
  cv.width = 8; cv.height = 256;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [p, c] of stops) g.addColorStop(p, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Tiled mown-grass texture: soft blade speckles and gentle mower bands. It is
// drawn near white so each stripe's colour tints it.
function grassTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const dark = Math.random() < 0.5;
    ctx.fillStyle = dark
      ? `rgba(16, 54, 30, ${0.05 + Math.random() * 0.13})`
      : `rgba(255, 255, 226, ${0.04 + Math.random() * 0.1})`;
    ctx.fillRect(x, y, 1.15, 2 + Math.random() * 4);
  }
  for (let y = 0; y < 128; y += 32) {
    const g = ctx.createLinearGradient(0, y, 0, y + 32);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(0.5, 'rgba(0, 0, 0, 0.07)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, 128, 32);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function adTexture(text, bg, fg) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 96;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = fg;
  ctx.font = '800 50px "Bricolage Grotesque", "Manrope", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 52);
  // Small corner blocks for a broadcast-board feel.
  ctx.fillRect(0, 0, 18, 96);
  ctx.fillRect(494, 0, 18, 96);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createStadium({ homeClub, awayClub } = {}) {
  const group = new THREE.Group();
  const disposables = [];
  const track = (x) => { disposables.push(x); return x; };
  const lambert = (opts) => track(new THREE.MeshLambertMaterial(opts));
  const basic = (opts) => track(new THREE.MeshBasicMaterial(opts));

  const homeColors = homeClub?.colors ?? {
    primary: '#14263F', secondary: '#F3EBDD', accent: '#F2B335', shorts: '#14263F', socks: '#14263F',
  };
  const awayColors = awayClub?.colors ?? {
    primary: '#B01E2C', secondary: '#F4E4C8', accent: '#1E6F8F',
  };
  const accent = homeColors.accent ?? '#D7FF3F';

  // ---- Sky dome -----------------------------------------------------------
  const skyTex = track(gradientTexture([[0, '#123D55'], [0.42, '#0B292C'], [1, '#07130F']]));
  const sky = new THREE.Mesh(
    track(new THREE.SphereGeometry(150, 24, 12)),
    basic({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  sky.renderOrder = -10;
  group.add(sky);

  // ---- Ground and pitch ---------------------------------------------------
  const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(240, 240)), lambert({ color: '#0B1F18' }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.06;
  ground.receiveShadow = true;
  group.add(ground);

  const apron = new THREE.Mesh(track(new THREE.PlaneGeometry(halfW * 2 + 14, halfL * 2 + 14)), lambert({ color: '#184831' }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.03;
  apron.receiveShadow = true;
  group.add(apron);

  const stripeCount = 16;
  const stripeLen = (halfL * 2) / stripeCount;
  const stripeGeo = track(new THREE.PlaneGeometry(halfW * 2, stripeLen));
  const grassTex = track(grassTexture());
  grassTex.repeat.set((halfW * 2) / 6.5, stripeLen / 6.5);
  // Slightly richer two-tone stripes with grass grain on top.
  const stripeMatA = lambert({ color: '#3F9E67', map: grassTex });
  const stripeMatB = lambert({ color: '#38925D', map: grassTex });
  for (let i = 0; i < stripeCount; i++) {
    const s = new THREE.Mesh(stripeGeo, i % 2 === 0 ? stripeMatA : stripeMatB);
    s.rotation.x = -Math.PI / 2;
    s.position.set(0, 0, -halfL + stripeLen * (i + 0.5));
    s.receiveShadow = true;
    group.add(s);
  }

  // ---- Pitch markings -----------------------------------------------------
  const lineMat = basic({ color: '#EEF9E8', transparent: true, opacity: 0.92 });
  const addLine = (w, l, x, z) => {
    const m = new THREE.Mesh(track(new THREE.PlaneGeometry(w, l)), lineMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.014, z);
    group.add(m);
  };
  const T = 0.16;
  addLine(halfW * 2, T, 0, -halfL);
  addLine(halfW * 2, T, 0, halfL);
  addLine(T, halfL * 2, -halfW, 0);
  addLine(T, halfL * 2, halfW, 0);
  addLine(halfW * 2, T, 0, 0); // halfway line

  const ringGeo = track(new THREE.RingGeometry(circleR - 0.09, circleR + 0.07, 56));
  const centreRing = new THREE.Mesh(ringGeo, lineMat);
  centreRing.rotation.x = -Math.PI / 2;
  centreRing.position.y = 0.014;
  group.add(centreRing);
  const spotGeo = track(new THREE.CircleGeometry(0.24, 12));
  const centreSpot = new THREE.Mesh(spotGeo, lineMat);
  centreSpot.rotation.x = -Math.PI / 2;
  centreSpot.position.y = 0.015;
  group.add(centreSpot);

  // Corner arcs: a quarter circle tucked inside each corner flag.
  const cornerArcGeo = track(new THREE.RingGeometry(0.72, 0.88, 10, 1, 0, Math.PI / 2));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const arc = new THREE.Mesh(cornerArcGeo, lineMat);
      arc.rotation.x = -Math.PI / 2;
      arc.rotation.z = Math.atan2(sz, -sx) - Math.PI / 4;
      arc.position.set(sx * halfW, 0.014, sz * halfL);
      group.add(arc);
    }
  }

  const penArcGeo = track(new THREE.RingGeometry(8.38, 8.56, 22, 1, 0, Math.PI * 0.848));

  for (const dir of [-1, 1]) {
    const goalLine = dir * halfL;
    const boxLineZ = goalLine - dir * boxDepth;
    const sixLineZ = goalLine - dir * sixDepth;
    // Penalty box
    addLine(boxHalfW * 2, T, 0, boxLineZ);
    addLine(T, boxDepth, -boxHalfW, boxLineZ + dir * boxDepth * 0.5);
    addLine(T, boxDepth, boxHalfW, boxLineZ + dir * boxDepth * 0.5);
    // Six-yard box
    addLine(sixHalfW * 2, T, 0, sixLineZ);
    addLine(T, sixDepth, -sixHalfW, sixLineZ + dir * sixDepth * 0.5);
    addLine(T, sixDepth, sixHalfW, sixLineZ + dir * sixDepth * 0.5);
    // Penalty spot
    const spotZ = goalLine - dir * 8;
    const spot = new THREE.Mesh(spotGeo, lineMat);
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(0, 0.015, spotZ);
    group.add(spot);
    // Penalty arc (the "D") where the box meets the 8.5 m circle.
    const arc = new THREE.Mesh(penArcGeo, lineMat);
    arc.rotation.x = -Math.PI / 2;
    arc.rotation.z = dir > 0 ? 0.238 : Math.PI + 0.238;
    arc.position.set(0, 0.014, spotZ);
    group.add(arc);
  }

  // ---- Goals --------------------------------------------------------------
  const postMat = lambert({ color: '#F6FAF3', emissive: '#3A4A40', emissiveIntensity: 0.25 });
  const postGeo = track(new THREE.CylinderGeometry(0.12, 0.12, goalH, 8));
  const barGeo = track(new THREE.CylinderGeometry(0.12, 0.12, goalHalfW * 2 + 0.24, 8));
  const netMat = track(new THREE.LineBasicMaterial({ color: '#E9F6E4', transparent: true, opacity: 0.34 }));

  for (const dir of [-1, 1]) {
    const gz = dir * halfL;
    const backZ = gz + dir * goalDepth;
    for (const sx of [-goalHalfW, goalHalfW]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(sx, goalH / 2, gz);
      post.castShadow = true;
      group.add(post);
      // Back support post
      const back = new THREE.Mesh(postGeo, postMat);
      back.scale.y = 0.55;
      back.position.set(sx, goalH * 0.275, backZ);
      group.add(back);
    }
    const bar = new THREE.Mesh(barGeo, postMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, goalH, gz);
    bar.castShadow = true;
    group.add(bar);

    // Net grid as line segments.
    const pts = [];
    const seg = (x1, y1, z1, x2, y2, z2) => pts.push(x1, y1, z1, x2, y2, z2);
    const cols = 12;
    const rows = 5;
    for (let i = 0; i <= cols; i++) {
      const x = -goalHalfW + (i / cols) * goalHalfW * 2;
      seg(x, 0, backZ, x, goalH, backZ);
      seg(x, goalH, gz, x, goalH, backZ);
    }
    for (let j = 0; j <= rows; j++) {
      const y = (j / rows) * goalH;
      seg(-goalHalfW, y, backZ, goalHalfW, y, backZ);
      for (const sx of [-goalHalfW, goalHalfW]) seg(sx, y, gz, sx, y, backZ);
    }
    for (let i = 0; i <= cols; i++) {
      const x = -goalHalfW + (i / cols) * goalHalfW * 2;
      seg(x, goalH, gz, x, goalH, backZ);
    }
    const netGeo = track(new THREE.BufferGeometry());
    netGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.LineSegments(netGeo, netMat));
  }

  // ---- Stands and crowd ---------------------------------------------------
  const homePalette = [homeColors.primary, homeColors.primary, homeColors.secondary, homeColors.accent, awayColors.primary, '#EFE7D6', '#22323C', '#B58B62'];
  const mixedPalette = ['#E9E1CF', '#C9B48A', '#4E6572', awayColors.primary, awayColors.secondary, homeColors.accent, '#2B3B44', '#8C6A4F', '#D9D2C3'];

  const crowdGeo = track(new THREE.BoxGeometry(0.46, 0.5, 0.46));
  const crowdMat = lambert({ color: '#FFFFFF' });

  function addStand({ width, tiers, distance, rotation, seatBias, roof = true }) {
    const tierH = 0.85;
    const tierD = 1.55;
    const stand = new THREE.Group();
    const tierGeo = track(new THREE.BoxGeometry(width, tierH, tierD));
    const matA = lambert({ color: '#16261F' });
    const matB = lambert({ color: '#12201A' });
    for (let i = 0; i < tiers; i++) {
      const tier = new THREE.Mesh(tierGeo, i % 2 === 0 ? matA : matB);
      tier.position.set(0, tierH * (i + 0.5), distance + i * tierD);
      tier.receiveShadow = true;
      stand.add(tier);
    }
    const wallH = tiers * tierH + 1.4;
    const wall = new THREE.Mesh(track(new THREE.BoxGeometry(width + 1.6, wallH, 0.6)), lambert({ color: '#0D1915' }));
    wall.position.set(0, wallH / 2, distance + tiers * tierD + 0.3);
    stand.add(wall);

    if (roof) {
      const roofDepth = tiers * tierD + 2.4;
      const roofMesh = new THREE.Mesh(track(new THREE.BoxGeometry(width + 3, 0.28, roofDepth)), lambert({ color: '#0C1814' }));
      roofMesh.position.set(0, tiers * tierH + 3.1, distance + tiers * tierD * 0.5 + 0.4);
      roofMesh.castShadow = true;
      stand.add(roofMesh);
      const trim = new THREE.Mesh(
        track(new THREE.BoxGeometry(width + 3, 0.12, 0.3)),
        basic({ color: accent }),
      );
      trim.position.set(0, tiers * tierH + 2.95, distance - 0.75);
      stand.add(trim);
      const pillarGeo = track(new THREE.CylinderGeometry(0.14, 0.18, tiers * tierH + 3, 6));
      const pillarMat = lambert({ color: '#1C2B25' });
      for (const sx of [-width / 2 - 0.6, 0, width / 2 + 0.6]) {
        const p = new THREE.Mesh(pillarGeo, pillarMat);
        p.position.set(sx, (tiers * tierH + 3) / 2, distance + tiers * tierD + 0.2);
        stand.add(p);
      }
    }

    // Crowd instances.
    const seats = [];
    for (let i = 0; i < tiers; i++) {
      for (let x = -width / 2 + 0.7; x <= width / 2 - 0.7; x += 1.02) {
        for (let r = 0; r < 2; r++) {
          seats.push({
            x: x + (Math.random() - 0.5) * 0.3,
            y: tierH * (i + 1) + 0.26,
            z: distance + i * tierD + 0.36 + r * 0.72 + (Math.random() - 0.5) * 0.12,
          });
        }
      }
    }
    const filled = seats.filter(() => Math.random() < 0.86);
    const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, filled.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    filled.forEach((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.y = (Math.random() - 0.5) * 0.5;
      const sc = 0.86 + Math.random() * 0.32;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      crowd.setMatrixAt(idx, dummy.matrix);
      const useHome = Math.random() < seatBias;
      const pal = useHome ? homePalette : mixedPalette;
      color.set(pal[Math.floor(Math.random() * pal.length)]);
      color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
      crowd.setColorAt(idx, color);
    });
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    stand.add(crowd);

    stand.rotation.y = rotation;
    group.add(stand);
  }

  // North stand (behind +z goal), South behind -z, East (+x), West (-x).
  addStand({ width: 58, tiers: 7, distance: halfL + 3.6, rotation: 0, seatBias: HOME_SEAT_BIAS });
  addStand({ width: 58, tiers: 6, distance: halfL + 3.6, rotation: Math.PI, seatBias: 0.3 });
  addStand({ width: 49, tiers: 6, distance: halfW + 3.2, rotation: Math.PI / 2, seatBias: 0.34 });
  addStand({ width: 49, tiers: 6, distance: halfW + 3.2, rotation: -Math.PI / 2, seatBias: 0.34 });

  // ---- Corner flags -------------------------------------------------------
  const flagPoleGeo = track(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 5));
  const flagPoleMat = lambert({ color: '#E9F0E4' });
  const flagGeo = track(new THREE.PlaneGeometry(0.55, 0.36));
  const flagMat = basic({ color: accent, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * halfW;
      const pz = sz * halfL;
      const pole = new THREE.Mesh(flagPoleGeo, flagPoleMat);
      pole.position.set(px, 0.75, pz);
      group.add(pole);
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.rotation.y = Math.PI / 2;
      flag.position.set(px, 1.32, pz - sz * 0.3);
      group.add(flag);
    }
  }

  // ---- Advertising boards -------------------------------------------------
  const boardTexts = [
    adTexture('POLYFC', '#D7FF3F', '#07110E'),
    adTexture('POLY LEAGUE', '#FF6A4A', '#07110E'),
    adTexture('PLAY BOLD', '#0E1F19', '#D7FF3F'),
    adTexture('SEVEN-A-SIDE', '#0E1F19', '#F2F7EF'),
  ].map(track);
  const boardGeoWide = track(new THREE.PlaneGeometry(11.5, 1.15));
  const boardGeoTall = track(new THREE.PlaneGeometry(9.5, 1.15));
  const boardBackGeoWide = track(new THREE.BoxGeometry(11.5, 1.2, 0.18));
  const boardBackTall = track(new THREE.BoxGeometry(9.5, 1.2, 0.18));
  const boardBackMat = lambert({ color: '#0B1512' });
  let boardSeq = 0;
  const addBoard = (x, z, rotY, wide = true) => {
    const tex = boardTexts[boardSeq++ % boardTexts.length];
    const m = new THREE.Mesh(wide ? boardGeoWide : boardGeoTall, basic({ map: tex }));
    m.position.set(x, 0.68, z);
    m.rotation.y = rotY;
    group.add(m);
    const b = new THREE.Mesh(wide ? boardBackGeoWide : boardBackTall, boardBackMat);
    b.position.set(x - Math.sin(rotY) * 0.1, 0.66, z - Math.cos(rotY) * 0.1);
    b.rotation.y = rotY;
    group.add(b);
  };
  for (const z of [-20, -6.8, 6.8, 20]) {
    addBoard(halfW + 2.3, z, -Math.PI / 2, true);
    addBoard(-halfW - 2.3, z, Math.PI / 2, true);
  }
  for (const x of [-16, 0, 16]) {
    addBoard(x, halfL + 2.6, Math.PI, false);
    addBoard(x, -halfL - 2.6, 0, false);
  }

  // ---- Floodlights --------------------------------------------------------
  const poleGeo = track(new THREE.CylinderGeometry(0.22, 0.34, 22, 6));
  const poleMat = lambert({ color: '#1D2C27' });
  const frameGeo = track(new THREE.BoxGeometry(6.2, 2.9, 0.42));
  const lampGeo = track(new THREE.BoxGeometry(5.6, 2.3, 0.2));
  const frameMat = lambert({ color: '#0F1B17' });
  const lampMat = basic({ color: '#F7FFE4' });
  const lightTint = [accent, '#FFE9B8', '#FFE9B8', accent];
  let lt = 0;
  for (const cx of [-1, 1]) {
    for (const cz of [-1, 1]) {
      const tower = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 11;
      pole.castShadow = true;
      tower.add(pole);
      const head = new THREE.Group();
      const frame = new THREE.Mesh(frameGeo, frameMat);
      head.add(frame);
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.z = 0.14;
      head.add(lamp);
      head.position.y = 22.4;
      head.lookAt(new THREE.Vector3(-cx * 30, 6, -cz * 38));
      // lookAt makes +z face the target; the lamp should face inward.
      tower.add(head);
      tower.position.set(cx * 34, 0, cz * 42);
      group.add(tower);

      const glow = new THREE.PointLight(lightTint[lt++ % lightTint.length], 0.55, 110, 0);
      glow.position.set(cx * 26, 17, cz * 32);
      group.add(glow);
    }
  }

  return {
    group,
    accent,
    dispose() {
      for (const d of disposables) {
        try { d.dispose?.(); } catch { /* ignore */ }
      }
      group.clear();
    },
  };
}

// Three.js view: a slow stadium showcase behind the menus and the live match
// on FC-style cameras. The default camera sits on the main stand (-x) and
// looks across the pitch (+x), so screen-right is +z and the user's team
// attacks to the right. Players can pick Tele Broadcast, Broadcast, Tactical,
// Co-op, Classic, Dynamic, Pro (follows your player) or End to End (high behind
// your goal, where the controls turn with the camera), plus FC-style sliders.
// The camera pans, zooms in near either box, cuts to a low close-up of the
// scorer to celebrate a goal, then cuts back for the kickoff.

import * as THREE from '../../vendor/three.module.js';
import { createStadium } from './stadium.js';
import { createPlayerModel } from './player-model.js';
import { getTeam } from '../data/teams.js';
import { FIELD } from '../engine/match-helpers.js';
import { cameraLens, cameraType, normalizeCameraSettings } from '../data/cameras.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

const CONFETTI_COUNT = 175;
const CONFETTI_FALLBACK = ['#D7FF3F', '#FFFFFF', '#FFC24A', '#68D8FF', '#FF6A4A'];

function kitFor(club, isGK) {
  const c = club.colors;
  return {
    shirt: c.primary,
    trim: c.secondary,
    shorts: c.shorts,
    socks: c.socks,
    keeper: c.keeper,
  };
}

export class MatchView {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#07110E');
    this.scene.fog = new THREE.FogExp2('#081613', 0.0048);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 340);
    this.camera.position.set(30, 28, 44);
    this.camera.lookAt(-6, 1.5, 0);

    this.hemi = new THREE.HemisphereLight(0xd9ecff, 0x163826, 1.12);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff2da, 2.05);
    this.sun.position.set(20, 42, 14);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -36; sc.right = 36; sc.top = 46; sc.bottom = -46; sc.near = 5; sc.far = 104;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.mode = 'showcase';
    this.stadium = null;
    this.stadiumKey = null;
    this.orbitT = 0.4;
    this.match = null;
    this.matchGroup = null;
    this.models = new Map();
    this.shake = 0;
    this.camPos = new THREE.Vector3(0, 16.5, -27);
    this.camLook = new THREE.Vector3(0, 0.6, 0);
    this.tmpLook = new THREE.Vector3();
    this.reduced = false;
    // FC-style camera choice + sliders (see data/cameras.js).
    this.camSettings = normalizeCameraSettings();
    this.powerZoomK = 0;

    // Goal celebration state.
    this.goalCam = null;
    this.lastGoalRef = null;
    this.confetti = null;
    this.teamColors = [];
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this._rw = w;
    this._rh = h;
    this.camera.aspect = Math.max(0.2, w / Math.max(1, h));
    this.applyLens();
  }

  /** Camera lens + follow distances for the current camera and screen shape. */
  lensFor(aspect = this.camera.aspect) {
    if (this.mode === 'showcase') {
      return { fov: aspect < 0.8 ? 46 : 42, y: 28, dz: 57, look: 0, lookX: 1, minZ: -99 };
    }
    return cameraLens(this.camSettings, aspect, this._rh);
  }

  applyLens() {
    const lens = this.lensFor();
    this.camera.fov = lens.fov;
    this.camera.updateProjectionMatrix();
  }

  /** Apply FC-style camera settings (normalised copy). Cuts straight to a new
   *  rig when the camera type changes, so the preview never flies through the stand. */
  setCameraSettings(settings) {
    const next = normalizeCameraSettings(settings);
    const prevMode = cameraType(this.camSettings?.type).mode;
    const nextMode = cameraType(next.type).mode;
    this.camSettings = next;
    this.applyLens();
    if (this.mode === 'match' && this.match && !this.goalCam && prevMode !== nextMode) {
      this.snapBroadcastCam(this.match.engine);
    }
  }

  /** Map screen-relative input (sx = right, sy = up) to world axes for the current camera. */
  inputToWorld(sx, sy) {
    const mode = cameraType(this.camSettings?.type).mode;
    if (mode !== 'end') return { mx: sy, mz: sx };
    // End to End looks up the pitch (+z) with a small sideways lean. Use the
    // camera's real ground direction so the controls always match the picture.
    const fx = this.camLook.x - this.camPos.x;
    const fz = this.camLook.z - this.camPos.z;
    const fl = Math.hypot(fx, fz) || 1;
    const ux = fx / fl;
    const uz = fz / fl;
    // Screen-right on the ground = forward × up = (-uz, ux).
    return { mx: -uz * sx + ux * sy, mz: ux * sx + uz * sy };
  }

  // -------------------------------------------------------------------------
  // Stadium lifecycle
  // -------------------------------------------------------------------------

  loadStadium(clubId, key) {
    if (this.stadiumKey === key && this.stadium) return;
    if (this.stadium) {
      this.scene.remove(this.stadium.group);
      this.stadium.dispose();
    }
    const club = getTeam(clubId) ?? getTeam('man-utd');
    const rival = getTeam(club.rival) ?? getTeam('liverpool');
    this.stadium = createStadium({ homeClub: club, awayClub: rival });
    this.scene.add(this.stadium.group);
    this.stadiumKey = key;
  }

  setShowcase(clubId = 'man-utd') {
    this.clearMatch();
    this.loadStadium(clubId, `show-${clubId}`);
    this.mode = 'showcase';
    this.applyLens();
  }

  clearMatch() {
    if (this.matchGroup) {
      this.scene.remove(this.matchGroup);
      for (const model of this.models.values()) model.dispose();
      this.models.clear();
      this.matchGroup.traverse((o) => {
        if (o.isMesh) {
          o.geometry?.dispose?.();
          o.material?.dispose?.();
        }
      });
    }
    this.matchGroup = null;
    this.match = null;
    this.goalCam = null;
    this.lastGoalRef = null;
    this.confetti = null;
    this.ballMesh = null;
    this.ballShadow = null;
    this.activeRing = null;
  }

  startMatch(engine) {
    this.clearMatch();
    const homeId = engine.userTeam.clubId;
    this.loadStadium(homeId, `match-${homeId}-${engine.oppTeam.clubId}`);
    this.mode = 'match';
    this.applyLens();

    const group = new THREE.Group();
    this.matchGroup = group;
    this.scene.add(group);

    // Players
    let seed = Math.floor(Math.random() * 7);
    for (const p of engine.players) {
      const club = getTeam(p.team.clubId) ?? getTeam('man-utd');
      const model = createPlayerModel({
        kit: kitFor(club, p.isGK),
        number: p.number,
        isGK: p.isGK,
        seed,
      });
      seed += 3;
      model.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      group.add(model.group);
      this.models.set(p.id, model);
    }

    // Ball
    const ballGeo = new THREE.IcosahedronGeometry(FIELD.ballR, 1);
    const ballMat = new THREE.MeshLambertMaterial({ color: '#F7FAF4', emissive: '#243028', emissiveIntensity: 0.35 });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    group.add(this.ballMesh);

    const blobGeo = new THREE.CircleGeometry(FIELD.ballR * 1.05, 16);
    const blobMat = new THREE.MeshBasicMaterial({ color: '#04100B', transparent: true, opacity: 0.32, depthWrite: false });
    this.ballShadow = new THREE.Mesh(blobGeo, blobMat);
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.03;
    group.add(this.ballShadow);

    // Active player marker
    const ringGeo = new THREE.RingGeometry(0.62, 0.8, 28);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#D7FF3F', transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide });
    this.activeRing = new THREE.Mesh(ringGeo, ringMat);
    this.activeRing.rotation.x = -Math.PI / 2;
    this.activeRing.position.y = 0.04;
    this.activeRing.visible = false;
    group.add(this.activeRing);

    // Confetti for goal celebrations (one instanced mesh reused every goal).
    this.teamColors = engine.teams.map((tm, i) => {
      const c = getTeam(tm.clubId)?.colors;
      const base = c ? [c.accent, c.primary, c.secondary] : [];
      return [...base.filter(Boolean), i === 0 ? '#D7FF3F' : '#FF6A4A', '#FFFFFF', '#FFC24A'];
    });
    const cGeo = new THREE.PlaneGeometry(0.2, 0.32);
    const cMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.96 });
    const cMesh = new THREE.InstancedMesh(cGeo, cMat, CONFETTI_COUNT);
    cMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    cMesh.frustumCulled = false;
    cMesh.visible = false;
    group.add(cMesh);
    this.confetti = {
      mesh: cMesh,
      parts: Array.from({ length: CONFETTI_COUNT }, () => ({
        x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, life: 0, max: 0,
      })),
      t: 0,
      active: false,
    };

    this.match = { engine };
    this.goalCam = null;
    this.lastGoalRef = engine.lastGoal ?? null;
    this.shake = 0;
    this.powerZoomK = 0;

    // Start on the selected camera, level with the kickoff spot.
    this.snapBroadcastCam(engine);
  }

  pulse(amount = 0.3) {
    this.shake = Math.max(this.shake, amount);
  }

  // -------------------------------------------------------------------------
  // Goal celebration: confetti, low scorer camera
  // -------------------------------------------------------------------------

  spawnConfetti(teamIndex, x, z) {
    const cf = this.confetti;
    if (!cf) return;
    const colors = this.teamColors[teamIndex]?.length ? this.teamColors[teamIndex] : CONFETTI_FALLBACK;
    for (let i = 0; i < cf.parts.length; i++) {
      const p = cf.parts[i];
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.random() * 1.7;
      p.x = x + Math.cos(ang) * rad;
      p.z = z + Math.sin(ang) * rad;
      // Start low and pop up: the goal close-up is low to the grass.
      p.y = 0.9 + Math.random() * 1.9;
      const out = 0.8 + Math.random() * 2.6;
      p.vx = Math.cos(ang) * out + (Math.random() - 0.5) * 1.4;
      p.vz = Math.sin(ang) * out + (Math.random() - 0.5) * 1.4;
      p.vy = 2.2 + Math.random() * 2.8;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.rz = Math.random() * Math.PI;
      p.wx = (Math.random() - 0.5) * 12;
      p.wy = (Math.random() - 0.5) * 10;
      p.wz = (Math.random() - 0.5) * 12;
      p.max = 3.2 + Math.random() * 1.2;
      p.life = 0;
      this._color.set(colors[Math.floor(Math.random() * colors.length)] ?? CONFETTI_FALLBACK[i % CONFETTI_FALLBACK.length]);
      cf.mesh.setColorAt(i, this._color);
    }
    if (cf.mesh.instanceColor) cf.mesh.instanceColor.needsUpdate = true;
    cf.t = 0;
    cf.active = true;
    cf.mesh.visible = true;
  }

  updateConfetti(dt) {
    const cf = this.confetti;
    if (!cf || !cf.active) return;
    cf.t += dt;
    const dummy = this._dummy;
    // Shrink the paper on tall screens, where the narrow lens magnifies
    // pieces that drift close to the camera.
    const paper = clamp(this.camera.aspect / 1.3, 0.58, 1);
    let alive = 0;
    for (let i = 0; i < cf.parts.length; i++) {
      const p = cf.parts[i];
      p.life += dt;
      if (p.life < p.max) alive++;
      p.vy -= 4.6 * dt;
      const drag = Math.exp(-0.9 * dt);
      p.vx *= drag;
      p.vz *= drag;
      if (p.y > 0.2) p.vy = Math.max(p.vy, -2.6);
      const flutter = Math.min(1, p.life);
      p.x += (p.vx + Math.sin((cf.t + i) * 5.2) * 0.7 * flutter) * dt;
      p.z += (p.vz + Math.cos((cf.t + i * 0.7) * 4.4) * 0.7 * flutter) * dt;
      p.y += p.vy * dt;
      if (p.y < 0.06) {
        p.y = 0.06;
        p.vy = 0;
        p.vx *= 0.86;
        p.vz *= 0.86;
        p.wx *= 0.8;
        p.wy *= 0.8;
        p.wz *= 0.8;
      }
      p.rx += p.wx * dt;
      p.ry += p.wy * dt;
      p.rz += p.wz * dt;
      const fade = clamp(1 - (p.life - (p.max - 0.7)) / 0.7, 0, 1);
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.setScalar(p.life >= p.max ? 0.0001 : fade * paper);
      dummy.updateMatrix();
      cf.mesh.setMatrixAt(i, dummy.matrix);
    }
    cf.mesh.instanceMatrix.needsUpdate = true;
    if (alive === 0) {
      cf.active = false;
      cf.mesh.visible = false;
    }
  }

  beginGoalCelebration(engine) {
    const g = engine.lastGoal;
    this.lastGoalRef = g;
    const focus = g?.scorerId ? engine.playersById[g.scorerId] : null;
    const fx = focus ? focus.x : engine.ball.x;
    const fz = focus ? focus.z : engine.ball.z;
    const team = g?.team ?? 0;
    this.goalCam = {
      t: 0,
      focusId: g?.scorerId ?? null,
      team,
      cut: true,
      cornerBurst: false,
    };
    this.powerZoomK = 0;
    this.spawnConfetti(team, fx, fz);
    this.pulse(0.6);
  }

  updateGoalCam(dt, engine) {
    const cam = this.goalCam;
    cam.t += dt;
    const focus = cam.focusId ? engine.playersById[cam.focusId] : null;
    const fx = focus ? focus.x : engine.ball.x;
    const fz = focus ? focus.z : engine.ball.z;

    // A second confetti burst goes off at the corner as he drops into the
    // slide, so the picture stays alive once the camera follows him there.
    if (focus && focus.celebrateMode === 'slide' && !cam.cornerBurst) {
      cam.cornerBurst = true;
      this.spawnConfetti(cam.team, fx, fz);
    }

    // Low, close camera inside the pitch, looking back at the scorer as he
    // runs for the corner, slides and is mobbed by team-mates. It sways
    // slowly like a handheld steadicam and drifts closer during the slide.
    // Tall phone screens get a wider, higher and more distant camera so the
    // whole group stays in the narrow frame, with no head blocking the lens.
    // Short landscape screens get a raised view that aims above the players,
    // keeping them clear of the compact goal card and the bottom controls.
    const narrow = clamp((1.1 - this.camera.aspect) / 0.6, 0, 1);
    const short = clamp((480 - (this._rh || 900)) / 120, 0, 1);
    const toCentre = Math.atan2(-fz * 0.62 - 0.001, -fx - 0.001);
    const ang = toCentre + Math.sin(cam.t * 0.85 + 0.4) * 0.42;
    const dist = 9.0 + narrow * 2.6 + short * 3.2 - Math.min(1.8 - short * 0.8, cam.t * 0.85);
    const px = clamp(fx + Math.cos(ang) * dist, -FIELD.halfW + 1.2, FIELD.halfW - 1.2);
    const pz = clamp(fz + Math.sin(ang) * dist, -FIELD.halfL + 1.2, FIELD.halfL - 1.2);
    const py = 2.7 + narrow * 1.1 + short * 1.3 + Math.sin(cam.t * 1.6) * 0.12;
    const wantFov = 36 + narrow * 14 + short * 8;
    const lookY = 1.45 + short * 0.9;

    if (cam.cut) {
      cam.cut = false;
      this.camPos.set(px, py, pz);
      this.camLook.set(fx, lookY, fz);
      this.camera.fov = wantFov;
      this.camera.updateProjectionMatrix();
      return;
    }
    const k = 1 - Math.exp(-dt * 9);
    this.camPos.x += (px - this.camPos.x) * k;
    this.camPos.y += (py - this.camPos.y) * k;
    this.camPos.z += (pz - this.camPos.z) * k;
    this.camLook.x += (fx - this.camLook.x) * k;
    this.camLook.y += (lookY - this.camLook.y) * k;
    this.camLook.z += (fz - this.camLook.z) * k;
    this.camera.fov += (wantFov - this.camera.fov) * k;
    this.camera.updateProjectionMatrix();
  }

  /** Where the selected camera wants to be for the current ball or player position. */
  broadcastTargets(engine) {
    const b = engine.ball;
    const lens = this.lensFor();
    const danger = clamp((Math.abs(b.z + b.vz * 0.22) - 14) / 15, 0, 1);

    if (lens.mode === 'end') {
      // High drone behind your goal (+z is up the screen). It follows the
      // ball from end to end, so the whole pitch slides through the frame.
      const followZ = clamp(b.z + b.vz * 0.2, -FIELD.halfL + lens.zPad, FIELD.halfL - lens.zPad);
      return {
        lens,
        fov: lens.fov - danger * lens.zoomFov,
        x: clamp(b.x * lens.camX, -FIELD.halfW + 4, FIELD.halfW - 4),
        y: lens.height,
        z: followZ - lens.behind,
        lookX: clamp(b.x * lens.lookX, -FIELD.halfW + 2, FIELD.halfW - 2),
        lookY: lens.lookY,
        lookZ: followZ + lens.lead,
      };
    }

    if (lens.mode === 'pro') {
      // Player camera: mostly on the player you control, blended toward the
      // ball so passes stay in view. The view swings ahead along the movement.
      const p = engine.activePlayer ? engine.activePlayer() : null;
      const px = p ? p.x : b.x;
      const pz = p ? p.z : b.z;
      const vx = p?.vx ?? 0;
      const vz = p?.vz ?? 0;
      const fx = px * 0.74 + b.x * 0.26;
      const fz = pz * 0.74 + b.z * 0.26;
      const box = clamp((Math.abs(fz) - 16) / 14, 0, 1);
      return {
        lens,
        fov: lens.fov - box * lens.zoomFov,
        x: -lens.side + box * lens.zoomSide,
        y: lens.height - box * lens.zoomHeight,
        z: clamp(fz + lens.zLead + vz * lens.swing * 0.55, -FIELD.halfL - 2, FIELD.halfL + 2),
        lookX: clamp(fx * lens.lookX + 1.3 + vx * 0.05 * lens.swing, -FIELD.halfW - 1, FIELD.halfW + 1),
        lookY: lens.lookY,
        lookZ: clamp(fz + lens.lead + lens.swing * (2.4 + vz * 0.5), -FIELD.halfL + 1.5, FIELD.halfL - 1.5),
      };
    }

    // Side-on TV cameras: zoom in and drop closer as the ball reaches either box.
    const followZ = clamp(b.z + b.vz * 0.22, -FIELD.halfL + lens.zPad, FIELD.halfL - lens.zPad);
    return {
      lens,
      fov: clamp(lens.fov - danger * lens.zoomFov, 24, 78),
      x: -lens.side + danger * lens.zoomSide,
      y: lens.height - danger * lens.zoomHeight,
      z: followZ + lens.camLead,
      lookX: clamp(b.x * lens.lookX + b.vx * 0.04 - danger * lens.zoomShiftX, -11, 11),
      lookY: lens.lookY,
      lookZ: followZ + lens.lead,
    };
  }

  /** Jump straight to the camera frame (first frame, kickoff cuts, camera change). */
  snapBroadcastCam(engine) {
    const t = this.broadcastTargets(engine);
    this.camPos.set(t.x, t.y, t.z);
    this.camLook.set(t.lookX, t.lookY, t.lookZ);
    this.camera.fov = t.fov;
    this.camera.updateProjectionMatrix();
    this.powerZoomK = 0;
  }

  updateBroadcastCam(dt, engine) {
    const t = this.broadcastTargets(engine);
    const { lens } = t;
    // FC 26 "Power Shot Zoom": ease the lens in while the user charges a POWER shot.
    const wantPowerZoom = this.camSettings?.powerZoom && engine.phase === 'play'
      && engine.userShotType === 'power' && engine.userCharge > 0.04 ? 1 : 0;
    this.powerZoomK += (wantPowerZoom - this.powerZoomK) * (1 - Math.exp(-dt * (wantPowerZoom ? 12 : 6)));
    const fov = clamp(t.fov - this.powerZoomK * 3.6, 22, 80);
    // Snappier lens while the power zoom is active so it lands inside a short charge.
    this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-dt * (3.2 + this.powerZoomK * 7)));
    this.camera.updateProjectionMatrix();

    // Steady pan: exponential smoothing so the frame glides.
    const kz = 1 - Math.exp(-dt * lens.panRate);
    const kx = 1 - Math.exp(-dt * (lens.latRate ?? 3.6));
    this.camPos.x += (t.x - this.camPos.x) * kx;
    this.camPos.y += (t.y - this.camPos.y) * kx;
    this.camPos.z += (t.z - this.camPos.z) * kz;
    this.camLook.x += (t.lookX - this.camLook.x) * kx;
    this.camLook.y += (t.lookY - this.camLook.y) * kx;
    this.camLook.z += (t.lookZ - this.camLook.z) * kz;
  }

  // -------------------------------------------------------------------------
  // Per-frame updates
  // -------------------------------------------------------------------------

  updateShowcase(dt) {
    this.orbitT += dt * 0.055;
    const a = this.orbitT + 0.7;
    const r = 57;
    this.camera.position.set(Math.sin(a) * r, 28 + Math.sin(this.orbitT * 0.45) * 2.2, Math.cos(a) * r);
    this.camera.lookAt(-6.5, 1.2, 0);
  }

  updateMatch(dt, engine) {
    if (!this.match || !this.matchGroup) return;
    const b = engine.ball;

    for (const p of engine.players) {
      const model = this.models.get(p.id);
      if (model) model.update(p, dt);
    }

    const ballY = Math.max(b.y, FIELD.ballR);
    this.ballMesh.position.set(b.x, ballY, b.z);
    const spin = dt / FIELD.ballR;
    this.ballMesh.rotation.x += b.vz * spin * 0.55;
    this.ballMesh.rotation.z -= b.vx * spin * 0.55;

    const height = clamp((ballY - FIELD.ballR) / 6, 0, 1);
    this.ballShadow.position.set(b.x, 0.03, b.z);
    this.ballShadow.scale.setScalar(1 - height * 0.45);
    this.ballShadow.material.opacity = 0.32 * (1 - height * 0.65);

    const ap = engine.activePlayer ? engine.activePlayer() : null;
    if (ap && engine.phase === 'play') {
      this.activeRing.visible = true;
      this.activeRing.position.set(ap.x, 0.04, ap.z);
      const pulse = 1 + Math.sin(engine.time * 6) * 0.06;
      this.activeRing.scale.setScalar(pulse);
    } else {
      this.activeRing.visible = false;
    }

    // Cut to the celebration camera on a new goal, and cut straight back to
    // the broadcast rig for the kickoff (a hard cut, like a TV director).
    let cutBack = false;
    if (engine.phase === 'goal' && engine.lastGoal && engine.lastGoal !== this.lastGoalRef) {
      this.beginGoalCelebration(engine);
    } else if (engine.phase !== 'goal' && this.goalCam) {
      this.goalCam = null;
      cutBack = true;
    }
    this.updateConfetti(dt);

    if (this.goalCam) this.updateGoalCam(dt, engine);
    else if (cutBack) this.snapBroadcastCam(engine);
    else this.updateBroadcastCam(dt, engine);

    this.shake = Math.max(0, this.shake - dt * 1.9);
    const sx = this.shake > 0.001 ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake > 0.001 ? (Math.random() - 0.5) * this.shake : 0;

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.tmpLook.copy(this.camLook);
    this.camera.lookAt(this.tmpLook);
  }

  render() {
    // Catch missed resize events (mobile rotation, address bar, hidden tabs).
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (w !== this._rw || h !== this._rh) this.resize();
    this.renderer.render(this.scene, this.camera);
  }
}

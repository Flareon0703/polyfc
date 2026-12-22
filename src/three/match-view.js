// Three.js view: a slow stadium showcase behind the menus and the live
// end-to-end match camera with animated low-poly players and ball.

import * as THREE from '../../vendor/three.module.js';
import { createStadium } from './stadium.js';
import { createPlayerModel } from './player-model.js';
import { getTeam } from '../data/teams.js';
import { FIELD } from '../engine/match-helpers.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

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

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = Math.max(0.2, w / Math.max(1, h));
    this.applyLens();
    this._rw = w;
    this._rh = h;
  }

  /** Camera lens + follow distances for the current screen shape. */
  lensFor(aspect = this.camera.aspect) {
    if (this.mode === 'showcase') {
      return { fov: aspect < 0.8 ? 46 : 42, y: 28, dz: 57, look: 0, lookX: 1, minZ: -99 };
    }
    let fov = 48;
    if (aspect < 1.1) fov = clamp(48 + (1.1 - aspect) * 16, 48, 64);
    else if (aspect > 1.8) fov = clamp(48 - (aspect - 1.8) * 4, 44, 48);
    const narrow = clamp((1 - aspect) / 0.55, 0, 1);
    return {
      fov,
      y: 16.6 + narrow * 2.2,
      dz: 25.5 - narrow * 1.8,
      look: 10.2 + narrow * 0.8,
      lookX: 0.55,
      // Keep the own goal line near the bottom of the screen instead of
      // retreating far behind the net when the ball is deep.
      minZ: -FIELD.halfL - 8,
    };
  }

  applyLens() {
    const lens = this.lensFor();
    this.camera.fov = lens.fov;
    this.camera.updateProjectionMatrix();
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
    const club = getTeam(clubId) ?? getTeam('kingsmoor');
    const rival = getTeam(club.rival) ?? getTeam('redhaven');
    this.stadium = createStadium({ homeClub: club, awayClub: rival });
    this.scene.add(this.stadium.group);
    this.stadiumKey = key;
  }

  setShowcase(clubId = 'kingsmoor') {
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
      const club = getTeam(p.team.clubId) ?? getTeam('kingsmoor');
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

    this.match = { engine };
    this.shake = 0;
    const startLens = this.lensFor();
    this.camPos.set(0, startLens.y, -startLens.dz);
    this.camLook.set(0, 0.4, startLens.look);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  pulse(amount = 0.3) {
    this.shake = Math.max(this.shake, amount);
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
    if (ap) {
      this.activeRing.visible = true;
      this.activeRing.position.set(ap.x, 0.04, ap.z);
      const pulse = 1 + Math.sin(engine.time * 6) * 0.06;
      this.activeRing.scale.setScalar(pulse);
    } else {
      this.activeRing.visible = false;
    }

    // End-to-end camera behind the user's own goal (the user attacks +z).
    const lens = this.lensFor();
    const k1 = Math.min(1, dt * 3.0);
    const k2 = Math.min(1, dt * 2.2);
    const wantX = clamp(b.x * 0.42, -9, 9);
    const wantZ = clamp(b.z - lens.dz, lens.minZ, 4);
    const wantLookX = clamp(b.x * lens.lookX, -10, 10);
    const wantLookZ = clamp(b.z + lens.look, -FIELD.halfL + 6, FIELD.halfL - 2);
    this.camPos.x += (wantX - this.camPos.x) * k1;
    this.camPos.y += (lens.y - this.camPos.y) * k1;
    this.camPos.z += (wantZ - this.camPos.z) * k2;
    this.camLook.x += (wantLookX - this.camLook.x) * k1;
    this.camLook.y += (0.4 - this.camLook.y) * k1;
    this.camLook.z += (wantLookZ - this.camLook.z) * k2;

    this.shake = Math.max(0, this.shake - dt * 1.7);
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

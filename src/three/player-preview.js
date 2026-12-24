// Small spinning 3D preview of the user's player for the customisation menu.
// Runs its own tiny renderer so the menu never disturbs the stadium view.

import * as THREE from '../../vendor/three.module.js';
import { createPlayerModel } from './player-model.js';

export class PlayerPreview {
  constructor(canvas, { kit, number, look, isGK = false }) {
    this.canvas = canvas;
    this.kit = kit;
    this.number = number;
    this.look = look;
    this.isGK = isGK;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(31, 1, 0.1, 30);
    this.camera.position.set(0, 1.32, 5.1);
    this.camera.lookAt(0, 1.02, 0);

    this.scene.add(new THREE.HemisphereLight(0xd9ecff, 0x1c3a2c, 1.45));
    const key = new THREE.DirectionalLight(0xfff2da, 2.2);
    key.position.set(2.5, 4.2, 3.6);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fe8ff, 0.9);
    rim.position.set(-3.2, 2.6, -3);
    this.scene.add(rim);

    // Little lit stage under the player.
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 36),
      new THREE.MeshBasicMaterial({ color: '#1E5A3C', transparent: true, opacity: 0.6 }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.012;
    this.scene.add(disc);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.02, 44),
      new THREE.MeshBasicMaterial({ color: '#D7FF3F', transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    this.scene.add(ring);

    this.model = null;
    this.t = 0.6;
    this._w = 0;
    this._h = 0;
    this._alive = true;
    this._last = performance.now();
    this._tick = this.tick.bind(this);

    this.rebuild();
    this.resize();
    this._raf = requestAnimationFrame(this._tick);
  }

  rebuild() {
    if (this.model) {
      this.scene.remove(this.model.group);
      this.model.dispose();
    }
    this.model = createPlayerModel({
      kit: this.kit,
      number: this.number,
      isGK: this.isGK,
      seed: 3,
      look: this.look,
    });
    this.scene.add(this.model.group);
  }

  /** Swap the look, number or kit without closing the menu. */
  update({ kit, number, look, isGK } = {}) {
    if (kit) this.kit = kit;
    if (number != null) this.number = number;
    if (look) this.look = look;
    if (isGK != null) this.isGK = isGK;
    this.rebuild();
  }

  resize() {
    const w = this.canvas.clientWidth || 240;
    const h = this.canvas.clientHeight || 220;
    this._w = w;
    this._h = h;
    this.renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    this.camera.aspect = aspect;
    // Tall, narrow stages get a wider lens so the whole figure stays in view.
    this.camera.fov = aspect < 1 ? 39 : 31;
    this.camera.updateProjectionMatrix();
  }

  tick(now) {
    if (!this._alive) return;
    const dt = Math.min(0.05, Math.max(0, (now - this._last) / 1000));
    this._last = now;
    this.t += dt;
    const w = this.canvas.clientWidth || 240;
    const h = this.canvas.clientHeight || 220;
    if (w !== this._w || h !== this._h) this.resize();
    // Idle stance, then a slow sway so the shirt number shows too.
    this.model.update({ x: 0, z: 0, vx: 0, vz: 0, dirX: 0, dirZ: 1 }, dt);
    this.model.group.rotation.y = 0.45 + Math.sin(this.t * 0.55) * 1.15;
    this.renderer.render(this.scene, this.camera);
    this._raf = requestAnimationFrame(this._tick);
  }

  dispose() {
    this._alive = false;
    cancelAnimationFrame(this._raf);
    if (this.model) {
      this.scene.remove(this.model.group);
      this.model.dispose();
      this.model = null;
    }
    this.scene.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      }
    });
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch { /* ignore */ }
  }
}

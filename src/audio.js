// Tiny synthesized sound engine (WebAudio, no audio files).

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.noiseBuf = null;
  }

  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.32;
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 0.6);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.master) this.master.gain.value = on ? 0.32 : 0;
  }

  tone({ freq = 440, to = null, type = 'sine', dur = 0.12, gain = 0.25, delay = 0 }) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }

  noise({ dur = 0.15, gain = 0.2, freq = 900, q = 0.8, delay = 0, sweepTo = null }) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(freq, t0);
    if (sweepTo) filt.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    filt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.03);
  }

  click() { this.tone({ freq: 520, to: 700, type: 'triangle', dur: 0.06, gain: 0.14 }); }
  hover() { this.tone({ freq: 880, type: 'sine', dur: 0.03, gain: 0.05 }); }
  back() { this.tone({ freq: 420, to: 300, type: 'triangle', dur: 0.09, gain: 0.12 }); }
  confirm() { this.tone({ freq: 587, type: 'triangle', dur: 0.09, gain: 0.16 }); this.tone({ freq: 880, type: 'triangle', dur: 0.12, gain: 0.14, delay: 0.08 }); }

  pass() { this.noise({ dur: 0.07, gain: 0.2, freq: 700, q: 1.2 }); this.tone({ freq: 180, to: 110, type: 'triangle', dur: 0.07, gain: 0.16 }); }
  kick(power = 1) {
    this.noise({ dur: 0.09, gain: 0.28, freq: 520, q: 0.9 });
    this.tone({ freq: 150 + 40 * power, to: 60, type: 'triangle', dur: 0.12, gain: 0.3 });
  }
  tackle() { this.noise({ dur: 0.14, gain: 0.22, freq: 300, q: 0.6 }); }
  post() { this.tone({ freq: 980, to: 620, type: 'square', dur: 0.16, gain: 0.12 }); }
  save() { this.noise({ dur: 0.12, gain: 0.22, freq: 1400, q: 0.7 }); this.tone({ freq: 260, to: 180, type: 'triangle', dur: 0.1, gain: 0.16 }); }
  whistle(long = false) {
    const d = long ? 0.55 : 0.28;
    this.tone({ freq: 2350, to: 2500, type: 'triangle', dur: d, gain: 0.13 });
    this.tone({ freq: 3150, to: 3350, type: 'sine', dur: d, gain: 0.08 });
    if (long) {
      this.tone({ freq: 2400, to: 2300, type: 'triangle', dur: 0.2, gain: 0.12, delay: 0.62 });
      this.tone({ freq: 3200, type: 'sine', dur: 0.2, gain: 0.07, delay: 0.62 });
    }
  }
  goal() {
    // Crowd roar swell, a short terrace horn and a bright fanfare.
    this.noise({ dur: 2.8, gain: 0.44, freq: 380, q: 0.35, sweepTo: 950 });
    this.noise({ dur: 2.6, gain: 0.28, freq: 1500, q: 0.5, delay: 0.12 });
    this.noise({ dur: 1.8, gain: 0.16, freq: 2400, q: 0.7, delay: 0.35 });
    [392, 523, 659, 784].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.55, gain: 0.11, delay: 0.05 + i * 0.09 }));
    [196, 247, 294].forEach((f) => this.tone({ freq: f, to: f * 1.01, type: 'sawtooth', dur: 0.85, gain: 0.055, delay: 0.22 }));
  }
  timed() {
    this.tone({ freq: 1175, type: 'triangle', dur: 0.09, gain: 0.13 });
    this.tone({ freq: 1568, type: 'sine', dur: 0.16, gain: 0.12, delay: 0.07 });
  }
  crowd(mood = 'cheer') {
    if (mood === 'cheer') this.noise({ dur: 1.4, gain: 0.3, freq: 520, q: 0.4, sweepTo: 820 });
    else if (mood === 'ooh') this.noise({ dur: 0.9, gain: 0.24, freq: 640, q: 0.5, sweepTo: 250 });
    else this.noise({ dur: 1.2, gain: 0.2, freq: 260, q: 0.4, sweepTo: 180 });
  }
  fulltime() { this.whistle(true); }
}

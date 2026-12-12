// Procedural sound: no files, only oscillators, noise and filters made in WebAudio. Footsteps, key
// chime, gate rumble, trap sting, oil glug, chalk scratch, win arpeggio and a per-band ambient
// drone. The engine starts on the first user gesture and is silent and harmless before that.

import { bandForLevel } from './config.js';

const A = (ctx, type, freq, start, dur, gain, opts = {}) => {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), start + dur);
  if (opts.detune) osc.detune.value = opts.detune;
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + (opts.attack ?? 0.008));
  amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(amp);
  amp.connect(opts.dest || ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.03);
  return osc;
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.bandIndex = 0;
    this.noiseBuf = null;
    this.pad = [];
    this.padGain = null;
    this.ready = false;
    this.stepFlip = 0;
  }

  init() {
    if (this.ready) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      this.master.connect(ctx.destination);
      const length = Math.floor(ctx.sampleRate * 1.2);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 0x2545f491;
      for (let i = 0; i < length; i += 1) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        data[i] = (seed / 4294967296) * 2 - 1;
      }
      this.noiseBuf = buffer;
      this.startPad();
      this.ready = true;
    } catch {
      this.ready = false;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      try {
        this.master.gain.setTargetAtTime(muted ? 0 : 0.6, this.ctx.currentTime, 0.03);
      } catch {
        this.master.gain.value = muted ? 0 : 0.6;
      }
    }
  }

  noise(start, dur, gain, freq, q = 1, type = 'bandpass') {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.value = q;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  startPad() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0.05;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    this.padGain.connect(filter);
    filter.connect(this.master);
    this.padFilter = filter;
    const band = bandForLevel(1);
    const freqs = [band.padBase, band.padFifth, band.padBase * 2];
    const types = ['sine', 'triangle', 'sine'];
    for (let i = 0; i < freqs.length; i += 1) {
      const osc = ctx.createOscillator();
      osc.type = types[i];
      osc.frequency.value = freqs[i];
      osc.detune.value = i * 3 - 3;
      const g = ctx.createGain();
      g.gain.value = [0.5, 0.26, 0.12][i];
      osc.connect(g);
      g.connect(this.padGain);
      osc.start(now);
      this.pad.push({ osc, gain: g, base: freqs[i] });
    }
    // Slow breathing LFO on the filter.
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.06;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);
    this.air = setInterval(() => {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      this.noise(t, 2.4, 0.012, 320 + Math.sin(t * 0.1) * 120, 0.6, 'bandpass');
    }, 2600);
  }

  setBand(level) {
    const band = bandForLevel(level);
    if (!this.ctx || !this.pad.length) return;
    const now = this.ctx.currentTime;
    const freqs = [band.padBase, band.padFifth, band.padBase * 2];
    this.pad.forEach((voice, i) => {
      try {
        voice.osc.frequency.setTargetAtTime(freqs[i], now, 1.4);
      } catch {
        voice.osc.frequency.value = freqs[i];
      }
    });
    if (this.padFilter) this.padFilter.frequency.setTargetAtTime(380, now, 1.2);
  }

  play(name, data = {}) {
    if (!this.ready || !this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.001;
    switch (name) {
      case 'step': {
        this.stepFlip ^= 1;
        this.noise(t, 0.07, 0.05, this.stepFlip ? 320 : 260, 0.9, 'bandpass');
        break;
      }
      case 'key': {
        A(ctx, 'sine', 880, t, 0.55, 0.16, { dest: this.master });
        A(ctx, 'sine', 1320, t + 0.07, 0.6, 0.12, { dest: this.master });
        A(ctx, 'triangle', 1760, t + 0.14, 0.5, 0.07, { dest: this.master });
        A(ctx, 'sine', 440, t, 0.7, 0.07, { dest: this.master });
        break;
      }
      case 'flask': {
        A(ctx, 'sine', 300, t, 0.18, 0.09, { to: 180, dest: this.master });
        A(ctx, 'sine', 240, t + 0.12, 0.2, 0.07, { to: 140, dest: this.master });
        this.noise(t, 0.2, 0.03, 700, 2);
        break;
      }
      case 'trap': {
        A(ctx, 'sawtooth', 220, t, 0.32, 0.16, { to: 70, dest: this.master });
        A(ctx, 'square', 180, t, 0.26, 0.1, { to: 60, dest: this.master });
        this.noise(t, 0.3, 0.16, 900, 0.7);
        break;
      }
      case 'gate': {
        A(ctx, 'sawtooth', 70, t, 1.4, 0.14, { to: 44, dest: this.master });
        A(ctx, 'triangle', 110, t, 1.1, 0.09, { to: 55, dest: this.master });
        this.noise(t, 1.1, 0.09, 180, 0.8, 'lowpass');
        break;
      }
      case 'chalk': {
        this.noise(t, 0.16, 0.07, 2400, 1.4);
        this.noise(t + 0.05, 0.1, 0.04, 3200, 1.2);
        break;
      }
      case 'dash': {
        this.noise(t, 0.28, 0.1, 1200, 1.6);
        this.noise(t + 0.04, 0.18, 0.05, 600, 1.2);
        break;
      }
      case 'deadend': {
        A(ctx, 'sine', 78, t, 1.6, 0.1, { to: 62, attack: 0.4, dest: this.master });
        this.noise(t, 1.4, 0.018, 1200, 2);
        break;
      }
      case 'win': {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach((freq, i) => {
          A(ctx, 'triangle', freq, t + i * 0.11, 0.9, 0.11, { dest: this.master });
          A(ctx, 'sine', freq * 2, t + i * 0.11, 0.7, 0.04, { dest: this.master });
        });
        A(ctx, 'sine', 130.8, t, 2.2, 0.12, { dest: this.master });
        break;
      }
      case 'gem': {
        A(ctx, 'sine', 1180, t, 0.28, 0.1, { to: 1560, dest: this.master });
        A(ctx, 'triangle', 1760, t + 0.04, 0.24, 0.05, { dest: this.master });
        break;
      }
      case 'chest': {
        A(ctx, 'sine', 220, t, 0.3, 0.1, { to: 330, dest: this.master });
        A(ctx, 'triangle', 660, t + 0.1, 0.5, 0.08, { dest: this.master });
        A(ctx, 'sine', 990, t + 0.18, 0.5, 0.05, { dest: this.master });
        break;
      }
      case 'warden': {
        A(ctx, 'sawtooth', 300, t, 0.4, 0.14, { to: 90, dest: this.master });
        A(ctx, 'sine', 120, t, 0.5, 0.1, { to: 70, dest: this.master });
        this.noise(t, 0.35, 0.12, 700, 1.4);
        break;
      }
      case 'plate': {
        A(ctx, 'triangle', 160, t, 0.5, 0.12, { to: 120, dest: this.master });
        this.noise(t, 0.5, 0.08, 240, 0.7, 'lowpass');
        A(ctx, 'sine', 520, t + 0.25, 0.4, 0.06, { dest: this.master });
        break;
      }
      case 'click': {
        A(ctx, 'square', 660, t, 0.06, 0.05, { dest: this.master });
        break;
      }
      case 'level': {
        A(ctx, 'sine', 392, t, 0.5, 0.09, { dest: this.master });
        A(ctx, 'sine', 587.3, t + 0.12, 0.7, 0.08, { dest: this.master });
        break;
      }
      default:
        break;
    }
  }

  stop() {
    if (this.air) clearInterval(this.air);
    if (this.ctx) this.ctx.close();
    this.ready = false;
  }
}

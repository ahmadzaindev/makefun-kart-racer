// Synthesised WebAudio: engine hum, drift screech, item jingles. No audio files, no network.
export class KartAudio {
  constructor() { this.ctx = null; this.muted = false; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineFilter = this.ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }
  engine(speedRatio, drifting) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(55 + speedRatio * 190 + (drifting ? 25 : 0), t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(speedRatio > 0.01 ? 0.045 : 0, t, 0.1);
  }
  tone(freq, dur, type = 'square', vol = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  pickup() { this.tone(880, 0.09); this.tone(1320, 0.14, 'square', 0.12, null, 0.08); }
  boost() { this.tone(300, 0.45, 'sawtooth', 0.1, 1400); }
  spin() { this.tone(900, 0.5, 'triangle', 0.16, 120); }
  bump() { this.tone(110, 0.12, 'triangle', 0.2, 60); }
  count(final) { this.tone(final ? 1046 : 523, final ? 0.5 : 0.18, 'square', 0.16); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'square', 0.13, null, i * 0.16)); }
  toggleMute() { this.muted = !this.muted; if (this.engineGain) this.engineGain.gain.value = 0; return this.muted; }
}

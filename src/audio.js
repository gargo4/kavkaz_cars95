// Процедурный звук без файлов: двигатель (осцилляторы), визг шин (шум), щелчок аварийки.

const GEARS = [0, 38, 66, 98, 135, 180, 270]; // верхние границы передач, км/ч

export class AudioFX {
  constructor() { this.ctx = null; this.gear = 1; this.rpm = 0.2; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.3;
    this.master.connect(ctx.destination);

    this.o1 = ctx.createOscillator(); this.o1.type = 'sawtooth';
    this.o2 = ctx.createOscillator(); this.o2.type = 'square';
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 500;
    this.eg = ctx.createGain(); this.eg.gain.value = 0;
    this.o1.connect(this.lp); this.o2.connect(this.lp);
    this.lp.connect(this.eg); this.eg.connect(this.master);
    this.o1.start(); this.o2.start();

    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 5;
    this.sg = ctx.createGain(); this.sg.gain.value = 0;
    src.connect(bp); bp.connect(this.sg); this.sg.connect(this.master);
    src.start();
  }

  update(kmh, throttle, slide) {
    let g = 1;
    while (g < 6 && kmh > GEARS[g]) g++;
    const frac = Math.min(1, Math.max(0, (kmh - GEARS[g - 1]) / (GEARS[g] - GEARS[g - 1])));
    this.gear = g;
    this.rpm = (g === 1 ? 0.2 : 0.42) + (g === 1 ? 0.8 : 0.58) * frac;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 26 + this.rpm * 95;
    this.o1.frequency.setTargetAtTime(f, t, 0.05);
    this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.lp.frequency.setTargetAtTime(260 + this.rpm * 900 + throttle * 500, t, 0.08);
    this.eg.gain.setTargetAtTime(0.07 + 0.1 * throttle + 0.05 * this.rpm, t, 0.08);
    this.sg.gain.setTargetAtTime(slide * 0.22, t, 0.04);
  }

  tick() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'square'; o.frequency.value = 1900;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.04);
  }
}

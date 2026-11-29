// Процедурный звук без файлов: двигатель, коробка, отсечка, турбина, отстрелы (хлопки в выхлопе),
// визг шин, стук подвески, ручник, щелчок аварийки.
//
// Двигатель: один осциллятор с формой волны, собранной из гармоник рабочего цикла (2 оборота коленвала).
// Частота цикла = обороты/120. Каждый мотор «звучит» своими гармониками:
//   рядная 4 — сильная 4-я гармоника цикла (2-й порядок); V6 — 6-я + 3-я (неравномерность);
//   V8 с крестовым валом — 8-я + заметная 4-я и 2-я → «бу-бу-бу»; V12 — гладкая 12-я.
// Дальше перегруз (под нагрузкой злее), фильтр-«глушитель», резонанс выхлопной трубы.

export const ENGINE_DEFAULT = {
  type: 'i4', idle: 850, red: 6200, rough: 0.35, res: 170, lp: 1300, vol: 1, pops: false, turbo: false,
};

// гармоники рабочего цикла для формы волны (детерминированно: один и тот же мотор звучит одинаково)
export function engineHarmonics(eng, H = 120) {
  let seed = 0; for (const ch of eng.type + eng.res + eng.idle) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const N = { i4: 4, i6: 6, v6: 6, v8: 8, v12: 12 }[eng.type] || 4;
  const re = new Float32Array(H + 1), im = new Float32Array(H + 1);
  for (let k = 1; k <= H; k++) {
    let w;
    if (k % N === 0) w = 1;
    else if (eng.type === 'v8' && k % 4 === 0) w = 0.62;          // крестовый вал: неравномерные вспышки по рядам
    else if (eng.type === 'v8' && k % 2 === 0) w = 0.3;
    else if (eng.type === 'v6' && k % 3 === 0) w = 0.42;
    else if (k % 2 === 0) w = 0.16;
    else w = 0.05;
    if (k % N !== 0) w *= 0.5 + eng.rough * 1.6 * rnd();             // разброс цилиндров — «живость»
    const a = w * Math.pow(k, -0.55) * (0.85 + 0.3 * rnd());
    const ph = rnd() * Math.PI * 2;
    re[k] = a * Math.cos(ph); im[k] = a * Math.sin(ph);
  }
  return { re, im };
}

// Коробка-автомат. Возвращает обороты по скорости колёс; переключается по оборотам и газу.
export const GEAR_TOPS = [0.3, 0.48, 0.64, 0.78, 0.9, 1.0];
export class Gearbox {
  constructor() { this.gear = 1; this.shiftT = 9; this.lastShift = 0; this.manual = false; this.blockT = 0; this.req = 0; this.grind = 0; }
  // механика: запрос переключения (+1 / -1); газ в момент переключения → скрежет и передача «не сразу»
  request(dir) { this.req = dir; }
  requestTo(g) { if (g >= 1 && g <= 6 && g !== this.gear) this.req = g - this.gear; }
  tops(vmax) { return GEAR_TOPS.map((k) => k * vmax); }
  update(dt, vWheel, vmax, throttle, eng) {
    const tops = GEAR_TOPS.map((k) => k * vmax);
    this.shiftT += dt; this.blockT = Math.max(0, this.blockT - dt);
    const rpmIn = (g) => (eng.red * 1.0 * Math.abs(vWheel)) / tops[g - 1];
    let shifted = 0; this.grind = 0;
    if (this.manual) {
      if (this.req) {
        const dir = this.req, ng = this.gear + dir; this.req = 0;
        if (ng >= 1 && ng <= 6) {
          // вниз на высоких оборотах — мотор улетел бы за красную зону: передача не включается, только скрежет
          if (dir < 0 && rpmIn(ng) > eng.red * 1.18) { this.grind = 2; return this._out(rpmIn, throttle, eng, 0); }
          this.grind = throttle > 0.3 ? 1 : 0;            // без сцепления: газ надо отпустить
          this.gear = ng; this.shiftT = 0; shifted = dir;
          this.blockT = this.grind ? 0.45 : 0.12;
        }
      }
      return this._out(rpmIn, throttle, eng, shifted);
    }
    if (this.shiftT > 0.35) {
      const up = eng.red * (0.6 + 0.35 * throttle);
      if (this.gear < 6 && rpmIn(this.gear) > up) { this.gear++; this.shiftT = 0; shifted = 1; }
      else if (this.gear > 1 && rpmIn(this.gear - 1) < up * 0.82 && rpmIn(this.gear) < eng.red * 0.32) { this.gear--; this.shiftT = 0; shifted = -1; }
    }
    let rpm = rpmIn(this.gear);
    // сцепление/гидротрансформатор: на малой скорости мотор не падает ниже холостых и раскручивается газом
    const slip = eng.idle + throttle * (eng.red * 0.5 - eng.idle);
    if (this.gear === 1) rpm = Math.max(rpm, slip);   // как гидротрансформатор: держит обороты «сваливания», потом растут со скоростью
    rpm = Math.max(eng.idle, rpm);
    return { rpm, shifted };
  }
  _out(rpmIn, throttle, eng, shifted) {
    let rpm = rpmIn(this.gear);
    // механика: на малой скорости сцепление пробуксовывает (трогаемся на любой передаче, но на высокой — вяло)
    const slip = eng.idle + throttle * (eng.red * 0.42 - eng.idle) / this.gear;
    rpm = Math.max(eng.idle, rpm, rpm < eng.red * 0.3 ? slip : 0);
    if (this.blockT > 0 && throttle > 0.2) rpm = Math.min(eng.red, rpm + throttle * eng.red * 0.35);   // передача не включилась — мотор ревёт вхолостую
    return { rpm, shifted };
  }
}

// исходник звукового процессора мотора подставляет сборщик (mobile/build.py) строкой ENGINE_WORKLET_SRC
const WSRC = (typeof ENGINE_WORKLET_SRC !== 'undefined') ? ENGINE_WORKLET_SRC : null;
let _profileFn = null;
const engineProfileOf = (eng) => {
  if (!_profileFn && WSRC) _profileFn = new Function(WSRC + '; return engineProfile;')();
  return _profileFn ? _profileFn(eng) : null;
};

export class AudioFX {
  constructor() {
    this.ctx = null; this.gear = 1; this.rpm = 0.2; this.eng = { ...ENGINE_DEFAULT };
    this.box = new Gearbox(); this.rpmS = 850; this.thrS = 0; this.load = 0; this.boost = 0;
    this.prevThr = 0; this.popCool = 0; this.popQueue = []; this.limPhase = 0; this.onPop = null;
    this.idleLevel = 1;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain(); this.master.gain.value = 0.3; this.master.connect(ctx.destination);

    // белый шум (общий буфер)
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.start(); return s; };

    // ---- двигатель ----
    this.osc = ctx.createOscillator();
    this.pre = ctx.createGain(); this.pre.gain.value = 1;
    this.shaper = ctx.createWaveShaper(); const cv = new Float32Array(2048);
    for (let i = 0; i < 2048; i++) { const x = (i / 2047) * 2 - 1; cv[i] = Math.tanh(x * 2.5) / Math.tanh(2.5); }
    this.shaper.curve = cv;
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.9;
    this.res1 = ctx.createBiquadFilter(); this.res1.type = 'peaking'; this.res1.Q.value = 1.1; this.res1.gain.value = 7;
    this.res2 = ctx.createBiquadFilter(); this.res2.type = 'peaking'; this.res2.Q.value = 1.6; this.res2.gain.value = 4;
    this.eg = ctx.createGain(); this.eg.gain.value = 0;
    this.osc.connect(this.pre); this.pre.connect(this.shaper); this.shaper.connect(this.lp);
    this.lp.connect(this.res1); this.res1.connect(this.res2); this.res2.connect(this.eg); this.eg.connect(this.master);
    // «живость»: медленный случайный дрейф частоты (неровная работа цилиндров)
    const jit = noise(); const jlp = ctx.createBiquadFilter(); jlp.type = 'lowpass'; jlp.frequency.value = 18;
    this.jitG = ctx.createGain(); this.jitG.gain.value = 25;     // центы
    jit.connect(jlp); jlp.connect(this.jitG); this.jitG.connect(this.osc.detune);
    this.osc.start();
    // «рашпиль» сгорания: шум, рубленный импульсами вспышек (частота вспышек = цикл × число цилиндров)
    this.fire = ctx.createOscillator();
    const pr = new Float32Array(33), pi = new Float32Array(33);
    for (let k = 1; k <= 32; k++) pr[k] = Math.pow(0.9, k);        // узкий импульс
    this.fire.setPeriodicWave(ctx.createPeriodicWave(pr, pi));
    const rN = noise(); this.raspG = ctx.createGain(); this.raspG.gain.value = 0;
    this.raspAM = ctx.createGain(); this.raspAM.gain.value = 0.35;
    this.fire.connect(this.raspAM.gain);
    this.raspLp = ctx.createBiquadFilter(); this.raspLp.type = 'lowpass'; this.raspLp.frequency.value = 1500;
    rN.connect(this.raspAM); this.raspAM.connect(this.raspLp); this.raspLp.connect(this.raspG); this.raspG.connect(this.res1);
    this.fire.start();

    // впуск/механика: шум полосой, растёт с оборотами
    const inN = noise(); this.inBp = ctx.createBiquadFilter(); this.inBp.type = 'bandpass'; this.inBp.Q.value = 1.1;
    this.inG = ctx.createGain(); this.inG.gain.value = 0;
    inN.connect(this.inBp); this.inBp.connect(this.inG); this.inG.connect(this.master);

    // турбина: свист
    this.tOsc = ctx.createOscillator(); this.tOsc.type = 'sine'; this.tG = ctx.createGain(); this.tG.gain.value = 0;
    this.tOsc.connect(this.tG); this.tG.connect(this.master); this.tOsc.start();

    // ---- шины: два полосовых шума + лёгкое «гуляние» ----
    const sN = noise();
    this.sq1 = ctx.createBiquadFilter(); this.sq1.type = 'bandpass'; this.sq1.frequency.value = 1000; this.sq1.Q.value = 7;
    this.sq2 = ctx.createBiquadFilter(); this.sq2.type = 'bandpass'; this.sq2.frequency.value = 2300; this.sq2.Q.value = 9;
    this.sg = ctx.createGain(); this.sg.gain.value = 0;
    const wob = ctx.createOscillator(); wob.frequency.value = 6.5; const wobG = ctx.createGain(); wobG.gain.value = 60;
    wob.connect(wobG); wobG.connect(this.sq1.frequency); wob.start();
    sN.connect(this.sq1); sN.connect(this.sq2); this.sq1.connect(this.sg); this.sq2.connect(this.sg); this.sg.connect(this.master);

    // ---- пневмоподвеска ----
    // сброс воздуха: шипящая струя (две полосы шума: высокая «тсс» и низкая «фш»), турбулентность — случайная модуляция
    const airN = noise();
    this.arHi = ctx.createBiquadFilter(); this.arHi.type = 'bandpass'; this.arHi.Q.value = 0.7;
    this.arLo = ctx.createBiquadFilter(); this.arLo.type = 'bandpass'; this.arLo.Q.value = 1.3;
    this.arLoG = ctx.createGain(); this.arLoG.gain.value = 0.55;
    this.arG = ctx.createGain(); this.arG.gain.value = 0;
    this.arTurb = ctx.createGain(); this.arTurb.gain.value = 0.75;
    const tN = noise(); const tLp = ctx.createBiquadFilter(); tLp.type = 'lowpass'; tLp.frequency.value = 22;
    const tDepth = ctx.createGain(); tDepth.gain.value = 1.6; tN.connect(tLp); tLp.connect(tDepth); tDepth.connect(this.arTurb.gain);
    airN.connect(this.arHi); airN.connect(this.arLo); this.arLo.connect(this.arLoG);
    this.arHi.connect(this.arG); this.arLoG.connect(this.arG); this.arG.connect(this.arTurb); this.arTurb.connect(this.master);
    // подкачка: компрессор (мотор с гармониками + дребезг) и тихий поток воздуха
    this.cmp = ctx.createOscillator();
    { const H = 24, re = new Float32Array(H + 1), im = new Float32Array(H + 1);
      for (let k = 1; k <= H; k++) im[k] = (k % 2 ? 1 : 0.45) / Math.pow(k, 0.9);   // «жужжание» электромотора
      this.cmp.setPeriodicWave(ctx.createPeriodicWave(re, im)); }
    this.cmpLp = ctx.createBiquadFilter(); this.cmpLp.type = 'lowpass'; this.cmpLp.frequency.value = 900; this.cmpLp.Q.value = 0.8;
    this.cmpG = ctx.createGain(); this.cmpG.gain.value = 0;
    const rat2 = ctx.createOscillator(); rat2.type = 'triangle'; this.cmpRat = rat2; const ratG2 = ctx.createGain(); ratG2.gain.value = 0;
    this.cmpAM = ctx.createGain(); this.cmpAM.gain.value = 1; rat2.connect(ratG2); ratG2.connect(this.cmpAM.gain); this.cmpRatG = ratG2;
    this.cmp.connect(this.cmpLp); this.cmpLp.connect(this.cmpAM); this.cmpAM.connect(this.cmpG); this.cmpG.connect(this.master);
    this.cmp.start(); rat2.start();
    const fN = noise(); this.afBp = ctx.createBiquadFilter(); this.afBp.type = 'bandpass'; this.afBp.frequency.value = 5200; this.afBp.Q.value = 0.9;
    this.afG = ctx.createGain(); this.afG.gain.value = 0; fN.connect(this.afBp); this.afBp.connect(this.afG); this.afG.connect(this.master);
    this.air_ = { rel: 0, fill: 0, boost: 0, cmp: 0, lastRel: 0, lastFill: 0 };

    this.setCar(this._cfg || null);

    // физическая модель мотора (AudioWorklet). Пока не загрузилась или не поддерживается — работает простой синтез.
    if (WSRC && ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
      const url = URL.createObjectURL(new Blob([WSRC], { type: 'application/javascript' }));
      ctx.audioWorklet.addModule(url).then(() => {
        this.wNode = new AudioWorkletNode(ctx, 'engine-proc', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
        this.wGain = ctx.createGain(); this.wGain.gain.value = 0;
        this.wNode.connect(this.wGain); this.wGain.connect(this.master);
        this.useW = true; this._postProfile();
      }).catch(() => { this.useW = false; });
    }
  }

  _postProfile() {
    if (!this.wNode) return;
    const prof = engineProfileOf(this.eng);
    if (prof) this.wNode.port.postMessage({ profile: prof });
  }

  setExhaust(k) { this.exhaust = k; if (this._cfg) this.setCar(this._cfg); }
  // звук мотора выбранной машины
  setCar(cfg) {
    this._cfg = cfg;
    this.eng = { ...ENGINE_DEFAULT, ...((cfg && cfg.engine) || {}) };
    // выхлоп (тюнинг): спорт — громче и звонче, с отстрелами; прямоток — ещё громче, грубее
    if (this.exhaust === 'sport') Object.assign(this.eng, { lp: this.eng.lp * 1.35, vol: this.eng.vol * 1.25, pops: true, rough: Math.min(1, this.eng.rough + 0.05) });
    else if (this.exhaust === 'straight') Object.assign(this.eng, { lp: this.eng.lp * 1.8, vol: this.eng.vol * 1.5, pops: true, rough: Math.min(1, this.eng.rough + 0.18) });
    this.vmax = (cfg && cfg.vmax) || 50;
    this.box = new Gearbox(); this.rpmS = this.eng.idle; this.boost = 0;
    if (!this.ctx) return;
    const h = engineHarmonics(this.eng);
    this.osc.setPeriodicWave(this.ctx.createPeriodicWave(h.re, h.im));
    this.res1.frequency.value = this.eng.res; this.res2.frequency.value = this.eng.res * 2.3;
    this._postProfile();
  }

  // garage: true — холостые потише (машина на подиуме)
  update(kmh, throttle, slide, o = {}) {
    const dt = Math.min(0.05, o.dt || 1 / 60);
    const eng = this.eng;
    const vWheel = o.vWheel != null ? o.vWheel : kmh / 3.6;
    const thr = Math.max(0, Math.min(1, throttle));
    const st = this.box.update(dt, vWheel, this.vmax, thr, eng);
    this.gear = this.box.gear;
    // при переключении — короткий сброс газа, обороты быстро догоняют новую передачу
    const shifting = this.box.shiftT < 0.13;
    const thrEff = shifting ? 0.08 : thr;
    this.thrS += (thrEff - this.thrS) * Math.min(1, dt * (thrEff > this.thrS ? 10 : 6));
    let target = st.rpm;
    // отсечка
    const lim = target >= eng.red * 0.985 && thr > 0.5;
    if (lim) { this.limPhase += dt * 15; target = eng.red - 260 * (Math.floor(this.limPhase) % 2); }
    target = Math.min(target, eng.red);
    this.rpmS += (target - this.rpmS) * Math.min(1, dt * (shifting ? 18 : 9));
    const rpmN = (this.rpmS - eng.idle) / (eng.red - eng.idle);
    this.rpm = this.rpmS / eng.red;
    this.load += ((thrEff > 0.05 ? 0.35 + 0.65 * thrEff : 0) - this.load) * Math.min(1, dt * 8);
    if (eng.turbo) this.boost += ((thr * Math.min(1, rpmN * 1.6)) - this.boost) * Math.min(1, dt * (thr > this.boost ? 1.6 : 4));

    // ---- отстрелы: редко и случайно, только у машин с pops ----
    this.popCool -= dt;
    if (eng.pops) {
      const r = Math.random;
      const ready = this.popCool <= 0;
      // резкий сброс газа на высоких оборотах — самый частый случай
      if (ready && this.prevThr > 0.6 && thr < 0.15 && rpmN > 0.5 && r() < 0.4) this._schedulePops(1 + Math.floor(r() * 3), 0.04);
      // переключение вверх «в пол»
      else if (ready && st.shifted > 0 && thr > 0.8 && rpmN > 0.6 && r() < 0.3) this._schedulePops(1, 0.02);
      // накат на высоких оборотах — изредка «потрескивает»
      else if (ready && thr < 0.1 && rpmN > 0.45 && vWheel > 8 && r() < 0.12 * dt) this._schedulePops(1 + Math.floor(r() * 2), 0);
      // на отсечке иногда бахает
      else if (ready && lim && r() < 0.5 * dt) this._schedulePops(1, 0);
    }
    if (eng.turbo && this.prevThr > 0.6 && thr < 0.15 && this.boost > 0.45) this._blowoff();
    this.prevThr = thr;

    if (!this.ctx) { this.popQueue.length = 0; return; }
    const t = this.ctx.currentTime;
    // сработавшие хлопки: звук + событие для огня
    for (let i = this.popQueue.length - 1; i >= 0; i--) {
      if (this.popQueue[i].at <= t) { const p = this.popQueue.splice(i, 1)[0]; this._popSound(p.s); if (this.onPop) this.onPop(p.s); }
    }

    const fc = this.rpmS / 120;                                         // частота рабочего цикла
    this.osc.frequency.setTargetAtTime(fc, t, 0.02);
    this.fire.frequency.setTargetAtTime(fc * ({ i4: 4, i6: 6, v6: 6, v8: 8, v12: 12 }[eng.type] || 4), t, 0.02);
    this.raspLp.frequency.setTargetAtTime(eng.lp * (0.8 + 1.2 * this.load), t, 0.05);
    this.jitG.gain.setTargetAtTime(18 + 30 * (1 - Math.min(1, rpmN * 2)) * (0.6 + eng.rough), t, 0.1);
    const limCut = lim && Math.floor(this.limPhase) % 2 === 1;
    this.pre.gain.setTargetAtTime(0.7 + 2.2 * this.load, t, 0.03);
    this.lp.frequency.setTargetAtTime(eng.lp * (0.45 + 0.9 * this.load) * (0.7 + 0.7 * rpmN) * (limCut ? 0.5 : 1), t, 0.03);
    const decel = thr < 0.08 && rpmN > 0.15;
    let g = (0.45 + 0.55 * this.load) * (0.6 + 0.4 * Math.min(1, rpmN * 1.3)) * eng.vol * 0.8;
    if (decel) g *= 0.7;
    if (limCut) g *= 0.3;
    if (o.garage) g *= 0.6;
    if (this.useW) {
      // физическая модель: обороты и нагрузка; старый синтез молчит
      this.wNode.parameters.get('rpm').setValueAtTime(this.rpmS, t);
      this.wNode.parameters.get('load').setValueAtTime(limCut ? 0 : (decel ? 0 : this.load), t);
      this.wGain.gain.setTargetAtTime(eng.vol * 0.9 * (o.garage ? 0.6 : 1) * (limCut ? 0.35 : 1), t, 0.02);
      g = 0;
    }
    this.eg.gain.setTargetAtTime(g, t, 0.025);
    this.raspG.gain.setTargetAtTime(this.useW ? 0 : (0.08 + 0.22 * this.load) * (0.6 + eng.rough), t, 0.03);   // идёт в тот же тракт, громкость задаёт eg
    this.inBp.frequency.setTargetAtTime(500 + 2600 * rpmN, t, 0.05);
    this.inG.gain.setTargetAtTime((this.useW ? 0.004 : 0.006 + 0.03 * this.load * rpmN) * eng.vol, t, 0.05);
    if (eng.turbo) {
      this.tOsc.frequency.setTargetAtTime(2200 + 5200 * this.boost, t, 0.08);
      this.tG.gain.setTargetAtTime(0.012 * this.boost * this.boost, t, 0.08);
    } else this.tG.gain.setTargetAtTime(0, t, 0.05);
    const sl = Math.max(0, Math.min(1, slide));
    this.sq1.frequency.setTargetAtTime(850 + 450 * sl, t, 0.1);
    this.sg.gain.setTargetAtTime(sl * sl * 0.3, t, 0.04);
  }

  _schedulePops(n, delay) {
    const base = (this.ctx ? this.ctx.currentTime : 0) + delay;
    let at = base;
    for (let i = 0; i < n; i++) { this.popQueue.push({ at, s: 0.55 + Math.random() * 0.45 }); at += 0.06 + Math.random() * 0.14; }
    this.popCool = 1.8 + Math.random() * 2.5;
  }

  // хлопок в выхлопе: удар (короткий шум низом) + «бум» + треск
  _popSound(s) {
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400 + 1600 * s; lp.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.9 * s, t + 0.002); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07 + 0.05 * s);
    src.connect(lp); lp.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 1.5); src.stop(t + 0.2);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.9 * s, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 0.18);
    // треск после хлопка
    const nC = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < nC; i++) {
      const tc = t + 0.03 + Math.random() * 0.09;
      const c = ctx.createBufferSource(); c.buffer = this.noiseBuf;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
      const cg = ctx.createGain(); cg.gain.setValueAtTime(0.35 * s, tc); cg.gain.exponentialRampToValueAtTime(0.001, tc + 0.012);
      c.connect(hp); hp.connect(cg); cg.connect(this.master); c.start(tc, Math.random() * 1.5); c.stop(tc + 0.03);
    }
  }

  // «пшш» перепускного клапана турбины при сбросе газа
  _blowoff() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(4200, t); bp.frequency.exponentialRampToValueAtTime(1500, t + 0.35);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.13 * this.boost, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    src.connect(bp); bp.connect(g); g.connect(this.master); src.start(t, Math.random()); src.stop(t + 0.45);
    this.boost *= 0.3;
  }

  // Пневма: rate — скорость изменения высоты кузова (м/с; + подъём, − опускание), mass — масса машины, кг.
  // Тяжёлая машина: ниже тон, дольше и громче шипит, компрессор гудит ниже; лёгкая — коротко и выше.
  air(dt, rate, mass) {
    if (!this.ctx || !this.arG) return;
    const t = this.ctx.currentTime, A = this.air_;
    const m = Math.max(0, Math.min(1, ((mass || 1400) - 1000) / 1500));
    const rel = Math.min(1, Math.pow(Math.max(0, -rate) / 0.45, 0.7));
    const fill = Math.min(1, Math.pow(Math.max(0, rate) / 0.45, 0.7));
    // щелчок клапана и «удар» струи в начале сброса / подкачки
    if (rel > 0.06 && A.lastRel < 0.03) { this._valve(0.6 + 0.4 * rel, m); A.boost = 1; }
    if (fill > 0.06 && A.lastFill < 0.03) this._valve(0.35, m);
    A.lastRel = rel; A.lastFill = fill;
    A.boost *= Math.exp(-dt / (0.14 + 0.12 * m));
    const relTc = rel > A.rel ? 0.015 : 0.1 + 0.35 * m;            // тяжёлая — дольше «выдыхает»
    A.rel += (rel - A.rel) * Math.min(1, dt / relTc);
    const cmpTc = fill > A.cmp ? 0.12 : 0.22 + 0.2 * m;
    A.cmp += (fill - A.cmp) * Math.min(1, dt / cmpTc);
    // сброс: «тсс» выше у лёгкой, «пшш» ниже у тяжёлой
    this.arHi.frequency.setTargetAtTime(3600 - 1500 * m + 600 * A.boost, t, 0.03);
    this.arLo.frequency.setTargetAtTime(950 - 350 * m, t, 0.05);
    this.arG.gain.setTargetAtTime(A.rel * (0.55 + 0.45 * A.boost) * (0.22 + 0.16 * m), t, 0.012);
    // компрессор: раскручивается, тяжёлой машине — ниже и натужнее
    const fc = (125 - 45 * m) * (0.7 + 0.3 * Math.min(1, A.cmp * 1.5));
    this.cmp.frequency.setTargetAtTime(fc, t, 0.06);
    this.cmpRat.frequency.setTargetAtTime(fc / 2, t, 0.06);
    this.cmpRatG.gain.setTargetAtTime(0.25 * A.cmp, t, 0.06);
    this.cmpLp.frequency.setTargetAtTime(500 + 500 * A.cmp, t, 0.06);
    this.cmpG.gain.setTargetAtTime(A.cmp * (0.05 + 0.03 * m), t, 0.04);
    this.afG.gain.setTargetAtTime(A.cmp * 0.018, t, 0.05);
  }
  _valve(s, m) {
    const ctx = this.ctx, t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900 - 600 * m; bp.Q.value = 2.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 * s, t + 0.002); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    n.connect(bp); bp.connect(g); g.connect(this.master); n.start(t, Math.random()); n.stop(t + 0.05);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 2400 - 700 * m;
    const og = ctx.createGain(); og.gain.setValueAtTime(0.06 * s, t); og.gain.exponentialRampToValueAtTime(0.0008, t + 0.04);
    o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 0.05);
  }

  // глухой удар подвески (прыжок/приземление)
  thump(s = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.15);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.7 * s, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.22);
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0.3 * s, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    n.connect(lp); lp.connect(ng); ng.connect(this.master); n.start(t, Math.random()); n.stop(t + 0.1);
  }

  // щелчок ручника (храповик)
  // скрежет шестерён: металлический шум + дребезг, «машине плохо»
  grind(s = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, dur = 0.42 * s;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(2600, t); bp.frequency.linearRampToValueAtTime(1500, t + dur); bp.Q.value = 6;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * s, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const am = ctx.createOscillator(); am.type = 'square'; am.frequency.value = 46; const amg = ctx.createGain(); amg.gain.value = 0.5;
    am.connect(amg); amg.connect(g.gain);
    n.connect(bp); bp.connect(g); g.connect(this.master); n.start(t, Math.random()); n.stop(t + dur + 0.05); am.start(t); am.stop(t + dur + 0.05);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(90, t + dur);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.12 * s, t); og.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(og); og.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  click() {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = t0 + i * 0.035;
      const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 3;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.012);
      n.connect(bp); bp.connect(g); g.connect(this.master); n.start(t, Math.random()); n.stop(t + 0.02);
    }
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

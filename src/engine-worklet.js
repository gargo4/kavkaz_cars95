// Звуковой процессор двигателя (AudioWorklet): физическая модель выхлопа, а не набор частот.
//
// 1. Коленвал крутится с заданными оборотами; на угле зажигания каждого цилиндра в его ряд (банк)
//    выхлопа «выстреливает» импульс давления. Форма импульса — быстрый фронт и спад (t·e^(−t/τ)),
//    сила зависит от нагрузки, у каждого цилиндра чуть своя, плюс случайный разброс от цикла к циклу.
// 2. Порядок работы: рядная 4 и 6 — ровно; V8 с крестовым валом — у каждого ряда неравные интервалы
//    (180°/90°/360°/90° и 270°/90°/90°/270°) → то самое «бу-бу-бу».
// 3. Каждый ряд идёт в свою трубу: линия задержки с обратной связью (стоячая волна в трубе) с
//    потерями на высоких частотах — даёт низкий «бас» трубы.
// 4. Корпус/резонатор (две резонансные полосы) и глушитель (фильтр, на газу «открывается»).
// 5. На сбросе газа — слабые неровные вспышки, пропуски, лёгкое «бормотание».
// Модуль самодостаточный: тот же код запускается в Node для прослушки (renderEngine в конце).

class EngineCore {
  constructor(sr) {
    this.sr = sr; this.theta = 0; this.seed = 12345; this.rpm = 800; this.load = 0;
    this.setProfile({ angles: [[0, 0], [180, 0], [360, 0], [540, 0]], banks: [{ len: 2.2, fb: 0.5 }] });
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  setProfile(p) {
    const sr = this.sr;
    this.p = Object.assign({ idle: 800, rasp: 0.35, tau: 1.0, res: 140, res2: 380, q1: 1.4, q2: 1.8, g1: 0.9, g2: 0.45, lp: 900, jit: 0.25, misfire: 0.08, noise: 0.015, gain: 1, cylVar: 0.08 }, p);
    this.cyl = this.p.angles.map(([a, b]) => ({ a, b, g: 1 + (this.rnd() - 0.5) * 2 * this.p.cylVar }));
    this.banks = this.p.banks.map((bk) => {
      const D = Math.max(8, Math.round((2 * bk.len / 343) * sr));   // туда-обратно по трубе
      return { imp: 0, s1: 0, s2: 0, buf: new Float32Array(D + 2), w: 0, D, fb: bk.fb, lp: 0, damp: bk.damp || 0.35, g: bk.g || 1 };
    });
    // резонаторы (биквады, полосовые)
    const bp = (f, q) => {
      const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al;
      return { b0: al / a0, b2: -al / a0, a1: -2 * Math.cos(w) / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
    };
    this.r1 = bp(this.p.res, this.p.q1); this.r2 = bp(this.p.res2, this.p.q2);
    this.dc = 0; this.m1 = 0; this.m2 = 0; this.nz = 0; this.nz2 = 0; this.env = 0;
  }
  biq(f, x) { const y = f.b0 * x + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2; f.x2 = f.x1; f.x1 = x; f.y2 = f.y1; f.y1 = y; return y; }

  // заполнить out[] сэмплами; rpm/load плавно меняются от прошлых значений к новым за блок
  render(out, rpm1, load1) {
    const sr = this.sr, p = this.p, n = out.length;
    const rpm0 = this.rpm, load0 = this.load;
    const c = Math.exp(-1 / (p.tau * 0.001 * sr));                 // форма импульса
    for (let i = 0; i < n; i++) {
      const k = (i + 1) / n;
      const rpm = rpm0 + (rpm1 - rpm0) * k, load = load0 + (load1 - load0) * k;
      const rpmN = Math.min(1, Math.max(0, (rpm - 600) / 6400));
      const prev = this.theta;
      this.theta += rpm / 60 * 360 / sr;
      // зажигание
      for (const cy of this.cyl) {
        let a = cy.a; while (a < prev) a += 720;
        if (a < this.theta) {
          let amp = (0.45 + 0.55 * load) * cy.g * (1 + (this.rnd() - 0.5) * p.jit);
          if (load < 0.08 && rpm > p.idle * 1.35) {                 // накат: слабые, неровные вспышки и пропуски
            const r = this.rnd();
            amp = r < p.misfire ? 0 : amp * (0.4 + 0.9 * this.rnd());
          }
          this.banks[cy.b].imp += amp * this.banks[cy.b].g;
        }
      }
      if (this.theta >= 720) this.theta -= 720;
      // выхлоп по рядам: импульс → форма t·e^(−t/τ) → труба (стоячая волна с потерями)
      let ex = 0, pe = 0;
      for (const bk of this.banks) {
        bk.s1 = c * bk.s1 + bk.imp; bk.imp = 0;
        bk.s2 = c * bk.s2 + (1 - c) * bk.s1;
        const pulse = bk.s2 * (1 - c) * 8;
        const ri = (bk.w + 1) % bk.buf.length;                        // самый старый сэмпл = задержка D
        bk.lp += (bk.buf[ri] - bk.lp) * bk.damp;                      // потери в трубе на высоких
        const y = pulse - bk.fb * bk.lp;                              // открытый конец трубы: отражение с обратным знаком
        bk.buf[bk.w] = y; bk.w = ri;
        ex += y; pe += pulse;
      }
      // постоянная составляющая прочь
      this.dc += (ex - this.dc) * 0.004; let y = ex - this.dc;
      // корпус/резонатор
      y = y * 0.55 + this.biq(this.r1, y) * p.g1 + this.biq(this.r2, y) * p.g2;
      // «рашпиль» потока: шум, промодулированный импульсами выхлопа (газ рвётся через трубу) — даёт живую шершавость
      this.ra = (this.ra || 0) + (Math.abs(pe) - (this.ra || 0)) * 0.08;
      const wn = this.rnd() * 2 - 1; this.rh = (this.rh || 0) + (wn - (this.rh || 0)) * 0.12;
      y += (wn - this.rh) * this.ra * p.rasp * (0.35 + load);
      // механика/впуск: тихий шум, растёт с оборотами и нагрузкой
      this.nz += ((this.rnd() * 2 - 1) - this.nz) * 0.25; this.nz2 += (this.nz - this.nz2) * 0.25;
      y += (this.nz - this.nz2) * p.noise * (0.2 + load) * (0.3 + rpmN);
      // глушитель: два фильтра нижних частот, на газу и оборотах «открывается»
      const fc = p.lp * (0.8 + 1.1 * load) * (0.8 + 0.6 * rpmN);
      const g = 1 - Math.exp(-2 * Math.PI * fc / sr), g2 = 1 - Math.exp(-2 * Math.PI * fc * 2.2 / sr);
      this.m1 += (y - this.m1) * g; this.m2 += (this.m1 - this.m2) * g2;
      // мягкое насыщение (как перегруженный динамик/труба), уровень
      const s = this.m2 * p.gain * 4;
      out[i] = Math.tanh(s * 1.3) / 1.3;
    }
    this.rpm = rpm1; this.load = load1;
  }
}

// профиль звука по описанию мотора из конфига машины
function engineProfile(eng) {
  const t = eng.type || 'i4';
  let angles, banks, tau;
  if (t === 'v8') {
    // крестовый вал, порядок 1-8-4-3-6-5-7-2: ряд 0 — цилиндры 1,2,3,4; ряд 1 — 5,6,7,8
    const order = [[1, 0], [8, 1], [4, 0], [3, 0], [6, 1], [5, 1], [7, 1], [2, 0]];
    angles = order.map(([, b], i) => [i * 90, b]);
    banks = [{ len: eng.pipe || 2.5, fb: 0.55, damp: 0.3, g: 1 }, { len: (eng.pipe || 2.5) * 1.13, fb: 0.6, damp: 0.26, g: 0.72 }];   // слышим ближнюю трубу громче — отсюда «бу-бу»
    tau = eng.tau || 0.6;
  } else if (t === 'v6') {
    angles = [0, 120, 240, 360, 480, 600].map((a, i) => [a, i % 2]);
    banks = [{ len: eng.pipe || 2.2, fb: 0.5, damp: 0.33, g: 1 }, { len: (eng.pipe || 2.2) * 1.08, fb: 0.5, damp: 0.33, g: 0.85 }];
    tau = eng.tau || 0.5;
  } else if (t === 'i6') {
    angles = [0, 120, 240, 360, 480, 600].map((a) => [a, 0]);
    banks = [{ len: eng.pipe || 2.3, fb: 0.5, damp: 0.33 }];
    tau = eng.tau || 0.48;
  } else {
    angles = [0, 180, 360, 540].map((a) => [a, 0]);
    banks = [{ len: eng.pipe || 2.0, fb: 0.48, damp: 0.38 }];
    tau = eng.tau || 0.45;
  }
  return {
    angles, banks, tau,
    res: eng.res || 140, res2: (eng.res || 140) * 2.7, lp: eng.lp || 900,
    jit: 0.12 + (eng.rough || 0.3) * 0.5, cylVar: (t === 'v8' ? 0.08 : 0.03) + (eng.rough || 0.3) * 0.12,
    idle: eng.idle || 800, rasp: eng.rasp != null ? eng.rasp : 0.3 + (eng.rough || 0.3) * 0.4,
    misfire: t === 'v8' ? 0.14 : 0.07, noise: 0.012 + (eng.rough || 0.3) * 0.02, gain: eng.gain || 1,
  };
}

// AudioWorklet-обёртка (в браузере)
if (typeof AudioWorkletProcessor !== 'undefined') {
  class EngineProc extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [{ name: 'rpm', defaultValue: 800, minValue: 0, maxValue: 12000, automationRate: 'k-rate' },
        { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }];
    }
    constructor() {
      super(); this.core = new EngineCore(sampleRate);
      this.port.onmessage = (e) => { if (e.data && e.data.profile) this.core.setProfile(e.data.profile); };
    }
    process(inputs, outputs, params) {
      const out = outputs[0][0]; if (!out) return true;
      this.core.render(out, params.rpm[0], params.load[0]);
      for (let ch = 1; ch < outputs[0].length; ch++) outputs[0][ch].set(out);
      return true;
    }
  }
  registerProcessor('engine-proc', EngineProc);
}
if (typeof module !== 'undefined') module.exports = { EngineCore, engineProfile };

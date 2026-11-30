// ===================================================== СГУ в стиле «Хазард 7007» + стробоскопы в решётке
// Классический скрипт (THREE — глобальный). Подключается сборщиком перед main.js.
//
// Тоны (как у блока 7007): Wail 500–1800 Гц, 11 цикл/мин · Yelp 500–1800 Гц, 178 цикл/мин ·
// Hi-Lo 670/1100 Гц, 55 цикл/мин · Pulsar 500–1800 Гц, 650 цикл/мин · Air Horn — ревун («кря», при удержании «кррр»).

const HORN_LEVEL = 1.75;   // громкость ревуна относительно сирены (подбирается по записи)
const SIREN_MODES = ['off', 'wail', 'yelp', 'hilo', 'pulsar'];
const SIREN_ALT = { hilo: 'wail', yelp: 'pulsar', wail: 'yelp', pulsar: 'yelp' };   // MAN на сирене: на какой тон переключить
const SIREN_NAMES = { off: 'выкл', wail: 'Wail', yelp: 'Yelp', hilo: 'Hi-Lo', pulsar: 'Pulsar' };

class Siren {
  constructor(audio) {
    this.audio = audio; this.mode = 'off'; this.t = 0;
    this.hornHeld = false; this.hornT = 9; this.vol = 0.8; this.masterVol = 1; this.n = null;
    // MAN: при работающей сирене — «зажим» тона на текущей частоте (пар-пар-пар), в STANDBY — ручной вой
    this.manHeld = false; this.manT = 0; this.manIdle = 9; this.manualF = 0;
  }
  _init() {
    if (this.n) return true;
    const ctx = this.audio.ctx; if (!ctx) return false;
    // общий «рупор»: срез низа, резонансы динамика, мягкий перегруз
    const shaper = ctx.createWaveShaper(); const curve = new Float32Array(2048);
    for (let i = 0; i < 2048; i++) { const x = (i / 2047) * 2 - 1; curve[i] = Math.tanh(x * 2.2); }
    shaper.curve = curve; shaper.oversample = '2x';
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 420; hp.Q.value = 0.8;
    const r1 = ctx.createBiquadFilter(); r1.type = 'peaking'; r1.frequency.value = 1250; r1.Q.value = 1.4; r1.gain.value = 7;
    const r2 = ctx.createBiquadFilter(); r2.type = 'peaking'; r2.frequency.value = 2600; r2.Q.value = 2; r2.gain.value = 4;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200; lp.Q.value = 0.7;
    const out = ctx.createGain(); out.gain.value = 0;
    shaper.connect(hp); hp.connect(r1); r1.connect(r2); r2.connect(lp); lp.connect(out); out.connect(ctx.destination);

    // голос сирены: квадрат (электронные СГУ дают меандр) + немного пилы
    const sq = ctx.createOscillator(); sq.type = 'square';
    const sw = ctx.createOscillator(); sw.type = 'sawtooth';
    const sg = ctx.createGain(); sg.gain.value = 0; const swg = ctx.createGain(); swg.gain.value = 0.35;
    sq.connect(sg); sw.connect(swg); swg.connect(sg);
    // «кряк» основного тона: HORN рубит текущий тон сирены дребезгом ~30 Гц → «кррр» на той же частоте
    const sAM = ctx.createGain(); sAM.gain.value = 1; sg.connect(sAM); sAM.connect(shaper);
    const sRatDepth = ctx.createGain(); sRatDepth.gain.value = 0;

    // голос ревуна: форма волны снята с записи настоящего 7007 (один период, усреднено по 1,5 с удержания HORN).
    // Это жужжащий сигнал с основной частотой 54.585 Гц: энергия в гармониках ~700–770, ~1360, ~1530–1640 Гц → «кррр».
    // Динамик на записи уже «внутри», поэтому ревун идёт мимо фильтров рупора.
    const HORN_RE = [0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0298, 0.0, 0.0, 0.0211, -0.065, -0.1258, -0.5595, 0.2739, 0.1483, -0.0393, 0.2356, 0.0312, 0.383, -0.0072, 0.0617, -0.1116, 0.0467, -0.0211, 0.3083, 0.104, -0.0152, 0.2362, -0.0116, 0.0779, 0.0768, -0.0, -0.0041, -0.0033, 0.0, 0.0137, -0.0106, -0.0004, -0.0054, 0.0, -0.008, 0.0, 0.0, 0.0, 0.0, 0.0104, -0.0, 0.0, 0.0, -0.0, 0.0, 0.0, 0.0, -0.0, -0.0, -0.0, 0.0, 0.0, 0.0, -0.0, -0.0, -0.0, -0.0, 0.0, 0.0, 0.0, 0.0, -0.0, 0.0, -0.0, 0.0, 0.0, 0.0, -0.0, 0.0, 0.0, -0.0, -0.0, 0.0, -0.0, 0.0, 0.0, -0.0, 0.0, 0.0, 0.0, 0.0, -0.0, 0.0, 0.0];
    const HORN_IM = [0, -0.0, -0.0, -0.0, -0.0, -0.0, -0.0, 0.0147, -0.0, -0.0, 0.0265, -0.0559, -0.0305, 0.8288, 0.322, -0.0406, 0.2679, -0.0546, -0.0492, 0.0922, -0.0878, 0.0841, -0.1436, -0.0485, -0.0685, -0.1854, -0.0247, 0.0071, 0.1584, -0.0052, -0.1419, 0.019, -0.0, 0.0268, 0.0249, -0.0, -0.0163, 0.0071, 0.0207, -0.01, 0.0, 0.0099, 0.0, -0.0, -0.0, -0.0, -0.0011, -0.0, -0.0, -0.0, -0.0, -0.0, 0.0, -0.0, -0.0, -0.0, -0.0, -0.0, -0.0, -0.0, -0.0, -0.0, -0.0, -0.0, 0.0, -0.0, 0.0, -0.0, -0.0, -0.0, -0.0, -0.0, -0.0, 0.0, -0.0, -0.0, 0.0, -0.0, -0.0, -0.0, -0.0, -0.0, -0.0, -0.0, -0.0, 0.0, -0.0, -0.0, -0.0, -0.0, 0.0];
    const h1 = ctx.createOscillator();
    h1.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(HORN_RE), new Float32Array(HORN_IM), { disableNormalization: false }));
    h1.frequency.value = 54.585;
    const h2 = ctx.createOscillator();                                // не используется (оставлен для совместимости)
    const hg = ctx.createGain(); hg.gain.value = 0;                   // огибающая ревуна
    const rat = ctx.createOscillator(); rat.type = 'square'; rat.frequency.value = 55;
    const ratDepth = ctx.createGain(); ratDepth.gain.value = 0;
    rat.connect(sRatDepth); sRatDepth.connect(sAM.gain);
    h1.connect(hg); hg.connect(out);

    [sq, sw, h1, h2, rat].forEach((o) => o.start());
    // трель MAN у верха: квадратный LFO ~22 Гц качает частоту голоса сирены
    const tr = ctx.createOscillator(); tr.type = 'square'; tr.frequency.value = 22;
    const trG = ctx.createGain(); trG.gain.value = 0;
    tr.connect(trG); trG.connect(sq.frequency); trG.connect(sw.frequency); tr.start();
    this.n = { out, sq, sw, sg, h1, h2, hg, rat, ratDepth, sAM, sRatDepth, trG };
    return true;
  }
  // смена режима: в STANDBY идущий тон плавно спадает с той высоты, где был (как у пульта HAZARD 7007)
  setMode(m) {
    if (m === 'off' && this.mode !== 'off') this.manualF = this.toneAt(this.t);
    this.mode = m; this.t = 0; this.alt = false;
  }
  next() { const i = SIREN_MODES.indexOf(this.mode); this.setMode(SIREN_MODES[(i + 1) % SIREN_MODES.length]); return this.mode; }
  // тон выбранного режима в момент t
  toneAt(t, mode = this.mode) {
    const sweep = (period) => { const ph = (t % period) / period; return ph < 0.5 ? ph * 2 : 2 - ph * 2; };
    if (mode === 'wail') { const ph = t % 3.95; return ph < 1.5 ? 600 + 1200 * ph / 1.5 : 1800 - 1200 * (ph - 1.5) / 2.45; }   // по записи: подъём 1,5 с, спад 2,45 с
    if (mode === 'yelp') return 620 + 1160 * sweep(0.17);   // по записи: ~6 качаний в секунду, 620–1780 Гц
    if (mode === 'hilo') return (t % (60 / 55)) < (60 / 55) / 2 ? 1100 : 670;
    if (mode === 'pulsar') return 500 + 1300 * sweep(60 / 650);
    return 0;
  }
  // MAN: пока держишь — тон ровно ползёт вверх (≈800 Гц/с, как подъём Wail) и, дойдя до верха,
  // не стоит, а быстро дрожит «тррррр» (частота скачет ~22 раза в секунду). Отпустил — тон плавно
  // спадает; если сирена включена, она продолжает со своего места. Нажатие при работающей сирене
  // стартует с её текущей высоты, без сирены — с 600 Гц (или с того места, где тон ещё не успел упасть).
  man(on) {
    if (on && !this.manHeld && this.mode !== 'off') this.alt = !this.alt;   // на сирене MAN переключает тон
    this.manHeld = on;
  }
  quack(on) { if (on && !this.hornHeld) this.hornT = 0; this.hornHeld = on; }
  // записи настоящего Hazard 7007 (wail, yelp, phaser, horn, tone): когда загружены — играют они, синтез молчит.
  // tone (ровный 904 Гц) с нужной скоростью воспроизведения даёт HI-LO и ручную сирену MAN.
  setSamples(S) { this.S = S; this.V = null; }
  _voices() {
    if (this.V || !this.S || !this.n) return this.V;
    const ctx = this.audio.ctx, V = {};
    for (const name of ['wail', 'yelp', 'phaser', 'tone', 'horn']) {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(this.n.out);
      V[name] = { g, src: null, on: false };
    }
    this.V = V; return V;
  }
  _start(name) {   // (пере)запуск петли с начала
    const v = this.V[name], ctx = this.audio.ctx, b = this.S[name]; if (!b) return;
    try { if (v.src) v.src.stop(); } catch (_) { /* ок */ }
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
    if (name === 'horn') { s.loopStart = 0.06; s.loopEnd = b.duration; }
    s.connect(v.g); s.start(); v.src = s;
  }
  update(dt) {
    if (this._fail > 2) return;
    try { if (!this._init()) return; } catch (e) { this.n = null; this._fail = (this._fail || 0) + 1; return; }   // сбой звука не должен ронять игру
    this.hornT += dt; this.manT += dt;
    if (!this.manHeld) this.manIdle = (this.manIdle || 0) + dt;
    this.t += dt;
    const t = this.t, n = this.n, now = this.audio.ctx.currentTime;
    // ---- тон сирены ----
    let f = 500, a = 0;
    // MAN — как в саундпаде HAZARD 7007: на HI-LO / YELP / WAIL нажатие переключает тон (HI-LO ⇄ WAIL, YELP ⇄ PHASER,
    // WAIL ⇄ YELP, ещё нажатие — обратно); в STANDBY — ручная сирена: держишь — разгон ~4800 Гц/с до 1480 Гц,
    // отпустил — спад по экспоненте (τ ≈ 0,8 с), ниже ~300 Гц глохнет
    const trill = 0;
    if (this.mode !== 'off') { f = this.toneAt(t, this.alt ? SIREN_ALT[this.mode] : this.mode); a = 1; this.manualF = 0; }
    else {
      if (this.manHeld) {
        if (this.manualF < 420) this.manualF = 420;
        this.manualF = Math.min(1480, this.manualF + 4800 * dt * Math.max(0, Math.min(1, (1480 - this.manualF) / 80)));
      } else if (this.manualF > 0) { this.manualF *= Math.exp(-dt / 0.8); if (this.manualF < 270) this.manualF = 0; }
      if (this.manualF > 0) { f = this.manualF; a = this.manHeld ? 1 : Math.max(0, Math.min(1, (this.manualF - 300) / 180)); }
    }
    // ---- HORN (по записи 7007): пока держишь — ревун 710/765 Гц с дребезгом ~55 Гц «кррр», сирена молчит;
    // короткое нажатие — короткое «кря» (минимум ~0,15 с). Отпустил — звук сразу кончается, сирена продолжает.
    let h = 0, hf = 54.585, crack = 0;
    const ht = this.hornT;
    if (this.hornHeld || ht < 0.15) {
      h = ht < 0.008 ? ht / 0.008 : (this.hornHeld ? 1 : Math.max(0, 1 - (ht - 0.13) / 0.02));
      a *= 1 - h;
    }
    n.sRatDepth.gain.setTargetAtTime(0.5 * crack, now, 0.008);   // гейн тона ходит 0..1 с частотой дребезга
    n.sAM.gain.setTargetAtTime(1 - 0.5 * crack, now, 0.008);
    const mv = this.vol * this.masterVol;
    const fc = f - 160 * trill;                           // центр трели чуть ниже верха: 1480…1800 Гц
    n.sq.frequency.setTargetAtTime(fc, now, 0.003); n.sw.frequency.setTargetAtTime(fc, now, 0.003);
    n.trG.gain.setTargetAtTime(160 * trill, now, 0.01);
    n.sg.gain.setTargetAtTime(a * 0.55, now, 0.01);
    n.h1.frequency.setTargetAtTime(hf, now, 0.004);
        n.hg.gain.setTargetAtTime(h * HORN_LEVEL, now, this.hornHeld ? 0.004 : 0.02);   // спад после отпускания ~60 мс, как на записи
    n.out.gain.setTargetAtTime(Math.min(1, a + h) > 0 ? mv * 0.22 : 0, now, 0.01);
    // ---- записи вместо синтеза ----
    const V = this._voices();
    if (V) {
      n.sg.gain.setTargetAtTime(0, now, 0.01); n.hg.gain.setTargetAtTime(0, now, 0.01);
      const em = this.mode === 'off' ? 'off' : (this.alt ? SIREN_ALT[this.mode] : this.mode);
      const want = a <= 0.001 ? null : em === 'wail' ? 'wail' : em === 'yelp' ? 'yelp' : em === 'pulsar' ? 'phaser' : 'tone';
      for (const name of ['wail', 'yelp', 'phaser', 'tone']) {
        const v = V[name], on = name === want;
        if (on && !v.on && v.g.gain.value < 0.02) this._start(name);   // включили — с начала цикла
        v.on = on; v.g.gain.setTargetAtTime(on ? a * 2.6 : 0, now, 0.012);   // переход ~35 мс
      }
      if (want === 'tone' && V.tone.src) {
        const tr = trill > 0 ? (Math.sin(this.manT * 2 * Math.PI * 22) > 0 ? 1 : -1) * 0.08 * trill : 0;
        V.tone.src.playbackRate.setTargetAtTime(Math.max(0.3, fc / 904.4 * (1 + tr)), now, 0.004);
      }
      if (h > 0 && !V.horn.on) { this._start('horn'); V.horn.on = true; }
      if (h <= 0.001 && V.horn.on && this.hornT > 0.3) { V.horn.on = false; }
      V.horn.g.gain.setTargetAtTime(h * 2.6, now, this.hornHeld ? 0.004 : 0.02);
      n.out.gain.setTargetAtTime(Math.min(1, a + h) > 0 ? mv * 0.3 : 0, now, 0.01);
    }
  }
}

// ---------- Стробоскопы в решётке ----------
// Слева (по ходу) красные, справа синие. Режимы: стробы (двойная вспышка по очереди), попеременно, ФСО (белые вспышки).
const STROBE_PATTERNS = [['strobe', 'Стробы'], ['alt', 'Попеременно'], ['fso', 'ФСО (белые)']];
const STROBE_RED = 0xff1a1a, STROBE_BLUE = 0x2a5cff, STROBE_WHITE = 0xffffff;

let _glowTex = null;
function strobeGlowTex() {
  if (_glowTex) return _glowTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _glowTex = new THREE.CanvasTexture(cv); return _glowTex;
}

// spots: [[x,y,z,nx,ny,nz], ...] в координатах машины
function buildStrobes(spots, withLights) {
  const g = new THREE.Group(); const lamps = []; const lights = [];
  const house = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.6 });
    for (const s of spots) {
    const side = s[0] > 0 ? 1 : -1;
    const col = side > 0 ? STROBE_RED : STROBE_BLUE;
    const unit = new THREE.Group();
    unit.position.set(s[0], s[1], s[2]);
    unit.lookAt(s[0] + s[3], s[1] + s[4], s[2] + s[5]);   // смотрит по нормали (вперёд)
    const w = s[6] || 0.13;   // тонкая LED-полоска, как в реальных решётках
    const hb = new THREE.Mesh(new THREE.BoxGeometry(w + 0.012, 0.026, 0.024), house); hb.position.z = -0.012; unit.add(hb);
    const m = new THREE.MeshStandardMaterial({ color: 0x1a1a1f, emissive: col, emissiveIntensity: 0, roughness: 0.2 });
    const ln = new THREE.Mesh(new THREE.BoxGeometry(w, 0.014, 0.006), m); ln.position.z = 0.005; unit.add(ln);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: strobeGlowTex(), color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    glow.scale.set(w * 4.5, 0.16, 1); glow.position.z = 0.03; unit.add(glow);
    g.add(unit);
    lamps.push({ mat: m, glow, side, col });
  }
  if (withLights && spots.length) {
    const z = Math.max(...spots.map((s) => s[2])) + 0.4, y = spots.reduce((a, s) => a + s[1], 0) / spots.length;
    [1, -1].forEach((side) => {
      const pl = new THREE.PointLight(side > 0 ? STROBE_RED : STROBE_BLUE, 0, 16, 2); pl.position.set(side * 0.5, y, z); g.add(pl); lights.push({ light: pl, side });
    });
  }
  return { group: g, lamps, lights };
}

// яркость 0..1 и цвет для лампы
function strobeLevel(pattern, t, side) {
  if (pattern === 'alt') { const ph = (t % 0.5) / 0.5; return (side > 0 ? ph < 0.5 : ph >= 0.5) ? 1 : 0; }
  // стробы и ФСО: две короткие вспышки одной стороны, потом другой
  const ph = t % 0.6, p = ph - (side > 0 ? 0 : 0.3);
  return (p >= 0 && p < 0.045) || (p >= 0.09 && p < 0.135) ? 1 : 0;
}

// точки стробов для машин без готовой модели (процедурная коробка)
function defaultStrobeSpots(cfg) {
  const L = cfg.length, R = cfg.wheelR, clr = R * 0.75, lowH = cfg.height * 0.4;
  const z = L / 2 + 0.006, y1 = clr + lowH * 0.55, y2 = clr + lowH * 0.25;
  return [[0.22, y1, z, 0, 0, 1], [-0.22, y1, z, 0, 0, 1], [0.32, y2, z + 0.08, 0, 0, 1], [-0.32, y2, z + 0.08, 0, 0, 1]];
}

// ---- клаксон: два тона (как у обычной машины ~420 + 510 Гц), «рупорная» окраска ----
class CarHorn {
  constructor(audio) { this.audio = audio; this.n = null; this.on = false; this.vol = 0.5; }
  _init() {
    if (this.n) return true;
    const ctx = this.audio.ctx; if (!ctx) return false;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = o2.type = 'square';
    o1.frequency.value = 418; o2.frequency.value = 512;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = 0.9;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 900; pk.Q.value = 1.2; pk.gain.value = 6;
    const g = ctx.createGain(); g.gain.value = 0;
    o1.connect(lp); o2.connect(lp); lp.connect(pk); pk.connect(g); g.connect(ctx.destination);
    o1.start(); o2.start(); this.n = { g };
    return true;
  }
  set(on, masterVol = 1) {
    if (on === this.on && this.n) return; this.on = on;
    try { if (!this._init()) return; } catch (_) { return; }
    const now = this.audio.ctx.currentTime;
    this.n.g.gain.setTargetAtTime(on ? 0.09 * this.vol * masterVol : 0, now, on ? 0.008 : 0.03);
  }
}

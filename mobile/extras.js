// ===================================================== Атмосфера и тюнинг+
// Дождь (капли вокруг камеры + шум), магнитола (свои радиостанции из синтезатора + свои треки),
// мелодичные клаксоны, наклейки/полосы/крыша/диски на машине.

// ---------------- Дождь ----------------
// ---------------- Снег ----------------
// 1) снежинки вокруг камеры; 2) «снежный покров»: во все освещаемые материалы добавлен общий параметр uSnow —
//    всё, что смотрит вверх (дороги, крыши, газоны, капоты и крыши машин), белеет. Покров нарастает ~7 с, тает ~12 с.
const SNOW_U = { value: 0 };
(function patchSnow() {
  const prev = THREE.Material.prototype.onBeforeCompile;
  THREE.Material.prototype.onBeforeCompile = function (shader, r) {
    if (prev) prev.call(this, shader, r);
    if (shader.fragmentShader.indexOf('#include <normal_fragment_maps>') < 0) return;
    shader.uniforms.uSnow = SNOW_U;
    shader.uniforms.uSnowMul = { value: this.userData && this.userData.snowMul != null ? this.userData.snowMul : 1 };
    shader.uniforms.uGrassVar = { value: this.userData && this.userData.grassVar ? 1 : 0 };   // газон: пятна сочной/выгоревшей травы, клевер, проплешины   // дороги: меньше снега, каша
    if (shader.vertexShader.indexOf('#include <project_vertex>') >= 0) {
      shader.vertexShader = 'varying vec3 vSnowW;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 snW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          snW = instanceMatrix * snW;
        #endif
        vSnowW = (modelMatrix * snW).xyz;`);
    }
    shader.fragmentShader = 'uniform float uSnow;\nuniform float uSnowMul;\nuniform float uGrassVar;\nvarying vec3 vSnowW;\nfloat snHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat snNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(snHash(i), snHash(i + vec2(1.0, 0.0)), f.x), mix(snHash(i + vec2(0.0, 1.0)), snHash(i + vec2(1.0, 1.0)), f.x), f.y); }\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (uGrassVar > 0.5) {
        // разнообразный газон: крупные пятна (сочная / выгоревшая), средние кочки, мелкая рябь и редкие тёмные «клеверные» пятна
        float g1 = snNoise(vSnowW.xz * 0.028) * 0.6 + snNoise(vSnowW.xz * 0.07) * 0.4;
        float g2 = snNoise(vSnowW.xz * 0.31 + 7.3), g3 = snNoise(vSnowW.xz * 1.9 + 3.1), g4 = snNoise(vSnowW.xz * 0.55 + 19.0);
        vec3 lush = vec3(0.74, 0.98, 0.66), dry = vec3(1.22, 1.1, 0.7), fresh = vec3(0.95, 1.12, 0.78);
        vec3 tint = mix(lush, dry, smoothstep(0.38, 0.78, g1));
        tint = mix(tint, fresh, smoothstep(0.62, 0.9, g2) * 0.6);
        tint *= 0.86 + 0.24 * g3;
        tint *= 1.0 - 0.22 * smoothstep(0.72, 0.92, g4);   // тёмные кочки/клевер
        diffuseColor.rgb *= tint;
      }
      if (uSnow > 0.001) {
        vec3 snN = inverseTransformDirection(normal, viewMatrix);
        // неровный покров: крупные проплешины + мелкие пятна (снег не ложится ровной заливкой)
        float snP = snNoise(vSnowW.xz * 0.12) * 0.65 + snNoise(vSnowW.xz * 0.9) * 0.35;
        float snK = uSnow * smoothstep(0.28, 0.78, snN.y) * smoothstep(0.18, 0.55, snP + uSnow * 0.35 * uSnowMul) * (uSnowMul > 0.001 ? 0.45 + 0.55 * uSnowMul : 0.0);   // 0 — не заметать вовсе (люди, нарисованная толпа)
        float snF = snNoise(vSnowW.xz * 3.1);
        // uSnowMul > 1.5 — листва деревьев: снег облепляет крону целиком, независимо от наклона листьев
        if (uSnowMul > 1.5) snK = uSnow * (0.72 + 0.2 * snNoise(vSnowW.xz * 2.3 + vSnowW.y * 1.7));
        vec3 snC = mix(vec3(0.58, 0.6, 0.63), vec3(0.86, 0.9, 0.97), min(uSnowMul, 1.0)) * (0.9 + 0.12 * snF);   // на дорогах — серая каша, во дворах — белый снег с фактурой
        diffuseColor.rgb = mix(diffuseColor.rgb, snC, snK);
        #ifdef STANDARD
          roughnessFactor = mix(roughnessFactor, 0.85, snK); metalnessFactor = mix(metalnessFactor, 0.0, snK);
        #endif
      }`);
  };
})();
class Snow {
  constructor(scene, lowSpec) {
    this.N = lowSpec ? 1300 : 2800; this.box = [60, 26, 60]; this.k = 0; this.cover = 0;
    const g = new THREE.BufferGeometry(), pos = new Float32Array(this.N * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    this.fl = new Float32Array(this.N * 4);   // x, y, z, фаза покачивания
    for (let i = 0; i < this.N; i++) { this.fl[i * 4] = (Math.random() - 0.5) * this.box[0]; this.fl[i * 4 + 1] = Math.random() * this.box[1]; this.fl[i * 4 + 2] = (Math.random() - 0.5) * this.box[2]; this.fl[i * 4 + 3] = Math.random() * 6.3; }
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c = cv.getContext('2d');
    const gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 32, 32);
    this.mesh = new THREE.Points(g, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: lowSpec ? 0.26 : 0.2, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true, color: 0xffffff }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh); this.t = 0;
  }
  // on — идёт ли снег; show — рисовать ли снежинки (в гараже нет)
  update(dt, cam, on, show) {
    this.t += dt;
    this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 1.5);                          // снегопад появляется за ~1–2 с
    this.cover = on ? Math.min(1, this.cover + dt / 7) : Math.max(0, this.cover - dt / 12);   // покров: 7 с нарастает, 12 с тает
    SNOW_U.value = show ? this.cover * 0.92 : 0;
    const vis = show && this.k > 0.02; this.mesh.visible = vis; if (!vis) return;
    this.mesh.material.opacity = 0.9 * this.k;
    const p = this.mesh.geometry.attributes.position.array, F = this.fl, [bx, by, bz] = this.box;
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, fall = 1.6 * dt, n = Math.floor(this.N * this.k);
    for (let i = 0; i < this.N; i++) {
      let x = F[i * 4], y = F[i * 4 + 1] - fall * (0.7 + (i % 5) * 0.12), z = F[i * 4 + 2]; const ph = F[i * 4 + 3];
      if (y < 0) { y += by; x = (Math.random() - 0.5) * bx; z = (Math.random() - 0.5) * bz; }
      x += Math.sin(this.t * 1.3 + ph) * 0.4 * dt + 0.5 * dt; z += Math.cos(this.t * 1.1 + ph) * 0.4 * dt;   // кружится и чуть сносит ветром
      F[i * 4] = x; F[i * 4 + 1] = y; F[i * 4 + 2] = z;
      if (i >= n) { p[i * 3 + 1] = -50; continue; }
      p[i * 3] = cx + ((((x - cx) % bx) + bx * 1.5) % bx) - bx / 2; p[i * 3 + 1] = Math.max(0, cy - 6) + y; p[i * 3 + 2] = cz + ((((z - cz) % bz) + bz * 1.5) % bz) - bz / 2;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

class Rain {
  constructor(scene, audio, lowSpec) {
    this.audio = audio; this.k = 0; this.N = lowSpec ? 700 : 1600; this.box = [70, 32, 70];
    const pos = new Float32Array(this.N * 6), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    this.drops = new Float32Array(this.N * 3);
    for (let i = 0; i < this.N; i++) { this.drops[i * 3] = (Math.random() - 0.5) * this.box[0]; this.drops[i * 3 + 1] = Math.random() * this.box[1]; this.drops[i * 3 + 2] = (Math.random() - 0.5) * this.box[2]; }
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaebdcc, transparent: true, opacity: 0, depthWrite: false }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
    this.snd = null;
  }
  _sound() {
    if (this.snd || !this.audio.ctx) return this.snd;
    const ctx = this.audio.ctx, len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.4;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800;   // мягче, без шипения
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(ctx.destination); src.start();
    this.snd = g; return g;
  }
  update(dt, cam, k, vol) {
    this.k = k;
    const on = k > 0.02; this.mesh.visible = on;
    try { const g = this._sound(); if (g) g.gain.setTargetAtTime(0.022 * k * vol, this.audio.ctx.currentTime, 0.3); } catch (_) { /* без звука */ }
    if (!on) return;
    this.mesh.material.opacity = 0.42 * k;
    const p = this.mesh.geometry.attributes.position.array, D = this.drops, [bx, by, bz] = this.box;
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, fall = 22 * dt, wx = 1.6, n = Math.floor(this.N * k);
    for (let i = 0; i < this.N; i++) {
      let x = D[i * 3], y = D[i * 3 + 1] - fall, z = D[i * 3 + 2];
      if (y < 0) { y += by; x = (Math.random() - 0.5) * bx; z = (Math.random() - 0.5) * bz; }
      D[i * 3] = x; D[i * 3 + 1] = y; D[i * 3 + 2] = z;
      // капли «привязаны» к камере по кругу (камера едет — дождь вокруг неё)
      const X = cx + ((((x - cx) % bx) + bx * 1.5) % bx) - bx / 2, Z = cz + ((((z - cz) % bz) + bz * 1.5) % bz) - bz / 2, Y = Math.max(0, cy - 8) + y;
      const j = i * 6;
      if (i >= n) { p[j] = p[j + 3] = X; p[j + 1] = p[j + 4] = -50; p[j + 2] = p[j + 5] = Z; continue; }
      p[j] = X; p[j + 1] = Y; p[j + 2] = Z; p[j + 3] = X + wx * 0.03; p[j + 4] = Y + 0.75; p[j + 5] = Z;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

// ---------------- Магнитола ----------------
// Станции — синтезатор в реальном времени (своя музыка, без чужих прав):
//  «Кавказ FM» — лезгинка-ритм (доли + барабан) и мелодия в «восточном» ладу;
//  «Ночной Гудермес» — медленный лоу-фай бит с аккордами;  «Трасса 95» — быстрый электро-бит.
// «Мои треки» — свои mp3 с телефона/компа (играют только у тебя, никуда не загружаются).
const RADIO_ST = [['off', 'Выкл'], ['kavkaz', 'Кавказ FM'], ['night', 'Ночной Гудермес'], ['road', 'Трасса 95'], ['mine', 'Мои треки']];
class Radio {
  constructor(audio) { this.audio = audio; this.st = 'off'; this.vol = 0.5; this.next = 0; this.step = 0; this.files = []; this.fileIdx = 0; this.el = null; }
  _bus() {
    if (this.bus || !this.audio.ctx) return this.bus;
    const ctx = this.audio.ctx; this.bus = ctx.createGain(); this.bus.gain.value = 0.5;
    // «динамики в машине»: чуть срезан низ и верх
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 70;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000;
    this.bus.connect(hp); hp.connect(lp); lp.connect(ctx.destination);
    return this.bus;
  }
  set(st) {
    this.st = st; this.step = 0; this.next = this.audio.ctx ? this.audio.ctx.currentTime + 0.1 : 0;
    if (this.el) { this.el.pause(); }
    if (st === 'mine') this._playFile();
  }
  cycle() { const i = RADIO_ST.findIndex((s) => s[0] === this.st); this.set(RADIO_ST[(i + 1) % RADIO_ST.length][0]); return RADIO_ST.find((s) => s[0] === this.st)[1]; }
  addFiles(list) { this.files = Array.from(list).filter((f) => /audio|mp3|ogg|m4a|wav/i.test(f.type + f.name)); this.fileIdx = 0; if (this.st === 'mine') this._playFile(); }
  _playFile() {
    if (!this.files.length) return;
    if (!this.el) { this.el = new Audio(); this.el.addEventListener('ended', () => { this.fileIdx = (this.fileIdx + 1) % this.files.length; this._playFile(); }); }
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(this.files[this.fileIdx]); this.el.src = this.url; this.el.volume = Math.min(1, this.vol); this.el.play().catch(() => {});
  }
  get trackName() { return this.st === 'mine' && this.files.length ? this.files[this.fileIdx].name.replace(/\.[^.]+$/, '') : ''; }
  nextTrack() { if (this.st === 'mine' && this.files.length) { this.fileIdx = (this.fileIdx + 1) % this.files.length; this._playFile(); } }
  // ноты: удар барабана, бас, мелодия
  _drum(t, kind, g0) {
    const ctx = this.audio.ctx, bus = this._bus();
    if (kind === 'k') {   // бочка / доли
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
      g.gain.setValueAtTime(0.9 * g0, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.3);
    } else {              // хлопок/обод: шум
      const len = 0.08, b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const s = ctx.createBufferSource(); s.buffer = b; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = kind === 's' ? 1800 : 6000;
      const g = ctx.createGain(); g.gain.value = (kind === 's' ? 0.6 : 0.18) * g0; s.connect(f); f.connect(g); g.connect(bus); s.start(t);
    }
  }
  _note(t, f, len, type, g0, glide) {
    const ctx = this.audio.ctx, o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(f * glide, t + len * 0.5);
    lp.type = 'lowpass'; lp.frequency.value = type === 'sawtooth' ? 2200 : 4000;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(lp); lp.connect(g); g.connect(this._bus()); o.start(t); o.stop(t + len + 0.05);
  }
  update(vol) {
    this.vol = vol;
    if (this.el) this.el.volume = Math.min(1, vol);
    const ctx = this.audio.ctx; if (!ctx || this.st === 'off' || this.st === 'mine') return;
    const bus = this._bus(); bus.gain.setTargetAtTime(0.42 * vol, ctx.currentTime, 0.1);
    const bpm = this.st === 'kavkaz' ? 132 : this.st === 'night' ? 78 : 124, sp = 60 / bpm / 2;   // восьмые
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.25) {
      const t = this.next, s = this.step % 16, bar = Math.floor(this.step / 16) % 8;
      // лад «хиджаз»: D Eb F# G A Bb C
      const sc = [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 523.25, 587.33];
      if (this.st === 'kavkaz') {
        if ([0, 3, 6, 8, 11, 14].includes(s)) this._drum(t, 'k', s === 0 || s === 8 ? 1 : 0.6);
        if ([4, 12].includes(s)) this._drum(t, 's', 0.9);
        if (s % 2 === 1) this._drum(t, 'h', 0.6);
        if (s % 4 === 0) this._note(t, [73.42, 73.42, 77.78, 73.42, 98, 92.5, 77.78, 73.42][bar] , sp * 3, 'triangle', 0.35);
        const mel = [0, 2, 3, 4, 3, 2, 1, 0, 4, 5, 4, 3, 2, 3, 1, 0];
        if (s % 2 === 0 && bar % 2 === 1) this._note(t, sc[(mel[(s + bar * 3) % 16]) % 8] * 2, sp * 1.6, 'sawtooth', 0.08);
        else if (s % 4 === 0) this._note(t, sc[mel[(s / 2 + bar) % 16] % 8] * 2, sp * 3.5, 'square', 0.05);
      } else if (this.st === 'night') {
        if (s === 0 || s === 10) this._drum(t, 'k', 0.8);
        if (s === 4 || s === 12) this._drum(t, 's', 0.55);
        if (s % 2 === 0) this._drum(t, 'h', 0.35);
        if (s === 0) { const ch = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 207.7, 246.9]][bar % 4]; ch.forEach((f) => this._note(t, f, sp * 15, 'triangle', 0.06)); this._note(t, ch[0] / 2, sp * 7, 'sine', 0.3); }
        if (s === 8) this._note(t, [110, 87.3, 98, 82.4][bar % 4], sp * 7, 'sine', 0.25);
      } else {
        if (s % 4 === 0) this._drum(t, 'k', 1);
        if (s % 8 === 4) this._drum(t, 's', 0.7);
        this._drum(t, 'h', s % 2 ? 0.5 : 0.25);
        const root = [55, 55, 65.4, 49][bar % 4];
        this._note(t, root * (s % 4 === 2 ? 2 : 1), sp * 0.9, 'sawtooth', 0.2);
        if (s % 4 === 3 && bar % 2) this._note(t, root * 8 * [1, 1.5, 1.335, 1.2][(s + bar) % 4], sp * 1.8, 'square', 0.04);
      }
      this.next += sp; this.step++;
    }
  }
}

// ---------------- Мелодичные клаксоны ----------------
// своя мелодия на «дудке»; «Кукарача» — народная (общественное достояние)
const HORN_TYPES = [['std', 'Обычный'], ['train', 'Паровоз']];
const HORN_SEQ = {
  beep3: [[418, 0.1], [0, 0.06], [418, 0.1], [0, 0.06], [418, 0.55]],
  long: [[418, 1.1]],
  tata: [[418, 0.18], [0, 0.08], [520, 0.18], [0, 0.08], [418, 0.18], [0, 0.08], [520, 0.4]],
  cucaracha: [[392, 0.12], [392, 0.12], [392, 0.12], [523.3, 0.36], [659.3, 0.3], [0, 0.08], [392, 0.12], [392, 0.12], [392, 0.12], [523.3, 0.36], [659.3, 0.45]],
  kavkaz: [[587.3, 0.14], [622.3, 0.14], [740, 0.14], [784, 0.3], [740, 0.14], [622.3, 0.14], [587.3, 0.4]],
};
function playHornSeq(audio, type, masterVol) {
  const ctx = audio.ctx; if (!ctx || !HORN_SEQ[type]) return 0;
  let t = ctx.currentTime + 0.01;
  const out = ctx.createGain(); out.gain.value = 0.08 * masterVol; out.connect(ctx.destination);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.connect(out);
  for (const [f, d] of HORN_SEQ[type]) {
    if (f) for (const k of [1, 1.26]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = f * k;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.01); g.gain.setValueAtTime(0.6, t + d - 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(lp); o.start(t); o.stop(t + d + 0.02);
    }
    t += d;
  }
  return t - ctx.currentTime;
}

// ---------------- Наклейки, полосы, крыша, диски ----------------
// Всё строится лучами по поверхности кузова (как ливрея ДПС), поэтому ложится по форме любой машины.
const DECALS = [['none', 'Нет'], ['stripes', 'Гоночные полосы'], ['side', 'Надпись на борту'], ['num', 'Номер 95 на двери'], ['roof', 'Чёрная крыша']];
const DECAL_TEXTS = ['КАВКАЗ', 'ГУДЕРМЕС', 'BPAN', '95 RUS', 'ЛОУ'];
const RIMS = [['stock', 'Заводские'], ['black', 'Чёрные'], ['chrome', 'Хром'], ['gold', 'Золото'], ['white', 'Белые'], ['red', 'Красные']];
const RIM_COL = { black: [0x151515, 0.4, 0.6], chrome: [0xf2f4f6, 1.0, 0.08], gold: [0xd4a63a, 1.0, 0.2], white: [0xf0f0ee, 0.1, 0.35], red: [0xb3201c, 0.3, 0.35] };
const EXHAUSTS = [['stock', 'Заводской'], ['sport', 'Спорт'], ['straight', 'Прямоток']];

// поверхность сверху: сетка лучей вниз в прямоугольнике [x0,x1]×[z0,z1]; ok(hit) — брать ли точку
function topSkin(meshes, x0, x1, z0, z1, nx, step, top, ok, mat, lift = 0.012) {
  const rc = new THREE.Raycaster(), P = [], I = [], UV = [], idx = [];
  const nz = Math.max(2, Math.round((z1 - z0) / step) + 1);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (x1 - x0) * (i / (nx - 1)), z = z0 + (z1 - z0) * (j / (nz - 1));
    rc.set(new THREE.Vector3(x, top, z), new THREE.Vector3(0, -1, 0));
    const h = rc.intersectObjects(meshes, false)[0];
    if (h && ok(h)) { idx.push(P.length / 3); P.push(x, h.point.y + lift, z); UV.push(i / (nx - 1), j / (nz - 1)); }
    else idx.push(-1);
  }
  for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) {
    const a = idx[j * nx + i], b = idx[j * nx + i + 1], c = idx[(j + 1) * nx + i], d = idx[(j + 1) * nx + i + 1];
    if (a < 0 || b < 0 || c < 0 || d < 0) continue;
    const ya = P[a * 3 + 1], yb = P[b * 3 + 1], yc = P[c * 3 + 1], yd = P[d * 3 + 1];
    if (Math.max(ya, yb, yc, yd) - Math.min(ya, yb, yc, yd) > step * 2.5) continue;   // обрыв (край стекла/кузова) — дыра
    I.push(a, c, b, b, c, d);
  }
  if (!I.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
// лента по борту (как у ДПС): лучи сбоку
function sideSkin(meshes, y0, y1, z0, z1, side, mat) {
  const rc = new THREE.Raycaster(), P = [], UV = [], I = []; let n = 0;
  const hitX = (y, z) => { rc.set(new THREE.Vector3(side * 5, y, z), new THREE.Vector3(-side, 0, 0)); const h = rc.intersectObjects(meshes, false)[0]; return h && !(h.object.material && h.object.material.transparent) ? h.point.x : null; };
  for (let z = z0; z <= z1 + 1e-6; z += 0.08) {
    const xa = hitX(y0, z), xb = hitX(y1, z); if (xa == null || xb == null) continue;
    P.push(xa + side * 0.012, y0, z, xb + side * 0.012, y1, z); const u = (z - z0) / (z1 - z0); UV.push(u, 0, u, 1); n++;
  }
  for (let i = 0; i < n - 1; i++) { const a = i * 2; if (side > 0) I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  if (!I.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  if (side > 0) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
  return m;
}
function textTex(text, fg, bg, w = 1024, h = 160, font = 'italic 900 120px Arial, sans-serif') {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } else g.clearRect(0, 0, w, h);
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 6);
  const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
// ---- наклейки «как настоящие»: проекция на треугольники краски кузова (decal) ----
// берём сами треугольники кузова, попавшие в коробку проекции, обрезаем по её краям и чуть приподнимаем над краской:
// наклейка повторяет каждый изгиб, не висит в воздухе и не тонет в кузове. Стёкла, зеркала, ручки — не трогаем (только краска).
function decalProject(meshes, C, U, V, N, su, sv, depth, minDot, mat, lift = 0.006) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  const loc = (p) => { const d = p.clone().sub(C); return [d.dot(U), d.dot(V), d.dot(N), p]; };
  const clip = (poly, k, lim) => {   // обрезка многоугольника по плоскости |coord k| <= lim (обе стороны)
    for (const sgn of [1, -1]) {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length], dp = sgn * p[k] - lim, dq = sgn * q[k] - lim;
        if (dp <= 0) out.push(p);
        if ((dp <= 0) !== (dq <= 0)) { const t = dp / (dp - dq); const m = [0, 0, 0, p[3].clone().lerp(q[3], t)]; for (let j = 0; j < 3; j++) m[j] = p[j] + (q[j] - p[j]) * t; out.push(m); }
      }
      poly = out; if (poly.length < 3) return poly;
    }
    return poly;
  };
  // 1) все подходящие куски кузова в коробке
  const cand = [];
  const r2 = (su * su + sv * sv + depth * depth) * 0.25 + 0.3;
  for (const m of meshes) {
    const g = m.geometry, pos = g.attributes.position; if (!pos) continue;
    const idx = g.index ? g.index.array : null, n = idx ? idx.length : pos.count, M = m.matrixWorld;
    for (let t = 0; t < n; t += 3) {
      const ia = idx ? idx[t] : t, ib = idx ? idx[t + 1] : t + 1, ic = idx ? idx[t + 2] : t + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(M); b.fromBufferAttribute(pos, ib).applyMatrix4(M); c.fromBufferAttribute(pos, ic).applyMatrix4(M);
      const cx = (a.x + b.x + c.x) / 3 - C.x, cy = (a.y + b.y + c.y) / 3 - C.y, cz = (a.z + b.z + c.z) / 3 - C.z;
      if (cx * cx + cy * cy + cz * cz > r2) continue;
      fn.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); const len = fn.length(); if (len < 1e-10) continue; fn.multiplyScalar(1 / len);
      const facing = fn.dot(N);
      if (Math.abs(facing) < minDot) continue;
      let poly = [loc(a.clone()), loc(b.clone()), loc(c.clone())];
      poly = clip(poly, 0, su / 2); if (poly.length < 3) continue;
      poly = clip(poly, 1, sv / 2); if (poly.length < 3) continue;
      poly = clip(poly, 2, depth / 2); if (poly.length < 3) continue;
      let pu = 0, pv = 0, pd = 0; for (const p of poly) { pu += p[0]; pv += p[1]; pd += p[2]; }
      cand.push({ poly, fn: fn.clone(), flip: facing < 0, u: pu / poly.length, v: pv / poly.length, d: pd / poly.length });
    }
  }
  if (!cand.length) return null;
  // 2) только внешний слой: у кузовов бывает 2–3 слоя (обшивка, изнанка, внутренние панели) — наклейка ложится на ближайший к «проектору»
  const cell = Math.max(0.025, Math.min(su, sv) / 24), GW = Math.ceil(su / cell) + 1, GH = Math.ceil(sv / cell) + 1;
  const top = new Float32Array(GW * GH).fill(-1e9);
  const ci = (u, v) => Math.min(GW - 1, Math.max(0, Math.floor((u + su / 2) / cell))) + GW * Math.min(GH - 1, Math.max(0, Math.floor((v + sv / 2) / cell)));
  for (const q of cand) for (const p of q.poly) { const k = ci(p[0], p[1]); if (p[2] > top[k]) top[k] = p[2]; }
  const P = [], UV = [];
  for (const q of cand) {
    if (q.d < top[ci(q.u, q.v)] - 0.045) continue;    // глубже внешнего слоя — изнанка, не трогаем
    const off = q.fn.clone().multiplyScalar(q.flip ? -lift : lift);
    for (let k = 1; k < q.poly.length - 1; k++) {
      const tri = q.flip ? [q.poly[0], q.poly[k + 1], q.poly[k]] : [q.poly[0], q.poly[k], q.poly[k + 1]];
      for (const p of tri) { const w = p[3].clone().add(off); P.push(w.x, w.y, w.z); UV.push(p[0] / su + 0.5, p[1] / sv + 0.5); }
    }
  }
  if (!P.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
// построить наклейку на кузове (body — группа кузова в своей системе координат, машина стоит в начале координат)
// geo: { wheels: [Vector3 центров колёс], wheelR } — по ним ставим наклейки между арками, а не «по габаритам»
function buildDecal(body, st, excl, geo) {
  const all = []; body.traverse((o) => { if (o.isMesh && !excl.has(o) && o.visible && !/^emblem/.test(o.name) && !/^(plate|neon|fx)/i.test(o.name)) all.push(o); });
  const isPaint = (o) => /paint/i.test(o.name) || (o.material && /paint$/i.test(o.material.name || ''));
  const isGlass = (o) => o.material && (o.material.transparent || /glass|window|vidro|steklo/i.test((o.material.name || '') + o.name));
  let meshes = all.filter(isPaint); if (!meshes.length) meshes = all.filter((o) => !isGlass(o) && !/light|lens/i.test((o.material && o.material.name || '') + o.name));
  const box = new THREE.Box3(); meshes.forEach((m) => box.expandByObject(m));
  const W = box.max.x - box.min.x, H = box.max.y - box.min.y;
  const col = new THREE.Color(st.col || '#ffffff'), grp = new THREE.Group(); grp.name = 'decal';
  const mat = (o) => new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.35, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, o));
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const add = (m) => { if (m) grp.add(m); };
  // геометрия машины: оси, арки; линия окон и крыша — лучами по самой краске (кэш на модели)
  const wz = geo && geo.wheels && geo.wheels.length === 4 ? geo.wheels.map((v) => v.z) : null;
  const zF = wz ? Math.max(...wz) : box.max.z - (box.max.z - box.min.z) * 0.2, zR = wz ? Math.min(...wz) : box.min.z + (box.max.z - box.min.z) * 0.2;
  const wR = (geo && geo.wheelR) || 0.33, wy = wz ? geo.wheels[0].y : wR;
  const archTop = wy + wR + 0.06;
  const doorZ = (zF + zR) / 2, doorLen = Math.max(0.8, (zF - zR) - 2 * (wR + 0.14));
  let M = body.userData.decalGeo;
  if (!M) {
    const rc = new THREE.Raycaster(), sides = meshes.map((m) => m.material.side);
    meshes.forEach((m) => { m.material.side = THREE.DoubleSide; });
    const hit = (o, d) => { rc.set(o, d); rc.far = 20; const h = rc.intersectObjects(meshes, false)[0]; return h ? h.point : null; };
    // боковой профиль у середины базы: где краска «на всю ширину» — там дверь; выше — окна
    const ys = [], hx = [];
    for (let y = box.min.y + 0.04; y < box.max.y; y += 0.04) { const p = hit(new THREE.Vector3(box.max.x + 1, y, doorZ), new THREE.Vector3(-1, 0, 0)); ys.push(y); hx.push(p ? p.x : -9); }
    const near = hx.filter((x, i) => ys[i] > archTop - 0.1 && ys[i] < archTop + 0.3).sort((p, q) => p - q);
    const ref = near.length ? near[near.length >> 1] : box.max.x;
    let i0 = 0; ys.forEach((y, i) => { if (Math.abs(y - archTop) < Math.abs(ys[i0] - archTop)) i0 = i; });
    let lo = i0, hi = i0;
    while (hi + 1 < ys.length && hx[hi + 1] > ref - 0.07) hi++;
    while (lo - 1 >= 0 && hx[lo - 1] > ref - 0.07) lo--;
    const bandLo = Math.max(ys[lo], archTop - 0.25), bandHi = Math.max(bandLo + 0.25, ys[hi] - 0.03);
    // крыша: лучи сверху вдоль оси — участок, где краска почти на самом верху
    const top = box.max.y; let rz0 = null, rz1 = null;
    for (let z = box.min.z; z <= box.max.z; z += 0.05) {
      const p = hit(new THREE.Vector3(0, top + 1, z), new THREE.Vector3(0, -1, 0));
      if (p && p.y > top - 0.09) { if (rz0 === null) rz0 = z; rz1 = z; }
    }
    meshes.forEach((m, i) => { m.material.side = sides[i]; });
    M = body.userData.decalGeo = { side: ref, bandLo, bandHi, roofZ: rz0 === null ? doorZ - 0.2 : (rz0 + rz1) / 2, roofL: rz0 === null ? (zF - zR) * 0.5 : Math.max(0.4, rz1 - rz0) };
  }
  const doorY = (M.bandLo + M.bandHi) / 2, doorH = M.bandHi - M.bandLo;
  if (st.type === 'stripes') {
    // две полосы сверху по всей длине: капот → крыша → багажник (только верхний слой краски)
    const sx0 = Math.min(0.22, W * 0.12), Lp = box.max.z - box.min.z;
    for (const sx of [-1, 1]) add(decalProject(meshes, new THREE.Vector3(sx * sx0, box.max.y + 0.05, (box.min.z + box.max.z) / 2), X, Z, Y, 0.2, Lp + 0.3, H * 2.4, 0.4, mat()));
  } else if (st.type === 'roof') {
    add(decalProject(meshes, new THREE.Vector3(0, box.max.y, M.roofZ), X, Z, Y, W * 0.74, M.roofL * 0.92, 0.3, 0.6,
      new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.25, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  } else if (st.type === 'side') {
    const tex = textTex(st.text || 'КАВКАЗ', '#ffffff', null);
    const len = doorLen * 0.92, h = Math.min(len * 160 / 1024, doorH * 0.7), l2 = h * 1024 / 160;
    for (const sx of [-1, 1]) add(decalProject(meshes, new THREE.Vector3(sx * (M.side + 0.05), doorY, doorZ), sx > 0 ? Z.clone().negate() : Z, Y, new THREE.Vector3(sx, 0, 0), Math.min(len, l2), h, 0.5, 0.5, mat({ map: tex, transparent: true, alphaTest: 0.3 })));
  } else if (st.type === 'num') {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(128, 128, 120, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111'; g.font = '900 150px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('95', 128, 138);
    const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
    const d = Math.min(0.55, doorH * 0.75, doorLen * 0.35);
    const z = doorZ + doorLen * 0.22;    // на передней двери
    for (const sx of [-1, 1]) add(decalProject(meshes, new THREE.Vector3(sx * (M.side + 0.05), doorY, z), sx > 0 ? Z.clone().negate() : Z, Y, new THREE.Vector3(sx, 0, 0), d, d, 0.5, 0.5,
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
  }
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  return grp;
}
// диски: перекрасить всё «светлое» в колёсах (шина тёмная — остаётся)
function paintRims(wheelRoots, kind) {
  for (const root of wheelRoots) root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach((m, i) => {
      if (!m.userData.rimOrig) m.userData.rimOrig = { c: m.color ? m.color.getHex() : 0, me: m.metalness, ro: m.roughness };
      const og = m.userData.rimOrig, lum = new THREE.Color(og.c).getHSL({}).l;
      if (lum < 0.16 && !m.map) return;   // резина
      if (kind === 'stock' || !RIM_COL[kind]) { if (m.color) m.color.setHex(og.c); m.metalness = og.me; m.roughness = og.ro; return; }
      const [c, me, ro] = RIM_COL[kind]; if (m.color) m.color.setHex(c); m.metalness = me; m.roughness = ro; void i;
    });
  });
}

// ---------------- Звук машин трафика ----------------
// 3 «голоса» на ближайшие машины: гул мотора (пила + меандр через фильтр) и шорох шин; громкость — по расстоянию
class TrafficAudio {
  constructor(audio) { this.audio = audio; this.v = null; this.t = 0; }
  _init() {
    if (this.v || !this.audio.ctx) return this.v;
    const ctx = this.audio.ctx, len = ctx.sampleRate, nb = ctx.createBuffer(1, len, ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.v = [0, 1, 2].map(() => {
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square';
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
      const n = ctx.createBufferSource(); n.buffer = nb; n.loop = true; const nbp = ctx.createBiquadFilter(); nbp.type = 'bandpass'; nbp.frequency.value = 700; nbp.Q.value = 0.6;
      const g = ctx.createGain(), gn = ctx.createGain(), g2 = ctx.createGain(); g.gain.value = 0; gn.gain.value = 0; g2.gain.value = 0.5;
      o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(ctx.destination);
      n.connect(nbp); nbp.connect(gn); gn.connect(ctx.destination);
      o1.start(); o2.start(); n.start(Math.random());
      return { o1, o2, lp, g, gn, car: null, ph: Math.random() * 6 };
    });
    return this.v;
  }
  update(dt, cars, px, pz, vol, on) {
    let V; try { V = this._init(); } catch (_) { return; } if (!V) return;
    const ctx = this.audio.ctx, now = ctx.currentTime;
    this.t -= dt;
    if (this.t <= 0) {   // 4 раза в секунду — кто ближе
      this.t = 0.25;
      const near = on ? cars.filter((c) => !c.dps || c.mode !== 'chase').map((c) => [c, Math.hypot(c.x - px, c.z - pz)]).filter((q) => q[1] < 45).sort((a, b) => a[1] - b[1]).slice(0, 3).map((q) => q[0]) : [];
      V.forEach((v, i) => { v.car = near[i] || null; });
    }
    for (const v of V) {
      const c = v.car;
      if (!c) { v.g.gain.setTargetAtTime(0, now, 0.2); v.gn.gain.setTargetAtTime(0, now, 0.2); continue; }
      const d = Math.hypot(c.x - px, c.z - pz), k = Math.pow(Math.max(0, 1 - d / 45), 2), sp = c.v;
      const big = c.obj && c.obj.userData.big;   // грузовые/«Спринтер» — басовитее
      const f = (big ? 30 : 38) + sp * (big ? 3 : 4.2) + Math.sin(v.ph += dt * 1.3) * 1.5;   // обороты: холостые → разгон
      v.o1.frequency.setTargetAtTime(f, now, 0.08); v.o2.frequency.setTargetAtTime(f * 0.5, now, 0.08);
      v.lp.frequency.setTargetAtTime(220 + sp * 45, now, 0.1);
      v.g.gain.setTargetAtTime(0.05 * k * vol * (0.55 + Math.min(1, sp / 12) * 0.45), now, 0.1);
      v.gn.gain.setTargetAtTime(0.03 * k * vol * Math.min(1, sp / 10), now, 0.1);
    }
  }
}

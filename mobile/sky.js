// ===================================================== Небо: день / вечер / ночь, плывущие облака
// Купол неба (градиент + солнце/луна + звёзды) — шейдер на сфере вокруг камеры.
// Облака — слой на высоте ~300 м над картой: две текстуры шума, сдвигаются ветром, по краям тают.
// Переключение времени суток плавное: свет, туман, отражения, фонари, фары.

const SKY_MODES = [['day', 'День'], ['evening', 'Вечер'], ['night', 'Ночь']];
const SKY_PRESETS = {
  day: {
    top: '#3f78c4', hor: '#b9d2ea', bot: '#d9d3c4', fog: '#cfd9e3', sunEl: 52, sunAz: 40, sunCol: '#fff0d6', sunI: 1.5,
    hemiSky: '#cfe0ff', hemiGnd: '#4a4338', hemiI: 0.7, exp: 1.0, cloud: '#ffffff', cloudShade: '#aab4c2', cloudA: 0.95, stars: 0, disc: '#fff6dc', night: 0, env: 1.0,
  },
  evening: {
    top: '#2d3f73', hor: '#f0915a', bot: '#7b5a52', fog: '#c98d6e', sunEl: 6, sunAz: 250, sunCol: '#ff9a52', sunI: 1.1,
    hemiSky: '#ffb488', hemiGnd: '#3a2a2a', hemiI: 0.5, exp: 0.95, cloud: '#ffb08a', cloudShade: '#6c4a5e', cloudA: 0.9, stars: 0.15, disc: '#ffb070', night: 0.45, env: 0.6,
  },
  night: {   // ночью город не в кромешной тьме: небесная подсветка ярче
    top: '#050a1a', hor: '#1b2540', bot: '#0c0f16', fog: '#141b2c', sunEl: 40, sunAz: 120, sunCol: '#9fb4ff', sunI: 0.25,
    hemiSky: '#56679a', hemiGnd: '#1a1712', hemiI: 0.55, exp: 1.0, cloud: '#3a4258', cloudShade: '#141824', cloudA: 0.7, stars: 1, disc: '#e8eeff', night: 1, env: 0.18,
  },
};

function cloudNoiseTex() {
  // плиточный шум (суммы синусов с целыми частотами — бесшовно) → мягкие кучевые пятна
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), img = g.createImageData(S, S);
  const waves = [];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const f = 1 + Math.floor(rnd() * (i < 8 ? 4 : 12));
    waves.push([f * (rnd() < 0.5 ? 1 : -1), Math.floor(rnd() * 9) - 4 + (i % 3), rnd() * 6.28, 1 / (1 + f * 0.7)]);
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0, n = 0;
    for (const [fx, fy, ph, a] of waves) { v += Math.sin(((x * fx + y * fy) / S) * Math.PI * 2 + ph) * a; n += a; }
    v = v / n;
    const c = Math.max(0, Math.min(1, (v + 0.05) * 2.6));
    const i = (y * S + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(c * 255);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

class Sky {
  constructor(scene, renderer, sun, hemi) {
    this.scene = scene; this.renderer = renderer; this.sun = sun; this.hemi = hemi;
    this.mode = 'day'; this.k = 1; this.from = null; this.time = 0;
    // ВАЖНО: и цель, и текущее — уже в виде THREE.Color (строки цветов здесь давали NaN → всё чёрное)
    this.to = this._resolve(SKY_PRESETS.day);
    this.cur = this._resolve(SKY_PRESETS.day);
    // купол
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, bot: { value: new THREE.Color() },
        sunDir: { value: new THREE.Vector3(0, 1, 0) }, disc: { value: new THREE.Color() }, stars: { value: 0 }, night: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        uniform vec3 top, hor, bot, disc; uniform vec3 sunDir; uniform float stars, night; varying vec3 vDir;
        float hash(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        void main(){
          vec3 d = normalize(vDir); float h = d.y;
          vec3 c = h > 0.0 ? mix(hor, top, pow(clamp(h,0.0,1.0), 0.55)) : mix(hor, bot, clamp(-h*4.0,0.0,1.0));
          float sd = max(dot(d, normalize(sunDir)), 0.0);
          c += disc * (pow(sd, 900.0) * (night > 0.5 ? 1.2 : 4.0) + pow(sd, 12.0) * 0.25 * (1.0 - night));
          if (stars > 0.0 && h > 0.02) { vec3 q = floor(d * 380.0); float s = hash(q); c += vec3(step(0.9975, s) * stars * (0.6 + 0.4 * hash(q + 3.1))); }
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -3;
    this.dome.onBeforeRender = (r, s, cam) => {
      const R = cam.far * 0.97; this.dome.position.copy(cam.position); this.dome.scale.setScalar(R);
      this.dome.updateMatrixWorld(); this.dome.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, this.dome.matrixWorld);
    };
    scene.add(this.dome);
    // облака: плоскость над картой, мировые координаты → текстура, сдвиг ветром
    const tex = cloudNoiseTex();
    this.clouds = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      uniforms: { map: { value: tex }, wind: { value: new THREE.Vector2() }, col: { value: new THREE.Color() }, shade: { value: new THREE.Color() }, alpha: { value: 1 }, center: { value: new THREE.Vector2() }, radius: { value: 1 } },
      vertexShader: 'varying vec2 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform sampler2D map; uniform vec2 wind, center; uniform vec3 col, shade; uniform float alpha, radius; varying vec2 vW;
        void main(){
          vec2 p = (vW + wind) / 900.0;
          float a = texture2D(map, p).a, b = texture2D(map, p * 2.3 + vec2(0.37, 0.71) + wind / 4000.0).a;
          float d = smoothstep(0.35, 0.75, a * 0.7 + b * 0.45);
          float edge = 1.0 - smoothstep(radius * 0.55, radius, length(vW - center));
          vec3 c = mix(shade, col, clamp(a * 1.2 - b * 0.3 + 0.2, 0.0, 1.0));
          gl_FragColor = vec4(c, d * alpha * edge);
        }`,
    }));
    this.clouds.rotation.x = -Math.PI / 2; this.clouds.frustumCulled = false; this.clouds.renderOrder = -2;
    scene.add(this.clouds);
    this.wind = new THREE.Vector2(); this.windVel = new THREE.Vector2(7, 3);    // м/с — облака именно летят
    // отражения для каждого времени суток (иначе ночью машины блестят как днём)
    this.envs = {};
    this.apply(1);
  }
  _resolve(p) {
    const C = (h) => new THREE.Color(h);
    return { top: C(p.top), hor: C(p.hor), bot: C(p.bot), fog: C(p.fog), sunCol: C(p.sunCol), hemiSky: C(p.hemiSky), hemiGnd: C(p.hemiGnd), cloud: C(p.cloud), cloudShade: C(p.cloudShade), disc: C(p.disc),
      sunEl: p.sunEl, sunAz: p.sunAz, sunI: p.sunI, hemiI: p.hemiI, exp: p.exp, cloudA: p.cloudA, stars: p.stars, night: p.night, env: p.env };
  }
  envFor(mode, makeEnv) { if (!this.envs[mode]) this.envs[mode] = makeEnv(SKY_PRESETS[mode]); return this.envs[mode]; }
  set(mode, instant) {
    if (!SKY_PRESETS[mode]) return;
    this.mode = mode; this.from = Object.assign({}, this.cur, { top: this.cur.top.clone(), hor: this.cur.hor.clone(), bot: this.cur.bot.clone(), fog: this.cur.fog.clone(), sunCol: this.cur.sunCol.clone(), hemiSky: this.cur.hemiSky.clone(), hemiGnd: this.cur.hemiGnd.clone(), cloud: this.cur.cloud.clone(), cloudShade: this.cur.cloudShade.clone(), disc: this.cur.disc.clone() });
    this.to = this._resolve(SKY_PRESETS[mode]); this.k = instant ? 1 : 0;
    if (instant) this.apply(1);
  }
  apply(k) {
    const f = this.from || this.to, t = this.to, c = this.cur, L = (a, b) => a + (b - a) * k;
    for (const key of ['top', 'hor', 'bot', 'fog', 'sunCol', 'hemiSky', 'hemiGnd', 'cloud', 'cloudShade', 'disc']) {
      c[key].copy(f[key]).lerp(t[key], k);
      if (!isFinite(c[key].r + c[key].g + c[key].b)) c[key].copy(t[key]);       // страховка от «чёрного экрана»
    }
    for (const key of ['sunEl', 'sunAz', 'sunI', 'hemiI', 'exp', 'cloudA', 'stars', 'night', 'env']) { c[key] = L(f[key], t[key]); if (!isFinite(c[key])) c[key] = t[key]; }
    // дождь: небо и облака серые и плотные, солнце почти пропадает
    const r = this.rain || 0;
    if (r > 0.001) {
      const gk = 1 - 0.78 * c.night, grey = new THREE.Color(0x7f8792).multiplyScalar(gk), dark = new THREE.Color(0x5a616b).multiplyScalar(gk);
      c.top.lerp(dark, r * 0.85); c.hor.lerp(grey, r * 0.85); c.fog.lerp(grey, r * 0.8);
      c.cloud.lerp(grey, r); c.cloudShade.lerp(dark.clone().multiplyScalar(0.7), r); c.cloudA = c.cloudA + (1 - c.cloudA) * r;
      c.sunI *= 1 - 0.72 * r; c.hemiI *= 1 - 0.15 * r; c.stars *= 1 - r; c.exp *= 1 - 0.08 * r;
    }
    // город ночью: тёплое зарево у горизонта (натриевые фонари), светлее земля — как на ночных фото Грозного
    const cg = (this.cityGlow || 0) * c.night;
    if (cg > 0.001) {
      c.hor.lerp(new THREE.Color('#7a4526'), 0.6 * cg); c.bot.lerp(new THREE.Color('#3e2b22'), 0.5 * cg); c.fog.lerp(new THREE.Color('#47301f'), 0.6 * cg);
      c.hemiGnd.lerp(new THREE.Color('#8a5326'), 0.8 * cg); c.hemiSky.lerp(new THREE.Color('#8f7766'), 0.4 * cg); c.hemiI += 0.28 * cg; c.exp += 0.12 * cg;
      c.cloud.lerp(new THREE.Color('#6a4a3a'), 0.5 * cg);
    }
    const u = this.dome.material.uniforms;
    u.top.value.copy(c.top); u.hor.value.copy(c.hor); u.bot.value.copy(c.bot); u.disc.value.copy(c.disc); u.stars.value = c.stars; u.night.value = c.night;
    const el = (c.sunEl * Math.PI) / 180, az = (c.sunAz * Math.PI) / 180;
    this.sunDir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    u.sunDir.value.copy(this.sunDir);
    this.sun.color.copy(c.sunCol); this.sun.intensity = c.sunI;
    this.hemi.color.copy(c.hemiSky); this.hemi.groundColor.copy(c.hemiGnd); this.hemi.intensity = c.hemiI;
    this.scene.fog.color.copy(c.fog); this.scene.background = c.hor.clone();
    this.renderer.toneMappingExposure = c.exp;
    const cu = this.clouds.material.uniforms; cu.col.value.copy(c.cloud); cu.shade.value.copy(c.cloudShade); cu.alpha.value = c.cloudA;
  }
  // смещение солнца от цели (для теней), м
  sunOffset(out) { const d = this.sunDir || new THREE.Vector3(0.4, 0.8, 0.45); return out.copy(d).multiplyScalar(80); }
  update(dt, cam) {
    this.time += dt;
    const rt = this.rainT || 0, rn = this.rain || 0, rch = Math.abs(rt - rn) > 0.001;
    if (rch) this.rain = rn + Math.sign(rt - rn) * Math.min(Math.abs(rt - rn), dt / 3);   // дождь начинается/кончается за ~3 с
    if (this.k < 1 || rch) { if (this.k < 1) this.k = Math.min(1, this.k + dt / 2.5); this.apply(this.k * this.k * (3 - 2 * this.k)); }
    this.wind.addScaledVector(this.windVel, dt);
    const cu = this.clouds.material.uniforms, R = Math.max(400, cam.far * 1.6);
    this.clouds.position.set(cam.position.x, Math.min(320, cam.far * 0.5), cam.position.z); this.clouds.scale.set(R * 2, R * 2, 1);
    cu.wind.value.copy(this.wind); cu.center.value.set(cam.position.x, cam.position.z); cu.radius.value = R;
  }
  setCityGlow(v) { if (v !== this.cityGlow) { this.cityGlow = v; this.apply(Math.min(1, this.k == null ? 1 : this.k)); } }
  get night() { return this.cur.night; }
}

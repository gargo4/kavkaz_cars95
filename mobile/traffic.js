// ===================================================== Трафик: машины ездят по полосам Гудермеса
// Лёгкие модели (assets/traffic). Каждая машина — «велосипедная» модель: скорость + курс, рулит к точке
// впереди (pure pursuit) с ограничением радиуса поворота, поэтому повороты плавные, без телепортов.
// На перекрёстке строится дуга (кривая Безье) на новую полосу; разворот — полукругом посреди дороги.
// ДПС: если ты гонишь мимо или врезался в неё — включает мигалки, разворачивается и едет за тобой
// (по дорогам: кратчайший путь по перекрёсткам, вблизи — прямо к тебе).

const TRAFFIC_MODELS = [
  { id: 'niva', url: 'assets/traffic/niva.glb', w: 3 },
  { id: 'volga', url: 'assets/traffic/volga.glb', w: 2 },
  { id: 'changan', url: 'assets/traffic/changan.glb', w: 2 },
  { id: 'moskvich', url: 'assets/traffic/moskvich.glb', w: 2 },
  { id: 'sprinter', url: 'assets/traffic/sprinter.glb', w: 1 },
  { id: 'gelik', url: 'assets/traffic/gelik.glb', w: 1 },
  { id: 's63', url: 'assets/traffic/s63.glb', w: 1 },
  { id: 'camry', url: 'assets/traffic/camry.glb', w: 1, nc: true },   // CC BY-NC — только бесплатная версия
];
// ДПС: Шкода (лицензия CC-BY-NC — только в бесплатной версии) + мигалка
const DPS_MODEL = { id: 'skoda', url: 'assets/traffic/skoda.glb', nc: true };
const SIREN_URL = 'assets/traffic/siren.glb';
const TRAFFIC_PAINT = [0xf2f2f0, 0x111214, 0xb8bcc2, 0x7a1e1e, 0x23324a, 0x3b4a3a, 0xd8d2c0, 0x5a5f66];

// ---- ливрея ДПС: синяя полоса по борту, надпись «ДПС», мигалка на крыше. Возвращает { lights: [красный, синий] }.
// car — модель (без колёс-узлов, перед +Z, земля y=0), siren — модель мигалки (длинной осью вдоль Z)
function dpsLivery(car, siren) {
  car.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(car), H = box.max.y, L = box.max.z - box.min.z;
  const meshes = []; car.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const rc = new THREE.Raycaster();
  const hitX = (y, z, side) => {
    rc.set(new THREE.Vector3(side * 5, y, z), new THREE.Vector3(-side, 0, 0)); const h = rc.intersectObjects(meshes, false)[0];
    return h ? h.point.x : null;
  };
  const inv = new THREE.Matrix4().copy(car.matrixWorld).invert();
  // лента, повторяющая борт: в каждой точке по длине ищем поверхность кузова лучом
  const band = (y0, y1, z0, z1, side, mat) => {
    const P = [], UV = [], I = []; let n = 0; const v = new THREE.Vector3();
    for (let z = z0; z <= z1 + 1e-6; z += 0.1) {
      const xa = hitX(y0, z, side), xb = hitX(y1, z, side); if (xa == null || xb == null) continue;
      v.set(xa + side * 0.012, y0, z).applyMatrix4(inv); P.push(v.x, v.y, v.z);
      v.set(xb + side * 0.012, y1, z).applyMatrix4(inv); P.push(v.x, v.y, v.z);
      const u = (z - z0) / (z1 - z0); UV.push(u, 0, u, 1); n++;
    }
    for (let i = 0; i < n - 1; i++) { const a = i * 2; if (side > 0) I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); car.add(m); return m;
  };
  const blue = new THREE.MeshStandardMaterial({ color: 0x1d4fb8, roughness: 0.4, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 });
  const txt = (() => {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d');
    g.fillStyle = '#1d4fb8'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#fff'; g.font = '900 96px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ДПС', 256, 68);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return t;
  })();
  // полоса — по дверям под линией окон, надпись «ДПС» — на передней двери под полосой (не залезает на стекло)
  const zA = box.min.z + L * 0.12, zB = box.max.z - L * 0.1, yS = H * 0.5;
  for (const side of [-1, 1]) {
    band(yS, yS + 0.12, zA, zB, side, blue);
    const tm = new THREE.MeshStandardMaterial({ map: txt, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3 });
    const m = band(yS - 0.27, yS - 0.03, box.min.z + L * 0.52, box.min.z + L * 0.7, side, tm);
    if (side > 0) { const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }   // слева текст не зеркальный
  }
  // мигалка на крыше
  const zR = box.min.z + L * 0.45;
  rc.set(new THREE.Vector3(0, H + 3, zR), new THREE.Vector3(0, -1, 0));
  const top = rc.intersectObjects(meshes, false)[0]; const ty = top ? top.point.y : H;
  const holder = new THREE.Group(); car.add(holder);
  const place = (o, x, y, z) => { o.position.copy(new THREE.Vector3(x, y, z).applyMatrix4(inv)); holder.add(o); };
  const sirenAt = new THREE.Vector3(0, ty - 0.01, zR).applyMatrix4(inv);
  const addSiren = (sr) => {      // мигалку можно поставить и позже (модель грузится отдельно)
    sr.rotation.y = Math.PI / 2;
    sr.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.3, metalness: 0.4 }); o.castShadow = true; } });
    sr.position.copy(sirenAt); holder.add(sr);
  };
  if (siren) addSiren(siren);
  const lens = (col, x) => {
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.15, roughness: 0.2, transparent: true, opacity: 0.9 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.2), mat); place(m, x, ty + 0.09, zR); return m;
  };
  return { lights: [lens(0xff2020, 0.3), lens(0x2050ff, -0.3)], addSiren };
}
// мигание: on — режим работы; t — время. Красный/синий по очереди, двойными вспышками
function dpsFlash(lights, on, t) {
  const ph = (t * 6) % 4, a = on && (ph < 0.6 || (ph > 1 && ph < 1.6)), b = on && ((ph > 2 && ph < 2.6) || (ph > 3 && ph < 3.6));
  lights[0].material.emissiveIntensity = a ? 6 : 0.15; lights[1].material.emissiveIntensity = b ? 6 : 0.15;
}

// свадебная машина: ленты с капота на крышу, банты, шарики у зеркал
function decorateWedding(car) {
  car.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(car), W = b.max.x - b.min.x, H = b.max.y - b.min.y;
  const pink = new THREE.MeshStandardMaterial({ color: 0xff9ac8, roughness: 0.5 }), white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const zF = b.max.z - 0.15, yF = b.min.y + H * 0.62, zR = b.min.z + (b.max.z - b.min.z) * 0.55, yR = b.max.y + 0.02;
  for (const sx of [-1, 1]) {
    const a = new THREE.Vector3(sx * W * 0.32, yF, zF), c = new THREE.Vector3(0, yR, zR), len = a.distanceTo(c);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, len), sx > 0 ? pink : white);
    rib.position.copy(a).add(c).multiplyScalar(0.5); rib.lookAt(c); car.add(rib);
    for (let k = 0; k < 3; k++) {   // шарики
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), k % 2 ? white : pink);
      bl.position.set(sx * (W / 2 + 0.05), yF + 0.75 + k * 0.12, b.min.z + (b.max.z - b.min.z) * 0.62 + (k - 1) * 0.18); car.add(bl);
    }
  }
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 14), pink); bow.position.set(0, yR + 0.12, zR); car.add(bow);
  const bow2 = bow.clone(); bow2.rotation.y = Math.PI / 2; car.add(bow2);
}

// воздушные шары на нитках: каждый — точка с «подъёмной силой», нитка держит её у машины (верле-физика)
class Balloons {
  constructor(scene) {
    this.scene = scene; this.list = []; this.N = 64;
    const geo = new THREE.SphereGeometry(0.24, 12, 9); geo.scale(1, 1.18, 1);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.05 }), this.N);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 3).fill(1), 3);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = true; scene.add(this.mesh);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.N * 6), 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xf0f0f0, transparent: true, opacity: 0.8 }));
    this.lines.frustumCulled = false; scene.add(this.lines);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(1, 1, 1); this._a = new THREE.Vector3();
  }
  // привязать к машине: n шаров, точки крепления — у зеркал и на багажнике
  attach(car, n, colors) {
    // габариты в системе машины: временно ставим её в начало координат
    const o = car.obj, sp0 = o.position.clone(), sr0 = o.rotation.clone();
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.updateMatrixWorld(true);
    const b = new THREE.Box3(); o.traverse((m) => { if (m.isMesh && !m.userData.fx) b.expandByObject(m); });
    const W = b.max.x - b.min.x, L = b.max.z - b.min.z, H = b.max.y - b.min.y;
    o.position.copy(sp0); o.rotation.copy(sr0); o.updateMatrixWorld(true);
    const spots = [[W / 2 - 0.05, b.min.y + H * 0.66, b.min.z + L * 0.66], [-(W / 2 - 0.05), b.min.y + H * 0.66, b.min.z + L * 0.66], [W / 2 - 0.2, b.min.y + H * 0.6, b.min.z + 0.25], [-(W / 2 - 0.2), b.min.y + H * 0.6, b.min.z + 0.25]];
    for (let i = 0; i < n && this.list.length < this.N; i++) {
      const sp = spots[i % spots.length], loc = new THREE.Vector3(sp[0], sp[1], sp[2]);
      const w = loc.clone().applyMatrix4(o.matrixWorld), len = 1.1 + Math.random() * 0.7;
      const p = w.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, len, (Math.random() - 0.5) * 0.4));
      const k = this.list.length, col = new THREE.Color(colors[i % colors.length]); this.mesh.setColorAt(k, col);
      this.list.push({ car, loc, p, pp: p.clone(), len, ph: Math.random() * 6, col });
    }
    this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.list = []; this.mesh.count = 0; this.lines.geometry.setDrawRange(0, 0); }
  update(dt, t) {
    // машина уехала/убрана со сцены — её шарики тоже убираем (раньше они оставались висеть в воздухе)
    const alive = this.list.filter((B) => B.car && B.car.obj && B.car.obj.parent);
    if (alive.length !== this.list.length) { this.list = alive; alive.forEach((B, i) => this.mesh.setColorAt(i, B.col)); this.mesh.instanceColor.needsUpdate = true; this.lines.geometry.setDrawRange(0, alive.length * 2); }
    const a = this._a, P = this.lines.geometry.attributes.position.array, dt2 = Math.min(dt, 0.033) ** 2;
    this.list.forEach((B, i) => {
      B.car.obj.updateMatrixWorld(); a.copy(B.loc).applyMatrix4(B.car.obj.matrixWorld);
      const vx = (B.p.x - B.pp.x) * 0.965, vy = (B.p.y - B.pp.y) * 0.965, vz = (B.p.z - B.pp.z) * 0.965;
      B.pp.copy(B.p);
      // вверх (гелий) + лёгкий ветер
      B.p.x += vx + Math.sin(t * 1.3 + B.ph) * 0.6 * dt2; B.p.y += vy + 6 * dt2; B.p.z += vz + Math.cos(t * 1.1 + B.ph) * 0.6 * dt2;
      const dx = B.p.x - a.x, dy = B.p.y - a.y, dz = B.p.z - a.z, d = Math.hypot(dx, dy, dz);
      if (d > B.len) { const k = B.len / d; B.p.set(a.x + dx * k, a.y + dy * k, a.z + dz * k); }
      if (B.p.y < a.y - 0.2) B.p.y = a.y - 0.2;
      this._m.compose(B.p, this._q, this._s); this.mesh.setMatrixAt(i, this._m);
      const j = i * 6; P[j] = a.x; P[j + 1] = a.y; P[j + 2] = a.z; P[j + 3] = B.p.x; P[j + 4] = B.p.y - 0.26; P[j + 5] = B.p.z;
    });
    this.mesh.count = this.list.length; this.mesh.instanceMatrix.needsUpdate = true;
    this.lines.geometry.setDrawRange(0, this.list.length * 2); this.lines.geometry.attributes.position.needsUpdate = true;
  }
}

// ---- фирменный значок Kavkaz Cars: круг с буквой «K» вместо заводских эмблем (на все машины, спереди и сзади) ----
// [y спереди, z спереди, y сзади, z сзади, диаметр] — в координатах модели (центр по x = 0)
const EMBLEMS = {
  c_bumer: [0.62, 2.3141, 0.78, -2.3924, 0.1],
  c_camry70: [0.66, 2.377, 0.98, -2.4621, 0.13],
  c_changan: [0.86, 2.4423, 1.18, -2.3747, 0.13],
  c_gelik: [0.9, 2.1774, 1.1, -2.437, 0.2],
  c_niva: [0.71, 1.7128, 0.96, -1.8987, 0.1],
  c_prado: [0.96, 2.3144, 1.23, -2.3997, 0.15],
  c_priora: [0.61, 2.0578, 0.86, -2.1475, 0.13],
  c_rangerover: [0.98, 2.168, 0.9, -2.566, 0.11],
  c_s63: [0.62, 2.4651, 0.87, -2.5133, 0.15],
  c_skoda_dps: [0.76, 2.1231, 0.99, -2.3444, 0.1],
  c_vaz2107: [0.72, 1.7926, 0.83, -2.2868, 0.08],
  hq_camry: [0.66, 2.43, 0.98, -2.4098, 0.13],
  hq_changan: [0.86, 2.4265, 1.18, -2.3898, 0.13],
  hq_gelik: [0.9, 2.2578, 1.1, -2.356, 0.2],
  hq_s63: [0.62, 2.5208, 0.87, -2.4576, 0.15],
  t_camry: [0.66, 2.4277, 0.98, -2.4097, 0.13],
  t_changan: [0.86, 2.4301, 1.18, -2.3875, 0.13],
  t_gelik: [0.9, 2.2589, 1.1, -2.3555, 0.2],
  t_moskvich: [0.7, 2.0961, 0.8, -2.154, 0.08],
  t_niva: [0.71, 1.77, 0.96, -1.8347, 0.1],
  t_s63: [0.62, 2.5207, 0.87, -2.4576, 0.15],
  t_skoda: [0.76, 2.2449, 0.99, -2.2224, 0.1],
  t_sprinter: [0.9, 2.93, 1.1, -2.9536, 0.22],
  t_volga: [0.72, 2.3635, 0.85, -2.3197, 0.1]
};
let _embMat = null;
function emblemMaterial() {
  if (_embMat) return _embMat;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const met = (r0, r1) => { const gr = g.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#f4f6f8'); gr.addColorStop(0.45, '#9aa3ab'); gr.addColorStop(0.55, '#e6e9ec'); gr.addColorStop(1, '#6d757c'); g.fillStyle = gr; g.beginPath(); g.arc(128, 128, r0, 0, Math.PI * 2); g.arc(128, 128, r1, 0, Math.PI * 2, true); g.fill(); };
  g.fillStyle = '#0d1014'; g.beginPath(); g.arc(128, 128, 126, 0, Math.PI * 2); g.fill();
  met(126, 108); met(100, 96);                                         // внешнее кольцо и тонкий внутренний кант
  const gr = g.createLinearGradient(0, 40, 0, 216); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#a7afb6'); gr.addColorStop(1, '#eef1f3');
  g.fillStyle = gr; g.font = 'bold 150px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('K', 130, 136);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
  _embMat = new THREE.MeshStandardMaterial({ map: t, metalness: 0.55, roughness: 0.28, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  _embMat.name = 'emblem';
  return _embMat;
}
const _embGeo = {};
function addEmblems(root, key) {
  const e = EMBLEMS[key]; if (!root || !e || root.getObjectByName('emblem_f')) return;
  const d = e[4], geo = _embGeo[d] || (_embGeo[d] = new THREE.CircleGeometry(d / 2, 28));
  const f = new THREE.Mesh(geo, emblemMaterial()); f.name = 'emblem_f'; f.position.set(0, e[0], e[1]); root.add(f);
  const r = new THREE.Mesh(geo, emblemMaterial()); r.name = 'emblem_r'; r.position.set(0, e[2], e[3]); r.rotation.y = Math.PI; root.add(r);
  if (key.indexOf('c_') === 0) wheelEmblems(root);
}
// значок «K» и на центральных колпачках колёс (там тоже были заводские логотипы): луч снаружи к центру колеса
function wheelEmblems(root) {
  root.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(), geo = _embGeo.w || (_embGeo.w = new THREE.CircleGeometry(0.038, 20)), c = new THREE.Vector3(), b = new THREE.Box3();
  for (const nm of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) {
    const w = root.getObjectByName(nm); if (!w) continue;
    b.setFromObject(w); b.getCenter(c); const side = c.x >= 0 ? 1 : -1;
    const meshes = []; w.traverse((o) => { if (o.isMesh) meshes.push(o); });
    rc.set(new THREE.Vector3(c.x + side * 1.5, c.y, c.z), new THREE.Vector3(-side, 0, 0));
    const h = rc.intersectObjects(meshes, false)[0]; if (!h) continue;
    const m = new THREE.Mesh(geo, emblemMaterial()); m.name = 'emblem_w';
    const p = h.point.clone(); p.x += side * 0.004; w.worldToLocal(p); m.position.copy(p);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0));
    const wq = new THREE.Quaternion(); w.getWorldQuaternion(wq); m.quaternion.copy(wq.invert().multiply(q));
    w.add(m);
  }
}

// ---- склейка машины трафика в несколько мешей (главная оптимизация для телефонов) ----
// модель приходит из 30–75 отдельных деталей = 30–75 «вызовов отрисовки» на каждую машину (×2 с тенями).
// Склеиваем: краска (одна, чтобы перекрашивать), стёкла (одна), всё остальное (одна, цвет деталей — в цвете вершин),
// каждое колесо — отдельно (крутится). Было ~50 вызовов на машину, стало ~8. Картинка почти та же.
const _avgCol = new Map();
function texAvgColor(tex) {
  if (!tex || !tex.image) return null;
  if (_avgCol.has(tex.image)) return _avgCol.get(tex.image);
  let c = null;
  try { const cv = document.createElement('canvas'); cv.width = cv.height = 4; const g = cv.getContext('2d'); g.drawImage(tex.image, 0, 0, 4, 4); const d = g.getImageData(0, 0, 4, 4).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < 64; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; } c = new THREE.Color(r / 16 / 255, gg / 16 / 255, b / 16 / 255).convertSRGBToLinear(); } catch (_) { c = null; }
  _avgCol.set(tex.image, c); return c;
}
let _mergeMats = null;
function mergeMats() {
  if (_mergeMats) return _mergeMats;
  _mergeMats = {
    rest: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, metalness: 0.4, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }),
  };
  return _mergeMats;
}
function mergeCar(root) {
  if (!root || root.userData.merged) return; root.userData.merged = true;
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4();
  const groups = new Map();   // key -> {space, list:[{mesh, col}]}
  const take = (space, key, mesh, col, mat) => { const k = space.uuid + '|' + key; if (!groups.has(k)) groups.set(k, { space, key, mat, list: [] }); groups.get(k).list.push({ mesh, col }); };
  const wheelOf = (o) => { for (let p = o; p && p !== root; p = p.parent) if (/^wheel_/.test(p.name)) return p; return null; };
  const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const m = o.material; if (!m || Array.isArray(m) || o.userData.fx || /^emblem/.test(o.name) || m.name === 'emblem') continue;
    if ((m.transparent && m.map) || m.polygonOffset || (m.map && m.map.isCanvasTexture)) continue;   // наклейки, ливрея ДПС — оставляем как есть
    if (o.isSkinnedMesh || o.isInstancedMesh) continue;
    if (wheelOf(o)) continue;   // колёса не трогаем: у шин/дисков свои текстуры (иначе колёса белели)
    const space = root;
    const col = (m.color ? m.color.clone() : new THREE.Color(1, 1, 1)); const tc = m.map ? texAvgColor(m.map) : null; if (tc) col.multiply(tc); else if (m.map) col.multiplyScalar(0.35);   // текстуру не прочитали — лучше тёмное, чем белое
    if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.3 && !m.map) col.lerp(m.emissive, 0.5);
    if (m.name === 'paint' && space === root) take(space, 'paint', o, null, m);
    else if (m.transparent || m.opacity < 0.95) take(space, 'glass', o, col, null);
    else take(space, 'rest', o, col, null);
  }
  const M = new THREE.Matrix4(), NM = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const { space, key, mat, list } of groups.values()) {
    if (list.length < 2 && key !== 'rest') continue;   // одна деталь — склеивать нечего
    inv.copy(space.matrixWorld).invert();
    let nv = 0, ni = 0; for (const { mesh } of list) { const g = mesh.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = key === 'paint' ? null : new Float32Array(nv * 3), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    for (const { mesh, col } of list) {
      const g = mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal, vc = g.attributes.color;
      M.multiplyMatrices(inv, mesh.matrixWorld); NM.getNormalMatrix(M);
      const vk = vc && vc.normalized ? (vc.array instanceof Uint8Array ? 1 / 255 : vc.array instanceof Uint16Array ? 1 / 65535 : 1) : 1;   // r128 не нормализует сам
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(M); P[(vo + i) * 3] = v.x; P[(vo + i) * 3 + 1] = v.y; P[(vo + i) * 3 + 2] = v.z;
        if (nor) { v.fromBufferAttribute(nor, i).applyMatrix3(NM).normalize(); N[(vo + i) * 3] = v.x; N[(vo + i) * 3 + 1] = v.y; N[(vo + i) * 3 + 2] = v.z; }
        if (C) { let r = col.r, gg = col.g, b = col.b; if (vc) { r *= vc.getX(i) * vk; gg *= vc.getY(i) * vk; b *= vc.getZ(i) * vk; } C[(vo + i) * 3] = r; C[(vo + i) * 3 + 1] = gg; C[(vo + i) * 3 + 2] = b; }
      }
      if (g.index) { const ia = g.index.array; for (let k = 0; k < ia.length; k++) I[io + k] = ia[k] + vo; io += ia.length; }
      else { for (let k = 0; k < pos.count; k++) I[io + k] = vo + k; io += pos.count; }
      vo += pos.count;
      mesh.parent.remove(mesh);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    g.computeBoundingSphere();
    const mm = mat || mergeMats()[key];
    const out = new THREE.Mesh(g, mm); out.name = key === 'paint' ? 'paint_merged' : key + '_merged'; out.castShadow = key !== 'glass'; out.receiveShadow = false; space.add(out);
  }
}

class Traffic {
  constructor(scene, loadGlb) {
    this.scene = scene; this.loadGlb = loadGlb;
    this.cars = []; this.lanes = null; this.level = 0; this.dps = true; this.templates = null; this.loading = null;
    this.paid = typeof PAID_BUILD !== 'undefined' && PAID_BUILD;
    this.onEvent = null; this.convoyCars = []; this.t = 0; this.chaseLost = 0; this.wanted = 0; this.cd = {}; this.reinfT = 0; this.playerDps = false; this.caughtT = 0;
  }
  // уровень: 0 — выкл, 1 — мало, 2 — много
  configure(level, dps, isTouch) { this.level = level; this.dps = dps; this.max = level === 0 ? 0 : (level === 1 ? 6 : 12) + (isTouch ? 0 : 4); }
  setMap(map) { this.clear(); this.map = map; this.lanes = map && map.lanes ? map.lanes : null; this.graph = null; this.tl = map ? map.tl : null; this.redFlag = -1; }
  clear() { this.cars.forEach((c) => this.scene.remove(c.obj)); this.cars = []; }
  _free(c) {   // обычную машину трафика — в пул, остальные просто убираем
    this.scene.remove(c.obj);
    const id = c.obj.userData.tpl; if (!id || c.dps || c.lead || c.convoy) return;
    const pl = (this._pool || (this._pool = {}))[id] || (this._pool[id] = []);
    if (pl.length < 6) { c.obj.visible = true; pl.push(c.obj); }
  }
  get chasing() { return this.cars.some((c) => c.mode === 'chase'); }
  get chasers() { return this.cars.filter((c) => c.mode === 'chase'); }
  // ближайшая погоня (для звука сирены ДПС)
  nearestChaser(x, z) { let d = Infinity; for (const c of this.cars) if (c.mode === 'chase') d = Math.min(d, Math.hypot(c.x - x, c.z - z)); return d; }
  _load() {
    if (this.loading) return this.loading;
    const list = TRAFFIC_MODELS.filter((m) => !(this.paid && m.nc)); const useDps = !(this.paid && DPS_MODEL.nc);
    this.loading = Promise.all([...list.map((m) => this.loadGlb(m.url)), useDps ? this.loadGlb(DPS_MODEL.url) : null, useDps ? this.loadGlb(SIREN_URL) : null])
      .then((res) => {
        this.templates = list.map((m, i) => ({ m, obj: res[i] })).filter((t) => t.obj);
        this.templates.forEach((t) => { addEmblems(t.obj, 't_' + t.m.id); this._prep(t.obj); });
        const dps = res[list.length], siren = res[list.length + 1];
        if (dps) {
          dps.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'paint') { o.material = o.material.clone(); o.material.color.set(0xf6f6f4); } });
          addEmblems(dps, 't_skoda'); dpsLivery(dps, siren); this._prep(dps); this.dpsTpl = dps;   // ливрея — до фар (иначе луч фар попал бы в габариты)
        }
      });
    return this.loading;
  }
  // качественные модели для свадебной колонны (грузятся только для кортежа)
  loadHQ() {
    if (this.hqOK === false) return Promise.resolve();   // слабая графика: в кортеже обычные (лёгкие) модели
    if (this.hqLoading) return this.hqLoading;
    const ids = ['changan', 'gelik', 's63', 'camry'].filter((id) => !(this.paid && id === 'camry'));
    const URL_HQ = { changan: 'assets/traffic/hq/changan.glb', gelik: 'assets/traffic/hq/gelik.glb', s63: 'assets/traffic/hq/s63.glb', camry: 'assets/traffic/hq/camry.glb' };   // качественные, −¼ полигонов от оригинала
    this.hqLoading = Promise.all(ids.map((id) => this.loadGlb(URL_HQ[id]))).then((res) => {
      this.hq = ids.map((id, i) => ({ m: { id }, obj: res[i] })).filter((t) => t.obj);
      this.hq.forEach((t) => { addEmblems(t.obj, 'hq_' + t.m.id); this._prep(t.obj); }); if (typeof ENGINE !== 'undefined') ENGINE.PERF.mark('кортеж: подготовка моделей');
    });
    return this.hqLoading;
  }
  _tpl(id) { return (this.hqOK !== false && this.hq && this.hq.find((t) => t.m.id === id)) || (this.templates && this.templates.find((t) => t.m.id === id)) || this.templates[0]; }
  _prep(obj) {
    if (this.merge !== false) mergeCar(obj);
    // тень отбрасывают только крупные детали (кузов, стёкла): мелочь в тени не видна, а рисуется второй раз
    obj.traverse((o) => { if (o.isMesh) { const g = o.geometry, tri = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0); o.castShadow = tri >= 1500; o.receiveShadow = false; if (o.material) o.material.side = THREE.DoubleSide; } });
    this._addLamps(obj);
  }
  // фары и фонари: светящиеся пятна на машине + пятно света на асфальте впереди (ночью). Копии машин делят геометрию.
  _lampMats() {
    if (this.lampMat) return;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const tex = new THREE.CanvasTexture(cv);
    const base = { map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false };
    this.lampMat = new THREE.MeshBasicMaterial(Object.assign({ vertexColors: true }, base));
    this.beamMat = new THREE.MeshBasicMaterial(Object.assign({ color: 0xffe6b8, opacity: 0.55 }, base));
    this.lampMat.visible = this.beamMat.visible = false;
    this.hazMat = new THREE.MeshBasicMaterial(Object.assign({ color: 0xffa21a }, base));      // аварийка (видна и днём)
    this.strbMat = new THREE.MeshBasicMaterial(Object.assign({ color: 0xff2a20 }, base));     // стробоскопы: красный
    this.strbMatB = new THREE.MeshBasicMaterial(Object.assign({ color: 0x2a5cff }, base));    // и синий
  }
  _addLamps(obj) {
    this._lampMats();
    obj.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj), W = b.max.x - b.min.x, H = b.max.y - b.min.y;
    const P = [], C = [], UV = [];
    const quad = (x, y, z, w, h, dir, col) => {   // смотрит вдоль ±z
      const c = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
      for (const [a, bb] of c) { P.push(x + a * w / 2 * dir, y + bb * h / 2, z); C.push(...col); UV.push((a + 1) / 2, (bb + 1) / 2); }
    };
    const yF = b.min.y + H * 0.42, yR = b.min.y + H * 0.5, xs = W / 2 - 0.32;
    for (const sx of [-1, 1]) {
      quad(sx * xs, yF, b.max.z + 0.04, 0.7, 0.45, 1, [1, 0.95, 0.82]);       // фары
      quad(sx * xs, yR, b.min.z - 0.04, 0.5, 0.32, -1, [1, 0.12, 0.06]);    // задние фонари
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); lg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    const lamps = new THREE.Mesh(lg, this.lampMat); lamps.userData.fx = true; lamps.castShadow = false; lamps.renderOrder = 2; obj.add(lamps);
    // аварийка: 4 угла; стробы: 2 точки в решётке — по умолчанию скрыты, машина включает сама
    const mkQ = (list, mat, name) => {
      const P2 = [], U2 = [];
      for (const [x, y, z, w, h, dir] of list) { for (const [aa, bb] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { P2.push(x + aa * w / 2 * dir, y + bb * h / 2, z); U2.push((aa + 1) / 2, (bb + 1) / 2); } }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2));
      const m2 = new THREE.Mesh(g2, mat); m2.name = name; m2.visible = false; m2.userData.fx = true; m2.renderOrder = 3; obj.add(m2);
    };
    const xc = W / 2 - 0.1;
    mkQ([[xc, yF, b.max.z + 0.05, 0.5, 0.4, 1], [-xc, yF, b.max.z + 0.05, 0.5, 0.4, 1], [xc, yR, b.min.z - 0.05, 0.5, 0.4, -1], [-xc, yR, b.min.z - 0.05, 0.5, 0.4, -1]], this.hazMat, 'haz');
    // красно-синие вспышки: в решётке и под лобовым стеклом (как у свадебных машин)
    const yW = b.min.y + H * 0.7, zW = b.min.z + (b.max.z - b.min.z) * 0.66;
    mkQ([[0.38, yF - 0.06, b.max.z + 0.06, 0.6, 0.5, 1], [0.32, yW, zW + 0.02, 0.5, 0.18, 1], [0.38, yR + 0.1, b.min.z - 0.06, 0.55, 0.4, -1]], this.strbMat, 'strb');
    mkQ([[-0.38, yF - 0.06, b.max.z + 0.06, 0.6, 0.5, 1], [-0.32, yW, zW + 0.02, 0.5, 0.18, 1], [-0.38, yR + 0.1, b.min.z - 0.06, 0.55, 0.4, -1]], this.strbMatB, 'strbB');
    const bg = new THREE.PlaneGeometry(4.2, 13); bg.rotateX(-Math.PI / 2); bg.translate(0, 0.14, b.max.z + 6.2);
    const beam = new THREE.Mesh(bg, this.beamMat); beam.userData.fx = true; beam.castShadow = false; obj.add(beam);
  }
  // ночь: включить фары у всего трафика
  setNight(n) {
    if (!this.lampMat) return;
    const on = n > 0.25; this.lampMat.visible = this.beamMat.visible = on;
    this.lampMat.opacity = Math.min(1, n * 1.3); this.beamMat.opacity = 0.5 * n;
  }
  // ---------------- геометрия полос ----------------
  _pt(li, dir, lane, t) {
    const r = this.lanes[li], off = r.offs[lane % r.offs.length];
    return r.ns ? [r.c - dir * off, t] : [t, r.c + dir * off];
  }
  _head(li, dir) { const r = this.lanes[li]; return r.ns ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2); }
  _proj(li, x, z) { return this.lanes[li].ns ? z : x; }
  _maxOff(li) { const o = this.lanes[li].offs; return o[o.length - 1]; }
  // ближайшая полоса к точке (после погони — вернуться в поток)
  _snap(c) {
    let best = null, bd = 1e9;
    this.lanes.forEach((r, li) => {
      const t = r.ns ? c.z : c.x; if (t < r.a + 4 || t > r.b - 4) return;
      const d = Math.abs((r.ns ? c.x : c.z) - r.c); if (d < bd) { bd = d; best = li; }
    });
    if (best == null) return false;
    const r = this.lanes[best], fx = Math.sin(c.h), fz = Math.cos(c.h);
    c.li = best; c.dir = (r.ns ? fz : fx) >= 0 ? 1 : -1; c.lane = 0; c.t = this._proj(best, c.x, c.z); c.mode = 'lane'; c.wps = null; c.done = new Set();
    return true;
  }
  _spawnPos(px, pz) {
    const L = this.lanes;
    for (let k = 0; k < 20; k++) {
      const li = Math.floor(Math.random() * L.length), r = L[li];
      if (r.b - r.a < 40) continue;
      const t = r.a + 10 + Math.random() * (r.b - r.a - 20), x = r.ns ? r.c : t, z = r.ns ? t : r.c, d = Math.hypot(x - px, z - pz);
      if (d < 70 || d > 260 || this.cars.some((o) => Math.hypot(o.x - x, o.z - z) < ((o.lead || o.follow) ? 70 : 18))) continue;
      return { li, t, dir: Math.random() < 0.5 ? 1 : -1 };
    }
    return null;
  }
  _add(px, pz) {
    const sp = this._spawnPos(px, pz); if (!sp) return;
    const wantDps = this.dps && this.dpsTpl && !this.cars.some((c) => c.dps) && Math.random() < 0.5;
    let obj, dps = false, lights = null;
    if (wantDps) {
      obj = this.dpsTpl.clone(true); dps = true;
      // огни мигалки — свои материалы у каждой копии
      lights = []; obj.traverse((o) => { if (o.isMesh && o.geometry.type === 'BoxGeometry' && o.material.transparent) { o.material = o.material.clone(); lights.push(o); } });
      lights.sort((a, b) => b.position.x - a.position.x); if (lights.length < 2) lights = null;
    } else {
      let tot = 0; this.templates.forEach((t) => { tot += t.m.w; }); let r = Math.random() * tot, tp = this.templates[0];
      for (const t of this.templates) { r -= t.m.w; if (r <= 0) { tp = t; break; } }
      // пул: уехавшие машины не выбрасываем, а перекрашиваем и выпускаем снова (без клонирования и сборки мусора)
      const pl = (this._pool || (this._pool = {}))[tp.m.id];
      if (pl && pl.length) obj = pl.pop();
      else { obj = tp.obj.clone(true); obj.userData.tpl = tp.m.id; obj.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'paint') o.material = o.material.clone(); }); }
      obj.userData.big = tp.m.id === 'sprinter';
      const col = TRAFFIC_PAINT[Math.floor(Math.random() * TRAFFIC_PAINT.length)];
      obj.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'paint') o.material.color.setHex(col); });
    }
    const lane = Math.floor(Math.random() * this.lanes[sp.li].offs.length);
    const [x, z] = this._pt(sp.li, sp.dir, lane, sp.t);
    const c = { obj, dps, lights, li: sp.li, t: sp.t, dir: sp.dir, lane, x, z, h: this._head(sp.li, sp.dir), v: 8, vmax: dps ? 12 : 8 + Math.random() * 6,
      mode: 'lane', wps: null, wait: 0, done: new Set() };
    obj.position.set(x, 0, z); obj.rotation.set(0, c.h, 0);
    this.scene.add(obj); this.cars.push(c);
  }
  // ---------------- манёвры ----------------
  _bez(p0, p1, p2, n) { const out = []; for (let i = 1; i <= n; i++) { const s = i / n, a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, d = s * s; out.push([a * p0[0] + b * p1[0] + d * p2[0], a * p0[1] + b * p1[1] + d * p2[1]]); } return out; }
  _planTurn(c, cr) {
    const r = this.lanes[c.li], o = this.lanes[cr.o], opts = [];
    if ((c.dir > 0 ? r.b - cr.t : cr.t - r.a) > 30) opts.push(['s', 0.5]);
    for (const d2 of [1, -1]) if ((d2 > 0 ? o.b - r.c : r.c - o.a) > 30) opts.push([d2, 0.25]);
    if (!opts.length) return;
    let tot = 0; opts.forEach((p) => { tot += p[1]; }); let rr = Math.random() * tot, pick = opts[0];
    for (const p of opts) { rr -= p[1]; if (rr <= 0) { pick = p; break; } }
    if (pick[0] === 's') return;
    const d2 = pick[0], f1 = r.ns ? [0, c.dir] : [c.dir, 0], f2 = o.ns ? [0, d2] : [d2, 0];
    const right = f1[0] * f2[1] - f1[1] * f2[0] < 0;                 // правый поворот — во внешний ряд
    const ln2 = right ? o.offs.length - 1 : 0;
    const R1 = 5 + this._maxOff(cr.o), R2 = 5 + this._maxOff(c.li);
    const E = this._pt(c.li, c.dir, c.lane, cr.t - c.dir * R1), X = this._pt(cr.o, d2, ln2, r.c + d2 * R2);
    const Q = r.ns ? [E[0], X[1]] : [X[0], E[1]];
    c.wps = [E, ...this._bez(E, Q, X, 10), this._pt(cr.o, d2, ln2, r.c + d2 * (R2 + 6))];
    c.next = { li: cr.o, dir: d2, lane: ln2 }; c.mode = 'turn';
  }
  _planUturn(c) {
    const r = this.lanes[c.li], t0 = c.t + c.dir * 2;
    const A = this._pt(c.li, c.dir, c.lane, t0), lane2 = r.offs.length - 1, B = this._pt(c.li, -c.dir, lane2, t0);
    const w = Math.hypot(B[0] - A[0], B[1] - A[1]), fx = r.ns ? 0 : c.dir, fz = r.ns ? c.dir : 0, fwd = Math.max(3.5, w * 0.6);
    const P1 = [A[0] + fx * fwd * 1.3, A[1] + fz * fwd * 1.3], P2 = [B[0] + fx * fwd * 1.3, B[1] + fz * fwd * 1.3];
    const M = [(P1[0] + P2[0]) / 2, (P1[1] + P2[1]) / 2];
    c.wps = [A, ...this._bez(A, P1, M, 5), ...this._bez(M, P2, B, 5), this._pt(c.li, -c.dir, lane2, t0 - c.dir * 8)];
    c.next = { li: c.li, dir: -c.dir, lane: lane2 }; c.mode = 'uturn';
  }
  _endManeuver(c) {
    c.li = c.next.li; c.dir = c.next.dir; c.lane = c.next.lane; c.t = this._proj(c.li, c.x, c.z); c.wps = null; c.mode = 'lane'; c.done = new Set();
  }
  // ---------------- граф дорог для погони ----------------
  _buildGraph() {
    const nodes = [], key = new Map(), adj = [];
    const id = (x, z) => { const k = Math.round(x) + ',' + Math.round(z); if (!key.has(k)) { key.set(k, nodes.length); nodes.push([x, z]); adj.push([]); } return key.get(k); };
    this.lanes.forEach((L) => {
      const pts = [L.a, ...L.cross.map((q) => q.t), L.b].map((t) => (L.ns ? id(L.c, t) : id(t, L.c)));
      for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1]; if (a === b) continue; const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); adj[a].push([b, d]); adj[b].push([a, d]); }
    });
    this.graph = { nodes, adj };
  }
  _nearNode(x, z) { let bi = 0, bd = 1e18; this.graph.nodes.forEach((n, i) => { const d = (n[0] - x) ** 2 + (n[1] - z) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; }
  _route(x, z, tx, tz) {
    if (!this.graph) this._buildGraph();
    const { nodes, adj } = this.graph, s = this._nearNode(x, z), g = this._nearNode(tx, tz);
    const dist = new Float64Array(nodes.length).fill(Infinity), prev = new Int32Array(nodes.length).fill(-1), seen = new Uint8Array(nodes.length);
    dist[s] = 0;
    for (;;) {   // Дейкстра (узлов немного — без кучи)
      let u = -1, bd = Infinity; for (let i = 0; i < nodes.length; i++) if (!seen[i] && dist[i] < bd) { bd = dist[i]; u = i; }
      if (u < 0 || u === g) break; seen[u] = 1;
      for (const [v, w] of adj[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
    }
    const path = []; for (let u = g; u >= 0; u = prev[u]) { path.push(nodes[u]); if (u === s) break; }
    return path.reverse();
  }
  _startChase(c) {
    if (c.mode === 'chase') return;
    const first = !this.chasing;
    c.mode = 'chase'; c.wps = null; c.routeT = 0; c.keep = true; this.chaseLost = 0;
    if (first && this.onEvent) this.onEvent('chase');
  }
  // нарушение на глазах у ДПС: растёт розыск (1–3 звезды), ближайшая ДПС гонится
  violation(kind, pts, veh) {
    if (this.playerDps || this.escort) return;   // в кортеже ДПС не придирается
    const cd = this.cd[kind] || 0; if (this.t - cd < 4) return; this.cd[kind] = this.t;
    let near = null, nd = 1e9;
    for (const c of this.cars) if (c.dps && c.mode !== 'cool') { const d = Math.hypot(c.x - veh.x, c.z - veh.z); if (d < nd) { nd = d; near = c; } }
    if (!this.chasing && (!near || nd > 90)) return;
    this.wanted = Math.min(3, Math.max(1, this.wanted + pts));
    if (near && near.mode !== 'chase') this._startChase(near);
    if (this.onEvent) this.onEvent('v_' + kind);
  }
  _endAll(why) {
    for (const c of this.cars) if (c.mode === 'chase') { c.mode = 'cool'; c.coolT = 3; c.wps = null; c.keep = false; }
    const w = this.wanted; this.wanted = 0; this.chaseLost = 0; this.caughtT = 0;
    if (this.onEvent) this.onEvent(why, w);
  }
  // подкрепление: ещё одна ДПС выезжает с дальней улицы
  _spawnChaser(px, pz) {
    if (!this.dpsTpl) return;
    const sp = this._spawnPos(px, pz); if (!sp) return;
    const obj = this.dpsTpl.clone(true);
    const lights = []; obj.traverse((o) => { if (o.isMesh && o.geometry.type === 'BoxGeometry' && o.material.transparent) { o.material = o.material.clone(); lights.push(o); } });
    lights.sort((a, b) => b.position.x - a.position.x);
    const [x, z] = this._pt(sp.li, sp.dir, 0, sp.t);
    const c = { obj, dps: true, extra: true, lights: lights.length >= 2 ? lights : null, li: sp.li, t: sp.t, dir: sp.dir, lane: 0, x, z, h: this._head(sp.li, sp.dir), v: 10, vmax: 12, mode: 'lane', wps: null, wait: 0, done: new Set() };
    obj.position.set(x, 0, z); obj.rotation.y = c.h; this.scene.add(obj); this.cars.push(c);
    this._startChase(c);
  }
  // задание «Уйти от ДПС»: погоня сразу, без нарушения
  missionChase(veh, stars) {
    this.playerDps = false; this.escort = false; this.wanted = stars; this.chaseLost = 0; this.caughtT = 0;
    for (let k = 0; k < stars; k++) this._spawnChaser(veh.x, veh.z);
    if (this.onEvent) this.onEvent('chase');
    return this.chasing;
  }
  // ---------- лидер колонны (покатушки, свадебный кортеж) ----------
  // маршрут: через несколько случайных далёких перекрёстков, по правой полосе, углы срезаны
  leaderRoute(x, z, legs = 4) {
    if (!this.graph) this._buildGraph();
    const nodes = this.graph.nodes; let pts = [], cx = x, cz = z; this._rtFail = 0;
    for (let k = 0; k < legs; k++) {
      let tgt = null;
      for (let a = 0; a < 30; a++) { const n = nodes[Math.floor(Math.random() * nodes.length)]; const d = Math.hypot(n[0] - cx, n[1] - cz); if (d > 220 && d < 520) { tgt = n; break; } }
      if (!tgt) continue;
      const seg = this._route(cx, cz, tgt[0], tgt[1]);
      const s0 = nodes[this._nearNode(cx, cz)];
      if (seg.length < 2 || seg[0] !== s0) { k--; if (++this._rtFail > 40) break; continue; }   // недостижимо (другой берег железки) — другая цель
      if (pts.length) seg.shift(); pts = pts.concat(seg); [cx, cz] = tgt;
    }
    // без «шпилек» (туда-обратно к одному перекрёстку) — иначе колонна разворачивается посреди дороги
    for (let again = true; again;) {
      again = false;
      for (let i = 1; i + 1 < pts.length; i++) if (Math.hypot(pts[i - 1][0] - pts[i + 1][0], pts[i - 1][1] - pts[i + 1][1]) < 1) { pts.splice(i, 2); again = true; break; }
    }
    const laneOff = (A, B) => {
      for (const L of this.lanes) {
        const on = L.ns ? Math.abs(A[0] - L.c) < 0.6 && Math.abs(B[0] - L.c) < 0.6 : Math.abs(A[1] - L.c) < 0.6 && Math.abs(B[1] - L.c) < 0.6;
        if (on) return L.offs[L.offs.length - 1] * (L.offs.length > 1 ? 0.75 : 1);
      }
      return 2.3;
    };
    // отрезки: направление, «вправо», смещение полосы
    const seg = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const A = pts[i], B = pts[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 1) continue;
      const dx = (B[0] - A[0]) / L, dz = (B[1] - A[1]) / L; seg.push({ A, B, L, dx, dz, rx: -dz, rz: dx, o: laneOff(A, B) });
    }
    if (!seg.length) return [];
    // повороты на перекрёстках — дугой по своим полосам (кривая Безье через точку пересечения полос), а не по газону
    const turns = [];
    for (let i = 1; i < seg.length; i++) {
      const s1 = seg[i - 1], s2 = seg[i], N = s1.B, dot = s1.dx * s2.dx + s1.dz * s2.dz;
      if (dot > 0.95) { turns.push({ E: [N[0] + s1.rx * s1.o, N[1] + s1.rz * s1.o], X: [N[0] + s2.rx * s2.o, N[1] + s2.rz * s2.o], arc: [] }); continue; }
      const cut = Math.min(9, s1.L * 0.45, s2.L * 0.45);
      const E = [N[0] - s1.dx * cut + s1.rx * s1.o, N[1] - s1.dz * cut + s1.rz * s1.o], X = [N[0] + s2.dx * cut + s2.rx * s2.o, N[1] + s2.dz * cut + s2.rz * s2.o];
      const Q = [N[0] + s1.rx * s1.o + s2.rx * s2.o, N[1] + s1.rz * s1.o + s2.rz * s2.o];
      turns.push({ E, X, arc: this._bez(E, Q, X, 8) });
    }
    const out = [];
    const fill = (P0, P1) => { const L = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), n = Math.max(1, Math.round(L / 7)); for (let k = 1; k <= n; k++) out.push([P0[0] + (P1[0] - P0[0]) * k / n, P0[1] + (P1[1] - P0[1]) * k / n]); };
    let cur = [seg[0].A[0] + seg[0].rx * seg[0].o, seg[0].A[1] + seg[0].rz * seg[0].o]; out.push(cur);
    for (let i = 0; i < seg.length; i++) {
      const t = turns[i];
      if (t) { fill(cur, t.E); out.push(...t.arc); cur = t.arc.length ? t.X : t.E; }
      else { const S = seg[i]; fill(cur, [S.B[0] + S.rx * S.o, S.B[1] + S.rz * S.o]); }
    }
    return out;
  }
  // поставить лидера: id модели трафика, цвет, украшение
  spawnLeader(route, modelId, color, wedding) {
    const tp = this.templates && this._tpl(modelId); if (!tp || route.length < 3) return null;
    const obj = tp.obj.clone(true);
    obj.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'paint') { o.material = o.material.clone(); o.material.color.setHex(color); } });
    if (wedding) decorateWedding(obj);
    const [x, z] = route[0], h = Math.atan2(route[1][0] - x, route[1][1] - z);
    const c = { obj, lead: true, keep: true, li: -1, t: 0, dir: 1, lane: 0, x, z, h, v: 0, vmax: wedding ? 9 : 12, mode: 'lead', wps: route.slice(1), wait: 0, done: new Set(), total: route.length };
    obj.position.set(x, 0, z); obj.rotation.y = h; this.scene.add(obj); this.cars.push(c);
    c.trail = [[x, z]]; c.convoy = [c]; c.wed = !!wedding;
    if (wedding) this._weddingConvoy(c, route);
    // марка над лидером, чтобы не потерять
    const mk = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 4), new THREE.MeshBasicMaterial({ color: wedding ? 0xff7ab8 : 0x1fe08a, toneMapped: false }));
    mk.rotation.x = Math.PI; mk.position.y = 3.4; obj.add(mk); c.marker = mk;
    return c;
  }
  // свадебная колонна: за машиной невесты 3–5 машин разных марок, у всех шарики
  _weddingConvoy(lead, route) {
    if (!this.balloons) this.balloons = new Balloons(this.scene);
    this.balloons.clear();
    const ids = ['changan', 'gelik', 's63', 'camry'].filter((id) => this.templates.some((t) => t.m.id === id));
    const cols = [0x111214, 0x111214, 0xf2f2f0, 0xf2f2f0, 0x1c1c22, 0xb8bcc2];
    const n = 3 + Math.floor(Math.random() * 3);
    // ставим машины назад по маршруту (сзади лидера, по 11 м)
    const back = [[lead.x, lead.z]]; const dx0 = route[1][0] - route[0][0], dz0 = route[1][1] - route[0][1], L0 = Math.hypot(dx0, dz0) || 1;
    for (let k = 1; k <= n; k++) back.push([lead.x - dx0 / L0 * 11 * k, lead.z - dz0 / L0 * 11 * k]);
    // след лидера сразу «продлён» назад, чтобы машины колонны знали, куда ехать
    lead.trail = back.slice().reverse(); lead.trailLen = [];
    for (let k = 1; k <= n; k++) {
      const id = ids[Math.floor(Math.random() * ids.length)] || 'changan', tp = this._tpl(id);
      const obj = tp.obj.clone(true), col = cols[Math.floor(Math.random() * cols.length)];
      obj.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'paint') { o.material = o.material.clone(); o.material.color.setHex(col); } });
      const [x, z] = back[k];
      const f = { obj, follow: lead, slot: k, keep: true, li: -1, t: 0, dir: 1, lane: 0, x, z, h: lead.h, v: 0, vmax: 15, mode: 'follow', wps: null, wait: 0, done: new Set() };
      obj.position.set(x, 0, z); obj.rotation.y = lead.h; this.scene.add(obj); this.cars.push(f); lead.convoy.push(f);
    }
    lead.tail = lead.convoy[lead.convoy.length - 1];
    lead.dpsJoinT = this.dpsTpl && Math.random() < 0.55 ? 6 + Math.random() * 25 : null;   // шанс, что ДПС вступит в кортеж
    const pal = [[0xff9ac8, 0xffffff, 0xffd1e6], [0xffffff, 0xd4a63a, 0xffffff], [0xff4f8b, 0xffffff, 0xff9ac8], [0x8fd3ff, 0xffffff, 0xffd1e6]];
    lead.convoy.forEach((c, i) => this.balloons.attach(c, i === 0 ? 4 : 2 + Math.floor(Math.random() * 3), pal[Math.floor(Math.random() * pal.length)]));
  }
  // ДПС встаёт впереди кортежа (сопровождение) и едет с мигалками
  _routeAhead(lead, D) {   // точка маршрута лидера в D м впереди него
    let px = lead.x, pz = lead.z, acc = 0;
    for (const w of lead.wps) { const sl = Math.hypot(w[0] - px, w[1] - pz); if (acc + sl >= D) { const k = (D - acc) / (sl || 1); return [px + (w[0] - px) * k, pz + (w[1] - pz) * k]; } acc += sl; px = w[0]; pz = w[1]; }
    return [px, pz];
  }
  _dpsJoin(lead) {
    if (!this.dpsTpl || !lead.convoy || lead.wps.length < 8) return;
    const [x, z] = this._routeAhead(lead, 30), [x2, z2] = this._routeAhead(lead, 36);
    const obj = this.dpsTpl.clone(true);
    const lights = []; obj.traverse((o) => { if (o.isMesh && o.geometry.type === 'BoxGeometry' && o.material.transparent) { o.material = o.material.clone(); lights.push(o); } });
    lights.sort((a, b) => b.position.x - a.position.x);
    const h = Math.atan2(x2 - x, z2 - z);
    const f = { obj, dps: true, escort: true, follow: lead, keep: true, li: -1, t: 0, dir: 1, lane: 0, x, z, h, v: lead.v, vmax: 18, mode: 'escort', wps: null, wait: 0, done: new Set(), lights: lights.length >= 2 ? lights : null };
    obj.position.set(x, 0, z); obj.rotation.y = h; this.scene.add(obj); this.cars.push(f); lead.convoy.push(f); lead.escortCar = f;
    if (this.onEvent) this.onEvent('dps_join');
  }
  // на каком расстоянии (по следу) позади лидера ближайшая к (x, z) точка следа
  _trailDist(lead, x, z) {
    const T = lead.trail; let acc = 0, px = lead.x, pz = lead.z, best = 1e9, bd = 0;
    for (let i = T.length - 1; i >= 0; i--) {
      const [qx, qz] = T[i], sx = qx - px, sz = qz - pz, sl = Math.hypot(sx, sz) || 1e-6;
      let u = ((x - px) * sx + (z - pz) * sz) / (sl * sl); u = Math.max(0, Math.min(1, u));
      const d = Math.hypot(px + sx * u - x, pz + sz * u - z);
      if (d < best) { best = d; bd = acc + sl * u; }
      acc += sl; px = qx; pz = qz; if (acc > 200 && best < 3) break;
    }
    return bd;
  }
  // точка на следе лидера в D метрах позади него
  _trailPoint(lead, D) {
    const T = lead.trail; let acc = 0, px = lead.x, pz = lead.z;
    for (let i = T.length - 1; i >= 0; i--) {
      const [x, z] = T[i], seg = Math.hypot(px - x, pz - z);
      if (acc + seg >= D) { const k = (D - acc) / (seg || 1); return [px + (x - px) * k, pz + (z - pz) * k]; }
      acc += seg; px = x; pz = z;
    }
    return [px, pz];
  }
  removeLeader(c) {
    if (!c) return;
    for (const m of c.convoy || [c]) { this.scene.remove(m.obj); const i = this.cars.indexOf(m); if (i >= 0) this.cars.splice(i, 1); }
    if (this.balloons) this.balloons.clear();
  }
  // ---------------- кадр ----------------
  update(dt, veh, playerOn, info = {}) {
    if (!this.lanes || (!this.max && !this.cars.some((c) => c.lead))) { if (this.cars.length) this.clear(); return; }
    if (!this.templates) { this._load(); return; }
    this.t += dt;
    const px = veh.x, pz = veh.z, pv = Math.hypot(veh.u, veh.v);
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]; if (c.keep) continue;
      if (Math.hypot(c.x - px, c.z - pz) > 320) { this._free(c); this.cars.splice(i, 1); }
    }
    if (this.cars.filter((c) => !c.keep).length < this.max && Math.random() < 0.2) this._add(px, pz);
    while (this.cars.filter((c) => !c.keep).length > this.max) { const k = this.cars.findIndex((c) => !c.keep); if (k < 0) break; this._free(this.cars[k]); this.cars.splice(k, 1); }

    if (this.tl) this._redCheck(veh, pv);
    // нарушения рядом с ДПС
    if (playerOn && !this.playerDps) {
      let nd = 1e9; for (const c of this.cars) if (c.dps && c.mode !== 'cool') nd = Math.min(nd, Math.hypot(c.x - px, c.z - pz));
      if (nd < 45 && pv > 22) this.violation('speed', 1, veh);
      if (nd < 40 && info.drifting) this.violation('drift', 1, veh);
      if (nd < 60 && info.siren) this.violation('siren', 1, veh);
    }
    // погоня: подкрепление, поймали, ушёл
    if (this.chasing) {
      const ch = this.chasers, dmin = Math.min(...ch.map((c) => Math.hypot(c.x - px, c.z - pz)));
      this.reinfT -= dt;
      if (ch.length < this.wanted && this.reinfT <= 0) { this._spawnChaser(px, pz); this.reinfT = 6; }
      if (dmin < 9 && pv < 2) { this.caughtT += dt; if (this.caughtT > 2) this._endAll('caught'); } else this.caughtT = 0;
      if (dmin > 230) { this.chaseLost += dt; if (this.chaseLost > 5) this._endAll('escaped'); } else this.chaseLost = 0;
    }
    if (this.balloons && this.balloons.list.length) this.balloons.update(dt, this.t);
    this.convoyCars = this.cars.filter((c) => c.lead || c.follow);
    for (const c of this.cars) {
      const fx = Math.sin(c.h), fz = Math.cos(c.h);
      const dP = Math.hypot(px - c.x, pz - c.z);
      // ---- цель для руления ----
      let tx, tz, kmax = 1 / 4.5, vwant = c.vmax;
      if (c.mode === 'chase') {
        vwant = Math.min(34, 14 + dP * 0.25);
        c.routeT -= dt;
        if (dP < 35) { tx = px + Math.sin(veh.heading) * Math.min(8, pv * 0.4); tz = pz + Math.cos(veh.heading) * Math.min(8, pv * 0.4); c.wps = null; }
        else {
          if (!c.wps || c.routeT <= 0 || !c.wps.length) { c.wps = this._route(c.x, c.z, px, pz); c.wps.push([px, pz]); c.routeT = 1.2; }
          while (c.wps.length > 1 && Math.hypot(c.wps[0][0] - c.x, c.wps[0][1] - c.z) < 9) c.wps.shift();
          [tx, tz] = c.wps[0];
          if (c.wps.length > 1) { const d0 = Math.hypot(tx - c.x, tz - c.z); if (d0 < 25) vwant = Math.min(vwant, 9 + d0 * 0.6); }
        }
        kmax = 1 / 5.5;
      } else if (c.mode === 'lead') {
        // лидер: едет по маршруту, ждёт, если игрок отстал; без светофоров
        while (c.wps.length > 1 && Math.hypot(c.wps[0][0] - c.x, c.wps[0][1] - c.z) < 4 + c.v * 0.35) c.wps.shift();
        [tx, tz] = c.wps[0];
        let dW = dP; if (c.convoy) for (const q of c.convoy) dW = Math.min(dW, Math.hypot(px - q.x, pz - q.z));   // ждём игрока, если он далеко от всей колонны
        if (c.ambient) dW = 0;   // свадьба в городе — едет сама, игрока не ждёт
        vwant = dW > 45 ? 0 : dW > 28 ? c.vmax * 0.55 : c.vmax;
        if (c.convoy && c.convoy.some((f) => (f.lag || 0) > 30)) vwant = Math.min(vwant, 4);   // колонна отстала — притормаживаем, но не встаём
        if (c.dpsJoinT != null) { c.dpsJoinT -= dt; if (c.dpsJoinT <= 0) { c.dpsJoinT = null; this._dpsJoin(c); } }
        // аварийка у всей колонны; стробы и «виляние» — то у одной, то у другой машины
        if (c.convoy && c.wed) {
          for (const f of c.convoy) {
            if (f.escort) continue;
            f.hazard = true;
            if (!(f.strobeT > 0) && Math.random() < dt / 1.5) f.strobeT = 8 + Math.random() * 14;   // мигалки почти всё время
            if (f !== c && !(f.weaveT > 0) && !f.latT && Math.random() < dt / 16) f.weaveT = 2.5 + Math.random() * 3;
          }
        }
        // свадьба «играет»: машины колонны по очереди обгоняют друг друга
        if (c.convoy && c.convoy.length > 2) {
          c.ovT = (c.ovT == null ? 5 : c.ovT) - dt;
          if (c.ovT <= 0 && c.v > 5 && !c.convoy.some((f) => f.latT)) {
            const fs = c.convoy.filter((f) => f.slot >= 2), f = fs[Math.floor(Math.random() * fs.length)];
            const ah = f && c.convoy.find((g) => g.slot === f.slot - 1);
            if (f && ah) { f.slot--; ah.slot++; f.latT = 3.2; f.ovT0 = this.t; c.tail = c.convoy.reduce((m, g) => (g.slot > (m.slot || 0) ? g : m), c.convoy[0]); }
            c.ovT = 6 + Math.random() * 8;
          }
        }
        const lt = c.trail[c.trail.length - 1]; if (Math.hypot(lt[0] - c.x, lt[1] - c.z) > 0.8) { c.trail.push([c.x, c.z]); if (c.trail.length > 600) c.trail.shift(); }
        if (c.wps.length === 1 && Math.hypot(tx - c.x, tz - c.z) < 6) { c.finished = true; vwant = 0; }
        kmax = 1 / 5;
        if (c.marker) c.marker.rotation.y += dt * 2;
      } else if (c.mode === 'escort') {
        // сопровождение: держится в 14 м впереди невесты по её маршруту
        const L = c.follow;
        let De = 0, best = 1e9; { let px = L.x, pz = L.z, acc = 0; for (const w of L.wps) { const sx2 = w[0] - px, sz2 = w[1] - pz, sl = Math.hypot(sx2, sz2) || 1e-6; let u = ((c.x - px) * sx2 + (c.z - pz) * sz2) / (sl * sl); u = Math.max(0, Math.min(1, u)); const d = Math.hypot(px + sx2 * u - c.x, pz + sz2 * u - c.z); if (d < best) { best = d; De = acc + sl * u; } acc += sl; px = w[0]; pz = w[1]; if (acc > 120) break; } }
        [tx, tz] = this._routeAhead(L, De + 3.5 + c.v * 0.25);   // от своей точки на маршруте — не срезает углы
        const [sx, sz] = this._routeAhead(L, 14), err = (sx - c.x) * fx + (sz - c.z) * fz;
        vwant = Math.max(0, Math.min(c.vmax, L.v + err * 0.8 + (L.v < 1 ? 0 : 1)));
        if (L.finished) vwant = 0;
      } else if (c.mode === 'follow') {
        // машина колонны: держит место на следе лидера (по 11 м), руль — на точку чуть впереди своего места
        const L = c.follow, D = c.slot * 11;
        // руль — на точку следа впереди БЛИЖАЙШЕЙ к машине точки (а не своего места): так не срезает углы, даже если отстала
        const Dc = this._trailDist(L, c.x, c.z);
        [tx, tz] = this._trailPoint(L, Math.max(1, Dc - (3.5 + c.v * 0.25)));
        const [sx, sz] = this._trailPoint(L, D), err = (sx - c.x) * fx + (sz - c.z) * fz; c.lag = Math.hypot(sx - c.x, sz - c.z);
        // обгон: смещаемся влево от следа, пока не займём новое место
        if (c.weaveT > 0) c.weaveT -= dt;
        const wv = c.weaveT > 0 && !c.latT ? Math.sin(this.t * 3.2 + c.slot) * 1.3 * Math.min(1, c.weaveT) : 0;   // виляет по полосе
        c.lat = (c.lat || 0) + ((c.latT || 0) + wv - (c.lat || 0)) * Math.min(1, dt * 2.2);
        if (c.latT && c.lag < 4 && this.t > (c.ovT0 || 0) + 2) c.latT = 0;
        {   // на повороте следа — без обгонов и виляний (иначе срежет угол на тротуар)
          const [ax, az] = this._trailPoint(L, D + 8), [bx, bz] = this._trailPoint(L, Math.max(0, D - 14));
          const h1 = Math.atan2(sx - ax, sz - az), h2 = Math.atan2(bx - sx, bz - sz); let dh = h2 - h1; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
          if (Math.abs(dh) > 0.25) c.lat *= Math.max(0, 1 - dt * 3);
        }
        if (Math.abs(c.lat) > 0.05) {   // влево от направления следа в этом месте
          const [p0x, p0z] = this._trailPoint(L, Dc + 3), [p1x, p1z] = this._trailPoint(L, Math.max(0, Dc - 3));
          const ddx = p1x - p0x, ddz = p1z - p0z, dl = Math.hypot(ddx, ddz) || 1; tx += (ddz / dl) * c.lat; tz += (-ddx / dl) * c.lat;
        }
        vwant = Math.max(err > -12 && L.v > 2 ? L.v * 0.6 : 0, Math.min(c.vmax + (c.latT ? 5 : 0), L.v + err * 0.9));   // не встаёт посреди дороги, пока колонна едет
        kmax = 1 / 4;
        if (Math.random() < dt * 0.12 && this.onEvent) this.onEvent('honk', dP);   // свадьба сигналит
      } else if (c.mode === 'cool') {
        vwant = 0; tx = c.x + fx * 5; tz = c.z + fz * 5; c.coolT -= dt;
        if (c.coolT <= 0 && !this._snap(c)) c.coolT = 1;
      } else {
        const r = this.lanes[c.li];
        if (c.mode === 'lane') {
          c.t = this._proj(c.li, c.x, c.z);
          // ближайший перекрёсток впереди со светофором — запомнить стоп-линию
          if (!c.tl && this.tl) {
            let nb = null, na = 1e9;
            for (const cr of r.cross) { const ah = (cr.t - c.t) * c.dir; if (ah > 0 && ah < na) { na = ah; nb = cr; } }
            const k = nb && na < 80 ? this.tl.find(c.li, nb.o) : -1;
            if (k >= 0) { const st = nb.t - c.dir * this.tl.stopDist(c.li, nb.o); const [sx, sz] = this._pt(c.li, c.dir, c.lane, st); c.tl = { k, ns: r.ns, sx, sz }; }
          }
          // перекрёсток впереди — решаем заранее (один раз)
          for (const cr of r.cross) {
            const ahead = (cr.t - c.t) * c.dir;
            if (ahead > 0 && ahead < 5 + this._maxOff(cr.o) + 8 && !c.done.has(cr.o)) { c.done.add(cr.o); this._planTurn(c, cr); break; }
          }
          // конец дороги — разворот; иногда — разворот посреди дороги
          if (c.mode === 'lane') {
            const left = c.dir > 0 ? r.b - c.t : c.t - r.a;
            const nearX = r.cross.some((cr) => Math.abs(cr.t - c.t) < 20);
            if (left < 14 || (!c.dps && !nearX && left > 40 && Math.random() < dt * 0.002)) this._planUturn(c);
          }
        }
        if (c.mode === 'lane') { const look = 5 + c.v * 0.45; [tx, tz] = this._pt(c.li, c.dir, c.lane, c.t + c.dir * look); }
        else {
          const look = c.mode === 'uturn' ? 2.5 : 3.5 + c.v * 0.3;
          while (c.wps.length > 1 && Math.hypot(c.wps[0][0] - c.x, c.wps[0][1] - c.z) < look) c.wps.shift();
          [tx, tz] = c.wps[0];
          if (c.mode === 'uturn') { kmax = 1 / 2.6; vwant = Math.min(vwant, 3.2); }
          else vwant = Math.min(vwant, 6.5);
          if (c.wps.length === 1 && Math.hypot(tx - c.x, tz - c.z) < look + 1) this._endManeuver(c);
        }
      }
      // ---- руление (pure pursuit) ----
      const dx = tx - c.x, dz = tz - c.z, ld = Math.max(1, Math.hypot(dx, dz));
      let al = Math.atan2(dx, dz) - c.h; al = Math.atan2(Math.sin(al), Math.cos(al));
      let k = (2 * Math.sin(al)) / ld; k = Math.max(-kmax, Math.min(kmax, k));
      if (Math.abs(al) > 1.6) k = kmax * Math.sign(al);                         // цель сзади — крутим до упора
      vwant = Math.min(vwant, Math.sqrt(3.5 / Math.max(Math.abs(k), 1e-3)));     // в дуге — медленнее
      // ---- дистанция: машины впереди (в конусе) и игрок ----
      let gap = 1e9;
      const cone = (x, z, w) => { const ex = x - c.x, ez = z - c.z, ah = ex * fx + ez * fz; if (ah > 0 && ah < gap && Math.abs(ex * fz - ez * fx) < w) gap = ah; };
      if (c.mode !== 'chase') {
        const inConvoy = c.lead || c.follow;
        if (!(c.mode === 'follow' && c.lag > 25)) for (const o of this.cars) if (o !== c && !((c.mode === 'follow' || c.mode === 'escort') && (o.follow === c.follow || o === c.follow)) && !(c.lead && o.follow === c) && (c.wait < 2.5 || (o.li === c.li && o.dir === c.dir))) {
          if (!inConvoy && (o.lead || o.follow)) { const ex = o.x - c.x, ez = o.z - c.z, ah = ex * fx + ez * fz; if (ah > 0 && Math.abs(ex * fz - ez * fx) < 3.5) gap = Math.min(gap, ah - 24); }   // чужие держатся далеко позади кортежа
          else cone(o.x, o.z, 2.2);
        }
        // кортеж догоняет сзади — чужая машина ускоряется и уезжает вперёд
        if (!inConvoy && !c.dps && this.convoyCars.length) for (const q of this.convoyCars) {
          const ex = q.x - c.x, ez = q.z - c.z, ah = ex * fx + ez * fz;
          if (ah < 0 && ah > -45 && Math.abs(ex * fz - ez * fx) < 4) { vwant = Math.max(vwant, 17); break; }
        }
        if (playerOn) cone(px, pz, 2.6);
        if (this.peds) for (const p of this.peds.inRoad()) cone(p.x, p.z, 2.0);
        // светофор: красный — стоим у стоп-линии; жёлтый — стоим, если ещё далеко
        if (c.tl) {
          const al = (c.tl.sx - c.x) * fx + (c.tl.sz - c.z) * fz;
          if (al < -0.5 || (c.mode === 'uturn')) c.tl = null;
          else { const st = this.tl.state(c.tl.k, c.tl.ns); if (st === 'r' || (st === 'y' && al > 3 + c.v * 0.6)) gap = Math.min(gap, al + 6.2); }
        }
        if (gap < 7) vwant = 0; else if (gap < 18) vwant = Math.min(vwant, c.vmax * (gap - 7) / 11);
      } else {
        for (const o of this.cars) if (o !== c) cone(o.x, o.z, 2.0);
        if (this.peds) for (const p of this.peds.inRoad()) cone(p.x, p.z, 1.8);
        if (gap < 9) vwant = Math.min(vwant, 2);
        if (dP < 10) vwant = Math.min(vwant, pv + 1);                              // догнал — держится рядом
      }
      const acc = c.mode === 'chase' ? 6 : 2.6;
      c.v += Math.max(-9 * dt, Math.min(acc * dt, vwant - c.v));
      c.wait = c.v < 0.5 ? c.wait + dt : Math.max(0, c.wait - dt * 0.5); if (c.wait > 4) c.wait = 0;
      c.h += c.v * k * dt; c.h = Math.atan2(Math.sin(c.h), Math.cos(c.h));
      c.x += Math.sin(c.h) * c.v * dt; c.z += Math.cos(c.h) * c.v * dt;
      if (c.mode === 'chase' && this.map) {     // в погоне — не сквозь дома
        const pr = { x: c.x, z: c.z, heading: c.h, u: c.v, v: 0, r: 0 };
        if (collideMap(pr, this.map, { width: 1.8, length: 4.6 }) > 0) { c.x = pr.x; c.z = pr.z; c.v = Math.max(0, pr.u * 0.9); }
      }
      this._animate(c, dt, k);
      if (c.lights) dpsFlash(c.lights, c.mode === 'chase' || c.mode === 'cool' || c.escort, this.t);
    }
  }
  // игрок проехал перекрёсток на красный: ДПС рядом — погоня
  _redCheck(veh, pv) {
    let inside = -1;
    this.tl.list.forEach((ix, k) => { if (Math.abs(veh.x - ix.x) < ix.hwN && Math.abs(veh.z - ix.z) < ix.hwE) inside = k; });
    if (inside === this.redFlag) return;
    this.redFlag = inside; if (inside < 0 || pv < 5) return;
    const ns = Math.abs(Math.cos(veh.heading)) > Math.abs(Math.sin(veh.heading));
    if (this.tl.state(inside, ns) !== 'r') return;
    const d = this.cars.find((c) => c.dps && c.mode !== 'cool' && Math.hypot(c.x - veh.x, c.z - veh.z) < 90);
    if (d && !this.playerDps && !this.escort) this.violation('red', 1, veh); else if (this.onEvent && !this.escort) this.onEvent('red');
  }
  // «живая» машина: крутятся колёса, передние поворачивают, кузов клюёт при разгоне/торможении и кренится в повороте
  _animate(c, dt, k) {
    const o = c.obj;
    if (!c.anim) {
      c.anim = { wheels: [], acc: 0, lat: 0, vPrev: c.v, ph: Math.random() * 6 };
      o.rotation.order = 'YXZ';
      o.traverse((n) => { if (/^wheel_\d/.test(n.name)) { n.rotation.order = 'YXZ'; c.anim.wheels.push(n); } else if (n.name === 'haz') c.anim.haz = n; else if (n.name === 'strb') c.anim.strb = n; else if (n.name === 'strbB') c.anim.strbB = n; });
    }
    const A = c.anim, a = (c.v - A.vPrev) / Math.max(dt, 1e-3); A.vPrev = c.v;
    A.acc += (Math.max(-8, Math.min(5, a)) - A.acc) * Math.min(1, dt * 4);
    A.lat += (c.v * c.v * k - A.lat) * Math.min(1, dt * 5);
    A.ph += dt * c.v * 0.9;
    const pitch = Math.max(-0.035, Math.min(0.05, -A.acc * 0.0065)), roll = Math.max(-0.06, Math.min(0.06, A.lat * 0.011));
    const bob = Math.sin(A.ph) * 0.006 * Math.min(1, c.v / 8);
    o.position.set(c.x, bob, c.z); o.rotation.set(pitch, c.h, roll);
    const steer = Math.max(-0.5, Math.min(0.5, Math.atan(k * 2.7)));
    for (const w of A.wheels) { w.rotation.x += (c.v / 0.34) * dt; if (w.position.z > 0) w.rotation.y = steer; }
    if (A.haz) A.haz.visible = !!c.hazard && Math.floor(this.t * 2.9 + (A.ph % 1)) % 2 === 0;
    if (A.strb) {   // красный дважды — синий дважды
      if (c.strobeT > 0) c.strobeT -= dt; const on = c.strobeT > 0, ph = Math.floor(this.t * 14 + (A.ph % 1) * 4) % 8;
      A.strb.visible = on && (ph === 0 || ph === 2); if (A.strbB) A.strbB.visible = on && (ph === 4 || ph === 6);
    }
  }
  // столкновения машины игрока с трафиком: машину игрока отталкиваем, трафик останавливается
  collide(veh, cfg) {
    let hit = 0;
    const r0 = (cfg.width || 1.8) * 0.5;
    for (const c of this.cars) {
      const fx = Math.sin(c.h), fz = Math.cos(c.h);
      for (const off of [1.3, -1.3]) {
        const cx = c.x + fx * off, cz = c.z + fz * off, dx = veh.x - cx, dz = veh.z - cz, d = Math.hypot(dx, dz), rr = r0 + 1.0;
        if (d < rr && d > 1e-4) {
          const nx = dx / d, nz = dz / d, p = rr - d; veh.x += nx * p * 0.6; veh.z += nz * p * 0.6;
          c.x -= nx * p * 0.4; c.z -= nz * p * 0.4;   // машину трафика тоже отталкивает
          const sh = Math.sin(veh.heading), ch = Math.cos(veh.heading);
          let vx = veh.u * sh + veh.v * ch, vz = veh.u * ch - veh.v * sh; const vn = vx * nx + vz * nz;
          if (vn < 0) { vx -= nx * vn * 1.3; vz -= nz * vn * 1.3; veh.u = vx * sh + vz * ch; veh.v = vx * ch - vz * sh; hit = Math.max(hit, -vn); }
          if (c.mode === 'chase') c.v *= 0.5; else c.v = 0;
          if (vn < -3) { c.h += (Math.random() - 0.5) * Math.min(0.45, -vn * 0.035); if (c.anim) c.anim.lat += (Math.random() - 0.5) * -vn * 2; }   // сильный удар — машину разворачивает и качает
          if (c.dps && -vn > 2) this.violation('ram', 2, veh);   // врезался в ДПС — +2 звезды
        }
      }
    }
    return hit;
  }
}

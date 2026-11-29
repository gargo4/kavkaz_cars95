// ===================================================== Карты
// «Гудермес — центр»: широкий проспект с разделительной, поперечные улицы, кварталы высоток
// (как «Гудермес-Сити»: восемь 16-этажных домов и 18-этажный стеклянный бизнес-центр у проспекта),
// девятиэтажки, новостройки, фонари, деревья. Пока набросок — дальше будем прорабатывать.
// Здания склеены в несколько больших мешей (мало вызовов отрисовки — важно для телефона).
// Столкновения: прямоугольники (AABB) и круги (столбы, деревья).

const MAPS = [['yard', 'Площадка'], ['gudermes', 'Гудермес — центр']];

function mapRand(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// фасад: один модуль = одно окно на одном этаже (3.2 × 3.1 м)
function facadeTex(wall, glass, opts = {}) {
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = wall; g.fillRect(0, 0, S, S);
  if (opts.curtain) {                                   // сплошное остекление (бизнес-центр)
    const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#9ec3e0'); gr.addColorStop(1, glass);
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.fillStyle = wall; g.fillRect(0, 0, S, 3); g.fillRect(0, 0, 2, S);
  } else {
    const gr = g.createLinearGradient(0, 14, 0, 50); gr.addColorStop(0, '#8fa6bb'); gr.addColorStop(1, glass);
    g.fillStyle = gr; g.fillRect(14, 12, 36, 38);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(31, 12, 2, 38);
    if (opts.balcony) { g.fillStyle = opts.balcony; g.fillRect(8, 44, 48, 12); }
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 60, S, 4);
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
  return t;
}
function tileTex(base, line, cell) {
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, S, S);
  const img = g.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 18; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
  g.putImageData(img, 0, 0);
  if (line) { g.strokeStyle = line; g.lineWidth = 2; for (let k = 0; k <= S; k += S / cell) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, S); g.moveTo(0, k); g.lineTo(S, k); g.stroke(); } }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
  return t;
}

// склейка коробок: стены и крыши отдельно, UV в метрах / модуль (окна не растягиваются)
// Кусками по CHUNK метров: каждый кусок — свой меш, и камера рисует только то, что попало в «конус» обзора
// (и не дальше дальности прорисовки). Один меш на всю карту рисовался бы всегда.
const CHUNK = 70;
const chunkKey = (x, z) => Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
class BoxBatch {
  constructor() { this.parts = {}; }
  part(key) { return this.parts[key] || (this.parts[key] = { w: { p: [], n: [], u: [] }, r: { p: [], n: [], u: [] } }); }
  add(cx, cy, cz, w, h, d, mod = [3.2, 3.1], vOff = 0) {
    const part = this.part(chunkKey(cx, cz));
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < P.length / 3; i++) {
      const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
      if (ny < -0.5) continue;                                          // низ не нужен
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      const dst = ny > 0.5 ? part.r : part.w;
      dst.p.push(x + cx, y + cy, z + cz); dst.n.push(nx, ny, nz);
      if (ny > 0.5) dst.u.push((x + cx) / 4, (z + cz) / 4);
      else dst.u.push((Math.abs(nx) > 0.5 ? z : x) / mod[0], (y + h / 2) / mod[1] + vOff);
    }
  }
  // все куски в группу; shadow=false — без теней (дальний фон)
  addTo(group, which, mat, shadow = true) {
    for (const part of Object.values(this.parts)) {
      const s = part[which]; if (!s.p.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; group.add(m);
    }
  }
}

// одинаковые предметы (фонари, деревья) — InstancedMesh, тоже кусками; у r128 отсечение у InstancedMesh
// идёт по сфере исходной геометрии, поэтому каждому куску — своя копия геометрии с правильной сферой
function instancedChunks(group, geo, mat, items, shadow, setColor) {
  const byKey = {};
  items.forEach((it) => { (byKey[chunkKey(it.x, it.z)] = byKey[chunkKey(it.x, it.z)] || []).push(it); });
  geo.computeBoundingSphere(); const bc = geo.boundingSphere.center, r0 = geo.boundingSphere.radius + Math.hypot(bc.x, bc.y, bc.z);
  for (const list of Object.values(byKey)) {
    const g = geo.clone(); let cx = 0, cz = 0;
    list.forEach((it) => { cx += it.x; cz += it.z; }); cx /= list.length; cz /= list.length;
    let rr = 0; list.forEach((it) => { rr = Math.max(rr, Math.hypot(it.x - cx, it.z - cz)); });
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 4, cz), rr + r0 * 1.6 + 4);
    const im = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((it, i) => { im.setMatrixAt(i, it.m); if (setColor) im.setColorAt(i, it.c); });
    im.castShadow = shadow; group.add(im);
  }
}

// плоские полосы на земле (дороги, тротуары, разметка), тоже склеенные
class FlatBatch {
  constructor(y, uvScale) { this.y = y; this.k = uvScale; this.p = []; this.u = []; }
  rect(x0, z0, x1, z1) {
    const y = this.y, k = this.k;
    const q = [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]];
    for (const [x, z] of q) { this.p.push(x, y, z); this.u.push(x / k, z / k); }
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    const n = new Float32Array(this.p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
  }
}

// Раскладка по спутниковому снимку центра Гудермеса (масштаб ~0.5 м/пиксель, сетка улиц повёрнута ~15°,
// здесь выпрямлена: проспект идёт с юга на север). Координаты плана: u — на восток, w — на север (метры),
// в мире: x = -u, z = w. Ноль — перекрёсток проспекта с улицей B.
function buildGudermes(asphaltMap, lowSpec) {
  const group = new THREE.Group(), boxes = [], circles = [];
  const rnd = mapRand(95);
  const U0 = -340, U1 = 255, W0 = -215, W1 = 265;          // границы плана
  const PW = 9.5, MED = 2.5, SW = 5, SR = 4.5, SSW = 3;    // проспект / улицы / тротуары
  const AVH = PW + MED;                                     // полуширина проспекта (12)
  const P = (u, w) => [-u, w];
  const rectUW = (u0, u1, w0, w1) => [-u1, w0, -u0, w1];   // [x0, z0, x1, z1]

  // ---------------- улицы ----------------
  // ns — вдоль проспекта (с юга на север), ew — поперёк
  const roads = [
    { id: 'AV', ns: true, c: 0, h: AVH, a: W0 - 60, b: W1 + 60, walk: SW },
    { id: 'A', ns: false, c: 92, h: SR, a: U0 - 60, b: 110, walk: SSW },
    { id: 'B', ns: false, c: 0, h: SR, a: U0 - 60, b: U1 + 60, walk: SSW },
    { id: 'C', ns: false, c: -97, h: SR, a: U0 - 60, b: U1 + 60, walk: SSW },
    { id: 'D', ns: false, c: -170, h: SR, a: U0 - 60, b: U1 + 60, walk: SSW },
    { id: 'STN', ns: false, c: 185, h: 4, a: 0, b: U1 + 60, walk: SSW },
    { id: 'W2', ns: true, c: -170, h: SR, a: W0 - 60, b: W1 + 60, walk: SSW },
    { id: 'W1', ns: true, c: -325, h: SR, a: W0 - 60, b: W1 + 60, walk: SSW },
    { id: 'E1', ns: true, c: 110, h: SR, a: -97, b: 185, walk: SSW },
    { id: 'E2', ns: true, c: 240, h: SR, a: W0 - 60, b: 185, walk: SSW },
  ];
  // прямоугольник проезжей части в координатах плана
  const rUW = (r, pad = 0) => (r.ns ? [r.c - r.h - pad, r.c + r.h + pad, r.a, r.b] : [r.a, r.b, r.c - r.h - pad, r.c + r.h + pad]);
  // отрезки [lo, hi] минус перекрытия другими дорогами (по длинной оси)
  function freeSegs(r, lo, hi, across0, across1, pad) {
    const cuts = [];
    roads.forEach((o) => {
      if (o === r || o.ns === r.ns) return;
      const q = rUW(o, pad); // o поперёк r
      const [c0, c1, l0, l1] = r.ns ? [q[0], q[1], q[2], q[3]] : [q[2], q[3], q[0], q[1]];
      // o перекрывает полосу r по поперечной оси?
      if (c1 < across0 || c0 > across1) return;
      if (r.ns) cuts.push([q[2], q[3]]); else cuts.push([q[0], q[1]]);
      void l0; void l1;
    });
    cuts.sort((p, q) => p[0] - q[0]);
    const out = []; let a = lo;
    cuts.forEach(([c0, c1]) => { if (c1 <= a) return; if (c0 > a) out.push([a, Math.min(c0, hi)]); a = Math.max(a, c1); });
    if (a < hi) out.push([a, hi]);
    return out.filter(([p, q]) => q - p > 0.5);
  }

  const grass = new THREE.MeshStandardMaterial({ map: tileTex('#5d7a3e', null, 1), roughness: 1 });
  const base = new FlatBatch(0, 6); base.rect(-U1 - 400, W0 - 400, -U0 + 400, W1 + 400);
  group.add(base.mesh(grass));
  const road = new FlatBatch(0.02, 5), walk = new FlatBatch(0.035, 2), yard = new FlatBatch(0.025, 5), parks = new FlatBatch(0.03, 3), paving = new FlatBatch(0.04, 2);
  const paint = new FlatBatch(0.03, 1);
  const addUW = (fb, u0, u1, w0, w1) => { const q = rectUW(u0, u1, w0, w1); fb.rect(q[0], q[1], q[2], q[3]); };

  roads.forEach((r) => {
    const [u0, u1, w0, w1] = rUW(r); addUW(road, u0, u1, w0, w1);
    // тротуары с обеих сторон, без перекрёстков
    [-1, 1].forEach((s) => {
      const c0 = r.c + s * r.h + (s > 0 ? 0 : -r.walk), c1 = r.c + s * r.h + (s > 0 ? r.walk : 0);
      freeSegs(r, r.a, r.b, c0, c1, 0).forEach(([a, b]) => (r.ns ? addUW(walk, c0, c1, a, b) : addUW(walk, a, b, c0, c1)));
    });
    // разметка: двухполосные улицы — прерывистая по оси
    if (r.id !== 'AV') freeSegs(r, r.a, r.b, r.c - 1, r.c + 1, 6).forEach(([a, b]) => {
      for (let t = a + 2; t + 4 < b; t += 9) (r.ns ? addUW(paint, r.c - 0.08, r.c + 0.08, t, t + 4) : addUW(paint, t, t + 4, r.c - 0.08, r.c + 0.08));
    });
  });
  // проспект: разделительная с разрывами на перекрёстках, полосы, края, зебры
  const AV = roads[0];
  const medSegs = freeSegs(AV, AV.a, AV.b, -MED, MED, 3);
  const med = new FlatBatch(0.05, 3), kerb = new FlatBatch(0.045, 1);
  medSegs.forEach(([a, b]) => { addUW(med, -MED + 0.3, MED - 0.3, a + 0.3, b - 0.3); addUW(kerb, -MED, -MED + 0.3, a, b); addUW(kerb, MED - 0.3, MED, a, b); addUW(kerb, -MED, MED, a, a + 0.3); addUW(kerb, -MED, MED, b - 0.3, b); });
  group.add(med.mesh(grass));
  group.add(kerb.mesh(new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.8 })));
  [-1, 1].forEach((s) => {
    const segs = freeSegs(AV, AV.a, AV.b, s > 0 ? MED : -AVH, s > 0 ? AVH : -MED, 4);
    segs.forEach(([a, b]) => {
      const ul = s * (MED + PW / 2), ue = s * (AVH - 0.4);
      for (let t = a + 2; t + 4 < b; t += 9) addUW(paint, ul - 0.08, ul + 0.08, t, t + 4);
      addUW(paint, ue - 0.08, ue + 0.08, a, b);
    });
  });
  roads.forEach((r) => {
    if (r.ns) return;
    if (!(r.a < AVH && r.b > -AVH)) return;       // улица не выходит на проспект
    [-1, 1].forEach((s) => {   // зебры поперёк проспекта по обе стороны от улицы
      const w0 = r.c + s * (r.h + 1.2), w1 = w0 + s * 3;
      for (let u = -AVH + 0.6; u < AVH - 0.6; u += 1.2) addUW(paint, u, u + 0.6, Math.min(w0, w1), Math.max(w0, w1));
    });
  });
  const asph = new THREE.MeshStandardMaterial({ map: asphaltMap.clone(), roughness: 0.9 }); asph.map.repeat.set(1, 1); asph.map.needsUpdate = true;
  group.add(road.mesh(asph));
  group.add(walk.mesh(new THREE.MeshStandardMaterial({ map: tileTex('#9c9a94', 'rgba(60,60,60,.35)', 4), roughness: 0.95 })));
  group.add(paint.mesh(new THREE.MeshBasicMaterial({ color: 0xe9e9e2, toneMapped: false })));

  // ---------------- здания ----------------
  const styles = {
    panel: facadeTex('#a3a6a8', '#2d3a46', { balcony: 'rgba(80,80,80,.45)' }),
    beige: facadeTex('#d9c7a6', '#293848'),
    white: facadeTex('#e4e3de', '#253545', { balcony: 'rgba(160,150,140,.5)' }),
    terra: facadeTex('#b97a5e', '#2b3644'),
    grey: facadeTex('#7f858c', '#1f2c38'),
    glass: facadeTex('#5b6b78', '#2f5a80', { curtain: true }),
    cityW: facadeTex('#ecebe6', '#1f6b62', { balcony: 'rgba(31,110,100,.55)' }),
    cityB: facadeTex('#dccbaa', '#1d5f70', { balcony: 'rgba(30,95,112,.5)' }),
    glassG: facadeTex('#4f6a66', '#1c6a5c', { curtain: true }),
    house: facadeTex('#e3d6bd', '#3a4450'),
    house2: facadeTex('#f0eee8', '#3a4450'),
    brick: facadeTex('#a8644a', '#38404a'),
    yellow: facadeTex('#e8d27a', '#3a4450'),
    shop: facadeTex('#d8d4cc', '#2c4a63', { curtain: false, balcony: 'rgba(40,70,100,.35)' }),
  };
  const crowns = [], domes = [], hroofs = [];
  const batches = {}; Object.keys(styles).forEach((k) => { batches[k] = new BoxBatch(); });
  const tech = new BoxBatch(), fences = new BoxBatch();
  const FL = 3.1;
  const FLAT = [3.2, 30], WALLV = 0.88;
  const freeAt = (x, z, r) => !boxes.some((b) => x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r);

  // многоэтажка (центр в координатах плана)
  function building(u, w, sx, sz, floors, style, crown, dome) {
    const [cx, cz] = P(u, w);
    const h = floors * FL + 1.2, B = batches[style];
    B.add(cx, h / 2, cz, sx, h, sz);
    const pt = 0.25, ph = 0.9;
    B.add(cx, h + ph / 2, cz - sz / 2 + pt / 2, sx, ph, pt, FLAT, WALLV);
    B.add(cx, h + ph / 2, cz + sz / 2 - pt / 2, sx, ph, pt, FLAT, WALLV);
    B.add(cx - sx / 2 + pt / 2, h + ph / 2, cz, pt, ph, sz - 2 * pt, FLAT, WALLV);
    B.add(cx + sx / 2 - pt / 2, h + ph / 2, cz, pt, ph, sz - 2 * pt, FLAT, WALLV);
    if (floors >= 9 && !crown && !dome) tech.add(cx + (rnd() - 0.5) * sx * 0.3, h + 1.6, cz + (rnd() - 0.5) * sz * 0.3, Math.min(6, sx * 0.3), 3.2, Math.min(5, sz * 0.3), [4, 4]);
    boxes.push([cx - sx / 2 - 0.6, cz - sz / 2 - 0.6, cx + sx / 2 + 0.6, cz + sz / 2 + 0.6]);
    if (crown) crowns.push({ x: cx, z: cz, y: h + 0.9, s: Math.min(sx, sz), c: crown });
    if (dome) domes.push({ x: cx, z: cz, y: h + 0.9, s: Math.min(sx, sz) * 0.42, c: dome });
    relief(B, cx, cz, sx, sz, h, floors, style);
  }
  function relief(B, cx, cz, w, d, h, floors, style) {
    const city = style === 'cityW' || style === 'cityB';
    const ph = floors >= 9 ? 2 * FL : FL;
    batches[style === 'glass' ? 'grey' : style].add(cx, ph / 2, cz, w + 1.0, ph, d + 1.0, FLAT, 0.5);
    const step = floors >= 12 ? 4 : 5;
    for (let f = step; f < floors; f += step) B.add(cx, 1.2 + f * FL, cz, w + 0.6, 0.35, d + 0.6, FLAT, WALLV);
    B.add(cx, h - 0.2, cz, w + 0.9, 0.5, d + 0.9, FLAT, WALLV);
    if (city || style === 'glass') {
      const G = batches[style === 'glass' ? 'grey' : 'glassG'];
      const bw = w * 0.34, bd = d * 0.34, out = 1.0, hh = h - ph - 0.6, yy = ph + hh / 2;
      G.add(cx, yy, cz + d / 2 + out / 2, bw, hh, out, [3.2, 3.1]);
      G.add(cx, yy, cz - d / 2 - out / 2, bw, hh, out, [3.2, 3.1]);
      G.add(cx + w / 2 + out / 2, yy, cz, out, hh, bd, [3.2, 3.1]);
      G.add(cx - w / 2 - out / 2, yy, cz, out, hh, bd, [3.2, 3.1]);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add(cx + sx * (w / 2 - 1.2), h / 2 + 0.3, cz + sz * (d / 2 - 1.2), 2.8, h + 0.6, 2.8, FLAT, WALLV);
      return;
    }
    if (floors >= 12) {
      const long = w >= d, L = long ? w : d, ew = Math.min(6, L * 0.22), out = 0.9, eh = h - ph, ey = ph + eh / 2;
      for (const k of [-0.25, 0.25]) for (const sd of [-1, 1]) {
        if (long) B.add(cx + k * L, ey, cz + sd * (d / 2 + out / 2), ew, eh, out);
        else B.add(cx + sd * (w / 2 + out / 2), ey, cz + k * L, out, eh, ew);
      }
      return;
    }
    if (floors < 5) return;
    const long = w >= d, L = (long ? w : d) * 0.8, out = 1.2;
    for (let f = 1; f < floors; f++) {
      const y = 1.2 + f * FL;
      for (const sd of [-1, 1]) {
        if (long) { B.add(cx, y + 0.1, cz + sd * (d / 2 + out / 2), L, 0.2, out, FLAT, WALLV); B.add(cx, y + 0.6, cz + sd * (d / 2 + out - 0.06), L, 1.0, 0.12, FLAT, WALLV); }
        else { B.add(cx + sd * (w / 2 + out / 2), y + 0.1, cz, out, 0.2, L, FLAT, WALLV); B.add(cx + sd * (w / 2 + out - 0.06), y + 0.6, cz, 0.12, 1.0, L, FLAT, WALLV); }
      }
    }
  }
  // невысокое здание с вальмовой крышей (школы, магазины, администрации, частные дома)
  const ROOFC = [0xb8433a, 0xc0503f, 0x3d5f9e, 0x3f7f5a, 0x8a3a35, 0x5a6f8c, 0x7a4a3a];
  function low(u, w, sx, sz, floors, style, roof, pitch = 0.32) {
    const [cx, cz] = P(u, w);
    const h = floors * 3.1 + 0.6;
    batches[style].add(cx, h / 2, cz, sx, h, sz, [3.2, 3.1]);
    hroofs.push({ x: cx, z: cz, y: h, w: sx + 0.9, d: sz + 0.9, p: pitch, c: roof != null ? roof : ROOFC[Math.floor(rnd() * ROOFC.length)] });
    boxes.push([cx - sx / 2, cz - sz / 2, cx + sx / 2, cz + sz / 2]);
  }
  // забор вдоль линии (в плане), ворота — разрывы
  const FENCEC = ['brick', 'beige', 'grey', 'terra'];
  function fence(u0, w0, u1, w1) {
    const [x0, z0] = P(u0, w0), [x1, z1] = P(u1, w1);
    const st = FENCEC[Math.floor(rnd() * FENCEC.length)];
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lx = Math.abs(x1 - x0), lz = Math.abs(z1 - z0);
    batches[st].add(cx, 1.1, cz, Math.max(lx, 0.25), 2.2, Math.max(lz, 0.25), FLAT, WALLV);
    boxes.push([cx - Math.max(lx, 0.25) / 2, cz - Math.max(lz, 0.25) / 2, cx + Math.max(lx, 0.25) / 2, cz + Math.max(lz, 0.25) / 2]);
  }
  // частный сектор: плотные участки по периметру квартала + забор с воротами по улицам
  function privateSector(u0, u1, w0, w1) {
    addUW(yard, u0, u1, w0, w1);
    const plotW = 15;
    // ряды вдоль северной и южной сторон квартала
    for (const edge of [w1, w0]) {
      const s = edge === w1 ? -1 : 1;
      for (let u = u0 + 1; u + 10 < u1; u += plotW + rnd() * 3) {
        const sx = 9 + rnd() * 4, sz = 9 + rnd() * 3, uw = u + sx / 2, ww = edge + s * (sz / 2 + 1.5 + rnd() * 1.5);
        if (freeAt(-uw, ww, 1)) low(uw, ww, sx, sz, rnd() < 0.6 ? 2 : 1, rnd() < 0.5 ? 'house' : 'house2');
      }
      // забор с воротами
      for (let u = u0; u < u1; u += plotW) { const e = Math.min(u + plotW - 4, u1); if (e > u + 1) fence(u, edge, e, edge); }
    }
    // середина квартала — второй ряд домов в глубине участков
    for (let w = w0 + 26; w < w1 - 26; w += 16) for (let u = u0 + 4; u + 10 < u1; u += 17 + rnd() * 4) {
      const sx = 8 + rnd() * 4, sz = 8 + rnd() * 3, uw = u + sx / 2, ww = w + (rnd() - 0.5) * 4;
      if (freeAt(-uw, ww, 2)) low(uw, ww, sx, sz, rnd() < 0.5 ? 2 : 1, rnd() < 0.5 ? 'house' : 'house2');
    }
    for (let k = 0; k < (u1 - u0) * (w1 - w0) / 260; k++) { const u = u0 + rnd() * (u1 - u0), w = w0 + rnd() * (w1 - w0); if (freeAt(-u, w, 1.5)) trees.push(P(u, w)); }
  }
  const trees = [], lamps = [];
  let mosque = null; const fountains = [];
  const I = 9, IA = AVH + SW + 1.5;   // отступ квартала от оси улицы / проспекта

  // --- «Гудермес-Сити»: два квартала башен между проспектом и улицей W2 (позиции со снимка) ---
  addUW(parks, -170 + I, -IA, I, 92 - I);
  addUW(parks, -170 + I, -IA, -97 + I, -I);
  const TW = 17;
  [[-120, 74, 'cityW', 0, 0xf2f2ee], [-133, 29, 'cityB', 0x2a8f7a], [-98, 31, 'cityW', 0x2f6fa0], [-52, 37, 'cityB', 0x2a8f7a], [-34, 73, 'cityW', 0, 0xf2f2ee],
    [-141, -36, 'cityB', 0x2f6fa0], [-47, -19, 'cityW', 0x2a8f7a], [-127, -78, 'cityW', 0, 0xf2f2ee], [-43, -67, 'cityB', 0, 0xf2f2ee]]
    .forEach(([u, w, st, cr, dm]) => building(u, w, TW, TW, 16, st, cr || null, dm || null));
  building(-88, -38, 22, 24, 18, 'glass', 0x2f5f9e);                 // бизнес-центр 18 эт.
  for (let k = 0; k < 40; k++) { const u = -165 + rnd() * 145, w = -90 + rnd() * 175; if (Math.abs(w) > 10 && freeAt(-u, w, 2.5)) trees.push(P(u, w)); }
  fountains.push(P(-85, 55), P(-95, -62));

  // --- севернее улицы A: новые башни (на снимке — стройка) ---
  addUW(yard, -170 + I, -IA, 92 + I, W1);
  building(-60, 134, 18, 18, 16, 'beige', 0x2a8f7a); building(-30, 137, 16, 16, 16, 'white', 0x2a8f7a);
  building(-120, 150, 18, 30, 12, 'beige'); building(-70, 205, 40, 14, 9, 'panel');
  addUW(yard, -325 + I, -170 - I, 92 + I, 160);
  building(-267, 131, 18, 18, 18, 'white', 0x2f6fa0); building(-226, 132, 18, 18, 18, 'beige', 0x2f6fa0);
  privateSector(-325 + I, -170 - I, 160, W1);

  // --- запад: частный сектор + школа ---
  low(-275, 55, 40, 16, 3, 'brick', 0xb8433a); low(-292, 35, 12, 26, 3, 'brick', 0xb8433a);   // школа (буквой Г)
  privateSector(-325 + I, -170 - I, -97 + I, -I);
  privateSector(-325 + I, -170 - I, -170 + I, -97 - I);
  privateSector(-325 + I, -170 - I, W0, -170 - I);
  { // у школы — двор и дома по краям
    addUW(yard, -325 + I, -170 - I, I, 92 - I);
    for (let u = -232; u < -185; u += 16) low(u, 75, 11, 10, 2, rnd() < 0.5 ? 'house' : 'house2');
    for (let u = -232; u < -185; u += 16) low(u, 18, 11, 10, 2, rnd() < 0.5 ? 'house' : 'house2');
  }

  // --- юг, западнее проспекта: пятиэтажки с синими крышами и девятиэтажка ---
  addUW(yard, -170 + I, -IA, -170 + I, -97 - I);
  low(-40, -134, 13, 52, 5, 'panel', 0x3d5f9e, 0.18); low(-75, -134, 13, 52, 5, 'panel', 0x3a6a8a, 0.18);
  building(-125, -120, 44, 13, 9, 'panel');
  low(-125, -150, 30, 12, 2, 'shop', 0x8a3a35);
  addUW(yard, -170 + I, -IA, W0, -170 - I);
  low(-45, -200, 13, 30, 5, 'panel', 0x3d5f9e, 0.18); low(-100, -195, 40, 13, 5, 'beige', 0x3a6a8a, 0.18);

  // --- восток, A…вокзальная: административные здания, синяя крыша ---
  addUW(yard, IA, 110 - I, 92 + I, 185 - I);
  low(65, 150, 34, 22, 3, 'white', 0x3d5f9e); low(40, 112, 20, 12, 2, 'brick', 0xb8433a); low(80, 112, 18, 12, 2, 'brick', 0xa8473b);
  for (let k = 0; k < 12; k++) { const u = 20 + rnd() * 80, w = 100 + rnd() * 80; if (freeAt(-u, w, 2)) trees.push(P(u, w)); }

  // --- восток, B…A: красные крыши вдоль улиц, плотно ---
  addUW(yard, IA, 110 - I, I, 92 - I);
  [[32, 75, 18, 12], [55, 75, 18, 12], [80, 74, 20, 12], [30, 45, 14, 20], [70, 40, 24, 14], [92, 20, 14, 18], [40, 17, 22, 12], [62, 17, 14, 12]].forEach(([u, w, a, b]) => low(u, w, a, b, 2 + (rnd() < 0.4 ? 1 : 0), rnd() < 0.5 ? 'brick' : 'house', rnd() < 0.7 ? 0xb8433a : 0x8a3a35));

  // --- мечеть в парке (восточнее улицы E1) ---
  addUW(parks, 110 + I, 240 - I, I, 185 - I);
  mosque = { x: -170, z: 98 };
  fountains.push(P(170, 40));
  addUW(paving, 160, 180, I, 185 - I); addUW(paving, 110 + I, 240 - I, 32, 48); addUW(paving, 110 + I, 240 - I, 150, 160);
  for (let k = 0; k < 26; k++) { const u = 120 + rnd() * 110, w = 12 + rnd() * 165; if (Math.abs(u - 170) > 30 && freeAt(-u, w, 2)) trees.push(P(u, w)); }

  // --- восток, C…B: торговые 2–3 эт., жёлтое здание, пятиэтажка у проспекта ---
  addUW(yard, IA, 240 - I, -97 + I, -I);
  low(30, -50, 12, 56, 5, 'panel', 0x3d5f9e, 0.18);
  low(75, -40, 7, 34, 2, 'yellow', 0xd9c46a, 0.15);
  [[60, -78, 22, 12], [95, -75, 16, 14], [125, -20, 14, 12], [150, -25, 18, 14], [180, -20, 16, 12], [205, -30, 18, 20], [130, -70, 26, 14], [170, -72, 20, 14], [205, -72, 18, 12], [100, -30, 12, 14]]
    .forEach(([u, w, a, b]) => low(u, w, a, b, 2 + (rnd() < 0.5 ? 1 : 0), ['brick', 'house', 'shop', 'house2'][Math.floor(rnd() * 4)]));

  // --- восток, D…C: рынок — длинные ряды под одной крышей ---
  addUW(yard, IA, 240 - I, -170 + I, -97 - I);
  for (let w = -112; w > -162; w -= 12) low(185, w, 70, 7.5, 1, 'shop', 0x6d5446, 0.12);
  low(45, -130, 30, 24, 3, 'shop', 0x8a3a35); low(95, -150, 34, 14, 2, 'brick', 0xb8433a); low(95, -115, 30, 12, 2, 'white', 0xc0503f);
  addUW(yard, IA, 240 - I, W0, -170 - I);
  for (let w = -185; w > -210; w -= 12) low(185, w, 70, 7.5, 1, 'shop', 0x6d5446, 0.12);
  low(50, -195, 34, 14, 3, 'brick', 0xb8433a);

  // --- северо-восток: вокзал и железная дорога ---
  addUW(yard, IA, 240 - I, 185 + I, 222);
  low(150, 205, 70, 14, 2, 'white', 0x3f7f5a, 0.2);     // вокзал
  low(60, 205, 26, 12, 2, 'house2', 0x3d5f9e);
  const rails = new FlatBatch(0.03, 4);
  addUW(rails, -IA + 24, U1 + 60, 226, 252);
  group.add(rails.mesh(new THREE.MeshStandardMaterial({ color: 0x6b6459, roughness: 1 })));
  const railMat = new THREE.MeshStandardMaterial({ color: 0x8a8d90, metalness: 0.8, roughness: 0.4 });
  const rb = new BoxBatch();
  for (const tw of [232, 239, 246]) for (const o of [-0.76, 0.76]) { const [x0, z0] = P(-IA + 24, tw + o), [x1] = P(U1 + 60, tw + o); rb.add((x0 + x1) / 2, 0.12, z0, Math.abs(x1 - x0), 0.16, 0.12, [4, 4]); }
  rb.addTo(group, 'w', railMat, false); rb.addTo(group, 'r', railMat, false);
  // красная электричка на путях
  const train = new BoxBatch();
  for (let i = 0; i < 4; i++) { const [x, z] = P(70 + i * 26, 239); train.add(x, 2.3, z, 25, 3.6, 3.3, [25, 4]); }
  train.addTo(group, 'w', new THREE.MeshStandardMaterial({ color: 0xc4302b, roughness: 0.5, metalness: 0.2 })); train.addTo(group, 'r', new THREE.MeshStandardMaterial({ color: 0x9a9da0, roughness: 0.6 }));
  { const [x0, z0] = P(-IA + 24, 222), [x1] = P(U1 + 60, 222); boxes.push([Math.min(x0, x1), z0 - 0.3, Math.max(x0, x1), 256]); }
  for (let u = -IA + 24; u < U1 + 40; u += 30) fence(u, 223, u + 30, 223);

  group.add(yard.mesh(new THREE.MeshStandardMaterial({ map: tileTex('#5a5c5f', null, 1), roughness: 0.95 })));
  group.add(parks.mesh(grass));
  group.add(paving.mesh(new THREE.MeshStandardMaterial({ map: tileTex('#c9c3b5', 'rgba(90,80,70,.3)', 4), roughness: 0.9 })));

  // ---------------- крыши, купола, мечеть, фонтаны ----------------
  {
    const Q2 = new THREE.Quaternion(), V2 = new THREE.Vector3();
    const capG = new THREE.ConeGeometry(0.62, 0.55, 4, 1); capG.rotateY(Math.PI / 4); capG.translate(0, 0.275, 0);
    const spireG = new THREE.ConeGeometry(0.03, 0.35, 6); spireG.translate(0, 0.72, 0);
    const it = crowns.map((c) => ({ x: c.x, z: c.z, m: new THREE.Matrix4().compose(V2.set(c.x, c.y, c.z), Q2.identity(), new THREE.Vector3(c.s, c.s * 0.9, c.s)), c: new THREE.Color(c.c) }));
    const shiny = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.55, envMapIntensity: 1.4 });
    instancedChunks(group, capG, shiny, it, true, true);
    instancedChunks(group, spireG, new THREE.MeshStandardMaterial({ color: 0xd9c27a, roughness: 0.3, metalness: 0.9 }), it, false);
    // купола на башнях (как белые купола на снимке) — барабан + полусфера + шпиль
    const dG = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); dG.translate(0, 0.55, 0);
    const drumG = new THREE.CylinderGeometry(1.05, 1.05, 0.55, 20); drumG.translate(0, 0.27, 0);
    const di = domes.map((d) => ({ x: d.x, z: d.z, m: new THREE.Matrix4().compose(V2.set(d.x, d.y, d.z), Q2.identity(), new THREE.Vector3(d.s, d.s, d.s)), c: new THREE.Color(d.c) }));
    instancedChunks(group, dG, shiny, di, true, true);
    instancedChunks(group, drumG, new THREE.MeshStandardMaterial({ color: 0xe9e6de, roughness: 0.7 }), di, true);
    // вальмовые крыши невысоких домов
    const hG = new THREE.ConeGeometry(0.71, 1, 4, 1); hG.rotateY(Math.PI / 4); hG.translate(0, 0.5, 0);
    const hit = hroofs.map((r) => ({ x: r.x, z: r.z, m: new THREE.Matrix4().compose(V2.set(r.x, r.y, r.z), Q2.identity(), new THREE.Vector3(r.w, Math.min(r.w, r.d) * r.p, r.d)), c: new THREE.Color(r.c) }));
    instancedChunks(group, hG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), hit, true, true);
    // мечеть: вытянутый белый объём, главный купол, малые купола, 4 минарета
    if (mosque) {
      const mg = new THREE.Group(); mg.position.set(mosque.x, 0, mosque.z);
      const white = new THREE.MeshStandardMaterial({ color: 0xf1efe9, roughness: 0.6 });
      const domeM = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, roughness: 0.25, metalness: 0.4, envMapIntensity: 1.4 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xd9b860, roughness: 0.3, metalness: 0.9 });
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; mg.add(m); return m; };
      add(new THREE.BoxGeometry(28, 12, 44), white, 0, 6, 0);
      add(new THREE.BoxGeometry(18, 7, 10), white, 0, 3.5, 26);       // портал входа
      add(new THREE.CylinderGeometry(9, 9, 3, 24), white, 0, 13.5, -6);
      add(new THREE.SphereGeometry(9, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), domeM, 0, 15, -6);
      add(new THREE.ConeGeometry(0.45, 3.5, 8), gold, 0, 25.5, -6);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
        add(new THREE.SphereGeometry(3, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), domeM, a * 9, 12, b * 12 - 2);
        add(new THREE.CylinderGeometry(1.1, 1.4, 38, 12), white, a * 15.5, 19, b * 23.5);
        add(new THREE.CylinderGeometry(1.9, 1.9, 1.3, 12), white, a * 15.5, 30, b * 23.5);
        add(new THREE.CylinderGeometry(1.6, 1.6, 1.0, 12), white, a * 15.5, 35, b * 23.5);
        add(new THREE.ConeGeometry(1.15, 5.5, 12), domeM, a * 15.5, 40.5, b * 23.5);
        circles.push([mosque.x + a * 15.5, mosque.z + b * 23.5, 1.6]);
      });
      boxes.push([mosque.x - 14.5, mosque.z - 22.5, mosque.x + 14.5, mosque.z + 31.5]);
      group.add(mg);
    }
    fountains.forEach(([x, z]) => {
      const f = new THREE.Group(); f.position.set(x, 0, z);
      const stone = new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.7 });
      const water = new THREE.MeshStandardMaterial({ color: 0x4f8fb5, roughness: 0.05, metalness: 0.3, envMapIntensity: 1.5 });
      const m1 = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.3, 0.7, 24), stone); m1.position.y = 0.35;
      const m2 = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.1, 24), water); m2.position.y = 0.66;
      const m3 = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 2.2, 12), stone); m3.position.y = 1.1;
      f.add(m1, m2, m3); group.add(f); circles.push([x, z, 5.3]);
    });
  }
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x5c5e60, roughness: 0.95 });
  Object.entries(batches).forEach(([k, B]) => {
    const glass = k === 'glass';
    B.addTo(group, 'w', new THREE.MeshStandardMaterial({ map: styles[k], roughness: glass ? 0.15 : 0.85, metalness: glass ? 0.5 : 0, envMapIntensity: glass ? 1.4 : 0.6 }));
    B.addTo(group, 'r', roofMat);
  });
  tech.addTo(group, 'w', new THREE.MeshStandardMaterial({ color: 0x8d9093, roughness: 0.9 })); tech.addTo(group, 'r', roofMat);

  // фон за краем: частный сектор и пара высоток, дальше — горы
  const [cxM, czM] = P((U0 + U1) / 2, (W0 + W1) / 2), RX = (U1 - U0) / 2, RZ = (W1 - W0) / 2;
  {
    const far = new BoxBatch();
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2, rx = RX + 40 + rnd() * 90, rz = RZ + 40 + rnd() * 90;
      const tall = rnd() < 0.15, w = tall ? 18 : 10 + rnd() * 10, h = tall ? 30 + rnd() * 20 : 4 + rnd() * 4, d = tall ? 18 : 10 + rnd() * 8;
      far.add(cxM + Math.sin(a) * rx, h / 2, czM + Math.cos(a) * rz, w, h, d);
    }
    far.addTo(group, 'w', new THREE.MeshStandardMaterial({ map: styles.house, roughness: 0.9 }), false);
    far.addTo(group, 'r', new THREE.MeshStandardMaterial({ color: 0x9a4a3c, roughness: 0.9 }), false);
    // хребет на горизонте (как на фото — гора за городом)
    const hillM = new THREE.MeshStandardMaterial({ color: 0x6f7f68, roughness: 1, flatShading: true, fog: false });
    for (let i = 0; i < 7; i++) {
      const g = new THREE.ConeGeometry(220 + rnd() * 160, 70 + rnd() * 60, 7); const m = new THREE.Mesh(g, hillM);
      m.position.set(cxM - 300 + i * 110 + rnd() * 40, 25, czM + 470 + rnd() * 60); m.scale.z = 0.5; group.add(m);
    }
  }

  // ---------------- фонари и деревья вдоль улиц ----------------
  freeSegs(AV, W0, W1, -MED, MED, 6).forEach(([a, b]) => { for (let w = a + 6; w < b - 4; w += 32) lamps.push([0, w, 2]); });
  [-1, 1].forEach((s) => freeSegs(AV, W0, W1, s > 0 ? AVH : -AVH - SW, s > 0 ? AVH + SW : -AVH, 6).forEach(([a, b]) => {
    for (let w = a + 10; w < b - 4; w += 32) { const [x] = P(s * (AVH + 0.8), 0); lamps.push([x, w, s > 0 ? 1 : -1]); }
    for (let w = a + 4; w < b - 2; w += 11) { const [x] = P(s * (AVH + SW - 1.2), 0); trees.push([x, w]); }
  }));
  roads.forEach((r) => {
    if (r.id === 'AV') return;
    const lo = r.ns ? Math.max(r.a, W0) : Math.max(r.a, U0), hi = r.ns ? Math.min(r.b, W1) : Math.min(r.b, U1);
    freeSegs(r, lo, hi, r.c + r.h, r.c + r.h + r.walk, 6).forEach(([a, b]) => {
      for (let t = a + 8; t < b - 4; t += 36) {
        if (r.ns) { const [x, z] = P(r.c + r.h + 0.7, t); lamps.push([x, z, 1]); }
        else { const [x, z] = P(t, r.c + r.h + 0.7); lamps.push([x, z, 0]); }
      }
    });
  });
  // фонари: dir 2 — двойной (разделительная), 1/-1 — консоль к дороге по x, 0 — по z
  const pole = new THREE.MeshStandardMaterial({ color: 0x4a4f55, roughness: 0.5, metalness: 0.6 });
  const head = new THREE.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xfff1d0, emissiveIntensity: 0.6, roughness: 0.4 });
  const poleG = new THREE.CylinderGeometry(0.08, 0.13, 9, 8); poleG.translate(0, 4.5, 0);
  const armG = new THREE.BoxGeometry(0.08, 0.08, 1.8); armG.translate(0, 8.9, 0.9);
  const headG = new THREE.BoxGeometry(0.4, 0.14, 0.75); headG.translate(0, 8.82, 1.75);
  const arms = []; lamps.forEach(([x, z, dir]) => {
    circles.push([x, z, 0.3]);
    const dirs = dir === 2 ? [Math.PI / 2, -Math.PI / 2] : dir === 0 ? [Math.PI] : [dir > 0 ? Math.PI / 2 : -Math.PI / 2];
    dirs.forEach((a) => arms.push([x, z, a]));
  });
  const Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  const mat4 = (x, z, a, s) => new THREE.Matrix4().compose(V.set(x, 0, z), Q.setFromAxisAngle(UP, a), s || S1);
  instancedChunks(group, poleG, pole, lamps.map(([x, z]) => ({ x, z, m: mat4(x, z, 0) })), true);
  const armIt = arms.map(([x, z, a]) => ({ x, z, m: mat4(x, z, a) }));
  instancedChunks(group, armG, pole, armIt, true);
  instancedChunks(group, headG, head, armIt, false);

  const trunkG = new THREE.CylinderGeometry(0.12, 0.18, 2.4, 6); trunkG.translate(0, 1.2, 0);
  const crownG = new THREE.IcosahedronGeometry(1.7, lowSpec ? 0 : 1); crownG.translate(0, 3.6, 0);
  const treeIt = trees.map(([x, z]) => {
    const s = 0.75 + rnd() * 0.6;
    circles.push([x, z, 0.35 * s]);
    return { x, z, m: mat4(x, z, rnd() * 6.28, new THREE.Vector3(s, s * (0.9 + rnd() * 0.3), s)), c: new THREE.Color().setHSL(0.22 + rnd() * 0.08, 0.45, 0.26 + rnd() * 0.1) };
  });
  instancedChunks(group, trunkG, new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 1 }), treeIt, true);
  instancedChunks(group, crownG, new THREE.MeshStandardMaterial({ color: 0x4f7a34, roughness: 0.9, flatShading: true }), treeIt, true, true);

  // невидимые стены по краю плана
  const [bx0, bz0, bx1, bz1] = rectUW(U0, U1, W0, W1);
  boxes.push([bx0 - 50, bz0 - 50, bx0, bz1 + 50], [bx1, bz0 - 50, bx1 + 50, bz1 + 50], [bx0, bz0 - 50, bx1, bz0], [bx0, bz1, bx1, bz1 + 50]);

  // старт: на проспекте у «Гудермес-Сити», по правой стороне, лицом на север
  const sp = P(MED + PW / 2, -45);
  return { group, boxes, circles, spawn: [sp[0], sp[1], 0], fogFar: 560 };
}

// столкновение машины с картой: три круга вдоль кузова против прямоугольников и столбов
function collideMap(veh, map, cfg) {
  if (!map) return 0;
  const r = (cfg.width || 1.8) * 0.5, half = (cfg.length || 4.5) * 0.5 - r;
  const sh = Math.sin(veh.heading), ch = Math.cos(veh.heading);
  let hit = 0;
  for (const off of [half, 0, -half]) {
    const px = veh.x + sh * off, pz = veh.z + ch * off;
    let nx = 0, nz = 0, pen = 0;
    for (const b of map.boxes) {
      if (px < b[0] - r || px > b[2] + r || pz < b[1] - r || pz > b[3] + r) continue;
      const qx = Math.min(Math.max(px, b[0]), b[2]), qz = Math.min(Math.max(pz, b[1]), b[3]);
      let dx = px - qx, dz = pz - qz, d = Math.hypot(dx, dz);
      if (d === 0) {     // центр внутри — выталкиваем к ближайшей стороне
        const opts = [[px - b[0], -1, 0], [b[2] - px, 1, 0], [pz - b[1], 0, -1], [b[3] - pz, 0, 1]].sort((a, c) => a[0] - c[0])[0];
        dx = opts[1]; dz = opts[2]; d = -opts[0];
      } else { dx /= d; dz /= d; }
      if (d < r) { const p = r - d; if (p > pen) { pen = p; nx = dx; nz = dz; } }
    }
    for (const c of map.circles) {
      const dx = px - c[0], dz = pz - c[1], d = Math.hypot(dx, dz), rr = r * 0.8 + c[2];
      if (d < rr && d > 1e-6 && rr - d > pen) { pen = rr - d; nx = dx / d; nz = dz / d; }
    }
    if (pen > 0) {
      veh.x += nx * pen; veh.z += nz * pen;
      let vx = veh.u * sh + veh.v * ch, vz = veh.u * ch - veh.v * sh;
      const vn = vx * nx + vz * nz;
      if (vn < 0) {
        vx -= nx * vn * 1.25; vz -= nz * vn * 1.25;           // гасим удар + лёгкий отскок
        vx *= 0.85; vz *= 0.85;
        veh.u = vx * sh + vz * ch; veh.v = vx * ch - vz * sh; veh.r *= 0.6;
        hit = Math.max(hit, -vn);
      }
    }
  }
  return hit;
}

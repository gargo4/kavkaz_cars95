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

function buildGudermes(asphaltMap, lowSpec) {
  const group = new THREE.Group(), boxes = [], circles = [];
  const rnd = mapRand(95);
  const X = 200, Z = 330;                       // границы карты
  const PW = 9.5, MED = 2.5, SW = 5;            // проспект: полуширина проезжей части + разделительная, тротуар
  const SX = [-110, 110], SZ = [-240, -120, 0, 120, 240], SR = 4.5, SSW = 3;   // улицы двухполосные, как в Гудермесе   // улицы: x / z, полуширина, тротуар

  // --- земля, дороги, тротуары ---
  const grass = new THREE.MeshStandardMaterial({ map: tileTex('#5d7a3e', null, 1), roughness: 1 });
  grass.map.repeat.set(1, 1);
  const base = new FlatBatch(0, 6); base.rect(-X - 120, -Z - 120, X + 120, Z + 120);
  group.add(base.mesh(grass));
  const road = new FlatBatch(0.02, 5), walk = new FlatBatch(0.035, 2), yard = new FlatBatch(0.025, 5);
  road.rect(-PW - MED, -Z, PW + MED, Z);
  SX.forEach((x) => road.rect(x - SR, -Z, x + SR, Z));
  SZ.forEach((z) => road.rect(-X, z - SR, X, z + SR));
  // тротуары вдоль проспекта и улиц
  // отрезки [lo, hi] без перекрёстков: тротуар/газон не идут поперёк дороги
  const segs = (lo, hi, cuts) => { const out = []; let a = lo; cuts.slice().sort((p, q) => p[0] - q[0]).forEach(([c0, c1]) => { if (c0 > a) out.push([a, Math.min(c0, hi)]); a = Math.max(a, c1); }); if (a < hi) out.push([a, hi]); return out; };
  const zCuts = SZ.map((z) => [z - SR, z + SR]);
  const xCuts = [[-PW - MED, PW + MED], ...SX.map((x) => [x - SR, x + SR])];
  [-1, 1].forEach((s) => {
    const pa = s > 0 ? PW + MED : -PW - MED - SW, pb = s > 0 ? PW + MED + SW : -PW - MED;
    segs(-Z, Z, zCuts).forEach(([a, b]) => walk.rect(pa, a, pb, b));
    SX.forEach((x) => segs(-Z, Z, zCuts).forEach(([a, b]) => walk.rect(x + s * SR + (s > 0 ? 0 : -SSW), a, x + s * SR + (s > 0 ? SSW : 0), b)));
    SZ.forEach((z) => segs(-X, X, xCuts).forEach(([a, b]) => walk.rect(a, z + s * SR + (s > 0 ? 0 : -SSW), b, z + s * SR + (s > 0 ? SSW : 0))));
  });
  const asph = new THREE.MeshStandardMaterial({ map: asphaltMap, roughness: 0.9 });
  const asphMap = asphaltMap.clone(); asphMap.repeat.set(1, 1); asphMap.needsUpdate = true; asph.map = asphMap;
  group.add(road.mesh(asph));
  group.add(walk.mesh(new THREE.MeshStandardMaterial({ map: tileTex('#9c9a94', 'rgba(60,60,60,.35)', 4), roughness: 0.95 })));

  // разделительная: газон + бордюр
  // разделительная — с разрывами на перекрёстках (можно повернуть налево / развернуться)
  const medCuts = SZ.map((z) => [z - SR - 3, z + SR + 3]);
  const med = new FlatBatch(0.05, 3), kerb = new FlatBatch(0.045, 1);
  segs(-Z, Z, medCuts).forEach(([a, b]) => { med.rect(-MED + 0.3, a + 0.3, MED - 0.3, b - 0.3); kerb.rect(-MED, a, -MED + 0.3, b); kerb.rect(MED - 0.3, a, MED, b); kerb.rect(-MED, a, MED, a + 0.3); kerb.rect(-MED, b - 0.3, MED, b); });
  group.add(med.mesh(grass));
  group.add(kerb.mesh(new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.8 })));

  // разметка: прерывистые между полосами, сплошные по краю, зебры у перекрёстков
  const paint = new FlatBatch(0.03, 1), pm = new THREE.MeshBasicMaterial({ color: 0xe9e9e2, toneMapped: false });
  const crossing = (z) => Math.min(...SZ.map((c) => Math.abs(z - c))) < SR + 7;
  [-1, 1].forEach((s) => {
    const xl = s * (MED + PW / 2);
    for (let z = -Z; z < Z; z += 9) if (!crossing(z) && !crossing(z + 4)) paint.rect(xl - 0.08, z, xl + 0.08, z + 4);
    const xe = s * (MED + PW - 0.4);
    for (let z = -Z; z < Z; z += 2) if (!crossing(z)) paint.rect(xe - 0.08, z, xe + 0.08, z + 2);
  });
  SZ.forEach((z) => { [-1, 1].forEach((s) => {
    for (let x = -PW - MED + 0.5; x < PW + MED - 0.5; x += 1.2) paint.rect(x, z + s * (SR + 1) - 1.6 * (s > 0 ? 0 : 1), x + 0.6, z + s * (SR + 1) + 1.6 * (s > 0 ? 1 : 0));
  }); });
  SX.forEach((x) => { for (let z = -Z; z < Z; z += 9) if (!crossing(z) && !crossing(z + 4)) paint.rect(x - 0.08, z, x + 0.08, z + 4); });
  SZ.forEach((z) => { for (let x = -X; x < X; x += 9) if (Math.abs(x) > PW + MED + 6 && SX.every((c) => Math.abs(x - c) > SR + 6)) paint.rect(x, z - 0.08, x + 4, z + 0.08); });
  group.add(paint.mesh(pm));

  // --- здания ---
  const styles = {
    panel: facadeTex('#a3a6a8', '#2d3a46', { balcony: 'rgba(80,80,80,.45)' }),
    beige: facadeTex('#d9c7a6', '#293848'),
    white: facadeTex('#e4e3de', '#253545', { balcony: 'rgba(160,150,140,.5)' }),
    terra: facadeTex('#b97a5e', '#2b3644'),
    grey: facadeTex('#7f858c', '#1f2c38'),
    glass: facadeTex('#5b6b78', '#2f5a80', { curtain: true }),
    cityW: facadeTex('#ecebe6', '#1f6b62', { balcony: 'rgba(31,110,100,.55)' }),     // «Гудермес-Сити»: светлые, зелёное стекло
    cityB: facadeTex('#dccbaa', '#1d5f70', { balcony: 'rgba(30,95,112,.5)' }),
    glassG: facadeTex('#4f6a66', '#1c6a5c', { curtain: true }),      // зелёное стекло вертикальных вставок
    house: facadeTex('#e3d6bd', '#3a4450'),
    house2: facadeTex('#f0eee8', '#3a4450'),
  };
  const crowns = [], hroofs = [];         // «шапки» высоток и крыши частных домов (инстансы)
  const batches = {}; Object.keys(styles).forEach((k) => { batches[k] = new BoxBatch(); });
  const tech = new BoxBatch();
  const FL = 3.1;
  function building(cx, cz, w, d, floors, style, crown) {
    const h = floors * FL + 1.2;                       // +цоколь
    const B = batches[style];
    B.add(cx, h / 2, cz, w, h, d);
    // парапет по краю крыши
    const pt = 0.25, ph = 0.9;
    B.add(cx, h + ph / 2, cz - d / 2 + pt / 2, w, ph, pt, [3.2, 30], 0.88);
    B.add(cx, h + ph / 2, cz + d / 2 - pt / 2, w, ph, pt, [3.2, 30], 0.88);
    B.add(cx - w / 2 + pt / 2, h + ph / 2, cz, pt, ph, d - 2 * pt, [3.2, 30], 0.88);
    B.add(cx + w / 2 - pt / 2, h + ph / 2, cz, pt, ph, d - 2 * pt, [3.2, 30], 0.88);
    // машинное отделение лифта и пара блоков на крыше
    if (floors >= 9) tech.add(cx + (rnd() - 0.5) * w * 0.3, h + 1.6, cz + (rnd() - 0.5) * d * 0.3, Math.min(6, w * 0.3), 3.2, Math.min(5, d * 0.3), [4, 4]);
    for (let i = 0; i < 2; i++) tech.add(cx + (rnd() - 0.5) * w * 0.6, h + 0.5, cz + (rnd() - 0.5) * d * 0.6, 1.4, 1, 1, [4, 4]);
    boxes.push([cx - w / 2 - 0.6, cz - d / 2 - 0.6, cx + w / 2 + 0.6, cz + d / 2 + 0.6]);   // с учётом цоколя/выступов
    if (crown) crowns.push({ x: cx, z: cz, y: h + 0.9, s: Math.min(w, d), c: crown });
    relief(B, cx, cz, w, d, h, floors, style);
  }
  // рельеф фасадов: выступающие эркеры/вставки, карнизы, цоколь, лоджии
  const FLAT = [3.2, 30], WALLV = 0.88;      // кусок текстуры без окон — «стена»
  function relief(B, cx, cz, w, d, h, floors, style) {
    const city = style === 'cityW' || style === 'cityB';
    // цоколь: на метр шире, высотой в два этажа (у высоток) или один
    const ph = floors >= 9 ? 2 * FL : FL;
    batches[style === 'glass' ? 'grey' : style].add(cx, ph / 2, cz, w + 1.0, ph, d + 1.0, FLAT, 0.5);
    // карнизы: тонкие пояса по периметру каждые 4–5 этажей и по верху
    const step = floors >= 12 ? 4 : 5;
    for (let f = step; f < floors; f += step) B.add(cx, 1.2 + f * FL, cz, w + 0.6, 0.35, d + 0.6, FLAT, WALLV);
    B.add(cx, h - 0.2, cz, w + 0.9, 0.5, d + 0.9, FLAT, WALLV);
    if (city || style === 'glass') {
      // «Гудермес-Сити»: по центру каждой стороны — выступающая вставка зелёного стекла на всю высоту
      const G = batches[style === 'glass' ? 'grey' : 'glassG'];
      const bw = w * 0.34, bd = d * 0.34, out = 1.0, hh = h - ph - 0.6, yy = ph + hh / 2;
      G.add(cx, yy, cz + d / 2 + out / 2, bw, hh, out, [3.2, 3.1]);
      G.add(cx, yy, cz - d / 2 - out / 2, bw, hh, out, [3.2, 3.1]);
      G.add(cx + w / 2 + out / 2, yy, cz, out, hh, bd, [3.2, 3.1]);
      G.add(cx - w / 2 - out / 2, yy, cz, out, hh, bd, [3.2, 3.1]);
      // угловые пилоны чуть выступают
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add(cx + sx * (w / 2 - 1.2), h / 2 + 0.3, cz + sz * (d / 2 - 1.2), 2.8, h + 0.6, 2.8, FLAT, WALLV);
      return;
    }
    if (floors >= 12) {
      // новостройки: два эркера на длинных сторонах
      const long = w >= d, L = long ? w : d, ew = Math.min(6, L * 0.22), out = 0.9, eh = h - ph, ey = ph + eh / 2;
      for (const k of [-0.25, 0.25]) for (const sd of [-1, 1]) {
        if (long) B.add(cx + k * L, ey, cz + sd * (d / 2 + out / 2), ew, eh, out);
        else B.add(cx + sd * (w / 2 + out / 2), ey, cz + k * L, out, eh, ew);
      }
      return;
    }
    // девяти- и пятиэтажки: лоджии — плиты с ограждением на длинных фасадах
    const long = w >= d, L = (long ? w : d) * 0.8, out = 1.2;
    for (let f = 1; f < floors; f++) {
      const y = 1.2 + f * FL;
      for (const sd of [-1, 1]) {
        if (long) { B.add(cx, y + 0.1, cz + sd * (d / 2 + out / 2), L, 0.2, out, FLAT, WALLV); B.add(cx, y + 0.6, cz + sd * (d / 2 + out - 0.06), L, 1.0, 0.12, FLAT, WALLV); }
        else { B.add(cx + sd * (w / 2 + out / 2), y + 0.1, cz, out, 0.2, L, FLAT, WALLV); B.add(cx + sd * (w / 2 + out - 0.06), y + 0.6, cz, 0.12, 1.0, L, FLAT, WALLV); }
      }
    }
  }
  // частный дом: 1–2 этажа, крыша-пирамида (красная/синяя/зелёная — как на спутнике)
  const ROOFC = [0xb8433a, 0xc0503f, 0x3d5f9e, 0x3f7f5a, 0x8a3a35, 0x5a6f8c];
  function house(cx, cz, w, d) {
    const fl = rnd() < 0.6 ? 2 : 1, h = fl * 3 + 0.6;
    batches[rnd() < 0.5 ? 'house' : 'house2'].add(cx, h / 2, cz, w, h, d, [3.2, 3]);
    hroofs.push({ x: cx, z: cz, y: h, w: w + 0.8, d: d + 0.8, c: ROOFC[Math.floor(rnd() * ROOFC.length)] });
    boxes.push([cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2]);
  }
  const parks = new FlatBatch(0.03, 3);
  let mosque = null;
  const trees = [], lamps = [];
  // кварталы: между улицами, с отступом от тротуаров
  const xs = [[PW + MED + SW + 4, SX[1] - SR - SSW - 4], [SX[1] + SR + SSW + 4, X - 6]];
  const zs = []; const zEdges = [-Z, ...SZ, Z];
  for (let i = 0; i < zEdges.length - 1; i++) zs.push([zEdges[i] + (i === 0 ? 6 : SR + SSW + 4), zEdges[i + 1] - (i === zEdges.length - 2 ? 6 : SR + SSW + 4)]);
  for (const side of [-1, 1]) for (const [xa, xb] of xs) for (const [za, zb] of zs) {
    const x0 = side > 0 ? xa : -xb, x1 = side > 0 ? xb : -xa, cxB = (x0 + x1) / 2, czB = (za + zb) / 2;
    const W = x1 - x0, D = zb - za;
    const nearProspect = xa < 30;
    const city = nearProspect && czB > -120 && czB < 120;     // «Гудермес-Сити»: башни по обе стороны проспекта
    const mosqueHere = !nearProspect && side > 0 && czB > 0 && czB < 120;
    if (mosqueHere || city) parks.rect(x0, za, x1, zb); else yard.rect(x0, za, x1, zb);
    if (mosqueHere) { mosque = { x: cxB, z: czB }; boxes.push([cxB - 16, czB - 16, cxB + 16, czB + 16]); for (let k = 0; k < 14; k++) trees.push([cxB + (rnd() < 0.5 ? -1 : 1) * (24 + rnd() * 6), czB + (rnd() - 0.5) * D * 0.8]); continue; }
    if (city) {
      // башни 16 эт. с зелёными «шапками», у проспекта — стеклянный бизнес-центр 18 эт. с синей крышей
      const tw = 17, td = 17;
      [[x0 + tw / 2 + 3, za + td / 2 + 3], [x1 - tw / 2 - 3, za + td / 2 + 3], [x0 + tw / 2 + 3, zb - td / 2 - 3], [x1 - tw / 2 - 3, zb - td / 2 - 3]].forEach(([x, z], i) => {
        if (side > 0 && czB > 0 && i === 0) building(x, z, 20, 20, 18, 'glass', 0x2f5f9e);
        else building(x, z, tw, td, 16, (i + (side > 0 ? 0 : 1)) % 2 ? 'cityW' : 'cityB', rnd() < 0.5 ? 0x2a8f7a : 0x2f6fa0);
      });
      for (let k = 0; k < 12; k++) trees.push([cxB + (rnd() - 0.5) * W * 0.35, czB + (rnd() - 0.5) * D * 0.45]);
      continue;
    }
    const kind = nearProspect ? (rnd() < 0.5 ? 'towers' : 'slabs') : (rnd() < 0.7 ? 'houses' : 'low');
    if (kind === 'houses') {        // частный сектор: ряды домов вдоль улиц
      for (let z = za + 6; z < zb - 5; z += 14) for (const ex of [x0 + 7, x1 - 7]) if (rnd() < 0.85) house(ex + (rnd() - 0.5) * 2, z + (rnd() - 0.5) * 2, 8 + rnd() * 4, 8 + rnd() * 3);
      for (let k = 0; k < 8; k++) trees.push([cxB + (rnd() - 0.5) * W * 0.4, czB + (rnd() - 0.5) * D * 0.8]);
      continue;
    }
    if (kind === 'towers') {        // новостройки 12–20 этажей
      const n = 2 + Math.floor(rnd() * 2);
      for (let i = 0; i < n; i++) {
        const w = 16 + rnd() * 8, d = 16 + rnd() * 8;
        const x = x0 + w / 2 + 3 + (i % 2) * Math.max(0, W - w - 6), z = za + d / 2 + 3 + (i >> 1 ? 0 : 1) * Math.max(0, D - d - 6) * (n === 2 ? (i ? 1 : 0) : 1);
        building(x, z, w, d, 12 + Math.floor(rnd() * 9), ['beige', 'white', 'terra', 'grey'][Math.floor(rnd() * 4)]);
      }
    } else if (kind === 'slabs') {   // девятиэтажки вдоль улиц
      building(cxB, za + 7, Math.min(64, W - 6), 12, 9, rnd() < 0.6 ? 'panel' : 'grey');
      building(cxB, zb - 7, Math.min(64, W - 6), 12, rnd() < 0.5 ? 9 : 10, rnd() < 0.5 ? 'panel' : 'beige');
    } else {                         // пятиэтажки
      building(x0 + 8, czB, 12, Math.min(60, D - 8), 5, rnd() < 0.5 ? 'panel' : 'terra');
      building(x1 - 8, czB, 12, Math.min(60, D - 8), 5, 'beige');
    }
    for (let k = 0; k < 7; k++) trees.push([cxB + (rnd() - 0.5) * W * 0.35, czB + (rnd() - 0.5) * D * 0.35]);
  }
  group.add(yard.mesh(new THREE.MeshStandardMaterial({ map: tileTex('#55575a', null, 1), roughness: 0.95 })));
  group.add(parks.mesh(grass));
  {
    const Q2 = new THREE.Quaternion(), V2 = new THREE.Vector3(), UP2 = new THREE.Vector3(0, 1, 0);
    // «шапки» башен: четырёхскатный шатёр + шпиль
    const capG = new THREE.ConeGeometry(0.62, 0.55, 4, 1); capG.rotateY(Math.PI / 4); capG.translate(0, 0.275, 0);
    const spireG = new THREE.ConeGeometry(0.03, 0.35, 6); spireG.translate(0, 0.72, 0);
    const it = crowns.map((c) => ({ x: c.x, z: c.z, m: new THREE.Matrix4().compose(V2.set(c.x, c.y, c.z), Q2.identity(), new THREE.Vector3(c.s, c.s * 0.9, c.s)), c: new THREE.Color(c.c) }));
    const capM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.55, envMapIntensity: 1.3 });
    instancedChunks(group, capG, capM, it, true, true);
    instancedChunks(group, spireG, new THREE.MeshStandardMaterial({ color: 0xd9c27a, roughness: 0.3, metalness: 0.9 }), it, false);
    // крыши частных домов
    const hG = new THREE.ConeGeometry(0.71, 0.32, 4, 1); hG.rotateY(Math.PI / 4); hG.translate(0, 0.16, 0);
    const hit = hroofs.map((r) => ({ x: r.x, z: r.z, m: new THREE.Matrix4().compose(V2.set(r.x, r.y, r.z), Q2.setFromAxisAngle(UP2, 0), new THREE.Vector3(r.w, Math.min(r.w, r.d) * 1.0, r.d)), c: new THREE.Color(r.c) }));
    instancedChunks(group, hG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), hit, true, true);
    // мечеть: белый объём, большой купол, 4 минарета
    if (mosque) {
      const mg = new THREE.Group(); mg.position.set(mosque.x, 0, mosque.z);
      const white = new THREE.MeshStandardMaterial({ color: 0xf1efe9, roughness: 0.6 });
      const domeM = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, roughness: 0.25, metalness: 0.4, envMapIntensity: 1.4 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xd9b860, roughness: 0.3, metalness: 0.9 });
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; mg.add(m); return m; };
      add(new THREE.BoxGeometry(28, 12, 28), white, 0, 6, 0);
      add(new THREE.CylinderGeometry(8.5, 8.5, 3, 24), white, 0, 13.5, 0);
      add(new THREE.SphereGeometry(8.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeM, 0, 15, 0);
      add(new THREE.ConeGeometry(0.4, 3, 8), gold, 0, 25, 0);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
        add(new THREE.SphereGeometry(3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), domeM, a * 9, 12, b * 9);
        add(new THREE.CylinderGeometry(1.1, 1.4, 34, 10), white, a * 15.5, 17, b * 15.5);
        add(new THREE.CylinderGeometry(1.8, 1.8, 1.2, 10), white, a * 15.5, 28, b * 15.5);
        add(new THREE.ConeGeometry(1.15, 5, 10), domeM, a * 15.5, 36.5, b * 15.5);
        circles.push([mosque.x + a * 15.5, mosque.z + b * 15.5, 1.5]);
      });
      group.add(mg);
    }
  }
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x5c5e60, roughness: 0.95 });
  Object.entries(batches).forEach(([k, B]) => {
    const glass = k === 'glass';
    B.addTo(group, 'w', new THREE.MeshStandardMaterial({ map: styles[k], roughness: glass ? 0.15 : 0.85, metalness: glass ? 0.5 : 0, envMapIntensity: glass ? 1.4 : 0.6 }));
    B.addTo(group, 'r', roofMat);
  });
  tech.addTo(group, 'w', new THREE.MeshStandardMaterial({ color: 0x8d9093, roughness: 0.9 })); tech.addTo(group, 'r', roofMat);

  // фон за краем карты: силуэты домов, чтобы не было «края света»
  {
    const far = new BoxBatch();
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2, rx = X + 70 + rnd() * 50, rz = Z + 70 + rnd() * 50;
      const w = 20 + rnd() * 26, h = 12 + rnd() * 34, d = 14 + rnd() * 12;
      far.add(Math.sin(a) * rx, h / 2, Math.cos(a) * rz, w, h, d);
    }
    far.addTo(group, 'w', new THREE.MeshStandardMaterial({ map: styles.panel, roughness: 0.9 }), false);
    far.addTo(group, 'r', roofMat, false);
  }

  // --- фонари: вдоль проспекта (на разделительной двойные) и улиц ---
  for (let z = -Z + 10; z < Z; z += 32) if (!crossing(z)) { lamps.push([0, z, 2]); [-1, 1].forEach((s) => lamps.push([s * (PW + MED + 0.8), z + 16, -s])); }
  SX.forEach((x) => { for (let z = -Z + 20; z < Z; z += 36) if (!crossing(z)) lamps.push([x + SR + 0.7, z, -1]); });
  SZ.forEach((z) => { for (let x = -X + 15; x < X; x += 36) if (Math.abs(x) > PW + MED + 8 && SX.every((c) => Math.abs(x - c) > SR + 8)) lamps.push([x, z + SR + 0.7, 0]); });
  // деревья вдоль тротуаров проспекта и на разделительной
  for (let z = -Z + 6; z < Z; z += 12) if (!crossing(z)) { [-1, 1].forEach((s) => trees.push([s * (PW + MED + SW - 1.2), z])); if ((z / 12 | 0) % 2) trees.push([0, z + 6]); }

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
  const poles = lamps.map(([x, z]) => ({ x, z, m: mat4(x, z, 0) }));
  const armIt = arms.map(([x, z, a]) => ({ x, z, m: mat4(x, z, a) }));
  instancedChunks(group, poleG, pole, poles, true);
  instancedChunks(group, armG, pole, armIt, true);
  instancedChunks(group, headG, head, armIt, false);

  // деревья: ствол + две «шапки»
  const trunkG = new THREE.CylinderGeometry(0.12, 0.18, 2.4, 6); trunkG.translate(0, 1.2, 0);
  const crownG = new THREE.IcosahedronGeometry(1.7, lowSpec ? 0 : 1); crownG.translate(0, 3.6, 0);
  const treeIt = trees.map(([x, z]) => {
    const s = 0.8 + rnd() * 0.5;
    circles.push([x, z, 0.35 * s]);
    return { x, z, m: mat4(x, z, rnd() * 6.28, new THREE.Vector3(s, s * (0.9 + rnd() * 0.3), s)), c: new THREE.Color().setHSL(0.24 + rnd() * 0.06, 0.45, 0.28 + rnd() * 0.08) };
  });
  instancedChunks(group, trunkG, new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 1 }), treeIt, true);
  instancedChunks(group, crownG, new THREE.MeshStandardMaterial({ color: 0x4f7a34, roughness: 0.9, flatShading: true }), treeIt, true, true);

  // невидимые стены по краю карты
  boxes.push([-X - 50, -Z - 50, -X, Z + 50], [X, -Z - 50, X + 50, Z + 50], [-X, -Z - 50, X, -Z], [-X, Z, X, Z + 50]);

  // старт: на проспекте у «Гудермес-Сити», лицом на север
  return { group, boxes, circles, spawn: [-(MED + PW / 2), -40, 0], fogFar: 520 };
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

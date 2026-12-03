// ===================================================== Карта «Шали — центр» (по фото центра города)
// Улица Кадырова (широкая, вдоль z), поперечная главная улица; восточнее — мечеть «Гордость мусульман»
// (белая, большой ребристый купол, 4 минарета, малые купола, площадь-мрамор, парк с хвойными, павильоны с куполами,
// фонтаны). Западнее — «Шали-Сити»: башня с зелёным стеклянным куполом и часами, белые высотки с куполками,
// сквер с дорожками и детской площадкой, большая парковка. Вокруг — частный сектор: дома с воротами и цветными крышами.
function* buildShali(asphaltMap, lowSpec) {
  const group = new THREE.Group(), boxes = boxGrid(), circles = [], lights = [];
  yield;
  const rnd = mapRand(2019);
  yield;
  const X0 = -320, X1 = 320, Z0 = -300, Z1 = 320;
  yield;

  // ---------------- цветные коробки/цилиндры одним мешем на кусок 160 м ----------------
  const VC = {};
  yield;
  let TGT = null;
  yield;   // если задан — примитивы пишутся в этот меш (мечеть, купол башни: у них своя ночная подсветка)
  const vpart = (x, z) => { if (TGT) return TGT; const k = Math.floor(x / 160) + ',' + Math.floor(z / 160); return VC[k] || (VC[k] = { P: [], N: [], C: [] }); };
  yield;
  const col = new THREE.Color();
  yield;
  const tri = (B, a, b, c, n) => { for (const v of [a, b, c]) { B.P.push(v[0], v[1], v[2]); B.N.push(n[0], n[1], n[2]); B.C.push(col.r, col.g, col.b); } };
  yield;
  const box = (cx, cy, cz, w, h, d, c, ry = 0) => {
    col.set(c); const B = vpart(cx, cz), cs = Math.cos(ry), sn = Math.sin(ry), hw = w / 2, hh = h / 2, hd = d / 2;
    const T = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs], R = (x, y, z) => [x * cs + z * sn, y, -x * sn + z * cs];
    const F = [[[1, 0, 0], [[hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd], [hw, -hh, hd]]], [[-1, 0, 0], [[-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd], [-hw, -hh, -hd]]],
      [[0, 1, 0], [[-hw, hh, -hd], [-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd]]], [[0, 0, 1], [[hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd], [-hw, -hh, hd]]], [[0, 0, -1], [[-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd], [hw, -hh, -hd]]]];
    for (const [n, q] of F) { const nn = R(...n), p = q.map((v) => T(...v)); tri(B, p[0], p[2], p[1], nn); tri(B, p[0], p[3], p[2], nn); }
  };
  yield;
  const cyl = (cx, cy, cz, r0, r1, h, c, seg = 12) => {   // cy — низ
    col.set(c); const B = vpart(cx, cz);
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const p = [[cx + c0 * r0, cy, cz + s0 * r0], [cx + c1 * r0, cy, cz + s1 * r0], [cx + c1 * r1, cy + h, cz + s1 * r1], [cx + c0 * r1, cy + h, cz + s0 * r1]];
      const n = [Math.cos((a0 + a1) / 2), (r0 - r1) / h * 0.5, Math.sin((a0 + a1) / 2)];
      tri(B, p[0], p[2], p[1], n); tri(B, p[0], p[3], p[2], n);
      tri(B, [cx, cy + h, cz], p[2], p[3], [0, 1, 0]);
    }
  };
  yield;
  const gable = (cx, cy, cz, w, d, h, c, ry = 0) => {   // двускатная крыша вдоль x
    col.set(c); const B = vpart(cx, cz), cs = Math.cos(ry), sn = Math.sin(ry), T = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs];
    const a = T(-w / 2, 0, -d / 2), b = T(w / 2, 0, -d / 2), e = T(w / 2, 0, d / 2), f = T(-w / 2, 0, d / 2), r0 = T(-w / 2, h, 0), r1 = T(w / 2, h, 0);
    const n1 = [0, 0.7, -0.7], n2 = [0, 0.7, 0.7];
    const rot = (n) => [n[0] * cs + n[2] * sn, n[1], -n[0] * sn + n[2] * cs];
    tri(B, a, r1, b, rot(n1)); tri(B, a, r0, r1, rot(n1)); tri(B, f, e, r1, rot(n2)); tri(B, f, r1, r0, rot(n2));
    tri(B, a, f, r0, rot([-1, 0, 0])); tri(B, b, r1, e, rot([1, 0, 0]));
  };
  yield;
  const dome = (cx, cy, cz, r, c, hk = 1, seg = 14) => {   // полусфера (hk — вытянутость)
    col.set(c); const B = vpart(cx, cz), rings = 6;
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const t0 = j / rings * Math.PI / 2, t1 = (j + 1) / rings * Math.PI / 2, a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
      const P = (t, a) => [cx + Math.cos(t) * Math.cos(a) * r, cy + Math.sin(t) * r * hk, cz + Math.cos(t) * Math.sin(a) * r];
      const n = [Math.cos((t0 + t1) / 2) * Math.cos((a0 + a1) / 2), Math.sin((t0 + t1) / 2), Math.cos((t0 + t1) / 2) * Math.sin((a0 + a1) / 2)];
      tri(B, P(t0, a0), P(t1, a1), P(t0, a1), n); tri(B, P(t0, a0), P(t1, a0), P(t1, a1), n);
    }
  };
  yield;
  const solid = (x0, z0, x1, z1) => boxes.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]);
  yield;
  // =====================================================================================================
  // ПЛАН (север = −z), по фото и карте. Мечеть (10,40) — в центре; севернее неё дугой «скобкой» стоят высотки
  // «Шали-Сити»: по центру башня с часами и синим куполом, по бокам по две высотки, крайние ближе к мечети.
  // Вокруг мечети — парк с газонами и деревьями. Западнее — улица (KAD) и парковка, южнее — главная улица (CEN),
  // за ней ТРЦ «Лейла», ещё южнее — река Басс. Вокруг — плотный частный сектор с садами.
  // =====================================================================================================
  const SX0 = -190, SX1 = 140, SZ0 = -140, SZ1 = 118;
  yield;
  const RIV_Z0 = 238, RIV_Z1 = 258;
  yield;
  const MX = 10, MZ = 40;
  yield;                                   // мечеть
  const inSpecial = (x0, z0, x1, z1) => x1 > SX0 && x0 < SX1 && z1 > SZ0 && z0 < SZ1;
  yield;

  // ---------------- текстурированные батчи (повёрнутые фасады, арки мечети) ----------------
  const TB = {};
  yield;
  const tb = (key, mk) => TB[key] || (TB[key] = { P: [], N: [], U: [], m: mk() });
  yield;
  const pushQ = (T, p, uv, n) => { for (const i of [0, 1, 2, 0, 2, 3]) { T.P.push(...p[i]); T.U.push(...uv[i]); T.N.push(...n); } };
  yield;
  const rbox = (T, cx, cy, cz, w, h, d, ry, mod = [3.2, 3.1]) => {   // коробка без низа и верха, повёрнутая, окна по faceUV
    const cs = Math.cos(ry), sn = Math.sin(ry), hw = w / 2, hd = d / 2;
    const tr = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs], rn = (x, y, z) => [x * cs + z * sn, y, -x * sn + z * cs];
    for (const [n, ax, az, bx, bz, len] of [[[0, 0, 1], -hw, hd, hw, hd, w], [[0, 0, -1], hw, -hd, -hw, -hd, w], [[1, 0, 0], hw, hd, hw, -hd, d], [[-1, 0, 0], -hw, -hd, -hw, hd, d]]) {
      const uv = [faceUV(-len / 2, len, 0, h, mod, 0), faceUV(len / 2, len, 0, h, mod, 0), faceUV(len / 2, len, h, h, mod, 0), faceUV(-len / 2, len, h, h, mod, 0)];
      pushQ(T, [tr(ax, 0, az), tr(bx, 0, bz), tr(bx, h, bz), tr(ax, h, az)], uv, rn(...n));
    }
  };
  yield;
  const quad = (T, cx, cy, cz, w, h, ry, ur = 1, vr = 1) => {     // плоская панель лицом в +z (после поворота ry)
    const cs = Math.cos(ry), sn = Math.sin(ry), tr = (x, y) => [cx + x * cs, cy + y, cz - x * sn];
    pushQ(T, [tr(-w / 2, -h / 2), tr(w / 2, -h / 2), tr(w / 2, h / 2), tr(-w / 2, h / 2)], [[0, 0], [ur, 0], [ur, vr], [0, vr]], [sn, 0, cs]);
  };
  yield;
  // стрельчатая арка (canvas)
  const archPath = (g, x, y, w, h) => { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + h * 0.38); g.quadraticCurveTo(x, y + h * 0.04, x + w / 2, y); g.quadraticCurveTo(x + w, y + h * 0.04, x + w, y + h * 0.38); g.lineTo(x + w, y + h); g.closePath(); };
  yield;
  const marble = (g, W, H, base) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H); const r = mapRand(W * 7 + H);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(150,140,125,${0.05 + r() * 0.08})`; g.lineWidth = 0.6 + r(); g.beginPath(); let x = r() * W, y = r() * H; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  };
  yield;
  const archTex = (kind) => {
    const cv = document.createElement('canvas'), g = cv.getContext('2d');
    if (kind === 'bay') {            // один пролёт стены: пилястры, два яруса стрельчатых окон, золотой пояс
      cv.width = 128; cv.height = 256; marble(g, 128, 256, '#f3efe6');
      g.fillStyle = '#e6dfcf'; g.fillRect(0, 0, 10, 256); g.fillRect(118, 0, 10, 256);
      g.fillStyle = '#c9a24a'; g.fillRect(0, 120, 128, 6); g.fillRect(0, 8, 128, 4);
      for (const [y, h, w] of [[140, 100, 62], [30, 78, 50]]) {
        const x = 64 - w / 2; g.fillStyle = '#d9d1bf'; archPath(g, x - 7, y - 7, w + 14, h + 7); g.fill();
        g.fillStyle = '#263a4d'; archPath(g, x, y, w, h); g.fill();
        g.save(); archPath(g, x, y, w, h); g.clip(); g.strokeStyle = 'rgba(214,180,90,.75)'; g.lineWidth = 2;
        for (let k = -6; k < 12; k++) { g.beginPath(); g.moveTo(x + k * 12, y); g.lineTo(x + k * 12 + 60, y + h); g.stroke(); g.beginPath(); g.moveTo(x + k * 12 + 60, y); g.lineTo(x + k * 12, y + h); g.stroke(); }
        g.restore(); g.strokeStyle = '#c9a24a'; g.lineWidth = 3; archPath(g, x, y, w, h); g.stroke();
      }
    } else if (kind === 'portal') {  // главный портал: большая арка-ниша с сотами-мукарнасами, рамка, пояс орнамента
      cv.width = 256; cv.height = 384; marble(g, 256, 384, '#f3efe6');
      g.fillStyle = '#c9a24a'; g.fillRect(14, 14, 228, 356); g.fillStyle = '#f5f1e8'; g.fillRect(22, 22, 212, 340);
      g.fillStyle = '#1e4a3c'; g.fillRect(30, 30, 196, 34); g.strokeStyle = '#e2c26a'; g.lineWidth = 2.4; const r = mapRand(77);
      for (let x = 38; x < 218; x += 9) { g.beginPath(); g.moveTo(x, 56); g.bezierCurveTo(x + 3, 30 + r() * 10, x + 6, 60, x + 9, 40 + r() * 16); g.stroke(); }
      g.fillStyle = '#d7cdb6'; archPath(g, 44, 78, 168, 290); g.fill();
      g.fillStyle = '#b9c6cc'; archPath(g, 56, 92, 144, 276); g.fill();
      g.save(); archPath(g, 56, 92, 144, 276); g.clip(); g.strokeStyle = 'rgba(120,130,135,.55)'; g.lineWidth = 1.5;
      for (let y = 92; y < 230; y += 14) for (let x = 56 + ((y / 14) % 2) * 7; x < 200; x += 14) { g.beginPath(); g.moveTo(x, y + 14); g.lineTo(x + 7, y); g.lineTo(x + 14, y + 14); g.stroke(); }
      g.restore();
      g.fillStyle = '#263a4d'; archPath(g, 96, 236, 64, 132); g.fill(); g.fillStyle = '#4a3020'; g.fillRect(104, 300, 48, 68);
      g.strokeStyle = '#c9a24a'; g.lineWidth = 4; archPath(g, 56, 92, 144, 276); g.stroke(); archPath(g, 96, 236, 64, 132); g.stroke();
    } else if (kind === 'gal') {     // галерея-аркада (открытые арки)
      cv.width = 128; cv.height = 128; marble(g, 128, 128, '#f3efe6');
      g.fillStyle = '#5d6a70'; archPath(g, 18, 26, 92, 102); g.fill(); g.fillStyle = '#8e9a9e'; archPath(g, 26, 40, 76, 88); g.fill();
      g.strokeStyle = '#c9a24a'; g.lineWidth = 3; archPath(g, 18, 26, 92, 102); g.stroke(); g.fillStyle = '#c9a24a'; g.fillRect(0, 6, 128, 4);
    } else if (kind === 'drum') {    // барабан купола: окна
      cv.width = 128; cv.height = 128; marble(g, 128, 128, '#f3efe6');
      g.fillStyle = '#263a4d'; archPath(g, 40, 22, 48, 90); g.fill(); g.strokeStyle = '#c9a24a'; g.lineWidth = 3; archPath(g, 40, 22, 48, 90); g.stroke();
      g.fillStyle = '#c9a24a'; g.fillRect(0, 118, 128, 6);
    }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  };
  yield;
  const archMat = (kind) => { const t = archTex(kind); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: new THREE.Color(0xfff0d0), emissiveMap: t, emissiveIntensity: 0, side: THREE.DoubleSide }); };
  yield;

  // ---------------- земля, вода, дороги ----------------
  const grass = new THREE.MeshStandardMaterial({ map: tileTex('#5f7d40', null, 1), roughness: 1 });
  yield; grass.userData.grassVar = 1;
  yield;
  const base = new FlatBatch(0, 6);
  yield; base.rect(X0 - 400, Z0 - 400, X1 + 400, RIV_Z0);
  yield; base.rect(X0 - 400, RIV_Z1, X1 + 400, Z1 + 400);
  yield; group.add(base.mesh(grass));
  yield;
  { const bankM = new THREE.MeshStandardMaterial({ color: 0x7d7a5c, roughness: 1 }); bankM.userData.grassVar = 1;
    const wat = new THREE.MeshStandardMaterial({ color: 0x5a8580, roughness: 0.2, metalness: 0.1 }); wat.userData.snowMul = 0;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 800, RIV_Z1 - RIV_Z0), wat); w.rotation.x = -Math.PI / 2; w.position.set(0, -1.8, (RIV_Z0 + RIV_Z1) / 2); group.add(w);
    const bk = new THREE.PlaneGeometry(X1 - X0 + 800, 4.2); for (const [z, a] of [[RIV_Z0 + 1.6, -Math.PI / 2 + 0.7], [RIV_Z1 - 1.6, -Math.PI / 2 - 0.7]]) { yield; const m = new THREE.Mesh(bk, bankM); m.rotation.x = a; m.position.set(0, -0.95, z); group.add(m); } }
  yield;
  const asph = new THREE.MeshStandardMaterial({ map: asphaltMap.clone(), roughness: 0.9 });
  yield; asph.map.needsUpdate = true;
  yield; asph.userData.snowMul = 0.4;
  yield;
  const walkM = new THREE.MeshStandardMaterial({ map: tileTex('#b9b4a8', 'rgba(60,60,60,.3)', 4), roughness: 0.95 });
  yield; walkM.userData.snowMul = 0.6;
  yield;
  const plazaM = new THREE.MeshStandardMaterial({ map: tileTex('#e7e1d4', 'rgba(150,130,100,.35)', 3), roughness: 0.6 });
  yield;
  const road = new FlatBatch(0.02, 5), walk = new FlatBatch(0.035, 2), paint = new FlatBatch(0.03, 1), plaza = new FlatBatch(0.04, 3), park = new FlatBatch(0.05, 3), lot = new FlatBatch(0.025, 5);
  yield;
  const rect = (fb, x0, z0, x1, z1) => fb.rect(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
  yield;
  const roads = [
    { id: 'KAD', ns: true, c: -128, h: 8, walk: 4, a: Z0, b: Z1, wide: true },
    { id: 'CEN', ns: false, c: SZ1, h: 8, walk: 4, a: X0, b: X1, wide: true },
    { id: 'NOR', ns: false, c: SZ0, h: 4.5, walk: 2.5, a: X0, b: X1 },
    { id: 'EAS', ns: true, c: SX1, h: 4.5, walk: 2.5, a: Z0, b: Z1 },
    { id: 'WES', ns: true, c: SX0, h: 4, walk: 2, a: Z0, b: Z1 },
  ];
  yield;
  [-258, 205, 268].forEach((c) => roads.push({ id: 'n' + c, ns: true, c, h: 4, walk: 2, a: Z0, b: Z1 }));
  yield;
  [-222, 192, 292].forEach((c) => roads.push({ id: 'e' + c, ns: false, c, h: 4, walk: 2, a: X0, b: X1 }));
  yield;
  [-60, 50].forEach((c) => roads.push({ id: 'nn' + c, ns: true, c, h: 3.5, walk: 2, a: Z0, b: SZ0 }));
  yield;   // переулки частного сектора
  [-20, 165].forEach((c) => roads.push({ id: 'ns' + c, ns: true, c, h: 3.5, walk: 2, a: SZ1, b: Z1 }));
  yield;
  const crossers = (r) => roads.filter((o) => o.ns !== r.ns && r.c > o.a - 1 && r.c < o.b + 1 && o.c > r.a - 1 && o.c < r.b + 1);
  yield;
  const segs = (r, pad) => {
    const cut = crossers(r).map((o) => [o.c - pad(o), o.c + pad(o)]).sort((p, q) => p[0] - q[0]); const out = []; let t = r.a;
    for (const [c0, c1] of cut) { if (c0 > t) out.push([t, c0]); t = Math.max(t, c1); } if (t < r.b) out.push([t, r.b]); return out;
  };
  yield;
  const strip = (fb, r, o0, o1, t0, t1) => (r.ns ? rect(fb, r.c + o0, t0, r.c + o1, t1) : rect(fb, t0, r.c + o0, t1, r.c + o1));
  yield;
  const sbox = (r, o, t, w, h, len, y, c) => (r.ns ? box(r.c + o, y, t, w, h, len, c) : box(t, y, r.c + o, len, h, w, c));
  yield;   // коробка вдоль улицы
  const curbC = 0xd2d0c8;
  yield;
  roads.forEach((r) => {
    for (const [t0, t1] of (r.ns ? [[r.a, r.b]] : segs(r, (o) => o.h))) strip(road, r, -r.h, r.h, t0, t1);
    for (const [t0, t1] of segs(r, (o) => o.h + o.walk)) {
      strip(walk, r, -r.h - r.walk, -r.h, t0, t1); strip(walk, r, r.h, r.h + r.walk, t0, t1);
      for (const s of [-1, 1]) sbox(r, s * (r.h + 0.1), (t0 + t1) / 2, 0.22, 0.16, t1 - t0, 0.08, curbC);   // бордюры
    }
    if (r.ns) crossers(r).forEach((o) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) rect(walk, r.c + sx * r.h, o.c + sz * o.h, r.c + sx * (r.h + r.walk), o.c + sz * (o.h + o.walk)); });
    for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 1)) {
      if (r.wide) { strip(paint, r, -0.3, -0.12, t0, t1); strip(paint, r, 0.12, 0.3, t0, t1); for (const o of [-r.h / 2, r.h / 2]) for (let t = t0 + 2; t + 3 < t1; t += 9) strip(paint, r, o - 0.08, o + 0.08, t, t + 3); for (const o of [-r.h + 0.5, r.h - 0.5]) strip(paint, r, o - 0.07, o + 0.07, t0, t1); }
      else for (let t = t0 + 2; t + 2 < t1; t += 7) strip(paint, r, -0.07, 0.07, t, t + 2);
    }
    // зебры на перекрёстках широких улиц
    if (r.wide) crossers(r).forEach((o) => { for (const sd of [-1, 1]) { const t = o.c + sd * (o.h + o.walk + 2.2); for (let k = -r.h + 0.6; k < r.h - 0.4; k += 1.2) r.ns ? rect(paint, r.c + k, t - 1.6, r.c + k + 0.6, t + 1.6) : rect(paint, t - 1.6, r.c + k, t + 1.6, r.c + k + 0.6); } });
    // мосты через Басс
    if (r.ns) { box(r.c, -0.55, (RIV_Z0 + RIV_Z1) / 2, (r.h + r.walk) * 2 + 1, 1.1, RIV_Z1 - RIV_Z0 + 4, 0xbdb8ac); for (const s of [-1, 1]) { box(r.c + s * (r.h + r.walk + 0.2), 0.55, (RIV_Z0 + RIV_Z1) / 2, 0.35, 1.1, RIV_Z1 - RIV_Z0 + 4, 0xe2e0d8); for (let z = RIV_Z0 - 2; z <= RIV_Z1 + 2; z += 4) box(r.c + s * (r.h + r.walk + 0.2), 0.7, z, 0.5, 1.4, 0.5, 0xd6d3c9); } }
  });
  yield;
  { const bridgeX = roads.filter((r) => r.ns).map((r) => [r.c - r.h - r.walk, r.c + r.h + r.walk]).sort((a, b) => a[0] - b[0]); let x = X0 - 400;
    for (const [a, b] of bridgeX) { yield; boxes.push([x, RIV_Z0 + 0.5, a, RIV_Z1 - 0.5]); x = b; } boxes.push([x, RIV_Z0 + 0.5, X1 + 400, RIV_Z1 - 0.5]); }
  yield;
  group.add(road.mesh(asph));
  yield; group.add(walk.mesh(walkM));
  yield;
  const paintM = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.7 });
  yield; paintM.userData.snowMul = 0.4;
  yield; group.add(paint.mesh(paintM));
  yield;
  // разделительный газон с бордюром на главной улице (как на фото — широкая улица с разделителем)
  { const r = roads[1]; for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 6)) { yield; if (t1 - t0 < 14) continue; box((t0 + t1) / 2, 0.12, r.c, t1 - t0 - 4, 0.24, 1.6, 0xd2d0c8); box((t0 + t1) / 2, 0.25, r.c, t1 - t0 - 4.4, 0.04, 1.2, 0x4f7a38); boxes.push([t0 + 2, r.c - 0.8, t1 - 2, r.c + 0.8]); } }
  yield;

  // ---------------- материалы и наборы ----------------
  const facade = (wall, glass, opts) => { const t = facadeTex(wall, glass, opts); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, emissive: new THREE.Color(0xffd9a0), emissiveMap: t, emissiveIntensity: 0 }); };
  yield;
  const nightFac = [];
  yield;
  const roofM = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.9 });
  yield;
  const BB = {};
  yield;
  const bb = (key, mk) => BB[key] || (BB[key] = { b: new BoxBatch(), m: mk() });
  yield;
  const house = (key, mk, cx, cz, w, d, h, y0 = 0) => { bb(key, mk).b.add(cx, y0 + h / 2, cz, w, h, d); };
  yield;
  const forestItems = [];
  yield;
  const tree = (x, z, kind, s) => { forestItems.push({ x, z, kind, s, rot: rnd() * 6.28 }); circles.push([x, z, 0.45]); };
  yield;
  const white = 0xf4f1ea, gold = 0xd4ad55, goldD = 0xb8923a;
  yield;
  const rsolid = (cx, cz, w, d, ry) => { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), hx = (w * c + d * s) / 2, hz = (w * s + d * c) / 2; solid(cx - hx * 0.82, cz - hz * 0.82, cx + hx * 0.82, cz + hz * 0.82); };
  yield;

  // ---------------- «Шали-Сити»: дуга высоток, открытая к мечети ----------------
  const TVC = { P: [], N: [], C: [] };
  yield;
  const AC = [MX, 20], AR = 85;
  yield;                                   // центр и радиус дуги
  const hiT = tb('hi', () => facade('#f1efe8', '#3b6f78', { kind: 'plaster', balcony: 'rgba(170,165,155,.55)' }));
  yield;
  const glT = tb('gl', () => facade('#d6e2e2', '#2a6f86', { curtain: true }));
  yield;
  const sideTower = (ang, floors, w = 20, d = 14) => {
    const a = ang * Math.PI / 180, cx = AC[0] + Math.cos(a) * AR, cz = AC[1] + Math.sin(a) * AR, ry = Math.atan2(AC[0] - cx, AC[1] - cz);   // фасад +z смотрит на центр дуги
    const h = floors * 3, cs = Math.cos(ry), sn = Math.sin(ry), L = (x, z) => [cx + x * cs + z * sn, cz - x * sn + z * cs];
    rbox(hiT, cx, 0, cz, w, h, d, ry);
    // стеклянная вертикаль по оси фасада, балконы, парапет, куполки на крыше
    { const [x, z] = L(0, d / 2 + 0.3); rbox(glT, x, 0.5, z, 4.4, h - 0.5, 0.8, ry, [2.2, 3]); }
    for (let f = 1; f < floors; f++) for (const sx of [-1, 1]) { const [x, z] = L(sx * w * 0.3, d / 2 + 0.55); box(x, f * 3, z, w * 0.32, 0.14, 1.1, 0xfafaf6, ry); }
    box(cx, h + 0.4, cz, w + 0.5, 0.8, d + 0.5, 0xeeebe4, ry); box(cx, h + 1.2, cz, w * 0.4, 1.6, d * 0.5, 0xe3e0d8, ry);
    for (const sx of [-1, 1]) { const [x, z] = L(sx * w * 0.3, 0); cyl(x, h + 0.8, z, 2, 2, 2.4, 0xf2f0ea, 12); dome(x, h + 3.2, z, 2.1, 0xf6f4ee, 1.15, 12); cyl(x, h + 5.5, z, 0.12, 0.05, 1.4, gold, 6); }
    { const [x, z] = L(0, d / 2 + 0.8); box(x, 2, z, 6, 0.3, 3, 0xe9e6df, ry); for (const s of [-1, 1]) { const [px, pz] = L(s * 2.7, d / 2 + 2); cyl(px, 0, pz, 0.15, 0.15, 2, 0xe9e6df, 6); } }   // козырёк входа
    rsolid(cx, cz, w, d, ry);
    // двор за домом: машины жильцов
    for (let k = -2; k <= 2; k++) { const [x, z] = L(k * 4.4, -d / 2 - 6); if (rnd() < 0.6) { const c = [0xffffff, 0x111111, 0xbfc3c8, 0x2b2b2b][(rnd() * 4) | 0]; box(x, 0.55, z, 1.8, 0.75, 4.4, c, ry); box(x, 1.12, z, 1.6, 0.5, 2.4, 0x1b2430, ry); rsolid(x, z, 1.8, 4.4, ry); } }
    return [cx, cz, ry];
  };
  yield;
  sideTower(-130, 14);
  yield; sideTower(-150, 13, 22, 14);
  yield; sideTower(-50, 14);
  yield; sideTower(-30, 13, 22, 14);
  yield;
  // центр: башня с часами под арками, стеклянная вертикаль и синий купол
  { const tx = MX, tz = AC[1] - AR - 3, th = 46, w = 18, d = 16;
    rbox(hiT, tx, 0, tz, w, th - 8, d, 0);
    bb('white', () => facade('#f4f2ec', '#30424e', { kind: 'plaster' })).b.add(tx, th - 4, tz, w, 8, d, [3.2, 8]);
    rbox(glT, tx, 0, tz + d / 2 + 0.4, 9, th - 9, 1, 0, [2.2, 3]);                                  // стеклянная «колонна» по центру фасада
    for (const s of [-1, 1]) box(tx + s * 5.2, (th - 9) / 2, tz + d / 2 + 0.6, 0.8, th - 9, 1.6, 0xfafaf6);
    // аркада верхнего яруса: три арки и часы в средней
    for (const sx of [-6, 0, 6]) { yield; box(tx + sx, th - 4.2, tz + d / 2 + 0.25, 4, 6.6, 0.4, 0x2b3a46); box(tx + sx - 2.2, th - 4.2, tz + d / 2 + 0.5, 0.6, 7, 0.6, 0xfafaf6); box(tx + sx + 2.2, th - 4.2, tz + d / 2 + 0.5, 0.6, 7, 0.6, 0xfafaf6); }
    { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = '#f6f3ea'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#c9a24a'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#222';
      for (let k = 0; k < 12; k++) { yield; const a = k / 12 * 6.283; g.fillRect(64 + Math.cos(a) * 50 - 3, 64 + Math.sin(a) * 50 - 3, 6, 6); } g.lineWidth = 5; g.strokeStyle = '#111'; g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 24); g.moveTo(64, 64); g.lineTo(92, 70); g.stroke();
      const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; const m = new THREE.Mesh(new THREE.CircleGeometry(1.9, 24), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.15, roughness: 0.6 })); m.position.set(tx, th - 4.2, tz + d / 2 + 0.5); group.add(m); }
    box(tx, th + 0.6, tz, w + 1, 1.2, d + 1, 0xf2f0ea);
    TGT = TVC; cyl(tx, th + 1.2, tz, 7.6, 7.6, 2.6, 0xf2f0ea, 24); dome(tx, th + 3.8, tz, 7.4, 0x2c5873, 1.05, 24); cyl(tx, th + 11.4, tz, 0.9, 0.3, 1.6, gold, 8); cyl(tx, th + 13, tz, 0.12, 0.04, 2.4, gold, 6); TGT = null;
    for (let k = 0; k < 16; k++) { yield; const a = k / 16 * 6.283; for (let j = 0; j < 4; j++) { yield; const t = (j + 0.5) / 4 * 1.35, r = Math.cos(t) * 7.5, y = th + 3.8 + Math.sin(t) * 7.5 * 1.05; box(tx + Math.cos(a) * r, y, tz + Math.sin(a) * r, 0.22, 2.1, 0.22, 0xe8e4da, -a); } }
    box(tx, 2.2, tz + d / 2 + 2.5, 12, 0.35, 5, 0xe9e6df); for (const s of [-1, 1]) cyl(tx + s * 5.5, 0, tz + d / 2 + 4.6, 0.25, 0.25, 2.2, 0xe9e6df, 8);
    solid(tx - w / 2, tz - d / 2, tx + w / 2, tz + d / 2);
  }
  yield;

  // ---------------- площадь между высотками и мечетью: круглые газоны, дорожки, клумбы ----------------
  const parkG = new THREE.MeshStandardMaterial({ map: tileTex('#4f7a38', null, 1), roughness: 1 });
  yield; parkG.userData.grassVar = 1;
  yield;
  const discs = [];
  yield;
  const disc = (x, z, r, y = 0.055) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 36), parkG); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; group.add(m); discs.push([x, z, r]); };
  yield;
  rect(plaza, -116, -134, SX1 - 6, SZ1 - 10);
  yield;                            // плитка под всем комплексом
  disc(MX, -20, 15);
  yield; cyl(MX, 0, -20, 15.3, 15.3, 0.12, 0xd2d0c8, 36);
  yield;   // большая круглая клумба на оси, с бордюром
  cyl(MX, 0.06, -20, 5, 5, 0.05, 0xd9d6cf, 24);
  yield; cyl(MX, 0.1, -20, 3.4, 3.4, 0.6, 0xe2ddd0, 16);
  yield; cyl(MX, 0.7, -20, 3, 3, 0.02, 0x4f8fb0, 16);
  yield; cyl(MX, 0.7, -20, 0.35, 0.15, 2.6, 0xe9f4fb, 6);
  yield; circles.push([MX, -20, 3.6]);
  yield;
  for (let k = 0; k < 8; k++) { yield; const a = k / 8 * 6.283 + 0.39; cyl(MX + Math.cos(a) * 10, 0.06, -20 + Math.sin(a) * 10, 1.6, 1.6, 0.35, [0xd04a5a, 0xf2c94c, 0xe07a9a, 0xffffff][k % 4], 10); }
  yield;
  for (const s of [-1, 1]) { yield; disc(MX + s * 40, -10, 10); disc(MX + s * 62, 10, 8); }
  yield;
  // кольцо-галерея на колоннах (как на фото с высотки)
  { const rx = MX - 58, rz = 48, R = 13; for (let k = 0; k < 10; k++) { yield; const a = k / 10 * 6.283; cyl(rx + Math.cos(a) * R, 0, rz + Math.sin(a) * R, 0.3, 0.3, 4.6, 0xf2f2ee, 6); circles.push([rx + Math.cos(a) * R, rz + Math.sin(a) * R, 0.35]); }
    for (let k = 0; k < 36; k++) { yield; const a = (k + 0.5) / 36 * 6.283; box(rx + Math.cos(a) * R, 4.85, rz + Math.sin(a) * R, 2.4, 0.5, 2.8, 0xf6f6f2, -a); box(rx + Math.cos(a) * (R + 1.35), 5.5, rz + Math.sin(a) * (R + 1.35), 2.4, 0.8, 0.12, 0xe8e8e2, -a + Math.PI / 2); }
    disc(rx, rz, 8); }
  yield;
  // детская площадка
  { const px = MX + 62, pz = 52; box(px, 0.06, pz, 16, 0.08, 12, 0xb5432f); box(px - 4, 1.4, pz, 0.2, 2.8, 3, 0x2f6cb5); box(px + 4, 1.4, pz, 0.2, 2.8, 3, 0x2f6cb5); box(px, 2.8, pz, 8.2, 0.15, 0.15, 0xf2b81c); box(px + 3, 1, pz - 4, 3, 2, 3, 0xf2b81c); box(px + 5, 0.6, pz - 4, 3, 0.1, 1, 0x2fb56c); solid(px - 5, pz - 2, px + 5, pz + 2); }
  yield;

  // ---------------- мечеть «Гордость мусульман» (~60 м в плане), портал на юг ----------------
  const mosqueM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05, emissive: new THREE.Color(0xfff3d8), emissiveIntensity: 0 });
  yield;
  const MVC = { P: [], N: [], C: [] };
  yield;
  const bayT = tb('bay', () => archMat('bay')), porT = tb('portal', () => archMat('portal')), galT = tb('gal', () => archMat('gal')), drumT = tb('drum', () => archMat('drum'));
  yield;
  const hw = 20, hd = 22, hh = 12;
  yield;                                    // зал 40×44, 12 м
  TGT = MVC;
  yield;
  {
    box(MX, 0.6, MZ, 52, 1.2, 58, 0xe4ded0);                         // стилобат
    box(MX, 1.2 + hh / 2, MZ, hw * 2, hh, hd * 2, white);
    box(MX, 1.2 + hh + 0.5, MZ, hw * 2 + 1.2, 1, hd * 2 + 1.2, white); box(MX, 1.2 + hh + 1.1, MZ, hw * 2 + 1.4, 0.25, hd * 2 + 1.4, gold);
    for (let x = -hw + 1; x <= hw - 1; x += 2) for (const s of [-1, 1]) box(MX + x, 1.2 + hh + 1.6, MZ + s * (hd + 0.4), 0.9, 0.8, 0.3, white);       // зубцы парапета
    for (let z = -hd + 1; z <= hd - 1; z += 2) for (const s of [-1, 1]) box(MX + s * (hw + 0.4), 1.2 + hh + 1.6, MZ + z, 0.3, 0.8, 0.9, white);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(MX + sx * hw, 1.2 + hh / 2, MZ + sz * hd, 1.6, hh + 0.4, 1.6, 0xebe6da);   // угловые пилоны
    // портал (выступает на юг), ступени, пояс, башенки по углам
    const pz = MZ + hd + 2.5;
    box(MX, 1.2 + 9, pz, 20, 18, 5, white); box(MX, 1.2 + 18.4, pz, 20.6, 0.8, 5.6, gold);
    for (let x = -9; x <= 9; x += 1.8) box(MX + x, 1.2 + 19.2, pz + 2.6, 0.9, 1, 0.3, white);
    for (const s of [-1, 1]) { yield; box(MX + s * 9.4, 1.2 + 10, pz, 1.8, 20, 5.4, 0xebe6da); cyl(MX + s * 9.4, 21.2, pz, 0.9, 0.9, 1.6, white, 8); dome(MX + s * 9.4, 22.8, pz, 0.95, white, 1.6, 8); cyl(MX + s * 9.4, 24.3, pz, 0.08, 0.03, 1, gold, 6); }
    for (let k = 0; k < 6; k++) box(MX, 0.15 + k * 0.2, pz + 3.2 + 5 - k * 0.9, 22, 0.3 + k * 0.4, 1.8, 0xe4ded0);
    // главный купол: барабан, купол с золотыми рёбрами, навершие с полумесяцем
    const dy = 1.2 + hh + 1;
    cyl(MX, dy, MZ, 11.6, 11.2, 5.4, white, 24); cyl(MX, dy + 5.4, MZ, 11.5, 11.5, 0.5, gold, 24);
    dome(MX, dy + 5.9, MZ, 11.2, white, 1.08, 28);
    for (let k = 0; k < 24; k++) { yield; const a = k / 24 * 6.2832; for (let j = 0; j < 7; j++) { yield; const t = (j + 0.5) / 7 * 1.45, r = Math.cos(t) * 11.3, y = dy + 5.9 + Math.sin(t) * 11.3 * 1.08; box(MX + Math.cos(a) * r, y, MZ + Math.sin(a) * r, 0.28, 1.75, 0.28, goldD, -a); } }
    cyl(MX, dy + 17.6, MZ, 1.5, 0.8, 1.2, gold, 10); dome(MX, dy + 18.8, MZ, 0.8, gold, 1.2, 10); cyl(MX, dy + 19.7, MZ, 0.12, 0.06, 2.6, gold, 6); box(MX, dy + 22.8, MZ, 0.16, 1.1, 1.1, gold);
    // полукупола и малые купола «гроздью»
    for (const [dx, dz] of [[0, 13], [0, -13], [13, 0], [-13, 0]]) { yield; cyl(MX + dx, dy, MZ + dz, 5.6, 5.6, 1.4, white, 16); dome(MX + dx, dy + 1.4, MZ + dz, 5.6, white, 0.95, 16); cyl(MX + dx, dy + 1.4 + 5.3, MZ + dz, 0.25, 0.08, 1.2, gold, 6); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { yield; const x = MX + sx * 14.5, z = MZ + sz * 16; cyl(x, dy, z, 3.6, 3.6, 2.4, white, 16); for (let k = 0; k < 8; k++) { yield; const a = k / 8 * 6.283; box(x + Math.cos(a) * 3.62, dy + 1.2, z + Math.sin(a) * 3.62, 0.9, 1.6, 0.15, 0x263a4d, -a + Math.PI / 2); } cyl(x, dy + 2.4, z, 3.8, 3.8, 0.3, gold, 16); dome(x, dy + 2.7, z, 3.6, white, 1.15, 16); cyl(x, dy + 6.8, z, 0.18, 0.05, 1.3, gold, 6); }
    for (const sx of [-1, 1]) for (const z of [-14, -5, 5, 14]) { yield; cyl(MX + sx * 18, dy, MZ + z, 1.6, 1.6, 1, white, 10); dome(MX + sx * 18, dy + 1, MZ + z, 1.6, white, 1.25, 10); }
    // 4 минарета: восьмигранное основание, ствол, три балкона с ограждением, фонарь, куполок, полумесяц
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { yield;
      const x = MX + sx * 26, z = MZ + sz * 28;
      cyl(x, 0, z, 3.2, 3.2, 7, white, 8); cyl(x, 7, z, 3.4, 3.4, 0.5, gold, 8); cyl(x, 7.5, z, 2.1, 1.75, 32, white, 12);
      for (const y of [16, 26, 35]) { yield; cyl(x, y, z, 1.95, 3, 1.2, white, 12); cyl(x, y + 1.2, z, 3, 3, 0.25, gold, 12); for (let k = 0; k < 12; k++) { yield; const a = k / 12 * 6.283; box(x + Math.cos(a) * 2.85, y + 1.9, z + Math.sin(a) * 2.85, 0.12, 1, 1.4, 0xf4f1ea, -a); } }
      cyl(x, 39.5, z, 1.6, 1.6, 4.5, 0xdfe7ea, 8); for (let k = 0; k < 8; k++) { yield; const a = k / 8 * 6.283; box(x + Math.cos(a) * 1.62, 41.8, z + Math.sin(a) * 1.62, 0.3, 4.5, 0.3, white, -a); }
      cyl(x, 44, z, 2.1, 2.1, 0.5, gold, 12); dome(x, 44.5, z, 1.9, white, 1.8, 12); cyl(x, 47.9, z, 0.18, 0.06, 2.6, gold, 6); box(x, 51, z, 0.14, 0.9, 0.9, gold);
      circles.push([x, z, 3.4]);
    }
    // галереи-аркады вдоль двора перед порталом
    for (const s of [-1, 1]) { yield; const gx = MX + s * 22, g0 = MZ + hd + 3, g1 = MZ + hd + 26; box(gx, 6.6, (g0 + g1) / 2, 6, 0.6, g1 - g0, white); box(gx, 7.05, (g0 + g1) / 2, 6.2, 0.3, g1 - g0 + 0.2, gold);
      for (let z = g0; z <= g1 + 0.1; z += 4.6) { yield; box(gx - s * 2.6, 3.2, z, 0.7, 6.4, 0.7, white); box(gx + s * 2.6, 3.2, z, 0.7, 6.4, 0.7, white); circles.push([gx - s * 2.6, z, 0.5]); } solid(gx + s * 2.2, g0, gx + s * 3, g1); }
    // фонтаны во дворе
    for (const s of [-1, 1]) { yield; const fx = MX + s * 9, fz = MZ + hd + 17; cyl(fx, 0, fz, 3.4, 3.4, 0.5, 0xe2ddd0, 16); cyl(fx, 0.5, fz, 3, 3, 0.02, 0x4f8fb0, 16); cyl(fx, 0.5, fz, 0.6, 0.4, 1.4, 0xe2ddd0, 8); cyl(fx, 1.9, fz, 1.4, 1, 0.3, 0xe2ddd0, 10); cyl(fx, 2.2, fz, 0.12, 0.08, 1, 0xe9f4fb, 6); circles.push([fx, fz, 3.4]); }
  }
  yield;
  TGT = null;
  yield;
  // текстуры стен зала, портала, барабана и галерей
  for (const s of [-1, 1]) { yield; quad(bayT, MX + s * (hw + 0.03), 1.2 + hh / 2, MZ, hd * 2 - 1.6, hh, s * Math.PI / 2, 6, 1); quad(bayT, MX, 1.2 + hh / 2, MZ + s * (hd + 0.03), hw * 2 - 1.6, hh, s > 0 ? 0 : Math.PI, 6, 1); }
  yield;
  quad(porT, MX, 1.2 + 9, MZ + hd + 5.03, 17, 17.6, 0, 1, 1);
  yield;
  for (let k = 0; k < 20; k++) { yield; const a = k / 20 * 6.2832 + 0.157; quad(drumT, MX + Math.cos(a) * 11.45, 1.2 + hh + 1 + 2.7, MZ + Math.sin(a) * 11.45, 3.6, 5.4, Math.atan2(Math.cos(a), Math.sin(a)), 1, 1); }
  yield;
  for (const s of [-1, 1]) { yield; const gx = MX + s * 22, g0 = MZ + hd + 3, g1 = MZ + hd + 26; quad(galT, gx - s * 2.95, 3.2, (g0 + g1) / 2, g1 - g0, 6.4, -s * Math.PI / 2, 5, 1); quad(galT, gx + s * 2.95, 3.2, (g0 + g1) / 2, g1 - g0, 6.4, s * Math.PI / 2, 5, 1); }
  yield;
  solid(MX - hw - 1, MZ - hd - 1, MX + hw + 1, MZ + hd + 5);
  yield;
  // павильоны с куполами (белые, на колоннах) — у дороги, как на фото
  const pav = (x, z, ry) => {
    const c = Math.cos(ry), sn = Math.sin(ry), L = (lx, lz) => [x + lx * c + lz * sn, z - lx * sn + lz * c];
    box(x, 0.3, z, 16, 0.6, 9, 0xe9e4d8, ry);
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) { const [px, pz] = L(-7 + k * 3.5, s * 3.7); cyl(px, 0.6, pz, 0.3, 0.3, 3.6, white, 8); }
    box(x, 4.6, z, 16.4, 1, 9.4, white, ry); box(x, 5.15, z, 16.6, 0.15, 9.6, gold, ry);
    for (let k = 0; k < 3; k++) { const [px, pz] = L(-5 + k * 5, 0); cyl(px, 5.2, pz, 2.2, 2.2, 0.6, white, 14); dome(px, 5.8, pz, 2.2, white, 1.15, 14); cyl(px, 8.3, pz, 0.12, 0.04, 0.9, gold, 6); }
    rsolid(x, z, 16, 9, ry);
  };
  yield;
  pav(-100, 96, 0);
  yield; pav(118, 96, 0);
  yield; pav(-96, -110, Math.PI / 4);
  yield;

  // ---------------- парк вокруг мечети: газоны, живые изгороди, деревья ----------------
  const lawns = [
    [-112, -128, -60, -86], [76, -128, 132, -86], [-110, -70, -76, -30], [96, -70, 132, -30],
    [-112, -16, -36, 30], [56, -16, 132, 30], [-112, 64, -34, 102], [56, 64, 132, 102], [-28, 92, 48, 104],
    [-40, 34, -20, 86], [40, 34, 52, 86],
  ];
  yield;
  lawns.forEach(([x0, z0, x1, z1]) => {
    rect(park, x0, z0, x1, z1);
    box((x0 + x1) / 2, 0.35, z0 + 0.4, x1 - x0, 0.7, 0.6, 0x3c6a2e); box((x0 + x1) / 2, 0.35, z1 - 0.4, x1 - x0, 0.7, 0.6, 0x3c6a2e);   // живая изгородь
  });
  yield;
  const blocked = (x, z, m) => { for (const b of boxes) if (x > b[0] - m && x < b[2] + m && z > b[1] - m && z < b[3] + m) return true; for (const [cx, cz, r] of discs) if ((x - cx) ** 2 + (z - cz) ** 2 < (r + 1) ** 2) return true; return false; };
  yield;
  lawns.forEach(([x0, z0, x1, z1]) => { for (let x = x0 + 3; x < x1 - 2; x += 5.5) for (let z = z0 + 3; z < z1 - 2; z += 5.5) { const px = x + (rnd() - 0.5) * 2.4, pz = z + (rnd() - 0.5) * 2.4; if (rnd() < (lowSpec ? 0.4 : 0.62) && !blocked(px, pz, 1.5)) tree(px, pz, rnd() < 0.45 ? 'pine' : rnd() < 0.4 ? 'tallpine' : rnd() < 0.5 ? 'plane' : 'birch', 0.5 + rnd() * 0.3); } });
  yield;
  // аллея по оси (от башни к мечети), кольцо хвои вокруг клумбы, ряды хвои по бокам мечети
  for (let z = -54; z < 6; z += 7) for (const s of [-1, 1]) if (Math.abs(z + 20) > 17) tree(MX + s * 7, z, 'pine', 0.5);
  yield;
  for (let k = 0; k < 14; k++) { yield; const a = k / 14 * 6.283; tree(MX + Math.cos(a) * 19, -20 + Math.sin(a) * 19, 'tallpine', 0.45); }
  yield;
  for (const s of [-1, 1]) for (let z = MZ - 26; z <= MZ + 26; z += 6.5) tree(MX + s * 34, z, 'pine', 0.55);
  yield;
  // скамейки и урны
  for (let z = -60; z < 100; z += 12) for (const s of [-1, 1]) { yield; const x = MX + s * 31; if (blocked(x, z, 0.6)) continue; box(x, 0.45, z, 0.6, 0.12, 2, 0x7a5a3a); box(x + s * 0.28, 0.75, z, 0.08, 0.5, 2, 0x7a5a3a); box(x, 0.22, z - 0.8, 0.5, 0.44, 0.1, 0x333333); box(x, 0.22, z + 0.8, 0.5, 0.44, 0.1, 0x333333); }
  yield;

  // ---------------- западнее: парковка с рядами деревьев ----------------
  rect(lot, SX0 + 6, SZ0 + 8, -140, SZ1 - 10);
  yield;
  { const carCols = [0xffffff, 0x111111, 0xc0c0c0, 0x2b2b2b, 0xe8e8e8, 0x8a8f96, 0x1f3a5f, 0x6b0f14, 0xf0f0f0];
    let row = 0;
    for (let z = SZ0 + 16; z < SZ1 - 18; z += 12, row++) { yield;
      if (row % 3 === 2) { box(-162, 0.15, z, 40, 0.3, 3, 0xd2d0c8); box(-162, 0.32, z, 39.4, 0.05, 2.4, 0x4f7a38); boxes.push([-182, z - 1.5, -142, z + 1.5]); for (let x = -180; x < -144; x += 7) tree(x, z, 'plane', 0.55); continue; }
      for (let x = SX0 + 10; x < -142; x += 2.8) { yield;
        paint.rect(x - 1.4, z - 2.6, x - 1.32, z + 2.6);
        if (rnd() < 0.55) { const c = carCols[(rnd() * carCols.length) | 0]; box(x, 0.55, z, 1.8, 0.75, 4.4, c); box(x, 1.12, z + 0.2, 1.6, 0.5, 2.4, c); box(x, 1.13, z + 0.2, 1.62, 0.36, 2.2, 0x1b2430); solid(x - 1, z - 2.3, x + 1, z + 2.3); }
      }
    } }
  yield;
  // зелень за высотками
  rect(park, -110, -128, 130, -112);
  yield;
  for (const [x0, z0, x1, z1] of [[-56, -108, -4, -84], [24, -108, 72, -84]]) { yield; rect(park, x0, z0, x1, z1); for (let x = x0 + 3; x < x1 - 2; x += 6) for (let z = z0 + 3; z < z1 - 2; z += 6) if (rnd() < 0.55 && !blocked(x, z, 1.5)) tree(x + (rnd() - 0.5) * 2, z + (rnd() - 0.5) * 2, rnd() < 0.5 ? 'pine' : 'birch', 0.5 + rnd() * 0.25); }
  yield;
  for (let x = -106; x < 128; x += 6) if (!blocked(x, -120, 1)) tree(x + (rnd() - 0.5) * 2, -120 + (rnd() - 0.5) * 3, rnd() < 0.5 ? 'poplar' : 'plane', 0.6);
  yield;

  // ---------------- ТРЦ «Лейла» (южнее главной улицы) ----------------
  { const lx = 80, lz = 160; house('mall', () => facade('#e9e6df', '#4d7f95', { curtain: true }), lx, lz, 54, 24, 10); box(lx, 10.3, lz, 55, 0.6, 25, 0xd9d6cf);
    box(lx, 5, lz - 12.4, 24, 10, 0.8, 0x2a5f7a); box(lx, 9.2, lz - 13.2, 26, 0.5, 3, 0xe9e6df);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const g = cv.getContext('2d'); g.fillStyle = '#1c3c78'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.font = '900 60px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ТРЦ «ЛЕЙЛА»', 256, 52);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; const sm = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.2 });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(20, 3.8), sm); sg.position.set(lx, 11.6, lz - 12.9); sg.rotation.y = Math.PI; group.add(sg); box(lx, 11.6, lz - 12.6, 20.4, 4.2, 0.3, 0x1c3c78);
    solid(lx - 27, lz - 13, lx + 27, lz + 12); rect(lot, lx - 34, SZ1 + 13, lx + 34, lz - 14);
    for (let x = lx - 30; x < lx + 32; x += 6) tree(x, lz + 16, 'poplar', 0.6); }
  yield;
  // остановка на главной улице
  { const bx = -60, bz = SZ1 + 10.5; box(bx, 2.6, bz, 6, 0.15, 2, 0xdfe4e8); box(bx, 1.3, bz + 0.9, 6, 2.6, 0.08, 0x9fc3d4); for (const s of [-1, 1]) cyl(bx + s * 2.9, 0, bz + 0.9, 0.06, 0.06, 2.6, 0x666666, 6); box(bx, 0.45, bz + 0.5, 4, 0.1, 0.5, 0x7a5a3a); solid(bx - 3, bz + 0.6, bx + 3, bz + 1.2); }
  yield;

  // ---------------- частный сектор: дома, заборы, ворота, сады ----------------
  const nsC = roads.filter((r) => r.ns && r.a <= Z0 && r.b >= Z1).sort((a, b) => a.c - b.c), ewC = roads.filter((r) => !r.ns).sort((a, b) => a.c - b.c);
  yield;
  const xs = [{ c: X0 - 20, h: 0, walk: 0 }].concat(nsC, [{ c: X1 + 20, h: 0, walk: 0 }]), zs = [{ c: Z0 - 20, h: 0, walk: 0 }].concat(ewC, [{ c: Z1 + 20, h: 0, walk: 0 }]);
  yield;
  const wallCols = ['#e8dcc2', '#d9c7a5', '#efe6d6', '#c9a88a', '#e2d2b8', '#b8836a', '#d4b896', '#f0ece4'], roofCols = [0x9a3b2e, 0x7a3a2a, 0x2f5f4a, 0x3a4a6a, 0x8a5a3a, 0xa04a3a, 0x5b5f66, 0x7d2a22, 0x2f6a5a];
  yield;
  const fenceCols = [0x9a5b46, 0xb87a5a, 0xd8cdb8, 0x8a4a3a, 0xcfc4ae, 0xa86a50, 0x6a6e72];
  yield;
  const facKeys = wallCols.map((wc, i) => ['h' + i, () => facade(wc, '#6d8794', { kind: i % 3 === 0 ? 'brick' : 'plaster' })]);
  yield;
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) { yield;
    const x0 = xs[i].c + xs[i].h + xs[i].walk + 1, x1 = xs[i + 1].c - xs[i + 1].h - xs[i + 1].walk - 1, bz0 = zs[j].c + zs[j].h + zs[j].walk + 1, bz1 = zs[j + 1].c - zs[j + 1].h - zs[j + 1].walk - 1;
    if (x1 - x0 < 16 || bz1 - bz0 < 16 || inSpecial(x0, bz0, x1, bz1)) continue;
    const parts = (bz0 < RIV_Z1 + 2 && bz1 > RIV_Z0 - 2) ? [[bz0, RIV_Z0 - 4], [RIV_Z1 + 4, bz1]] : [[bz0, bz1]];
    const cuts = roads.filter((r) => r.ns && !(r.a <= Z0 && r.b >= Z1) && r.a <= Math.max(bz0, Z0) && r.b >= Math.min(bz1, Z1) && r.c > x0 && r.c < x1).sort((p, q) => p.c - q.c);
    let xr = [], xa = x0; for (const r of cuts) { yield; xr.push([xa, r.c - r.h - r.walk - 1]); xa = r.c + r.h + r.walk + 1; } xr.push([xa, x1]);
    for (const [x0, x1] of xr) for (const [z0, z1] of parts) { yield;
      if (z1 - z0 < 14 || x1 - x0 < 14) continue;
      const W = x1 - x0, D = z1 - z0, nx = Math.max(1, Math.round(W / 20)), nz = Math.max(1, Math.round(D / 26)), pw = W / nx, pd = D / nz;
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { yield;
        const px0 = x0 + a * pw, pz0 = z0 + b * pd, px1 = px0 + pw, pz1 = pz0 + pd, cx = (px0 + px1) / 2, cz = (pz0 + pz1) / 2;
        if (px1 > 40 && px0 < 120 && pz0 < 182 && pz1 > SZ1) continue;   // ТРЦ «Лейла»
        const onW = a === 0, onE = a === nx - 1, onN = b === 0, onS = b === nz - 1;
        if (!(onW || onE || onN || onS)) { for (let k = 0; k < 3; k++) tree(px0 + 2 + rnd() * (pw - 4), pz0 + 2 + rnd() * (pd - 4), rnd() < 0.6 ? 'fruit' : 'oak', 0.65 + rnd() * 0.3); continue; }   // сад в глубине квартала
        if (lowSpec && rnd() < 0.25) { tree(cx, cz, 'fruit', 0.8); continue; }
        const fc = fenceCols[(rnd() * fenceCols.length) | 0], fh = 2.1 + rnd() * 0.6;
        if (onN) box(cx, fh / 2, pz0 + 0.15, pw - 0.3, fh, 0.3, fc); if (onS) box(cx, fh / 2, pz1 - 0.15, pw - 0.3, fh, 0.3, fc);
        if (onW) box(px0 + 0.15, fh / 2, cz, 0.3, fh, pd - 0.3, fc); if (onE) box(px1 - 0.15, fh / 2, cz, 0.3, fh, pd - 0.3, fc);
        if (!onE) box(px1, fh * 0.45, cz, 0.2, fh * 0.9, pd - 0.6, fc); if (!onS) box(cx, fh * 0.45, pz1, pw - 0.6, fh * 0.9, 0.2, fc);
        for (const [on, gx, gz, gr] of [[onN, cx, pz0 + 0.15, 0], [onS, cx, pz1 - 0.15, 0], [onW, px0 + 0.15, cz, Math.PI / 2], [onE, px1 - 0.15, cz, Math.PI / 2]]) if (on) {   // ворота с козырьком на столбах
          box(gx, 1.4, gz, 4.2, 2.8, 0.4, [0x3a2f2a, 0x5a4a3a, 0x2c3a4a, 0x7a2a22, 0x1f4a3a][(rnd() * 5) | 0], gr); box(gx, 3.0, gz, 5.6, 0.25, 1.2, 0xd9c9a8, gr);
          for (const s of [-1, 1]) { yield; const ox = gr ? 0 : s * 2.5, oz = gr ? s * 2.5 : 0; box(gx + ox, 1.5, gz + oz, 0.7, 3, 0.7, 0xd9c9a8); }
          break;
        }
        const floors = rnd() < 0.45 ? 2 : 1, hw2 = Math.min(pw - 6, 8 + rnd() * 3), hd2 = Math.min(pd - 9, 8 + rnd() * 3);
        const hx = cx + (rnd() - 0.5) * Math.max(0, pw - hw2 - 4) * 0.7, hz = cz + (rnd() - 0.5) * Math.max(0, pd - hd2 - 6) * 0.7, hh2 = floors * 3.1;
        const [fk, mk] = facKeys[(rnd() * facKeys.length) | 0]; house(fk, mk, hx, hz, hw2, hd2, hh2);
        gable(hx, hh2, hz, hw2 + 1.2, hd2 + 1.2, 2 + rnd(), roofCols[(rnd() * roofCols.length) | 0], rnd() < 0.5 ? 0 : Math.PI / 2);
        if (rnd() < 0.4) { box(hx, 2.7, hz + hd2 / 2 + 2.2, hw2, 0.15, 4.4, 0x6a7078); for (const s of [-1, 1]) cyl(hx + s * (hw2 / 2 - 0.3), 0, hz + hd2 / 2 + 4.2, 0.08, 0.08, 2.7, 0x555555, 6); }   // навес во дворе
        solid(px0, pz0, px1, pz1);
        const nt = 1 + (rnd() < 0.6) + (rnd() < 0.3);
        for (let k = 0; k < nt; k++) tree(px0 + 2 + rnd() * (pw - 4), pz0 + 2 + rnd() * (pd - 4), rnd() < 0.55 ? 'fruit' : rnd() < 0.5 ? 'locust' : 'oak', 0.6 + rnd() * 0.35);
      }
    }
  }
  yield;
  // улицы: деревья вдоль тротуаров, столбы с проводами, редкие машины у ворот
  roads.forEach((r) => {
    for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 3)) {
      const nearSpec = (t) => (r.ns ? inSpecial(r.c - 1, t - 1, r.c + 1, t + 1) : inSpecial(t - 1, r.c - 1, t + 1, r.c + 1));
      for (let t = t0 + 4; t < t1 - 2; t += r.wide ? 9 : 13) for (const s of (r.wide ? [-1, 1] : [-1])) {
        const o = s * (r.h + r.walk - (r.wide ? 1.4 : 0.9)), x = r.ns ? r.c + o : t, z = r.ns ? t : r.c + o;
        if (z > RIV_Z0 - 6 && z < RIV_Z1 + 6) continue;
        tree(x, z, r.wide ? (r.id === 'CEN' ? 'poplar' : 'plane') : (rnd() < 0.5 ? 'locust' : 'plane'), (r.wide ? 0.7 : 0.55) + rnd() * 0.15);
      }
      if (!r.wide) {
        let prev = null;
        for (let t = t0 + 6; t < t1 - 2; t += 30) {
          if (nearSpec(t)) { prev = null; continue; }
          const o = r.h + r.walk - 0.4, x = r.ns ? r.c + o : t, z = r.ns ? t : r.c + o;
          if (z > RIV_Z0 - 6 && z < RIV_Z1 + 6) { prev = null; continue; }
          cyl(x, 0, z, 0.14, 0.11, 8.5, 0x8a8478, 6); box(x, 8.2, z, r.ns ? 0.1 : 1.6, 0.1, r.ns ? 1.6 : 0.1, 0x555555); circles.push([x, z, 0.25]);
          if (prev) for (const k of [-0.6, 0.6]) { const ax = prev[0] + (r.ns ? 0 : 0), az = prev[1], bx = x, bz = z; box((ax + bx) / 2 + (r.ns ? 0 : 0), 8.15, (az + bz) / 2 + (r.ns ? 0 : k), r.ns ? 0.04 : Math.abs(bx - ax), 0.04, r.ns ? Math.abs(bz - az) : 0.04, 0x222222); if (r.ns) box((ax + bx) / 2 + k, 8.15, (az + bz) / 2, 0.04, 0.04, Math.abs(bz - az), 0x222222); }
          prev = [x, z];
          if (rnd() < 0.18) { const cc = [0xffffff, 0x111111, 0xbfc3c8, 0x2b2b2b, 0x6b0f14][(rnd() * 5) | 0], co = -(r.h - 1.3), cxp = r.ns ? r.c + co : t + 5, czp = r.ns ? t + 5 : r.c + co; box(cxp, 0.55, czp, r.ns ? 1.8 : 4.4, 0.75, r.ns ? 4.4 : 1.8, cc); box(cxp, 1.12, czp, r.ns ? 1.6 : 2.4, 0.5, r.ns ? 2.4 : 1.6, 0x1b2430); solid(cxp - (r.ns ? 1 : 2.3), czp - (r.ns ? 2.3 : 1), cxp + (r.ns ? 1 : 2.3), czp + (r.ns ? 1 : 2.3)); }
        }
      }
    }
  });
  yield;
  // горы на горизонте (юг)
  { const mg = new THREE.BufferGeometry(), P = [], N = []; const R0 = 1100;
    for (let k = 0; k < 90; k++) { yield; const a0 = Math.PI * 0.08 + k / 90 * Math.PI * 0.84, a1 = Math.PI * 0.08 + (k + 1) / 90 * Math.PI * 0.84; const hf = (q) => 70 + 55 * Math.abs(Math.sin(q * 0.37)) + 30 * Math.sin(q * 1.3); const h0 = hf(k), h1 = hf(k + 1);
      const p = (a, h) => [Math.cos(a) * R0, h, Math.sin(a) * R0]; const q = [p(a0, -20), p(a1, -20), p(a1, h1), p(a0, h0)]; for (const i of [0, 2, 1, 0, 3, 2]) { yield; P.push(...q[i]); N.push(0, 0, -1); } }
    mg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); mg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    const mm = new THREE.MeshBasicMaterial({ color: 0x8a97ad, fog: false, side: THREE.DoubleSide }); mm.userData.snowMul = 0; const m = new THREE.Mesh(mg, mm); m.renderOrder = -1; group.add(m); }
  yield;

  // текстурированные батчи → меши
  for (const k in TB) { yield; const T = TB[k]; if (!T.P.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(T.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T.U, 2)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, T.m); m.castShadow = true; m.receiveShadow = true; group.add(m); nightFac.push(T.m); }
  yield;

  let forest = null;
  yield;
  const treeFallback = new THREE.Group();
  yield; group.add(treeFallback);
  yield;
  const growForest = () => { if (!forest && typeof FOREST !== 'undefined' && FOREST.lib) { forest = new Forest(group, forestItems, lowSpec); treeFallback.visible = false; } };
  yield;
  if (!(typeof FOREST !== 'undefined' && FOREST.lib)) {
    const g1 = new THREE.ConeGeometry(1.8, 6, 7); g1.translate(0, 4, 0);
    const im = new THREE.InstancedMesh(g1, new THREE.MeshStandardMaterial({ color: 0x3f6a34, roughness: 1, flatShading: true }), forestItems.length); const m4 = new THREE.Matrix4();
    forestItems.forEach((it, i) => im.setMatrixAt(i, m4.makeTranslation(it.x, 0, it.z))); im.castShadow = true; treeFallback.add(im);
  }
  yield;
  growForest();
  yield;
  group.add(plaza.mesh(plazaM));
  yield; group.add(park.mesh(parkG));
  yield;
  const lotM = new THREE.MeshStandardMaterial({ map: asphaltMap.clone(), roughness: 0.95, color: 0xbfbfbf });
  yield; lotM.map.needsUpdate = true;
  yield; lotM.userData.snowMul = 0.4;
  yield; group.add(lot.mesh(lotM));
  yield;

  // ---------------- фонари ----------------
  const lampHead = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd08a, emissiveIntensity: 0.4 });
  yield;
  const heads = [];
  yield;
  roads.forEach((r) => { const step = r.wide ? 24 : 36; for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 3)) for (let t = t0 + 8; t < t1 - 3; t += step) for (const s of (r.wide ? [-1, 1] : [1])) {
    const zc = r.ns ? t : r.c; if (zc > RIV_Z0 - 4 && zc < RIV_Z1 + 4) continue;
    const o = s * (r.h + 0.8), x = r.ns ? r.c + o : t, z = r.ns ? t : r.c + o, ax = r.ns ? -s : 0, az = r.ns ? 0 : -s, hy = r.wide ? 9 : 7;
    cyl(x, 0, z, 0.12, 0.09, hy, 0xe8e8e4, 6); box(x + ax * 0.9, hy, z + az * 0.9, r.ns ? 1.8 : 0.12, 0.12, r.ns ? 0.12 : 1.8, 0xe8e8e4);
    heads.push([x + ax * 1.7, hy - 0.15, z + az * 1.7]); circles.push([x, z, 0.25]);
  } });
  yield;
  for (let k = 0; k < 16; k++) { yield; const a = k / 16 * 6.283, x = MX + Math.cos(a) * 40, z = MZ + 6 + Math.sin(a) * 44; if (blocked(x, z, 0.3)) continue; cyl(x, 0, z, 0.1, 0.08, 4.5, 0xe8e8e4, 6); box(x, 4.6, z, 0.5, 0.5, 0.5, 0xfff1d6); heads.push([x, 4.6, z]); circles.push([x, z, 0.2]); }
  yield;
  const headG = new THREE.BoxGeometry(0.7, 0.22, 0.4), hIM = new THREE.InstancedMesh(headG, lampHead, heads.length), hm = new THREE.Matrix4();
  yield;
  heads.forEach((h, i) => hIM.setMatrixAt(i, hm.makeTranslation(h[0], h[1], h[2])));
  yield; group.add(hIM);
  yield;
  heads.forEach((h) => lights.push(h));
  yield;

  // ---------------- сборка мешей ----------------
  const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
  yield;
  const mkMesh = (B, mat) => { if (!B.P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.C, 3)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; group.add(m); return m; };
  yield;
  for (const k in VC) mkMesh(VC[k], vcMat);
  yield;
  mkMesh(MVC, mosqueM);
  yield;
  const tvMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.6, emissive: new THREE.Color(0x2fbfa8), emissiveIntensity: 0 });
  yield; mkMesh(TVC, tvMat);
  yield;
  for (const k in BB) { yield; BB[k].b.addTo(group, 'w', BB[k].m); BB[k].b.addTo(group, 'r', roofM); nightFac.push(BB[k].m); }
  yield;
  // края карты
  boxes.push([X0 - 60, Z0 - 60, X1 + 60, Z0 - 20], [X0 - 60, Z1 + 20, X1 + 60, Z1 + 60], [X0 - 60, Z0 - 60, X0 - 20, Z1 + 60], [X1 + 20, Z0 - 60, X1 + 60, Z1 + 60]);
  yield;

  // ---------------- ночь и дождь ----------------
  let lastNight = -1;
  yield;
  const setNight = (n) => {
    if (Math.abs(n - lastNight) < 0.01) return; lastNight = n;
    lampHead.emissiveIntensity = 0.4 + n * 3.5;
    mosqueM.emissiveIntensity = n * 0.55;            // мечеть ночью подсвечена целиком, как на фото
    tvMat.emissiveIntensity = n * 0.6;               // зелёный купол башни светится
    for (const m of nightFac) m.emissiveIntensity = n * 0.22;   // окна домов теплеют
  };
  yield;
  const setWet = (k) => { asph.roughness = 0.9 - 0.62 * k; asph.metalness = 0.15 * k; asph.color.setScalar(1 - 0.38 * k); walkM.roughness = 0.95 - 0.5 * k; };
  yield;

  // полосы для трафика
  const lanes = roads.map((r) => ({ ns: r.ns, c: r.c, a: r.a + 3, b: r.b - 3, offs: r.wide ? [r.h * 0.3, r.h * 0.72] : [r.h * 0.55], id: r.id, hw: r.h, walk: r.walk }));
  yield;
  lanes.forEach((L) => { L.cross = []; lanes.forEach((O, oi) => { if (O.ns !== L.ns && O.c >= L.a - 1 && O.c <= L.b + 1 && L.c >= O.a - 1 && L.c <= O.b + 1) L.cross.push({ t: O.c, o: oi }); }); L.cross.sort((p, q) => p.t - q.t); });
  yield;
  const crowds = autoCrowds(lanes, 22);
  yield;
  const tufts = new Tufts(group, groundMask(base.r.concat(park.r), road.r.concat(walk.r, plaza.r, lot.r), boxes), lowSpec);
  yield;
  return { group, boxes, circles, spawn: [-125.6, 60, 0], fogFar: 520, update: (cam) => { growForest(); if (forest) forest.update(cam); tufts.update(cam); }, setNight, setWet, lanes, lights, city: true, crowds };
}

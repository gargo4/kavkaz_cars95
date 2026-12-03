// ===================================================== Карта «Шали — центр» (по фото центра города)
// Улица Кадырова (широкая, вдоль z), поперечная главная улица; восточнее — мечеть «Гордость мусульман»
// (белая, большой ребристый купол, 4 минарета, малые купола, площадь-мрамор, парк с хвойными, павильоны с куполами,
// фонтаны). Западнее — «Шали-Сити»: башня с зелёным стеклянным куполом и часами, белые высотки с куполками,
// сквер с дорожками и детской площадкой, большая парковка. Вокруг — частный сектор: дома с воротами и цветными крышами.
function buildShali(asphaltMap, lowSpec) {
  const group = new THREE.Group(), boxes = boxGrid(), circles = [], lights = [];
  const rnd = mapRand(2019);
  const X0 = -560, X1 = 560, Z0 = -560, Z1 = 560;

  // ---------------- цветные коробки/цилиндры одним мешем на кусок 160 м ----------------
  const VC = {};
  let TGT = null;   // если задан — примитивы пишутся в этот меш (мечеть, купол башни: у них своя ночная подсветка)
  const vpart = (x, z) => { if (TGT) return TGT; const k = Math.floor(x / 160) + ',' + Math.floor(z / 160); return VC[k] || (VC[k] = { P: [], N: [], C: [] }); };
  const col = new THREE.Color();
  const tri = (B, a, b, c, n) => { for (const v of [a, b, c]) { B.P.push(v[0], v[1], v[2]); B.N.push(n[0], n[1], n[2]); B.C.push(col.r, col.g, col.b); } };
  const box = (cx, cy, cz, w, h, d, c, ry = 0) => {
    col.set(c); const B = vpart(cx, cz), cs = Math.cos(ry), sn = Math.sin(ry), hw = w / 2, hh = h / 2, hd = d / 2;
    const T = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs], R = (x, y, z) => [x * cs + z * sn, y, -x * sn + z * cs];
    const F = [[[1, 0, 0], [[hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd], [hw, -hh, hd]]], [[-1, 0, 0], [[-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd], [-hw, -hh, -hd]]],
      [[0, 1, 0], [[-hw, hh, -hd], [-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd]]], [[0, 0, 1], [[hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd], [-hw, -hh, hd]]], [[0, 0, -1], [[-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd], [hw, -hh, -hd]]]];
    for (const [n, q] of F) { const nn = R(...n), p = q.map((v) => T(...v)); tri(B, p[0], p[2], p[1], nn); tri(B, p[0], p[3], p[2], nn); }
  };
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
  const gable = (cx, cy, cz, w, d, h, c, ry = 0) => {   // двускатная крыша вдоль x
    col.set(c); const B = vpart(cx, cz), cs = Math.cos(ry), sn = Math.sin(ry), T = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs];
    const a = T(-w / 2, 0, -d / 2), b = T(w / 2, 0, -d / 2), e = T(w / 2, 0, d / 2), f = T(-w / 2, 0, d / 2), r0 = T(-w / 2, h, 0), r1 = T(w / 2, h, 0);
    const n1 = [0, 0.7, -0.7], n2 = [0, 0.7, 0.7];
    const rot = (n) => [n[0] * cs + n[2] * sn, n[1], -n[0] * sn + n[2] * cs];
    tri(B, a, r1, b, rot(n1)); tri(B, a, r0, r1, rot(n1)); tri(B, f, e, r1, rot(n2)); tri(B, f, r1, r0, rot(n2));
    tri(B, a, f, r0, rot([-1, 0, 0])); tri(B, b, r1, e, rot([1, 0, 0]));
  };
  const dome = (cx, cy, cz, r, c, hk = 1, seg = 14) => {   // полусфера (hk — вытянутость)
    col.set(c); const B = vpart(cx, cz), rings = 6;
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const t0 = j / rings * Math.PI / 2, t1 = (j + 1) / rings * Math.PI / 2, a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
      const P = (t, a) => [cx + Math.cos(t) * Math.cos(a) * r, cy + Math.sin(t) * r * hk, cz + Math.cos(t) * Math.sin(a) * r];
      const n = [Math.cos((t0 + t1) / 2) * Math.cos((a0 + a1) / 2), Math.sin((t0 + t1) / 2), Math.cos((t0 + t1) / 2) * Math.sin((a0 + a1) / 2)];
      tri(B, P(t0, a0), P(t1, a1), P(t0, a1), n); tri(B, P(t0, a0), P(t1, a0), P(t1, a1), n);
    }
  };
  const solid = (x0, z0, x1, z1) => boxes.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]);
  // =====================================================================================================
  // ПЛАН (север = −z). Как на карте и фото: на севере ряд высоток «Шали-Сити» (слева две ступенчатые, по центру —
  // башня с часами и зелёным куполом, справа три в ряд); перед ними (южнее) площадь-сквер с дорожками и кольцом;
  // ещё южнее, ПЕРЕД зданиями, — мечеть «Гордость мусульман» с парком; западнее мечети — улица и большая парковка;
  // южнее мечети — главная улица (широкая, с аллеей), за ней ТРЦ «Лейла»; ещё южнее — река Басс. Вокруг — частный сектор.
  // =====================================================================================================
  const SX0 = -250, SX1 = 300, SZ0 = -262, SZ1 = 185;   // центр: между западной/восточной улицами и северной/главной
  const RIV_Z0 = 330, RIV_Z1 = 362;                      // река Басс
  const inSpecial = (x0, z0, x1, z1) => x1 > SX0 - 6 && x0 < SX1 + 6 && z1 > SZ0 - 6 && z0 < SZ1 - 6;

  // ---------------- земля, вода, дороги ----------------
  const grass = new THREE.MeshStandardMaterial({ map: tileTex('#5f7d40', null, 1), roughness: 1 }); grass.userData.grassVar = 1;
  const base = new FlatBatch(0, 6); base.rect(X0 - 400, Z0 - 400, X1 + 400, RIV_Z0); base.rect(X0 - 400, RIV_Z1, X1 + 400, Z1 + 400); group.add(base.mesh(grass));
  // русло: берега-откосы и вода ниже уровня города
  { const bankM = new THREE.MeshStandardMaterial({ color: 0x8a8068, roughness: 1 }), wat = new THREE.MeshStandardMaterial({ color: 0x5f8f8a, roughness: 0.25, metalness: 0.1 }); wat.userData.snowMul = 0;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 800, RIV_Z1 - RIV_Z0), wat); w.rotation.x = -Math.PI / 2; w.position.set(0, -2.2, (RIV_Z0 + RIV_Z1) / 2); group.add(w);
    const bk = new THREE.PlaneGeometry(X1 - X0 + 800, 5); for (const [z, a] of [[RIV_Z0 + 2, -Math.PI / 2 + 0.75], [RIV_Z1 - 2, -Math.PI / 2 - 0.75]]) { const m = new THREE.Mesh(bk, bankM); m.rotation.x = a; m.position.set(0, -1.1, z); group.add(m); }
    
  }
  const asph = new THREE.MeshStandardMaterial({ map: asphaltMap.clone(), roughness: 0.9 }); asph.map.needsUpdate = true; asph.userData.snowMul = 0.4;
  const walkM = new THREE.MeshStandardMaterial({ map: tileTex('#b9b4a8', 'rgba(60,60,60,.3)', 4), roughness: 0.95 }); walkM.userData.snowMul = 0.6;
  const marble = new THREE.MeshStandardMaterial({ map: tileTex('#ece6da', 'rgba(150,130,100,.35)', 3), roughness: 0.6 });
  const road = new FlatBatch(0.02, 5), walk = new FlatBatch(0.035, 2), paint = new FlatBatch(0.03, 1), plaza = new FlatBatch(0.04, 3), park = new FlatBatch(0.05, 3), lot = new FlatBatch(0.025, 5);
  const rect = (fb, x0, z0, x1, z1) => fb.rect(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
  // улицы частного сектора идут с лёгким разнобоем шага — город не «по линейке»
  const roads = [
    { id: 'KAD', ns: true, c: -40, h: 9, walk: 5, a: SZ0, b: Z1, wide: true },               // улица к центру: между парковкой и мечетью
    { id: 'CEN', ns: false, c: SZ1, h: 10, walk: 6, a: X0, b: X1, wide: true },                // главная улица (южнее мечети)
    { id: 'NOR', ns: false, c: SZ0, h: 5, walk: 3, a: X0, b: X1 },                             // за высотками
    { id: 'WES', ns: true, c: SX0, h: 5, walk: 3, a: Z0, b: Z1 },
    { id: 'EAS', ns: true, c: SX1, h: 6, walk: 3, a: Z0, b: Z1 },
  ];
  [-468, -362, 412, 508].forEach((c) => roads.push({ id: 'n' + c, ns: true, c, h: 4, walk: 2, a: Z0, b: Z1 }));
  [-470, -368, 268, 446, 520].forEach((c) => roads.push({ id: 'e' + c, ns: false, c, h: 4, walk: 2, a: X0, b: X1 }));
  // переулки частного сектора (без тротуаров): короткие, только внутри кварталов
  const crossers = (r) => roads.filter((o) => o.ns !== r.ns && r.c > o.a - 1 && r.c < o.b + 1 && o.c > r.a - 1 && o.c < r.b + 1);
  const segs = (r, pad) => {
    const cut = crossers(r).map((o) => [o.c - pad(o), o.c + pad(o)]).sort((p, q) => p[0] - q[0]); const out = []; let t = r.a;
    for (const [c0, c1] of cut) { if (c0 > t) out.push([t, c0]); t = Math.max(t, c1); } if (t < r.b) out.push([t, r.b]); return out;
  };
  const strip = (fb, r, o0, o1, t0, t1) => (r.ns ? rect(fb, r.c + o0, t0, r.c + o1, t1) : rect(fb, t0, r.c + o0, t1, r.c + o1));
  roads.forEach((r) => {
    for (const [t0, t1] of (r.ns ? [[r.a, r.b]] : segs(r, (o) => o.h))) strip(road, r, -r.h, r.h, t0, t1);
    for (const [t0, t1] of segs(r, (o) => o.h + o.walk)) { strip(walk, r, -r.h - r.walk, -r.h, t0, t1); strip(walk, r, r.h, r.h + r.walk, t0, t1); }
    if (r.ns) crossers(r).forEach((o) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) rect(walk, r.c + sx * r.h, o.c + sz * o.h, r.c + sx * (r.h + r.walk), o.c + sz * (o.h + o.walk)); });
    for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 1)) {
      if (r.wide) { strip(paint, r, -0.12, 0.12, t0, t1); for (const o of [-r.h / 2, r.h / 2]) for (let t = t0 + 2; t + 3 < t1; t += 9) strip(paint, r, o - 0.08, o + 0.08, t, t + 3); }
      else for (let t = t0 + 2; t + 2 < t1; t += 7) strip(paint, r, -0.07, 0.07, t, t + 2);
    }
    // мосты через Басс: проезд над водой + парапеты
    if (r.ns && r.a < RIV_Z0 && r.b > RIV_Z1) {
      for (const s of [-1, 1]) { box(r.c + s * (r.h + 0.4), 0.55, (RIV_Z0 + RIV_Z1) / 2, 0.4, 1.1, RIV_Z1 - RIV_Z0 + 6, 0xd8d6cf); }
      box(r.c, -0.6, (RIV_Z0 + RIV_Z1) / 2, r.h * 2 + 1.2, 1.2, RIV_Z1 - RIV_Z0 + 4, 0xbdb8ac);
    }
  });
  // вода — коллизия кусками между мостами
  { const bridgeX = roads.filter((r) => r.ns && r.a < RIV_Z0 && r.b > RIV_Z1).map((r) => [r.c - r.h, r.c + r.h]).sort((a, b) => a[0] - b[0]); let x = X0 - 400;
    for (const [a, b] of bridgeX) { boxes.push([x, RIV_Z0 + 1, a, RIV_Z1 - 1]); x = b; } boxes.push([x, RIV_Z0 + 1, X1 + 400, RIV_Z1 - 1]); }
  group.add(road.mesh(asph)); group.add(walk.mesh(walkM));
  const paintM = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.7 }); paintM.userData.snowMul = 0.4; group.add(paint.mesh(paintM));
  roads.filter((r) => r.wide).forEach((r) => { for (const [t0, t1] of segs(r, (o) => o.h + o.walk)) for (const s of [-1, 1]) { const o = s * (r.h + 0.1), L = t1 - t0, m = (t0 + t1) / 2; if (r.ns) box(r.c + o, 0.09, m, 0.22, 0.18, L, 0xd8d6cf); else box(m, 0.09, r.c + o, L, 0.18, 0.22, 0xd8d6cf); } });

  // ---------------- материалы зданий ----------------
  const facade = (wall, glass, opts) => { const t = facadeTex(wall, glass, opts); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, emissive: new THREE.Color(0xffd9a0), emissiveMap: t, emissiveIntensity: 0 }); };
  const nightFac = [];
  const roofM = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.9 });
  const BB = {};
  const bb = (key, mk) => BB[key] || (BB[key] = { b: new BoxBatch(), m: mk() });
  const house = (key, mk, cx, cz, w, d, h, y0 = 0) => { bb(key, mk).b.add(cx, y0 + h / 2, cz, w, h, d); };
  const forestItems = [];
  const white = 0xf4f2ec, gold = 0xd9b45a, goldD = 0xb8923a;

  // ---------------- «Шали-Сити»: ряд высоток на севере центра ----------------
  const TVC = { P: [], N: [], C: [] };
  const hiW = () => facade('#f1f1ec', '#3b6f78', { kind: 'plaster' }), curt = () => facade('#d9e4e0', '#2a8f8a', { curtain: true });
  const hi = (cx, cz, w, d, floors, domes = 2) => {   // белая высотка с балконами, зелёное остекление по оси, куполки на крыше
    const h = floors * 3.1; house('hiW', hiW, cx, cz, w, d, h);
    bb('curt', curt).b.add(cx, h / 2 + 0.5, cz + d / 2 + 0.35, Math.min(5, w * 0.22), h + 1, 0.8);
    for (let f = 2; f < floors; f += 1) box(cx, f * 3.1, cz + d / 2 + 0.6, w - 1, 0.14, 1.2, 0xffffff);   // балконные плиты
    box(cx, h + 0.4, cz, w + 0.4, 0.8, d + 0.4, 0xf2f2ee);
    for (let k = 0; k < domes; k++) { const x = cx + (domes === 1 ? 0 : (k / (domes - 1) - 0.5) * w * 0.6); cyl(x, h + 0.8, cz, 2.4, 2.4, 3, 0xf2f2ee, 12); dome(x, h + 3.8, cz, 2.4, 0xf6f6f2, 1.1); }
    solid(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2);
  };
  // слева: две ступенчатые (как на фото — выше к центру)
  hi(40, -225, 22, 20, 14); hi(67, -222, 18, 26, 17, 3);
  // центр: башня с часами и зелёным стеклянным куполом
  const tx = 130, tz = -222, th = 62;
  house('hiW', hiW, tx, tz, 34, 26, th);
  for (const s of [-1, 1]) bb('curt', curt).b.add(tx + s * 8, th / 2 - 4, tz + 13.4, 12, th - 10, 0.8);   // два стеклянных «столба» фасада
  bb('curt', curt).b.add(tx, 4, tz + 13.4, 30, 8, 0.8);
  for (const s of [-1, 1]) box(tx + s * 8, th - 4, tz + 13.6, 10, 8, 0.6, 0xf4f4f0);   // арки наверху
  box(tx, th - 4, tz + 13.7, 4.4, 4.4, 0.3, 0xfafafa); box(tx, th - 3.4, tz + 13.9, 0.3, 1.8, 0.2, 0x111111); box(tx + 0.6, th - 4, tz + 13.9, 1.4, 0.25, 0.2, 0x111111);
  box(tx, th + 1, tz, 36, 2, 28, 0xf4f4f0);
  { TGT = TVC; cyl(tx, th + 2, tz, 17, 17, 3, 0x2f8f86, 24); dome(tx, th + 5, tz, 17, 0x2f8f86, 0.62, 24); cyl(tx, th + 15.3, tz, 1.4, 0.4, 3, 0x2f8f86, 8); cyl(tx, th + 18, tz, 0.15, 0.1, 3, 0xd04040, 6); TGT = null; }
  solid(tx - 17, tz - 13, tx + 17, tz + 13);
  // справа: три высотки в ряд
  hi(185, -222, 26, 18, 16); hi(220, -222, 24, 18, 17); hi(255, -220, 24, 18, 16);
  // ещё восточнее — «длинное» красное двухэтажное здание (школа/администрация) и стадион, как на фото
  house('red', () => facade('#d8cfc0', '#5a7c8c', { kind: 'brick' }), -75, -215, 40, 14, 7); gable(-75, 7, -215, 41, 15, 2.6, 0xa0322a);
  solid(-95, -222, -55, -208);
  { const fx = -170, fz = -212; box(fx, 0.03, fz, 100, 0.05, 60, 0x9a5a3e); box(fx, 0.06, fz, 88, 0.05, 48, 0x3f8f3a); box(fx, 0.08, fz, 0.3, 0.02, 48, 0xffffff); cyl(fx, 0.08, fz, 7, 7, 0.02, 0x3f8f3a, 16);
    for (const s of [-1, 1]) { box(fx + s * 42, 1.2, fz, 0.15, 2.4, 7, 0xffffff); box(fx, 2.5, fz + s * 32, 100, 5, 0.2, 0x2a2a2a); solid(fx - 50, fz + s * 32 - 0.3, fx + 50, fz + s * 32 + 0.3); } }

  // ---------------- площадь перед высотками: сквер, дорожки, кольцо, детская площадка ----------------
  rect(plaza, -26, -205, SX1 - 8, -150);
  for (const [x0, z0, x1, z1] of [[-20, -196, 60, -160], [74, -196, 118, -160], [142, -196, 186, -160], [200, -196, 288, -160]]) rect(park, x0, z0, x1, z1);
  // кольцевая эстакада-беседка (как на фото со стороны высоток) и детская площадка
  { const rx = -150, rz = -120; for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; cyl(rx + Math.cos(a) * 16, 0, rz + Math.sin(a) * 16, 0.35, 0.35, 5.5, 0xf2f2ee, 6); circles.push([rx + Math.cos(a) * 16, rz + Math.sin(a) * 16, 0.4]); }
    for (let k = 0; k < 40; k++) { const a = k / 40 * 6.283, a1 = (k + 1) / 40 * 6.283; const x = rx + Math.cos((a + a1) / 2) * 16, z = rz + Math.sin((a + a1) / 2) * 16; box(x, 5.8, z, 2.6, 0.5, 3.2, 0xf6f6f2, -(a + a1) / 2); } }
  // ---------------- западнее мечети: сквер с изогнутыми газонами и большая парковка ----------------
  rect(plaza, SX0 + 8, -146, -52, -40);
  for (const [x0, z0, x1, z1] of [[-236, -140, -175, -100], [-128, -140, -60, -100], [-236, -90, -175, -48], [-160, -94, -64, -48]]) rect(park, x0, z0, x1, z1);
  { const pgx = -105, pgz = -122; box(pgx, 0.05, pgz, 14, 0.1, 12, 0xb5432f); box(pgx - 3, 1.2, pgz, 0.2, 2.4, 3, 0x2f6cb5); box(pgx + 3, 1.2, pgz, 0.2, 2.4, 3, 0x2f6cb5); box(pgx, 2.4, pgz, 6.2, 0.15, 0.15, 0xf2b81c); }
  rect(lot, SX0 + 8, -32, -52, SZ1 - 14);
  { const carCols = [0xffffff, 0x111111, 0xc0c0c0, 0x2b2b2b, 0xe8e8e8, 0x8a8f96, 0x1f3a5f, 0x6b0f14, 0xf0f0f0];
    for (let z = -22; z < SZ1 - 24; z += 14) for (let x = SX0 + 14; x < -58; x += 3) {
      paint.rect(x - 1.5, z - 2.6, x - 1.42, z + 2.6);
      if (rnd() < 0.5) { const c = carCols[(rnd() * carCols.length) | 0]; box(x, 0.55, z, 1.8, 0.75, 4.4, c); box(x, 1.15, z + 0.2, 1.6, 0.55, 2.4, c); box(x, 1.16, z + 0.2, 1.62, 0.4, 2.2, 0x1b2430); solid(x - 1, z - 2.3, x + 1, z + 2.3); }
    } }

  // ---------------- мечеть «Гордость мусульман»: прямо перед высотками, портал на юг ----------------
  const mosqueM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.05, emissive: new THREE.Color(0xfff3d8), emissiveIntensity: 0 });
  const MVC = { P: [], N: [], C: [] };
  const mx = 130, mz = 10;
  rect(plaza, -26, -146, SX1 - 8, SZ1 - 14);
  TGT = MVC;
  {
    // цоколь, зал, широкие ступени к главному порталу (юг)
    box(mx, 1, mz, 70, 2, 76, 0xe9e4d8); box(mx, 11, mz, 58, 18, 64, white);
    for (let k = 0; k < 7; k++) box(mx, 0.25 + k * 0.3, mz + 38 + 8 - k * 1.2, 34, 0.5 + k * 0.6, 2.4, 0xe6e0d2);
    box(mx, 16, mz + 33, 30, 32, 7, white);                                   // портал
    box(mx, 13, mz + 36.6, 14, 22, 0.5, 0xc9d3d6);                             // арка (ниша)
    box(mx, 25.5, mz + 36.7, 16, 1.6, 0.4, gold); box(mx, 30, mz + 36.7, 28, 3, 0.3, 0xe7dcc4);   // золотой пояс и орнамент
    for (const s of [-1, 1]) { box(mx + s * 15.5, 34, mz + 33, 2.5, 4, 2.5, white); cyl(mx + s * 15.5, 36, mz + 33, 1.4, 1.1, 3, white); dome(mx + s * 15.5, 39, mz + 33, 1.4, white, 1.4); cyl(mx + s * 15.5, 41, mz + 33, 0.15, 0.05, 1.6, gold, 6); }
    // боковые арочные окна и пояс
    for (let k = -2; k <= 2; k++) for (const s of [-1, 1]) { box(mx + s * 29.2, 10, mz + k * 11, 0.4, 9, 4.6, 0x8fa3ad); box(mx + s * 29.3, 15, mz + k * 11, 0.3, 0.6, 5, gold); }
    for (const s of [-1, 1]) { box(mx + 12, 10, mz + s * 0 - 32.2, 4.6, 9, 0.4, 0x8fa3ad); box(mx - 12, 10, mz - 32.2, 4.6, 9, 0.4, 0x8fa3ad); }
    box(mx, 19.6, mz, 58.6, 1.2, 64.6, gold);
    // главный купол: барабан с окнами, ребристая полусфера, золотое навершие
    cyl(mx, 20, mz, 19, 18.5, 8, white, 24); for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832; box(mx + Math.cos(a) * 18.8, 24, mz + Math.sin(a) * 18.8, 1.2, 5, 1.2, 0x9bb0ba, -a); }
    dome(mx, 28, mz, 18.5, white, 1.05, 24);
    for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832; for (let j = 0; j < 5; j++) { const t = (j + 0.5) / 5 * 1.4, r = Math.cos(t) * 18.7, y = 28 + Math.sin(t) * 18.7 * 1.05; box(mx + Math.cos(a) * r, y, mz + Math.sin(a) * r, 0.45, 3.4, 0.45, goldD, -a); } }
    cyl(mx, 47.2, mz, 2.4, 1.4, 2, gold); dome(mx, 49.2, mz, 1.4, gold); cyl(mx, 50.5, mz, 0.25, 0.1, 5, gold, 6);
    // полукупола и малые купола вокруг главного (как на фото — «гроздь»)
    for (const [dx, dz, r] of [[0, 20, 10], [0, -20, 10], [20, 0, 10], [-20, 0, 10]]) { cyl(mx + dx, 20, mz + dz, r, r, 2, white, 16); dome(mx + dx, 22, mz + dz, r, white, 0.9, 16); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { cyl(mx + sx * 21, 20, mz + sz * 24, 6, 6, 3, white, 16); dome(mx + sx * 21, 23, mz + sz * 24, 6, white, 1.15, 16); cyl(mx + sx * 21, 29.8, mz + sz * 24, 0.5, 0.15, 2.4, gold, 6); }
    for (let k = -2; k <= 2; k++) for (const s of [-1, 1]) { cyl(mx + s * 26, 20, mz + k * 11, 2.4, 2.4, 2, white); dome(mx + s * 26, 22, mz + k * 11, 2.4, white, 1.2); }
    // 4 минарета по углам: ствол с гранями, 3 балкона, фонарь, куполок, золотой полумесяц
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = mx + sx * 44, z = mz + sz * 46;
      cyl(x, 0, z, 4.4, 4.4, 8, white, 8); cyl(x, 8, z, 3, 2.6, 48, white, 12);
      for (const y of [22, 36, 50]) { cyl(x, y, z, 4, 4, 1.2, white, 12); cyl(x, y + 1.2, z, 4.1, 4.1, 0.6, gold, 12); }
      cyl(x, 56, z, 2.4, 2.4, 6, 0xdfe7ea, 8); cyl(x, 62, z, 2.8, 2.8, 0.8, white, 12); dome(x, 62.8, z, 2.5, white, 1.5); cyl(x, 66.5, z, 0.3, 0.1, 4, gold, 6); box(x, 70.6, z, 0.25, 1.2, 1.2, gold);
      circles.push([x, z, 4.6]);
    }
    solid(mx - 35, mz - 38, mx + 35, mz + 48);
    // павильоны с куполами (у дороги на северо-западе и в южном парке), фонтаны
    const pav = (x, z, ry = 0) => {
      box(x, 0.3, z, 20, 0.6, 11, 0xe9e4d8, ry);
      const c = Math.cos(ry), sn = Math.sin(ry);
      for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { const lx = -9 + k * 3.6, lz = s * 4.6; cyl(x + lx * c + lz * sn, 0.6, z - lx * sn + lz * c, 0.35, 0.35, 4.2, white, 8); }
      box(x, 5.2, z, 20.5, 1.2, 11.5, white, ry);
      for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const lx = -6 + k * 6, lz = s * 2.6; dome(x + lx * c + lz * sn, 5.8, z - lx * sn + lz * c, 2.6, white, 1.15); }
      solid(x - 10, z - 6, x + 10, z + 6);
    };
    pav(-6, -60, Math.PI / 2); pav(240, 150); pav(20, 150);
    for (const [fx, fz] of [[250, 60], [mx, mz + 70]]) { cyl(fx, 0, fz, 6, 6, 0.6, 0xe2ddd0, 8); cyl(fx, 0.6, fz, 5.2, 5.2, 0.02, 0x4f8fb0, 8); cyl(fx, 0.6, fz, 0.4, 0.2, 2.2, 0xe9f4fb, 6); circles.push([fx, fz, 6]); }
  }
  TGT = null;
  // парк мечети: газоны-«клумбы» и хвоя/лиственные рядами
  for (const [x0, z0, x1, z1] of [[-24, -140, 70, -80], [190, -140, 292, -80], [-24, -70, 66, 120], [196, -70, 292, 120], [-24, 128, 100, 178], [160, 128, 292, 178]]) {
    rect(park, x0, z0, x1, z1);
    for (let x = x0 + 4; x < x1 - 3; x += 7) for (let z = z0 + 4; z < z1 - 3; z += 7) if (rnd() < 0.55) { forestItems.push({ x: x + (rnd() - 0.5) * 2, z: z + (rnd() - 0.5) * 2, kind: rnd() < 0.6 ? 'pine' : rnd() < 0.5 ? 'birch' : 'locust', s: 0.55 + rnd() * 0.3, rot: rnd() * 6.28 }); circles.push([x, z, 0.5]); }
  }

  // ---------------- ТРЦ «Лейла» (южнее главной улицы) ----------------
  { const lx = 200, lz = 238; house('mall', () => facade('#e9e6df', '#4d7f95', { curtain: true }), lx, lz, 70, 34, 12); box(lx, 12.4, lz, 71, 0.8, 35, 0xd9d6cf);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const g = cv.getContext('2d'); g.fillStyle = '#1c3c78'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.font = '900 60px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ТРЦ «ЛЕЙЛА»', 256, 52);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; const sm = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.2 });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(26, 4.9), sm); sg.position.set(lx, 9.5, lz - 17.6); sg.rotation.y = Math.PI; group.add(sg);
    solid(lx - 35, lz - 17, lx + 35, lz + 17); rect(lot, lx - 50, lz - 50, lx + 50, lz - 19); }

  // ---------------- частный сектор: дома во всех участках, заборы, ворота, деревья во дворах ----------------
  const nsC = roads.filter((r) => r.ns && r.a < Z0 + 10).sort((a, b) => a.c - b.c), ewC = roads.filter((r) => !r.ns).sort((a, b) => a.c - b.c);
  const xs = [{ c: X0 - 30, h: 0, walk: 0 }].concat(nsC, [{ c: X1 + 30, h: 0, walk: 0 }]), zs = [{ c: Z0 - 30, h: 0, walk: 0 }].concat(ewC, [{ c: Z1 + 30, h: 0, walk: 0 }]);
  const wallCols = ['#e8dcc2', '#d9c7a5', '#efe6d6', '#c9a88a', '#e2d2b8', '#b8836a', '#d4b896'], roofCols = [0x9a3b2e, 0x7a3a2a, 0x2f5f4a, 0x3a4a6a, 0x8a5a3a, 0xa04a3a, 0x5b5f66, 0x7d2a22];
  const fenceCols = [0x9a5b46, 0xb87a5a, 0xd8cdb8, 0x8a4a3a, 0xcfc4ae, 0xa86a50];
  const facKeys = wallCols.map((wc, i) => ['h' + i, () => facade(wc, '#6d8794', { kind: i % 3 === 0 ? 'brick' : 'plaster' })]);
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    let x0 = xs[i].c + xs[i].h + xs[i].walk + 1, x1 = xs[i + 1].c - xs[i + 1].h - xs[i + 1].walk - 1, z0 = zs[j].c + zs[j].h + zs[j].walk + 1, z1 = zs[j + 1].c - zs[j + 1].h - zs[j + 1].walk - 1;
    if (x1 - x0 < 20 || z1 - z0 < 20) continue;
    if (inSpecial(x0, z0, x1, z1)) continue;
    const parts = (z0 < RIV_Z1 + 2 && z1 > RIV_Z0 - 2) ? [[z0, RIV_Z0 - 4], [RIV_Z1 + 4, z1]] : [[z0, z1]];
    for (const [z0, z1] of parts) {
    if (z1 - z0 < 20) continue;
    const W = x1 - x0, D = z1 - z0, nx = Math.max(1, Math.round(W / 25)), nz = Math.max(1, Math.round(D / 30)), pw = W / nx, pd = D / nz;
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      if (lowSpec && rnd() < 0.3) continue;
      const px0 = x0 + a * pw, pz0 = z0 + b * pd, px1 = px0 + pw, pz1 = pz0 + pd, cx = (px0 + px1) / 2, cz = (pz0 + pz1) / 2;
      if (px1 > 145 && px0 < 255 && pz0 < 260 && pz1 > 185) continue;   // ТРЦ «Лейла» и её парковка
      if (px1 > -56 && px0 < -24 && pz1 > SZ1) continue;                 // проезд улицы к центру
      const onW = a === 0, onE = a === nx - 1, onN = b === 0, onS = b === nz - 1;
      const fc = fenceCols[(rnd() * fenceCols.length) | 0], fh = 2.2 + rnd() * 0.7;
      // забор: улица — со стороны проезда, плюс одна общая стенка с соседом
      if (onN) box(cx, fh / 2, pz0 + 0.15, pw - 0.4, fh, 0.3, fc); if (onS) box(cx, fh / 2, pz1 - 0.15, pw - 0.4, fh, 0.3, fc);
      if (onW) box(px0 + 0.15, fh / 2, cz, 0.3, fh, pd - 0.4, fc); if (onE) box(px1 - 0.15, fh / 2, cz, 0.3, fh, pd - 0.4, fc);
      box(px1 - 0.1, fh * 0.45, cz, 0.2, fh * 0.9, pd - 0.6, fc); box(cx, fh * 0.45, pz1 - 0.1, pw - 0.6, fh * 0.9, 0.2, fc);
      const gate = onN ? [cx, pz0 + 0.2, 0] : onS ? [cx, pz1 - 0.2, 0] : onW ? [px0 + 0.2, cz, Math.PI / 2] : onE ? [px1 - 0.2, cz, Math.PI / 2] : null;
      if (gate) { box(gate[0], 1.45, gate[1], 4.4, 2.9, 0.35, [0x3a2f2a, 0x5a4a3a, 0x2c3a4a, 0x7a2a22][(rnd() * 4) | 0], gate[2]); box(gate[0], 3.05, gate[1], 4.8, 0.3, 0.55, 0xd9c9a8, gate[2]); }
      // дом 1–2 этажа (иногда с мансардой), крыша двускатная, у части — навес/гараж
      const floors = rnd() < 0.5 ? 2 : 1, hw = Math.max(8, Math.min(pw - 7, 10 + rnd() * 4)), hd = Math.max(7, Math.min(pd - 9, 9 + rnd() * 3));
      const hx = cx + (rnd() - 0.5) * (pw - hw - 4) * 0.6, hz = cz + (rnd() - 0.5) * (pd - hd - 4) * 0.6, hh = floors * 3.2;
      const [fk, mk] = facKeys[(rnd() * facKeys.length) | 0]; house(fk, mk, hx, hz, hw, hd, hh);
      gable(hx, hh, hz, hw + 1.2, hd + 1.2, 2.2 + rnd() * 1.2, roofCols[(rnd() * roofCols.length) | 0], rnd() < 0.5 ? 0 : Math.PI / 2);
      if (rnd() < 0.35) box(hx + hw / 2 + 2.5, 2.6, hz, 4.8, 0.2, hd * 0.8, 0x6a7078);   // навес
      solid(px0, pz0, px1, pz1);
      if (rnd() < 0.75) forestItems.push({ x: px0 + 3 + rnd() * (pw - 6), z: pz0 + 3 + rnd() * (pd - 6), kind: rnd() < 0.55 ? 'fruit' : rnd() < 0.5 ? 'locust' : 'oak', s: 0.75 + rnd() * 0.35, rot: rnd() * 6.28 });
    }
    }
  }
  // аллеи вдоль широких улиц
  roads.filter((r) => r.wide).forEach((r) => { for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 4)) for (let t = t0 + 4; t < t1 - 2; t += 11) for (const s of [-1, 1]) { const o = s * (r.h + r.walk - 1.2), x = r.ns ? r.c + o : t, z = r.ns ? t : r.c + o; forestItems.push({ x, z, kind: r.id === 'CEN' ? 'poplar' : 'plane', s: 0.75 + rnd() * 0.2, rot: rnd() * 6.28 }); circles.push([x, z, 0.5]); } });
  // горы на горизонте (на юге, как на фото) — без тумана, цвет дымки
  { const mg = new THREE.BufferGeometry(), P = [], N = []; const R0 = 1500;
    for (let k = 0; k < 90; k++) { const a0 = Math.PI * 0.08 + k / 90 * Math.PI * 0.84, a1 = Math.PI * 0.08 + (k + 1) / 90 * Math.PI * 0.84; const h0 = 90 + 70 * Math.abs(Math.sin(k * 0.37)) + 40 * Math.sin(k * 1.3), h1 = 90 + 70 * Math.abs(Math.sin((k + 1) * 0.37)) + 40 * Math.sin((k + 1) * 1.3);
      const p = (a, h) => [Math.cos(a) * R0, h, Math.sin(a) * R0]; const q = [p(a0, -20), p(a1, -20), p(a1, h1), p(a0, h0)]; for (const i of [0, 2, 1, 0, 3, 2]) { P.push(...q[i]); N.push(0, 0, -1); } }
    mg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); mg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    const mm = new THREE.MeshBasicMaterial({ color: 0x8a97ad, fog: false, side: THREE.DoubleSide }); mm.userData.snowMul = 0; const m = new THREE.Mesh(mg, mm); m.renderOrder = -1; group.add(m); }

  let forest = null;
  const treeFallback = new THREE.Group(); group.add(treeFallback);
  const growForest = () => { if (!forest && typeof FOREST !== 'undefined' && FOREST.lib) { forest = new Forest(group, forestItems, lowSpec); treeFallback.visible = false; } };
  if (!(typeof FOREST !== 'undefined' && FOREST.lib)) {
    const g1 = new THREE.ConeGeometry(1.8, 6, 7); g1.translate(0, 4, 0);
    const im = new THREE.InstancedMesh(g1, new THREE.MeshStandardMaterial({ color: 0x3f6a34, roughness: 1, flatShading: true }), forestItems.length); const m4 = new THREE.Matrix4();
    forestItems.forEach((it, i) => im.setMatrixAt(i, m4.makeTranslation(it.x, 0, it.z))); im.castShadow = true; treeFallback.add(im);
  }
  growForest();
  group.add(plaza.mesh(marble));
  const parkG = new THREE.MeshStandardMaterial({ map: tileTex('#4f7a38', null, 1), roughness: 1 }); parkG.userData.grassVar = 1; group.add(park.mesh(parkG));
  const lotM = new THREE.MeshStandardMaterial({ map: asphaltMap.clone(), roughness: 0.95, color: 0xbfbfbf }); lotM.map.needsUpdate = true; lotM.userData.snowMul = 0.4; group.add(lot.mesh(lotM));

  // ---------------- фонари ----------------
  const lampHead = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd08a, emissiveIntensity: 0.4 });
  const heads = [];
  roads.forEach((r) => { const step = r.wide ? 26 : 42; for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 3)) for (let t = t0 + 6; t < t1 - 3; t += step) for (const s of (r.wide ? [-1, 1] : [1])) {
    const z0c = r.ns ? t : r.c; if (z0c > RIV_Z0 - 4 && z0c < RIV_Z1 + 4) continue;
    const o = s * (r.h + 0.8), x = r.ns ? r.c + o : t, z = r.ns ? t : r.c + o, ax = r.ns ? -s : 0, az = r.ns ? 0 : -s, hy = r.wide ? 9 : 7;
    cyl(x, 0, z, 0.12, 0.09, hy, 0xe8e8e4, 6); box(x + ax * 0.9, hy, z + az * 0.9, r.ns ? 1.8 : 0.12, 0.12, r.ns ? 0.12 : 1.8, 0xe8e8e4);
    heads.push([x + ax * 1.7, hy - 0.15, z + az * 1.7]); circles.push([x, z, 0.25]);
  } });
  for (let k = 0; k < 18; k++) { const a = k / 18 * 6.283, x = mx + Math.cos(a) * 62, z = mz + 4 + Math.sin(a) * 66; cyl(x, 0, z, 0.1, 0.08, 4.5, 0xe8e8e4, 6); heads.push([x, 4.6, z]); circles.push([x, z, 0.2]); }
  const headG = new THREE.BoxGeometry(0.7, 0.22, 0.4), hIM = new THREE.InstancedMesh(headG, lampHead, heads.length), hm = new THREE.Matrix4();
  heads.forEach((h, i) => hIM.setMatrixAt(i, hm.makeTranslation(h[0], h[1], h[2]))); group.add(hIM);
  heads.forEach((h) => lights.push(h));

  // ---------------- сборка мешей ----------------
  const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
  const mkMesh = (B, mat) => { if (!B.P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.C, 3)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; group.add(m); return m; };
  for (const k in VC) mkMesh(VC[k], vcMat);
  mkMesh(MVC, mosqueM);
  const tvMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.6, emissive: new THREE.Color(0x2fbfa8), emissiveIntensity: 0 }); mkMesh(TVC, tvMat);
  for (const k in BB) { BB[k].b.addTo(group, 'w', BB[k].m); BB[k].b.addTo(group, 'r', roofM); nightFac.push(BB[k].m); }
  // края карты
  boxes.push([X0 - 60, Z0 - 60, X1 + 60, Z0 - 20], [X0 - 60, Z1 + 20, X1 + 60, Z1 + 60], [X0 - 60, Z0 - 60, X0 - 20, Z1 + 60], [X1 + 20, Z0 - 60, X1 + 60, Z1 + 60]);

  // ---------------- ночь и дождь ----------------
  let lastNight = -1;
  const setNight = (n) => {
    if (Math.abs(n - lastNight) < 0.01) return; lastNight = n;
    lampHead.emissiveIntensity = 0.4 + n * 3.5;
    mosqueM.emissiveIntensity = n * 0.55;            // мечеть ночью подсвечена целиком, как на фото
    tvMat.emissiveIntensity = n * 0.6;               // зелёный купол башни светится
    for (const m of nightFac) m.emissiveIntensity = n * 0.22;   // окна домов теплеют
  };
  const setWet = (k) => { asph.roughness = 0.9 - 0.62 * k; asph.metalness = 0.15 * k; asph.color.setScalar(1 - 0.38 * k); walkM.roughness = 0.95 - 0.5 * k; };

  // полосы для трафика
  const lanes = roads.map((r) => ({ ns: r.ns, c: r.c, a: r.a + 3, b: r.b - 3, offs: r.wide ? [4.4, 8.6] : [2.5], id: r.id, hw: r.h, walk: r.walk }));
  lanes.forEach((L) => { L.cross = []; lanes.forEach((O, oi) => { if (O.ns !== L.ns && O.c >= L.a - 1 && O.c <= L.b + 1 && L.c >= O.a - 1 && L.c <= O.b + 1) L.cross.push({ t: O.c, o: oi }); }); L.cross.sort((p, q) => p.t - q.t); });
  const crowds = autoCrowds(lanes, 22);
  const tufts = new Tufts(group, groundMask(base.r.concat(park.r), road.r.concat(walk.r, plaza.r, lot.r), boxes), lowSpec);
  return { group, boxes, circles, spawn: [-35.6, 120, 0], fogFar: 650, update: (cam) => { growForest(); if (forest) forest.update(cam); tufts.update(cam); }, setNight, setWet, lanes, lights, city: true, crowds };
}

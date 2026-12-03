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

  // ---------------- земля и дороги ----------------
  const grass = new THREE.MeshStandardMaterial({ map: tileTex('#5f7d40', null, 1), roughness: 1 }); grass.userData.grassVar = 1;
  const base = new FlatBatch(0, 6); base.rect(X0 - 400, Z0 - 400, X1 + 400, Z1 + 400); group.add(base.mesh(grass));
  const asph = new THREE.MeshStandardMaterial({ map: asphaltMap.clone(), roughness: 0.9 }); asph.map.needsUpdate = true; asph.userData.snowMul = 0.4;
  const walkM = new THREE.MeshStandardMaterial({ map: tileTex('#b9b4a8', 'rgba(60,60,60,.3)', 4), roughness: 0.95 }); walkM.userData.snowMul = 0.6;
  const marble = new THREE.MeshStandardMaterial({ map: tileTex('#ece6da', 'rgba(150,130,100,.35)', 3), roughness: 0.6 });
  const road = new FlatBatch(0.02, 5), walk = new FlatBatch(0.035, 2), paint = new FlatBatch(0.03, 1), plaza = new FlatBatch(0.04, 3), park = new FlatBatch(0.03, 3), lot = new FlatBatch(0.025, 5);
  const rect = (fb, x0, z0, x1, z1) => fb.rect(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
  const roads = [
    { id: 'KAD', ns: true, c: 0, h: 10, walk: 6, a: Z0, b: Z1, wide: true },     // улица Кадырова
    { id: 'CEN', ns: false, c: 0, h: 10, walk: 5, a: X0, b: X1, wide: true },
  ];
  [-480, -370, -250, 300, 420].forEach((c) => roads.push({ id: 'n' + c, ns: true, c, h: 4.5, walk: 2.5, a: Z0, b: Z1 }));
  [-460, -350, -250, 150, 270, 390, 490].forEach((c) => roads.push({ id: 'e' + c, ns: false, c, h: 4.5, walk: 2.5, a: X0, b: X1 }));
  const crossers = (r) => roads.filter((o) => o.ns !== r.ns);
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
      if (r.wide) { strip(paint, r, -0.12, 0.12, t0, t1); for (const o of [-5, 5]) for (let t = t0 + 2; t + 3 < t1; t += 9) strip(paint, r, o - 0.08, o + 0.08, t, t + 3); }
      else for (let t = t0 + 2; t + 2 < t1; t += 7) strip(paint, r, -0.07, 0.07, t, t + 2);
    }
  });
  group.add(road.mesh(asph)); group.add(walk.mesh(walkM));
  const paintM = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.7 }); paintM.userData.snowMul = 0.4; group.add(paint.mesh(paintM));
  // поребрик вдоль широких улиц
  roads.filter((r) => r.wide).forEach((r) => { for (const [t0, t1] of segs(r, (o) => o.h + o.walk)) for (const s of [-1, 1]) { const o = s * (r.h + 0.1), L = t1 - t0, m = (t0 + t1) / 2; if (r.ns) box(r.c + o, 0.09, m, 0.22, 0.18, L, 0xd8d6cf); else box(m, 0.09, r.c + o, L, 0.18, 0.22, 0xd8d6cf); } });

  // кварталы между дорогами
  const nsC = roads.filter((r) => r.ns).sort((a, b) => a.c - b.c), ewC = roads.filter((r) => !r.ns).sort((a, b) => a.c - b.c);
  const blocks = [];
  const xs = [{ c: X0 - 30, h: 0, walk: 0 }].concat(nsC, [{ c: X1 + 30, h: 0, walk: 0 }]), zs = [{ c: Z0 - 30, h: 0, walk: 0 }].concat(ewC, [{ c: Z1 + 30, h: 0, walk: 0 }]);
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const x0 = xs[i].c + xs[i].h + xs[i].walk + 1, x1 = xs[i + 1].c - xs[i + 1].h - xs[i + 1].walk - 1, z0 = zs[j].c + zs[j].h + zs[j].walk + 1, z1 = zs[j + 1].c - zs[j + 1].h - zs[j + 1].walk - 1;
    if (x1 - x0 > 20 && z1 - z0 > 20) blocks.push([x0, z0, x1, z1]);
  }
  const inB = (b, x, z) => x > b[0] && x < b[2] && z > b[1] && z < b[3];

  // ---------------- материалы зданий ----------------
  const facade = (wall, glass, opts) => { const t = facadeTex(wall, glass, opts); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, emissive: new THREE.Color(0xffd9a0), emissiveMap: t, emissiveIntensity: 0 }); };
  const nightFac = [];
  const roofM = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.9 });
  const BB = {};   // BoxBatch по материалу
  const bb = (key, mk) => BB[key] || (BB[key] = { b: new BoxBatch(), m: mk() });
  const house = (key, mk, cx, cz, w, d, h) => { const B = bb(key, mk); B.b.add(cx, h / 2, cz, w, h, d); };

  // ---------------- мечеть «Гордость мусульман» ----------------
  const MB = blocks.find((b) => inB(b, 150, -120));
  const white = 0xf4f2ec, gold = 0xd9b45a, goldD = 0xb8923a;
  const mosqueM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.05, emissive: new THREE.Color(0xfff3d8), emissiveIntensity: 0 });
  const MVC = { P: [], N: [], C: [] };   // мечеть отдельным мешем (своя подсветка ночью)
  if (MB) {
    const [bx0, bz0, bx1, bz1] = MB;
    rect(plaza, bx0 + 4, bz0 + 4, bx1 - 4, bz1 - 4);
    const mx = (bx0 + bx1) / 2 + 12, mz = (bz0 + bz1) / 2 - 6;
    const build = () => {
      // основной зал + цоколь и ступени
      box(mx, 1, mz, 74, 2, 64, 0xe9e4d8); box(mx, 11, mz, 64, 18, 54, white);
      for (let k = 0; k < 6; k++) box(mx - 32 - 2 - k * 1.2, 0.3 + k * 0.35, mz, 2.4, 0.6 + k * 0.7, 30, 0xe6e0d2);
      // главный портал (запад, к улице Кадырова): высокая арка
      box(mx - 33, 15, mz, 6, 30, 26, white); box(mx - 36.2, 12, mz, 0.6, 20, 12, 0xcfd8dc); box(mx - 36.3, 22.5, mz, 0.5, 2.5, 13, gold);
      for (const s of [-1, 1]) { box(mx - 33, 32, mz + s * 13.5, 6.5, 6, 2.5, white); cyl(mx - 33, 35, mz + s * 13.5, 1.6, 1.2, 4, white); dome(mx - 33, 39, mz + s * 13.5, 1.6, gold); }
      // арочные окна по бокам (тёмные ниши) и золотой пояс
      for (let k = -2; k <= 2; k++) for (const s of [-1, 1]) { box(mx + k * 11, 10, mz + s * 27.2, 4.5, 9, 0.4, 0x8fa3ad); box(mx + k * 11, 15, mz + s * 27.3, 5, 0.6, 0.3, gold); }
      box(mx, 19.6, mz, 64.6, 1.2, 54.6, gold);
      // барабан и главный купол (ребристый: белый с золотыми рёбрами), навершие
      cyl(mx, 20, mz, 20, 19, 8, white, 24); for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832; box(mx + Math.cos(a) * 19.3, 24, mz + Math.sin(a) * 19.3, 1.2, 6, 1.2, 0x9bb0ba, -a); }
      dome(mx, 28, mz, 19, white, 1.05, 24);
      for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832; for (let j = 0; j < 5; j++) { const t = (j + 0.5) / 5 * 1.4, r = Math.cos(t) * 19.2, y = 28 + Math.sin(t) * 19.2 * 1.05; box(mx + Math.cos(a) * r, y, mz + Math.sin(a) * r, 0.5, 3.6, 0.5, goldD, -a); } }
      cyl(mx, 47.5, mz, 2.4, 1.4, 2, gold); dome(mx, 49.5, mz, 1.4, gold); cyl(mx, 50.8, mz, 0.25, 0.1, 5, gold, 6);
      // малые купола по углам и вдоль кромки
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { cyl(mx + sx * 23, 20, mz + sz * 19, 7, 7, 3, white, 16); dome(mx + sx * 23, 23, mz + sz * 19, 7, white, 1.1, 16); cyl(mx + sx * 23, 30.6, mz + sz * 19, 0.6, 0.2, 2.5, gold, 6); }
      for (let k = -2; k <= 2; k++) for (const s of [-1, 1]) { if (Math.abs(k) === 2) continue; cyl(mx + k * 10, 20, mz + s * 24, 3, 3, 2, white); dome(mx + k * 10, 22, mz + s * 24, 3, white, 1.1); }
      // 4 минарета по углам площади: ствол, 3 балкона, фонарь, куполок с полумесяцем
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = mx + sx * 46, z = mz + sz * 40;
        cyl(x, 0, z, 4.2, 4.2, 6, white, 8); cyl(x, 6, z, 2.9, 2.5, 46, white, 12);
        for (const y of [20, 33, 46]) { cyl(x, y, z, 3.8, 3.8, 1.2, white, 12); cyl(x, y + 1.2, z, 3.9, 3.9, 0.6, gold, 12); }
        cyl(x, 52, z, 2.4, 2.4, 6, 0xdfe7ea, 8); cyl(x, 58, z, 2.8, 2.8, 0.8, white, 12); dome(x, 58.8, z, 2.5, white, 1.5); cyl(x, 62.4, z, 0.3, 0.1, 4, gold, 6);
        box(x, 66.6, z, 0.25, 1.2, 1.2, gold);
        circles.push([x, z, 4.4]);
      }
      solid(mx - 37, mz - 32, mx + 37, mz + 32);
    };
    TGT = MVC; build(); TGT = null;
    // парк вокруг: газоны с хвоей, фонтаны, павильоны с куполами
    const pav = (x, z, ry = 0) => {
      box(x, 0.3, z, 20, 0.6, 11, 0xe9e4d8, ry);
      for (let k = 0; k < 5; k++) for (const s of [-1, 1]) { const lx = -8 + k * 4, lz = s * 4.5, c = Math.cos(ry), sn = Math.sin(ry); cyl(x + lx * c + lz * sn, 0.6, z - lx * sn + lz * c, 0.35, 0.35, 4.2, white, 8); }
      box(x, 5.2, z, 20.5, 1.2, 11.5, white, ry);
      for (let k = 0; k < 5; k++) { const lx = -8 + k * 4, c = Math.cos(ry), sn = Math.sin(ry); dome(x + lx * c, 5.8, z - lx * sn, 2.1, white, 1.15); cyl(x + lx * c, 8.2, z - lx * sn, 0.2, 0.05, 1.4, gold, 6); }
      solid(x - 10, z - 6, x + 10, z + 6);
    };
    pav(bx0 + 26, bz1 - 22); pav(bx1 - 24, bz1 - 22);
    for (const [fx, fz] of [[bx0 + 26, bz0 + 30], [bx1 - 22, bz0 + 30]]) { cyl(fx, 0, fz, 6, 6, 0.6, 0xe2ddd0, 8); cyl(fx, 0.6, fz, 5.2, 5.2, 0.02, 0x4f8fb0, 8); cyl(fx, 0.6, fz, 0.4, 0.2, 2.2, 0xe9f4fb, 6); circles.push([fx, fz, 6]); }
    // газоны парка (по краям площади) — на них хвойные
    for (const [x0, z0, x1, z1] of [[bx0 + 4, bz0 + 4, bx0 + 16, bz1 - 4], [bx1 - 16, bz0 + 4, bx1 - 4, bz1 - 4], [bx0 + 4, bz0 + 4, bx1 - 4, bz0 + 14], [bx0 + 40, bz1 - 14, bx1 - 40, bz1 - 4]]) rect(park, x0, z0, x1, z1);
  }

  // ---------------- «Шали-Сити» ----------------
  const SB = blocks.find((b) => inB(b, -130, -130));
  const towerGreen = new THREE.MeshStandardMaterial({ color: 0x2f8f86, metalness: 0.6, roughness: 0.2, emissive: new THREE.Color(0x2fbfa8), emissiveIntensity: 0 });
  const TVC = { P: [], N: [], C: [] };
  if (SB) {
    const [bx0, bz0, bx1, bz1] = SB;
    const hiW = () => facade('#eeeee8', '#3d6f6a', { kind: 'plaster' }), curt = () => facade('#d9e4e0', '#2a8f80', { curtain: true });
    // белые высотки 16 этажей с зелёной стеклянной гранью и куполками на крыше
    const hi = (cx, cz, w, d, floors) => {
      const h = floors * 3.1; house('hiW', hiW, cx, cz, w, d, h); const B = bb('curt', curt);
      B.b.add(cx - w / 2 + 2.2, h / 2 + 1, cz + d / 2 + 0.3, 4.4, h + 2, 0.8);   // зелёное остекление на углу
      box(cx, h + 0.4, cz, w + 0.4, 0.8, d + 0.4, 0xf2f2ee);
      for (const sx of [-1, 1]) { cyl(cx + sx * w * 0.3, h + 0.8, cz, 2.2, 2.2, 2.5, 0xf2f2ee, 12); dome(cx + sx * w * 0.3, h + 3.3, cz, 2.2, 0xf6f6f2, 1.1); }
      solid(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2);
    };
    hi(bx0 + 16, bz0 + 30, 22, 18, 16); hi(bx0 + 16, bz0 + 62, 18, 30, 14);
    hi(bx1 - 70, bz0 + 14, 26, 16, 16); hi(bx1 - 40, bz0 + 14, 24, 16, 17); hi(bx1 - 12, bz0 + 30, 16, 30, 15);
    // башня с часами и зелёным стеклянным куполом
    const tx = bx0 + 70, tz = bz0 + 22, th = 58;
    house('hiW', hiW, tx, tz, 30, 24, th); bb('curt', curt).b.add(tx, th / 2, tz + 12.3, 12, th, 0.8); bb('curt', curt).b.add(tx, th / 2, tz - 12.3, 12, th, 0.8);
    const TV = (fn) => { TGT = TVC; fn(); TGT = null; };
    cyl(tx, th, tz, 16, 16, 4, 0xeef0ec, 24);
    TV(() => { dome(tx, th + 4, tz, 15.5, 0x2f8f86, 0.75, 24); cyl(tx, th + 15.5, tz, 1.2, 0.3, 5, 0x2f8f86, 8); });
    for (const [dx, dz, ry] of [[0, 12.4, 0], [0, -12.4, Math.PI], [15.4, 0, Math.PI / 2], [-15.4, 0, -Math.PI / 2]]) { box(tx + dx, th - 6, tz + dz, 6, 6, 0.3, 0xfafafa, ry); box(tx + dx * 1.004, th - 5.4, tz + dz * 1.004, 0.3, 2.6, 0.3, 0x111111, ry); box(tx + dx * 1.004, th - 6, tz + dz * 1.004, 2, 0.3, 0.3, 0x111111, ry); }
    solid(tx - 16, tz - 13, tx + 16, tz + 13);
    // сквер перед высотками: газоны, дорожки, детская площадка, беседка
    rect(plaza, bx0 + 30, bz0 + 44, bx1 - 4, bz1 - 4);
    for (const [x0, z0, x1, z1] of [[bx0 + 36, bz0 + 50, bx0 + 90, bz0 + 80], [bx0 + 100, bz0 + 50, bx1 - 30, bz0 + 80], [bx0 + 36, bz0 + 90, bx0 + 90, bz1 - 10], [bx0 + 100, bz0 + 90, bx1 - 30, bz1 - 10]]) rect(park, x0, z0, x1, z1);
    const pgx = bx0 + 95, pgz = bz0 + 85;
    box(pgx, 0.05, pgz, 14, 0.1, 10, 0xb5432f); box(pgx - 3, 1.2, pgz, 0.2, 2.4, 3, 0x2f6cb5); box(pgx + 3, 1.2, pgz, 0.2, 2.4, 3, 0x2f6cb5); box(pgx, 2.4, pgz, 6.2, 0.15, 0.15, 0xf2b81c);
    cyl(pgx + 10, 0, pgz - 10, 3, 3, 0.2, 0xe9e4d8, 10); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; cyl(pgx + 10 + Math.cos(a) * 2.6, 0.2, pgz - 10 + Math.sin(a) * 2.6, 0.12, 0.12, 2.6, 0xf2f2ee, 6); } dome(pgx + 10, 2.8, pgz - 10, 3.2, 0xf6f6f2, 0.6);
  }
  // парковка (как на фото — большая, с разметкой и машинами)
  const PB = blocks.find((b) => inB(b, -130, 80));
  if (PB) {
    const [bx0, bz0, bx1, bz1] = PB; rect(lot, bx0 + 3, bz0 + 3, bx1 - 3, bz1 - 3);
    const carCols = [0xffffff, 0x111111, 0xc0c0c0, 0x2b2b2b, 0xe8e8e8, 0x8a8f96, 0x1f3a5f, 0x6b0f14, 0xf0f0f0];
    for (let z = bz0 + 10; z < bz1 - 8; z += 14) for (let x = bx0 + 8; x < bx1 - 6; x += 3) {
      paint.rect(x - 1.5, z - 2.6, x - 1.42, z + 2.6);
      if (rnd() < 0.55) { const c = carCols[(rnd() * carCols.length) | 0]; box(x, 0.55, z, 1.8, 0.75, 4.4, c); box(x, 1.15, z + 0.2, 1.6, 0.55, 2.4, c); box(x, 1.15, z + 0.2, 1.62, 0.4, 2.2, 0x1b2430); solid(x - 1, z - 2.3, x + 1, z + 2.3); }
    }
  }
  const lotM = new THREE.MeshStandardMaterial({ map: asphaltMap.clone(), roughness: 0.95, color: 0xbfbfbf }); lotM.map.needsUpdate = true; lotM.userData.snowMul = 0.4;
  group.add(lot.mesh(lotM));
  // парк к югу от мечети (за поперечной улицей): аллеи, фонтан, павильон
  const SPB = blocks.find((b) => inB(b, 150, 80));
  if (SPB) { const [bx0, bz0, bx1, bz1] = SPB; rect(plaza, (bx0 + bx1) / 2 - 6, bz0 + 2, (bx0 + bx1) / 2 + 6, bz1 - 2); rect(plaza, bx0 + 2, (bz0 + bz1) / 2 - 5, bx1 - 2, (bz0 + bz1) / 2 + 5); const fx = (bx0 + bx1) / 2, fz = (bz0 + bz1) / 2; cyl(fx, 0, fz, 8, 8, 0.7, 0xe2ddd0, 10); cyl(fx, 0.7, fz, 7, 7, 0.02, 0x4f8fb0, 10); cyl(fx, 0.7, fz, 0.6, 0.2, 3, 0xe9f4fb, 6); circles.push([fx, fz, 8]); }
  group.add(plaza.mesh(marble));
  const parkG = new THREE.MeshStandardMaterial({ map: tileTex('#4f7a38', null, 1), roughness: 1 }); parkG.userData.grassVar = 1; group.add(park.mesh(parkG));

  // ---------------- частный сектор ----------------
  const wallCols = ['#e8dcc2', '#d9c7a5', '#efe6d6', '#c9a88a', '#e2d2b8', '#b8836a'], roofCols = [0x9a3b2e, 0x7a3a2a, 0x2f5f4a, 0x3a4a6a, 0x8a5a3a, 0xa04a3a, 0x5b5f66];
  const fenceCols = [0x9a5b46, 0xb87a5a, 0xd8cdb8, 0x8a4a3a, 0xcfc4ae];
  const forestItems = [];
  for (const b of blocks) {
    if (b === MB || b === SB || b === PB || b === SPB) continue;
    const [bx0, bz0, bx1, bz1] = b, W = bx1 - bx0, D = bz1 - bz0;
    const nx = Math.max(1, Math.floor(W / 24)), nz = Math.max(1, Math.floor(D / 28)), pw = W / nx, pd = D / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (!(i === 0 || j === 0 || i === nx - 1 || j === nz - 1)) { if (rnd() < 0.5) forestItems.push({ x: bx0 + (i + 0.5) * pw, z: bz0 + (j + 0.5) * pd, kind: 'fruit', s: 0.9 + rnd() * 0.3, rot: rnd() * 6.28 }); continue; }
      const x0 = bx0 + i * pw, z0 = bz0 + j * pd, x1 = x0 + pw, z1 = z0 + pd, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      // забор вокруг участка с воротами со стороны улицы
      const fc = fenceCols[(rnd() * fenceCols.length) | 0], fh = 2.2 + rnd() * 0.6;
      box(cx, fh / 2, z0 + 0.15, pw - 0.6, fh, 0.3, fc); box(cx, fh / 2, z1 - 0.15, pw - 0.6, fh, 0.3, fc); box(x0 + 0.15, fh / 2, cz, 0.3, fh, pd - 0.6, fc); box(x1 - 0.15, fh / 2, cz, 0.3, fh, pd - 0.6, fc);
      const side = j === 0 ? [cx, z0 + 0.2, 0] : j === nz - 1 ? [cx, z1 - 0.2, 0] : i === 0 ? [x0 + 0.2, cz, Math.PI / 2] : [x1 - 0.2, cz, Math.PI / 2];
      box(side[0], 1.4, side[1], 4.2, 2.8, 0.35, rnd() < 0.5 ? 0x3a2f2a : 0x5a4a3a, side[2]); box(side[0], 2.95, side[1], 4.6, 0.3, 0.5, 0xd9c9a8, side[2]);
      // дом 1–2 этажа и крыша
      const floors = rnd() < 0.45 ? 2 : 1, hw = Math.min(pw - 8, 10 + rnd() * 3), hd = Math.min(pd - 10, 9 + rnd() * 3), hx = cx + (rnd() - 0.5) * 3, hz = cz + (rnd() - 0.5) * 3, hh = floors * 3.2;
      const wc = wallCols[(rnd() * wallCols.length) | 0];
      house('h' + wc, () => facade(wc, '#6d8794', { kind: rnd() < 0.3 ? 'brick' : 'plaster' }), hx, hz, hw, hd, hh);
      gable(hx, hh, hz, hw + 1, hd + 1, 2.4 + rnd(), roofCols[(rnd() * roofCols.length) | 0], rnd() < 0.5 ? 0 : Math.PI / 2);
      solid(hx - hw / 2, hz - hd / 2, hx + hw / 2, hz + hd / 2);
      solid(x0, z0, x1, z1);
      if (rnd() < 0.6) forestItems.push({ x: x0 + 3 + rnd() * (pw - 6), z: z0 + 3 + rnd() * (pd - 6), kind: rnd() < 0.6 ? 'fruit' : 'locust', s: 0.8 + rnd() * 0.3, rot: rnd() * 6.28 });
    }
  }
  // ---------------- деревья: хвоя вокруг мечети, аллеи вдоль улиц ----------------
  if (MB) {
    const [bx0, bz0, bx1, bz1] = MB;
    for (let k = 0; k < 120; k++) {
      const edge = (rnd() * 4) | 0; let x, z;
      if (edge === 0) { x = bx0 + 6 + rnd() * 9; z = bz0 + 6 + rnd() * (bz1 - bz0 - 12); } else if (edge === 1) { x = bx1 - 15 + rnd() * 9; z = bz0 + 6 + rnd() * (bz1 - bz0 - 12); }
      else if (edge === 2) { x = bx0 + 6 + rnd() * (bx1 - bx0 - 12); z = bz0 + 6 + rnd() * 7; } else { x = bx0 + 40 + rnd() * (bx1 - bx0 - 80); z = bz1 - 13 + rnd() * 8; }
      forestItems.push({ x, z, kind: rnd() < 0.7 ? 'pine' : 'tallpine', s: 0.7 + rnd() * 0.35, rot: rnd() * 6.28 }); circles.push([x, z, 0.6]);
    }
  }
  if (SB) { const [bx0, bz0, bx1, bz1] = SB; for (let k = 0; k < 40; k++) { const x = bx0 + 36 + rnd() * (bx1 - bx0 - 70), z = bz0 + 50 + rnd() * (bz1 - bz0 - 60); forestItems.push({ x, z, kind: ['plane', 'birch', 'pine', 'locust'][(rnd() * 4) | 0], s: 0.7 + rnd() * 0.3, rot: rnd() * 6.28 }); circles.push([x, z, 0.5]); } }
  roads.filter((r) => r.wide).forEach((r) => { for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 4)) for (let t = t0 + 4; t < t1 - 2; t += 12) for (const s of [-1, 1]) { const o = s * (r.h + r.walk - 1.2), x = r.ns ? r.c + o : t, z = r.ns ? t : r.c + o; forestItems.push({ x, z, kind: 'plane', s: 0.8 + rnd() * 0.2, rot: rnd() * 6.28 }); circles.push([x, z, 0.5]); } });
  let forest = null;
  const growForest = () => { if (!forest && typeof FOREST !== 'undefined' && FOREST.lib) { forest = new Forest(group, forestItems, lowSpec); treeFallback.visible = false; } };
  const treeFallback = new THREE.Group(); group.add(treeFallback);
  if (!(typeof FOREST !== 'undefined' && FOREST.lib)) {
    const g1 = new THREE.ConeGeometry(1.8, 6, 7); g1.translate(0, 4, 0);
    const im = new THREE.InstancedMesh(g1, new THREE.MeshStandardMaterial({ color: 0x3f6a34, roughness: 1, flatShading: true }), forestItems.length); const m4 = new THREE.Matrix4();
    forestItems.forEach((it, i) => im.setMatrixAt(i, m4.makeTranslation(it.x, 0, it.z))); im.castShadow = true; treeFallback.add(im);
  }
  growForest();

  // ---------------- фонари ----------------
  const lampHead = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd08a, emissiveIntensity: 0.4 });
  const heads = [];
  roads.forEach((r) => { const step = r.wide ? 26 : 40; for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 3)) for (let t = t0 + 6; t < t1 - 3; t += step) for (const s of (r.wide ? [-1, 1] : [1])) {
    const o = s * (r.h + 0.8), x = r.ns ? r.c + o : t, z = r.ns ? t : r.c + o, ax = r.ns ? -s : 0, az = r.ns ? 0 : -s;
    cyl(x, 0, z, 0.12, 0.09, r.wide ? 9 : 7, 0xe8e8e4, 6); const hy = r.wide ? 9 : 7; box(x + ax * 0.9, hy, z + az * 0.9, r.ns ? 1.8 : 0.12, 0.12, r.ns ? 0.12 : 1.8, 0xe8e8e4);
    heads.push([x + ax * 1.7, hy - 0.15, z + az * 1.7]); circles.push([x, z, 0.25]);
  } });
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
  return { group, boxes, circles, spawn: [-6.5, 120, 0], fogFar: 650, update: (cam) => { growForest(); if (forest) forest.update(cam); tufts.update(cam); }, setNight, setWet, lanes, lights, city: true, crowds };
}

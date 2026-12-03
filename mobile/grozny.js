// ===================================================== Карта «Грозный — центр» (набросок)
// Два широких проспекта крест-накрест (Путина — поперёк, Кадырова — вдоль), сетка улиц, река Сунжа с мостами,
// «Грозный-Сити» (7 башен по фото: «Феникс» с часами, гостиница с куполом, жилые с арками, «парус»), мечеть «Сердце Чечни» с парком,
// кварталы 5–16 этажей. Всё на тех же «кирпичиках», что и Гудермес: атлас фасадов, светодиоды, трафик и люди.

function* buildGrozny(asphaltMap, lowSpec) {
  const group = new THREE.Group(), boxes = boxGrid(), circles = [];
  yield;
  const rnd = mapRand(1995);
  yield;
  CULL = [];
  yield; const cull = CULL;
  yield;
  const X0 = -620, X1 = 620, Z0 = -580, Z1 = 580;
  yield;

  // ---------------- дороги (мировые координаты: ns — вдоль z при x = c, ew — вдоль x при z = c) ----------------
  const roads = [
    { id: 'KAD', ns: true, c: 0, h: 11.5, walk: 6, a: Z0, b: Z1, wide: true },     // проспект Кадырова
    { id: 'PUT', ns: false, c: 0, h: 18, walk: 6, a: X0, b: X1, wide: true, blvd: 10 },   // проспект Путина: посередине пешеходный бульвар 20 м
  ];
  yield;
  [-450, -290, -150, 140, 300, 460].forEach((c) => roads.push({ id: 'n' + c, ns: true, c, h: 5, walk: 3, a: Z0, b: Z1 }));
  yield;
  [-420, -260, -120, 150, 290, 430].forEach((c) => roads.push({ id: 'e' + c, ns: false, c, h: 5, walk: 3, a: X0, b: X1 }));
  yield;

  const RIV0 = 212, RIV1 = 246, RD = 2.6;
  yield;   // Сунжа: русло вдоль z, вода на 2,6 м ниже города; мосты — дороги поверх
  const mesh0 = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; group.add(m); return m; };
  yield;
  // мелочь (заборы, ворота, скамейки, клумбы, перила, машины во дворах) — цветные коробки, одним мешем
  const BBC = {};
  yield;   // куски по 160 м — дальние не рисуются
  const BFACE = [[[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
    [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]], [[0, 0, 1], [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]]], [[0, 0, -1], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]]]];
  yield;
  const bbox = (cx, cy, cz, w, h, d, col, ry = 0) => {
    const k = Math.floor(cx / 160) + ',' + Math.floor(cz / 160), B = BBC[k] || (BBC[k] = { P: [], N: [], C: [], I: [], n: 0 });
    const c = new THREE.Color(col), cs = Math.cos(ry), sn = Math.sin(ry);
    for (const [[nx, ny, nz], vs] of BFACE) {
      for (const [a, b2, e] of vs) { const lx = a * w / 2, lz = e * d / 2; B.P.push(cx + lx * cs + lz * sn, cy + b2 * h / 2, cz - lx * sn + lz * cs); B.N.push(nx * cs + nz * sn, ny, -nx * sn + nz * cs); B.C.push(c.r, c.g, c.b); }
      B.I.push(B.n, B.n + 1, B.n + 2, B.n, B.n + 2, B.n + 3); B.n += 4;
    }
  };
  yield;
  const grass = new THREE.MeshStandardMaterial({ map: tileTex('#5f7d40', null, 1), roughness: 1 });
  yield; grass.userData.grassVar = 1;
  yield;
  const base = new FlatBatch(0, 6);
  yield; base.rect(X0 - 400, Z0 - 400, RIV0, Z1 + 400);
  yield; base.rect(RIV1, Z0 - 400, X1 + 400, Z1 + 400);
  yield; group.add(base.mesh(grass));
  yield;   // под руслом Сунжи травы нет
  const road = new FlatBatch(0.02, 5), walk = new FlatBatch(0.035, 2), paint = new FlatBatch(0.03, 1), parks = new FlatBatch(0.03, 3), plaza = new FlatBatch(0.04, 2), blvdT = new FlatBatch(0.045, 3);
  yield;
  const rect = (fb, x0, z0, x1, z1) => fb.rect(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
  yield;
  // отрезки [a,b] дороги r без зон перекрёстков (pad(o) — полуширина вырезаемой зоны поперечной дороги o)
  const crossers = (r) => roads.filter((o) => o.ns !== r.ns && r.c > o.a && r.c < o.b && o.c > r.a && o.c < r.b);
  yield;
  const segs = (r, pad) => {
    const cut = crossers(r).map((o) => [o.c - pad(o), o.c + pad(o)]).sort((p, q) => p[0] - q[0]);
    const out = []; let t = r.a;
    for (const [c0, c1] of cut) { if (c0 > t) out.push([t, c0]); t = Math.max(t, c1); }
    if (t < r.b) out.push([t, r.b]); return out;
  };
  yield;
  const curbs = [], kerbRW = [[], []];
  yield;
  const strip = (fb, r, o0, o1, t0, t1) => (r.ns ? rect(fb, r.c + o0, t0, r.c + o1, t1) : rect(fb, t0, r.c + o0, t1, r.c + o1));
  yield;
  roads.forEach((r) => {
    // асфальт: поперечная дорога уже лежит на перекрёстке — свою полосу не кладём второй раз (иначе мерцание)
    for (const [t0, t1] of (r.ns ? [[r.a, r.b]] : segs(r, (o) => o.h))) strip(road, r, -r.h, r.h, t0, t1);
    // тротуары обрываются у края поперечного тротуара; угол — квадратная площадка
    for (const [t0, t1] of segs(r, (o) => o.h + o.walk)) { strip(walk, r, -r.h - r.walk, -r.h, t0, t1); strip(walk, r, r.h, r.h + r.walk, t0, t1); }
    if (r.ns) crossers(r).forEach((o) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x0 = r.c + sx * r.h, x1 = r.c + sx * (r.h + r.walk), z0 = o.c + sz * o.h, z1 = o.c + sz * (o.h + o.walk); rect(walk, x0, z0, x1, z1); } });
    // разметка и газон — только между перекрёстками
    for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 1)) {
      if (r.blvd) {
        strip(blvdT, r, -r.blvd, r.blvd, t0, t1);                                    // бульвар — тёплая плитка
        for (const o of [-(r.blvd + 3.9), r.blvd + 3.9]) for (let t = t0 + 6; t + 4 < t1 - 5; t += 9) strip(paint, r, o - 0.08, o + 0.08, t, t + 4);
      } else if (r.wide) {
        strip(parks, r, -2.2, 2.2, t0, t1);
        // красно-белый бордюр вокруг газона (как в Гудермесе): блоки по 1,2 м
        for (let t = t0; t < t1 - 0.6; t += 1.2) for (const o of [-2.05, 2.05]) kerbRW[Math.round(t / 1.2) & 1].push(r.ns ? [r.c + o, t + 0.6, 0] : [t + 0.6, r.c + o, 1]);
        for (const te of [t0 + 0.15, t1 - 0.15]) for (let o = -1.5; o <= 1.5; o += 1.2) kerbRW[Math.round(o + 2) & 1].push(r.ns ? [r.c + o, te, 1] : [te, r.c + o, 0]);
        for (const o of [-5.8, 5.8]) for (let t = t0 + 6; t + 4 < t1 - 5; t += 9) strip(paint, r, o - 0.08, o + 0.08, t, t + 4);
      } else for (let t = t0 + 6; t + 4 < t1 - 5; t += 9) strip(paint, r, -0.08, 0.08, t, t + 4);
      // бордюры: светлый гранит по краю проезжей части (и бульвара)
      for (const o of [-r.h, r.h]) curbs.push([r, o, t0, t1]);
      if (r.blvd) for (const o of [-r.blvd, r.blvd]) curbs.push([r, o, t0, t1, -1]);
    }
  });
  yield;
  // пешеходные переходы («зебры») перед каждым перекрёстком
  roads.forEach((r) => crossers(r).forEach((o) => { for (const sd of [-1, 1]) {
    const tc = o.c + sd * (o.h + o.walk + 3);
    const spans = r.blvd ? [[-r.h, -r.blvd], [r.blvd, r.h]] : [[-r.h, r.h]];
    for (const [w0, w1] of spans) for (let w = w0 + 0.4; w + 0.5 < w1; w += 1.1) strip(paint, r, w, w + 0.55, tc - 1.8, tc + 1.8);
  } }));
  yield;
  const asph = new THREE.MeshStandardMaterial({ map: asphaltMap.clone(), roughness: 0.9 });
  yield; asph.map.needsUpdate = true;
  yield;
  const walkM = new THREE.MeshStandardMaterial({ map: tileTex('#a7a49c', 'rgba(60,60,60,.35)', 4), roughness: 0.95 });
  yield;
  group.add(road.mesh(asph));
  yield; group.add(walk.mesh(walkM));
  yield; group.add(paint.mesh(new THREE.MeshBasicMaterial({ color: 0xe9e9e2, toneMapped: false })));
  yield;
  // река
  const water = new THREE.Mesh(new THREE.PlaneGeometry(RIV1 - RIV0, Z1 - Z0 + 800), new THREE.MeshStandardMaterial({ color: 0x3f6b74, roughness: 0.15, metalness: 0.3, envMapIntensity: 1.5 }));
  yield;
  water.rotation.x = -Math.PI / 2;
  yield; water.position.set((RIV0 + RIV1) / 2, -RD + 0.4, 0);
  yield; group.add(water);
  yield;
  // русло: каменные стенки набережных до воды
  { const wallM = new THREE.MeshStandardMaterial({ color: 0xa8a294, roughness: 0.9 });
    for (const x of [RIV0, RIV1]) { yield; const w = mesh0(new THREE.BoxGeometry(0.8, RD + 0.6, Z1 - Z0 + 800), wallM, x + (x === RIV0 ? 0.4 : -0.4), -RD / 2 + 0.25, 0); w.castShadow = false; }
    const bed = mesh0(new THREE.PlaneGeometry(RIV1 - RIV0, Z1 - Z0 + 800), new THREE.MeshStandardMaterial({ color: 0x4a4a3c, roughness: 1 }), (RIV0 + RIV1) / 2, -RD - 0.3, 0); bed.rotation.x = -Math.PI / 2; }
  yield;
  // набережные — плитка; вода — препятствие (кроме мостов)
  { const ew = roads.filter((r) => !r.ns).map((r) => [r.c - r.h - r.walk, r.c + r.h + r.walk]).sort((p, q) => p[0] - q[0]); let z = Z0;
    for (const [z0, z1] of [...ew, [Z1, Z1]]) { yield; if (z0 > z) { rect(plaza, RIV0 - 6, z, RIV0, z0); rect(plaza, RIV1, z, RIV1 + 6, z0); } z = Math.max(z, z1); } }
  yield;
  const ewRoads = roads.filter((r) => !r.ns).map((r) => [r.c - r.h - r.walk, r.c + r.h + r.walk]).sort((a, b) => a[0] - b[0]);
  yield;
  let zc = Z0 - 400;
  yield;
  for (const [a, b] of ewRoads) { yield; boxes.push([RIV0, zc, RIV1, a]); zc = b; }
  yield;
  boxes.push([RIV0, zc, RIV1, Z1 + 400]);
  yield;
  // мосты через Сунжу: плита, бетонные балки по краям, опоры в воде, перила; вдоль набережных — ограждение
  const bridgeLamps = [];
  yield;
  { const conc = new THREE.MeshStandardMaterial({ color: 0xbfb8a8, roughness: 0.85 });
    roads.filter((r) => !r.ns).forEach((r) => {
      const hw = r.h + r.walk, L = RIV1 - RIV0 + 3, cx = (RIV0 + RIV1) / 2;
      mesh0(new THREE.BoxGeometry(L, 1.1, 2 * hw + 0.4), conc, cx, -0.55, r.c);
      for (const sd of [-1, 1]) {
        mesh0(new THREE.BoxGeometry(L, 1.6, 0.5), conc, cx, -0.75, r.c + sd * (hw + 0.2));                       // балка-фасад
        for (let x = RIV0; x <= RIV1; x += 1.6) bbox(x, 0.55, r.c + sd * (hw + 0.05), 0.12, 1.1, 0.12, 0x2f3338);   // стойки перил
        bbox(cx, 1.12, r.c + sd * (hw + 0.05), RIV1 - RIV0, 0.1, 0.16, 0x2f3338);                                 // поручень
        bbox(cx, 0.55, r.c + sd * (hw + 0.05), RIV1 - RIV0, 0.05, 0.05, 0x5a6066);
        bridgeLamps.push([cx, r.c + sd * (hw - 0.4)]);
      }
      for (const px of [RIV0 + 10, RIV1 - 10]) mesh0(new THREE.BoxGeometry(2.2, RD - 0.6, 2 * hw - 4), conc, px, -RD / 2 - 0.5, r.c);   // опоры
    });
    // ограждение набережных между мостами
    let z = Z0;
    for (const [z0, z1] of [...ewRoads, [Z1, Z1]]) { yield;
      if (z0 - z > 3) for (const x of [RIV0 - 0.25, RIV1 + 0.25]) { yield;
        for (let t = z + 1; t < z0 - 0.5; t += 2.5) bbox(x, 0.5, t, 0.1, 1.0, 0.1, 0x2f3338);
        bbox(x, 1.0, (z + z0) / 2, 0.12, 0.08, z0 - z - 1, 0x2f3338);
      }
      z = Math.max(z, z1);
    }
  }
  yield;

  // где дорога или тротуар (+r)
  const onRoad = (x, z, r) => roads.some((q) => { const pad = q.h + q.walk + r; return q.ns ? Math.abs(x - q.c) < pad && z > q.a - r && z < q.b + r : Math.abs(z - q.c) < pad && x > q.a - r && x < q.b + r; }) || (x > RIV0 - 6 - r && x < RIV1 + 6 + r);
  yield;
  const freeAt = (x, z, r) => { if (onRoad(x, z, r)) return false; for (const b of boxes.near(x, z, r)) if (x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r) return false; return true; };
  yield;
  const noBuild = [[25, 26, 210, 143], [-125, -95, -28, -30], [252, -580, 292, 580], [-460, -412, 145, -268], [-142, 26, -20, 141], [16, 156, 136, 284]];
  yield;   // … и стадион «Ахмат-Арена»   // площади, парки, новый район Путина, «Грозный Молл»
  const freeBox = (x0, z0, x1, z1) => {
    if (noBuild.some(([a, b, c, d]) => x1 > a && x0 < c && z1 > b && z0 < d)) return false;
    for (let x = x0; x <= x1; x += Math.max(2, (x1 - x0) / 6)) for (let z = z0; z <= z1; z += Math.max(2, (z1 - z0) / 6)) if (onRoad(x, z, 0.5)) return false;
    for (const b of boxes.near((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0))) if (x1 > b[0] && x0 < b[2] && z1 > b[1] && z0 < b[3]) return false;
    return true;
  };
  yield;

  // ---------------- здания: атлас фасадов как в Гудермесе ----------------
  const atlas = new Atlas(), lowS = new AtlasStore(atlas), tallS = new AtlasStore(atlas), glassS = new AtlasStore(atlas);
  yield;
  const roofT = atlas.tile('roof', roofTex('flat'));
  yield;
  const ST = {
    panel: facadeTex('#a9acae', '#2d3a46', { kind: 'panel', balcony: 'rgba(80,80,80,.55)' }),
    beige: facadeTex('#dccab0', '#293848', { kind: 'panel' }),
    white: facadeTex('#e8e6e0', '#253545', { kind: 'panel', balcony: 'rgba(160,150,140,.6)' }),
    sand: facadeTex('#d8c39a', '#2b3644', { kind: 'tile' }),
    brickY: facadeTex('#d6b25e', '#36404a', { kind: 'brick' }),
    brickR: facadeTex('#b0583a', '#38404a', { kind: 'brick' }),
    cream: facadeTex('#efe2bf', '#3a4450'),
    stone: facadeTex('#cbbb9c', '#323c46', { kind: 'tile', balcony: 'rgba(120,100,80,.35)' }),
    yellowH: facadeTex('#e4cf98', '#2e3a46', { kind: 'tile' }),
    blueG: facadeTex('#9fb2c2', '#27384a', { kind: 'panel', balcony: 'rgba(70,90,110,.5)' }),
    mint: facadeTex('#b5ccbd', '#2b3b40', { kind: 'tile' }),
    peach: facadeTex('#e9bb98', '#30394a', { kind: 'panel' }),
    redB: facadeTex('#8f3d2d', '#2a3038', { kind: 'brick' }),
    brownT: facadeTex('#a8805f', '#2d3540', { kind: 'tile', balcony: 'rgba(80,55,40,.5)' }),
    sandD: facadeTex('#c9ad7c', '#2a3542', { kind: 'brick' }),                    // старый центр: охра, светлый камень
    pinkS: facadeTex('#e2c4ac', '#2d3946', { kind: 'panel', balcony: 'rgba(150,120,100,.5)' }),
    terra: facadeTex('#c48a62', '#333c46', { kind: 'brick' }),
    greyS: facadeTex('#bfc0bb', '#2a3744', { kind: 'tile', balcony: 'rgba(90,90,90,.45)' }),
    glassB: facadeTex('#4c5f6e', '#2a5f8c', { curtain: true }),          // синее стекло «Грозный-Сити»
    glassG: facadeTex('#5a6b6a', '#2c6e66', { curtain: true }),
    glassD: facadeTex('#36454f', '#1f3f5a', { curtain: true }),
  };
  yield;
  const T = {};
  yield; Object.keys(ST).forEach((k) => { T[k] = atlas.tile('g_' + k, ST[k]); });
  yield;
  const FL = 3.1, ledBoxes = [];
  yield;
  const box = (store, style, cx, cy, cz, w, h, d, mod) => store.add(T[style], roofT, cx, cy, cz, w, h, d, mod || [3.2, 3.1]);
  yield;
  const fans = [];
  yield;   // «веера» архитектурной подсветки на фасадах: [x, y, z, поворот, высота]
  const led = (cx, cz, sx, sz, h, floors, step = 5) => {   // тёплые линии по углам и поясам — как ночью у грозненских высоток
    const o = 0.12, t = 0.18;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ledBoxes.push([cx + a * (sx / 2 + o), h / 2 + 1, cz + b * (sz / 2 + o), t, h - 2, t]);
    const ys = [h - 0.25]; for (let f = step; f < floors - (step > 1 ? 1 : 0); f += step) ys.push(f * FL + 1.2);
    for (const y of ys) { ledBoxes.push([cx, y, cz - sz / 2 - o, sx + 2 * o, t, t], [cx, y, cz + sz / 2 + o, sx + 2 * o, t, t], [cx - sx / 2 - o, y, cz, t, t, sz + 2 * o], [cx + sx / 2 + o, y, cz, t, t, sz + 2 * o]); }
  };
  yield;
  const hroofs = [];
  yield;   // вальмовые крыши малоэтажек (на аэрофото центра — коричневые и красные)
  const ROOF_C = [0x8a4a36, 0x9c3f2c, 0x7a4a3a, 0xa0523a, 0x6e5a4e];
  yield;
  function building(cx, cz, sx, sz, floors, style, opt = {}) {
    const h = floors * FL + 1.2, glass = style.startsWith('glass'), store = glass ? glassS : floors >= 9 ? tallS : lowS;
    box(store, style, cx, h / 2, cz, sx, h, sz);
    box(store, glass ? 'stone' : style, cx, 0.6, cz, sx + 0.8, 1.2, sz + 0.8, [3.2, 30]);              // цоколь
    if (!glass && (opt.roof || (floors <= 7 && rnd() < 0.75) || (floors <= 16 && rnd() < 0.45))) { hroofs.push({ x: cx, y: h, z: cz, w: sx + 0.9, d: sz + 0.9, p: opt.pitch || 0.3, c: opt.roofC || ROOF_C[Math.floor(rnd() * ROOF_C.length)] }); opt.roofDone = true; }
    else box(lowS, 'panel', cx, h + 0.4, cz, sx + 0.4, 0.8, sz + 0.4, [3.2, 30]);                       // парапет
    boxes.push([cx - sx / 2 - 0.4, cz - sz / 2 - 0.4, cx + sx / 2 + 0.4, cz + sz / 2 + 0.4]);
    if (floors >= 9) led(cx, cz, sx, sz, h, floors);
    // карниз под крышей — светлая полоса
    if (!glass) box(lowS, 'stone', cx, h - 0.25, cz, sx + 0.5, 0.5, sz + 0.5, [3.2, 30]);
    if (!glass && floors >= 4 && !opt.plain) dressFlat(cx, cz, sx, sz, h, floors, opt);
    // аркада первого этажа (дома на проспекте Путина): колонны вдоль фасада и галерея над ними
    if (opt.arcade) {
      const [nx, nz] = opt.arcade, along = nz !== 0, L = along ? sx : sz, fx = cx + nx * (sx / 2 + 1.5), fz = cz + nz * (sz / 2 + 1.5);
      for (let t = -L / 2 + 1; t <= L / 2 - 1; t += 3.6) cols.push(along ? [cx + t, fz] : [fx, cz + t]);
      box(lowS, 'stone', along ? cx : fx - nx * 0.25, 4.6, along ? fz - nz * 0.25 : cz, along ? L : 3.6, 0.7, along ? 3.6 : L, [3.2, 30]);
      boxes.push([Math.min(cx - sx / 2, fx) - 0.4, Math.min(cz - sz / 2, fz) - 0.4, Math.max(cx + sx / 2, fx) + 0.4, Math.max(cz + sz / 2, fz) + 0.4]);
    }
  }
  const cols = [];
  yield;
  // детали многоэтажки: лоджии стопками, козырьки подъездов, надстройка на крыше, цветные углы, магазины на первом этаже
  const LOG = [0xe9ebe6, 0x3b4a58, 0xd9cdb5, 0x7d8b96, 0xb9653f, 0xf0e6d0];
  yield;
  const ACC = [0x7a4e3a, 0xa0523a, 0x4a4f55, 0x6d7f6a, 0x8d6e4a, 0x2f4a66];
  yield;
  const SIGN = [0xd23a3a, 0x2a6fd0, 0x23a35a, 0xf0b21a, 0x8a3ad2, 0xe8662a];
  yield;
  function dressFlat(cx, cz, sx, sz, h, floors, opt) {
    const alongX = sx >= sz, L = alongX ? sx : sz, D = alongX ? sz : sx;
    const lc = LOG[Math.floor(rnd() * LOG.length)], stacks = Math.max(1, Math.floor(L / 8.5));
    for (const sd of [-1, 1]) {                   // лоджии на длинных сторонах — вертикальными стопками
      if (rnd() < 0.25) continue;
      for (let k = 0; k < stacks; k++) {
        if ((k + (sd > 0 ? 0 : 1)) % 2) continue;
        const t = -L / 2 + (k + 0.5) * L / stacks, lh = h - 4.2;
        if (alongX) bbox(cx + t, 3.6 + lh / 2, cz + sd * (D / 2 + 0.6), 3.4, lh, 1.2, lc); else bbox(cx + sd * (D / 2 + 0.6), 3.6 + lh / 2, cz + t, 1.2, lh, 3.4, lc);
      }
    }
    const nd = Math.max(1, Math.floor(L / 16)), fs = rnd() < 0.5 ? -1 : 1;
    for (let k = 0; k < nd; k++) {                // подъезды: козырёк + тёмная дверь
      const t = -L / 2 + (k + 0.5) * L / nd;
      if (alongX) { bbox(cx + t, 2.75, cz + fs * (D / 2 + 0.75), 2.6, 0.18, 1.5, 0x4a4f55); bbox(cx + t, 1.2, cz + fs * (D / 2 + 0.05), 1.4, 2.2, 0.12, 0x3a2a20); }
      else { bbox(cx + fs * (D / 2 + 0.75), 2.75, cz + t, 1.5, 0.18, 2.6, 0x4a4f55); bbox(cx + fs * (D / 2 + 0.05), 1.2, cz + t, 0.12, 2.2, 1.4, 0x3a2a20); }
    }
    if (rnd() < 0.45) { const ac = ACC[Math.floor(rnd() * ACC.length)];   // цветные углы во всю высоту
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bbox(cx + a * (sx / 2 - 0.2), h / 2, cz + b * (sz / 2 - 0.2), 0.9, h - 0.6, 0.9, ac); }
    if (!opt.roofDone) bbox(cx + (rnd() - 0.5) * L * 0.3 * (alongX ? 1 : 0), h + 1.6, cz + (rnd() - 0.5) * L * 0.3 * (alongX ? 0 : 1), 4, 3, 4, 0x9a9a95);   // машинное отделение лифта
    if (opt.shops) {                              // магазины: витрина и вывеска на улицу
      const [nx, nz] = opt.shops, sc = SIGN[Math.floor(rnd() * SIGN.length)];
      if (nz) { bbox(cx, 1.9, cz + nz * (sz / 2 + 0.12), sx - 1, 2.8, 0.2, 0x26323d); bbox(cx, 3.75, cz + nz * (sz / 2 + 0.25), sx * (0.4 + rnd() * 0.4), 0.8, 0.25, sc); }
      else { bbox(cx + nx * (sx / 2 + 0.12), 1.9, cz, 0.2, 2.8, sz - 1, 0x26323d); bbox(cx + nx * (sx / 2 + 0.25), 3.75, cz, 0.25, 0.8, sz * (0.4 + rnd() * 0.4), sc); }
    }
  }
  // «современный» фасад новостроек района Путина: высокие стеклянные арки на фасаде, корона с куполками на крыше
  const archI = [], domeI = [], distTrees = [], bigFount = [];
  yield;
  function modernDress(cx, cz, L, D, h, nz) {
    const n = Math.max(2, Math.floor(L / 9)), aw = 2.8, len = h - 9, fz = cz + nz * (D / 2 + 0.2);
    for (let k = 0; k < n; k++) {
      const x = cx - L / 2 + (k + 0.5) * L / n;
      box(glassS, 'glassB', x, 5 + len / 2, fz, aw, len, 0.5);
      archI.push({ x, z: fz, m: new THREE.Matrix4().compose(new THREE.Vector3(x, 5 + len, fz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), nz > 0 ? 0 : Math.PI), new THREE.Vector3(aw / 2, aw / 2, 1)) });
    }
    box(tallS, 'cream', cx, h + 1.6, cz, L - 6, 3.2, D - 6, [3.2, 30]);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) domeI.push({ x: cx + a * (L / 2 - 2), z: cz + b * (D / 2 - 2), m: new THREE.Matrix4().makeTranslation(cx + a * (L / 2 - 2), h + 0.3, cz + b * (D / 2 - 2)) });
    // как на Старопромысловском бульваре: светящаяся линия на каждом этаже, веера подсветки снизу и под карнизом
    led(cx, cz, L, D, h, Math.round(h / FL), 1);
    const nf = Math.max(3, Math.floor(L / 4.5)), ry = nz > 0 ? 0 : Math.PI;
    for (let k = 0; k < nf; k++) {
      const x = cx - L / 2 + (k + 0.5) * L / nf;
      fans.push([x, 0.4, fz + nz * 0.35, ry, 7.5], [x, h - 6.5, fz + nz * 0.35, ry, 6]);
    }
  }

  // ---------------- «Грозный-Сити»: 7 башен по фото ----------------
  // «Феникс» — тёмное стекло, кремовые пилястры, ступенчатый верх и огромные часы;
  // гостиница — тёмная, белые рёбра, стеклянный купол; жилые — кремовые с синими стеклянными арками; «парус» — изогнутый фасад в полоску.
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xffe0b0, toneMapped: false, side: THREE.DoubleSide });
  yield;
  const ledExtra = new THREE.Group();
  yield; ledExtra.visible = false;
  yield; group.add(ledExtra);
  yield;
  const glassBlue = new THREE.MeshStandardMaterial({ color: 0x2a5f8e, roughness: 0.08, metalness: 0.6, envMapIntensity: 1.6 });
  yield;
  const creamM = new THREE.MeshStandardMaterial({ color: 0xefe6d2, roughness: 0.6 });
  yield;
  const nightMats = [];
  yield;   // emissive, которые ночью разгораются: [материал, сила]
  const mesh = (geo, mat, x, y, z, par = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; par.add(m); return m; };
  yield;
  const block = (x0, z0, x1, z1) => boxes.push([x0, z0, x1, z1]);
  yield;
  const FACES = [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]];
  yield;   // нормаль (x,z) и поворот

  // кремовые пилястры по углам + центральные полосы
  const pilasters = (cx, cz, sx, sz, y0, y1, pw, mid) => {
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(tallS, 'cream', cx + a * (sx / 2 - pw / 2 + 0.3), (y0 + y1) / 2, cz + b * (sz / 2 - pw / 2 + 0.3), pw, y1 - y0, pw, [3.2, 30]);
    if (mid) for (const [nx, nz] of FACES) box(tallS, 'cream', cx + nx * (sx / 2 + 0.15), (y0 + y1) / 2, cz + nz * (sz / 2 + 0.15), nx ? 0.5 : 1.0, y1 - y0, nx ? 1.0 : 0.5, [3.2, 30]);
  };
  yield;
  // часы: циферблат на холсте (ночью подсвечен)
  const clockTex = (() => {
    const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
    g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#7a6a4a'; g.lineWidth = 8; g.stroke();
    g.fillStyle = '#2a2a2a';
    for (let i = 0; i < 12; i++) { g.save(); g.translate(128, 128); g.rotate(i * Math.PI / 6); g.fillRect(-4, -112, 8, i % 3 ? 18 : 30); g.restore(); }
    const hand = (a, len, w) => { g.save(); g.translate(128, 128); g.rotate(a); g.fillRect(-w / 2, -len, w, len + 10); g.restore(); };
    hand(-Math.PI / 3 + 0.1, 64, 10); hand(Math.PI * 0.3, 96, 6);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return t;
  })();
  yield;
  const clockM = new THREE.MeshStandardMaterial({ map: clockTex, emissiveMap: clockTex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.4 });
  yield;
  nightMats.push([clockM, 0.9]);
  yield;

  function towerClock(cx, cz, s, floors) {
    const h1 = (floors - 7) * FL, h2 = floors * FL + 1.2, s2 = s - 4;
    box(glassS, 'glassD', cx, h1 / 2, cz, s, h1, s); box(glassS, 'stone', cx, 0.9, cz, s + 1, 1.8, s + 1, [3.2, 30]);
    box(tallS, 'cream', cx, h1 + 0.5, cz, s + 0.6, 1.0, s + 0.6, [3.2, 30]);                          // карниз уступа
    box(glassS, 'glassD', cx, (h1 + h2) / 2, cz, s2, h2 - h1, s2);
    pilasters(cx, cz, s, s, 1.8, h1, 2.6, true); pilasters(cx, cz, s2, s2, h1, h2, 2.2, true);
    const cs = 13, ch = 12;                                                                              // коронка с часами
    box(tallS, 'cream', cx, h2 + ch / 2, cz, cs, ch, cs, [3.2, 30]);
    box(tallS, 'cream', cx, h2 + ch + 2, cz, cs - 4, 4, cs - 4, [3.2, 30]);
    box(lowS, 'panel', cx, h2 + ch + 4.5, cz, 4, 1, 4, [3.2, 30]);
    const cg = new THREE.CircleGeometry(5.6, 40), rimG = new THREE.TorusGeometry(5.7, 0.3, 6, 40);
    for (const [nx, nz, ry] of FACES) {
      const m = mesh(cg, clockM, cx + nx * (cs / 2 + 0.25), h2 + ch / 2 + 0.3, cz + nz * (cs / 2 + 0.25)); m.rotation.y = ry; m.castShadow = false;
      const r = mesh(rimG, creamM, cx + nx * (cs / 2 + 0.3), h2 + ch / 2 + 0.3, cz + nz * (cs / 2 + 0.3)); r.rotation.y = ry;
    }
    block(cx - s / 2 - 0.5, cz - s / 2 - 0.5, cx + s / 2 + 0.5, cz + s / 2 + 0.5);
    led(cx, cz, s, s, h1, floors - 7); led(cx, cz, s2, s2, h2 + ch, floors);
    for (const [nx, nz] of FACES) ledBoxes.push([cx + nx * (s / 2 + 0.45), h1 / 2 + 1, cz + nz * (s / 2 + 0.45), 0.18, h1 - 2, 0.18]);
  }
  function towerDome(cx, cz, s, floors) {
    const h = floors * FL + 1.2;
    box(glassS, 'glassD', cx, h / 2, cz, s, h, s); box(glassS, 'stone', cx, 0.9, cz, s + 1, 1.8, s + 1, [3.2, 30]);
    // белые рёбра: по углам широкие, по граням — по две узкие
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(tallS, 'white', cx + a * (s / 2 - 1.5), h / 2, cz + b * (s / 2 - 1.5), 3.4, h, 3.4, [3.2, 30]);
    for (const [nx, nz] of FACES) for (const o of [-3.2, 3.2]) box(tallS, 'white', cx + (nx ? nx * (s / 2 + 0.1) : o), h / 2, cz + (nz ? nz * (s / 2 + 0.1) : o), nx ? 0.5 : 0.8, h, nx ? 0.8 : 0.5, [3.2, 30]);
    box(tallS, 'white', cx, h + 1, cz, s - 2, 2, s - 2, [3.2, 30]);
    mesh(new THREE.CylinderGeometry(8, 8.4, 3, 32), creamM, cx, h + 3.5, cz);
    mesh(new THREE.SphereGeometry(7.8, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), glassBlue, cx, h + 5, cz).scale.y = 1.15;
    const dL = new THREE.MeshStandardMaterial({ color: 0x9fd0ff, emissive: 0x9fd0ff, emissiveIntensity: 0, roughness: 0.2, transparent: true, opacity: 0.35, depthWrite: false });
    mesh(new THREE.SphereGeometry(7.95, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), dL, cx, h + 5, cz).scale.y = 1.16;
    nightMats.push([dL, 1.6]);
    block(cx - s / 2 - 0.5, cz - s / 2 - 0.5, cx + s / 2 + 0.5, cz + s / 2 + 0.5);
    led(cx, cz, s, s, h, floors);
  }
  function towerArch(cx, cz, s, floors) {
    const h = floors * FL + 1.2;
    box(tallS, 'white', cx, h / 2, cz, s, h, s); box(tallS, 'stone', cx, 0.9, cz, s + 1, 1.8, s + 1, [3.2, 30]);
    // ступенчатые углы, как у грозненских жилых башен
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(tallS, 'white', cx + a * (s / 2 + 0.6), (h - 6) / 2, cz + b * (s / 2 + 0.6), 3, h - 6, 3, [3.2, 3.1]);
    const aw = s * 0.34, ar = aw / 2, top = h - 5;
    const archG = new THREE.CylinderGeometry(ar, ar, 0.5, 20, 1, false, Math.PI / 2, Math.PI); archG.rotateX(Math.PI / 2);
    const ledArc = new THREE.TorusGeometry(ar + 0.15, 0.1, 4, 20, Math.PI);
    for (const [nx, nz, ry] of FACES) {
      const fx = cx + nx * (s / 2 + 0.2), fz = cz + nz * (s / 2 + 0.2), len = top - ar - 2;
      box(glassS, 'glassB', fx, 2 + len / 2, fz, nx ? 0.5 : aw, len, nx ? aw : 0.5);
      const m = mesh(archG, glassBlue, fx, 2 + len, fz); m.rotation.y = ry;
      const l = new THREE.Mesh(ledArc, ledMat); l.position.set(cx + nx * (s / 2 + 0.5), 2 + len, cz + nz * (s / 2 + 0.5)); l.rotation.y = ry; ledExtra.add(l);
      for (const o of [-1, 1]) ledBoxes.push([fx + (nx ? 0.3 * nx : o * (ar + 0.15)), 2 + len / 2, fz + (nz ? 0.3 * nz : o * (ar + 0.15)), 0.16, len, 0.16]);
    }
    box(tallS, 'cream', cx, h + 0.6, cz, s + 1, 1.2, s + 1, [3.2, 30]);
    block(cx - s / 2 - 2.2, cz - s / 2 - 2.2, cx + s / 2 + 2.2, cz + s / 2 + 2.2);
    led(cx, cz, s + 3.2, s + 3.2, h - 6, floors - 2);
  }
  function towerSail(cx, cz, w, dep, floors) {
    const h = floors * FL + 1.2, cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    const g = cv.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#3d79a8'); gr.addColorStop(1, '#1f4d78');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(255,255,255,.18)'; for (let x = 0; x < 64; x += 16) g.fillRect(x, 0, 2, 64);
    g.fillStyle = '#e9edf0'; g.fillRect(0, 52, 64, 12);
    const em = document.createElement('canvas'); em.width = em.height = 64; const ge = em.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, 64, 64); ge.fillStyle = '#fff'; ge.fillRect(0, 55, 64, 5);
    const t = new THREE.CanvasTexture(cv), te = new THREE.CanvasTexture(em); t.encoding = THREE.sRGBEncoding;
    for (const x of [t, te]) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(10, floors); }
    const sailM = new THREE.MeshStandardMaterial({ map: t, emissiveMap: te, emissive: 0xffe2b8, emissiveIntensity: 0, roughness: 0.15, metalness: 0.45, envMapIntensity: 1.3 });
    nightMats.push([sailM, 1.4]);
    const roofM = new THREE.MeshStandardMaterial({ color: 0x8d9093, roughness: 0.8 });
    const cyl = new THREE.CylinderGeometry(w / 2, w / 2, h, 32, 1, false, -Math.PI / 2, Math.PI);   // полуцилиндр к +z
    const c = mesh(cyl, [sailM, roofM, roofM], cx, h / 2, cz); c.scale.z = dep / (w / 2) * 0.6;
    const bd = dep * 0.4;
    box(tallS, 'white', cx, h / 2 - 3, cz - bd / 2, w, h - 6, bd, [3.2, 3.1]);                       // кремовая «спина»
    box(tallS, 'white', cx, h / 2 + 2, cz - bd / 2, w * 0.5, h + 4, bd * 0.7, [3.2, 3.1]);           // лифтовое ядро выше «паруса»
    block(cx - w / 2 - 0.5, cz - bd - 0.5, cx + w / 2 + 0.5, cz + dep * 0.6 + 0.5);
    led(cx, cz - bd / 2, w, bd, h - 6, floors - 2);
  }
  towerClock(60, 60, 24, 28);
  yield;          // «Феникс» (ниже реального — чтобы не давил на город)
  towerDome(112, 112, 22, 22);
  yield;         // гостиница «Грозный-Сити», 120 м, стеклянный купол
  towerArch(105, 52, 20, 19);
  yield;
  towerArch(60, 112, 20, 18);
  yield;
  towerArch(163, 118, 18, 16);
  yield;
  towerSail(162, 62, 20, 20, 20);
  yield;
  building(192, 92, 16, 16, 12, 'glassB');
  yield;
  rect(plaza, 30, 27, 131, 138);
  yield; rect(plaza, 149, 27, 205, 138);
  yield;   // площадь у башен (улица x=140 проходит между ними)

  // мечеть «Сердце Чечни»: своя модель (не гудермесская). Мраморный зал с двухъярусными арочными окнами и орнаментальным фризом,
  // ребристый главный купол на барабане с окнами, каскад полукуполов и малых куполов с пинаклями, портик с аркадой,
  // 4 стройных гранёных минарета (3 балкона с балюстрадой, золотые пояса, полумесяцы), двор с аркадой и фонтаном для омовения.
  {
    const mx = -80, mz = -65, W = 50, L = 50, H = 15, S = 0.55;
    rect(plaza, mx - 44 * S, mz - 44 * S, mx + 44 * S, mz + 44 * S); rect(plaza, mx - 68 * S, mz - 30 * S, mx - 40 * S, mz + 30 * S);
    const Wb = (x0, z0, x1, z1) => boxes.push([mx + S * (x0 - mx), mz + S * (z0 - mz), mx + S * (x1 - mx), mz + S * (z1 - mz)]);
    const cvs = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
    const tex = (c, rx, ry, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
    const arch = (g, x, y, w, h) => { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); };
    // стена: мраморные блоки, внизу большое арочное окно в рамке, над ним три малых окна, вверху — фриз-орнамент
    const wallDraw = (glow) => (g, w, h) => {
      g.fillStyle = glow ? '#000' : '#efe6d2'; g.fillRect(0, 0, w, h);
      if (!glow) { g.strokeStyle = 'rgba(150,130,100,.18)'; g.lineWidth = 1; for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * 24; x < w; x += 48) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); } }
      // фриз
      if (!glow) { g.fillStyle = '#d8c7a6'; g.fillRect(0, 6, w, 22); g.strokeStyle = '#a88f62'; g.lineWidth = 2; for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 26); g.lineTo(x + 8, 9); g.lineTo(x + 16, 26); g.stroke(); } }
      // рамка + большое окно
      if (!glow) { g.fillStyle = '#d9c9a8'; arch(g, 26, 112, 76, 136); g.fill(); }
      g.fillStyle = glow ? '#ffe0b0' : '#33414e'; arch(g, 34, 120, 60, 122); g.fill();
      if (!glow) { g.strokeStyle = '#c7b48c'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 150); g.lineTo(64, 242); g.moveTo(34, 190); g.lineTo(94, 190); g.stroke(); }
      // три малых окна
      for (const x of [30, 56, 82]) { g.fillStyle = glow ? '#ffe0b0' : '#33414e'; arch(g, x, 52, 16, 40); g.fill(); }
    };
    const wallC = cvs(128, 256, wallDraw(false)), wallE = cvs(128, 256, wallDraw(true));
    const hallM = new THREE.MeshStandardMaterial({ map: tex(wallC, 10, 1), emissiveMap: tex(wallE, 10, 1, false), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.55 });
    nightMats.push([hallM, 1.0]);
    const white = new THREE.MeshStandardMaterial({ color: 0xefe6d2, roughness: 0.55 });
    // купол: свинцово-серый с рёбрами и светлым поясом у основания
    const domeC = cvs(512, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9aa8b0'); gr.addColorStop(1, '#6f7e88'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(40,50,58,.55)'; g.lineWidth = 2; for (let x = 0; x < w; x += w / 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      g.fillStyle = '#c9b98e'; g.fillRect(0, h * 0.93, w, h * 0.07);
    });
    const grey = new THREE.MeshStandardMaterial({ map: tex(domeC, 1, 1), roughness: 0.35, metalness: 0.45, envMapIntensity: 1.3 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9b45a, roughness: 0.28, metalness: 0.9, envMapIntensity: 1.6, emissive: 0x6a4a10, emissiveIntensity: 0 });
    nightMats.push([gold, 0.6]);
    // барабан с арочными окнами
    const drumDraw = (glow) => (g, w, h) => { g.fillStyle = glow ? '#000' : '#efe6d2'; g.fillRect(0, 0, w, h); if (!glow) { g.fillStyle = '#d9c9a8'; arch(g, 14, 18, 36, 100); g.fill(); } g.fillStyle = glow ? '#ffe6c0' : '#33414e'; arch(g, 20, 24, 24, 90); g.fill(); };
    const drumM = new THREE.MeshStandardMaterial({ map: tex(cvs(64, 128, drumDraw(false)), 24, 1), emissiveMap: tex(cvs(64, 128, drumDraw(true)), 24, 1, false), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.55 });
    nightMats.push([drumM, 1.3]);
    // минареты: гранёный ствол с каннелюрами
    const fluteC = cvs(64, 64, (g, w, h) => { g.fillStyle = '#f1e9d6'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(150,130,100,.35)'; g.fillRect(28, 0, 4, h); });
    const minM = new THREE.MeshStandardMaterial({ map: tex(fluteC, 12, 1), roughness: 0.5, emissive: 0xfff0d0, emissiveIntensity: 0 });
    nightMats.push([minM, 0.22]);
    // балюстрада балконов (прозрачные промежутки)
    const railC = cvs(64, 32, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 5, w, 5); for (let x = 2; x < w; x += 8) { g.fillRect(x, 6, 4, h - 11); } });
    const railM = new THREE.MeshStandardMaterial({ map: tex(railC, 10, 1), transparent: false, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55 });
    const galM = hallM.clone(); galM.map = hallM.map.clone(); galM.map.repeat.set(7, 0.5); galM.map.offset.set(0, 0.5); galM.map.needsUpdate = true; galM.emissiveMap = hallM.emissiveMap.clone(); galM.emissiveMap.repeat.set(7, 0.5); galM.emissiveMap.offset.set(0, 0.5); galM.emissiveMap.needsUpdate = true; nightMats.push([galM, 1.0]);
    const winM = new THREE.MeshStandardMaterial({ color: 0x3a4652, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.4 });
    nightMats.push([winM, 1.2]);

    const mg = new THREE.Group(); mg.position.set(mx, 0, mz); mg.scale.setScalar(S); group.add(mg);
    const gm = (geo, mat, x, y, z) => mesh(geo, mat, x - mx, y, z - mz, mg);
    const add = (geo, mat, x, y, z, ry = 0) => { const m = mesh(geo, mat, x, y, z, mg); if (ry) m.rotation.y = ry; return m; };
    const half = (r, seg = 24) => new THREE.SphereGeometry(r, seg, Math.max(6, seg / 2), 0, Math.PI * 2, 0, Math.PI / 2);
    const crescent = (x, y, z, s) => { const c = add(new THREE.TorusGeometry(0.9 * s, 0.16 * s, 6, 18, Math.PI * 1.5), gold, x, y, z); c.rotation.z = Math.PI * 0.25; };
    const finial = (x, y, z, s) => { add(new THREE.CylinderGeometry(0.12 * s, 0.12 * s, 1.6 * s, 6), gold, x, y + 0.8 * s, z); add(new THREE.SphereGeometry(0.45 * s, 10, 8), gold, x, y + 0.6 * s, z); add(new THREE.SphereGeometry(0.32 * s, 10, 8), gold, x, y + 1.3 * s, z); crescent(x, y + 2.3 * s, z, s); };

    // ---- молитвенный зал: цоколь, стены с окнами, карниз с зубцами ----
    add(new THREE.BoxGeometry(W + 3, 1.4, L + 3), white, 0, 0.7, 0);
    add(new THREE.BoxGeometry(W, H, L), hallM, 0, H / 2 + 0.7, 0);
    add(new THREE.BoxGeometry(W + 1.6, 1.1, L + 1.6), white, 0, H + 1.2, 0);
    { const mer = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 1.0, 0.5), white, 4 * 22), M4 = new THREE.Matrix4(); let k = 0;
      for (let i = 0; i < 22; i++) { yield; const t = -L / 2 + 0.8 + i * (L - 1.6) / 21; for (const [x, z, r] of [[t, -L / 2 - 0.5, 0], [t, L / 2 + 0.5, 0], [-W / 2 - 0.5, t, 1], [W / 2 + 0.5, t, 1]]) { yield; M4.makeRotationY(r * Math.PI / 2).setPosition(x, H + 2.2, z); mer.setMatrixAt(k++, M4); } }
      mer.castShadow = true; mer.frustumCulled = false; mg.add(mer); }
    // ---- портик со стороны двора (запад): 5 арок на колоннах, над ним 5 малых куполов ----
    const px = -W / 2 - 4.5;
    add(new THREE.BoxGeometry(9, 1.0, 30), white, px, 9.8, 0);
    add(new THREE.BoxGeometry(9, 1.4, 30), white, px, 0.7, 0);
    for (let i = 0; i < 6; i++) { yield; const z = -15 + i * 6; add(new THREE.CylinderGeometry(0.55, 0.65, 8.6, 12), white, px - 4, 5.6, z); add(new THREE.BoxGeometry(1.4, 0.8, 1.4), gold, px - 4, 9.5, z); }
    for (let i = 0; i < 5; i++) { yield; const z = -12 + i * 6; const a = add(new THREE.TorusGeometry(2.6, 0.32, 6, 18, Math.PI), white, px - 4.2, 7.0, z); a.rotation.y = Math.PI / 2; add(half(2.6, 18), grey, px, 10.3, z); finial(px, 12.9, z, 0.5); }
    // ---- барабан, главный купол, полукупола, малые купола, пинакли ----
    add(new THREE.CylinderGeometry(14.5, 14.5, 1.0, 40), white, 0, H + 2.2, 0);
    add(new THREE.CylinderGeometry(13.6, 13.8, 6.5, 40), drumM, 0, H + 6, 0);
    add(new THREE.CylinderGeometry(14.2, 14.2, 0.8, 40), white, 0, H + 9.5, 0);
    add(half(14.0, 48), grey, 0, H + 9.8, 0).scale.y = 0.8;
    finial(0, H + 21, 0, 1.6);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { yield;
      add(new THREE.CylinderGeometry(8.4, 8.4, 2.2, 28, 1, false), drumM, a * 14, H + 2.8, b * 14);
      add(half(8.2, 28), grey, a * 14, H + 3.9, b * 14).scale.y = 0.72;
    }
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { yield;
      add(new THREE.CylinderGeometry(4.6, 4.6, 2.6, 20), drumM, a * 17.5, H + 3.0, b * 17.5); add(half(4.6, 20), grey, a * 17.5, H + 4.3, b * 17.5); finial(a * 17.5, H + 8.6, b * 17.5, 0.55);
      for (const [c, d] of [[a * 24.5, b * 24.5], [a * 24.5, b * 8], [a * 8, b * 24.5]]) { yield;   // пинакли на углах и над контрфорсами
        add(new THREE.CylinderGeometry(0.85, 0.95, 4.2, 8), white, c, H + 3.6, d); add(new THREE.ConeGeometry(1.0, 3.4, 8), grey, c, H + 7.4, d); add(new THREE.SphereGeometry(0.22, 8, 6), gold, c, H + 9.3, d);
      }
    }
    // ---- минареты ----
    const MH = 62;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { yield;
      const tx = a * (W / 2 + 3), tz = b * (L / 2 + 3);
      add(new THREE.CylinderGeometry(3.4, 3.6, 16, 8), white, tx, 8, tz);                   // восьмигранный цоколь
      add(new THREE.CylinderGeometry(3.9, 3.9, 1.0, 8), gold, tx, 16.2, tz);
      add(new THREE.CylinderGeometry(1.45, 1.8, MH - 16.7, 12), minM, tx, 16.7 + (MH - 16.7) / 2, tz);
      for (const k of [0.5, 0.7, 0.88]) { yield;
        const by = MH * k;
        add(new THREE.CylinderGeometry(2.6, 1.5, 2.2, 12), white, tx, by - 0.4, tz);        // консоль-сталактит
        add(new THREE.CylinderGeometry(2.7, 2.7, 0.35, 12), white, tx, by + 0.85, tz);      // пол балкона
        add(new THREE.CylinderGeometry(2.7, 2.7, 1.3, 16, 1, true), railM, tx, by + 1.65, tz);   // балюстрада
        add(new THREE.CylinderGeometry(1.5, 1.5, 0.5, 12), gold, tx, by - 1.7, tz);           // золотой пояс
      }
      add(new THREE.CylinderGeometry(1.25, 1.35, 3.2, 12), minM, tx, MH + 1.6, tz);
      add(new THREE.ConeGeometry(1.75, 12, 12), grey, tx, MH + 9.2, tz);
      finial(tx, MH + 15.2, tz, 0.7);
      circles.push([mx + S * tx, mz + S * tz, 3.8 * S]);
    }
    Wb(mx - W / 2 - 9.5, mz - L / 2 - 1.5, mx + W / 2 + 1.5, mz + L / 2 + 1.5);
    // ---- двор к западу: аркада на колоннах с куполками, ворота, фонтан для омовения ----
    const gx0 = mx - 66, gx1 = mx - W / 2 - 9, gz0 = mz - 28, gz1 = mz + 28, gd = 5, gh = 6.5;
    const domeS = half(2.2, 16);
    const colsL = [], archL = [];
    const gal = (x0, z0, x1, z1, alongX, inner) => {   // inner — сторона, обращённая во двор (колонны и арки)
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lx = x1 - x0, lz = z1 - z0;
      if (alongX) gm(new THREE.BoxGeometry(lx, gh, 0.8), galM, cx, gh / 2, inner > 0 ? z0 + 0.4 : z1 - 0.4); else gm(new THREE.BoxGeometry(0.8, gh, lz), galM, inner > 0 ? x0 + 0.4 : x1 - 0.4, gh / 2, cz);
      gm(new THREE.BoxGeometry(lx + 0.6, 0.9, lz + 0.6), white, cx, gh + 0.45, cz);                // крыша галереи
      Wb(x0, z0, x1, z1);
      const n = Math.max(2, Math.round((alongX ? lx : lz) / 4.5));
      for (let i = 0; i <= n; i++) {
        const t = i / n, px2 = alongX ? x0 + t * lx : (inner > 0 ? x1 - 0.4 : x0 + 0.4), pz2 = alongX ? (inner > 0 ? z1 - 0.4 : z0 + 0.4) : z0 + t * lz;
        colsL.push([px2 - mx, pz2 - mz]);
        if (i < n) {
          const ax = alongX ? x0 + (i + 0.5) / n * lx : px2, az = alongX ? pz2 : z0 + (i + 0.5) / n * lz;
          archL.push([ax - mx, az - mz, alongX ? 0 : Math.PI / 2, (alongX ? lx : lz) / n / 2]);
          gm(domeS, grey, alongX ? ax : cx, gh + 0.9, alongX ? cz : az);
        }
      }
    };
    gal(gx0, gz0, gx1, gz0 + gd, true, 1); gal(gx0, gz1 - gd, gx1, gz1, true, -1);
    gal(gx0, gz0 + gd, gx0 + gd, mz - 6, false, 1); gal(gx0, mz + 6, gx0 + gd, gz1 - gd, false, 1);
    { const cg = new THREE.CylinderGeometry(0.4, 0.45, gh - 0.4, 10); cg.translate(0, (gh - 0.4) / 2, 0);
      const ci = new THREE.InstancedMesh(cg, white, colsL.length), M4 = new THREE.Matrix4();
      colsL.forEach(([x, z], i) => { M4.makeTranslation(x, 0, z); ci.setMatrixAt(i, M4); }); ci.castShadow = true; ci.frustumCulled = false; mg.add(ci);
      const ag = new THREE.TorusGeometry(1, 0.22, 6, 14, Math.PI);
      const ai = new THREE.InstancedMesh(ag, white, archL.length), Q4 = new THREE.Quaternion(), Y4 = new THREE.Vector3(0, 1, 0);
      archL.forEach(([x, z, r, rad], i) => { M4.compose(new THREE.Vector3(x, gh - 0.4 - rad * 0.15, z), Q4.setFromAxisAngle(Y4, r), new THREE.Vector3(rad, rad * 0.85, 1)); ai.setMatrixAt(i, M4); }); ai.frustumCulled = false; mg.add(ai); }
    // ворота: высокий портал с аркой и куполом
    gm(new THREE.BoxGeometry(gd + 2, 11, 12), white, gx0 + gd / 2, 5.5, mz); gm(new THREE.BoxGeometry(gd + 2.6, 0.9, 12.6), white, gx0 + gd / 2, 11.4, mz);
    gm(half(4.2, 20), grey, gx0 + gd / 2, 11.8, mz); finial(gx0 + gd / 2 - mx, 15.8, 0, 0.6);
    { const pa = gm(new THREE.TorusGeometry(3.0, 0.4, 6, 18, Math.PI), gold, gx0 - 1.05, 6.5, mz); pa.rotation.y = Math.PI / 2; }
    Wb(gx0 - 1, mz - 6, gx0 + gd + 1, mz + 6);
    // фонтан для омовения: восьмигранная чаша, 8 колонн, купол
    { const fx = (gx0 + gx1) / 2 + 2, fz = mz;
      gm(new THREE.CylinderGeometry(5, 5.2, 0.9, 8), white, fx, 0.45, fz); gm(new THREE.CylinderGeometry(4.4, 4.4, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0x5f9fb3, roughness: 0.1, metalness: 0.3 }), fx, 0.92, fz);
      for (let i = 0; i < 8; i++) { yield; const a = i / 8 * Math.PI * 2; gm(new THREE.CylinderGeometry(0.28, 0.3, 4.4, 8), white, fx + Math.cos(a) * 4.3, 3.1, fz + Math.sin(a) * 4.3); }
      gm(new THREE.CylinderGeometry(5.2, 5.2, 0.6, 8), white, fx, 5.5, fz); gm(half(4.4, 18), grey, fx, 5.8, fz); finial(fx - mx, 10.2, 0, 0.5);
      circles.push([mx + S * (fx - mx), mz, 5.3 * S]); }
    // окна зала: тёмные вставки больше не нужны (окна в текстуре); ночная подсветка — эмиссия мрамора
    group.userData.mosqueMat = white;
  }
  yield;

  // ---------------- «Шайба»: круглый 20-этажный жилой дом (ул. Лорсанова) ----------------
  {
    const sx = 380, sz = 360, R = 15, FLs = 14, H = FLs * FL + 4.5;
    noBuild.push([sx - 30, sz - 30, sx + 30, sz + 30]); rect(plaza, sx - 27, sz - 27, sx + 27, sz + 27);
    const glassC = new THREE.MeshStandardMaterial({ color: 0x2d4f6e, roughness: 0.1, metalness: 0.55, envMapIntensity: 1.5 });
    const slabM = new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.55, emissive: 0xffd9a0, emissiveIntensity: 0 });
    nightMats.push([slabM, 0.35]);
    mesh(new THREE.CylinderGeometry(R + 1.6, R + 1.8, 4.5, 48), creamM, sx, 2.25, sz);                     // стилобат с входами
    mesh(new THREE.CylinderGeometry(R, R, H - 4.5, 48, 1, true), glassC, sx, 4.5 + (H - 4.5) / 2, sz);
    const slabG = new THREE.CylinderGeometry(R + 1.1, R + 1.1, 0.42, 48);
    const slabs = new THREE.InstancedMesh(slabG, slabM, FLs); const Mx = new THREE.Matrix4();
    for (let k = 0; k < FLs; k++) { yield; Mx.makeTranslation(sx, 4.5 + (k + 1) * FL - 0.2, sz); slabs.setMatrixAt(k, Mx); }
    slabs.castShadow = slabs.receiveShadow = true; group.add(slabs);
    // вертикальные белые рёбра-пилоны по кругу
    const finG = new THREE.BoxGeometry(0.5, H - 4.5, 1.4);
    const fins = new THREE.InstancedMesh(finG, slabM, 16), Q0 = new THREE.Quaternion(), V0 = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
    for (let k = 0; k < 16; k++) { yield; const a = k / 16 * Math.PI * 2; Q0.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a); V0.set(sx + Math.cos(a) * (R + 0.5), 4.5 + (H - 4.5) / 2, sz + Math.sin(a) * (R + 0.5)); Mx.compose(V0, Q0, S1); fins.setMatrixAt(k, Mx); }
    fins.castShadow = true; group.add(fins);
    mesh(new THREE.CylinderGeometry(R + 1.4, R + 1.4, 2.6, 48), slabM, sx, H + 1.3, sz);                  // корона
    mesh(new THREE.CylinderGeometry(R - 0.5, R - 0.5, 0.4, 32), new THREE.MeshStandardMaterial({ color: 0x8d9093, roughness: 0.8 }), sx, H + 0.2, sz);
    circles.push([sx, sz, R + 1.9]);
    const lr = new THREE.Mesh(new THREE.TorusGeometry(R + 1.45, 0.12, 4, 64), ledMat); lr.rotation.x = Math.PI / 2; lr.position.set(sx, H + 2.62, sz); ledExtra.add(lr);
  }
  yield;



  // парки: у мечети и вдоль Сунжи (цветочный парк)
  const parkRects = [[-140, -112, -20, -20], [254, -560, 290, -256], [254, -122, 290, 36], [254, 132, 290, 560]];
  yield;   // набережная без Цветочного парка и стройки   // деревья: вокруг мечети и вдоль Сунжи (трава — и так везде)

  const xs = [[X0, 0], ...roads.filter((r) => r.ns).map((r) => [r.c, r.h + r.walk + 2]), [X1, 0]].sort((a, b) => a[0] - b[0]);
  yield;
  const zs = [[Z0, 0], ...roads.filter((r) => !r.ns).map((r) => [r.c, r.h + r.walk + 2]), [Z1, 0]].sort((a, b) => a[0] - b[0]);
  yield;
  const MID = ['beige', 'sand', 'brickY', 'stone', 'brickR', 'pinkS', 'terra', 'yellowH', 'blueG', 'mint', 'peach', 'redB', 'brownT', 'sandD', 'panel', 'cream'];
  yield;
  const OLD = ['yellowH', 'cream', 'sand', 'stone', 'beige', 'pinkS'];
  yield;   // проспект Путина: 5–9 этажей, светлый камень
  // ---------------- кварталы ----------------
  // окраины: частный сектор (дома 1–2 этажа за высокими заборами с воротами); остальное — дома по периметру + застройка двора
  const yardTrees = [], parked = [];
  yield;
  const FENCE = [0x9a4a32, 0xd8c7a0, 0x3f5a45, 0x6b4a33, 0x8d8f8c, 0xc9b48a, 0x4a5568];
  yield;
  const GATE = [0x5a3a28, 0x2f3b4a, 0x3d2b22, 0x6e6e6e, 0x7a5a2a];
  yield;
  const HOUSE = ['brickY', 'terra', 'cream', 'brickR', 'yellowH', 'pinkS', 'sand'];
  yield;
  const CARC = [0xf2f2f2, 0x15171c, 0x8e9399, 0x5b6470, 0x7a1d1d, 0x1d2f4a, 0xd9d4c5, 0x3a3f36];
  yield;
  const parkedCar = (x, z, ry) => {   // машина во дворе: кузов + кабина (простые коробки)
    const c = CARC[Math.floor(rnd() * CARC.length)];
    bbox(x, 0.62, z, 1.8, 0.7, 4.4, c, ry); bbox(x, 1.22, z - 0.15 * Math.cos(ry), 1.6, 0.55, 2.3, c, ry);
    bbox(x, 1.22, z - 0.15 * Math.cos(ry), 1.62, 0.36, 2.0, 0x1b2228, ry);
    const ca = Math.abs(Math.cos(ry)), sa = Math.abs(Math.sin(ry)), hx = 0.9 * ca + 2.2 * sa, hz = 0.9 * sa + 2.2 * ca;
    boxes.push([x - hx, z - hz, x + hx, z + hz]);
  };
  yield;
  // частный сектор (как в Гудермесе и на окраинах Грозного): участки по всей глубине квартала, в середине — переулок
  const PROOF = [0x3f6b4a, 0x3a5a8a, 0x9c3f2c, 0x7a4a3a, 0x8a4a36, 0x5d6d75, 0xa0523a, 0x2f5a4a];
  yield;   // металл и черепица
  function privateBlock(x0, x1, z0, z1) {
    const tot = z1 - z0, four = tot >= 4 * 20 + 7;
    const dep = four ? Math.min(30, (tot - 7) / 4) : Math.min(30, tot / 2 - 1);
    const rows = [[z0, 1], [z1, -1]];                 // [линия фасада, куда уходит участок]
    if (four) {
      const zc = (z0 + z1) / 2;
      rect(road, x0 + 1, zc - 3, x1 - 1, zc + 3);       // переулок
      rows.push([zc - 3.5, -1], [zc + 3.5, 1]);
      for (let x = x0 + 12; x < x1 - 8; x += 34) bbox(x, 3.3, zc + 3.3, 0.14, 6.6, 0.14, 0x3a3e42);   // столбы освещения в переулке
    }
    for (const [front, ext, inner] of rows.map((r, i) => [...r, i >= 2])) {
      const back = front + ext * (inner ? dep - 0.9 : dep);
      for (let t = x0 + 1; t + 12 < x1;) {
        const w = Math.min(13 + rnd() * 7, x1 - t - 1), cx = t + w / 2, fc = FENCE[Math.floor(rnd() * FENCE.length)];
        if (!freeBox(t, Math.min(front, back), t + w, Math.max(front, back))) { t += w; continue; }
        const fz = front + ext * 0.15, gw = 3.4 + rnd() * 0.8, gx = t + 1.6 + rnd() * (w - gw - 3.2), gc = GATE[Math.floor(rnd() * GATE.length)];
        // забор с воротами и калиткой; у части — кирпичные столбы
        if (gx - t > 0.2) bbox((t + gx) / 2, 1.15, fz, gx - t, 2.3, 0.25, fc);
        if (t + w - gx - gw > 0.2) bbox((gx + gw + t + w) / 2, 1.15, fz, t + w - gx - gw, 2.3, 0.25, fc);
        bbox(gx + gw / 2, 1.3, fz, gw, 2.6, 0.18, gc);
        if (rnd() < 0.5) bbox(gx + gw / 2, 2.75, fz, gw + 0.6, 0.35, 0.5, 0x8a7a5a);                               // козырёк над воротами
        for (const px of [gx - 0.2, gx + gw + 0.2]) bbox(px, 1.45, fz, 0.45, 2.9, 0.45, fc === 0x9a4a32 ? 0x7a3a28 : 0xb8a888);
        if (!lowSpec && rnd() < 0.45) for (let px = t + 0.3; px < t + w - 0.3; px += 3.2) if (px < gx - 0.5 || px > gx + gw + 0.5) bbox(px, 1.3, fz, 0.42, 2.6, 0.42, 0x8d4a34);
        bbox(t + 0.1, 1.0, (front + back) / 2, 0.2, 2.0, dep, 0x8d8a80);                                            // забор с соседом
        bbox(cx, 1.0, back - ext * 0.1, w, 2.0, 0.2, 0x8d8a80);                                                    // задний забор
        boxes.push([t, Math.min(fz, back) - 0.2, t + w, Math.max(fz, back) + 0.2]);
        // дом: 1–2 этажа, крыша цветная; у части Г-образный (пристройка), веранда с навесом, гараж/летняя кухня
        const hw = Math.min(w - 4, 8.5 + rnd() * 4), hd = 7.5 + rnd() * 3.5, hx = cx + (rnd() - 0.5) * 2, hz = front + ext * (6 + hd / 2);
        const fl = rnd() < 0.55 ? 2 : 1, st = HOUSE[Math.floor(rnd() * HOUSE.length)], rc = PROOF[Math.floor(rnd() * PROOF.length)];
        building(hx, hz, hw, hd, fl, st, { roof: true, roofC: rc, pitch: 0.24 + rnd() * 0.14, plain: true });
        if (rnd() < 0.4 && w > 15) { const ax = hx + (hw / 2 - 2.5) * (rnd() < 0.5 ? -1 : 1); building(ax, hz + ext * (hd / 2 + 2.5), 5, 5, 1, st, { roof: true, roofC: rc, plain: true }); }
        // веранда у входа: навес на столбиках
        const vz = hz - ext * (hd / 2 + 1.1);
        bbox(hx, 2.9, vz, Math.min(hw - 1, 6), 0.2, 2.4, rc);
        for (const vx of [hx - Math.min(hw - 1, 6) / 2 + 0.3, hx + Math.min(hw - 1, 6) / 2 - 0.3]) bbox(vx, 1.4, vz - ext * 1.0, 0.18, 2.8, 0.18, 0xe8e2d4);
        bbox(hx, 0.25, vz, Math.min(hw - 1, 6), 0.5, 2.4, 0xb9b2a4);                                               // крыльцо
        if (fl === 2 && rnd() < 0.5) bbox(hx, FL + 0.6, hz - ext * (hd / 2 + 0.7), 3.6, 0.15, 1.4, 0xe8e2d4);       // балкон второго этажа
        if (rnd() < 0.55) { const gx2 = t + w - 3.2, gz2 = front + ext * 4.5;                                      // гараж у ворот
          bbox(gx2, 1.4, gz2, 4.2, 2.8, 5.5, 0xcfc6b2); bbox(gx2, 1.15, gz2 - ext * 2.76, 3.2, 2.3, 0.08, gc); bbox(gx2, 2.9, gz2, 4.6, 0.2, 5.9, rc);
          boxes.push([gx2 - 2.2, Math.min(gz2 - 2.9, gz2 + 2.9), gx2 + 2.2, Math.max(gz2 - 2.9, gz2 + 2.9)]); }
        else if (rnd() < 0.5) parkedCar(t + 3, front + ext * 3.4, 0);                                              // машина во дворе
        if (rnd() < 0.8) yardTrees.push([t + 2 + rnd() * (w - 4), back - ext * 3]);
        t += w;
      }
    }
  }
  function interiorFill(x0, x1, z0, z1, central) {   // двор большого квартала: точечные башни, пластины, школа/садик, стоянки
    const ix0 = x0 + 21, ix1 = x1 - 21, iz0 = z0 + 21, iz1 = z1 - 21;
    if (ix1 - ix0 < 24 || iz1 - iz0 < 24) return;
    const nx = Math.max(1, Math.round((ix1 - ix0) / 40)), nz = Math.max(1, Math.round((iz1 - iz0) / 40));
    const cw = (ix1 - ix0) / nx, cd = (iz1 - iz0) / nz;
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const cx = ix0 + (a + 0.5) * cw, cz = iz0 + (b + 0.5) * cd, r = rnd();
      if (r < 0.22) {                       // точечный дом
        const sz = Math.min(18, cw - 6, cd - 6); if (sz < 12) continue;
        if (freeBox(cx - sz / 2, cz - sz / 2, cx + sz / 2, cz + sz / 2)) building(cx, cz, sz, sz, central ? 7 + Math.floor(rnd() * 5) : 5 + Math.floor(rnd() * 4), MID[Math.floor(rnd() * MID.length)], { roof: rnd() < 0.5 });
      } else if (r < 0.62) {                // пластина
        const ax = rnd() < 0.5, L = Math.min(34, (ax ? cw : cd) - 6), D = 12; if (L < 18) continue;
        const sx = ax ? L : D, sz = ax ? D : L;
        if (freeBox(cx - sx / 2, cz - sz / 2, cx + sx / 2, cz + sz / 2)) building(cx, cz, sx, sz, 5 + Math.floor(rnd() * (central ? 5 : 3)), MID[Math.floor(rnd() * MID.length)]);
      } else if (r < 0.76) {                // школа / садик: широкая, 2–3 этажа, крыша
        const sx = Math.min(32, cw - 6), sz = Math.min(18, cd - 6); if (sx < 18 || sz < 12) continue;
        if (freeBox(cx - sx / 2, cz - sz / 2, cx + sx / 2, cz + sz / 2)) {
          building(cx, cz, sx, sz, 2 + Math.floor(rnd() * 2), rnd() < 0.5 ? 'brickY' : 'yellowH', { roof: true });
          rect(plaza, cx - sx / 2 - 3, cz + sz / 2 + 1, cx + sx / 2 + 3, cz + sz / 2 + 7);   // школьный двор
        }
      } else {                              // стоянка с машинами
        const w = Math.min(30, cw - 6), d = Math.min(16, cd - 6); if (w < 14 || d < 10) continue;
        if (!freeBox(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2)) continue;
        rect(road, cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2);
        for (let x = cx - w / 2 + 1.6; x < cx + w / 2 - 1.4; x += 3) for (const sd of [-1, 1]) {
          rect(paint, x - 1.45, cz + sd * (d / 2 - 2.6) - 2.4, x - 1.35, cz + sd * (d / 2 - 2.6) + 2.4);
          if (rnd() < 0.6) parkedCar(x, cz + sd * (d / 2 - 2.6), 0);
        }
      }
    }
  }
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) { yield;
    const x0 = xs[i][0] + xs[i][1], x1 = xs[i + 1][0] - xs[i + 1][1], z0 = zs[j][0] + zs[j][1], z1 = zs[j + 1][0] - zs[j + 1][1];
    if (x1 - x0 < 30 || z1 - z0 < 30) continue;
    const dist = Math.hypot((x0 + x1) / 2, (z0 + z1) / 2), central = dist < 380;
    const onAve = Math.abs((x0 + x1) / 2) < 110 || Math.abs((z0 + z1) / 2) < 110;   // кварталы вдоль проспектов — многоэтажные
    if (!onAve && dist > 230 && rnd() < 0.85 && !(x1 > RIV0 - 20 && x0 < RIV1 + 60)) { privateBlock(x0, x1, z0, z1); continue; }
    // по краям квартала: «пластины» 12–14 м глубиной
    for (const [ex, ez, along] of [[null, z0, true], [null, z1, true], [x0, null, false], [x1, null, false]]) { yield;
      const lo = along ? x0 : z0, hi = along ? x1 : z1;
      const onPut = along && ((ez === z0 && zs[j][0] === 0) || (ez === z1 && zs[j + 1][0] === 0));   // фасад на проспект Путина
      for (let t = lo + 2; t + 18 < hi;) { yield;
        const len = onPut ? 30 + rnd() * 26 : 22 + rnd() * 30, dep = 12 + rnd() * 3;
        const f = onPut ? 5 + Math.floor(rnd() * 5) : central ? 4 + Math.floor(rnd() * (rnd() < 0.15 ? 8 : 5)) : 3 + Math.floor(rnd() * 5);
        const L = Math.min(len, hi - t - 2), st = onPut ? OLD[Math.floor(rnd() * OLD.length)] : MID[Math.floor(rnd() * MID.length)];
        let cx, cz, sx, sz;
        const pad = onPut ? 3.2 : 0;   // место под аркаду
        if (along) { cx = t + L / 2; cz = ez === z0 ? z0 + pad + dep / 2 : z1 - pad - dep / 2; sx = L; sz = dep; }
        else { cz = t + L / 2; cx = ex === x0 ? x0 + dep / 2 : x1 - dep / 2; sx = dep; sz = L; }
        const street = along ? [0, ez === z0 ? -1 : 1] : [ex === x0 ? -1 : 1, 0];
        if (freeBox(cx - sx / 2, cz - sz / 2 - (onPut ? 3.2 : 0), cx + sx / 2, cz + sz / 2 + (onPut ? 3.2 : 0))) {
          if (onPut) building(cx, cz, sx, sz, f, st, { roof: true, arcade: street });
          else if (L > 28 && rnd() < 0.55) {      // дом из 2–3 секций разной высоты и цвета
            const n = L > 44 ? 3 : 2, sl = L / n;
            for (let k = 0; k < n; k++) { yield;
              const sc = (along ? cx : cz) - L / 2 + (k + 0.5) * sl, fk = Math.max(3, f + Math.floor(rnd() * 5) - 2), sk = rnd() < 0.5 ? st : MID[Math.floor(rnd() * MID.length)];
              building(along ? sc : cx, along ? cz : sc, along ? sl : sx, along ? sz : sl, fk, sk, { shops: rnd() < 0.5 ? street : null });
            }
          } else building(cx, cz, sx, sz, f, st, { shops: rnd() < 0.45 ? street : null });
        }
        t += L + (onPut ? 4 : 6) + rnd() * (onPut ? 4 : 10);
      }
    }
    interiorFill(x0, x1, z0, z1, central);
  }
  yield;

  // ---------------- новый район Путина: пешеходный бульвар 50 м между двумя мечетями, новостройки по обе стороны ----------------
  const distLamps = [];
  yield;
  {
    const BZ = -340, BH = 25, X0d = -442, X1d = 132;                      // ось и полуширина бульвара, его концы
    const cuts = roads.filter((r) => r.ns && r.c > X0d && r.c < X1d).map((r) => [r.c - r.h - r.walk, r.c + r.h + r.walk]).sort((a, b) => a[0] - b[0]);
    const segsX = []; { let t = X0d; for (const [a, b] of cuts) { yield; if (a > t) segsX.push([t, a]); t = b; } if (t < X1d) segsX.push([t, X1d]); }
    for (const [a, b] of segsX) { yield;
      rect(blvdT, a, BZ - BH, b, BZ + BH);
      for (const sd of [-1, 1]) { yield;                                          // гранитный бортик бульвара
        bbox((a + b) / 2, 0.12, BZ + sd * BH, b - a, 0.24, 0.35, 0xc9c7c0);
        for (const o of [8, 20]) for (let x = a + 5; x < b - 4; x += 10) distTrees.push([x, BZ + sd * o]);
        for (let x = a + 10; x < b - 8; x += 20) { yield; distLamps.push([x, BZ + sd * 14]); bbox(x + 5, 0.45, BZ + sd * 15.5, 2.2, 0.12, 0.6, 0x7a5434); bbox(x + 5, 0.22, BZ + sd * 15.5, 2.0, 0.44, 0.1, 0x2f3338); }   // фонари и скамейки
      }
      for (let x = a + 14; x < b - 12; x += 28) for (const [col, dz] of [[0xd23a4a, -3], [0xf2c94c, 0], [0xb44fd0, 3]]) bbox(x, 0.25, BZ + dz, 7, 0.5, 2.4, col);   // клумбы
    }
    // мечети на концах бульвара (как у Гудермеса, порталом вдоль бульвара)
    for (const [mx, rot] of [[-415, Math.PI / 2], [105, -Math.PI / 2]]) { yield;
      const tc = [], tb = [], mg = buildMosque(0, 0, tc, tb); mg.position.set(mx, 0, BZ); mg.rotation.y = rot; group.add(mg);
      const c = Math.cos(rot), sn = Math.sin(rot), tr = (x, z) => [mx + x * c + z * sn, BZ - x * sn + z * c];
      tc.forEach(([x, z, r]) => { const [X, Z] = tr(x, z); circles.push([X, Z, r]); });
      tb.forEach(([a, b, cc, d]) => { const p = [tr(a, b), tr(cc, b), tr(a, d), tr(cc, d)]; boxes.push([Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]); });
      mg.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0xeee2c8 && !nightMats.some((q) => q[0] === o.material)) { o.material.emissive = new THREE.Color(0xfff0d0); nightMats.push([o.material, 0.25]); } });
    }
    // фонтаны посередине отрезков (не там, где мечети)
    for (const [a, b] of segsX) { yield; const m = (a + b) / 2; if (m > -380 && m < 70) { bigFount.push([m, BZ]); circles.push([m, BZ, 6.5]); } }
    // новостройки: передняя линия 9–14 эт. (светлый камень, стеклянные арки, корона с куполками), за ней — 6–8 эт.
    const MOD = ['sand', 'stone', 'cream', 'beige'];
    const xsD = roads.filter((r) => r.ns).map((r) => [r.c - r.h - r.walk - 2, r.c + r.h + r.walk + 2]).sort((p, q) => p[0] - q[0]);
    const freeX = []; { let t = -448; for (const [a, b] of xsD) { yield; if (b < -448 || a > 138) continue; if (a > t) freeX.push([t, a]); t = b; } if (t < 138) freeX.push([t, 138]); }
    for (const [a, b] of freeX) for (const sd of [-1, 1]) { yield;
      for (let t = a + 1; t + 20 < b;) { yield;
        const L = Math.min(26 + rnd() * 10, b - t - 1), cx = t + L / 2;
        const fz = BZ + sd * (BH + 4 + 10), bz = BZ + sd * (BH + 4 + 20 + 5 + 7);
        if (!((sd < 0 && (cx < -386 || cx > 76)) && false)) {
          const fl = 9 + Math.floor(rnd() * 6), st = MOD[Math.floor(rnd() * MOD.length)];
          building(cx, fz, L, 20, fl, st, { arcade: [0, -sd] });
          modernDress(cx, fz, L, 20, fl * FL + 1.2, -sd);
          if (rnd() < 0.85) building(cx, bz, L - 2, 14, 6 + Math.floor(rnd() * 3), MOD[Math.floor(rnd() * MOD.length)], { roof: true });
        }
        t += L + 7 + rnd() * 4;
      }
    }
  }
  yield;

  // ---------------- GROZNY MALL — через проспект Кадырова от «Грозный-Сити» ----------------
  // в плане — восьмиконечная звезда (два квадрата, один повёрнут на 45°), стены с наклоном внутрь, фасад из треугольных
  // граней (белые панели, бронзовые швы, лента синего стекла), стеклянный фонарь-купол в центре, стеклянные входы на лучах,
  // надпись GROZNY MALL над главным входом (восток, к проспекту Кадырова), подсветка рёбер звезды ночью
  {
    const cx = -81, cz = 83, A = 35, H = 18, SL = 0.88;   // A — полусторона квадрата, SL — сужение кверху (наклон стен)
    rect(plaza, -140, 28, -21, 139);
    const cv = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
    const tx = (c, rx, ry, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
    const facade = (glow) => cv(256, 256, (g, w, h) => {
      g.fillStyle = glow ? '#000' : '#f1efe9'; g.fillRect(0, 0, w, h);
      if (!glow) {   // треугольные грани: чуть разный тон + бронзовые швы
        for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#e3dfd4' : '#f7f5ef'; g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 64, 0); g.lineTo(i * 64 + 32, 92); g.closePath(); g.fill(); }
        g.strokeStyle = '#a8865a'; g.lineWidth = 3; g.beginPath();
        for (let x = 0; x <= w; x += 64) { g.moveTo(x, 0); g.lineTo(x + 32, 92); g.moveTo(x, 0); g.lineTo(x - 32, 92); }
        g.moveTo(0, 92); g.lineTo(w, 92); g.moveTo(0, 196); g.lineTo(w, 196); g.stroke();
      }
      const gr = g.createLinearGradient(0, 100, 0, 190); gr.addColorStop(0, glow ? '#ffe6bf' : '#5d93bf'); gr.addColorStop(1, glow ? '#ffd394' : '#1c4670');
      g.fillStyle = gr; g.fillRect(0, 100, w, 90);                                  // лента остекления
      g.fillStyle = glow ? '#000' : '#cfd8de'; for (let x = 0; x < w; x += 21) g.fillRect(x, 100, 3, 90);
      if (!glow) { g.fillStyle = '#d9d4c8'; g.fillRect(0, 200, w, 56); g.fillStyle = '#2a3440'; for (let x = 6; x < w; x += 64) g.fillRect(x, 212, 52, 40); }   // цоколь с витринами
    });
    const facM = new THREE.MeshStandardMaterial({ map: tx(facade(false), 6, 1), emissiveMap: tx(facade(true), 6, 1, false), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.38, metalness: 0.15 });
    nightMats.push([facM, 0.9]);
    const roofM = new THREE.MeshStandardMaterial({ color: 0xb9bcbd, roughness: 0.7 });
    const panelM = new THREE.MeshStandardMaterial({ color: 0xeeece6, roughness: 0.4, metalness: 0.2 });
    const bronze = new THREE.MeshStandardMaterial({ color: 0xa8865a, roughness: 0.35, metalness: 0.8, emissive: 0x6a4a20, emissiveIntensity: 0 });
    nightMats.push([bronze, 0.5]);
    const glassM = new THREE.MeshStandardMaterial({ color: 0x5f93bd, roughness: 0.06, metalness: 0.55, envMapIntensity: 1.7, emissive: 0xffdcaa, emissiveIntensity: 0 });
    nightMats.push([glassM, 0.55]);
    // два квадрата — усечённые пирамиды (CylinderGeometry с 4 гранями): ровный и повёрнутый на 45° = восьмиконечная звезда
    const R0 = A * Math.SQRT2;
    for (const rot of [Math.PI / 4, 0]) { yield;
      const m = mesh(new THREE.CylinderGeometry(R0 * SL, R0, H, 4, 1, false), [facM, roofM, roofM], cx, H / 2, cz); m.rotation.y = rot;
      const cap = mesh(new THREE.CylinderGeometry(R0 * SL + 1.2, R0 * SL + 1.2, 1.0, 4, 1, false), panelM, cx, H + 0.5, cz); cap.rotation.y = rot;   // карниз
      const rr = R0 * SL + 1.25, V = (k) => [cx + rr * Math.sin(k * Math.PI / 2 + rot), cz + rr * Math.cos(k * Math.PI / 2 + rot)];
      for (let k = 0; k < 4; k++) { yield;   // подсветка рёбер звезды
        const p0 = V(k), p1 = V(k + 1), len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const l = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.22), ledMat); l.position.set((p0[0] + p1[0]) / 2, H + 1.05, (p0[1] + p1[1]) / 2); l.rotation.y = -Math.atan2(p1[1] - p0[1], p1[0] - p0[0]); ledExtra.add(l);
      }
    }
    // столкновения: квадрат + «ромб» тремя коробками
    boxes.push([cx - A, cz - A, cx + A, cz + A]);
    boxes.push([cx - R0 * 0.75, cz - R0 * 0.25, cx + R0 * 0.75, cz + R0 * 0.25], [cx - R0 * 0.25, cz - R0 * 0.75, cx + R0 * 0.25, cz + R0 * 0.75], [cx - R0 * 0.5, cz - R0 * 0.5, cx + R0 * 0.5, cz + R0 * 0.5]);
    // центральный фонарь: восьмигранный барабан + стеклянный купол + бронзовая восьмиконечная звезда наверху
    mesh(new THREE.CylinderGeometry(13, 14, 3, 8), panelM, cx, H + 2.5, cz).rotation.y = Math.PI / 8;
    mesh(new THREE.SphereGeometry(12.5, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), glassM, cx, H + 4, cz).scale.y = 0.55;
    for (const r of [0, Math.PI / 4]) mesh(new THREE.BoxGeometry(3.2, 0.35, 3.2), bronze, cx, H + 11.1, cz).rotation.y = r;
    // стеклянные входы на лучах: высокий стеклянный портал в бронзовой раме, козырёк
    const portal = (ang, main) => {
      const d = (main ? R0 : R0 * 0.94) - 2, px = cx + Math.cos(ang) * d, pz = cz + Math.sin(ang) * d, w = main ? 16 : 10, hh = main ? H + 3 : H - 4;
      const at = (off) => [px + Math.cos(ang) * off, pz + Math.sin(ang) * off];
      let [qx, qz] = at(2); mesh(new THREE.BoxGeometry(9, hh, w), glassM, qx, hh / 2, qz).rotation.y = -ang;
      [qx, qz] = at(2.2); mesh(new THREE.BoxGeometry(10, 0.8, w + 1.2), bronze, qx, hh + 0.4, qz).rotation.y = -ang;
      for (const sd of [-1, 1]) mesh(new THREE.BoxGeometry(9.6, hh, 0.5), bronze, px + Math.cos(ang) * 2 - Math.sin(ang) * sd * (w / 2 + 0.2), hh / 2, pz + Math.sin(ang) * 2 + Math.cos(ang) * sd * (w / 2 + 0.2)).rotation.y = -ang;
      [qx, qz] = at(8.5); mesh(new THREE.BoxGeometry(5, 0.4, w + 6), panelM, qx, 5.6, qz).rotation.y = -ang;   // козырёк
    };
    portal(0, true); portal(-Math.PI / 2, false); portal(Math.PI, false);   // восток (главный), юг (к проспекту Путина), запад
    // надпись GROZNY MALL: крупные буквы над главным входом и над южным, ночью горят
    const signC = cv(1024, 192, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.font = 'bold 150px Arial, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GROZNY MALL', w / 2, h / 2 + 8); });
    const signM = new THREE.MeshStandardMaterial({ map: tx(signC, 1, 1), emissiveMap: tx(signC, 1, 1, false), emissive: 0xffe0a0, emissiveIntensity: 0.3, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.3, metalness: 0.4, color: 0xf3e3b8 });
    nightMats.push([signM, 1.8]);
    { const ex = cx + R0 + 1.4; const s1 = mesh(new THREE.PlaneGeometry(26, 4.9), signM, ex, H + 7.2, cz); s1.rotation.y = Math.PI / 2; s1.castShadow = false;
      for (const dz of [-10, 10]) bbox(ex - 0.4, H + 4.6, cz + dz, 0.3, 4.4, 0.3, 0x3a3e42);
      const s2 = mesh(new THREE.PlaneGeometry(18, 3.4), signM, cx, H - 1.2, cz - R0 * 0.94 - 2.6); s2.rotation.y = Math.PI; s2.castShadow = false; }
    // стоянки в углах между лучами
    for (const qx of [-1, 1]) { yield;
      const lx = cx + qx * 44, lz = cz + 42;
      for (let k = -2; k <= 2; k++) { yield; const x = lx + k * 3; if (x < -139 || x > -24) continue; rect(paint, x - 0.05, lz - 2.5, x + 0.05, lz + 2.5); if (rnd() < 0.75) parkedCar(x + 1.5, lz, 0); }
    }
    for (const a of [Math.PI * 3 / 8, Math.PI * 5 / 8, -Math.PI * 3 / 8, -Math.PI * 5 / 8]) yardTrees.push([cx + Math.cos(a) * 53, cz + Math.sin(a) * 53]);
  }
  yield;

  // ===================== БАШНЯ «АХМАТ» (стройка), СТАДИОН «АХМАТ-АРЕНА», ЦВЕТОЧНЫЙ ПАРК С КОЛЕСОМ ОБОЗРЕНИЯ =====================
  const extraCrowd = [], animTick = [];
  yield; let arena = null;
  yield;
  const cvx = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
  yield;
  const txx = (c, rx, ry, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
  yield;
  const redLightM = new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false });
  yield;
  // ---- башня «Ахмат» на восточном берегу Сунжи, напротив «Грозный-Сити»: стилизация под чеченскую сторожевую башню ----
  {
    const tx = 272, tz = 84, B = 14, H1 = 96, H2 = 132;        // полуширина у основания, построено до H1 (облицовка), каркас до H2
    // стройплощадка: забор с баннером, котлован-подиум, бытовки, материалы
    rect(plaza, 254, 40, 290, 128);
    for (const [x0, z0, x1, z1] of [[254, 40, 290, 40.3], [254, 127.7, 290, 128], [254, 40, 254.3, 128], [289.7, 40, 290, 128]]) bbox((x0 + x1) / 2, 1.2, (z0 + z1) / 2, Math.max(0.3, x1 - x0), 2.4, Math.max(0.3, z1 - z0), 0x2f5d9a);
    boxes.push([254, 40, 290, 128]);
    const banC = cvx(1024, 160, (g, w, h) => { g.fillStyle = '#1d3a63'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9b45a'; g.font = 'bold 84px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('АХМАТ ТАУЭР · 435 м', w / 2, h / 2 + 4); });
    const banM = new THREE.MeshStandardMaterial({ map: txx(banC, 1, 1), roughness: 0.6, emissiveMap: txx(banC, 1, 1, false), emissive: 0xffffff, emissiveIntensity: 0 });
    nightMats.push([banM, 0.5]);
    { const b = mesh(new THREE.PlaneGeometry(30, 4.7), banM, 253.8, 2.6, 84); b.rotation.y = -Math.PI / 2; b.castShadow = false; }   // к реке и «Грозный-Сити»
    for (let k = 0; k < 4; k++) { yield; bbox(284, 1.3, 46 + k * 3.2, 2.4, 2.6, 6, 0xd9d4c5); bbox(284, 2.7, 46 + k * 3.2, 2.6, 0.15, 6.2, 0x3a5a8a); }  // бытовки
    for (let k = 0; k < 5; k++) bbox(262 + k * 1.2, 0.4 + (k % 2) * 0.3, 120, 0.9, 0.8, 5, 0x8d6e4a);       // штабели
    // подиум (стилобат)
    const stoneC = cvx(128, 128, (g, w, h) => { g.fillStyle = '#d8ccb2'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,100,70,.35)'; for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * 16; x < w; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); } });
    const stoneM = new THREE.MeshStandardMaterial({ map: txx(stoneC, 6, 2), roughness: 0.75 });
    mesh(new THREE.BoxGeometry(32, 10, 32), stoneM, tx, 5, tz);
    // ствол башни: сужается кверху, каменные «рёбра» по углам (как у вайнахских башен), между ними стекло с узкими окнами-бойницами
    const facC = (glow) => cvx(128, 256, (g, w, h) => {
      g.fillStyle = glow ? '#000' : '#2c4a63'; g.fillRect(0, 0, w, h);
      g.fillStyle = glow ? '#ffd8a0' : '#6d9cc2'; for (let y = 4; y < h; y += 16) for (let x = 6; x < w; x += 14) if ((x + y) % 3) g.fillRect(x, y, 6, 10);
      if (!glow) { g.fillStyle = '#d8ccb2'; g.fillRect(0, 0, 10, h); g.fillRect(w - 10, 0, 10, h); g.fillRect(w / 2 - 4, 0, 8, h); }
    });
    const towM = new THREE.MeshStandardMaterial({ map: txx(facC(false), 4, 6), emissiveMap: txx(facC(true), 4, 6, false), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.2, metalness: 0.4 });
    nightMats.push([towM, 0.7]);
    const RB = B * Math.SQRT2, RT1 = RB * 0.82, RT2 = RB * 0.72;
    mesh(new THREE.CylinderGeometry(RT1, RB, H1 - 10, 4, 1, true), towM, tx, 10 + (H1 - 10) / 2, tz).rotation.y = Math.PI / 4;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { yield;   // угловые каменные пилоны (сужаются)
      const p = mesh(new THREE.CylinderGeometry(1.4, 2.2, H1 - 10, 4), stoneM, tx + a * (B - 1.2) * 0.92, 10 + (H1 - 10) / 2, tz + b * (B - 1.2) * 0.92); p.rotation.y = Math.PI / 4;
      p.rotation.z = -a * 0.035; p.rotation.x = b * 0.035;
    }
    // выше — бетонное ядро и голые перекрытия с колоннами (стройка), зелёная сетка на верхних этажах
    const concM = new THREE.MeshStandardMaterial({ color: 0x9a9893, roughness: 0.95 });
    mesh(new THREE.BoxGeometry(11, H2 - H1 + 4, 11), concM, tx, H1 + (H2 - H1) / 2, tz);
    for (let y = H1; y <= H2 - 6; y += 4.2) { yield;
      const k = (y - H1) / (H2 - H1), hw = (B * 0.82 - k * 2.5);
      mesh(new THREE.BoxGeometry(hw * 2, 0.4, hw * 2), concM, tx, y, tz);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) bbox(tx + a * (hw - 0.4), y + 2.1, tz + b * (hw - 0.4), 0.6, 4.2, 0.6, 0x9a9893);
    }
    const netM = new THREE.MeshStandardMaterial({ color: 0x3f7a4a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 1, depthWrite: false });
    { const hw = B * 0.82 - 1.8; for (const [a, b, r] of [[0, -1, 0], [0, 1, 0], [-1, 0, 1], [1, 0, 1]]) { yield; const n = mesh(new THREE.PlaneGeometry(hw * 2 + 0.6, 12), netM, tx + a * (hw + 0.3), H2 - 16, tz + b * (hw + 0.3)); n.rotation.y = r ? Math.PI / 2 : 0; n.castShadow = false; } }
    boxes.push([tx - 16.5, tz - 16.5, tx + 16.5, tz + 16.5]);
    // башенный кран на ядре (жёлтая решётчатая мачта, стрела, противовес, кабина) и второй — с земли
    const latC = cvx(32, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#f0b21a'; g.lineWidth = 3; g.strokeRect(1.5, 0, w - 3, h); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h / 2); g.lineTo(0, h); g.stroke(); });
    const latM = new THREE.MeshStandardMaterial({ map: txx(latC, 1, 8), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 });
    const crane = (cx, cz, y0, mastH, jibL, rot) => {
      const g = new THREE.Group(); g.position.set(cx, y0, cz); group.add(g);
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
      const lat = (len) => { const t = latM.clone(); t.map = latM.map.clone(); t.map.repeat.set(1, len / 2.5); t.map.needsUpdate = true; return t; };
      add(new THREE.BoxGeometry(2, mastH, 2), lat(mastH), 0, mastH / 2, 0);
      const top = new THREE.Group(); top.position.y = mastH; top.rotation.y = rot; g.add(top);
      const ad = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; top.add(m); return m; };
      ad(new THREE.BoxGeometry(jibL, 1.6, 1.6), lat(jibL), jibL / 2, 1.2, 0).material.map.repeat.set(jibL / 2.5, 1);
      ad(new THREE.BoxGeometry(14, 1.4, 1.4), lat(14), -7, 1.2, 0);
      ad(new THREE.BoxGeometry(3, 2.5, 2.4), concM, -12.5, 0.4, 0);                                                     // противовес
      ad(new THREE.BoxGeometry(2.2, 2, 2), new THREE.MeshStandardMaterial({ color: 0xf0b21a, roughness: 0.5 }), 1.4, -0.6, 1.6);   // кабина
      ad(new THREE.ConeGeometry(1.3, 5, 4), lat(5), 0, 4.4, 0);
      ad(new THREE.CylinderGeometry(0.04, 0.04, 22, 4), new THREE.MeshStandardMaterial({ color: 0x222222 }), jibL * 0.7, -10, 0);   // трос с крюком
      ad(new THREE.BoxGeometry(0.7, 0.9, 0.7), new THREE.MeshStandardMaterial({ color: 0xd23a3a }), jibL * 0.7, -21.2, 0);
      for (const [x, y] of [[0, 7], [jibL, 1.6], [-14, 1.6]]) ad(new THREE.SphereGeometry(0.35, 8, 6), redLightM, x, y, 0);  // заградогни
      animTick.push((t) => { top.rotation.y = rot + Math.sin(t * 0.05 + cx) * 0.6; });
      return g;
    };
    crane(tx, tz, H2 + 2, 26, 46, 0.6);
    crane(286, 108, 0, 92, 40, 2.4); circles.push([286, 108, 1.6]);
    // красные огни на верху ядра
    for (const [a, b] of [[-1, -1], [1, 1]]) mesh(new THREE.SphereGeometry(0.5, 8, 6), redLightM, tx + a * 5.5, H2 + 2.4, tz + b * 5.5).castShadow = false;
    extraCrowd.push({ x: 251, z: 70, kind: 'film', tx, tz: 84, women: 0.3 }, { x: 251.5, z: 72, kind: 'stand', tx, tz: 84 });
  }
  yield;
  // ---- Цветочный парк на набережной Сунжи: клумбы-узоры, арки-перголы, фонтан, колесо обозрения ----
  {
    const z0 = -250, z1 = -128;
    rect(blvdT, 255, z0, 290, z1);
    const FL = [0xd23a4a, 0xf2c94c, 0xb44fd0, 0xff7a2a, 0xffffff, 0xe85a9a, 0x5aa0e8];
    for (let z = z0 + 6; z < z1 - 4; z += 7) for (let k = 0; k < 3; k++) { yield;     // клумбы: волнистые полосы разных цветов
      const c = FL[(Math.floor(z / 7) + k) % FL.length], x = 259 + k * 4 + Math.sin(z * 0.15) * 1.2;
      bbox(x, 0.18, z, 2.6, 0.36, 5, c); bbox(x, 0.08, z, 3, 0.16, 5.4, 0x3f6b2a);
    }
    for (let z = z0 + 10; z < z1; z += 22) { yield;                                   // арки-перголы над дорожкой
      for (const x of [271.5, 276.5]) bbox(x, 1.6, z, 0.25, 3.2, 0.25, 0xe8e2d4);
      bbox(274, 3.3, z, 5.6, 0.3, 0.6, 0xe8e2d4); bbox(274, 3.55, z, 5.0, 0.25, 1.2, 0x4f8a3a);
      extraCrowd.push({ x: 274 + (rnd() - 0.5), z: z + 2.5, kind: rnd() < 0.5 ? 'film' : 'stand', tx: 262, tz: z, women: 0.55, kids: 0.15 });
    }
    bigFount.push([280, -150]); circles.push([280, -150, 6.5]);
    extraCrowd.push({ x: 280, z: -150, kind: 'run', cx: 280, cz: -150, r: 7.5, a0: 0, dirc: 1 });
    // колесо обозрения: две опоры-«А», обод с огнями, спицы, 16 кабинок (всегда висят ровно)
    const wx = 280, wz = -205, R = 22, AY = R + 4;
    const steel = new THREE.MeshStandardMaterial({ color: 0xe8ecef, roughness: 0.35, metalness: 0.6 });
    for (const sx of [-2.4, 2.4]) for (const sz of [-1, 1]) { yield;
      const leg = mesh(new THREE.CylinderGeometry(0.45, 0.6, Math.hypot(AY, 11), 8), steel, wx + sx, AY / 2, wz + sz * 5.5); leg.rotation.x = -sz * Math.atan2(11, AY);
      circles.push([wx + sx, wz + sz * 11, 0.8]);
    }
    const wheel = new THREE.Group(); wheel.position.set(wx, AY, wz); group.add(wheel);
    const rimM = new THREE.MeshStandardMaterial({ color: 0xe8ecef, roughness: 0.3, metalness: 0.6, emissive: 0xff4fb0, emissiveIntensity: 0 });
    nightMats.push([rimM, 1.2]);
    for (const sx of [-1.2, 1.2]) { yield; const r = new THREE.Mesh(new THREE.TorusGeometry(R, 0.3, 6, 64), rimM); r.rotation.y = Math.PI / 2; r.position.x = sx; wheel.add(r); }
    { const r = new THREE.Mesh(new THREE.TorusGeometry(R * 0.35, 0.25, 6, 32), steel); r.rotation.y = Math.PI / 2; wheel.add(r); }
    for (let k = 0; k < 16; k++) { yield; const sp = new THREE.Mesh(new THREE.BoxGeometry(0.2, R, 0.2), steel); const a = k / 16 * Math.PI * 2; sp.position.set(0, Math.cos(a) * R / 2, Math.sin(a) * R / 2); sp.rotation.x = a; wheel.add(sp); }
    mesh(new THREE.CylinderGeometry(1.1, 1.1, 6, 12), steel, wx, AY, wz).rotation.z = Math.PI / 2;
    const cabC = [0xd23a3a, 0x2a6fd0, 0xf0b21a, 0x23a35a];
    const cabs = [];
    for (let k = 0; k < 16; k++) { yield;
      const c = new THREE.Group(); group.add(c);
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 2.2), new THREE.MeshStandardMaterial({ color: cabC[k % 4], roughness: 0.4 })); body.position.y = -1.6; body.castShadow = true; c.add(body);
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.8, 2.25), new THREE.MeshStandardMaterial({ color: 0x9fd0f0, roughness: 0.1, emissive: 0xffe0a0, emissiveIntensity: 0 })); win.position.y = -1.3; c.add(win);
      nightMats.push([win.material, 0.8]);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.6, 4), new THREE.MeshStandardMaterial({ color: 0xffffff })); roof.rotation.y = Math.PI / 4; roof.position.y = -0.4; c.add(roof);
      cabs.push(c);
    }
    animTick.push((t) => {
      const a0 = t * 0.045; wheel.rotation.x = a0;
      cabs.forEach((c, k) => { const a = a0 + k / 16 * Math.PI * 2; c.position.set(wx, AY + Math.cos(a) * R, wz + Math.sin(a) * R); });
    });
    // касса, скамейки, люди в очереди
    bbox(268, 1.3, -232, 3, 2.6, 2.4, 0xf1ede4); bbox(268, 2.75, -232, 3.6, 0.25, 3, 0xe85a9a);
    for (let k = 0; k < 4; k++) extraCrowd.push({ x: 270.5 + k * 0.8, z: -229.5, kind: 'stand', tx: 268, tz: -232, women: 0.5, kids: 0.3 });
    for (const z of [-170, -240]) { yield; bbox(286, 0.45, z, 0.55, 0.1, 2.2, 0x7a5434); extraCrowd.push({ x: 286.05, z: z - 0.5, kind: 'sit', h: -Math.PI / 2, women: 0.5 }); }
  }
  yield;
  // ---- стадион «Ахмат-Арена»: овал, белый фасад из вертикальных рёбер (ночью — зелёная подсветка), кольцо крыши, трибуны, поле ----
  {
    const sx = 76, sz = 220, A = 50, Bz = 57, H = 24;   // за «Грозный-Сити», между пр. Кадырова и улицей x=140; длинная ось — север-юг
    rect(plaza, 20, 160, 132, 280);
    const finC = (glow) => cvx(64, 128, (g, w, h) => { g.fillStyle = glow ? '#000' : '#2b3138'; g.fillRect(0, 0, w, h); g.fillStyle = glow ? '#38e07a' : '#f3f4f2'; g.fillRect(4, 0, 22, h); g.fillRect(36, 0, 22, h); if (!glow) { g.fillStyle = '#1d6b3a'; g.fillRect(0, 100, w, 6); } });
    const facM = new THREE.MeshStandardMaterial({ map: txx(finC(false), 64, 1), emissiveMap: txx(finC(true), 64, 1, false), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.5, side: THREE.DoubleSide });
    nightMats.push([facM, 0.55]);
    const ell = (geo, mat, y) => { const m = mesh(geo, mat, sx, y, sz); m.scale.set(A, 1, Bz); return m; };
    ell(new THREE.CylinderGeometry(1, 1.04, H, 96, 1, true, Math.PI + 0.11, Math.PI * 2 - 0.22), facM, H / 2);   // на юге — проём тоннеля
    // крыша: белое кольцо-козырёк над трибунами
    const roofM = new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.4, side: THREE.DoubleSide });
    { const rg = new THREE.RingGeometry(0.66, 1.03, 96, 1); rg.rotateX(-Math.PI / 2); const r = mesh(rg, roofM, sx, H + 0.2, sz); r.scale.set(A, 1, Bz); }
    ell(new THREE.CylinderGeometry(0.66, 0.66, 1.4, 96, 1, true), roofM, H - 0.5);
    // трибуны: наклонная воронка с рядами кресел (зелёные с белой надписью-полосой)
    // трибуны: наклонная воронка; на креслах нарисована толпа (на всю трибуну, а не только живые болельщики) —
    // ряды людей в зелёном/белом, шарфы, флажки, и иногда «персонажи»: волк-талисман, барабанщик, парень в папахе, ребёнок на плечах, растяжка
    const seatC = cvx(512, 512, (g, w, h) => {
      g.translate(w, 0); g.scale(-1, 1);   // трибуну видим изнутри — зеркалим, чтобы надписи читались
      const RH = 16, rows = h / RH;
      for (let r = 0; r < rows; r++) { g.fillStyle = r % 2 ? '#1f7a43' : '#166235'; g.fillRect(0, r * RH, w, RH); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, r * RH + RH - 2, w, 2); }
      g.fillStyle = '#2b3138'; for (const x of [0, 170, 340]) g.fillRect(x, 0, 8, h);   // лестницы-проходы
      const skin = ['#e0b896', '#c99a76', '#b07e5a', '#ecc7a5'], shirt = ['#1f8a43', '#ffffff', '#1f8a43', '#ffffff', '#20262c', '#c8302c', '#3a6fb0', '#f2c94c', '#2f2f2f'];
      const pk = (a) => a[Math.floor(rnd() * a.length)];
      const busy = new Set();
      // персонажи (крупнее, на 2–3 ряда)
      const chars = [
        (x, y) => { g.fillStyle = '#7d8790'; g.fillRect(x - 9, y - 6, 18, 22); g.beginPath(); g.arc(x, y - 12, 10, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 9, y - 18); g.lineTo(x - 5, y - 30); g.lineTo(x - 1, y - 20); g.moveTo(x + 9, y - 18); g.lineTo(x + 5, y - 30); g.lineTo(x + 1, y - 20); g.fill();
                    g.fillStyle = '#e6e6e6'; g.beginPath(); g.ellipse(x, y - 8, 5, 4, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.fillRect(x - 5, y - 15, 3, 3); g.fillRect(x + 2, y - 15, 3, 3); g.fillRect(x - 1, y - 10, 3, 2);
                    g.fillStyle = '#1f8a43'; g.fillRect(x - 9, y + 2, 18, 5); },                                                     // волк-талисман
        (x, y) => { g.fillStyle = pk(skin); g.beginPath(); g.arc(x, y - 10, 5, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.fillRect(x - 6, y - 5, 12, 14);
                    g.fillStyle = '#c8302c'; g.beginPath(); g.ellipse(x, y + 10, 10, 6, 0, 0, 7); g.fill(); g.fillStyle = '#f2c94c'; g.fillRect(x - 10, y + 9, 20, 2); g.strokeStyle = '#3a2a1a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 6, y - 3); g.lineTo(x - 3, y + 6); g.moveTo(x + 6, y - 3); g.lineTo(x + 3, y + 6); g.stroke(); },   // барабанщик
        (x, y) => { g.fillStyle = pk(skin); g.beginPath(); g.arc(x, y - 7, 5, 0, 7); g.fill(); g.fillStyle = '#e6e2da'; g.fillRect(x - 6, y - 17, 12, 7); g.fillStyle = '#20262c'; g.fillRect(x - 7, y - 2, 14, 12); g.fillStyle = '#d8d6d0'; g.fillRect(x - 4, y - 4, 8, 3); },   // в папахе
        (x, y) => { g.fillStyle = pk(skin); g.beginPath(); g.arc(x, y - 2, 5, 0, 7); g.fill(); g.fillStyle = pk(shirt); g.fillRect(x - 7, y + 3, 14, 10); g.fillStyle = pk(skin); g.beginPath(); g.arc(x, y - 14, 4, 0, 7); g.fill(); g.fillStyle = '#f2c94c'; g.fillRect(x - 4, y - 10, 8, 6);
                    g.strokeStyle = '#ddd'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 4, y - 12); g.lineTo(x + 10, y - 26); g.stroke(); g.fillStyle = '#c8302c'; g.beginPath(); g.arc(x + 10, y - 29, 5, 0, 7); g.fill(); },   // ребёнок на плечах с шариком
        (x, y) => { g.strokeStyle = '#ddd'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 22, y + 6); g.lineTo(x - 22, y - 16); g.moveTo(x + 22, y + 6); g.lineTo(x + 22, y - 16); g.stroke();
                    g.fillStyle = '#ffffff'; g.fillRect(x - 24, y - 18, 48, 14); g.fillStyle = '#1f8a43'; g.font = 'bold 11px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('АХМАТ ♥', x, y - 7);
                    for (const dx of [-22, 22]) { g.fillStyle = pk(skin); g.beginPath(); g.arc(x + dx, y + 2, 4, 0, 7); g.fill(); g.fillStyle = pk(shirt); g.fillRect(x + dx - 5, y + 6, 10, 8); } },   // растяжка
        (x, y) => { g.fillStyle = pk(skin); g.beginPath(); g.arc(x, y - 4, 5, 0, 7); g.fill(); g.fillStyle = '#1f8a43'; g.fillRect(x - 7, y + 1, 14, 11);
                    g.strokeStyle = '#ccc'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 6, y + 2); g.lineTo(x + 6, y - 24); g.stroke(); g.fillStyle = '#1f8a43'; g.fillRect(x + 6, y - 24, 18, 7); g.fillStyle = '#fff'; g.fillRect(x + 6, y - 17, 18, 2); g.fillStyle = '#c8302c'; g.fillRect(x + 6, y - 15, 18, 4); },   // с большим флагом
        (x, y) => { g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, y - 4, 9, 10, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(x - 3, y - 7, 1.6, 0, 7); g.arc(x + 3, y - 7, 1.6, 0, 7); g.fill();
                    g.strokeStyle = '#111'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y - 3, 4, 0.2, Math.PI - 0.2); g.stroke(); g.fillStyle = '#f2c94c'; g.fillRect(x - 8, y + 5, 16, 8); },   // смайлик-маска
      ];
      for (let k = 0; k < 14; k++) {
        const r = 2 + Math.floor(rnd() * (rows - 3)), x = 24 + Math.floor(rnd() * (w - 48)), key = r * 100 + Math.floor(x / 40);
        if (busy.has(key) || busy.has(key - 100) || busy.has(key + 100)) continue; busy.add(key);
        chars[k % chars.length](x, r * RH + 8);
      }
      // обычные болельщики: голова + плечи, иногда руки вверх или шарф
      for (let r = 0; r < rows; r++) for (let x = 14; x < w - 6; x += 9 + rnd() * 3) {
        if (rnd() < 0.18 || busy.has(r * 100 + Math.floor(x / 40)) || [0, 170, 340].some((q) => x > q - 6 && x < q + 14)) continue;
        const y = r * RH + RH - 3, c = pk(shirt);
        g.fillStyle = c; g.fillRect(x - 4, y - 6, 8, 6);
        g.fillStyle = pk(skin); g.beginPath(); g.arc(x, y - 9, 3, 0, 7); g.fill();
        if (rnd() < 0.35) { g.fillStyle = rnd() < 0.5 ? '#222' : '#5a3a22'; g.fillRect(x - 3, y - 13, 6, 2.5); }
        if (rnd() < 0.12) { g.fillStyle = pk(skin); g.fillRect(x - 5, y - 15, 1.5, 7); g.fillRect(x + 3.5, y - 15, 1.5, 7); }
        else if (rnd() < 0.1) { g.fillStyle = '#1f8a43'; g.fillRect(x - 6, y - 16, 12, 3); g.fillStyle = '#fff'; g.fillRect(x - 2, y - 16, 4, 3); }
      }
    });
    const seatM = new THREE.MeshStandardMaterial({ map: txx(seatC, 14, 1), roughness: 0.85, side: THREE.DoubleSide });
    seatM.userData.snowMul = 0;   // нарисованная толпа на трибунах не заметается снегом
    ell(new THREE.CylinderGeometry(0.98, 0.64, H - 2.4, 96, 1, true, Math.PI + 0.13, Math.PI * 2 - 0.26), seatM, 0.6 + (H - 2.4) / 2);
    // поле с разметкой
    const pitchC = cvx(512, 340, (g, w, h) => {
      for (let x = 0; x < w; x += 32) { g.fillStyle = (x / 32) % 2 ? '#3f8a3a' : '#4a9a43'; g.fillRect(x, 0, 32, h); }
      g.strokeStyle = '#f2f2f2'; g.lineWidth = 3; g.strokeRect(14, 14, w - 28, h - 28); g.beginPath(); g.moveTo(w / 2, 14); g.lineTo(w / 2, h - 14); g.stroke();
      g.beginPath(); g.arc(w / 2, h / 2, 42, 0, Math.PI * 2); g.stroke();
      g.strokeRect(14, h / 2 - 80, 74, 160); g.strokeRect(w - 88, h / 2 - 80, 74, 160); g.strokeRect(14, h / 2 - 36, 26, 72); g.strokeRect(w - 40, h / 2 - 36, 26, 72);
    });
    { const pg = new THREE.PlaneGeometry(Bz * 1.2, A * 1.2); pg.rotateX(-Math.PI / 2); pg.rotateY(Math.PI / 2); mesh(pg, new THREE.MeshStandardMaterial({ map: txx(pitchC, 1, 1), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), sx, 0.05, sz).castShadow = false; }   // в уровень с землёй — по полю едем, а не тонем
    for (const sd of [-1, 1]) { yield; mesh(new THREE.BoxGeometry(7.3, 2.4, 0.15), new THREE.MeshStandardMaterial({ color: 0xffffff }), sx, 1.2, sz + sd * Bz * 0.56); }   // ворота
    // прожекторы по кругу на крыше (ночью светят)
    const flM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 0 }); nightMats.push([flM, 3]);
    for (let k = 0; k < 12; k++) { yield; const a = k / 12 * Math.PI * 2; mesh(new THREE.BoxGeometry(4, 1.2, 0.5), flM, sx + Math.cos(a) * A * 0.7, H + 0.6, sz + Math.sin(a) * Bz * 0.7).rotation.y = -a + Math.PI / 2; }
    // вывеска «АХМАТ АРЕНА» на южном фасаде, входы
    const sgC = cvx(1024, 160, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.font = 'bold 120px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('АХМАТ АРЕНА', w / 2, h / 2 + 6); });
    const sgM = new THREE.MeshStandardMaterial({ map: txx(sgC, 1, 1), emissiveMap: txx(sgC, 1, 1, false), emissive: 0x9fffbf, emissiveIntensity: 0.2, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
    nightMats.push([sgM, 1.6]);
    { const s1 = mesh(new THREE.PlaneGeometry(34, 5.3), sgM, sx, H - 4.5, sz - Bz * 1.045); s1.rotation.y = Math.PI; s1.castShadow = false; }
    for (const dx of [-30, 30]) { yield; bbox(sx + dx, 2.2, sz - Bz * Math.sqrt(1 - (dx / A) ** 2) - 1.2, 8, 4.4, 2.4, 0x2b3138); bbox(sx + dx, 4.6, sz - Bz * Math.sqrt(1 - (dx / A) ** 2) - 1.6, 9, 0.4, 3.4, 0xf4f4f1); }
    // столкновения: овал полосами
    // два больших портрета на южном фасаде по сторонам от тоннеля — условные (силуэты, без сходства с реальными людьми):
    // слева — пожилой мужчина в папахе с бородой, справа — мужчина в костюме с галстуком; рамы с золотым кантом, ночью подсвечены
    const portrait = (hat) => cvx(256, 320, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2f6f4a'); gr.addColorStop(1, '#173a27'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d9b45a'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#20262c'; g.beginPath(); g.ellipse(w / 2, h * 0.98, w * 0.42, h * 0.3, 0, Math.PI, 0); g.fill();                    // плечи, пиджак
      g.fillStyle = '#cfa889'; g.beginPath(); g.ellipse(w / 2, h * 0.46, w * 0.17, h * 0.15, 0, 0, Math.PI * 2); g.fill();             // лицо
      g.fillRect(w / 2 - 18, h * 0.56, 36, 40);                                                                                        // шея
      if (hat) {
        g.fillStyle = '#e6e2da'; g.fillRect(w / 2 - 48, h * 0.2, 96, 62); g.fillStyle = 'rgba(0,0,0,.12)'; for (let x = w / 2 - 46; x < w / 2 + 46; x += 6) g.fillRect(x, h * 0.2, 2, 62);   // папаха
        g.fillStyle = '#d8d6d0'; g.beginPath(); g.ellipse(w / 2, h * 0.58, w * 0.15, h * 0.08, 0, 0, Math.PI); g.fill();                    // седая борода
      } else {
        g.fillStyle = '#3a3a3a'; g.beginPath(); g.ellipse(w / 2, h * 0.36, w * 0.17, h * 0.07, 0, Math.PI, 0); g.fill();                    // волосы
        g.fillStyle = '#f2f2f2'; g.beginPath(); g.moveTo(w / 2 - 30, h * 0.68); g.lineTo(w / 2 + 30, h * 0.68); g.lineTo(w / 2, h * 0.82); g.fill();   // рубашка
        g.fillStyle = '#6b1e2a'; g.fillRect(w / 2 - 6, h * 0.69, 12, h * 0.16);                                                          // галстук
      }
    });
    for (const [ang, hat] of [[-0.42, true], [0.42, false]]) { yield;
      const pm = new THREE.MeshStandardMaterial({ map: txx(portrait(hat), 1, 1), emissiveMap: txx(portrait(hat), 1, 1, false), emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.6 });
      nightMats.push([pm, 0.55]);
      const a = Math.PI * 1.5 + ang, px = sx + Math.cos(a) * A * 1.065, pz = sz + Math.sin(a) * Bz * 1.065;
      const nrm = Math.atan2(Math.cos(a) / A, Math.sin(a) / Bz);   // нормаль эллипса наружу
      const pl = mesh(new THREE.PlaneGeometry(15, 18.75), pm, px, 12.5, pz); pl.rotation.y = nrm; pl.castShadow = false;
    }
    // флаги у входа (зелёный · белый · красный), табло на северной трибуне, кассы
    const flagC = cvx(96, 64, (g) => { g.fillStyle = '#1f8a43'; g.fillRect(0, 0, 96, 40); g.fillStyle = '#ffffff'; g.fillRect(0, 40, 96, 6); g.fillStyle = '#c8302c'; g.fillRect(0, 46, 96, 18); g.fillStyle = '#d9b45a'; g.fillRect(0, 0, 14, 64); });
    const flagM = new THREE.MeshStandardMaterial({ map: txx(flagC, 1, 1), side: THREE.DoubleSide, roughness: 0.8 });
    for (let k = 0; k < 6; k++) { yield;
      const fx = sx - 30 + k * 12, fz = sz - Bz * 1.04 * Math.sqrt(Math.max(0, 1 - ((fx - sx) / (A * 1.04)) ** 2)) - 9;
      if (Math.abs(fx - sx) < 8) continue;
      bbox(fx, 5, fz, 0.18, 10, 0.18, 0xd9d9d9); circles.push([fx, fz, 0.3]);
      const fl = mesh(new THREE.PlaneGeometry(3.2, 2.1), flagM, fx + 1.6, 8.9, fz); fl.castShadow = false;
      animTick.push((t) => { fl.rotation.y = Math.sin(t * 2.3 + k) * 0.35; fl.position.x = fx + 1.6 * Math.cos(fl.rotation.y); fl.position.z = fz - 1.6 * Math.sin(fl.rotation.y); });
    }
    const scC = cvx(512, 192, (g, w, h) => { g.fillStyle = '#05080a'; g.fillRect(0, 0, w, h); g.fillStyle = '#38e07a'; g.font = 'bold 64px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('АХМАТ  2 : 0  ГОСТИ', w / 2, 86); g.fillStyle = '#ffd36a'; g.font = 'bold 44px Arial, sans-serif'; g.fillText("67'", w / 2, 160); });
    const scM = new THREE.MeshStandardMaterial({ map: txx(scC, 1, 1), emissiveMap: txx(scC, 1, 1, false), emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.4 });
    nightMats.push([scM, 1.2]);
    { const sb = mesh(new THREE.BoxGeometry(16, 6.4, 0.6), new THREE.MeshStandardMaterial({ color: 0x15181c }), sx, H - 2, sz + Bz * 0.9); sb.castShadow = false;
      const sp = mesh(new THREE.PlaneGeometry(15, 5.6), scM, sx, H - 2, sz + Bz * 0.9 - 0.32); sp.rotation.y = Math.PI; sp.castShadow = false; }
    for (const dx of [-38, 38]) { yield; const bz = sz - Bz * 1.04 * Math.sqrt(Math.max(0, 1 - (dx / (A * 1.04)) ** 2)) - 3; bbox(sx + dx, 1.3, bz, 3.2, 2.6, 2.2, 0xf1ede4); bbox(sx + dx, 2.75, bz, 3.8, 0.25, 2.8, 0x1f8a43); boxes.push([sx + dx - 1.7, bz - 1.2, sx + dx + 1.7, bz + 1.2]); }
    // столкновения: кольцо (трибуны + фасад) кусками по 3°, на юге — проезд в тоннель; поле внутри — для дрифта
    for (let a = 0; a < Math.PI * 2 - 1e-6; a += Math.PI / 60) { yield;
      const am = a + Math.PI / 120, dg = Math.atan2(Math.sin(am - Math.PI * 1.5), Math.cos(am - Math.PI * 1.5));   // −z (юг) — угол 3π/2 в (cos, sin)
      if (Math.abs(dg) < 0.13) continue;
      const pts = []; for (const aa of [a, a + Math.PI / 60]) for (const rr of [0.66, 1.05]) pts.push([sx + Math.cos(aa) * A * rr, sz + Math.sin(aa) * Bz * rr]);
      boxes.push([Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))]);
    }
    // тоннель: стены, потолок, тёмная внутренность, подсветка
    { const tz0 = sz - Bz * 1.06, tz1 = sz - Bz * 0.62, tl = tz1 - tz0, tw = 11, tm = (tz0 + tz1) / 2, dark = new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.9, side: THREE.DoubleSide });
      for (const sd of [-1, 1]) { yield; mesh(new THREE.BoxGeometry(1.2, 6.5, tl), facM, sx + sd * (tw / 2 + 0.6), 3.25, tm); boxes.push([sx + sd * (tw / 2 + 0.6) - 0.6, tz0, sx + sd * (tw / 2 + 0.6) + 0.6, tz1]); }
      mesh(new THREE.BoxGeometry(tw + 2.4, 1.2, tl), dark, sx, 7.1, tm);
      for (let z = tz0 + 2; z < tz1; z += 4) bbox(sx, 6.4, z, 3, 0.12, 0.4, 0xfff4d8);
      rect(road, sx - tw / 2, tz0 - 12, sx + tw / 2, tz1 + 2);      // асфальт к тоннелю
      arena = { x: sx, z: sz, a: A * 0.62, b: Bz * 0.62 }; }
    // болельщики на трибунах (в зелёном и белом): сидят; когда дрифтишь на поле — встают и хлопают
    for (const rr of [0.68, 0.725, 0.77, 0.815, 0.86, 0.905]) { yield;   // 6 рядов, почти без пустых мест
      const y = 0.6 + (rr - 0.64) / 0.34 * (H - 2.4), n = Math.round((lowSpec ? 36 : 52) * rr);
      for (let k = 0; k < n; k++) { yield;
        const a = (k + 0.5) / n * Math.PI * 2 + rr * 3; if (Math.abs(Math.atan2(Math.sin(a - Math.PI * 1.5), Math.cos(a - Math.PI * 1.5))) < 0.25 || rnd() < 0.1) continue;
        const x = sx + Math.cos(a) * A * rr, z = sz + Math.sin(a) * Bz * rr;
        extraCrowd.push({ x, z, y, kind: 'fan', h: Math.atan2(sx - x, sz - z), fanCol: rnd() < 0.65 ? 0x1f8a43 : 0xf2f2f2, women: 0.15, kids: 0.1 });
      }
    }
    // болельщики у входов, стоянка
    if (false) for (const dx of [-28, 28]) { yield; const ez = sz - Bz * Math.sqrt(1 - (dx / A) ** 2) - 7; for (let k = 0; k < 5; k++) extraCrowd.push({ x: sx + dx + (k - 2) * 1.1, z: ez - (k % 2), kind: k % 2 ? 'talk' : 'stand', tx: sx + dx, tz: ez + 4, women: 0.15, kids: 0.2 }); }
  }
  yield;

  // ---------------- зелень ----------------
  const trees = [], btrees = [], bushes = [];
  yield;
  const nearX = (r, t, pad) => roads.some((o) => o.ns !== r.ns && Math.abs(t - o.c) < o.h + o.walk + pad && r.c > o.a && r.c < o.b);
  yield;
  const inRiver = (x) => x > RIV0 - 10 && x < RIV1 + 10;
  yield;
  // проспект Кадырова: деревья за тротуаром и живая изгородь между ними
  roads.filter((r) => r.wide).forEach((r) => {
    for (let t = r.a + 6; t < r.b; t += 14) for (const s of [-1, 1]) {
      const o = r.h + r.walk + 1.5, [x, z] = r.ns ? [r.c + s * o, t] : [t, r.c + s * o];
      if (!nearX(r, t, 2) && freeAt(x, z, 1.2)) trees.push([x, z]);
      const o2 = r.h + r.walk + 0.6, [hx, hz] = r.ns ? [r.c + s * o2, t + 7] : [t + 7, r.c + s * o2];
      if (!nearX(r, t + 7, 3) && freeAt(hx, hz, 0.5) && !(r.ns ? false : inRiver(hx))) bushes.push([hx, hz, r.ns ? 0.5 : 2.6, r.ns ? 2.6 : 0.5, 0.9]);
    }
  });
  yield;
  // бульвар на проспекте Путина: два ряда деревьев (ночью в гирляндах), фонтаны посередине отрезков
  const fountains = [];
  yield;
  roads.filter((r) => r.blvd).forEach((r) => {
    for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 1)) {
      for (let t = t0 + 5; t < t1 - 4; t += 9) for (const s of [-1, 1]) if (!inRiver(t)) btrees.push([t, r.c + s * (r.blvd - 2)]);
      const mid = (t0 + t1) / 2;
      if (t1 - t0 > 60 && !inRiver(mid)) { fountains.push([mid, r.c]); circles.push([mid, r.c, 4]); }
    }
  });
  yield;
  // улицы: деревья в лунках на тротуаре — между фонарями
  roads.filter((r) => !r.wide).forEach((r) => {
    for (const s of [-1, 1]) for (let t = r.a + (s > 0 ? 21 : 8); t < r.b - 3; t += 26) {
      if (nearX(r, t, 3)) continue;
      const off = r.h + r.walk - 0.8, x = r.ns ? r.c + s * off : t, z = r.ns ? t : r.c + s * off;
      if (!inRiver(x)) trees.push([x, z]);
    }
  });
  yield;
  // дворы: деревья и кусты внутри кварталов
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) { yield;
    const x0 = xs[i][0] + xs[i][1] + 16, x1 = xs[i + 1][0] - xs[i + 1][1] - 16, z0 = zs[j][0] + zs[j][1] + 16, z1 = zs[j + 1][0] - zs[j + 1][1] - 16;
    if (x1 - x0 < 10 || z1 - z0 < 10) continue;
    const n = Math.min(40, (x1 - x0) * (z1 - z0) / 420);
    for (let k = 0; k < n; k++) { yield;
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (noBuild.some(([a, b, c, d]) => x > a && x < c && z > b && z < d)) continue;
      if (rnd() < 0.6) { if (freeAt(x, z, 2)) trees.push([x, z]); }
      else if (freeAt(x, z, 1.2)) { const sb = 0.8 + rnd() * 0.9; bushes.push([x, z, sb, sb, 0.7 + rnd() * 0.5, 1]); }
    }
  }
  yield;
  yardTrees.forEach((p) => trees.push(p));
  yield;
  {   // у въезда на арену и на её площади деревьев нет (стояли прямо у тоннеля)
    const inArena = ([x, z]) => x > 14 && x < 138 && z > 138 && z < 286;
    for (const L of [trees, btrees, bushes]) for (let i = L.length - 1; i >= 0; i--) if (inArena(L[i])) L.splice(i, 1);
  }
  yield;
  distTrees.forEach((p) => btrees.push(p));
  yield; bigFount.forEach((p) => fountains.push(p));
  yield;
  parkRects.forEach(([x0, z0, x1, z1]) => { for (let k = 0; k < (x1 - x0) * (z1 - z0) / 220; k++) { const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0); if (freeAt(x, z, 1.5)) trees.push([x, z]); } });
  yield;
  const trunkG = new THREE.CylinderGeometry(0.12, 0.18, 2.4, 6);
  yield; trunkG.translate(0, 1.2, 0);
  yield;
  const crownG = new THREE.IcosahedronGeometry(1.7, lowSpec ? 0 : 1);
  yield; crownG.translate(0, 3.6, 0);
  yield;
  const tI = trees.map(([x, z]) => { const s = 0.8 + rnd() * 0.6; circles.push([x, z, 0.35 * s]); return { x, z, m: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)), c: new THREE.Color().setHSL(0.22 + rnd() * 0.08, 0.45, 0.24 + rnd() * 0.1) }; });
  yield;
  const bI = btrees.map(([x, z]) => { const s = 0.9 + rnd() * 0.25; circles.push([x, z, 0.3]); return { x, z, m: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(s, s * 1.15, s)), c: new THREE.Color().setHSL(0.24 + rnd() * 0.05, 0.5, 0.26 + rnd() * 0.06) }; });
  yield;
  // деревья: список для настоящих моделей; пока модели не загрузились (медленный интернет) — простые,
  // как только загрузятся — подменяем прямо на ходу
  let forest = null;
  yield;
  const treeGrp = new THREE.Group();
  yield; group.add(treeGrp);
  yield;
  {

    // настоящие деревья: во дворах и парках — смесь пород, на бульварах — платаны и сосны
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const fi = tI.map((it) => ({ x: it.x, z: it.z, kind: pick(TREE_ROUND), s: 0.85 + rnd() * 0.3, rot: rnd() * 6.28 }))
      .concat(bI.map((it, i) => ({ x: it.x, z: it.z, kind: i % 3 === 0 ? 'pine' : 'plane', s: 0.9 + rnd() * 0.2, rot: rnd() * 6.28 })));
    var forestItems = fi;
  }
  yield;
  const growForest = () => { if (!forest && FOREST.lib) { forest = new Forest(group, forestItems, lowSpec); treeGrp.visible = false; } };
  yield;
  if (FOREST.lib) growForest();
  else {
    const trunkM = new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 1 });
    instancedChunks(treeGrp, trunkG, trunkM, tI.concat(bI), true, false, 300);
    instancedChunks(treeGrp, crownG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), tI, true, true, 330);
    const garlandM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true, emissive: 0xffc36a, emissiveIntensity: 0 });
    nightMats.push([garlandM, 0.55]);
    instancedChunks(treeGrp, crownG, garlandM, bI, true, true, 360);
  }
  yield;
  // кусты: приплюснутые шары; изгородь — вытянутые
  const bushG = new THREE.IcosahedronGeometry(0.6, lowSpec ? 0 : 1);
  yield; bushG.translate(0, 0.45, 0);
  yield;
  const buI = bushes.map(([x, z, w, d, hh]) => ({ x, z, m: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(w / 1.1, hh / 0.9, d / 1.1)), c: new THREE.Color().setHSL(0.27 + rnd() * 0.06, 0.45, 0.2 + rnd() * 0.08) }));
  yield;
  instancedChunks(group, bushG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), buI, false, true, 220);
  yield;
  // фонтаны бульвара: чаша, вода, струя
  {
    const it = fountains.map(([x, z]) => ({ x, z, m: new THREE.Matrix4().makeTranslation(x, 0, z) }));
    const bowl = new THREE.CylinderGeometry(3.8, 4, 0.7, 28); bowl.translate(0, 0.35, 0);
    const wat = new THREE.CylinderGeometry(3.4, 3.4, 0.1, 28); wat.translate(0, 0.62, 0);
    const jet = new THREE.ConeGeometry(0.7, 3.2, 12, 1, true); jet.translate(0, 2.2, 0);
    const ped = new THREE.CylinderGeometry(0.5, 0.7, 1.4, 12); ped.translate(0, 0.7, 0);
    instancedChunks(group, bowl, creamM, it, true, false, 300);
    instancedChunks(group, ped, creamM, it, true, false, 300);
    instancedChunks(group, wat, new THREE.MeshStandardMaterial({ color: 0x5f9fb3, roughness: 0.1, metalness: 0.3 }), it, false, false, 300);
    const jetM = new THREE.MeshStandardMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.55, roughness: 0.1, emissive: 0x9fd8ff, emissiveIntensity: 0, depthWrite: false });
    nightMats.push([jetM, 0.8]);
    instancedChunks(group, jet, jetM, it, false, false, 300);
  }
  yield;
  // колонны аркад
  if (cols.length) {
    const colG = new THREE.CylinderGeometry(0.28, 0.32, 4.3, 10); colG.translate(0, 2.15, 0);
    instancedChunks(group, colG, creamM, cols.map(([x, z]) => { circles.push([x, z, 0.35]); return { x, z, m: new THREE.Matrix4().makeTranslation(x, 0, z) }; }), true, false, 260);
  }
  yield;
  // бордюры: гранитный камень по краю дорог и бульвара
  {
    const P = [], I = []; let nv = 0;
    const addBox = (x0, z0, x1, z1, h) => {
      for (const y of [0, h]) for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) P.push(x, y, z);
      for (const f of [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) I.push(nv + f[0], nv + f[2], nv + f[1], nv + f[0], nv + f[3], nv + f[2]);
      nv += 8;
    };
    for (const [r, o, t0, t1, dir] of curbs) { yield;
      const out = (dir || 1) * Math.sign(o), w0 = out > 0 ? o - 0.05 : o - 0.22, w1 = w0 + 0.27;
      if (r.ns) addBox(r.c + w0, t0, r.c + w1, t1, 0.14); else addBox(t0, r.c + w0, t1, r.c + w1, 0.14);
    }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); cg.setIndex(I); cg.computeVertexNormals(); cg.computeBoundingSphere();
    const cm = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0xc9c7c0, roughness: 0.8, side: THREE.DoubleSide })); cm.receiveShadow = true; group.add(cm);
    const kg = new THREE.BoxGeometry(0.3, 0.2, 1.2); kg.translate(0, 0.1, 0);
    const Qk = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), Q0 = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);
    [0xc8302c, 0xf2f2ee].forEach((c, i) => instancedChunks(group, kg, new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }),
      kerbRW[i].map(([x, z, rot]) => ({ x, z, m: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), rot ? Qk : Q0, S1) })), false, false, 180));
  }
  yield;
  if (archI.length) { const ag = new THREE.CylinderGeometry(1, 1, 0.5, 18, 1, false, Math.PI / 2, Math.PI); ag.rotateX(Math.PI / 2); instancedChunks(group, ag, glassBlue, archI, true, false, 320); }
  yield;
  if (domeI.length) { const dg = new THREE.SphereGeometry(1.7, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2); instancedChunks(group, dg, new THREE.MeshStandardMaterial({ color: 0xd9b45a, roughness: 0.3, metalness: 0.85 }), domeI, true, false, 360); }
  yield;
  // все мелкие коробки (заборы, ворота, перила, скамейки, клумбы, машины во дворах) — одним мешем
  // ---------------- живой город: люди на местах + мелкие предметы для них ----------------
  const crowds = [];
  yield; let lezgSpot = null;
  yield;
  extraCrowd.forEach((c) => crowds.push(c));
  yield;
  const ring = (cx, cz, n, r, kind, extra = {}) => { for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * Math.PI * 2 + (extra.rot || 0); if (extra.gap && Math.abs(Math.atan2(Math.sin(a - extra.gap), Math.cos(a - extra.gap))) < 0.5) continue; crowds.push(Object.assign({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, kind, tx: cx, tz: cz, cx, cz }, extra)); } };
  yield;
  // 1) GROZNY MALL: лайкеры с задним сальто (у главного входа, к северу) и зрители с телефонами, штатив с кольцевой лампой
  {
    const lx = -29, lz = 106;
    [[-31.5, 101], [-28.5, 106], [-31.5, 111]].forEach(([x, z], i) => crowds.push({ x, z, kind: 'flip', face: Math.PI / 2, ph: i * 1.13, woman: false }));
    for (let k = 0; k < 6; k++) crowds.push({ x: -23.5 + (k % 2) * 0.9, z: lz - 6 + k * 2.3, kind: 'film', tx: lx - 2, tz: lz, women: 0.35, kids: 0.15 });
    bbox(-25.5, 0.75, lz + 7.5, 0.06, 1.5, 0.06, 0x222222); bbox(-25.5, 1.55, lz + 7.5, 0.5, 0.5, 0.05, 0xfff4d8);   // штатив + кольцевая лампа
    bbox(-25.2, 0.3, lz - 8, 0.6, 0.6, 0.4, 0x15171c);                                                                 // колонка
    // лезгинка (к югу от входа): двое танцуют по кругу, вокруг хлопают, двое снимают
    const gx = -30, gz = 60;
    crowds.push({ x: gx, z: gz, kind: 'lezg', cx: gx, cz: gz, r: 2.3, a0: 0, dirc: 1, woman: false });
    crowds.push({ x: gx, z: gz, kind: 'lezgF', cx: gx, cz: gz, r: 2.3, a0: Math.PI, dirc: 1 });
    ring(gx, gz, 14, 5.2, 'clap', { women: 0.35, kids: 0.12 });
    crowds.push({ x: gx + 6.5, z: gz - 2, kind: 'film', tx: gx, tz: gz }, { x: gx + 6.6, z: gz + 2.5, kind: 'film', tx: gx, tz: gz });
    bbox(gx + 5.7, 0.45, gz + 5, 0.7, 0.9, 0.5, 0x15171c); bbox(gx + 5.7, 0.95, gz + 5, 0.5, 0.1, 0.4, 0x2a6fd0);        // колонка с подсветкой
    lezgSpot = [gx, gz];
  }
  yield;
  // 2) «Сердце Чечни»: мужчины у ворот двора и на площади
  for (const [x, z] of [[-121, -65], [-60, -42], [-100, -88]]) ring(x, z, 4 + Math.floor(rnd() * 3), 0.7, 'talk', { women: 0, kids: 0.1 });
  yield;
  // 3) бульвар проспекта Путина: скамейки с сидящими, киоски-кафе со столиками, люди у фонтанов
  roads.filter((r) => r.blvd).forEach((r) => {
    for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 1)) {
      if (t1 - t0 < 40 || inRiver((t0 + t1) / 2)) continue;
      const a = t0 + (t1 - t0) * 0.28, b = t0 + (t1 - t0) * 0.72, m = (t0 + t1) / 2;
      for (const sd of [-1, 1]) {   // скамейки лицом к центру бульвара
        const z = r.c + sd * (r.blvd - 3.6);
        bbox(a, 0.45, z, 2.2, 0.1, 0.55, 0x7a5434); bbox(a, 0.75, z + sd * 0.3, 2.2, 0.5, 0.08, 0x7a5434); bbox(a, 0.22, z, 2.0, 0.44, 0.12, 0x2f3338);
        if (rnd() < 0.8) crowds.push({ x: a - 0.5, z: z - sd * 0.05, kind: 'sit', h: sd > 0 ? Math.PI : 0, women: 0.5 });
        if (rnd() < 0.6) crowds.push({ x: a + 0.5, z: z - sd * 0.05, kind: 'sit', h: sd > 0 ? Math.PI : 0, women: 0.5 });
      }
      // киоск-кофейня: павильон, навес, вывеска, столики со стульями
      const kc = [0xd23a3a, 0x23a35a, 0xf0b21a, 0x2a6fd0][Math.floor(rnd() * 4)];
      bbox(b, 1.3, r.c + 3.5, 3.2, 2.6, 2.4, 0xf1ede4); bbox(b, 2.75, r.c + 3.5, 3.8, 0.25, 3.2, kc); bbox(b, 3.2, r.c + 3.5 - 1.25, 2.6, 0.5, 0.08, kc);
      bbox(b, 1.2, r.c + 3.5 - 1.22, 2.4, 1.2, 0.05, 0x2a3440);
      for (const dx of [-2.6, 2.6]) {
        bbox(b + dx, 0.72, r.c - 1.2, 0.9, 0.06, 0.9, 0xeeeeee); bbox(b + dx, 0.36, r.c - 1.2, 0.08, 0.72, 0.08, 0x333333);
        bbox(b + dx, 2.2, r.c - 1.2, 2.2, 0.08, 2.2, kc); bbox(b + dx, 1.1, r.c - 1.2, 0.06, 2.2, 0.06, 0xdddddd);   // зонтик
        crowds.push({ x: b + dx - 0.75, z: r.c - 1.2, kind: 'sit', h: Math.PI / 2, women: 0.4 }, { x: b + dx + 0.75, z: r.c - 1.2, kind: 'sit', h: -Math.PI / 2, women: 0.4 });
      }
      crowds.push({ x: b + 0.6, z: r.c + 1.8, kind: 'stand', tx: b, tz: r.c + 3.5 }, { x: b - 0.4, z: r.c + 1.5, kind: 'talk', tx: b, tz: r.c + 3.5 });
      // у фонтана: компания и дети бегают
      if (fountains.some(([fx]) => Math.abs(fx - m) < 1)) { ring(m, r.c, 3, 5.6, 'talk', { rot: 0.6, women: 0.4 }); crowds.push({ x: m, z: r.c, kind: 'run', cx: m, cz: r.c, r: 6.6, a0: rnd() * 6, dirc: 1 }); }
    }
  });
  yield;
  // 4) район Путина: семьи у больших фонтанов, дети бегают, на скамейках сидят
  bigFount.forEach(([x, z]) => { ring(x, z, 5, 8.2, 'talk', { women: 0.45, kids: 0.25 }); crowds.push({ x, z, kind: 'run', cx: x, cz: z, r: 9.5, a0: 0, dirc: -1 }, { x, z, kind: 'run', cx: x, cz: z, r: 9.8, a0: 2, dirc: -1 }); });
  yield;
  // 5) «Грозный-Сити»: селфи и фото на фоне башен, компании
  for (const [x, z, tx, tz] of [[88, 32, 60, 60], [122, 34, 112, 112], [40, 90, 60, 112], [176, 92, 163, 118]]) { yield;
    crowds.push({ x, z, kind: 'film', tx, tz, women: 0.4 }, { x: x + 1.2, z: z + 0.3, kind: 'stand', tx, tz });
    ring(x + 5, z + 3, 3, 0.65, 'talk');
  }
  yield;
  // 6) «Шайба»: дети бегают на площадке, мамы на лавочке
  crowds.push({ x: 380, z: 330, kind: 'run', cx: 380, cz: 334, r: 3.5, a0: 0, dirc: 1 }, { x: 380, z: 330, kind: 'run', cx: 380, cz: 334, r: 4, a0: 3, dirc: 1 });
  yield;
  bbox(372, 0.45, 338, 2.2, 0.1, 0.55, 0x7a5434);
  yield; crowds.push({ x: 371.5, z: 338, kind: 'sit', h: Math.PI, woman: true }, { x: 372.6, z: 338, kind: 'sit', h: Math.PI, woman: true });
  yield;
  // 7) остановки на улицах: навес, скамейка, люди ждут маршрутку
  {
    let made = 0;
    for (const r of roads.filter((q) => !q.wide)) for (const o of crossers(r)) { yield;
      if (made > 16 || rnd() < 0.55) continue;
      const sd = rnd() < 0.5 ? -1 : 1, t = o.c + (o.h + o.walk + 16) * (rnd() < 0.5 ? -1 : 1), off = r.h + r.walk - 0.9;
      if (t < r.a + 10 || t > r.b - 10 || inRiver(r.ns ? r.c : t)) continue;
      const x = r.ns ? r.c + sd * off : t, z = r.ns ? t : r.c + sd * off, ry = r.ns ? Math.PI / 2 : 0;
      bbox(x, 2.4, z, 3.6, 0.12, 1.4, 0x3a5a8a, ry); for (const e of [-1.6, 1.6]) bbox(x + (r.ns ? 0 : e), 1.2, z + (r.ns ? e : 0), 0.1, 2.4, 0.1, 0x8d9093);
      bbox(x + (r.ns ? sd * 0.55 : 0), 1.3, z + (r.ns ? 0 : sd * 0.55), r.ns ? 0.05 : 3.4, 1.8, r.ns ? 3.4 : 0.05, 0xbfe0f2);   // стекло сзади
      bbox(x + (r.ns ? sd * 0.3 : 0), 0.45, z + (r.ns ? 0 : sd * 0.3), r.ns ? 0.45 : 2.6, 0.1, r.ns ? 2.6 : 0.45, 0x7a5434);
      const tx = r.ns ? r.c : x, tz = r.ns ? z : r.c;   // смотрят на дорогу
      for (let k = 0; k < 2 + Math.floor(rnd() * 3); k++) crowds.push({ x: x + (r.ns ? -sd * 0.3 : (k - 1) * 0.8), z: z + (r.ns ? (k - 1) * 0.8 : -sd * 0.3), kind: k === 0 && rnd() < 0.5 ? 'sit' : 'stand', tx, tz, h: Math.atan2(tx - x, tz - z), women: 0.45 });
      made++;
    }
  }
  yield;
  { const bmM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    for (const B of Object.values(BBC)) { yield;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.C, 3));
      g.setIndex(B.n > 65000 ? new THREE.Uint32BufferAttribute(B.I, 1) : new THREE.Uint16BufferAttribute(B.I, 1)); g.computeBoundingSphere();
      const bm = new THREE.Mesh(g, bmM); bm.castShadow = !lowSpec; bm.receiveShadow = true; group.add(bm);
      cull.push({ o: bm, x: g.boundingSphere.center.x, z: g.boundingSphere.center.z, r: g.boundingSphere.radius, d: lowSpec ? 200 : 300 });
    }
  }
  yield;
  // ---------------- фонари ----------------
  // проспекты: двойные в разделительном газоне; улицы — на тротуарах с вылетом к дороге (в шахматном порядке);
  // у мечети и вдоль площади Грозный-Сити — парковые «шары», как на ночных фото
  const nearCross = (r, t, pad) => roads.some((o) => o.ns !== r.ns && Math.abs(t - o.c) < o.h + o.walk + pad && (r.ns ? r.c > o.a && r.c < o.b : r.c > o.a && r.c < o.b));
  yield;
  const lamps = [], slamps = [], plamps = [], Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
  yield;
  roads.filter((r) => r.wide).forEach((r) => { for (let t = r.a + 15; t < r.b - 3; t += 30) { if (nearCross(r, t, 4)) continue; const [x, z] = r.ns ? [r.c, t] : [t, r.c]; lamps.push({ x, z, m: new THREE.Matrix4().makeTranslation(x, 0, z) }); circles.push([x, z, 0.35]); } });
  yield;
  roads.filter((r) => !r.wide).forEach((r) => {
    for (const s of [-1, 1]) for (let t = r.a + (s > 0 ? 8 : 21); t < r.b - 3; t += 26) {
      if (nearCross(r, t, 3)) continue;
      const off = r.h + r.walk - 0.45, x = r.ns ? r.c + s * off : t, z = r.ns ? t : r.c + s * off;
      if (x > RIV0 - 1 && x < RIV1 + 1) continue;
      const ang = r.ns ? (s > 0 ? Math.PI : 0) : s * Math.PI / 2;   // вылет (+x модели) — к дороге
      slamps.push({ x, z, m: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), Q.clone().setFromAxisAngle(Y, ang), ONE) }); circles.push([x, z, 0.3]);
    }
  });
  yield;
  const parkLamp = (x, z) => { plamps.push({ x, z, m: new THREE.Matrix4().makeTranslation(x, 0, z) }); circles.push([x, z, 0.3]); };
  yield;
  for (let t = -108; t <= -32; t += 12) { yield; parkLamp(t, -27); parkLamp(-21, t); }
  yield;                       // вдоль площади мечети
  for (let t = 32; t <= 204; t += 12) if (Math.abs(t - 140) > 10) parkLamp(t, 27);
  yield;                                            // Грозный-Сити вдоль проспекта Путина
  for (let t = 32; t <= 136; t += 12) { yield; parkLamp(28, t); }
  yield;
  distLamps.forEach(([x, z]) => parkLamp(x, z));
  yield; bridgeLamps.forEach(([x, z]) => parkLamp(x, z));
  yield;                                            // …и вдоль Кадырова
  const poleM = new THREE.MeshStandardMaterial({ color: 0x3a3e42, metalness: 0.5, roughness: 0.5 });
  yield;
  const lampHead = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd08a, emissiveIntensity: 0.4 });
  yield;
  const globeM = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, emissive: 0xdfe9ff, emissiveIntensity: 0.3, roughness: 0.3 });
  yield;
  const poleG = new THREE.CylinderGeometry(0.1, 0.14, 9, 6);
  yield; poleG.translate(0, 4.5, 0);
  yield;
  const headG = new THREE.BoxGeometry(6, 0.25, 0.45);
  yield; headG.translate(0, 9, 0);
  yield;
  instancedChunks(group, poleG, poleM, lamps, true, false, 280);
  yield;
  instancedChunks(group, headG, lampHead, lamps, false, false, 280);
  yield;
  // уличный: столб 7.5 м, кронштейн 1.8 м к дороге, плоская голова
  const sPoleG = new THREE.CylinderGeometry(0.08, 0.12, 7.6, 6);
  yield; sPoleG.translate(0, 3.8, 0);
  yield;
  const sArmG = new THREE.BoxGeometry(1.9, 0.1, 0.1);
  yield; sArmG.translate(0.95, 7.45, 0);
  yield;
  const sHeadG = new THREE.BoxGeometry(0.9, 0.18, 0.36);
  yield; sHeadG.translate(1.85, 7.35, 0);
  yield;
  instancedChunks(group, sPoleG, poleM, slamps, true, false, 220);
  yield;
  instancedChunks(group, sArmG, poleM, slamps, false, false, 160);
  yield;
  instancedChunks(group, sHeadG, lampHead, slamps, false, false, 220);
  yield;
  // парковые: тёмный столб 4.2 м с тремя шарами
  const pPoleG = new THREE.CylinderGeometry(0.07, 0.1, 4.2, 6);
  yield; pPoleG.translate(0, 2.1, 0);
  yield;
  instancedChunks(group, pPoleG, poleM, plamps, true, false, 200);
  yield;
  // ночное свечение: ореолы ламп и тёплые пятна на земле
  const lightHeads = [], lightPools = [];
  yield;
  lamps.forEach(({ x, z }) => { for (const d of [-2.6, 2.6]) { lightHeads.push([x + d, 8.9, z]); lightPools.push([x + d, z, 14]); } });
  yield;
  slamps.forEach(({ x, z, m }) => { const e = m.elements, hx = x + e[0] * 1.85, hz = z + e[2] * 1.85; lightHeads.push([hx, 7.25, hz]); lightPools.push([hx, hz, 12]); });
  yield;
  plamps.forEach(({ x, z }) => { lightHeads.push([x, 4.3, z]); lightPools.push([x, z, 8]); });
  yield;
  const glowSet = cityGlow(group, lightHeads, lightPools, lowSpec);
  yield;
  for (const [dx, dy] of [[-0.45, 3.9], [0.45, 3.9], [0, 4.45]]) { yield; const g = new THREE.SphereGeometry(0.26, 8, 6); g.translate(dx, dy, 0); instancedChunks(group, g, globeM, plamps, false, false, 260); }
  yield;

  // вальмовые крыши (пирамида на 4 ската, черепица)
  {
    const hG = new THREE.ConeGeometry(0.71, 1, 4, 1); hG.rotateY(Math.PI / 4); hG.translate(0, 0.5, 0);
    { const uv = hG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 16, uv.getY(i) * 5); }
    const rt = roofTex('tile'); rt.wrapS = rt.wrapT = THREE.RepeatWrapping;
    const hit = hroofs.map((r) => ({ x: r.x, z: r.z, m: new THREE.Matrix4().compose(new THREE.Vector3(r.x, r.y, r.z), new THREE.Quaternion(), new THREE.Vector3(r.w, Math.min(r.w, r.d) * r.p, r.d)), c: new THREE.Color(r.c) }));
    instancedChunks(group, hG, new THREE.MeshStandardMaterial({ map: rt, roughness: 0.8 }), hit, true, true, 330);
  }
  yield;

  // ---------------- сборка ----------------
  group.add(blvdT.mesh(new THREE.MeshStandardMaterial({ map: tileTex('#c9a27e', 'rgba(110,70,50,.45)', 6), roughness: 0.85 })));
  yield;   // бульвары: тёплая брусчатка
  group.add(parks.mesh(grass));
  yield; group.add(plaza.mesh(new THREE.MeshStandardMaterial({ map: tileTex('#cfc8b8', 'rgba(90,80,70,.3)', 4), roughness: 0.9 })));
  yield;
  const skyline = skylineMesh(rnd);
  yield; group.add(skyline);
  yield;
  atlas.build(lowSpec);
  yield;
  const mainMat = atlas.material({ roughness: 0.85, envMapIntensity: 0.6 });
  yield;
  lowS.addTo(group, mainMat, cull, 330);
  yield; tallS.addTo(group, mainMat, cull, Infinity);
  yield;
  glassS.addTo(group, atlas.material({ roughness: 0.12, metalness: 0.55, envMapIntensity: 1.5 }), cull, Infinity);
  yield;
  let ledMesh = null;
  yield;
  if (ledBoxes.length) {
    const P3 = [], I3 = []; let nv = 0;
    for (const [x, y, z, w, hh, d] of ledBoxes) { yield;
      for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) P3.push(x + a * w / 2, y + b * hh / 2, z + c * d / 2);
      for (const f of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) I3.push(nv + f[0], nv + f[1], nv + f[2], nv + f[0], nv + f[2], nv + f[3]);
      nv += 8;
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); lg.setIndex(I3); lg.computeBoundingSphere();
    ledMesh = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: 0xffe0b0, toneMapped: false, side: THREE.DoubleSide })); ledMesh.visible = false; group.add(ledMesh);
  }
  yield;
  // веера подсветки: аддитивные треугольники с мягким градиентом (дёшево — один меш)
  if (fans.length) {
    const fanTex = (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d');
      for (let y = 0; y < 128; y++) { const t = y / 127, w = 4 + t * 58, a = Math.pow(1 - t, 1.3) * 0.95; const gr = g.createLinearGradient(32 - w / 2, 0, 32 + w / 2, 0); gr.addColorStop(0, 'rgba(255,214,150,0)'); gr.addColorStop(0.5, `rgba(255,224,170,${a})`); gr.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = gr; g.fillRect(0, 127 - y, 64, 1); }
      const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return t; })();
    const fg = new THREE.PlaneGeometry(1, 1); fg.translate(0, 0.5, 0);
    const fanM = new THREE.MeshBasicMaterial({ map: fanTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
    const fi = new THREE.InstancedMesh(fg, fanM, fans.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    fans.forEach(([x, y, z, ry, hh], i) => { fi.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, ry), new THREE.Vector3(hh * 0.55, hh, 1))); });
    fi.frustumCulled = false; ledExtra.add(fi);
  }
  yield;
  // бульвар: белые фонари-«пальмы» с холодной подсветкой и LED-перголы вдоль скамеек
  {
    const BZ = -340, palm = new THREE.Group(); palm.visible = true; group.add(palm);
    const whiteM = new THREE.MeshStandardMaterial({ color: 0xf2f2f0, roughness: 0.35, metalness: 0.2, emissive: new THREE.Color(0x9fc8ff) });
    nightMats.push([whiteM, 0.55]);
    const blueM = new THREE.MeshBasicMaterial({ color: 0x5aa8ff, toneMapped: false }); const blueLed = new THREE.Group(); ledExtra.add(blueLed);
    const pole = new THREE.CylinderGeometry(0.09, 0.14, 4.6, 8); pole.translate(0, 2.3, 0);
    const crown = new THREE.LatheGeometry([new THREE.Vector2(0.12, 0), new THREE.Vector2(0.5, 0.35), new THREE.Vector2(1.25, 0.85), new THREE.Vector2(1.75, 1.05), new THREE.Vector2(1.7, 1.12), new THREE.Vector2(1.15, 0.92), new THREE.Vector2(0.45, 0.42), new THREE.Vector2(0.1, 0.1)], 18); crown.translate(0, 4.4, 0);
    const ring = new THREE.TorusGeometry(1.72, 0.05, 4, 36); ring.rotateX(Math.PI / 2); ring.translate(0, 5.5, 0);
    const pts = [];
    for (let x = -436; x < 128; x += 16) for (const sd of [-1, 1]) { yield;
      const z = BZ + sd * 5.2;
      if (roads.some((r) => r.ns && Math.abs(x - r.c) < r.h + r.walk + 3)) continue;
      if (bigFount.some(([fx, fz]) => Math.hypot(fx - x, fz - z) < 9)) continue;
      pts.push([x, z]);
    }
    const mk = (geo, mat, par) => { const im = new THREE.InstancedMesh(geo, mat, pts.length); const m4 = new THREE.Matrix4(); pts.forEach(([x, z], i) => im.setMatrixAt(i, m4.makeTranslation(x, 0, z))); im.castShadow = true; im.frustumCulled = false; par.add(im); return im; };
    mk(pole, whiteM, palm); mk(crown, whiteM, palm); mk(ring, blueM, blueLed);
    pts.forEach(([x, z]) => circles.push([x, z, 0.3]));
    // перголы: лёгкие белые арки над дорожками у скамеек, ночью с голубой лентой
    const pg = [];
    for (let x = -430; x < 124; x += 5) for (const sd of [-1, 1]) { yield;
      if (roads.some((r) => r.ns && Math.abs(x - r.c) < r.h + r.walk + 4)) continue;
      if (((x + 430) / 5 | 0) % 9 > 5) continue;   // участками по 6 арок
      pg.push([x, BZ + sd * 15.5]);
    }
    const post = new THREE.BoxGeometry(0.12, 3.2, 0.12), beam = new THREE.BoxGeometry(0.14, 0.14, 4.2), strip = new THREE.BoxGeometry(0.05, 0.05, 4.0);
    const put = (geo, mat, par, list) => { const im = new THREE.InstancedMesh(geo, mat, list.length); const m4 = new THREE.Matrix4(); list.forEach(([x, y, z], i) => im.setMatrixAt(i, m4.makeTranslation(x, y, z))); im.frustumCulled = false; im.castShadow = mat !== blueM; par.add(im); };
    put(post, whiteM, palm, pg.flatMap(([x, z]) => [[x, 1.6, z - 1.9], [x, 1.6, z + 1.9]]));
    put(beam, whiteM, palm, pg.map(([x, z]) => [x, 3.25, z]));
    put(strip, blueM, blueLed, pg.map(([x, z]) => [x, 3.14, z]));
    pg.forEach(([x, z]) => circles.push([x, z - 1.9, 0.2], [x, z + 1.9, 0.2]));
  }
  yield;
  // края карты
  boxes.push([X0 - 60, Z0 - 60, X0, Z1 + 60], [X1, Z0 - 60, X1 + 60, Z1 + 60], [X0, Z0 - 60, X1, Z0], [X0, Z1, X1, Z1 + 60]);
  yield;

  const cullList = cull;
  yield; CULL = null;
  yield; let tick = 0;
  yield;
  const update = (cam) => {
    { const t = performance.now() / 1000; for (const f of animTick) f(t); }   // колесо обозрения, краны
    if ((tick++ & 3) !== 0) return;
    const px = cam.position.x, pz = cam.position.z, far = cam.far;
    for (const e of cullList) { const d = Math.hypot(e.x - px, e.z - pz) - e.r; e.o.visible = d < (e.d < far ? e.d : far); }
  };
  yield;
  let lastNight = -1;
  yield;
  const mosqueMat = group.userData.mosqueMat;
  yield;
  const setNight = (n) => {
    if (Math.abs(n - lastNight) < 0.01) return; lastNight = n;
    if (atlas.uNight) atlas.uNight.value = Math.max(0, (n - 0.15) / 0.85);
    if (ledMesh) { ledMesh.visible = n > 0.3; ledMesh.material.color.setRGB(1, 0.88, 0.69).multiplyScalar(0.6 + n * 1.4); }
    ledExtra.visible = n > 0.3; ledMat.color.setRGB(1, 0.88, 0.69).multiplyScalar(0.6 + n * 1.4);
    for (const [m, k] of nightMats) m.emissiveIntensity = n * k;
    globeM.emissiveIntensity = 0.3 + n * 3; glowSet(n);
    lampHead.emissiveIntensity = 0.4 + n * 3.5;
    if (mosqueMat) { mosqueMat.emissive.setRGB(0.55, 0.52, 0.45).multiplyScalar(n * 0.9); }   // мечеть подсвечена
    skyline.material.color.setRGB(1 - n * 0.82, 1 - n * 0.8, 1 - n * 0.65);
  };
  yield;
  asph.userData.snowMul = 0.4;
  yield;   // снег на проезжей части — серая каша, не белое поле
  const setWet = (k) => { asph.roughness = 0.9 - 0.62 * k; asph.metalness = 0.15 * k; asph.color.setScalar(1 - 0.38 * k); asph.envMapIntensity = 1 + 1.5 * k; walkM.roughness = 0.95 - 0.5 * k; walkM.color.setScalar(1 - 0.3 * k); };
  yield;

  // полосы для трафика и тротуары для людей (тот же формат, что у Гудермеса)
  const lanes = roads.map((r) => ({ ns: r.ns, c: r.c, a: r.a + 3, b: r.b - 3, offs: r.blvd ? [r.blvd + 2, r.blvd + 5.9] : r.wide ? [4.4, 8.6] : [2.5], id: r.id, hw: r.h, walk: r.walk }));
  yield;
  lanes.forEach((L) => {
    L.cross = [];
    lanes.forEach((O, oi) => { if (O.ns !== L.ns && O.c >= L.a - 1 && O.c <= L.b + 1 && L.c >= O.a - 1 && L.c <= O.b + 1) L.cross.push({ t: O.c, o: oi }); });
    L.cross.sort((p, q) => p.t - q.t);
  });
  yield;
  // компании на тротуарах по всему городу; неподвижные люди — препятствия для машины
  autoCrowds(lanes, 26, (x, z) => x > RIV0 - 8 && x < RIV1 + 8).forEach((c) => crowds.push(c));
  yield;
  crowds.forEach((c) => { if (c.kind !== 'run' && c.kind !== 'lezg' && c.kind !== 'lezgF') circles.push([c.x, c.z, 0.35]); });
  yield;
  if (lezgSpot) circles.push([lezgSpot[0], lezgSpot[1], 3]);
  yield;
  // старт: проспект Кадырова, правая полоса, лицом на север, к перекрёстку с Путина
  // жизнь во дворах между домами и башнями: площадки, нарды, лавочки, футбол, гаражи, прохожие, зимой — снеговики
  const yardAvoid = (x, z) => (x > 10 && x < 142 && z > 134 && z < 290) || Math.hypot(x + 80, z + 65) < 70 || Math.hypot(x + 81, z - 83) < 60;
  yield;   // арена, «Сердце Чечни», молл — без дворовых площадок
  const yardL = yardLife(group, (x, z, r) => !yardAvoid(x, z) && freeAt(x, z, r), boxes, rnd, lowSpec ? 45 : 90, lowSpec);
  yield; yardL.crowds.forEach((c) => crowds.push(c));
  yield;
  const update0 = update;
  yield;
  // травинки на газонах рядом с камерой
  const tufts = new Tufts(group, groundMask(base.r.concat(parks.r), road.r.concat(walk.r, plaza.r, blvdT.r), boxes), lowSpec);
  yield;
  return { group, boxes, circles, spawn: [-6.5, -70, 0], fogFar: 700, update: (cam) => { update0(cam); yardL.update(); growForest(); if (forest) forest.update(cam); tufts.update(cam); }, setNight, setWet, lanes, lights: lightHeads, city: true, crowds, lezgSpot, arena };
}

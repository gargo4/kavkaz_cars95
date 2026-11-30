// ===================================================== Карта «Грозный — центр» (набросок)
// Два широких проспекта крест-накрест (Путина — поперёк, Кадырова — вдоль), сетка улиц, река Сунжа с мостами,
// «Грозный-Сити» (7 стеклянных башен у реки, самая высокая — «Олимп»), мечеть «Сердце Чечни» с парком,
// кварталы 5–16 этажей. Всё на тех же «кирпичиках», что и Гудермес: атлас фасадов, светодиоды, трафик и люди.

function buildGrozny(asphaltMap, lowSpec) {
  const group = new THREE.Group(), boxes = boxGrid(), circles = [];
  const rnd = mapRand(1995);
  CULL = []; const cull = CULL;
  const X0 = -620, X1 = 620, Z0 = -580, Z1 = 580;

  // ---------------- дороги (мировые координаты: ns — вдоль z при x = c, ew — вдоль x при z = c) ----------------
  const roads = [
    { id: 'KAD', ns: true, c: 0, h: 11.5, walk: 6, a: Z0, b: Z1, wide: true },     // проспект Кадырова
    { id: 'PUT', ns: false, c: 0, h: 11.5, walk: 6, a: X0, b: X1, wide: true },    // проспект Путина
  ];
  [-450, -290, -150, 140, 300, 460].forEach((c) => roads.push({ id: 'n' + c, ns: true, c, h: 5, walk: 3, a: Z0, b: Z1 }));
  [-420, -260, -120, 150, 290, 430].forEach((c) => roads.push({ id: 'e' + c, ns: false, c, h: 5, walk: 3, a: X0, b: X1 }));
  const RIV0 = 212, RIV1 = 246;   // Сунжа: полоса воды вдоль z (мосты — дороги поверх)

  const grass = new THREE.MeshStandardMaterial({ map: tileTex('#5f7d40', null, 1), roughness: 1 });
  const base = new FlatBatch(0, 6); base.rect(X0 - 400, Z0 - 400, X1 + 400, Z1 + 400); group.add(base.mesh(grass));
  const road = new FlatBatch(0.02, 5), walk = new FlatBatch(0.035, 2), paint = new FlatBatch(0.03, 1), parks = new FlatBatch(0.03, 3), plaza = new FlatBatch(0.04, 2);
  const rect = (fb, x0, z0, x1, z1) => fb.rect(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
  roads.forEach((r) => {
    if (r.ns) { rect(road, r.c - r.h, r.a, r.c + r.h, r.b); rect(walk, r.c - r.h - r.walk, r.a, r.c - r.h, r.b); rect(walk, r.c + r.h, r.a, r.c + r.h + r.walk, r.b); }
    else { rect(road, r.a, r.c - r.h, r.b, r.c + r.h); rect(walk, r.a, r.c - r.h - r.walk, r.b, r.c - r.h); rect(walk, r.a, r.c + r.h, r.b, r.c + r.h + r.walk); }
    // разметка: проспекты — разделительная (газон) и полосы; улицы — прерывистая по оси
    if (r.wide) {
      if (r.ns) { rect(parks, -2.2, r.a, 2.2, r.b); for (const o of [-5.8, 5.8]) for (let t = r.a; t < r.b; t += 9) rect(paint, o - 0.08, t, o + 0.08, t + 4); }
      else { rect(parks, r.a, -2.2, r.b, 2.2); for (const o of [-5.8, 5.8]) for (let t = r.a; t < r.b; t += 9) rect(paint, t, o - 0.08, t + 4, o + 0.08); }
    } else for (let t = r.a; t < r.b; t += 9) (r.ns ? rect(paint, r.c - 0.08, t, r.c + 0.08, t + 4) : rect(paint, t, r.c - 0.08, t + 4, r.c + 0.08));
  });
  const asph = new THREE.MeshStandardMaterial({ map: asphaltMap.clone(), roughness: 0.9 }); asph.map.needsUpdate = true;
  const walkM = new THREE.MeshStandardMaterial({ map: tileTex('#a7a49c', 'rgba(60,60,60,.35)', 4), roughness: 0.95 });
  group.add(road.mesh(asph)); group.add(walk.mesh(walkM)); group.add(paint.mesh(new THREE.MeshBasicMaterial({ color: 0xe9e9e2, toneMapped: false })));
  // река
  const water = new THREE.Mesh(new THREE.PlaneGeometry(RIV1 - RIV0, Z1 - Z0 + 800), new THREE.MeshStandardMaterial({ color: 0x3f6b74, roughness: 0.15, metalness: 0.3, envMapIntensity: 1.5 }));
  water.rotation.x = -Math.PI / 2; water.position.set((RIV0 + RIV1) / 2, 0.01, 0); group.add(water);
  // набережные — плитка; вода — препятствие (кроме мостов)
  rect(plaza, RIV0 - 6, Z0, RIV0, Z1); rect(plaza, RIV1, Z0, RIV1 + 6, Z1);
  const ewRoads = roads.filter((r) => !r.ns).map((r) => [r.c - r.h - r.walk, r.c + r.h + r.walk]).sort((a, b) => a[0] - b[0]);
  let zc = Z0 - 400;
  for (const [a, b] of ewRoads) { boxes.push([RIV0, zc, RIV1, a]); zc = b; }
  boxes.push([RIV0, zc, RIV1, Z1 + 400]);

  // где дорога или тротуар (+r)
  const onRoad = (x, z, r) => roads.some((q) => { const pad = q.h + q.walk + r; return q.ns ? Math.abs(x - q.c) < pad && z > q.a - r && z < q.b + r : Math.abs(z - q.c) < pad && x > q.a - r && x < q.b + r; }) || (x > RIV0 - 6 - r && x < RIV1 + 6 + r);
  const freeAt = (x, z, r) => { if (onRoad(x, z, r)) return false; for (const b of boxes.near(x, z, r)) if (x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r) return false; return true; };
  const noBuild = [[25, 17, 210, 143], [-142, -112, -18, -18], [252, -580, 292, 580]];   // площади и парки
  const freeBox = (x0, z0, x1, z1) => {
    if (noBuild.some(([a, b, c, d]) => x1 > a && x0 < c && z1 > b && z0 < d)) return false;
    for (let x = x0; x <= x1; x += Math.max(2, (x1 - x0) / 6)) for (let z = z0; z <= z1; z += Math.max(2, (z1 - z0) / 6)) if (onRoad(x, z, 0.5)) return false;
    for (const b of boxes.near((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0))) if (x1 > b[0] && x0 < b[2] && z1 > b[1] && z0 < b[3]) return false;
    return true;
  };

  // ---------------- здания: атлас фасадов как в Гудермесе ----------------
  const atlas = new Atlas(), lowS = new AtlasStore(atlas), tallS = new AtlasStore(atlas), glassS = new AtlasStore(atlas);
  const roofT = atlas.tile('roof', roofTex('flat'));
  const ST = {
    panel: facadeTex('#a9acae', '#2d3a46', { kind: 'panel', balcony: 'rgba(80,80,80,.55)' }),
    beige: facadeTex('#dccab0', '#293848', { kind: 'panel' }),
    white: facadeTex('#e8e6e0', '#253545', { kind: 'panel', balcony: 'rgba(160,150,140,.6)' }),
    sand: facadeTex('#d8c39a', '#2b3644', { kind: 'tile' }),
    brickY: facadeTex('#d6b25e', '#36404a', { kind: 'brick' }),
    brickR: facadeTex('#b0583a', '#38404a', { kind: 'brick' }),
    cream: facadeTex('#efe2bf', '#3a4450'),
    stone: facadeTex('#cbbb9c', '#323c46', { kind: 'tile', balcony: 'rgba(120,100,80,.35)' }),
    glassB: facadeTex('#4c5f6e', '#2a5f8c', { curtain: true }),          // синее стекло «Грозный-Сити»
    glassG: facadeTex('#5a6b6a', '#2c6e66', { curtain: true }),
    glassD: facadeTex('#36454f', '#1f3f5a', { curtain: true }),
  };
  const T = {}; Object.keys(ST).forEach((k) => { T[k] = atlas.tile('g_' + k, ST[k]); });
  const FL = 3.1, ledBoxes = [];
  const box = (store, style, cx, cy, cz, w, h, d, mod) => store.add(T[style], roofT, cx, cy, cz, w, h, d, mod || [3.2, 3.1]);
  const led = (cx, cz, sx, sz, h, floors) => {   // тёплые линии по углам и поясам — как ночью у грозненских высоток
    const o = 0.12, t = 0.18;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ledBoxes.push([cx + a * (sx / 2 + o), h / 2 + 1, cz + b * (sz / 2 + o), t, h - 2, t]);
    const ys = [h - 0.25]; for (let f = 5; f < floors - 1; f += 5) ys.push(f * FL + 1.2);
    for (const y of ys) { ledBoxes.push([cx, y, cz - sz / 2 - o, sx + 2 * o, t, t], [cx, y, cz + sz / 2 + o, sx + 2 * o, t, t], [cx - sx / 2 - o, y, cz, t, t, sz + 2 * o], [cx + sx / 2 + o, y, cz, t, t, sz + 2 * o]); }
  };
  function building(cx, cz, sx, sz, floors, style) {
    const h = floors * FL + 1.2, glass = style.startsWith('glass'), store = glass ? glassS : floors >= 9 ? tallS : lowS;
    box(store, style, cx, h / 2, cz, sx, h, sz);
    box(store, glass ? 'stone' : style, cx, 0.6, cz, sx + 0.8, 1.2, sz + 0.8, [3.2, 30]);              // цоколь
    box(lowS, 'panel', cx, h + 0.4, cz, sx + 0.4, 0.8, sz + 0.4, [3.2, 30]);                            // парапет
    boxes.push([cx - sx / 2 - 0.4, cz - sz / 2 - 0.4, cx + sx / 2 + 0.4, cz + sz / 2 + 0.4]);
    if (floors >= 9) led(cx, cz, sx, sz, h, floors);
  }

  // «Грозный-Сити»: 7 башен у реки, северо-восточнее перекрёстка проспектов
  const city = [[60, 60, 26, 26, 45, 'glassB'], [105, 52, 22, 22, 32, 'glassD'], [163, 62, 22, 22, 30, 'glassB'], [62, 112, 22, 22, 28, 'glassG'], [110, 110, 24, 24, 40, 'glassD'], [160, 115, 20, 20, 18, 'glassB'], [190, 70, 18, 18, 18, 'glassG']];
  city.forEach(([x, z, sx, sz, f, st]) => building(x, z, sx, sz, f, st));
  rect(plaza, 30, 22, 205, 138);   // площадь у башен
  // шпиль «Олимпа»
  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.2, 18, 8), new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.8, roughness: 0.25 }));
  spire.position.set(60, 45 * FL + 1.2 + 9, 60); group.add(spire);

  // мечеть «Сердце Чечни»: большой белый молитвенный зал, купол, 4 высоких минарета, площадь и парк
  {
    const mx = -80, mz = -65, W = 54, L = 54, H = 16;
    rect(plaza, mx - 44, mz - 44, mx + 44, mz + 44);
    const white = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.55 }), grey = new THREE.MeshStandardMaterial({ color: 0x8e979e, roughness: 0.35, metalness: 0.4 }), gold = new THREE.MeshStandardMaterial({ color: 0xd9b45a, roughness: 0.3, metalness: 0.9 });
    const mg = new THREE.Group(); mg.position.set(mx, 0, mz); group.add(mg);
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; mg.add(m); return m; };
    add(new THREE.BoxGeometry(W, H, L), white, 0, H / 2, 0);
    add(new THREE.BoxGeometry(W + 4, 1.6, L + 4), white, 0, H + 0.8, 0);
    add(new THREE.CylinderGeometry(13, 13.5, 6, 32), white, 0, H + 4.6, 0);
    add(new THREE.SphereGeometry(14, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), grey, 0, H + 7.6, 0);
    add(new THREE.ConeGeometry(0.6, 6, 8), gold, 0, H + 24.5, 0);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      add(new THREE.SphereGeometry(5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), grey, a * 17, H + 1.6, b * 17);   // малые купола
      const tx = a * (W / 2 + 3), tz = b * (L / 2 + 3), MH = 52;
      add(new THREE.CylinderGeometry(2, 2.6, MH, 12), white, tx, MH / 2, tz);
      add(new THREE.CylinderGeometry(3, 3, 1.2, 12), white, tx, MH * 0.62, tz); add(new THREE.CylinderGeometry(3, 3, 1.2, 12), white, tx, MH * 0.85, tz);
      add(new THREE.ConeGeometry(2.3, 7, 12), grey, tx, MH + 3.5, tz); add(new THREE.ConeGeometry(0.25, 2.5, 6), gold, tx, MH + 8, tz);
      circles.push([mx + tx, mz + tz, 3]);
    }
    boxes.push([mx - W / 2 - 1, mz - L / 2 - 1, mx + W / 2 + 1, mz + L / 2 + 1]);
    // ночью мечеть подсвечена: светлая «аура» — эмиссив на белом
    group.userData.mosqueMat = white;
  }

  // парки: у мечети и вдоль Сунжи (цветочный парк)
  const parkRects = [[-140, -112, -20, -20], [254, -560, 290, 560]];   // деревья: вокруг мечети и вдоль Сунжи (трава — и так везде)

  // кварталы между улицами: дома по периметру квартала, внутри — двор
  // края кварталов — от края тротуара (у проспектов он дальше), + 2 м
  const xs = [[X0, 0], ...roads.filter((r) => r.ns).map((r) => [r.c, r.h + r.walk + 2]), [X1, 0]].sort((a, b) => a[0] - b[0]);
  const zs = [[Z0, 0], ...roads.filter((r) => !r.ns).map((r) => [r.c, r.h + r.walk + 2]), [Z1, 0]].sort((a, b) => a[0] - b[0]);
  const MID = ['panel', 'beige', 'white', 'sand', 'brickY', 'cream', 'stone', 'brickR'];
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const x0 = xs[i][0] + xs[i][1], x1 = xs[i + 1][0] - xs[i + 1][1], z0 = zs[j][0] + zs[j][1], z1 = zs[j + 1][0] - zs[j + 1][1];
    if (x1 - x0 < 30 || z1 - z0 < 30) continue;
    const dist = Math.hypot((x0 + x1) / 2, (z0 + z1) / 2), central = dist < 380;
    // по краям квартала: «пластины» 12–14 м глубиной
    for (const [ex, ez, along] of [[null, z0, true], [null, z1, true], [x0, null, false], [x1, null, false]]) {
      const lo = along ? x0 : z0, hi = along ? x1 : z1;
      for (let t = lo + 2; t + 18 < hi;) {
        const len = 22 + rnd() * 30, dep = 12 + rnd() * 3, f = central ? 5 + Math.floor(rnd() * (rnd() < 0.3 ? 12 : 5)) : 3 + Math.floor(rnd() * 6);
        const L = Math.min(len, hi - t - 2), st = MID[Math.floor(rnd() * MID.length)];
        let cx, cz, sx, sz;
        if (along) { cx = t + L / 2; cz = ez === z0 ? z0 + dep / 2 : z1 - dep / 2; sx = L; sz = dep; }
        else { cz = t + L / 2; cx = ex === x0 ? x0 + dep / 2 : x1 - dep / 2; sx = dep; sz = L; }
        if (freeBox(cx - sx / 2, cz - sz / 2, cx + sx / 2, cz + sz / 2)) building(cx, cz, sx, sz, f, st);
        t += L + 6 + rnd() * 10;
      }
    }
  }

  // ---------------- деревья и фонари ----------------
  const trees = [];
  roads.filter((r) => r.wide).forEach((r) => { for (let t = r.a + 6; t < r.b; t += 14) for (const s of [-1, 1]) { const o = r.h + r.walk + 1.5; const [x, z] = r.ns ? [r.c + s * o, t] : [t, r.c + s * o]; if (freeAt(x, z, 1.2)) trees.push([x, z]); } });
  parkRects.forEach(([x0, z0, x1, z1]) => { for (let k = 0; k < (x1 - x0) * (z1 - z0) / 220; k++) { const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0); if (freeAt(x, z, 1.5)) trees.push([x, z]); } });
  const trunkG = new THREE.CylinderGeometry(0.12, 0.18, 2.4, 6); trunkG.translate(0, 1.2, 0);
  const crownG = new THREE.IcosahedronGeometry(1.7, lowSpec ? 0 : 1); crownG.translate(0, 3.6, 0);
  const tI = trees.map(([x, z]) => { const s = 0.8 + rnd() * 0.6; circles.push([x, z, 0.35 * s]); return { x, z, m: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)), c: new THREE.Color().setHSL(0.22 + rnd() * 0.08, 0.45, 0.24 + rnd() * 0.1) }; });
  instancedChunks(group, trunkG, new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 1 }), tI, true, false, 300);
  instancedChunks(group, crownG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), tI, true, true, 330);
  // фонари вдоль проспектов (головы светятся ночью)
  const lamps = [];
  roads.filter((r) => r.wide).forEach((r) => { for (let t = r.a + 3; t < r.b; t += 30) { const [x, z] = r.ns ? [r.c, t] : [t, r.c]; lamps.push({ x, z, m: new THREE.Matrix4().makeTranslation(x, 0, z) }); circles.push([x, z, 0.35]); } });
  const poleG = new THREE.CylinderGeometry(0.1, 0.14, 9, 6); poleG.translate(0, 4.5, 0);
  const headG = new THREE.BoxGeometry(6, 0.25, 0.45); headG.translate(0, 9, 0);
  const lampHead = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd08a, emissiveIntensity: 0.4 });
  instancedChunks(group, poleG, new THREE.MeshStandardMaterial({ color: 0x3a3e42, metalness: 0.5, roughness: 0.5 }), lamps, true, false, 280);
  instancedChunks(group, headG, lampHead, lamps, false, false, 280);

  // ---------------- сборка ----------------
  group.add(parks.mesh(grass)); group.add(plaza.mesh(new THREE.MeshStandardMaterial({ map: tileTex('#cfc8b8', 'rgba(90,80,70,.3)', 4), roughness: 0.9 })));
  const skyline = skylineMesh(rnd); group.add(skyline);
  atlas.build(lowSpec);
  const mainMat = atlas.material({ roughness: 0.85, envMapIntensity: 0.6 });
  lowS.addTo(group, mainMat, cull, 330); tallS.addTo(group, mainMat, cull, Infinity);
  glassS.addTo(group, atlas.material({ roughness: 0.12, metalness: 0.55, envMapIntensity: 1.5 }), cull, Infinity);
  let ledMesh = null;
  if (ledBoxes.length) {
    const P3 = [], I3 = []; let nv = 0;
    for (const [x, y, z, w, hh, d] of ledBoxes) {
      for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) P3.push(x + a * w / 2, y + b * hh / 2, z + c * d / 2);
      for (const f of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) I3.push(nv + f[0], nv + f[1], nv + f[2], nv + f[0], nv + f[2], nv + f[3]);
      nv += 8;
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); lg.setIndex(I3); lg.computeBoundingSphere();
    ledMesh = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: 0xffe0b0, toneMapped: false, side: THREE.DoubleSide })); ledMesh.visible = false; group.add(ledMesh);
  }
  // края карты
  boxes.push([X0 - 60, Z0 - 60, X0, Z1 + 60], [X1, Z0 - 60, X1 + 60, Z1 + 60], [X0, Z0 - 60, X1, Z0], [X0, Z1, X1, Z1 + 60]);

  const cullList = cull; CULL = null; let tick = 0;
  const update = (cam) => {
    if ((tick++ & 3) !== 0) return;
    const px = cam.position.x, pz = cam.position.z, far = cam.far;
    for (const e of cullList) { const d = Math.hypot(e.x - px, e.z - pz) - e.r; e.o.visible = d < (e.d < far ? e.d : far); }
  };
  let lastNight = -1;
  const mosqueMat = group.userData.mosqueMat;
  const setNight = (n) => {
    if (Math.abs(n - lastNight) < 0.01) return; lastNight = n;
    if (atlas.uNight) atlas.uNight.value = Math.max(0, (n - 0.15) / 0.85);
    if (ledMesh) { ledMesh.visible = n > 0.3; ledMesh.material.color.setRGB(1, 0.88, 0.69).multiplyScalar(0.6 + n * 1.4); }
    lampHead.emissiveIntensity = 0.4 + n * 3.5;
    if (mosqueMat) { mosqueMat.emissive.setRGB(0.55, 0.52, 0.45).multiplyScalar(n * 0.9); }   // мечеть подсвечена
    skyline.material.color.setRGB(1 - n * 0.82, 1 - n * 0.8, 1 - n * 0.65);
  };
  const setWet = (k) => { asph.roughness = 0.9 - 0.62 * k; asph.metalness = 0.15 * k; asph.color.setScalar(1 - 0.38 * k); asph.envMapIntensity = 1 + 1.5 * k; walkM.roughness = 0.95 - 0.5 * k; walkM.color.setScalar(1 - 0.3 * k); };

  // полосы для трафика и тротуары для людей (тот же формат, что у Гудермеса)
  const lanes = roads.map((r) => ({ ns: r.ns, c: r.c, a: r.a + 3, b: r.b - 3, offs: r.wide ? [4.4, 8.6] : [2.5], id: r.id, hw: r.h, walk: r.walk }));
  lanes.forEach((L) => {
    L.cross = [];
    lanes.forEach((O, oi) => { if (O.ns !== L.ns && O.c >= L.a - 1 && O.c <= L.b + 1 && L.c >= O.a - 1 && L.c <= O.b + 1) L.cross.push({ t: O.c, o: oi }); });
    L.cross.sort((p, q) => p.t - q.t);
  });
  // старт: проспект Кадырова, правая полоса, лицом на север, к перекрёстку с Путина
  return { group, boxes, circles, spawn: [-6.5, -70, 0], fogFar: 700, update, setNight, setWet, lanes };
}

// ===================================================== Карта «Грозный — центр» (набросок)
// Два широких проспекта крест-накрест (Путина — поперёк, Кадырова — вдоль), сетка улиц, река Сунжа с мостами,
// «Грозный-Сити» (7 башен по фото: «Феникс» с часами, гостиница с куполом, жилые с арками, «парус»), мечеть «Сердце Чечни» с парком,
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
  // отрезки [a,b] дороги r без зон перекрёстков (pad(o) — полуширина вырезаемой зоны поперечной дороги o)
  const crossers = (r) => roads.filter((o) => o.ns !== r.ns && r.c > o.a && r.c < o.b && o.c > r.a && o.c < r.b);
  const segs = (r, pad) => {
    const cut = crossers(r).map((o) => [o.c - pad(o), o.c + pad(o)]).sort((p, q) => p[0] - q[0]);
    const out = []; let t = r.a;
    for (const [c0, c1] of cut) { if (c0 > t) out.push([t, c0]); t = Math.max(t, c1); }
    if (t < r.b) out.push([t, r.b]); return out;
  };
  const strip = (fb, r, o0, o1, t0, t1) => (r.ns ? rect(fb, r.c + o0, t0, r.c + o1, t1) : rect(fb, t0, r.c + o0, t1, r.c + o1));
  roads.forEach((r) => {
    // асфальт: поперечная дорога уже лежит на перекрёстке — свою полосу не кладём второй раз (иначе мерцание)
    for (const [t0, t1] of (r.ns ? [[r.a, r.b]] : segs(r, (o) => o.h))) strip(road, r, -r.h, r.h, t0, t1);
    // тротуары обрываются у края поперечного тротуара; угол — квадратная площадка
    for (const [t0, t1] of segs(r, (o) => o.h + o.walk)) { strip(walk, r, -r.h - r.walk, -r.h, t0, t1); strip(walk, r, r.h, r.h + r.walk, t0, t1); }
    if (r.ns) crossers(r).forEach((o) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x0 = r.c + sx * r.h, x1 = r.c + sx * (r.h + r.walk), z0 = o.c + sz * o.h, z1 = o.c + sz * (o.h + o.walk); rect(walk, x0, z0, x1, z1); } });
    // разметка и газон — только между перекрёстками
    for (const [t0, t1] of segs(r, (o) => o.h + o.walk + 1)) {
      if (r.wide) {
        strip(parks, r, -2.2, 2.2, t0, t1);
        for (const o of [-5.8, 5.8]) for (let t = t0 + 2; t + 4 < t1; t += 9) strip(paint, r, o - 0.08, o + 0.08, t, t + 4);
      } else for (let t = t0 + 2; t + 4 < t1; t += 9) strip(paint, r, -0.08, 0.08, t, t + 4);
    }
  });
  const asph = new THREE.MeshStandardMaterial({ map: asphaltMap.clone(), roughness: 0.9 }); asph.map.needsUpdate = true;
  const walkM = new THREE.MeshStandardMaterial({ map: tileTex('#a7a49c', 'rgba(60,60,60,.35)', 4), roughness: 0.95 });
  group.add(road.mesh(asph)); group.add(walk.mesh(walkM)); group.add(paint.mesh(new THREE.MeshBasicMaterial({ color: 0xe9e9e2, toneMapped: false })));
  // река
  const water = new THREE.Mesh(new THREE.PlaneGeometry(RIV1 - RIV0, Z1 - Z0 + 800), new THREE.MeshStandardMaterial({ color: 0x3f6b74, roughness: 0.15, metalness: 0.3, envMapIntensity: 1.5 }));
  water.rotation.x = -Math.PI / 2; water.position.set((RIV0 + RIV1) / 2, 0.01, 0); group.add(water);
  // набережные — плитка; вода — препятствие (кроме мостов)
  { const ew = roads.filter((r) => !r.ns).map((r) => [r.c - r.h - r.walk, r.c + r.h + r.walk]).sort((p, q) => p[0] - q[0]); let z = Z0;
    for (const [z0, z1] of [...ew, [Z1, Z1]]) { if (z0 > z) { rect(plaza, RIV0 - 6, z, RIV0, z0); rect(plaza, RIV1, z, RIV1 + 6, z0); } z = Math.max(z, z1); } }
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
  const hroofs = [];   // вальмовые крыши малоэтажек (на аэрофото центра — коричневые и красные)
  const ROOF_C = [0x8a4a36, 0x9c3f2c, 0x7a4a3a, 0xa0523a, 0x6e5a4e];
  function building(cx, cz, sx, sz, floors, style) {
    const h = floors * FL + 1.2, glass = style.startsWith('glass'), store = glass ? glassS : floors >= 9 ? tallS : lowS;
    box(store, style, cx, h / 2, cz, sx, h, sz);
    box(store, glass ? 'stone' : style, cx, 0.6, cz, sx + 0.8, 1.2, sz + 0.8, [3.2, 30]);              // цоколь
    if (!glass && floors <= 7 && rnd() < 0.75) hroofs.push({ x: cx, y: h, z: cz, w: sx + 0.9, d: sz + 0.9, p: 0.3, c: ROOF_C[Math.floor(rnd() * ROOF_C.length)] });
    else box(lowS, 'panel', cx, h + 0.4, cz, sx + 0.4, 0.8, sz + 0.4, [3.2, 30]);                       // парапет
    boxes.push([cx - sx / 2 - 0.4, cz - sz / 2 - 0.4, cx + sx / 2 + 0.4, cz + sz / 2 + 0.4]);
    if (floors >= 9) led(cx, cz, sx, sz, h, floors);
  }

  // ---------------- «Грозный-Сити»: 7 башен по фото ----------------
  // «Феникс» — тёмное стекло, кремовые пилястры, ступенчатый верх и огромные часы;
  // гостиница — тёмная, белые рёбра, стеклянный купол; жилые — кремовые с синими стеклянными арками; «парус» — изогнутый фасад в полоску.
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xffe0b0, toneMapped: false, side: THREE.DoubleSide });
  const ledExtra = new THREE.Group(); ledExtra.visible = false; group.add(ledExtra);
  const glassBlue = new THREE.MeshStandardMaterial({ color: 0x2a5f8e, roughness: 0.08, metalness: 0.6, envMapIntensity: 1.6 });
  const creamM = new THREE.MeshStandardMaterial({ color: 0xefe6d2, roughness: 0.6 });
  const nightMats = [];   // emissive, которые ночью разгораются: [материал, сила]
  const mesh = (geo, mat, x, y, z, par = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; par.add(m); return m; };
  const block = (x0, z0, x1, z1) => boxes.push([x0, z0, x1, z1]);
  const FACES = [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]];   // нормаль (x,z) и поворот

  // кремовые пилястры по углам + центральные полосы
  const pilasters = (cx, cz, sx, sz, y0, y1, pw, mid) => {
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(tallS, 'cream', cx + a * (sx / 2 - pw / 2 + 0.3), (y0 + y1) / 2, cz + b * (sz / 2 - pw / 2 + 0.3), pw, y1 - y0, pw, [3.2, 30]);
    if (mid) for (const [nx, nz] of FACES) box(tallS, 'cream', cx + nx * (sx / 2 + 0.15), (y0 + y1) / 2, cz + nz * (sz / 2 + 0.15), nx ? 0.5 : 1.0, y1 - y0, nx ? 1.0 : 0.5, [3.2, 30]);
  };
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
  const clockM = new THREE.MeshStandardMaterial({ map: clockTex, emissiveMap: clockTex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.4 });
  nightMats.push([clockM, 0.9]);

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
  towerClock(60, 60, 26, 45);          // «Феникс», 145 м
  towerDome(112, 112, 24, 32);         // гостиница «Грозный-Сити», 120 м, стеклянный купол
  towerArch(105, 52, 22, 30);
  towerArch(60, 112, 22, 28);
  towerArch(163, 118, 20, 26);
  towerSail(162, 62, 22, 22, 30);
  building(192, 92, 16, 16, 18, 'glassB');
  rect(plaza, 30, 22, 131, 138); rect(plaza, 149, 22, 205, 138);   // площадь у башен (улица x=140 проходит между ними)

  // мечеть «Сердце Чечни» (по фото): кремовый зал, каскад серо-голубых куполов, 4 тонких минарета с тремя балконами,
  // двор-галерея с рядом маленьких куполов; ночью вся подсвечена
  {
    const mx = -80, mz = -65, W = 50, L = 50, H = 15;
    rect(plaza, mx - 44, mz - 44, mx + 44, mz + 44); rect(plaza, -142, mz - 30, mx - 40, mz + 30);
    const white = new THREE.MeshStandardMaterial({ color: 0xefe6d2, roughness: 0.55 });
    const grey = new THREE.MeshStandardMaterial({ color: 0x7e8d97, roughness: 0.35, metalness: 0.45, envMapIntensity: 1.3 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9b45a, roughness: 0.3, metalness: 0.9 });
    const winM = new THREE.MeshStandardMaterial({ color: 0x3a4652, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.4 });
    nightMats.push([winM, 1.2]);
    const mg = new THREE.Group(); mg.position.set(mx, 0, mz); group.add(mg);
    const add = (geo, mat, x, y, z) => mesh(geo, mat, x, y, z, mg);
    const half = (r, seg = 24) => new THREE.SphereGeometry(r, seg, Math.max(6, seg / 2), 0, Math.PI * 2, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(W, H, L), white, 0, H / 2, 0);
    add(new THREE.BoxGeometry(W + 2, 1.2, L + 2), white, 0, H + 0.6, 0);
    // арочные окна по фасадам (тёмные, ночью тёплые)
    const winG = new THREE.BoxGeometry(2.2, 5, 0.3), winGx = new THREE.BoxGeometry(0.3, 5, 2.2);
    for (let i = -4; i <= 4; i++) for (const sd of [-1, 1]) { add(winG, winM, i * 5, 7, sd * (L / 2 + 0.1)); add(winGx, winM, sd * (W / 2 + 0.1), 7, i * 5); }
    // каскад: барабан с окнами → главный купол; 4 полукупола; 4 угловых купола; башенки-пинакли
    add(new THREE.CylinderGeometry(13.5, 14, 6, 32), white, 0, H + 4, 0);
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; const w = add(new THREE.BoxGeometry(1.3, 2.8, 0.3), winM, Math.sin(a) * 13.7, H + 4, Math.cos(a) * 13.7); w.rotation.y = a; }
    add(half(14.3, 36), grey, 0, H + 7, 0).scale.y = 0.82;
    add(new THREE.CylinderGeometry(0.4, 0.8, 3, 10), gold, 0, H + 19.5, 0); add(new THREE.SphereGeometry(0.8, 10, 8), gold, 0, H + 21.6, 0);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) add(half(8, 24), grey, a * 14, H + 1.2, b * 14).scale.y = 0.75;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      add(new THREE.CylinderGeometry(4.6, 4.6, 2.2, 20), white, a * 17, H + 2.1, b * 17); add(half(4.7, 20), grey, a * 17, H + 3.2, b * 17);
      add(new THREE.CylinderGeometry(0.9, 1, 4, 10), white, a * 23, H + 3, b * 23); add(new THREE.ConeGeometry(1.05, 3, 10), grey, a * 23, H + 6.5, b * 23);
    }
    // минареты: высокий цоколь, тонкий ствол, три балкона, серый «карандаш»
    const MH = 62;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const tx = a * (W / 2 + 3), tz = b * (L / 2 + 3);
      add(new THREE.BoxGeometry(5, 16, 5), white, tx, 8, tz);
      add(new THREE.CylinderGeometry(1.3, 1.7, MH - 16, 16), white, tx, 16 + (MH - 16) / 2, tz);
      for (const k of [0.5, 0.7, 0.88]) {
        const by = MH * k;
        add(new THREE.CylinderGeometry(2.4, 1.4, 1.6, 16), white, tx, by, tz);
        add(new THREE.CylinderGeometry(2.45, 2.45, 0.9, 16, 1, true), white, tx, by + 1.2, tz);
        add(new THREE.CylinderGeometry(1.45, 1.45, 0.4, 16), gold, tx, by - 1.3, tz);
      }
      add(new THREE.ConeGeometry(1.5, 11, 16), grey, tx, MH + 5.5, tz);
      add(new THREE.ConeGeometry(0.15, 2.5, 6), gold, tx, MH + 12, tz);
      circles.push([mx + tx, mz + tz, 3.6]);
    }
    boxes.push([mx - W / 2 - 1, mz - L / 2 - 1, mx + W / 2 + 1, mz + L / 2 + 1]);
    // двор-галерея к западу: аркада с рядом маленьких куполов, ворота с куполом посередине
    const gx0 = -140, gx1 = mx - W / 2 - 6, gz0 = mz - 28, gz1 = mz + 28, gd = 5, gh = 6.5;
    const domeS = half(2.1, 16), arcM = new THREE.BoxGeometry(2.4, 4, 0.3), arcMx = new THREE.BoxGeometry(0.3, 4, 2.4);
    const gal = (x0, z0, x1, z1, alongX) => {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lx = x1 - x0, lz = z1 - z0;
      mesh(new THREE.BoxGeometry(lx, gh, lz), white, cx, gh / 2, cz);
      boxes.push([x0, z0, x1, z1]);
      const n = Math.floor((alongX ? lx : lz) / 5.5);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, px = alongX ? x0 + t * lx : cx, pz = alongX ? cz : z0 + t * lz;
        mesh(domeS, grey, px, gh, pz);
        if (alongX) { mesh(arcM, winM, px, 2.4, z0 - 0.1); mesh(arcM, winM, px, 2.4, z1 + 0.1); } else { mesh(arcMx, winM, x0 - 0.1, 2.4, pz); mesh(arcMx, winM, x1 + 0.1, 2.4, pz); }
      }
    };
    gal(gx0, gz0, gx1, gz0 + gd, true); gal(gx0, gz1 - gd, gx1, gz1, true);
    gal(gx0, gz0 + gd, gx0 + gd, mz - 5, false); gal(gx0, mz + 5, gx0 + gd, gz1 - gd, false);
    mesh(new THREE.BoxGeometry(gd + 2, 10, 10), white, gx0 + gd / 2, 5, mz); mesh(half(4, 20), grey, gx0 + gd / 2, 10, mz);   // ворота
    boxes.push([gx0 - 1, mz - 5, gx0 + gd + 1, mz + 5]);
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
  // ---------------- фонари ----------------
  // проспекты: двойные в разделительном газоне; улицы — на тротуарах с вылетом к дороге (в шахматном порядке);
  // у мечети и вдоль площади Грозный-Сити — парковые «шары», как на ночных фото
  const nearCross = (r, t, pad) => roads.some((o) => o.ns !== r.ns && Math.abs(t - o.c) < o.h + o.walk + pad && (r.ns ? r.c > o.a && r.c < o.b : r.c > o.a && r.c < o.b));
  const lamps = [], slamps = [], plamps = [], Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
  roads.filter((r) => r.wide).forEach((r) => { for (let t = r.a + 15; t < r.b - 3; t += 30) { if (nearCross(r, t, 4)) continue; const [x, z] = r.ns ? [r.c, t] : [t, r.c]; lamps.push({ x, z, m: new THREE.Matrix4().makeTranslation(x, 0, z) }); circles.push([x, z, 0.35]); } });
  roads.filter((r) => !r.wide).forEach((r) => {
    for (const s of [-1, 1]) for (let t = r.a + (s > 0 ? 8 : 21); t < r.b - 3; t += 26) {
      if (nearCross(r, t, 3)) continue;
      const off = r.h + r.walk - 0.45, x = r.ns ? r.c + s * off : t, z = r.ns ? t : r.c + s * off;
      if (x > RIV0 - 1 && x < RIV1 + 1) continue;
      const ang = r.ns ? (s > 0 ? Math.PI : 0) : s * Math.PI / 2;   // вылет (+x модели) — к дороге
      slamps.push({ x, z, m: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), Q.clone().setFromAxisAngle(Y, ang), ONE) }); circles.push([x, z, 0.3]);
    }
  });
  const parkLamp = (x, z) => { plamps.push({ x, z, m: new THREE.Matrix4().makeTranslation(x, 0, z) }); circles.push([x, z, 0.3]); };
  for (let t = -108; t <= -24; t += 12) { parkLamp(t, -20); parkLamp(-21, t); }                       // вдоль площади мечети
  for (let t = 32; t <= 204; t += 12) if (Math.abs(t - 140) > 10) parkLamp(t, 20);                                            // Грозный-Сити вдоль проспекта Путина
  for (let t = 24; t <= 136; t += 12) { parkLamp(28, t); }                                            // …и вдоль Кадырова
  const poleM = new THREE.MeshStandardMaterial({ color: 0x3a3e42, metalness: 0.5, roughness: 0.5 });
  const lampHead = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd08a, emissiveIntensity: 0.4 });
  const globeM = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, emissive: 0xdfe9ff, emissiveIntensity: 0.3, roughness: 0.3 });
  const poleG = new THREE.CylinderGeometry(0.1, 0.14, 9, 6); poleG.translate(0, 4.5, 0);
  const headG = new THREE.BoxGeometry(6, 0.25, 0.45); headG.translate(0, 9, 0);
  instancedChunks(group, poleG, poleM, lamps, true, false, 280);
  instancedChunks(group, headG, lampHead, lamps, false, false, 280);
  // уличный: столб 7.5 м, кронштейн 1.8 м к дороге, плоская голова
  const sPoleG = new THREE.CylinderGeometry(0.08, 0.12, 7.6, 6); sPoleG.translate(0, 3.8, 0);
  const sArmG = new THREE.BoxGeometry(1.9, 0.1, 0.1); sArmG.translate(0.95, 7.45, 0);
  const sHeadG = new THREE.BoxGeometry(0.9, 0.18, 0.36); sHeadG.translate(1.85, 7.35, 0);
  instancedChunks(group, sPoleG, poleM, slamps, true, false, 220);
  instancedChunks(group, sArmG, poleM, slamps, false, false, 160);
  instancedChunks(group, sHeadG, lampHead, slamps, false, false, 220);
  // парковые: тёмный столб 4.2 м с тремя шарами
  const pPoleG = new THREE.CylinderGeometry(0.07, 0.1, 4.2, 6); pPoleG.translate(0, 2.1, 0);
  instancedChunks(group, pPoleG, poleM, plamps, true, false, 200);
  for (const [dx, dy] of [[-0.45, 3.9], [0.45, 3.9], [0, 4.45]]) { const g = new THREE.SphereGeometry(0.26, 8, 6); g.translate(dx, dy, 0); instancedChunks(group, g, globeM, plamps, false, false, 260); }

  // вальмовые крыши (пирамида на 4 ската, черепица)
  {
    const hG = new THREE.ConeGeometry(0.71, 1, 4, 1); hG.rotateY(Math.PI / 4); hG.translate(0, 0.5, 0);
    { const uv = hG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 16, uv.getY(i) * 5); }
    const rt = roofTex('tile'); rt.wrapS = rt.wrapT = THREE.RepeatWrapping;
    const hit = hroofs.map((r) => ({ x: r.x, z: r.z, m: new THREE.Matrix4().compose(new THREE.Vector3(r.x, r.y, r.z), new THREE.Quaternion(), new THREE.Vector3(r.w, Math.min(r.w, r.d) * r.p, r.d)), c: new THREE.Color(r.c) }));
    instancedChunks(group, hG, new THREE.MeshStandardMaterial({ map: rt, roughness: 0.8 }), hit, true, true, 330);
  }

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
    ledExtra.visible = n > 0.3; ledMat.color.setRGB(1, 0.88, 0.69).multiplyScalar(0.6 + n * 1.4);
    for (const [m, k] of nightMats) m.emissiveIntensity = n * k;
    globeM.emissiveIntensity = 0.3 + n * 3;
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

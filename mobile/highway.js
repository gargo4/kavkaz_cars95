// ===================================================== Режим «Шашки»: бесконечная трасса
// Прямая трасса на 4 полосы вдоль +z. Дорога, земля, отбойники, фонари и пейзаж «катятся» за машиной:
// всё привязано к шагу 36 м и перестраивается, когда машина проезжает очередные 36 м (новые объекты появляются
// впереди, старые исчезают сзади). Иногда — тоннели (сквозь холм, с лампами на стенах).
// Поток: односторонний (4 полосы в нашу сторону) или двусторонний (2 + 2, встречка слева, двойная сплошная).

const HW = { LW: 3.6, HALF: 9.2, RAIL: 9.7, STEP: 36, BACK: 36, AHEAD: 396 };   // сзади камеры почти ничего не держим

function hwHash(i, k) { let h = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(k + 77, 0x165667b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return ((h >>> 0) % 100000) / 100000; }

function* buildHighway(asphaltMap, lowSpec) {
  const group = new THREE.Group();
  yield;
  const STEP = HW.STEP, LEN = HW.BACK + HW.AHEAD + STEP;
  yield;
  const cvs = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
  yield;
  const tex = (c, rx, ry, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
  yield;
  const rnd0 = mapRand(4242);
  yield;

  // ---- дорога: текстура на всю ширину (18.4 м) × 12 м длины; разметка для одно- и двустороннего потока ----
  const roadC = (two) => cvs(256, 512, (g, w, h) => {
    g.fillStyle = '#3b3d40'; g.fillRect(0, 0, w, h); noise(g, 0, 0, w, h, 30, rnd0);
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(0,0,0,${0.04 + rnd0() * 0.06})`; g.fillRect(rnd0() * w, rnd0() * h, 2 + rnd0() * 30, 2 + rnd0() * 40); }
    const X = (x) => (x + HW.HALF) / (2 * HW.HALF) * w, lw = 0.2 / (2 * HW.HALF) * w;
    g.fillStyle = 'rgba(0,0,0,.18)'; for (const lx of [-3.6, 3.6]) g.fillRect(X(lx) - 22, 0, 10, h); for (const lx of [-3.6, 3.6]) g.fillRect(X(lx) + 12, 0, 10, h);   // накатанные колеи
    g.fillStyle = '#e9e9e2';
    for (const ex of [-7.2, 7.2]) g.fillRect(X(ex) - lw / 2, 0, lw, h);                       // края проезжей части
    for (const lx of [-3.6, 3.6]) g.fillRect(X(lx) - lw / 2, 0, lw, 128);                    // прерывистая между рядами
    if (two) { g.fillRect(X(-0.12) - lw / 2, 0, lw, h); g.fillRect(X(0.12) - lw / 2, 0, lw, h); }   // двойная сплошная
    else g.fillRect(X(0) - lw / 2, 0, lw, 128);
  });
  yield;
  const roadM = new THREE.MeshStandardMaterial({ map: tex(roadC(false), 1, LEN / 12), roughness: 0.92 });
  yield;
  roadM.userData.snowMul = 0.35;
  yield;
  const roadTex = { one: roadM.map, two: tex(roadC(true), 1, LEN / 12) };
  yield;
  const roll = new THREE.Group();
  yield; group.add(roll);
  yield;   // всё «катящееся» — сдвигается шагами по 36 м
  { const g = new THREE.PlaneGeometry(2 * HW.HALF, LEN); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, roadM); m.position.set(0, 0.02, (HW.AHEAD - HW.BACK + STEP) / 2); m.receiveShadow = true; roll.add(m); }
  yield;
  // обочины (гравий) и земля
  const grassC = cvs(256, 256, (g, w, h) => { g.fillStyle = '#5d7a3a'; g.fillRect(0, 0, w, h); for (let k = 0; k < 900; k++) { g.fillStyle = rnd0() < 0.5 ? 'rgba(40,60,20,.35)' : 'rgba(150,170,90,.25)'; g.fillRect(rnd0() * w, rnd0() * h, 2, 3 + rnd0() * 5); } });
  yield;
  { const g = new THREE.PlaneGeometry(600, LEN); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, Object.assign(new THREE.MeshStandardMaterial({ map: tex(grassC, 50, LEN / 12), roughness: 1 }), { userData: { grassVar: 1 } })); m.position.set(0, -0.02, (HW.AHEAD - HW.BACK + STEP) / 2); m.receiveShadow = true; roll.add(m); }
  yield;
  { const g = new THREE.PlaneGeometry(3.2, LEN); g.rotateX(-Math.PI / 2); const gm = new THREE.MeshStandardMaterial({ color: 0x8a8274, roughness: 1 });
    for (const s of [-1, 1]) { yield; const m = new THREE.Mesh(g, gm); m.position.set(s * (HW.HALF + 1.4), 0.005, (HW.AHEAD - HW.BACK + STEP) / 2); m.receiveShadow = true; roll.add(m); } }
  yield;
  // отбойники: балка + стойки через 4 м
  const railM = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 0.6, roughness: 0.35 });
  yield;
  for (const s of [-1, 1]) { yield; const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, LEN), railM); m.position.set(s * HW.RAIL, 0.72, (HW.AHEAD - HW.BACK + STEP) / 2); m.castShadow = true; roll.add(m); }
  yield;
  {
    const n = Math.floor(LEN / 4) * 2, post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), new THREE.MeshStandardMaterial({ color: 0x8d9096, metalness: 0.4, roughness: 0.5 }), n);
    const m4 = new THREE.Matrix4(); let i = 0;
    for (let z = -HW.BACK; z < HW.AHEAD + STEP; z += 4) for (const s of [-1, 1]) { yield; m4.makeTranslation(s * (HW.RAIL + 0.1), 0.4, z); post.setMatrixAt(i++, m4); }
    post.count = i; roll.add(post);
  }
  yield;

  // ---- тоннели: детерминированно по мировой координате (шаги по 36 м) ----
  const tunnels = [];
  yield;   // [z0, z1]
  let tNext = 540;
  yield;
  const ensureTunnels = (zMax) => { while (tNext < zMax) { const len = STEP * (5 + Math.floor(hwHash(tunnels.length, 3) * 7)); tunnels.push([tNext, tNext + len]); tNext += len + STEP * (14 + Math.floor(hwHash(tunnels.length, 9) * 18)); } };
  yield;
  const inTunnel = (z, pad = 0) => tunnels.some(([a, b]) => z > a - pad && z < b + pad);
  yield;

  // ---- пейзаж по слотам (36 м): фонари, деревья, дома, щиты; InstancedMesh, перестраиваются при сдвиге ----
  const SLOTS = Math.ceil(LEN / STEP) + 1;
  yield;
  const inst = (geo, mat, n, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = shadow; m.receiveShadow = false; m.count = 0; m.frustumCulled = false; group.add(m); return m; };
  yield;
  const poleM = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.5, roughness: 0.4 });
  yield;
  const headM = new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffc070, emissiveIntensity: 0 });
  yield;
  const poleI = inst(new THREE.CylinderGeometry(0.11, 0.16, 9, 6), poleM, SLOTS);
  yield;
  const armI = inst(new THREE.BoxGeometry(2.6, 0.12, 0.14), poleM, SLOTS);
  yield;
  const headI = inst(new THREE.BoxGeometry(0.9, 0.18, 0.4), headM, SLOTS, false);
  yield;
  const trunkI = inst(new THREE.CylinderGeometry(0.16, 0.24, 2.2, 5), new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 1 }), SLOTS * 8);
  yield;
  const crownI = inst(new THREE.IcosahedronGeometry(1.8, 0), new THREE.MeshStandardMaterial({ color: 0x3f6a2c, roughness: 1, flatShading: true }), SLOTS * 8);
  yield;
  const pineI = inst(new THREE.ConeGeometry(1.6, 5.5, 6), new THREE.MeshStandardMaterial({ color: 0x2c4a25, roughness: 1, flatShading: true }), SLOTS * 6);
  yield;
  const houseCols = [0xe8dcc4, 0xd8c3a0, 0xf0e9dc, 0xc9b28f, 0xbfc6c9];
  yield;
  const houseI = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), SLOTS * 3);
  yield;
  const roofSh = new THREE.Shape();
  yield; roofSh.moveTo(-0.5, 0);
  yield; roofSh.lineTo(0.5, 0);
  yield; roofSh.lineTo(0, 1);
  yield; roofSh.lineTo(-0.5, 0);
  yield;
  const roofG = new THREE.ExtrudeGeometry(roofSh, { depth: 1, bevelEnabled: false });
  yield; roofG.translate(0, -0.5, -0.5);
  yield;   // двускатная крыша, конёк вдоль z
  const roofI = inst(roofG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), SLOTS * 3);
  yield;
  const fenceI = inst(new THREE.BoxGeometry(0.12, 1.6, 1), new THREE.MeshStandardMaterial({ color: 0x8c6b4a, roughness: 1 }), SLOTS * 3);
  yield;
  // рекламные щиты (свои картинки)
  const adC = (i) => cvs(256, 128, (g, w, h) => {
    const A = [['#1f8a43', '#ffffff', 'ШИНОМОНТАЖ 24', 'ЧЕРЕЗ 2 КМ'], ['#c8302c', '#ffffff', 'ШАУРМА «ЛЕГЕНДА»', 'ПОВЕРНИ НАПРАВО'], ['#123a6b', '#ffd36a', 'АВТОЗВУК · ТЮНИНГ', 'ЗАНИЖЕНИЕ ОТ 5000'], ['#2b3138', '#38e07a', 'КАВКАЗ FM', 'ЛЕЗГИНКА НОН-СТОП']][i];
    g.fillStyle = A[0]; g.fillRect(0, 0, w, h); g.fillStyle = A[1]; g.textAlign = 'center'; g.font = 'bold 26px Arial, sans-serif'; g.fillText(A[2], w / 2, 56); g.font = 'bold 18px Arial, sans-serif'; g.fillText(A[3], w / 2, 92);
    g.strokeStyle = A[1]; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  });
  yield;
  const adI = [0, 1, 2, 3].map((i) => inst(new THREE.PlaneGeometry(8, 4), new THREE.MeshStandardMaterial({ map: tex(adC(i), 1, 1), roughness: 0.7, side: THREE.DoubleSide }), SLOTS, false));
  yield;
  const adPostI = inst(new THREE.BoxGeometry(0.3, 6, 0.3), poleM, SLOTS * 2);
  yield;
  // километровые знаки (зелёные указатели) — раз в 1 км над дорогой
  const signC = cvs(512, 160, (g, w, h) => { g.fillStyle = '#16794a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#fff'; g.font = 'bold 44px Arial, sans-serif'; g.textAlign = 'left'; g.fillText('↑ ГРОЗНЫЙ', 36, 70); g.fillText('↑ ГУДЕРМЕС', 36, 128); });
  yield;
  const signI = inst(new THREE.PlaneGeometry(9, 2.8), new THREE.MeshStandardMaterial({ map: tex(signC, 1, 1), roughness: 0.6, side: THREE.DoubleSide }), 4, false);
  yield;
  const gantryI = inst(new THREE.BoxGeometry(1, 1, 1), poleM, 12);
  yield;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  yield;
  const put = (im, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, col) => { e3.set(0, ry, 0); q.setFromEuler(e3); m4.compose(v3.set(x, y, z), q, s3.set(sx, sy, sz)); const i = im.count++; im.setMatrixAt(i, m4); if (col !== undefined) im.setColorAt(i, new THREE.Color(col)); };
  yield;
  const lights = [];
  yield;
  let two = false;
  yield;

  // тоннели: группа на каждый (стены, потолок, лампы, портал с холмом)
  const tunM = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.8 });
  yield;
  const tileC = cvs(128, 128, (g, w, h) => { g.fillStyle = '#e8e6df'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.12)'; for (let k = 0; k < w; k += 16) { g.fillRect(k, 0, 1, h); g.fillRect(0, k, w, 1); } g.fillStyle = '#2b3138'; g.fillRect(0, 96, w, 32); g.fillStyle = '#f2c94c'; g.fillRect(0, 92, w, 4); });
  yield;
  const tileM = new THREE.MeshStandardMaterial({ map: tex(tileC, 10, 1), roughness: 0.6 });
  yield;
  const ceilM = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.95, side: THREE.DoubleSide });
  yield;
  const tlampM = new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffb050, emissiveIntensity: 1.6 });
  yield;
  const hillM = new THREE.MeshStandardMaterial({ color: 0x55703a, roughness: 1, flatShading: true });
  yield;
  const rockM = new THREE.MeshStandardMaterial({ color: 0x8a8070, roughness: 1, flatShading: true });
  yield;
  const tunObjs = new Map(), signTex = {};
  yield;
  const makeTunnel = ([z0, z1]) => {
    const g = new THREE.Group(), L = z1 - z0, zm = (z0 + z1) / 2, W = HW.RAIL + 0.5;
    const ad = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
    for (const s of [-1, 1]) { const w = ad(new THREE.BoxGeometry(0.8, 7, L), tileM, s * (W + 0.4), 3.5, zm); w.material = tileM; }
    tileM.map.repeat.set(L / 12, 1);
    ad(new THREE.BoxGeometry(2 * W + 1.6, 0.8, L), ceilM, 0, 7.4, zm);
    // лампы двумя линиями под потолком
    const n = Math.floor(L / 6), lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.12, 2.4), tlampM, n * 2); let i = 0;
    for (let k = 0; k < n; k++) for (const s of [-1, 1]) { m4.makeTranslation(s * (W - 1.2), 6.9, z0 + 3 + k * 6); lamps.setMatrixAt(i++, m4); }
    lamps.count = i; g.add(lamps);
    // холм над тоннелем и порталы
    const hill = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, L, 14, 1, true, Math.PI / 2, Math.PI), hillM);
    hill.rotation.x = Math.PI / 2; hill.position.set(0, 0, zm); hill.scale.set(70, 1, 26); hill.castShadow = false; g.add(hill);
    // торцы холма: полуэллипс с проёмом тоннеля
    const sh = new THREE.Shape(); sh.moveTo(-70, 0); for (let k = 0; k <= 14; k++) { const a = Math.PI - k / 14 * Math.PI; sh.lineTo(Math.cos(a) * 70, Math.sin(a) * 26); }
    const hole = new THREE.Path(); hole.moveTo(-W - 0.8, 0); hole.lineTo(-W - 0.8, 7.8); hole.lineTo(W + 0.8, 7.8); hole.lineTo(W + 0.8, 0); hole.lineTo(-W - 0.8, 0); sh.holes.push(hole);
    const faceG = new THREE.ShapeGeometry(sh);
    for (const pz of [z0, z1]) { const f = new THREE.Mesh(faceG, new THREE.MeshStandardMaterial({ color: 0x55703a, roughness: 1, side: THREE.DoubleSide })); f.position.set(0, 0, pz); g.add(f); }
    for (const [pz, dz] of [[z0, -1], [z1, 1]]) {
      ad(new THREE.BoxGeometry(2 * W + 8, 4.5, 1.6), rockM, 0, 10, pz + dz * 0.4);                     // перемычка над въездом
      for (const s of [-1, 1]) ad(new THREE.BoxGeometry(6, 14, 1.6), rockM, s * (W + 3.8), 7, pz + dz * 0.4);
      const st = signTex[L] || (signTex[L] = cvs(512, 96, (gg, w, h) => { gg.fillStyle = '#16794a'; gg.fillRect(0, 0, w, h); gg.fillStyle = '#fff'; gg.font = 'bold 54px Arial, sans-serif'; gg.textAlign = 'center'; gg.fillText('ТОННЕЛЬ  ' + (L / 1000).toFixed(2).replace('.', ',') + ' км', w / 2, 66); }));
      const sm = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshStandardMaterial({ map: tex(st, 1, 1), roughness: 0.6 })); sm.position.set(0, 9.4, pz + dz * 1.25); if (dz < 0) sm.rotation.y = Math.PI; g.add(sm);
    }
    group.add(g); return g;
  };
  yield;

  // настоящие деревья (если загрузились): вблизи — модели, дальше — спрайты; список меняется при перестройке слотов
  const hwItems = [];
  yield;
  let hwForest = null;
  yield;
  if (typeof FOREST !== 'undefined' && FOREST.lib) {
    const cap = []; for (let i = 0; i < SLOTS * 8; i++) for (const kind of ['oak', 'plane', 'locust', 'poplar', 'pine', 'birch']) cap.push({ x: 0, z: 0, kind, s: 1, rot: 0 });
    hwForest = new Forest(group, cap, lowSpec); hwForest.items = hwItems;
  }
  yield;
  const HW_ROUND = ['oak', 'plane', 'locust', 'birch', 'oak', 'poplar'];
  yield;
  let slot0 = null;
  yield;
  const rebuild = (k0) => {
    hwItems.length = 0;
    roll.position.z = k0 * STEP;
    for (const im of [poleI, armI, headI, trunkI, crownI, pineI, houseI, roofI, fenceI, adPostI, signI, gantryI, ...adI]) im.count = 0;
    lights.length = 0;
    ensureTunnels((k0 + SLOTS + 2) * STEP);
    for (let k = k0 - HW.BACK / STEP; k <= k0 + HW.AHEAD / STEP; k++) {
      const z = k * STEP, r = (j) => hwHash(k, j);
      // фонарь: стороны чередуются, кронштейн над дорогой
      if (!inTunnel(z, 6)) {
        const s = k % 2 ? 1 : -1, px = s * (HW.RAIL + 0.9);
        put(poleI, px, 4.5, z); put(armI, px - s * 1.2, 8.9, z); put(headI, px - s * 2.3, 8.8, z);
        lights.push([px - s * 2.3, 8.8, z]);
      }
      // километровый указатель — П-образная рама над дорогой
      if (k % 28 === 0 && !inTunnel(z, 30)) {
        for (const s of [-1, 1]) put(gantryI, s * (HW.RAIL + 0.8), 3.6, z, 0.3, 7.2, 0.3);
        put(gantryI, 0, 7.1, z, 2 * HW.RAIL + 2, 0.3, 0.3);
        put(signI, -4.6, 5.6, z - 0.2, 1, 1, 1, Math.PI); put(signI, 4.6, 5.6, z + (two ? 0.2 : -0.2), 1, 1, 1, two ? 0 : Math.PI);
      }
      if (inTunnel(z, 20)) continue;
      for (const s of [-1, 1]) {
        // деревья: лесополоса или редкие
        const nT = Math.floor(r(s + 10) * (r(40) < 0.4 ? 7 : 3));
        for (let t = 0; t < nT; t++) {
          const x = s * (15 + r(t * 3 + s + 20) * (lowSpec ? 40 : 70)), tz = z + r(t * 5 + s + 31) * STEP, sc = 0.7 + r(t + 50 + s) * 0.8;
          if (hwForest) { hwItems.push({ x, z: tz, kind: r(t + 60 + s) < 0.45 ? 'pine' : HW_ROUND[Math.floor(r(t + 70) * HW_ROUND.length)], s: 0.75 + sc * 0.35, rot: r(t + 71) * 6.28 }); continue; }
          if (r(t + 60 + s) < 0.45) put(pineI, x, 2.7 * sc, tz, sc, sc, sc);
          else { put(trunkI, x, 1.1 * sc, tz, sc, sc, sc); put(crownI, x, 3.2 * sc, tz, sc, sc * 1.1, sc, r(t + 70) * 3); }
        }
        // дома (посёлок вдоль трассы)
        if (r(s + 80) < 0.22) {
          const nH = 1 + Math.floor(r(s + 81) * 3);
          for (let hh = 0; hh < nH; hh++) {
            const x = s * (28 + r(hh + 82 + s) * 50), hz = z + hh * 12 + r(hh + 83) * 4, w = 7 + r(hh + 84) * 5, d = 8 + r(hh + 85) * 4, hgt = 3 + (r(hh + 86) < 0.3 ? 3 : 0);
            put(houseI, x, hgt / 2, hz, w, hgt, d, 0, houseCols[Math.floor(r(hh + 87) * houseCols.length)]);
            put(roofI, x, hgt + 1, hz, w + 0.6, 2, d + 0.6, 0, [0x8b3a2a, 0x5c6b78, 0x3f5d3a, 0x9a8f80][Math.floor(r(hh + 88) * 4)]);
            put(fenceI, x - s * (w / 2 + 3), 0.8, hz, 1, 1, d + 6);
          }
        }
        // рекламный щит
        if (r(s + 90) < 0.09) {
          const x = s * (HW.RAIL + 6 + r(s + 91) * 4), az = z + 10, which = Math.floor(r(s + 92) * 4);
          put(adPostI, x - 2.5, 3, az); put(adPostI, x + 2.5, 3, az);
          put(adI[which], x, 7.5, az, 1, 1, 1, Math.PI);
        }
      }
    }
    for (const im of [poleI, armI, headI, trunkI, crownI, pineI, houseI, roofI, fenceI, adPostI, signI, gantryI, ...adI]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    // тоннели в окне — показать, вышедшие — убрать
    const zA = (k0 - HW.BACK / STEP) * STEP - 60, zB = (k0 + HW.AHEAD / STEP) * STEP + 60;
    for (const t of tunnels) {
      const vis = t[1] > zA && t[0] < zB, has = tunObjs.get(t);
      if (vis && !has) tunObjs.set(t, makeTunnel(t));
      if (!vis && has) { group.remove(has); has.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); tunObjs.delete(t); }
    }
  };
  yield;
  // дальние горы — едут вместе с камерой (фон)
  const mts = new THREE.Group();
  yield; group.add(mts);
  yield;
  { const mm = new THREE.MeshStandardMaterial({ color: 0x6f7f8f, roughness: 1, flatShading: true }), sm = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 1, flatShading: true });
    for (let k = 0; k < 18; k++) { yield;
      const s = k % 2 ? 1 : -1, h = 50 + rnd0() * 80, R = h * 1.3, x = s * (R + 90 + rnd0() * 140), z = -80 + rnd0() * 520;   // подошва горы не ближе 90 м от трассы
      const m = new THREE.Mesh(new THREE.ConeGeometry(R, h, 7), mm); m.position.set(x, h / 2 - 4, z); m.rotation.y = rnd0() * 3; mts.add(m);
      if (h > 110) { const c = new THREE.Mesh(new THREE.ConeGeometry(h * 0.36, h * 0.26, 7), sm); c.position.set(x, h - 4 - h * 0.13, z); c.rotation.y = m.rotation.y; mts.add(c); }
    } }
  yield;

  const boxes = [[-HW.RAIL - 1, -300, -HW.RAIL + 0.05, 300], [HW.RAIL - 0.05, -300, HW.RAIL + 1, 300]];
  yield;
  const update = (camera) => {
    const cz = camera.position.z, k0 = Math.floor(cz / STEP);
    if (k0 !== slot0) { slot0 = k0; rebuild(k0); if (hwForest) hwForest.tick = 0; }
    if (hwForest) hwForest.update(camera);
    mts.position.z = cz;
    boxes[0][1] = boxes[1][1] = cz - 300; boxes[0][3] = boxes[1][3] = cz + 300;
  };
  yield;
  const setNight = (n) => { headM.emissiveIntensity = n * 2.4; };
  yield;
  const setFlow = (isTwo) => { if (two === isTwo && slot0 !== null) return; two = isTwo; roadM.map = isTwo ? roadTex.two : roadTex.one; roadM.needsUpdate = true; if (slot0 !== null) rebuild(slot0); };
  yield;
  update({ position: { z: 0 } });
  yield;
  return { group, boxes, circles: [], spawn: [-1.8, 0, 0], fogFar: 380, update, setNight, lights, hw: true, endless: true, setFlow, inTunnel };
}

// ===================================================== Поток машин и очки
// Очки: езда на скорости (от 60 км/ч), «впритирку» (обгон/встречная машина в метре от тебя) — комбо до ×10,
// встречка в двустороннем потоке — всё ×2. Удар — комбо сгорает; сильный удар — заезд окончен.
class Rush {
  constructor(scene, traffic) { this.scene = scene; this.traffic = traffic; this.cars = []; this.on = false; this.opts = { two: false, dens: 1, lc: true }; this.reset(); }
  reset() { this.score = 0; this.combo = 0; this.comboT = 0; this.dist = 0; this.near = 0; this.oncT = 0; this.maxKmh = 0; this.over = false; this.spawnT = 0; }
  lanesFor(dir) { return this.opts.two ? (dir > 0 ? [-5.4, -1.8] : [1.8, 5.4]) : [-5.4, -1.8, 1.8, 5.4]; }
  // машины не создаём и не удаляем на ходу (это и давало подвисания): уехавшие прячем в пул и ставим заново впереди
  clear() { this.cars.forEach((c) => this._free(c)); this.cars = []; }
  _free(c) { c.obj.visible = false; (this.pool || (this.pool = [])).push(c.p); }
  _take(T) {
    const pool = this.pool || (this.pool = []);
    let tp = null, tot = 0; T.forEach((t) => { tot += t.m.w; }); let r = Math.random() * tot; for (const t of T) { r -= t.m.w; if (r <= 0) { tp = t; break; } } tp = tp || T[0];
    let i = pool.findIndex((p) => p.tp === tp); if (i < 0 && pool.length > 6) i = 0;   // нужной модели нет — берём любую из запаса
    if (i >= 0) { const p = pool.splice(i, 1)[0]; p.obj.visible = true; return p; }
    const obj = tp.obj.clone(true), paint = [], shadow = [];
    obj.traverse((o) => { if (!o.isMesh) return; if (o.material && o.material.name === 'paint') { o.material = o.material.clone(); paint.push(o.material); } if (o.castShadow) shadow.push(o); });
    this.scene.add(obj); return { obj, tp, paint, shadow, sh: true };
  }
  get max() { return [9, 15, 22][this.opts.dens]; }
  // сколько машин одного направления может идти «в ряд» (в окне ±24 м): всегда остаётся свободный ряд, чтобы пролететь
  limit() { return this.opts.two ? 1 : 2; }
  rowCount(dir, z, exceptLane, skip) { let n = 0; for (const o of this.cars) if (o !== skip && o.dir === dir && Math.abs(o.z - z) < 24 && (exceptLane === undefined || Math.abs(o.tx - exceptLane) > 1)) n++; return n; }
  _spawn(vz, first) {
    const T = this.traffic.templates; if (!T || !T.length) return;
    const dir = this.opts.two && Math.random() < 0.45 ? -1 : 1, lanes = this.lanesFor(dir), lane = lanes[Math.floor(Math.random() * lanes.length)];
    const z = vz + (first ? 40 + Math.random() * 320 : 240 + Math.random() * 120);
    if (this.cars.some((c) => Math.abs(c.x - lane) < 2 && Math.abs(c.z - z) < 24)) return;
    if (this.rowCount(dir, z) >= this.limit()) return;   // не ставим «стену» поперёк дороги
    const p = this._take(T), obj = p.obj, tp = p.tp, col = TRAFFIC_PAINT[Math.floor(Math.random() * TRAFFIC_PAINT.length)];
    p.paint.forEach((m) => m.color.setHex(col));
    const big = tp.m.id === 'sprinter', vmax = (big ? 15 : 17) + Math.random() * (dir > 0 ? 7 : 9);
    const c = { obj, p, x: lane, tx: lane, z, dir, v: vmax, vmax, passed: false, hit: false, lcT: 3 + Math.random() * 8, big };
    obj.position.set(lane, 0, z); obj.rotation.y = dir > 0 ? 0 : Math.PI; this.cars.push(c);
  }
  start(map, opts) {
    Object.assign(this.opts, opts); this.map = map; map.setFlow(this.opts.two);
    this.clear(); this.reset(); this.on = true; this.pending = true;
  }
  stop() { this.clear(); this.on = false; }
  update(dt, veh, ui) {
    if (!this.on) return;
    if (this.pending) {
      const T = this.traffic.templates; if (!T) return; this.pending = false;
      const pool = this.pool || (this.pool = []), need = this.max + 4 - pool.length - this.cars.length;   // запас машин создаём один раз — на старте
      if (need > 0) { const tmp = []; for (let k = 0; k < need; k++) { this.pool = []; tmp.push(this._take(T)); } this.pool = pool; tmp.forEach((p) => { p.obj.visible = false; pool.push(p); }); }
      for (let k = 0; k < this.max; k++) this._spawn(veh.z, true);
    }
    const vz = veh.z;
    // поток
    if (this.cars.length < this.max && (this.spawnT -= dt) <= 0) { this._spawn(vz, false); this.spawnT = 0.25; }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (c.z < vz - 16 || c.z > vz + 400) { this._free(c); this.cars.splice(i, 1); continue; }   // проехала за камеру — сразу убираем
      { const near = Math.abs(c.z - vz) < 45; if (near !== c.p.sh) { c.p.sh = near; c.p.shadow.forEach((o) => { o.castShadow = near; }); } }   // тени — только у машин рядом
      // держим дистанцию до впереди идущего в своём ряду
      let gap = 1e9, lead = null;
      for (const o of this.cars) { if (o === c || o.dir !== c.dir || Math.abs(o.x - c.x) > 2.2) continue; const d = (o.z - c.z) * c.dir; if (d > 0 && d < gap) { gap = d; lead = o; } }
      let want = c.vmax; if (lead && gap < 30) want = Math.min(want, lead.v * (gap < 14 ? 0.8 : 1));
      // рядом в соседних рядах уже есть машины на пределе — задний сбрасывает скорость и отстаёт, чтобы ряд не закрылся
      {
        let n = 0, front = 0, minV = 1e9;
        for (const o of this.cars) if (o !== c && o.dir === c.dir && Math.abs(o.tx - c.tx) > 1 && Math.abs(o.z - c.z) < 30) { n++; if ((o.z - c.z) * c.dir > 0) { front++; minV = Math.min(minV, o.v); } }
        if (n >= this.limit() && front > 0) want = Math.min(want, minV - 3);
      }
      if (c.hit) want = Math.max(0, c.v - 12 * dt);
      c.v += Math.max(-9 * dt, Math.min(3 * dt, want - c.v));
      // перестроения (в своём направлении, если соседний ряд свободен)
      if (this.opts.lc && !c.hit && (c.lcT -= dt) <= 0) {
        c.lcT = 4 + Math.random() * 9;
        const L = this.lanesFor(c.dir), li = L.indexOf(c.tx), cand = [L[li - 1], L[li + 1]].filter((x) => x !== undefined);
        const nx = cand[Math.floor(Math.random() * cand.length)];
        const free = nx !== undefined && !this.cars.some((o) => o !== c && Math.abs(o.x - nx) < 2.4 && Math.abs(o.z - c.z) < 16) && this.rowCount(c.dir, c.z, nx, c) + 1 <= this.limit();   // перестроение не должно закрыть последний свободный ряд
        if (free && (Math.abs(veh.x - nx) > 2.6 || Math.abs(veh.z - c.z) > 25)) c.tx = nx;
      }
      const dx = c.tx - c.x; c.x += Math.sign(dx) * Math.min(Math.abs(dx), 2.2 * dt);
      c.z += c.dir * c.v * dt;
      c.obj.position.set(c.x, 0, c.z); c.obj.rotation.y = (c.dir > 0 ? 0 : Math.PI) + Math.sign(dx) * Math.min(0.12, Math.abs(dx) * 0.2) * c.dir;
      // очки «впритирку»: машина прошла мимо (по z), а сбоку было меньше метра
      const rel = c.z - vz;
      if (!c.passed && rel < -1 && !c.hit) {
        c.passed = true;
        const side = Math.abs(c.x - veh.x);
        if (side < 3.9 && veh.speed > 19) {   // соседний ряд — «близко», ближе 2,7 м между центрами — «впритирку» (×2)
          this.combo = Math.min(10, this.combo + 1); this.comboT = 4; this.near++;
          const onc = c.dir < 0, tight = side < 2.7, pts = Math.round((onc ? 100 : 50) * (tight ? 2 : 1) * this.combo * (veh.speed > 33 ? 1.5 : 1));
          this.score += pts; ui.pop((onc ? 'ВСТРЕЧНАЯ ' : '') + (tight ? 'ВПРИТИРКУ' : 'БЛИЗКО') + ' +' + pts + (this.combo > 1 ? '  ×' + this.combo : ''), onc ? '#ffb020' : tight ? '#ff5ad1' : '#38e07a');
        }
      }
    }
    // очки за скорость и встречку
    const kmh = veh.speed * 3.6; this.maxKmh = Math.max(this.maxKmh, kmh);
    const onc = this.opts.two && veh.x > 0.4 && kmh > 60;
    if (onc) this.oncT += dt;
    if (kmh > 60) this.score += dt * (kmh - 50) / 4 * (onc ? 2 : 1) * (1 + this.combo * 0.1);
    if (veh.speed > 0) this.dist += veh.speed * dt * Math.cos(veh.heading);
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 0;
    ui.hud(Math.floor(this.score), this.combo, this.comboT / 4, onc, kmh);
  }
  // столкновения с потоком (как у обычного трафика: два круга на машину)
  collide(veh, cfg) {
    let hit = 0; const r0 = (cfg.width || 1.8) * 0.5;
    for (const c of this.cars) {
      const fx = Math.sin(c.obj.rotation.y), fz = Math.cos(c.obj.rotation.y), ext = c.big ? 1.9 : 1.3;
      for (const off of [ext, -ext]) {
        const cx = c.x + fx * off, cz = c.z + fz * off, dx = veh.x - cx, dz = veh.z - cz, d = Math.hypot(dx, dz), rr = r0 + 1.0;
        if (d < rr && d > 1e-4) {
          const nx = dx / d, nz = dz / d, p = rr - d; veh.x += nx * p * 0.7; veh.z += nz * p * 0.7; c.x -= nx * p * 0.3; c.tx = c.x;
          const sh = Math.sin(veh.heading), ch = Math.cos(veh.heading);
          // скорость машины потока учитываем: удар — по относительной скорости
          const cvx = 0, cvz = c.dir * c.v;
          let vx = veh.u * sh + veh.v * ch - cvx, vz = veh.u * ch - veh.v * sh - cvz; const vn = vx * nx + vz * nz;
          if (vn < 0) { vx -= nx * vn * 1.3; vz -= nz * vn * 1.3; vx += cvx; vz += cvz; veh.u = vx * sh + vz * ch; veh.v = vx * ch - vz * sh; hit = Math.max(hit, -vn); }
          c.hit = true;
        }
      }
    }
    return hit;
  }
}

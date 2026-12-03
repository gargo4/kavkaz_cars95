// Мобильная/артефактная версия: классический скрипт, THREE r128 из глобала.
// Физика (Vehicle), конфиги и звук подставляются сборщиком выше этого кода.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (isTouch) document.body.classList.add('touch');

  if (!window.THREE) {
    $('loadmsg').style.display = 'block';
    $('loadmsg').textContent = 'Не удалось загрузить Three.js (нет интернета?). Откройте страницу ещё раз.';
    $('playBtn').style.display = 'none';
    return;
  }

  // ===================================================== СЦЕНА
  const AA0 = (() => { try { const v = JSON.parse(localStorage.getItem('gfx') || 'null'); return v && v.g ? !!v.g.aa : !isTouch; } catch (_) { return true; } })();
  const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: AA0, powerPreference: 'high-performance', precision: 'highp' });   // на iPhone без highp освещение даёт «крупу»
  let pixelRatio = Math.min(window.devicePixelRatio || 1, isTouch ? 1.75 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = isTouch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;   // мягкие тени на телефоне — дорого
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 800);

  function gradientTexture(stops, h = 256) {
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = h;
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, h);
    stops.forEach(([p, c]) => gr.addColorStop(p, c));
    g.fillStyle = gr; g.fillRect(0, 0, 4, h);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return t;
  }
  scene.background = gradientTexture([[0, '#4f86c9'], [0.55, '#a9c6e3'], [1, '#e9dcc6']]);
  scene.fog = new THREE.Fog(0xcfd9e3, 90, 480);

  // окружение для бликов на краске (без файлов): небо + пара "софтбоксов"
  {
    const envScene = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16),
      new THREE.MeshBasicMaterial({ map: gradientTexture([[0, '#6fa0dc'], [0.5, '#cfe0f0'], [0.52, '#6b6a66'], [1, '#2c2b2a']]), side: THREE.BackSide }));
    envScene.add(sky);
    const panel = (x, y, z, w, h) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m);
    };
    panel(-30, 28, 20, 26, 8); panel(30, 22, -20, 20, 6); panel(0, 40, 0, 20, 20);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(envScene, 0.02).texture;
    pm.dispose();
  }

  const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x4a4338, 0.7); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d6, 1.5);
  sun.castShadow = true;
  const sh = isTouch ? 1024 : 2048;
  sun.shadow.mapSize.set(sh, sh);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 160 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // ---------- небо: день / вечер / ночь, облака ----------
  const sky = new Sky(scene, renderer, sun, hemi);
  // отражения под время суток: небо-градиент + «софтбоксы», яркость по пресету
  function makeEnv(p) {
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: gradientTexture([[0, p.top], [0.5, p.hor], [0.52, '#4a4846'], [1, '#1c1b1a']]), side: THREE.BackSide })));
    const k = 5 * p.env;
    for (const [x, y, z, w, h] of [[-30, 28, 20, 26, 8], [30, 22, -20, 20, 6], [0, 40, 0, 20, 20]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m);
    }
    const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(es, 0.02).texture; pm.dispose(); return tex;
  }
  let skyMode = 'day';
  try { const v = localStorage.getItem('sky'); if (SKY_PRESETS[v]) skyMode = v; } catch (_) { /* ок */ }
  function setSky(mode, instant) {
    skyMode = mode; sky.set(mode, instant);
    scene.environment = sky.envFor(mode, makeEnv);
    try { localStorage.setItem('sky', mode); } catch (_) { /* ок */ }
    document.querySelectorAll('#skyModes [data-sky]').forEach((b) => b.classList.toggle('sel', b.dataset.sky === mode));
  }
  // фары светят ночью: прожектор перед машиной (есть всегда, днём выключен — без пересборки шейдеров)
  const headSpot = new THREE.SpotLight(0xfff1d8, 0, 70, 0.55, 0.55, 1.2);
  scene.add(headSpot, headSpot.target);

  // ---------- земля ----------
  function asphaltTexture() {
    const s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
    const g = cv.getContext('2d');
    // пиксели пишем сами (без getImageData): иначе Safari на iPhone подмешивает цветной шум — асфальт в разноцветных точках
    const img = g.createImageData(s, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 34;
      img.data[i] = 0x3a + n; img.data[i + 1] = 0x3c + n; img.data[i + 2] = 0x40 + n; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (let i = 0; i < 24; i++) {
      g.strokeStyle = 'rgba(0,0,0,' + (0.05 + Math.random() * 0.1) + ')'; g.lineWidth = 1 + Math.random() * 2;
      g.beginPath(); let x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (Math.random() - 0.5) * 50; y += (Math.random() - 0.5) * 50; g.lineTo(x, y); }
      g.stroke();
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(220, 220);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  const mapYard = new THREE.Group(); scene.add(mapYard);   // карта «Площадка»
  const asphaltTex = asphaltTexture();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.92, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; mapYard.add(ground);

  const paintMat = new THREE.MeshBasicMaterial({ color: 0xe9e9e4, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  function ring(r, w) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r - w / 2, r + w / 2, 96), paintMat);
    m.rotation.x = -Math.PI / 2; m.position.y = 0.01; mapYard.add(m);
  }
  ring(22, 0.3); ring(40, 0.3);
  for (let i = -6; i <= 6; i++) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 5.2), paintMat);
    l.rotation.x = -Math.PI / 2; l.position.set(-75 + i * 2.7, 0.01, 55); mapYard.add(l);
  }

  // скруглённый бокс (как RoundedBoxGeometry, но без внешних файлов)
  function roundedBox(width, height, depth, segments, radius) {
    segments = segments * 2 + 1;
    radius = Math.min(width / 2, height / 2, depth / 2, radius);
    const base = new THREE.BoxGeometry(1, 1, 1, segments, segments, segments).toNonIndexed();
    const pos = base.attributes.position.array, nor = base.attributes.normal.array;
    const half = 0.5 / segments;
    const bx = width / 2 - radius, by = height / 2 - radius, bz = depth / 2 - radius;
    for (let i = 0; i < pos.length; i += 3) {
      const px = pos[i], py = pos[i + 1], pz = pos[i + 2];
      let nx = px - Math.sign(px) * half, ny = py - Math.sign(py) * half, nz = pz - Math.sign(pz) * half;
      const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
      pos[i] = bx * Math.sign(px) + nx * radius;
      pos[i + 1] = by * Math.sign(py) + ny * radius;
      pos[i + 2] = bz * Math.sign(pz) + nz * radius;
      nor[i] = nx; nor[i + 1] = ny; nor[i + 2] = nz;
    }
    return base;
  }

  // двор
  {
    const palette = [0xcdbfa8, 0xb9b2a5, 0xa8a49c, 0xc9b79a, 0x9aa1a8];
    const hMat = palette.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }));
    const winMat = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.3, metalness: 0.4 });
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const N = isTouch ? 22 : 34;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + rnd() * 0.1, r = 135 + rnd() * 70;
      const w = 18 + rnd() * 22, h = 10 + rnd() * 30, d = 14 + rnd() * 12;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hMat[i % hMat.length]);
      b.position.set(Math.sin(a) * r, h / 2, Math.cos(a) * r); b.rotation.y = a; b.castShadow = b.receiveShadow = true; mapYard.add(b);
      const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h * 0.6, 0.3), winMat);
      win.position.set(0, h * 0.05, d / 2 + 0.05); b.add(win);
    }
    const coneG = new THREE.CylinderGeometry(0.05, 0.28, 0.7, 12);
    const coneM = new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.6 });
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Mesh(coneG, coneM);
      c.position.set((i % 2 ? 3.2 : -3.2) + 60, 0.35, 30 + i * 9 - 60); c.castShadow = true; mapYard.add(c);
    }
    const blk = new THREE.MeshStandardMaterial({ color: 0x8b8b88, roughness: 0.9 });
    const blkG = roundedBox(2.4, 0.8, 0.8, 1, 0.06);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const b = new THREE.Mesh(blkG, blk);
      b.position.set(Math.sin(a) * 70, 0.4, Math.cos(a) * 70); b.rotation.y = a + Math.PI / 2; b.castShadow = b.receiveShadow = true; mapYard.add(b);
    }
  }

  // ---- выбор карты ----
  let mapId = 'yard', curMap = null; const mapCache = {};
  try { const m = localStorage.getItem('map'); if (MAPS.some(([id]) => id === m)) mapId = m; } catch (_) { /* ок */ }
  const effMap = () => (gmode === 'rush' ? 'highway' : mapId);   // в «Шашках» — всегда трасса
  function applyMap() {
    const mapId = effMap();
    mapYard.visible = mapId === 'yard';
    Object.values(mapCache).forEach((m) => { m.group.visible = false; });
    if (mapId === 'yard') { curMap = null; if (typeof applyFar === 'function') applyFar(); return; }
    const wantLow = quality === 'low';
    if (mapCache[mapId] && mapCache[mapId].low !== wantLow) {   // детализацию поменяли — пересобрать карту
      const old = mapCache[mapId]; scene.remove(old.group);
      old.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      delete mapCache[mapId]; trafMap = undefined;
    }
    if (!mapCache[mapId]) { ENGINE.PERF.mark('стройка карты (без предзагрузки)'); mapCache[mapId] = ENGINE.runSync(mapBuilder(mapId)(asphaltTex, wantLow)); mapCache[mapId].low = wantLow; scene.add(mapCache[mapId].group); }
    curMap = mapCache[mapId]; curMap.group.visible = true; if (typeof applyFar === 'function') applyFar();
  }
  const mapBuilder = (id) => (id === 'grozny' ? buildGrozny : id === 'highway' ? buildHighway : id === 'shali' ? buildShali : buildGudermes);
  const mapReady = (id) => id === 'yard' || (mapCache[id] && mapCache[id].low === (quality === 'low') && mapCache[id].warm);
  // предзагрузка карты по кусочкам (без фриза) + прогрев шейдеров/текстур. onProg(доля 0..1, что делаем)
  const mapJobs = {};
  function prepareMap(id, onProg0, quiet) {
    if (mapReady(id)) return Promise.resolve();
    if (mapJobs[id]) { mapJobs[id].st.cb = onProg0; if (!quiet) mapJobs[id].st.quiet = false; return mapJobs[id].p; }
    const st = { cb: onProg0, quiet: !!quiet }, onProg = (k, w) => { if (st.cb) st.cb(k, w); };
    const job = (async () => {
      const wantLow = quality === 'low';
      if (mapCache[id] && mapCache[id].low !== wantLow) { const old = mapCache[id]; scene.remove(old.group); old.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); delete mapCache[id]; if (trafMap === id) trafMap = undefined; }
      if (!mapCache[id]) {
        const est = ENGINE.lastSteps(id + (wantLow ? '_l' : ''), 3000); let steps = 0;
        const m = await ENGINE.runSliced(mapBuilder(id)(asphaltTex, wantLow), 9, (n) => { steps = n; if (onProg) onProg(Math.min(0.97, n / est) * 0.8, 'Строим город'); });
        ENGINE.saveSteps(id + (wantLow ? '_l' : ''), Math.max(steps, 1));
        m.low = wantLow; m.group.visible = false; scene.add(m.group); mapCache[id] = m;
      }
      const m = mapCache[id];
      if (!m.warm) {
        if (onProg) onProg(0.82, 'Прогреваем графику');
        // прогрев: на время показываем только эту карту (и машину), компилируем и рендерим по сторонам
        const vis = []; scene.children.forEach((o) => { if (o.isGroup && o !== m.group) { vis.push([o, o.visible]); } });
        Object.values(mapCache).forEach((c) => { c.group.visible = c === m; }); mapYard.visible = false;
        const curFar = camera.far; camera.far = Math.max(camera.far, 600); camera.updateProjectionMatrix();
        const carRoot = currentView && !st.quiet ? currentView.root : null, carPar = carRoot ? carRoot.parent : null;
        if (carRoot) { scene.add(carRoot); carRoot.position.set(m.spawn[0], 0, m.spawn[1]); }   // фары машины = те же источники света, что в поездке
        const tw = [];   // машины трафика: их шейдеры и текстуры тоже заранее
        if (!st.quiet && traffic.templates) [...traffic.templates.map((t) => t.obj), traffic.dpsTpl].filter((o) => o && !o.parent).forEach((o, i) => { scene.add(o); o.position.set(m.spawn[0] + (i % 6 - 2.5) * 3.2, 0, m.spawn[1] + 7 + Math.floor(i / 6) * 5.5); tw.push(o); });
        try { if (m.update) m.update(camera); } catch (_) { /* ок */ }
        await ENGINE.warm(renderer, scene, camera, m.spawn, { dirs: st.quiet ? 0 : 4, before: (cam) => { try { if (m.update) m.update(cam); } catch (_) { /* ок */ } }, onStep: (i, n) => { if (onProg) onProg(0.82 + 0.17 * i / n, 'Прогреваем графику'); } });
        camera.far = curFar; camera.updateProjectionMatrix();
        if (carRoot && carPar && carPar !== scene) carPar.add(carRoot);
        tw.forEach((o) => scene.remove(o));
        m.group.visible = false; vis.forEach(([o, v]) => { o.visible = v; });
        if (mode === 'garage') { mapYard.visible = false; } else applyMap();
        m.warm = true;
      }
      if (onProg) onProg(1, 'Готово');
    })();
    mapJobs[id] = { p: job, st }; job.finally(() => { delete mapJobs[id]; });
    return job;
  }
  let trafMap = undefined;   // для какой карты сейчас трафик
  const spawnAt = () => { const s = curMap ? curMap.spawn : [0, 0, 0]; veh.reset(s[0], s[1], s[2]); };

  // ===================================================== ГАРАЖ (лобби)
  const garage = new THREE.Scene();
  garage.background = new THREE.Color(0x090b10);
  garage.fog = new THREE.Fog(0x090b10, 20, 44);
  garage.environment = scene.environment;
  const turntable = new THREE.Group(); garage.add(turntable);
  let garageRoom = null;
  {
    garageRoom = buildGarageRoom(garage, turntable, isTouch);
    garage.add(new THREE.HemisphereLight(0xbfcfff, 0x202020, 0.5));
    const key = new THREE.SpotLight(0xffffff, 1.9, 30, 0.6, 0.5, 1.2); key.position.set(4, 7, 5); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; garage.add(key, key.target);
    const rimL = new THREE.SpotLight(0xffb070, 1.2, 25, 0.7, 0.6, 1.2); rimL.position.set(-5, 4, -6); garage.add(rimL, rimL.target);
    const fill = new THREE.DirectionalLight(0x9fb4ff, 0.35); fill.position.set(-4, 3, 6); garage.add(fill);
  }

  // ===================================================== МАШИНА (процедурная заготовка)
  const wheelGeo = {};
  function buildCarView(cfg) {
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body);
    const turnMats = [], tailMats = [], headMats = [];
    const L = cfg.length, W = cfg.width, H = cfg.height, R = cfg.wheelR;
    const paint = new THREE.MeshPhysicalMaterial({ color: cfg.color, metalness: 0.65, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a1118, metalness: 0.2, roughness: 0.06, envMapIntensity: 1.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.7 });

    const clr = R * 0.75, lowH = H * 0.4;
    const lower = new THREE.Mesh(roundedBox(W, lowH, L, 3, 0.14), paint);
    lower.position.set(0, clr + lowH / 2, 0);
    const cabH = H * 0.34, cabL = L * (H > 1.7 ? 0.78 : 0.5);
    const cabZ = H > 1.7 ? -0.15 : -L * 0.06;
    const cab = new THREE.Mesh(roundedBox(W * 0.9, cabH, cabL, 3, 0.12), glass);
    cab.position.set(0, clr + lowH + cabH / 2 - 0.04, cabZ);
    const roof = new THREE.Mesh(roundedBox(W * 0.86, 0.06, cabL * 0.92, 1, 0.03), paint);
    roof.position.set(0, cab.position.y + cabH / 2 - 0.01, cabZ);
    const bmpF = new THREE.Mesh(roundedBox(W * 0.96, lowH * 0.35, 0.25, 1, 0.06), dark);
    bmpF.position.set(0, clr + lowH * 0.22, L / 2 - 0.05);
    const bmpR = bmpF.clone(); bmpR.position.z = -L / 2 + 0.05;
    body.add(lower, cab, roof, bmpF, bmpR);

    const lbox = (mat, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); body.add(m); };
    const ly = clr + lowH * 0.68;
    const head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 1.4 });
    const tail = new THREE.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xff1000, emissiveIntensity: 0.7 });
    const turn = new THREE.MeshStandardMaterial({ color: 0x6b3b00, emissive: 0xff8c00, emissiveIntensity: 0.05 });
    headMats.push(head); tailMats.push(tail); turnMats.push(turn);
    for (const s of [-1, 1]) {
      lbox(head, s * W * 0.34, ly, L / 2 + 0.01, W * 0.2, 0.1, 0.05);
      lbox(turn, s * W * 0.46, ly, L / 2 + 0.01, W * 0.08, 0.1, 0.05);
      lbox(tail, s * W * 0.34, ly, -L / 2 - 0.01, W * 0.22, 0.1, 0.05);
      lbox(turn, s * W * 0.46, ly, -L / 2 - 0.01, W * 0.08, 0.1, 0.05);
    }

    const tireM = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.85 });
    const rimM = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.9, roughness: 0.25 });
    const pivots = [], spins = [];
    const t2 = cfg.track / 2;
    [[t2, cfg.a], [-t2, cfg.a], [t2, -cfg.b], [-t2, -cfg.b]].forEach(([x, z]) => {
      const pivot = new THREE.Group(); pivot.position.set(x, R, z);
      const spin = new THREE.Group(); pivot.add(spin);
      const tw = 0.24, key = R.toFixed(3);
      if (!wheelGeo[key]) wheelGeo[key] = {
        tire: new THREE.CylinderGeometry(R, R, tw, 24).rotateZ(Math.PI / 2),
        rim: new THREE.CylinderGeometry(R * 0.62, R * 0.62, tw + 0.02, 16).rotateZ(Math.PI / 2),
        spoke: new THREE.BoxGeometry(tw + 0.03, R * 0.12, R * 1.15),
      };
      const g = wheelGeo[key];
      spin.add(new THREE.Mesh(g.tire, tireM), new THREE.Mesh(g.rim, rimM));
      for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(g.spoke, dark); sp.rotation.x = (k * Math.PI) / 3; spin.add(sp); }
      spin.children.forEach((m) => { m.castShadow = true; });
      root.add(pivot); pivots.push(pivot); spins.push(spin);
    });
    body.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return { root, body, pivots, spins, turnMats, tailMats, headMats, turnGlows: [], paintMat: paint, custom: false };
  }

  // Своя модель .glb, загруженная с телефона/ПК кнопкой в настройках.
  // Узлы колёс: wheel_FL, wheel_FR, wheel_RL, wheel_RR (начало координат — центр колеса).
  const LENS_RE = /(^trans_|lamp|light|head|tail|fara|фар|фонар|lens|indicator|turn|blink|stop)/i;
  function applyGlb(view, sc) {
    const names = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'];
    const found = names.map((n) => sc.getObjectByName(n));
    if (found.some((f) => !f)) { toast('В модели нет узлов wheel_FL / FR / RL / RR'); return false; }
    sc.updateMatrixWorld(true);
    // тонируются только окна: стекло выше середины кузова; линзы фар/фонарей ниже и по краям — не трогаем
    const carBox = new THREE.Box3().setFromObject(sc), carH = Math.max(0.5, carBox.max.y - carBox.min.y), carL = carBox.max.z - carBox.min.z;
    // треугольник — окно, если он выше середины кузова и не у самого края невысоко (там фары/фонари)
    const zMid = (carBox.max.z + carBox.min.z) / 2;
    const isWinPt = (v) => { const h = (v.y - carBox.min.y) / carH, zr = Math.abs(v.z - zMid) / (carL / 2); return h >= 0.56 && !(zr > 0.88 && h < 0.68); };
    // делим меш стекла на «окна» (тонируются) и «линзы» (остаются как есть); возвращает false, если окон нет
    const splitGlass = (o, tintMat) => {
      const g = o.geometry, pos = g.attributes.position, n = g.index ? g.index.count : pos.count;
      const idx = g.index ? g.index.array : null, win = [], lens = [], v = new THREE.Vector3(), c = new THREE.Vector3();
      for (let t = 0; t < n; t += 3) {
        c.set(0, 0, 0);
        for (let k = 0; k < 3; k++) { const i = idx ? idx[t + k] : t + k; c.add(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)); }
        c.multiplyScalar(1 / 3);
        const dst = isWinPt(c) ? win : lens;
        for (let k = 0; k < 3; k++) dst.push(idx ? idx[t + k] : t + k);
      }
      if (!win.length) return false;
      if (!lens.length) { o.material = tintMat; return true; }
      const g2 = g.clone(); g2.setIndex(win.concat(lens)); g2.clearGroups(); g2.addGroup(0, win.length, 0); g2.addGroup(win.length, lens.length, 1);
      o.geometry = g2; o.material = [tintMat, o.material];
      return true;
    };
    const wp = found.map((n) => n.getWorldPosition(new THREE.Vector3()));
    while (view.body.children.length) view.body.remove(view.body.children[0]);
    view.spins.forEach((s) => { while (s.children.length) s.remove(s.children[0]); });
    found.forEach((n, i) => { n.parent.remove(n); n.position.set(0, 0, 0); view.spins[i].add(n); view.pivots[i].position.copy(wp[i]); });
    view.turnMats.length = view.tailMats.length = view.headMats.length = 0;
    sc.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      const n = o.name.toLowerCase();
      const tag = n.indexOf('light_turn') === 0 ? view.turnMats : n.indexOf('light_brake') === 0 ? view.tailMats : n.indexOf('light_head') === 0 ? view.headMats : null;
      if (tag) {
        o.material = o.material.clone();
        o.material.emissive = new THREE.Color(tag === view.turnMats ? 0xff8c00 : tag === view.tailMats ? 0xff1000 : 0xfff2cc);
        if (tag === view.turnMats) { const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()); o.material.userData.side = c.x > 0 ? 1 : -1; }   // x>0 — левый борт
        tag.push(o.material);
      }
    });
    view.paintMat = null; view.glassMats = [];
    sc.traverse((o) => {
      if (o.isMesh && o.name === 'paint_body') {
        // единый «лак» для всех моделей: у части моделей краска матовая — делаем как у настоящей машины:
        // цветной слой с металликом + прозрачный лак сверху (блики и отражение окружения)
        const src = o.material;
        const m = new THREE.MeshPhysicalMaterial({
          color: src.color.clone(), map: src.map || null, normalMap: src.normalMap || null, aoMap: src.aoMap || null,
          metalness: 0.45, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.3,
        });
        if (src.normalScale) m.normalScale.copy(src.normalScale);
        o.material = m; view.paintMat = m; view.paintBase = m.color.clone();
      } else if (o.isMesh && o.material && !view.turnMats.includes(o.material) && !view.tailMats.includes(o.material) && !view.headMats.includes(o.material)) {
        const mm = o.material, nm = (mm.name || '').toLowerCase();
        if (mm.transparent && mm.opacity < 0.95) {   // стёкла — зеркальные
          mm.roughness = Math.min(mm.roughness, 0.05); mm.envMapIntensity = 1.6;
          // стекло для тонировки: тёмное полупрозрачное (не линзы фар — у них имена trans_/lamp/light)
          if (mm.opacity > 0.2 && Math.max(mm.color.r, mm.color.g, mm.color.b) < 0.3 && !LENS_RE.test(mm.name || '') && !LENS_RE.test(o.name || '') && !view.glassMats.includes(mm)) {
            const tm = mm.clone();
            if (splitGlass(o, tm)) view.glassMats.push(tm);
          }
        }
        else if (mm.metalness > 0.85) { mm.roughness = Math.min(mm.roughness, 0.18); mm.envMapIntensity = 1.4; }           // хром
        else if (/glass|chrom/.test(nm)) { mm.roughness = Math.min(mm.roughness, 0.12); mm.envMapIntensity = 1.4; }
      }
    });
    view.headMats.forEach((m) => { m.emissiveIntensity = 0.5; });
    // поворотники/аварийка: мигают сами фонари модели (меши light_turn_*), без отдельных точек
    view.turnGlows = [];
    view.turnMats.forEach((m) => { m.emissive = new THREE.Color(0xff5200); m.emissiveIntensity = 0.05; });
    if (CARS[view.id].dps) {   // ДПС: полоса, «ДПС», мигалка (мигает с аварийкой / СГУ)
      const lv = dpsLivery(sc, null); view.dpsLights = lv.lights;
      loadGlbUrl(SIREN_URL).then((sr) => { if (sr && view.dpsLights === lv.lights) lv.addSiren(sr); });
    } else view.dpsLights = null;
    view.body.add(sc); view.custom = true;
    applyPaint(view);
    applyTint(view);
    attachStrobes(view);
    attachExhaust(view);
    attachPlates(view);
    attachNeon(view);
    view.sc = sc; applyStyle(view);
    return true;
  }
  // ---------- тюнинг+: наклейки, диски, выхлоп (для каждой машины своё) ----------
  function styleState(id) { let st = null; try { st = JSON.parse(localStorage.getItem('style_' + id) || 'null'); } catch (_) { /* ок */ } return Object.assign({ type: 'none', text: 'КАВКАЗ', col: '#ffffff', rim: 'stock', exh: 'stock' }, st || {}); }
  function saveStyle(id, st) { try { localStorage.setItem('style_' + id, JSON.stringify(st)); } catch (_) { /* ок */ } }
  function applyStyle(view) {
    if (!view) return;
    const st = styleState(view.id);
    if (view.decal) { view.decal.parent && view.decal.parent.remove(view.decal); view.decal = null; }
    if (view.custom && view.sc && st.type !== 'none') {
      // лучи — в системе кузова: временно ставим машину в начало координат
      const R = view.root, B = view.body, save = [R.position.clone(), R.rotation.y, B.position.clone(), B.rotation.x, B.rotation.z];
      R.position.set(0, 0, 0); R.rotation.y = 0; B.position.set(0, 0, 0); B.rotation.x = B.rotation.z = 0; R.updateMatrixWorld(true);
      try { view.decal = buildDecal(view.sc, st, new Set(), { wheels: view.pivots ? view.pivots.map((p) => p.position) : null, wheelR: CARS[view.id] && CARS[view.id].wheelR }); B.add(view.decal); } catch (e) { view.decal = null; }
      R.position.copy(save[0]); R.rotation.y = save[1]; B.position.copy(save[2]); B.rotation.x = save[3]; B.rotation.z = save[4];
    }
    if (view.pivots) paintRims(view.pivots, st.rim);
    if (view === currentView) audio.setExhaust(st.exh);
  }

  // свечение для поворотников
  const glowTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,200,120,0.6)'); gr.addColorStop(1, 'rgba(255,140,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
  })();

  // ---- готовые модели машин: assets/cars/<id>.glb, грузятся сами ----
  let gltfReady = null;           // промис загрузчика (скрипт GLTFLoader)
  const modelCache = {};
  function loadModel(id) {
    const cfg = CARS[id];
    if (!cfg.model || !gltfReady) return Promise.resolve(null);
    if (!modelCache[id]) {
      modelCache[id] = gltfReady.then((ok) => ok ? new Promise((res) => {
        new THREE.GLTFLoader().load(cfg.model, (g) => { addEmblems(g.scene, 'c_' + id); res(g.scene); }, undefined, () => res(null));
      }) : null);
    }
    return modelCache[id];
  }

  // ---- трафик (лёгкие модели assets/traffic) ----
  const loadGlbUrl = (url) => (gltfReady || Promise.resolve(false)).then((ok) => ok ? new Promise((res) => {
    new THREE.GLTFLoader().load(url, (g) => res(g.scene), undefined, () => res(null));
  }) : null);
  // город ночью: тёплый рассеянный свет улиц + настоящие источники света у ближайших к камере фонарей
  // на iPhone/iPad точечные источники дают «блёстки» на асфальте — там улицы освещают только пятна света и общий тёплый свет
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const cityAmb = new THREE.AmbientLight(0xffa860, 0); scene.add(cityAmb);
  const streetL = []; let streetT = 0;
  function streetLights(dt, n) {
    const want = !IOS && mode === 'drive' && curMap && curMap.lights && n > 0.1 ? (G.fx ? 6 : G.sh >= 1 ? 3 : 0) : 0;
    if (streetL.length !== want && (want === 0 || (streetT -= dt) <= 0)) {   // число источников меняем редко (перекомпиляция шейдеров)
      while (streetL.length > want) scene.remove(streetL.pop());
      while (streetL.length < want) { const l = new THREE.PointLight(0xffb05c, 0, 30, 1.6); scene.add(l); streetL.push(l); }
    }
    if (!streetL.length) return;
    if ((streetT -= dt) > 0) { streetL.forEach((l) => { l.intensity = 2.2 * n; }); return; }
    streetT = 0.35;
    const px = camera.position.x, pz = camera.position.z, best = [];
    for (const h of curMap.lights) { const d = (h[0] - px) ** 2 + (h[2] - pz) ** 2; if (best.length < streetL.length || d < best[best.length - 1][0]) { best.push([d, h]); best.sort((a, b) => a[0] - b[0]); if (best.length > streetL.length) best.pop(); } }
    streetL.forEach((l, i) => { const h = best[i] && best[i][1]; if (h) { l.position.set(h[0], h[1] - 0.4, h[2]); l.intensity = 2.2 * n; } else l.intensity = 0; });
  }
  // ---------- свет и лучи: тень машины от ближайшего фонаря ночью, конусы света под фонарями, лучи солнца ----------
  const lampSpot = new THREE.SpotLight(0xffc27a, 0, 26, 0.95, 0.65, 1.4);
  lampSpot.castShadow = true; lampSpot.shadow.mapSize.set(512, 512); lampSpot.shadow.bias = -0.0006; lampSpot.shadow.camera.near = 0.5; lampSpot.shadow.camera.far = 26;
  lampSpot.visible = false; scene.add(lampSpot, lampSpot.target);
  let lampK = 0, lampHead = null, lampScanT = 0;
  // конус света: аддитивный, ярче у плафона и там, где смотрим сквозь толщу
  const beamG = new THREE.CylinderGeometry(0.28, 2.9, 1, 20, 1, true); beamG.translate(0, -0.5, 0);
  const beamM = new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 }, col: { value: new THREE.Color(0xffc27a) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
      void main() { vY = -position.y; vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float k; uniform vec3 col; varying float vY; varying vec3 vN; varying vec3 vV;
      void main() { float a = pow(1.0 - clamp(vY, 0.0, 1.0), 1.6) * (0.25 + 0.75 * abs(dot(normalize(vN), normalize(vV)))); gl_FragColor = vec4(col * a * k * 0.32, 1.0); }`,
  });
  const beams = new THREE.InstancedMesh(beamG, beamM, 24); beams.count = 0; beams.frustumCulled = false; beams.renderOrder = 5; scene.add(beams);
  let beamT = 0; const bm4 = new THREE.Matrix4();
  // лучи солнца: «звезда» из лучей в направлении солнца (за домами прячется сама — проверка глубины)
  const raysTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,240,210,0.9)'); gr.addColorStop(0.12, 'rgba(255,225,170,0.35)'); gr.addColorStop(1, 'rgba(255,200,140,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2 + Math.random() * 0.15, w = 0.02 + Math.random() * 0.05, L = 70 + Math.random() * 58;
      const lg = g.createLinearGradient(128, 128, 128 + Math.cos(a) * L, 128 + Math.sin(a) * L); lg.addColorStop(0, 'rgba(255,235,190,0.35)'); lg.addColorStop(1, 'rgba(255,235,190,0)');
      g.fillStyle = lg; g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, L, a - w, a + w); g.closePath(); g.fill(); }
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return t;
  })();
  const sunRays = new THREE.Sprite(new THREE.SpriteMaterial({ map: raysTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 }));
  sunRays.scale.set(260, 260, 1); scene.add(sunRays);
  const sv3 = new THREE.Vector3(), cf3 = new THREE.Vector3();
  function lightFx(dt, n) {
    const drive = mode === 'drive' && curMap && curMap.lights;
    // 1) тень от фонаря: ближайший к машине фонарь в радиусе ~16 м
    const want = drive && n > 0.3 && G.sh >= 1;
    if (want !== lampSpot.visible) lampSpot.visible = want;
    if (want) {
      if ((lampScanT -= dt) <= 0) {
        lampScanT = 0.25; let best = null, bd = 16 * 16;
        for (const h of curMap.lights) { const d = (h[0] - veh.x) ** 2 + (h[2] - veh.z) ** 2; if (d < bd) { bd = d; best = h; } }
        if (best !== lampHead) { lampK = 0; lampHead = best; }
      }
      if (lampHead) {
        lampK = Math.min(1, lampK + dt * 2.5);
        const d = Math.hypot(lampHead[0] - veh.x, lampHead[2] - veh.z), fade = 1 - Math.min(1, Math.max(0, (d - 10) / 6));
        lampSpot.position.set(lampHead[0], lampHead[1] - 0.3, lampHead[2]); lampSpot.target.position.set(veh.x, 0, veh.z);
        lampSpot.intensity = 3.2 * n * lampK * fade;
      } else lampSpot.intensity = 0;
    }
    // 2) конусы света под ближайшими к камере фонарями
    if (drive && n > 0.05) {
      if ((beamT -= dt) <= 0) {
        beamT = 0.4; const px = camera.position.x, pz = camera.position.z, best = [];
        for (const h of curMap.lights) { const d = (h[0] - px) ** 2 + (h[2] - pz) ** 2; if (d > 140 * 140) continue; if (best.length < 24 || d < best[best.length - 1][0]) { best.push([d, h]); best.sort((a, b) => a[0] - b[0]); if (best.length > 24) best.pop(); } }
        best.forEach(([, h], i) => { bm4.makeScale(1, h[1] - 0.2, 1); bm4.setPosition(h[0], h[1] - 0.25, h[2]); beams.setMatrixAt(i, bm4); });
        beams.count = best.length; beams.instanceMatrix.needsUpdate = true;
      }
      beamM.uniforms.k.value = n * (1 + 0.6 * (typeof SNOW_U !== 'undefined' ? SNOW_U.value : 0));   // в снег/туман лучи заметнее
    } else beams.count = 0;
    // 3) лучи солнца: днём и на закате, когда солнце в кадре
    sky.sunOffset(sv3).normalize(); camera.getWorldDirection(cf3);
    const face = Math.max(0, (sv3.dot(cf3) - 0.55) / 0.45), low = 1 - Math.min(1, Math.max(0, sv3.y - 0.15) / 0.6);
    const op = G.sh >= 1 && sv3.y > -0.02 ? face * (1 - n) * (0.35 + 0.65 * low) * 0.85 : 0;
    sunRays.material.opacity += (op - sunRays.material.opacity) * Math.min(1, dt * 4);
    sunRays.visible = sunRays.material.opacity > 0.01;
    if (sunRays.visible) { sunRays.position.copy(camera.position).addScaledVector(sv3, 420); sunRays.material.rotation += dt * 0.02; }
  }
  const traffic = new Traffic(scene, loadGlbUrl);
  const peds = new Pedestrians(scene); traffic.peds = peds;
  const crowds = new Crowds(scene, isTouch ? 200 : 300);   // люди на местах: выступления, кафе, остановки
  // ---- режим «Шашки» ----
  // кнопка «Назад» в Android-версии: закрыть окно → в гараж → свернуть приложение
  window.__androidBack = () => {
    if (document.body.classList.contains('editctl')) { editControls(false); return true; }
    if ($('settings').classList.contains('open')) { openSettings(false); if (mode === 'drive') pauseMenu(true); return true; }
    if ($('sheet').classList.contains('open')) { setSheet(false); if (mode === 'drive') pauseMenu(true); return true; }
    if ($('pauseMenu').classList.contains('show')) { pauseMenu(false); return true; }
    if ($('mResult').classList.contains('show')) { $('mResult').classList.remove('show'); if (rush.over) rushRestart(); return true; }
    if (mode === 'drive') { pauseMenu(true); return true; }
    return false;
  };
  const rush = new Rush(scene, traffic);
  let rushOpts = { two: false, dens: 1, lc: true, st: 1 };
  try { Object.assign(rushOpts, JSON.parse(localStorage.getItem('rushOpts') || '{}')); } catch (_) { /* ок */ }
  const rushKey = () => 'rushBest_' + (rushOpts.two ? 2 : 1);
  let rushPopT = 0, rushSteer = 0;
  const rushUi = {
    pop(txt, col) { const el = $('rushPop'); el.textContent = txt; el.style.color = col; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); rushPopT = 1.4; },
    hud(score, combo, ck, onc, kmh) {
      $('rushScore').textContent = score.toLocaleString('ru-RU');
      $('rushMul').textContent = (combo > 1 ? 'комбо ×' + combo : '') + (onc ? (combo > 1 ? ' · ' : '') + 'ВСТРЕЧКА ×2' : '');
      $('rushMul').classList.toggle('onc', onc);
      $('rushBar').style.width = Math.round(Math.max(0, ck) * 100) + '%';
    },
  };
  function rushBegin() {
    traffic._load().catch(() => {});
    rush.start(curMap, rushOpts);
    let best = 0; try { best = +localStorage.getItem(rushKey()) || 0; } catch (_) { /* ок */ }
    $('rushBest').textContent = best ? 'рекорд ' + best.toLocaleString('ru-RU') : '';
    toast(rushOpts.two ? '🚗 Шашки: двусторонка. Встречка — очки ×2, но осторожно!' : '🚗 Шашки: проходи машины впритирку — комбо до ×10');
  }
  function rushCrash() {
    rush.on = false; rush.over = true;
    const sc = Math.floor(rush.score); let best = 0; try { best = +localStorage.getItem(rushKey()) || 0; } catch (_) { /* ок */ }
    const rec = sc > best; if (rec) try { localStorage.setItem(rushKey(), sc); } catch (_) { /* ок */ }
    $('mrOther').style.display = 'none';
    missionResult(rec ? '🏆 Новый рекорд!' : '💥 Авария', 'Очки: ' + sc.toLocaleString('ru-RU') + (rec ? '' : ' · рекорд ' + best.toLocaleString('ru-RU')) + ' · впритирку: ' + rush.near + ' · ' + (rush.dist / 1000).toFixed(1) + ' км · макс. ' + Math.round(rush.maxKmh) + ' км/ч', Math.round(sc / 40) + (rec ? 500 : 0));
  }
  function rushRestart() { $('mrOther').style.display = ''; spawnAt(); skidCount = 0; skidMesh.count = 0; rushBegin(); }
  let pedLevel = 1;
  try { const v = localStorage.getItem('peds'); if (v !== null) pedLevel = +v; } catch (_) { /* ок */ }
  traffic.onEvent = (e, w) => {
    const T = { chase: '🚨 ДПС: «Водитель, остановитесь!» — погоня', red: '🚦 Проехал на красный', v_red: '🚨 Красный на глазах у ДПС!', v_speed: '🚨 Превышение скорости рядом с ДПС', v_drift: '🚨 Дрифт перед ДПС — нарушение', v_siren: '🚨 Мигалки без права — ДПС заметили', v_ram: '🚨 Таран ДПС! Розыск растёт',
      dps_join: '🚓 ДПС присоединились к кортежу — едут с мигалками!', caught: '🚓 Остановили. Штраф ' + ((w || 1) * 500) + ' ₽ — отпустили с предупреждением', escaped: '😎 Ушёл от погони' + (w ? ' (' + '★'.repeat(w) + ')' : '') };
    if (e === 'honk') { if (wedHornsOk) return; if (w < 160) playHornSeq(audio, pickArr(['double', 'beep3', 'long', 'tata', 'double']), vol * 0.55 * Math.max(0.12, 1 - w / 160)); return; }   // колонна сигналит (если нет записи гудков)
    toast(T[e] || e);
    if (e === 'escaped') dailyAdd('escape', 1);
    if (M.id === 'escape' && (e === 'escaped' || e === 'caught')) M.end = e;
  };
  let trafLevel = 1, dpsOn = true;
  try { const v = localStorage.getItem('traffic'); if (v !== null) trafLevel = +v; dpsOn = localStorage.getItem('dps') !== '0'; } catch (_) { /* ок */ }
  const applyTraffic = () => {
    traffic.configure(trafLevel, dpsOn, isTouch); peds.configure(pedLevel, isTouch);
    document.querySelectorAll('#pedModes [data-pd]').forEach((b) => b.classList.toggle('sel', +b.dataset.pd === pedLevel));
    try { localStorage.setItem('peds', String(pedLevel)); } catch (_) { /* ок */ }
    document.querySelectorAll('#trafModes [data-tr]').forEach((b) => b.classList.toggle('sel', +b.dataset.tr === trafLevel));
    document.querySelectorAll('#dpsModes [data-dps]').forEach((b) => b.classList.toggle('sel', (b.dataset.dps === '1') === dpsOn));
    try { localStorage.setItem('traffic', String(trafLevel)); localStorage.setItem('dps', dpsOn ? '1' : '0'); } catch (_) { /* ок */ }
  };

  // ---- цвет кузова (запоминается для каждой машины) ----
  function paintKey(id) { return 'paint_' + id; }
  function savedPaint(id) { try { return localStorage.getItem(paintKey(id)); } catch (_) { return null; } }
  function applyPaint(view) {
    const m = view && view.paintMat; if (!m) return;
    const name = savedPaint(view.id) || CARS[view.id].defaultPaint || null;
    const entry = PAINTS.find((p) => p[0] === name);
    if (entry && entry[1]) m.color.setRGB(entry[1][0], entry[1][1], entry[1][2]);
    else if (view.paintBase) m.color.copy(view.paintBase);
    else m.color.set(CARS[view.id].color);
    document.querySelectorAll('#paints .chip').forEach((b) => b.classList.toggle('sel', b.dataset.p === (entry ? entry[0] : 'Родной')));
  }

  // ===================================================== ТАНЕЦ НА ПОДВЕСКЕ (Гелик, Changan)
  // Подвеска сама «качает» кузов: волна перед/зад, качели борт/борт, прыжки (кузов подбрасывает).
  // Один режим: кузов плавно поднимается и опускается целиком (вверх-вниз-вверх-вниз), без подбрасывания.
  const DANCE_NAMES = ['выкл', 'вкл'];
  let danceMode = 0, danceT = 0;
  const danceOff = [0, 0, 0, 0];
  // заводская у Гелика и Changan; на остальные ставится в гараже (Тюнинг → Пневмоподвеска)
  function airInstalled(id) { try { return localStorage.getItem('air_' + id) === '1'; } catch (_) { return false; } }
  function canDance(id) { return !!CARS[id].dance || airInstalled(id); }
  function nextDance() {
    if (!canDance(carId)) return;
    danceMode = danceMode ? 0 : 1; danceT = 0;
    toast('Танец: ' + DANCE_NAMES[danceMode]);
    if (typeof refreshTuneTab === 'function') refreshTuneTab();
  }
  function updateDance(dt) {
    const on = danceMode > 0 && canDance(carId);
    let tgt = 0;
    if (on) {
      danceT += dt;
      // плавная синусоида ~0.8 раза в секунду, ход ±9 см; первый подъём — мягко
      tgt = 0.09 * Math.sin(danceT * Math.PI * 2 * 1.2) * Math.min(1, danceT / 0.6);   // 1.2 раза в секунду
    }
    for (let i = 0; i < 4; i++) danceOff[i] += (tgt - danceOff[i]) * Math.min(1, dt * (on ? 8 : 3));
    veh.danceOff = danceOff;
    // звук пневмы: по скорости изменения заданной высоты кузова
    const cfg = CARS[carId];
    // танец звук не даёт — только ручная регулировка высоты
    const H = (tune.rideHeight + 0.5 * ((tune.rideF || 0) + (tune.rideR || 0))) * cfg.rideRange;
    const rate = updateDance.prevH == null ? 0 : (H - updateDance.prevH) / Math.max(dt, 1e-3);
    updateDance.prevH = H;
    audio.air(dt, rate, cfg.mass);
  }

  // зелёная заливка ползунков: CSS-переменная --p = положение ручки в %
  function paintRange(el) { const mn = +el.min || 0, mx = +el.max || 1; el.style.setProperty('--p', ((+el.value - mn) / (mx - mn) * 100).toFixed(1) + '%'); }
  function paintRanges() { document.querySelectorAll('input[type=range]').forEach(paintRange); }
  addEventListener('input', (e) => { if (e.target && e.target.type === 'range') paintRange(e.target); }, true);
  setInterval(paintRanges, 600);   // подхватывает значения, выставленные из кода

  // ===================================================== СОСТОЯНИЕ
  const tune = Object.assign({}, DEFAULT_TUNE);
  let carId = 'vaz2107';
  try { const c = localStorage.getItem('car'); if (c && CARS[c]) carId = c; } catch (_) { /* ок */ }
  let mode = 'garage';                       // 'garage' | 'drive'
  // ---- кошелёк ₭: копим мелкие начисления и сохраняем пачкой
  const wallet = new Wallet();
  let coinPend = 0;
  const earn = (n) => { if (n > 0) coinPend += n; };
  const flushCoins = () => { if (coinPend >= 1) { const n = Math.floor(coinPend); coinPend -= n; wallet.add(n); } };
  setInterval(flushCoins, 4000);
  let strobesOn = false, strobePat = 'strobe', strobeT = 0;
  try { const bp = localStorage.getItem('strobePat'); if (bp && STROBE_PATTERNS.some((p) => p[0] === bp)) strobePat = bp; } catch (_) { /* ок */ }
  const activeScene = () => (mode === 'garage' ? turntable : scene);
  const veh = new Vehicle(CARS[carId], tune);
  let currentView = null, hazard = false, hazOn = false, camMode = 0, blinkSide = 0, blinkHead = 0;

  function selectCar(id) {
    carId = id;
    veh.setCar(CARS[id]);
    if (currentView && currentView.root.parent) currentView.root.parent.remove(currentView.root);
    currentView = buildCarView(CARS[id]);
    currentView.id = id;
    activeScene().add(currentView.root);
    applyPaint(currentView);
    attachStrobes(currentView);
    attachExhaust(currentView);
    attachPlates(currentView);
    attachNeon(currentView);
    audio.exhaust = styleState(id).exh; audio.setCar(CARS[id]);
    try { localStorage.setItem('car', id); } catch (_) { /* ок */ }
    refreshGarage();
    const view = currentView;
    loadModel(id).then((sc) => { if (sc && view === currentView) applyGlb(view, sc.clone(true)); });
    $('credits').textContent = (CARS[id].credit ? 'Модель: ' + CARS[id].credit + ' · ' : '') + 'Деревья: «Gravel Rally tree pack» — deni_spa, CC BY 4.0 · Травы: «Plants Asset Set» — Em Marshall, CC BY 4.0';
    $('gCredits').textContent = CARS[id].credit ? 'Модель: ' + CARS[id].credit : '';
    $('carname').textContent = CARS[id].name;
    refreshUI();
  }

  // ---------- стробоскопы в решётке: ставятся/снимаются для каждой машины ----------
  function strobesInstalled(id) { try { return localStorage.getItem('strobes_' + id) === '1'; } catch (_) { return false; } }
  function attachStrobes(view) {
    if (view.strobes) { view.strobes.group.parent && view.strobes.group.parent.remove(view.strobes.group); view.strobes = null; }
    if (!strobesInstalled(view.id)) { refreshSguUi(); return; }
    const cfg = CARS[view.id];
    const spots = (view.custom && cfg.strobes) ? cfg.strobes : defaultStrobeSpots(cfg);
    const s = buildStrobes(spots, quality !== 'low');
    view.body.add(s.group); view.strobes = s;
    refreshSguUi();
  }
  // ---------- тонировка (0 — прозрачные стёкла, 1 — «в ноль») ----------
  function tintLevel(id) { try { const v = localStorage.getItem('tint_' + id); if (v != null) return parseFloat(v); } catch (_) { /* ок */ } return 0.55; }
  function applyTint(view) {
    if (!view || !view.glassMats) return;
    const t = tintLevel(view.id);
    for (const m of view.glassMats) {
      m.opacity = 0.18 + 0.8 * t;
      const c = 0.13 * (1 - t) + 0.004; m.color.setRGB(c, c * 1.08, c * 1.15);
      m.depthWrite = t > 0.92; m.needsUpdate = true;
    }
  }

  // ---------- номера ----------
  function plateState(id) {
    let st = null; try { st = JSON.parse(localStorage.getItem('plate_' + id) || 'null'); } catch (_) { /* ок */ }
    if (!st || !st.c) {   // по умолчанию — свой случайный номер 95 региона для каждой машины
      let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const L = 'АВЕКМНОРСТУХ'; st = { c: 'ru', t: L[h % 12] + String(100 + (h % 900)).padStart(3, '0') + L[(h >> 4) % 12] + L[(h >> 8) % 12], r: '95' };
    }
    return st;
  }
  function savePlate(id, st) { try { localStorage.setItem('plate_' + id, JSON.stringify(st)); } catch (_) { /* ок */ } }
  function attachPlates(view) {
    if (view.plates) { view.plates.group.parent && view.plates.group.parent.remove(view.plates.group); view.plates = null; }
    const cfg = CARS[view.id];
    if (cfg.model && !view.custom) return;            // у машин с моделью — после загрузки модели
    const spots = (view.custom && cfg.plates) ? cfg.plates : defaultPlateSpots(cfg);
    const pl = buildPlates(spots, plateState(view.id));
    view.body.add(pl.group); view.plates = pl;
  }

  // ---- неон: ставится в тюнинге, у каждой машины свой ----
  function neonState(id) {
    let st = null; try { st = JSON.parse(localStorage.getItem('neon_' + id) || 'null'); } catch (_) { st = null; }
    return Object.assign({ inst: false, on: true, c: '#00ff88', m: 0 }, st || {});
  }
  function saveNeon(id, st) { try { localStorage.setItem('neon_' + id, JSON.stringify(st)); } catch (_) { /* ок */ } }
  function attachNeon(view) {
    if (view.neon) [view.neon.ground, view.neon.under, view.neon.light].forEach((o) => o && o.parent && o.parent.remove(o));
    // лампа есть всегда (с нулевой яркостью) — чтобы при включении неона не пересобирались шейдеры и не было рывка
    const n = buildNeon(CARS[view.id], quality !== 'low');
    view.root.add(n.ground); view.body.add(n.under); if (n.light) view.root.add(n.light);
    view.neon = n; view.neonSt = neonState(view.id);
  }
  function tickNeon() {
    const v = currentView; if (!v || !v.neon) return;
    const st = v.neonSt; updateNeon(v.neon, { on: st.inst && st.on, c: st.c, m: st.m }, clock);
  }
  function neonChanged() { if (currentView) currentView.neonSt = neonState(carId); refreshNeonUi(); }

  // отстрелы: огонь из выхлопа только у машин с engine.pops (S63, Гелик, Бумер)
  function attachExhaust(view) {
    if (view.exhaust) { view.exhaust.group.parent && view.exhaust.group.parent.remove(view.exhaust.group); view.exhaust = null; }
    const cfg = CARS[view.id];
    if (!cfg.engine || !cfg.engine.pops) return;
    const spots = cfg.exhaust && (view.custom || !cfg.model) ? cfg.exhaust : defaultExhaust(cfg);
    const ex = buildExhaust(spots, quality !== 'low');
    view.body.add(ex.group); view.exhaust = ex;
  }
  function updateStrobes(dt) {
    const v = currentView; if (!v || !v.strobes) return;
    strobeT += dt;
    const fso = strobePat === 'fso';
    const lv = { 1: strobesOn ? strobeLevel(strobePat, strobeT, 1) : 0, '-1': strobesOn ? strobeLevel(strobePat, strobeT, -1) : 0 };
    for (const lamp of v.strobes.lamps) {
      const l = lv[lamp.side];
      const col = fso ? STROBE_WHITE : lamp.col;
      lamp.mat.emissive.setHex(col); lamp.glow.material.color.setHex(col);
      lamp.mat.emissiveIntensity = l * 6; lamp.glow.material.opacity = l;
    }
    for (const L of v.strobes.lights) {
      L.light.color.setHex(fso ? STROBE_WHITE : (L.side > 0 ? STROBE_RED : STROBE_BLUE));
      L.light.intensity = lv[L.side] * 7;
    }
  }

  // ---------- эффекты ----------
  const smokeTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return t;
  })();
  const SMOKE_ON = false;            // дым из-под колёс выключен (по просьбе: слишком много)
  const SMOKE_N = isTouch ? 4 : 4;
  const smoke = [];
  for (let i = 0; i < SMOKE_N; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0, color: 0xdfe3e8 }));
    s.visible = false; scene.add(s);
    smoke.push({ s, age: 1, life: 1, vx: 0, vy: 0, vz: 0, size: 1, o: 0.4 });
  }
  let smokeIdx = 0;
  function spawnSmoke(x, z, vx, vz, strength) {
    const p = smoke[smokeIdx++ % SMOKE_N];
    const s = Math.min(1.6, strength);
    p.age = 0; p.life = 0.9 + Math.random() * 0.9 + s * 0.5; p.size = 0.7 + s * 0.7;
    p.vx = vx * 0.15 + (Math.random() - 0.5) * 0.9; p.vz = vz * 0.15 + (Math.random() - 0.5) * 0.9; p.vy = 0.4 + Math.random() * 0.7;
    p.o = Math.min(0.5, 0.2 + 0.18 * s); p.s.position.set(x, 0.2, z); p.s.visible = true; p.s.material.opacity = p.o;
  }
  function updateSmoke(dt) {
    for (const p of smoke) {
      if (!p.s.visible) continue;
      p.age += dt;
      if (p.age >= p.life) { p.s.visible = false; continue; }
      const k = p.age / p.life;
      p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
      p.s.scale.setScalar(p.size * (1 + k * 3.2));
      p.vx *= 1 - dt * 0.6; p.vz *= 1 - dt * 0.6;
      p.s.material.opacity = p.o * (1 - k);
    }
  }

  const SKID_N = isTouch ? 2500 : 4500;
  const skidGeo = new THREE.PlaneGeometry(0.22, 1); skidGeo.rotateX(-Math.PI / 2);
  const skidMesh = new THREE.InstancedMesh(skidGeo,
    new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SKID_N);
  skidMesh.frustumCulled = false; skidMesh.count = 0; scene.add(skidMesh);
  let skidIdx = 0, skidCount = 0;
  const lastSkid = [null, null, null, null];
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
  function addSkid(i, w) {
    const prev = lastSkid[i];
    if (w.slide < 0.4 || !veh.grounded) { lastSkid[i] = null; return; }
    const cur = { x: w.worldX, z: w.worldZ };
    if (prev) {
      const dx = cur.x - prev.x, dz = cur.z - prev.z, len = Math.hypot(dx, dz);
      if (len > 0.04 && len < 3) {
        _e.set(0, Math.atan2(dx, dz), 0); _q.setFromEuler(_e);
        _p.set((cur.x + prev.x) / 2, 0.012, (cur.z + prev.z) / 2); _s.set(1, 1, len + 0.05);
        _m.compose(_p, _q, _s);
        skidMesh.setMatrixAt(skidIdx, _m);
        skidIdx = (skidIdx + 1) % SKID_N; skidCount = Math.min(SKID_N, skidCount + 1);
        skidMesh.count = skidCount; skidMesh.instanceMatrix.needsUpdate = true;
      }
    }
    lastSkid[i] = cur;
  }

  // ===================================================== ВВОД
  const keys = new Set(), once = new Set(), act = new Set();
  let padSteer = 0;
  const HOLD = new Set(['left', 'right', 'gas', 'brake', 'hb', 'rideUp', 'rideDown', 'horn']);
  const take = (c) => once.delete(c);
  addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT') return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.code) >= 0) e.preventDefault();
    if (!e.repeat) once.add(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); act.clear(); });

  // перекат пальца: держишь газ и сдвигаешь палец на ручник (или тормоз) — жмутся оба
  const SLIDE = new Set(['gas', 'brake', 'hb']);
  const slideHeld = new Map();   // кнопка-хозяин → какие соседние держит
  function slideOver(owner, e) {
    if (document.body.classList.contains('editctl')) return;
    const cur = slideHeld.get(owner) || new Set(), now = new Set();
    for (const id of ['b-gas', 'b-brake', 'b-hb']) {
      const b = $(id); if (b === owner) continue;
      const r = b.getBoundingClientRect(), m = 10;
      if (e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m) now.add(b);
    }
    cur.forEach((b) => { if (!now.has(b)) { act.delete(b.dataset.act); b.classList.remove('on'); } });
    now.forEach((b) => { act.add(b.dataset.act); b.classList.add('on'); });
    slideHeld.set(owner, now);
  }
  function slideOff(owner) {
    const cur = slideHeld.get(owner); if (!cur) return;
    cur.forEach((b) => { act.delete(b.dataset.act); b.classList.remove('on'); }); slideHeld.delete(owner);
  }
  document.querySelectorAll('[data-act]').forEach((el) => {
    const name = el.dataset.act;
    const press = (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
      if (HOLD.has(name)) act.add(name); else once.add('act:' + name);
      el.classList.add('on');
    };
    const release = () => { act.delete(name); el.classList.remove('on'); slideOff(el); };
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    if (SLIDE.has(name)) el.addEventListener('pointermove', (e) => slideOver(el, e));
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  // ---- три схемы управления: стрелки / руль / полоса ----
  let ctlMode = 'arrows';
  try { const s = localStorage.getItem('ctlMode'); if (s === 'arrows' || s === 'wheel' || s === 'strip') ctlMode = s; } catch (_) { /* нет хранилища — ок */ }
  let wheelRot = 0, wheelId = null, wheelLast = 0;
  const WHEEL_MAX = 2 * Math.PI;       // руль: максимум один полный оборот (360°) в каждую сторону

  // полоса: положение пальца по горизонтали = угол руля
  {
    const pad = $('pad'), knob = $('knob');
    let pid = null;
    const move = (e) => {
      const r = pad.getBoundingClientRect();
      const span = r.width * 0.34;
      let x = clamp((e.clientX - (r.left + r.width / 2)) / span, -1, 1);
      if (Math.abs(x) < 0.04) x = 0;
      padSteer = -x;
      knob.style.transform = 'translateX(' + (x * span) + 'px)';
    };
    const end = () => { pid = null; padSteer = 0; knob.style.transform = 'translateX(0)'; };
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); pid = e.pointerId; try { pad.setPointerCapture(pid); } catch (_) { /* ok */ } move(e); });
    pad.addEventListener('pointermove', (e) => { if (e.pointerId === pid) move(e); });
    pad.addEventListener('pointerup', (e) => { if (e.pointerId === pid) end(); });
    pad.addEventListener('pointercancel', end);
    pad.addEventListener('lostpointercapture', end);
  }

  // руль: крутим пальцем по кругу, отпустили — возвращается в центр
  {
    const wheel = $('wheel');
    const ang = (e) => { const r = wheel.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
    wheel.addEventListener('pointerdown', (e) => { e.preventDefault(); wheelId = e.pointerId; wheelLast = ang(e); try { wheel.setPointerCapture(wheelId); } catch (_) { /* ok */ } });
    wheel.addEventListener('pointermove', (e) => {
      if (e.pointerId !== wheelId) return;
      const a = ang(e); let d = a - wheelLast;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      wheelLast = a; wheelRot = clamp(wheelRot + d, -WHEEL_MAX, WHEEL_MAX);
    });
    const end = (e) => { if (!e || e.pointerId === wheelId) wheelId = null; };
    wheel.addEventListener('pointerup', end); wheel.addEventListener('pointercancel', end); wheel.addEventListener('lostpointercapture', end);
  }

  function setCtlMode(m) {
    ctlMode = m; padSteer = 0; wheelRot = 0; wheelId = null;
    $('knob').style.transform = 'translateX(0)';
    document.querySelectorAll('.ctl').forEach((el) => { el.style.display = el.id === 'ctl-' + m ? 'flex' : 'none'; });
    document.querySelectorAll('#ctlmodes .chip').forEach((b) => b.classList.toggle('sel', b.dataset.mode === m));
    act.delete('left'); act.delete('right');
    try { localStorage.setItem('ctlMode', m); } catch (_) { /* ок */ }
    if (typeof resize === 'function') resize();
  }

  // острота руля (настройки → управление): меньше — плавнее и точнее, больше — резче
  let steerSens = 1; try { steerSens = +localStorage.getItem('steerSens') || 1; } catch (_) { /* ок */ }
  function readInput() {
    // на механике стрелки вверх/вниз — передачи, газ и тормоз — W/S
    const up = keys.has('KeyW') || (!manual && keys.has('ArrowUp')) || act.has('gas');
    const dn = keys.has('KeyS') || (!manual && keys.has('ArrowDown')) || act.has('brake');
    const l = keys.has('KeyA') || keys.has('ArrowLeft') || act.has('left'), r = keys.has('KeyD') || keys.has('ArrowRight') || act.has('right');
    const analog = ctlMode === 'strip' ? padSteer : ctlMode === 'wheel' ? -wheelRot / WHEEL_MAX : 0;
    return {
      gas: up ? 1 : 0,
      brake: dn ? 1 : 0,
      steer: clamp(((l ? 1 : 0) - (r ? 1 : 0) + analog) * steerSens, -1, 1),
      handbrake: keys.has('Space') || act.has('hb') ? 1 : 0,
      rideUp: keys.has('KeyE') || act.has('rideUp'),
      rideDown: keys.has('KeyQ') || act.has('rideDown'),
    };
  }

  const audio = new AudioFX();
  let audioOn = false;
  // Телефоны дают включить звук только внутри «настоящего» жеста (отпускание пальца / клик), а не в момент касания.
  // Поэтому: создаём аудио при первом касании и при КАЖДОМ жесте будим его, пока оно не заработает.
  // iPhone: просим режим «воспроизведение», чтобы звук шёл даже при включённом беззвучном переключателе.
  const music = new Music(LOBBY_MUSIC);
  try { music.vol = parseFloat(localStorage.getItem('musVol') || '0.5'); } catch (_) { /* ок */ }
  // записи настоящего СГУ Hazard 7007 (из саундпада): на сайте играют они, в копии на claude.ai — синтез
  let sguLoaded = false;
  function loadSgu() {
    if (sguLoaded || IS_ARTIFACT || !audio.ctx || typeof fetch === 'undefined') return; sguLoaded = true;
    const names = ['wail', 'yelp', 'phaser', 'horn', 'tone'];
    Promise.all(names.map((n) => fetch('assets/sgu/' + n + '.wav').then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
      .then((b) => new Promise((res, rej) => audio.ctx.decodeAudioData(b, res, rej)))))
      .then((bufs) => { const S = {}; names.forEach((n, i) => { S[n] = bufs[i]; }); [siren, wedSiren, dpsSiren].forEach((x) => x && x.setSamples(S)); })
      .catch(() => { sguLoaded = false; });
  }
  const startAudio = () => {
    try {
      if (!audioOn) {
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) { /* старые браузеры */ }
        audio.start(); audioOn = true; applyVolume();
      }
      loadSgu();
      const ctx = audio.ctx;
      if (ctx && ctx.state !== 'running') {
        ctx.resume();
        // старые iPhone: короткий беззвучный буфер внутри жеста окончательно «разблокирует» звук
        const b = ctx.createBuffer(1, 1, 22050), src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination); src.start(0);
        // плеер трека кортежа: запустить и сразу остановить внутри жеста — потом iPhone даст играть без касания
        if (!IS_ARTIFACT && CORTEGE_DEFAULT && !musWant && typeof Audio !== 'undefined') { try { const el = musElement(); musRoute(); const p = el.play(); if (p && p.then) p.then(() => { if (!musWant) el.pause(); }).catch(() => {}); } catch (_) { /* ок */ } }
      }
      if (ctx) music.start(ctx);
    } catch (_) { /* звук необязателен */ }
  };

  // ===================================================== UI
  let toastT = 0;
  function toast(msg) {
    let el = $('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'glass'; document.body.appendChild(el); }
    el.textContent = msg; el.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => { el.style.display = 'none'; }, Math.min(3200, 1400 + msg.length * 35));
  }

  // в платной сборке (PAID_BUILD) машины с некоммерческой лицензией не показываются
  for (let i = CAR_ORDER.length - 1; i >= 0; i--) if (PAID_BUILD && CARS[CAR_ORDER[i]].nonCommercial) CAR_ORDER.splice(i, 1);
  if (CAR_ORDER.indexOf(carId) < 0) carId = CAR_ORDER[0];
  CAR_ORDER.forEach(() => { $('gDots').appendChild(document.createElement('i')); });
  const stepCar = (d) => { const i = CAR_ORDER.indexOf(carId); selectCar(CAR_ORDER[(i + d + CAR_ORDER.length) % CAR_ORDER.length]); };
  $('gPrev').addEventListener('click', () => stepCar(-1));
  $('gNext').addEventListener('click', () => stepCar(1));
  const DRV = { FWD: 'передний', RWD: 'задний', AWD: 'полный' };
  function refreshGarage() {
    const c = CARS[carId];
    $('gName').textContent = c.name;
    refreshPlateUi();
    if (typeof refreshTuneTab === 'function') { if (!canDance(carId)) danceMode = 0; refreshTuneTab(); }
    $('gStats').textContent = Math.round(c.power / 735.5) + ' л.с. · ' + DRV[c.drive] + ' привод · ' + c.mass + ' кг';
    [...$('gDots').children].forEach((d, i) => d.classList.toggle('on', CAR_ORDER[i] === carId));
    refreshSguUi();
    refreshShop();
  }
  // ---- магазин: купить/продать машину (двойное нажатие — подтверждение)
  let armed = null;
  function refreshShop() {
    const owned = wallet.has(carId), p = wallet.price(carId), b = $('playBtn');
    b.classList.remove('buy', 'poor', 'armed'); armed = null;
    if (!ECON.ON) { b.textContent = 'ИГРАТЬ'; $('gPrice').textContent = ''; $('sellBtn').hidden = true; return; }
    if (owned) { b.textContent = 'ИГРАТЬ'; $('gPrice').textContent = ''; }
    else {
      const ok = wallet.coins >= p;
      b.textContent = ok ? 'КУПИТЬ · ' + fmtC(p) : 'НЕ ХВАТАЕТ ' + fmtC(p - wallet.coins); b.classList.add(ok ? 'buy' : 'poor');
      $('gPrice').textContent = '🔒 Цена: ' + fmtC(p);
    }
    $('sellBtn').hidden = !(owned && p > 0); $('sellBtn').classList.remove('armed');
    $('sellBtn').textContent = 'Продать за ' + fmtC(Math.floor(p * ECON.SELL_K));
  }
  const showWallet = () => { $('gWallet').textContent = fmtC(wallet.coins); if (mode === 'garage') refreshShop(); };
  wallet.onChange(showWallet);
  if (!ECON.ON) document.querySelector('.wal').style.display = 'none';   // бета: кошелька и промокодов не видно
  $('gWallet').addEventListener('click', () => toast('Коины ₭: дрифт, Шашки, задания, вход каждый день и промокоды из @' + TG_BOT));
  $('sellBtn').addEventListener('click', () => {
    const p = Math.floor(wallet.price(carId) * ECON.SELL_K), b = $('sellBtn');
    if (armed !== 'sell') { refreshShop(); armed = 'sell'; b.classList.add('armed'); b.textContent = 'Точно продать за ' + fmtC(p) + '? Нажми ещё раз'; setTimeout(() => { if (armed === 'sell') refreshShop(); }, 3000); return; }
    const g = wallet.sell(carId); toast('💸 Продано: +' + fmtC(g)); refreshShop();
  });
  // ---- промокоды
  {
    const close = () => $('promo').classList.remove('show');
    $('gPromo').addEventListener('click', () => { $('promoMsg').textContent = ''; $('promoIn').value = ''; $('promo').classList.add('show'); setTimeout(() => $('promoIn').focus(), 50); });
    $('promoX').addEventListener('click', close);
    $('promoGo').addEventListener('click', () => {
      const r = wallet.redeem($('promoIn').value);
      $('promoMsg').style.color = r.ok ? '#1fe08a' : '#ff6b6b';
      $('promoMsg').textContent = r.ok ? '🎉 +' + fmtC(r.amount) : r.msg;
      if (r.ok) { audio.tick(); setTimeout(close, 1400); }
    });
  }
  // разделы лобби: Машина / Карта / Настройки (настройки — открываются окном)
  document.querySelectorAll('[data-sec]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.sec === 'set') { openSettings(true); return; }
    document.querySelectorAll('[data-sec]').forEach((x) => x.classList.toggle('sel', x === b));
    document.querySelectorAll('.sec').forEach((x) => x.classList.toggle('sel', x.id === 'sec-' + b.dataset.sec));
  }));
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('sel', x === t));
    document.querySelectorAll('.tabpane').forEach((x) => x.classList.toggle('sel', x.id === 'tab-' + t.dataset.tab));
    requestAnimationFrame(resize);
  }));

  const SLIDERS = [
    ['rideHeight', 'Высота кузова', -1, 1], ['rideF', 'Высота перед', -1, 1], ['rideR', 'Высота зад', -1, 1], ['springF', 'Пружины перед', 0.4, 2.2], ['springR', 'Пружины зад', 0.4, 2.2],
    ['damper', 'Амортизаторы', 0.3, 2.5], ['arb', 'Стабилизаторы', 0, 3], ['gripF', 'Сцепление перед', 0.5, 1.4],
    ['gripR', 'Сцепление зад', 0.5, 1.4], ['assist', 'Помощь в заносе (0 = без)', 0, 1.2], ['gripAssist', 'Цепкость в поворотах (0 = симулятор)', 0, 1], ['lock', 'Выворот колёс', 0.8, 1.8], ['power', 'Мощность', 0.4, 2.5], ['hbMu', 'Ручник (блок. колёс)', 0.2, 1.2],
  ];
  const sliderEls = {};
  SLIDERS.forEach(([key, label, min, max]) => {
    const row = document.createElement('div'); row.className = 'row';
    row.innerHTML = '<label><span>' + label + '</span><output></output></label><input type="range" min="' + min + '" max="' + max + '" step="0.01">';
    const inp = row.querySelector('input'), out = row.querySelector('output');
    inp.addEventListener('input', () => { tune[key] = parseFloat(inp.value); out.textContent = tune[key].toFixed(2); });
    sliderEls[key] = { inp, out };
    $('sliders').appendChild(row);
  });
  Object.keys(PRESETS).forEach((name) => {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = name;
    b.addEventListener('click', () => { Object.assign(tune, DEFAULT_TUNE, PRESETS[name]); refreshUI(); });
    $('presets').appendChild(b);
    const g = b.cloneNode(true); g.addEventListener('click', () => { Object.assign(tune, DEFAULT_TUNE, PRESETS[name]); refreshUI(); toast('Пресет: ' + name); });
    $('gPresets').appendChild(g);
  });
  $('gTuneAll').addEventListener('click', () => setSheet(!$('sheet').classList.contains('open')));

  // ---------- СГУ: интерфейс ----------
  const siren = new Siren(audio);
  const dpsSiren = new Siren(audio); dpsSiren.vol = 0.5;
  const wedSiren = new Siren(audio); wedSiren.vol = 0; let wedSgu = { t: 0, act: null };   // СГУ колонны: кряки, вой, «пульсар»
  let wedMusic = null;   // трек на фон кортежа
  let ambWed = null, ambWedT = 70 + Math.random() * 110, ambWedBusy = false;   // свадьба, проезжающая по городу
  const trafAudio = new TrafficAudio(audio);
  // зацикленный звук через Web Audio: url или файл (Blob); возвращает { vol(v), stop() }
  // зацикленный звук через Web Audio. Трек распаковывается один раз и запоминается (распаковка тяжёлая — десятки МБ);
  // если звук игры ещё не «проснулся» — ждём и стартуем сами; при сбое загрузки — до 3 повторов
  const sndCache = new Map();
  function getBuf(src) {
    const ctx = audio.ctx; if (!ctx) return null;
    if (!sndCache.has(src)) {
      const p = (typeof src === 'string' ? fetch(src).then((r) => { if (!r.ok) throw new Error('нет файла'); return r.arrayBuffer(); }) : src.arrayBuffer())
        .then((buf) => new Promise((res, rej) => ctx.decodeAudioData(buf, res, rej)));
      p.catch(() => sndCache.delete(src));
      sndCache.set(src, p);
    }
    return sndCache.get(src);
  }
  function loopSound(src) {
    const h = { g: null, s: null, dead: false, v: 0, tries: 0,
      vol(v) { this.v = v; if (this.g && audio.ctx) this.g.gain.setTargetAtTime(v, audio.ctx.currentTime, 0.15); },
      stop() { this.dead = true; try { if (this.s) this.s.stop(); } catch (_) { /* ок */ } } };
    const attempt = () => {
      if (h.dead || h.s) return;
      const ctx = audio.ctx, bp = getBuf(src);
      if (!ctx || !bp) { setTimeout(attempt, 600); return; }
      bp.then((ab) => {
        if (h.dead || h.s) return;
        const s = ctx.createBufferSource(); s.buffer = ab; s.loop = true; const g = ctx.createGain(); g.gain.value = h.v;
        s.connect(g); g.connect(ctx.destination); s.start(); h.s = s; h.g = g;
      }).catch(() => { if (++h.tries < 3) setTimeout(attempt, 2000); else toast('Не удалось загрузить звук кортежа'); });
    };
    attempt();
    return h;
  }
  // длинный трек кортежа — потоком через <audio> (без распаковки всего файла в память: на iPhone десятки МБ не влезали,
  // и песня молчала). Громкость — через Web Audio (iPhone игнорирует audio.volume). Элемент «разблокируется» первым касанием.
  let musEl = null, musSrc = null, musGain = null, musWant = false;
  function musElement() {
    if (musEl) return musEl;
    musEl = new Audio(); musEl.loop = true; musEl.preload = 'auto'; musEl.crossOrigin = 'anonymous'; musEl.setAttribute('playsinline', '');
    if (!IS_ARTIFACT && CORTEGE_DEFAULT) musEl.src = CORTEGE_DEFAULT;
    return musEl;
  }
  function musRoute() {
    const ctx = audio.ctx; if (!ctx || musSrc) return;
    try { musSrc = ctx.createMediaElementSource(musElement()); musGain = ctx.createGain(); musGain.gain.value = 0; musSrc.connect(musGain); musGain.connect(ctx.destination); } catch (_) { musSrc = null; }
  }
  const musTry = () => { if (!musWant || !musEl) return; const p = musEl.play(); if (p && p.catch) p.catch(() => { /* ждём следующего касания */ }); };
  addEventListener('pointerdown', () => { if (musWant && musEl && musEl.paused) musTry(); }, true);
  function streamSound(src) {
    if (typeof Audio === 'undefined') return loopSound(src);
    const el = musElement(); musRoute();
    const url = typeof src === 'string' ? src : URL.createObjectURL(src);
    if (el.getAttribute('data-src') !== url) { el.src = url; el.setAttribute('data-src', url); }
    musWant = true; try { el.currentTime = 0; } catch (_) { /* ок */ } musTry();
    return {
      vol(v) { if (musGain && audio.ctx) musGain.gain.setTargetAtTime(v, audio.ctx.currentTime, 0.15); else el.volume = Math.min(1, v); },
      stop() { musWant = false; try { el.pause(); } catch (_) { /* ок */ } if (musGain && audio.ctx) musGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.05); },
    };
  }
  // заранее распаковать трек и гудки кортежа, чтобы при встрече со свадьбой играли сразу
  const preloadCortege = () => { if (IS_ARTIFACT) return; [CORTEGE_HORNS].forEach((src) => { if (src) { const p = getBuf(src); if (p) p.catch(() => {}); } }); };
  let wedHorns = null; const wedHornsOk = !!CORTEGE_HORNS && !IS_ARTIFACT;   // запись гудков колонны
  // трек кортежа — файл с устройства игрока, хранится у него в браузере (IndexedDB) и никуда не загружается
  let cortegeBlob = null;
  const idb = (fn) => new Promise((res) => { try { const rq = indexedDB.open('kavkaz_cars', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('files'); rq.onsuccess = () => fn(rq.result.transaction('files', 'readwrite').objectStore('files'), res); rq.onerror = () => res(null); } catch (_) { res(null); } });
  idb((st, res) => { const g = st.get('cortege'); g.onsuccess = () => { cortegeBlob = g.result || null; res(); refreshCortegeUi(); }; g.onerror = () => res(); });
  function refreshCortegeUi() { const el = $('cortegeName'); if (el) el.textContent = cortegeBlob ? '🎵 ' + (cortegeBlob.name || 'свой трек') : (CORTEGE_DEFAULT && !IS_ARTIFACT ? 'по умолчанию — Макка Межиева' : 'не выбран — в кортеже играет «Кавказ FM»'); }   // сирена погони ДПС (громкость по расстоянию)
  const horn = new CarHorn(audio); let hornCounted = false, hornActive = false, hornPrev = false, hornSeqT = 0;
  let hornType = 'std'; try { hornType = localStorage.getItem('hornType') || 'std'; } catch (_) { /* ок */ }
  if (hornType !== 'std' && hornType !== 'train') hornType = 'std';   // остались только обычный и паровоз
  HORN_SEQ.double = [[418, 0.16], [0, 0.07], [418, 0.2]]; HORN_SEQ.train = [[185, 0.45], [0, 0.08], [185, 1.1]];
  const radio = new Radio(audio); let radioSt = 'off', radioVol = 0.6;
  try { radioSt = localStorage.getItem('radio') || 'off'; radioVol = parseFloat(localStorage.getItem('radioVol') || '0.6'); } catch (_) { /* ок */ }
  let weather = '0'; try { weather = localStorage.getItem('rain') || '0'; } catch (_) { /* ок */ }   // 0 — ясно, 1 — дождь, 2 — снег
  let rainOn = weather === '1';
  const rainFx = new Rain(scene, audio, isTouch); let wetShown = -1;
  const snowFx = new Snow(scene, isTouch);
  [['0', 'Нет'], ['1', 'Установить']].forEach(([v, name]) => {
    const b = document.createElement('button'); b.className = 'chip'; b.dataset.si = v; b.textContent = name;
    b.addEventListener('click', () => {
      try { localStorage.setItem('strobes_' + carId, v); } catch (_) { /* ок */ }
      attachStrobes(currentView); strobesOn = v === '1'; refreshSguUi();
    });
    $('strobeInstall').appendChild(b);
  });
  STROBE_PATTERNS.forEach(([id, name]) => {
    const b = document.createElement('button'); b.className = 'chip'; b.dataset.bp = id; b.textContent = name;
    b.addEventListener('click', () => { strobePat = id; try { localStorage.setItem('strobePat', id); } catch (_) { /* ок */ } refreshSguUi(); });
    $('strobePatterns').appendChild(b);
  });
  function toggleStrobes() {
    if (!currentView || !currentView.strobes) { toast('Стробы не установлены — поставьте их в гараже: «Спецсигналы»'); strobesOn = false; refreshSguUi(); return; }
    strobesOn = !strobesOn; refreshSguUi();
  }
  function nextPattern() {
    const i = STROBE_PATTERNS.findIndex((p) => p[0] === strobePat);
    strobePat = STROBE_PATTERNS[(i + 1) % STROBE_PATTERNS.length][0]; toast('Стробы: ' + STROBE_PATTERNS.find((p) => p[0] === strobePat)[1]); refreshSguUi();
  }
  function setSiren(m) {
    siren.setMode(siren.mode === m ? 'off' : m);
    if (siren.mode !== 'off' && currentView && currentView.strobes) strobesOn = true;
    refreshSguUi();
  }
  function refreshSguUi() {
    const inst = strobesInstalled(carId) ? '1' : '0';
    document.querySelectorAll('#strobeInstall .chip').forEach((b) => b.classList.toggle('sel', b.dataset.si === inst));
    document.querySelectorAll('#strobePatterns .chip').forEach((b) => b.classList.toggle('sel', b.dataset.bp === strobePat));
    $('gTestBeacon').textContent = strobesOn ? 'Выключить стробы' : 'Включить стробы';
    $('gTestSiren').textContent = 'Сирена: ' + SIREN_NAMES[siren.mode];
    document.querySelectorAll('#sgu .sbtn').forEach((b) => {
      const k = b.dataset.sgu;
      if (k === 'man' || k === 'quack') return;
      b.classList.toggle('on', k === 'beacon' ? strobesOn : (k === siren.mode));
      if (k === 'pattern') b.textContent = STROBE_PATTERNS.find((p) => p[0] === strobePat)[1];
    });
    const q = document.querySelector('.sguBtn'); if (q) q.classList.toggle('lit', strobesOn || siren.mode !== 'off');
    const rm = document.getElementById('rMode'); if (rm) rm.textContent = siren.mode === 'off' ? 'STANDBY' : (SIREN_NAMES[siren.mode] || siren.mode).toUpperCase();
    const rr = document.getElementById('remote'); if (rr) rr.classList.toggle('live', siren.mode !== 'off');
  }
  $('gTestBeacon').addEventListener('click', () => { startAudio(); toggleStrobes(); });
  $('gTestSiren').addEventListener('click', () => { startAudio(); siren.next(); refreshSguUi(); });
  const gm = $('gTestMan');
  gm.addEventListener('pointerdown', (e) => { e.preventDefault(); startAudio(); siren.man(true); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => gm.addEventListener(ev, () => siren.man(false)));
  const gq = $('gTestQuack');
  gq.addEventListener('pointerdown', (e) => { e.preventDefault(); startAudio(); siren.quack(true); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => gq.addEventListener(ev, () => siren.quack(false)));
  document.querySelectorAll('#sgu .sbtn').forEach((b) => {
    const k = b.dataset.sgu;
    if (k === 'quack' || k === 'man') {
      const fn = (on) => (k === 'man' ? siren.man(on) : siren.quack(on));
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); startAudio(); try { b.setPointerCapture(e.pointerId); } catch (_) { /* ок */ } fn(true); b.classList.add('on'); });
      const up = () => { fn(false); b.classList.remove('on'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    } else {
      b.addEventListener('click', () => {
        if (k === 'beacon') toggleStrobes(); else if (k === 'pattern') nextPattern(); else setSiren(k);
      });
    }
  });


  // «Ахмат-Арена»: дрифт на поле — трибуны встают и аплодируют, гул стадиона
  let roar = null;
  function arenaCheer(dt) {
    const ar = curMap && curMap.arena; let inside = false;
    if (ar && mode === 'drive') { const dx = (veh.x - ar.x) / ar.a, dz = (veh.z - ar.z) / ar.b; inside = dx * dx + dz * dz < 1.15; }
    if (inside && veh.drift.active && veh.speed > 5) crowds.cheer = Math.max(crowds.cheer, 2.2);
    const ctx = audio.ctx; if (!ctx) return;
    if (!roar && inside) {   // гул: шум через полосовой фильтр, громкость дрожит, как живая толпа
      const len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(i / 900) * Math.sin(i / 2300));
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = b; src.loop = true;
      f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 0.5; g.gain.value = 0; src.connect(f); f.connect(g); g.connect(ctx.destination); src.start();
      roar = { g, src };
    }
    if (roar) {
      const target = !inside ? 0 : crowds.cheer > 0 ? 0.32 * vol * (0.85 + Math.random() * 0.3) : 0.035 * vol;
      roar.g.gain.setTargetAtTime(target, ctx.currentTime, crowds.cheer > 0 ? 0.15 : 0.6);
    }
  }
  // барабан лезгинки у круга танцоров: синтез (низкий удар + шлепок), громкость по расстоянию
  let lezgNext = 0, lezgStep = 0;
  function lezgDrum() {
    const ctx = audio.ctx, sp = curMap && curMap.lezgSpot;
    if (!ctx || !sp || mode !== 'drive' || ctx.state !== 'running') return;
    const d = Math.hypot(camera.position.x - sp[0], camera.position.z - sp[1]);
    if (d > 70) { lezgNext = 0; return; }
    const g0 = 0.5 * vol * Math.pow(1 - d / 70, 1.6), now = ctx.currentTime, step = 60 / 168 / 2;   // 168 уд/мин, восьмые
    if (lezgNext < now) lezgNext = now + 0.05;
    while (lezgNext < now + 0.2) {
      const pat = [1, 0, 2, 2, 1, 0, 2, 0, 1, 2, 2, 0, 1, 0, 2, 2][lezgStep % 16], t = lezgNext;
      if (pat === 1) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.18); g.gain.setValueAtTime(g0, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.3); }
      else if (pat === 2) { const b = ctx.createBuffer(1, 2205, 44100), dd = b.getChannelData(0); for (let i = 0; i < dd.length; i++) dd[i] = (Math.random() * 2 - 1) * Math.exp(-i / 300); const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = b; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.2; g.gain.value = g0 * 0.8; n.connect(f); f.connect(g); g.connect(ctx.destination); n.start(t); }
      lezgNext += step; lezgStep++;
    }
  }
  // ---------- пульт СГУ слева: MAN и HORN — пока держишь, РЕЖИМ — следующий режим сирены ----------
  let remoteOn = true; try { remoteOn = localStorage.getItem('remote') !== '0'; } catch (_) { /* ок */ }
  const applyRemote = () => { document.body.classList.toggle('noremote', !remoteOn); $('remoteTgl').textContent = '📟 Пульт СГУ: ' + (remoteOn ? 'вкл' : 'выкл'); $('remoteTgl').classList.toggle('sel', remoteOn); };
  $('remoteTgl').addEventListener('click', () => { remoteOn = !remoteOn; try { localStorage.setItem('remote', remoteOn ? '1' : '0'); } catch (_) { /* ок */ } applyRemote(); });
  applyRemote();
  document.querySelectorAll('#remote button').forEach((b) => {
    const k = b.dataset.r;
    if (k === 'mode') {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); startAudio(); siren.next(); if (siren.mode !== 'off' && currentView && currentView.strobes) strobesOn = true; refreshSguUi(); });
      return;
    }
    const fn = (on) => (k === 'man' ? siren.man(on) : siren.quack(on));
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); startAudio(); try { b.setPointerCapture(e.pointerId); } catch (_) { /* ок */ } fn(true); b.classList.add('on'); });
    const up = () => { if (!b.classList.contains('on')) return; fn(false); b.classList.remove('on'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  });

  // ---------- вкладка «Тюнинг»: тонировка, подвеска перед/зад, танец ----------
  function refreshTuneTab() {
    refreshNeonUi(); refreshStyleUi();
    const t = tintLevel(carId);
    $('tint').value = t; $('tintOut').textContent = Math.round(t * 100) + '%';
    $('gRideF').value = tune.rideF; $('rideFOut').textContent = tune.rideF.toFixed(2);
    $('gRideR').value = tune.rideR; $('rideROut').textContent = tune.rideR.toFixed(2);
    const can = canDance(carId), factory = !!CARS[carId].dance;
    $('danceRow').style.display = can ? '' : 'none';
    $('airFactory').style.display = factory ? '' : 'none';
    document.querySelectorAll('#airRow [data-air]').forEach((b) => { b.style.display = factory ? 'none' : ''; b.classList.toggle('sel', b.dataset.air === (airInstalled(carId) ? '1' : '0')); });
    $('gDance').textContent = 'Танец: ' + DANCE_NAMES[can ? danceMode : 0];
    const qb = document.querySelector('.qrow .danceBtn'); if (qb) { qb.style.display = can ? '' : 'none'; qb.classList.toggle('lit', can && danceMode > 0); }
  }
  $('tint').addEventListener('input', (e) => { try { localStorage.setItem('tint_' + carId, e.target.value); } catch (_) { /* ок */ } applyTint(currentView); refreshTuneTab(); });
  $('gRideF').addEventListener('input', (e) => { tune.rideF = parseFloat(e.target.value); refreshUI(); refreshTuneTab(); });
  $('gRideR').addEventListener('input', (e) => { tune.rideR = parseFloat(e.target.value); refreshUI(); refreshTuneTab(); });
  $('gDance').addEventListener('click', () => { nextDance(); });
  document.querySelectorAll('#airRow [data-air]').forEach((b) => b.addEventListener('click', () => {
    try { localStorage.setItem('air_' + carId, b.dataset.air); } catch (_) { /* ок */ }
    if (b.dataset.air === '0') danceMode = 0;
    refreshTuneTab();
  }));


  // ---------- неон в тюнинге ----------
  {
    const cs = $('neonColors');
    NEON_COLORS.forEach(([c, name]) => { const b = document.createElement('button'); b.className = 'chip swatch'; b.dataset.c = c; b.title = name; b.style.setProperty('--sw', c); cs.appendChild(b); });
    const ms = $('neonModes');
    NEON_MODES.forEach((name, i) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.m = i; b.textContent = name; ms.appendChild(b); });
    const upd = (fn) => { const st = neonState(carId); fn(st); saveNeon(carId, st); neonChanged(); };
    document.querySelectorAll('#neonRow [data-neon]').forEach((b) => b.addEventListener('click', () => upd((st) => { st.inst = b.dataset.neon === '1'; st.on = true; })));
    cs.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) upd((st) => { st.c = b.dataset.c; if (st.m === 2 || st.m === 4) st.m = 0; }); });
    $('neonCustom').addEventListener('input', (e) => upd((st) => { st.c = e.target.value; if (st.m === 2 || st.m === 4) st.m = 0; }));
    ms.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) upd((st) => { st.m = +b.dataset.m; }); });
  }
  function refreshNeonUi() {
    const st = neonState(carId);
    document.querySelectorAll('#neonRow [data-neon]').forEach((b) => b.classList.toggle('sel', b.dataset.neon === (st.inst ? '1' : '0')));
    $('neonOpts').style.display = st.inst ? '' : 'none';
    document.querySelectorAll('#neonColors [data-c]').forEach((b) => b.classList.toggle('sel', b.dataset.c === st.c));
    $('neonCustom').value = st.c;
    document.querySelectorAll('#neonModes [data-m]').forEach((b) => b.classList.toggle('sel', +b.dataset.m === st.m));
    const q = document.querySelector('.neonBtn');
    if (q) { q.style.display = st.inst ? '' : 'none'; q.classList.toggle('lit', st.inst && st.on); q.style.setProperty('--neon', st.c); }
  }
  function toggleNeon() {
    const st = neonState(carId); if (!st.inst) return;
    st.on = !st.on; saveNeon(carId, st); neonChanged(); toast(st.on ? 'Неон: вкл' : 'Неон: выкл');
  }

  // ---------- вкладка «Номера» ----------
  function refreshPlateUi() {
    const st = plateState(carId);
    drawPlate($('platePrev'), st);
    document.querySelectorAll('#plCountry .chip').forEach((b) => b.classList.toggle('sel', b.dataset.c === st.c));
    const ae = document.activeElement;
    if (ae !== $('plText')) $('plText').value = normPlate(st.c, st.t);
    if (ae !== $('plRegion')) $('plRegion').value = st.r || '';
    $('plRegion').style.display = (st.c === 'ru' || st.c === 'kz') ? '' : 'none';
    $('plText').placeholder = { ru: 'А777АА', kz: '777AAA', am: '77AA777', ge: 'AA777AA' }[st.c];
    const regs = st.c === 'ru' ? RU_REGIONS : st.c === 'kz' ? KZ_REGIONS : [];
    $('plRegions').innerHTML = regs.map(([r, n]) => `<button class="chip${st.r === r ? ' sel' : ''}" data-r="${r}">${r} <small style="opacity:.6">${n}</small></button>`).join('');
    $('plPresets').innerHTML = (PLATE_PRESETS[st.c] || []).map((t) => `<button class="chip" data-t="${t}">${normPlate(st.c, t)}</button>`).join('');
  }
  function setPlate(ch) {
    const st = Object.assign(plateState(carId), ch);
    if (ch.c && ch.c !== 'ru' && ch.c !== 'kz') st.r = '';
    if (ch.c === 'kz' && !/^\d{2}$/.test(st.r || '')) st.r = '01';
    if (ch.c === 'ru' && !st.r) st.r = '95';
    st.t = normPlate(st.c, st.t);
    savePlate(carId, st);
    if (currentView && currentView.plates) updatePlates(currentView.plates, st);
    refreshPlateUi();
  }
  $('plCountry').innerHTML = PLATE_COUNTRIES.map(([c, n]) => `<button class="chip" data-c="${c}">${n}</button>`).join('');
  document.querySelectorAll('#plCountry .chip').forEach((b) => b.addEventListener('click', () => setPlate({ c: b.dataset.c, t: plateState(carId).c === b.dataset.c ? plateState(carId).t : randomPlate(b.dataset.c) })));
  $('plText').addEventListener('input', (e) => setPlate({ t: e.target.value }));
  $('plText').addEventListener('blur', refreshPlateUi);
  $('plRegion').addEventListener('input', (e) => setPlate({ r: e.target.value.replace(/\D/g, '').slice(0, 3) }));
  $('plRegion').addEventListener('blur', refreshPlateUi);
  $('plRandom').addEventListener('click', () => setPlate({ t: randomPlate(plateState(carId).c) }));
  $('plRegions').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) setPlate({ r: b.dataset.r }); });
  $('plPresets').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) setPlate({ t: b.dataset.t }); });
  refreshPlateUi();

  // ---------- настройки: громкость, графика ----------
  let quality = 'high', vol = 0.8;
  try { vol = parseFloat(localStorage.getItem('vol') || '0.8'); siren.vol = parseFloat(localStorage.getItem('sirVol2') || '0.45'); } catch (_) { /* ок */ }
  // ---- графика: 4 готовых набора + ручная настройка (хранится на устройстве) ----
  // pr — резкость (доля от плотности экрана), sh — тени 0..3, far — дальность, det — детализация города (текстуры, деревья),
  // fx — живой свет от мигалок, fps — ограничение кадров (0 — без ограничения), aa — сглаживание (после перезапуска)
  const DPR = window.devicePixelRatio || 1;
  const GFX_PRESETS = {
    perf: { pr: 0.6, sh: 0, far: 170, det: 0, fx: 0, fps: 60, aa: 0 },
    mid: { pr: 1.0, sh: 1, far: 280, det: 1, fx: 0, fps: 60, aa: 0 },
    high: { pr: 1.4, sh: 2, far: 420, det: 1, fx: 1, fps: 0, aa: 1 },
    clear: { pr: 2.0, sh: 3, far: 560, det: 1, fx: 1, fps: 0, aa: 1 },
  };
  const GFX_NAMES = { perf: '⚡ Макс. производительность', mid: 'Средняя', high: 'Высокая', clear: '💎 Чёткая картинка', custom: '🛠 Ручная' };
  const SH_NAMES = ['Выкл', 'Низкие', 'Средние', 'Высокие'];
  let gfxPreset = isTouch ? 'mid' : 'high', G = { ...GFX_PRESETS[gfxPreset] };
  try {
    const sv = JSON.parse(localStorage.getItem('gfx') || 'null');
    if (sv && sv.preset) { gfxPreset = sv.preset; G = { ...GFX_PRESETS[gfxPreset === 'custom' ? 'mid' : gfxPreset], ...(sv.g || {}) }; }
    else { const old = localStorage.getItem('quality'); if (old === 'low') { gfxPreset = 'perf'; G = { ...GFX_PRESETS.perf }; } else if (old === 'high') { gfxPreset = 'clear'; G = { ...GFX_PRESETS.clear }; } }
  } catch (_) { /* ок */ }
  quality = G.det ? 'high' : 'low';
  const saveGfx = () => { try { localStorage.setItem('gfx', JSON.stringify({ preset: gfxPreset, g: G })); } catch (_) { /* ок */ } };
  let lvl = 0, shadowTick = 0, viewFar = 560;
  function applyLevel() {
    pixelRatio = Math.min(DPR, G.pr);
    renderer.setPixelRatio(pixelRatio); renderer.setSize(innerWidth, innerHeight, false);
    const shOn = G.sh > 0;
    if (renderer.shadowMap.enabled !== shOn) {
      renderer.shadowMap.enabled = shOn; sun.castShadow = shOn;
      [scene, garage].forEach((sc) => sc.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }));
    }
    const sm = G.sh >= 3 ? 2048 : 1024;
    if (shOn && sun.shadow.mapSize.x !== sm) { sun.shadow.mapSize.set(sm, sm); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    renderer.shadowMap.autoUpdate = G.sh !== 1;           // «низкие» — тени обновляются через кадр
    lvl = G.fx ? 3 : 1;
    viewFar = G.far; applyFar();
    if (currentView && currentView.strobes) currentView.strobes.lights.forEach((l) => { l.light.visible = !!G.fx; });
    quality = G.det ? 'high' : 'low';
    $('qInfo').textContent = 'Сейчас: ' + GFX_NAMES[gfxPreset] + ' · ' + Math.round(pixelRatio * 100) + '% резкости · дальность ' + G.far + ' м · тени: ' + SH_NAMES[G.sh].toLowerCase();
  }
  // дальность: дальше camera.far ничего не рисуется, туман прячет край
  function applyFar() {
    const mapFar = curMap ? (curMap.fogFar || 480) : 480;
    camera.far = Math.min(viewFar, mapFar + 40); camera.updateProjectionMatrix();
    scene.fog.far = Math.min(mapFar, viewFar * 0.95); scene.fog.near = scene.fog.far * 0.22;
  }
  function autoTune() { /* автоподбор убран: уровень выбирает игрок */ }
  // авто-плавность: временно снижает резкость при просадках (настройки игрока не трогает)
  const autoRes = (k) => { renderer.setPixelRatio(pixelRatio * k); renderer.setSize(innerWidth, innerHeight, false); };
  try { ENGINE.AUTO.on = localStorage.getItem('autoSmooth') !== '0'; ENGINE.PERF.setOn(localStorage.getItem('perfHud') === '1' || /[?&]perf/.test(location.search)); } catch (_) { /* ок */ }
  const refreshEngUi = () => { document.querySelectorAll('#gAuto .chip').forEach((b) => b.classList.toggle('sel', +b.dataset.v === +ENGINE.AUTO.on)); document.querySelectorAll('#gPerf .chip').forEach((b) => b.classList.toggle('sel', +b.dataset.v === +ENGINE.PERF.on)); };
  document.querySelectorAll('#gAuto .chip').forEach((b) => b.addEventListener('click', () => { ENGINE.AUTO.on = b.dataset.v === '1'; try { localStorage.setItem('autoSmooth', ENGINE.AUTO.on ? '1' : '0'); } catch (_) { /* ок */ } if (!ENGINE.AUTO.on) autoRes(1); refreshEngUi(); }));
  document.querySelectorAll('#gPerf .chip').forEach((b) => b.addEventListener('click', () => { ENGINE.PERF.setOn(b.dataset.v === '1'); try { localStorage.setItem('perfHud', ENGINE.PERF.on ? '1' : '0'); } catch (_) { /* ок */ } refreshEngUi(); }));
  refreshEngUi();
  function refreshGfxUi() {
    document.querySelectorAll('#quality .chip').forEach((b) => b.classList.toggle('sel', b.dataset.q === gfxPreset));
    $('gPr').value = G.pr; $('gPrOut').textContent = Math.round(Math.min(DPR, G.pr) * 100) + '%';
    $('gFar').value = G.far; $('gFarOut').textContent = G.far + ' м';
    const sel = (id, v) => document.querySelectorAll('#' + id + ' .chip').forEach((b) => b.classList.toggle('sel', +b.dataset.v === +v));
    sel('gSh', G.sh); sel('gDet', G.det); sel('gFx', G.fx); sel('gFps', G.fps); sel('gAa', G.aa);
  }
  function applyQuality() { applyLevel(); refreshGfxUi(); }
  const gfxSet = (k, v) => {
    G[k] = v; gfxPreset = Object.keys(GFX_PRESETS).find((p) => Object.keys(G).every((q) => GFX_PRESETS[p][q] === G[q])) || 'custom';
    saveGfx(); applyQuality();
    if (k === 'aa') toast('Сглаживание применится после перезапуска игры');
    if (k === 'det' && mode === 'drive') toast('Детализация города применится при следующем выезде');
  };
  document.querySelectorAll('#quality .chip').forEach((b) => b.addEventListener('click', () => { gfxPreset = b.dataset.q; G = { ...GFX_PRESETS[gfxPreset] }; saveGfx(); applyQuality(); }));
  $('gPr').addEventListener('input', (e) => gfxSet('pr', parseFloat(e.target.value)));
  $('gFar').addEventListener('input', (e) => gfxSet('far', parseInt(e.target.value, 10)));
  ['gSh', 'gDet', 'gFx', 'gFps', 'gAa'].forEach((id) => document.querySelectorAll('#' + id + ' .chip').forEach((b) => b.addEventListener('click', () => gfxSet({ gSh: 'sh', gDet: 'det', gFx: 'fx', gFps: 'fps', gAa: 'aa' }[id], +b.dataset.v))));
  function applyVolume() {
    $('vol').value = vol; $('volOut').textContent = Math.round(vol * 100) + '%';
    $('sirVol').value = siren.vol; $('sirOut').textContent = Math.round(siren.vol * 100) + '%';
    $('sirVol2').value = siren.vol; $('sirOut2').textContent = Math.round(siren.vol * 100) + '%';
    if (audio.master) audio.master.gain.value = 0.3 * vol;
    $('musVol').value = music.vol; $('musOut').textContent = Math.round(music.vol * 100) + '%'; music.apply();
    siren.masterVol = vol;
  }
  $('vol').addEventListener('input', (e) => { vol = parseFloat(e.target.value); try { localStorage.setItem('vol', vol); } catch (_) { /* ок */ } applyVolume(); });
  $('musVol').addEventListener('input', (e) => { music.vol = parseFloat(e.target.value); try { localStorage.setItem('musVol', music.vol); } catch (_) { /* ок */ } applyVolume(); });
  ['sirVol', 'sirVol2'].forEach((id) => $(id).addEventListener('input', (e) => { siren.vol = parseFloat(e.target.value); try { localStorage.setItem('sirVol2', siren.vol); } catch (_) { /* ок */ } applyVolume(); }));
  // ---- тахометр-спидометр: стрелка оборотов, красная зона, передача, скорость; на механике — лампа переключения ----
  const tachoNeedle = () => $('tNeedle');
  let tachoRpm = 0;
  function updateTacho() {
    const eng = audio.eng, red = eng.red || 7000, max = Math.ceil((red * 1.1) / 1000) * 1000;
    if (!$('tacho').dataset.max || +$('tacho').dataset.max !== max) buildTacho(max, red);
    tachoRpm += (audio.rpmS - tachoRpm) * 0.35;
    const a = -120 + 240 * clamp(tachoRpm / max, 0, 1);
    tachoNeedle().setAttribute('transform', `rotate(${a.toFixed(1)} 60 60)`);
    $('tGear').textContent = manual ? String(audio.box.gear) : 'D' + audio.box.gear;
    $('tSpeed').textContent = Math.round(veh.kmh);
    $('tacho').classList.toggle('shift', manual && tachoRpm > red * 0.9);
  }
  function buildTacho(max, red) {
    const t = $('tacho'); t.dataset.max = max;
    const ticks = $('tTicks'); ticks.innerHTML = '';
    const P = (ang, r) => { const a = ((ang - 90) * Math.PI) / 180; return [60 + Math.cos(a) * r, 60 + Math.sin(a) * r]; };
    for (let v = 0; v <= max; v += 500) {
      const ang = -120 + (240 * v) / max, big = v % 1000 === 0, [x1, y1] = P(ang, big ? 43 : 46), [x2, y2] = P(ang, 50);
      ticks.insertAdjacentHTML('beforeend', `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${v >= red ? '#ff3b30' : '#fff'}" stroke-width="${big ? 2.2 : 1.2}"/>`);
      if (big) { const [tx, ty] = P(ang, 35); ticks.insertAdjacentHTML('beforeend', `<text x="${tx}" y="${ty + 3}" text-anchor="middle" font-size="8" fill="${v >= red ? '#ff6b60' : '#dfe'}">${v / 1000}</text>`); }
    }
    const [ax, ay] = P(-120 + (240 * red) / max, 50), [bx, by] = P(120, 50);
    $('tRed').setAttribute('d', `M${ax},${ay} A50,50 0 0 1 ${bx},${by}`);
  }

  // ---- коробка передач: автомат / механика ----
  let manual = false;
  try { manual = localStorage.getItem('trans') === 'manual'; } catch (_) { /* ок */ }
  function setTrans(t) {
    manual = t === 'manual'; audio.box.manual = manual;
    try { localStorage.setItem('trans', t); } catch (_) { /* ок */ }
    document.body.classList.toggle('manual', manual);
    document.querySelectorAll('.transModes [data-trans]').forEach((b) => b.classList.toggle('sel', b.dataset.trans === t));
  }
  let lastVW = 0;
  // кулиса: позиции передач в SVG (как на H-схеме: 1-3-5 сверху, 2-4-6 снизу)
  const GPOS = { 1: [30, 30], 2: [30, 110], 3: [60, 30], 4: [60, 110], 5: [90, 30], 6: [90, 110] };
  let shownGear = 0;
  function drawShifter(g, drag) {
    const [x, y] = drag || GPOS[g];
    $('shKnob').setAttribute('transform', `translate(${x} ${y})`);
    $('shLever').setAttribute('x2', x); $('shLever').setAttribute('y2', y);
    $('shNum').textContent = drag ? '' : g;
    document.querySelectorAll('#shifter .gpos').forEach((e) => e.classList.toggle('sel', +e.dataset.g === g));
  }
  {
    // рычаг можно тащить пальцем/мышью по кулисе или просто ткнуть в номер передачи
    const svg = () => $('shifter').querySelector('svg');
    let drag = null;
    const toSvg = (e) => { const r = svg().getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 120, ((e.clientY - r.top) / r.height) * 140]; };
    const nearest = ([x, y]) => { let best = 1, bd = 1e9; for (const g in GPOS) { const d = Math.hypot(GPOS[g][0] - x, GPOS[g][1] - y); if (d < bd) { bd = d; best = +g; } } return best; };
    $('shifter').addEventListener('pointerdown', (e) => {
      if (document.body.classList.contains('editctl')) return;
      e.preventDefault(); e.stopPropagation(); drag = e.pointerId; $('shifter').setPointerCapture(e.pointerId);
      const p = toSvg(e); drawShifter(audio.box.gear, [Math.min(95, Math.max(25, p[0])), Math.min(115, Math.max(25, p[1]))]);
    });
    $('shifter').addEventListener('pointermove', (e) => {
      if (drag !== e.pointerId) return;
      let [x, y] = toSvg(e); x = Math.min(95, Math.max(25, x)); y = Math.min(115, Math.max(25, y));
      // по кулисе: вне нейтрали рычаг ходит только вдоль паза
      if (Math.abs(y - 70) > 8) x = [30, 60, 90].reduce((a, c) => (Math.abs(c - x) < Math.abs(a - x) ? c : a), 30);
      drawShifter(audio.box.gear, [x, y]);
    });
    const end = (e) => {
      if (drag !== e.pointerId) return; drag = null;
      const g = nearest(toSvg(e)); audio.box.requestTo(g); audio.click(); shownGear = 0;
    };
    $('shifter').addEventListener('pointerup', end); $('shifter').addEventListener('pointercancel', end);
  }
  const GEAR_MUL = [1.7, 1.35, 1.12, 1, 1, 1];
  // мощность от оборотов (0..1 от красной зоны): внизу слабо, к верху — максимум
  const powerAt = (n) => clamp(0.3 + 1.25 * n - 0.6 * n * n, 0.3, 1);

  // ---- дальность камеры ----
  let camZoom = 1;
  try { const v = parseFloat(localStorage.getItem('camZoom')); if (v >= 0.6 && v <= 1.6) camZoom = v; } catch (_) { /* ок */ }
  const showCam = () => { $('camZoom').value = camZoom; $('camOut').textContent = Math.round(camZoom * 100) + '%'; };
  showCam();
  $('camZoom').addEventListener('input', (e) => { camZoom = parseFloat(e.target.value); showCam(); try { localStorage.setItem('camZoom', camZoom); } catch (_) { /* ок */ } });

  // ---- своя раскладка кнопок: перетаскивание, размер, прозрачность (хранится на телефоне) ----
  const CTL_ITEMS = [['steer', 'Руль/стрелки'], ['quick', 'Основные кнопки (пневма, аварийка…)'], ['b-gas', 'Газ'], ['b-brake', 'Тормоз'], ['b-hb', 'Ручник'], ['shifter', 'Коробка передач'], ['tacho', 'Спидометр (тахометр)'], ['hud', 'Скорость и инфо'], ['remote', 'Пульт СГУ'], ['mHud', 'Плашка задания (кортеж, гонка)']];
  let ctlLayout = {};
  try { ctlLayout = JSON.parse(localStorage.getItem('ctlLayout') || '{}') || {}; } catch (_) { ctlLayout = {}; }
  const saveLayout = () => { try { localStorage.setItem('ctlLayout', JSON.stringify(ctlLayout)); } catch (_) { /* ок */ } };
  function applyLayout() {
    const W = innerWidth, H = innerHeight;
    for (const [id] of CTL_ITEMS) {
      const el = $(id), L = ctlLayout[id];
      if (!L) { el.classList.remove('placed'); el.style.transform = ''; el.style.opacity = ''; continue; }
      // в гараже кнопки скрыты (размер 0) — берём размер, запомненный, когда они были видны; иначе раскладка съезжает
      let w = el.offsetWidth, h = el.offsetHeight;
      if (w && h) { L.w = w; L.h = h; } else if (L.w) { w = L.w; h = L.h; } else continue;
      el.classList.add('placed');
      const s = L.s || 1;
      // центр элемента — в долях экрана; не даём уехать за край
      const hw = w * s / 2, hh = h * s / 2;
      const cx = clamp(L.x * W, hw, W - hw), cy = clamp(L.y * H, hh, H - hh);
      el.style.transform = `translate(${cx - w / 2}px, ${cy - h / 2}px) scale(${s})`;
      el.style.opacity = L.a != null ? L.a : '';
    }
  }
  let ceCur = null, ceDrag = null, ceWasGarage = false;
  function ceSelect(id) {
    ceCur = id;
    CTL_ITEMS.forEach(([i]) => $(i).classList.toggle('cur', i === id));
    const L = ctlLayout[id] || {};
    $('ceName').textContent = (CTL_ITEMS.find((x) => x[0] === id) || [0, '—'])[1];
    $('ceSize').value = L.s || 1; $('ceAlpha').value = L.a != null ? L.a : 1;
  }
  function ceEnsure(id) {
    if (!ctlLayout[id]) {
      const r = $(id).getBoundingClientRect();
      ctlLayout[id] = { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight, s: 1 };
    }
    return ctlLayout[id];
  }
  function editControls(on) {
    if (on) {
      openSettings(false); setSheet(false);
      ceWasGarage = mode === 'garage'; if (ceWasGarage) startDrive();
      document.body.classList.add('editctl');
      CTL_ITEMS.forEach(([i]) => $(i).classList.add('edt'));
      if (!$('mText').textContent) $('mText').textContent = '💍 80% · 12 м · ещё 1.2 км';
      ceSelect('b-hb');
    } else {
      document.body.classList.remove('editctl');
      CTL_ITEMS.forEach(([i]) => $(i).classList.remove('edt', 'cur'));
      saveLayout(); act.clear();
      if (ceWasGarage) enterGarage();
    }
    applyLayout(); resize();
  }
  // в режиме расстановки перехватываем касания раньше кнопок — они не жмутся, а двигаются
  addEventListener('pointerdown', (e) => {
    if (!document.body.classList.contains('editctl')) return;
    const it = CTL_ITEMS.find(([i]) => e.target.closest && e.target.closest('#' + i));
    if (!it) return;
    e.preventDefault(); e.stopPropagation();
    ceSelect(it[0]); const L = ceEnsure(it[0]);
    ceDrag = { id: e.pointerId, el: it[0], dx: e.clientX - L.x * innerWidth, dy: e.clientY - L.y * innerHeight };
    applyLayout();
  }, true);
  addEventListener('pointermove', (e) => {
    if (!ceDrag || e.pointerId !== ceDrag.id) return;
    e.preventDefault(); e.stopPropagation();
    const L = ctlLayout[ceDrag.el];
    L.x = clamp((e.clientX - ceDrag.dx) / innerWidth, 0, 1); L.y = clamp((e.clientY - ceDrag.dy) / innerHeight, 0, 1);
    applyLayout();
  }, true);
  const ceEnd = (e) => { if (ceDrag && e.pointerId === ceDrag.id) { ceDrag = null; saveLayout(); } };
  addEventListener('pointerup', ceEnd, true); addEventListener('pointercancel', ceEnd, true);
  $('ceSize').addEventListener('input', (e) => { if (!ceCur) return; ceEnsure(ceCur).s = parseFloat(e.target.value); applyLayout(); saveLayout(); });
  $('ceAlpha').addEventListener('input', (e) => { if (!ceCur) return; ceEnsure(ceCur).a = parseFloat(e.target.value); applyLayout(); saveLayout(); });
  $('ceReset').addEventListener('click', () => { ctlLayout = {}; saveLayout(); applyLayout(); if (ceCur) ceSelect(ceCur); resize(); });
  $('ceDone').addEventListener('click', () => editControls(false));
  $('editCtl').addEventListener('click', () => editControls(true));
  $('resetCtl').addEventListener('click', () => { ctlLayout = {}; saveLayout(); applyLayout(); resize(); toast('Кнопки — как было'); });
  addEventListener('resize', () => applyLayout());

  const openSettings = (on) => { $('settings').classList.toggle('open', on); };
  $('gSettings').addEventListener('click', () => openSettings(true));
  $('toSettings').addEventListener('click', () => { setSheet(false); openSettings(true); });
  const closeSettings = () => { openSettings(false); if (mode === 'drive') $('pauseMenu').classList.add('show'); };   // в поездке — обратно в меню паузы
  $('settingsClose').addEventListener('click', closeSettings);
  $('settingsX').addEventListener('click', closeSettings);
  $('sheetX').addEventListener('click', () => { setSheet(false); if (mode === 'drive') $('pauseMenu').classList.add('show'); });
  document.querySelectorAll('.stb').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.stb').forEach((x) => x.classList.toggle('sel', x === b));
    document.querySelectorAll('.spane').forEach((x) => { x.classList.toggle('sel', x.dataset.sp === b.dataset.sp); });
    const p = document.querySelector('.spane.sel'); if (p) p.scrollTop = 0;
  }));
  $('settings').addEventListener('click', (e) => { if (e.target.id === 'settings') openSettings(false); });

  // ---------- переходы гараж ↔ поездка ----------
  let gYaw = 0.6, gDrag = null, gIdle = 0;
  let kbdQuack = false, kbdMan = false, prevHb = false, prevGround = true;
  audio.onPop = (s) => { if (mode === 'drive' && currentView && currentView.exhaust) fireExhaust(currentView.exhaust, s); };
  function enterGarage() {
    traffic.wanted = 0; ambWed = null; traffic.clear(); if (traffic.balloons) traffic.balloons.clear(); horn.set(false); radio.set('off'); photoMode(false); if (replay) replayMode(false); rpCount = 0;   // погоня и трафик — заново при следующем выезде
    if (freeCam) exitFreeCam();
    pauseMenu(false); setSheet(false); rush.stop(); rush.over = false; $('mrOther').style.display = ''; document.body.classList.remove('rush');
    if (typeof stopMission === 'function') { stopMission(); showMissionPick(false); $('mResult').classList.remove('show'); }
    mode = 'garage'; document.body.classList.add('garage'); document.body.classList.remove('drive');
    setSheet(false); $('sgu').classList.remove('open');
    music.setLevel(1);
    // в лобби спецсигналы глушим сами: сирена в STANDBY, MAN/HORN отпущены, стробы выключены
    siren.setMode('off'); siren.man(false); siren.quack(false); siren.manualF = 0; siren.manIdle = 9; siren.hornT = 9;
    kbdQuack = false; kbdMan = false; strobesOn = false;
    if (typeof refreshSguUi === 'function') refreshSguUi();
    veh.reset(0, 0, 0);
    if (currentView) turntable.add(currentView.root);
    resize();
  }
  let driveWaiting = false;
  function startDrive() {
    if (!wallet.has(carId)) { toast('🔒 Сначала купи эту машину в гараже'); if (mode === 'garage') refreshShop(); return; }
    if (!mapReady(effMap())) {   // карта ещё не собрана — собираем по кусочкам за экраном загрузки, без фриза
      if (driveWaiting) return; driveWaiting = true;
      const ov = $('mapLd'); ov.classList.add('show'); $('mlFill').style.width = '0%'; $('mlName').textContent = (MAPS.find(([i]) => i === effMap()) || [0, ''])[1];
      prepareMap(effMap(), (k, what) => { $('mlFill').style.width = Math.round(k * 100) + '%'; $('mlWhat').textContent = what + ' · ' + Math.round(k * 100) + '%'; })
        .catch((e) => { console.error(e); })
        .then(() => { driveWaiting = false; ov.classList.remove('show'); if (mode === 'garage') startDrive(); });
      return;
    }
    startAudio();
    music.setLevel(0);
    mode = 'drive'; document.body.classList.remove('garage'); document.body.classList.add('drive');
    requestAnimationFrame(() => applyLayout());   // кнопки стали видны — расставить по сохранённой раскладке
    setTimeout(() => { if (gmode !== 'rush' && (mapId === 'gudermes' || mapId === 'grozny')) preloadCortege(); }, 2500);
    radio.set(radioSt);
    setSheet(false);
    applyMap(); spawnAt(); skidCount = 0; skidMesh.count = 0;
    if (currentView) { scene.add(currentView.root); currentView.root.rotation.set(0, 0, 0); }
    camYaw = veh.heading; camera.position.set(veh.x - Math.sin(veh.heading) * 8, 3, veh.z - Math.cos(veh.heading) * 8);
    resize();
    stopMission();
    document.body.classList.toggle('rush', gmode === 'rush');
    if (gmode === 'rush') rushBegin(); else rush.stop();
    if (gmode === 'tasks') showMissionPick(true);
  }
  $('playBtn').addEventListener('click', () => {
    if (wallet.has(carId)) { startDrive(); return; }
    const p = wallet.price(carId), b = $('playBtn');
    if (wallet.coins < p) { toast('Не хватает ' + fmtC(p - wallet.coins) + '. Дрифти, гоняй Шашки и забирай промокоды в @' + TG_BOT); return; }
    if (armed !== 'buy') { refreshShop(); armed = 'buy'; b.classList.add('armed'); b.textContent = 'ТОЧНО КУПИТЬ? · ' + fmtC(p); setTimeout(() => { if (armed === 'buy') refreshShop(); }, 3000); return; }
    wallet.buy(carId); audio.tick(); toast('🎉 ' + CARS[carId].name + ' теперь твоя!'); refreshShop();
  });

  // ===================================================== РЕЖИМЫ: свободный мир / задания
  let gmode = 'free';
  try { const g = localStorage.getItem('gmode'); if (g === 'tasks' || g === 'rush') gmode = g; } catch (_) { /* ок */ }
  {
    const row = $('modeRow');
    [['free', '🌍 Свободный мир'], ['tasks', '🏁 Задания'], ['rush', '🚗 Шашки']].forEach(([id, name]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.gm = id; b.textContent = name; row.appendChild(b); });
    const show = () => { row.querySelectorAll('[data-gm]').forEach((b) => b.classList.toggle('sel', b.dataset.gm === gmode)); $('rushCard').style.display = gmode === 'rush' ? '' : 'none'; $('mapCard').style.display = gmode === 'rush' ? 'none' : ''; };
    row.addEventListener('click', (e) => { const b = e.target.closest('[data-gm]'); if (!b) return; gmode = b.dataset.gm; try { localStorage.setItem('gmode', gmode); } catch (_) { /* ок */ } show(); });
    show();
  }
  {   // настройки «Шашек»
    const box = $('rushRow');
    const OPTS = [['two', [[false, '➡ В одну сторону'], [true, '⇅ Двусторонка']]], ['dens', [[0, 'Машин мало'], [1, 'Средне'], [2, 'Много']]], ['lc', [[true, 'Перестраиваются'], [false, 'Едут ровно']]], ['st', [[0, 'Руль плавный'], [1, 'Обычный'], [2, 'Резкий']]]];
    OPTS.forEach(([k, vals]) => { const r = document.createElement('div'); r.className = 'chips maprow'; vals.forEach(([v, name]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.rk = k; b.dataset.rv = JSON.stringify(v); b.textContent = name; r.appendChild(b); }); box.appendChild(r); });
    const show = () => box.querySelectorAll('[data-rk]').forEach((b) => b.classList.toggle('sel', JSON.stringify(rushOpts[b.dataset.rk]) === b.dataset.rv));
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-rk]'); if (!b) return; rushOpts[b.dataset.rk] = JSON.parse(b.dataset.rv); try { localStorage.setItem('rushOpts', JSON.stringify(rushOpts)); } catch (_) { /* ок */ } show(); });
    show();
  }
  const MISSIONS = [
    { id: 'race', name: '🏁 Заезд по центру', desc: 'Проехать все контрольные точки как можно быстрее' },
    { id: 'drift', name: '💨 Дрифт-зачёт', desc: 'Набрать 15 000 очков дрифта за 90 секунд' },
    { id: 'ride', name: '🚗 Покатушки', desc: 'Колонной по Гудермесу: держись за лидером (зелёная метка), не отставай' },
    { id: 'cortege', name: '💍 Свадебный кортеж', desc: 'За машиной невесты: аварийка включена, сигналь (Y / 📯) в розовых кольцах' },
    { id: 'taxi', name: '🚕 Довези гостя на свадьбу', desc: 'Забери гостя (машет рукой, синее кольцо) и довези до банкетного зала вовремя и без заносов' },
    { id: 'photo', name: '📸 Ночная фото-охота', desc: 'Ночью объехать места города и остановиться в кольце — сделать снимок' },
    { id: 'escape', name: '🚨 Уйти от ДПС', desc: 'За тобой погоня (2 звезды). Оторвись дальше чем на 230 м — не дай прижать себя' },
    { id: 'arena', name: '🏟 Дрифт-шоу на Ахмат-Арене', desc: 'Грозный: 20 000 очков дрифта на поле за 75 секунд — трибуны аплодируют' },
  ];
  {
    const list = $('mpList');
    MISSIONS.forEach((m) => { const b = document.createElement('button'); b.className = 'mpItem' + (m.soon ? ' soon' : ''); b.dataset.mid = m.id; b.innerHTML = `<b>${m.name}</b><span>${m.desc}</span>`; list.appendChild(b); });
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-mid]'); if (!b || b.classList.contains('soon')) return; showMissionPick(false); startMission(b.dataset.mid); });
    $('mpFree').addEventListener('click', () => showMissionPick(false));
    $('mrAgain').addEventListener('click', () => { $('mResult').classList.remove('show'); if (rush.over) { rushRestart(); return; } startMission(lastMission); });
    $('mrOther').addEventListener('click', () => { $('mResult').classList.remove('show'); showMissionPick(true); });
    $('mrClose').addEventListener('click', () => { $('mResult').classList.remove('show'); if (rush.over) rushRestart(); });
  }
  function showMissionPick(on) { $('missionPick').classList.toggle('show', on); if (on) renderDaily(); }
  // ---------------- задания дня: 3 штуки, свои на каждый день ----------------
  const DAILY_POOL = [
    { id: 'drift', t: (n) => `Набрать ${n.toLocaleString('ru')} очков дрифта`, n: [8000, 15000, 25000] },
    { id: 'km', t: (n) => `Проехать ${n} км`, n: [3, 5, 8] },
    { id: 'escape', t: () => 'Уйти от погони ДПС', n: [1] },
    { id: 'race', t: () => 'Пройти заезд по центру', n: [1] },
    { id: 'ride', t: () => 'Покатушки: доехать за лидером до конца', n: [1] },
    { id: 'cortege', t: () => 'Свадебный кортеж: довезти невесту', n: [1] },
    { id: 'horn', t: (n) => `Посигналить ${n} раз`, n: [10, 25] },
    { id: 'taxi', t: () => 'Довезти гостя на свадьбу', n: [1] },
    { id: 'photo', t: () => 'Ночная фото-охота: все снимки', n: [1] },
  ];
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  let daily = null, dailySaveT = 0;
  function loadDaily() {
    if (daily && daily.d === today()) return daily;
    try { daily = JSON.parse(localStorage.getItem('daily') || 'null'); } catch (_) { daily = null; }
    if (!daily || daily.d !== today()) {
      const r = mapRand(hashStr(today())), pool = DAILY_POOL.slice(), list = [];
      while (list.length < 3 && pool.length) { const k = Math.floor(r() * pool.length), t = pool.splice(k, 1)[0]; list.push({ id: t.id, n: t.n[Math.floor(r() * t.n.length)], p: 0 }); }
      daily = { d: today(), list }; saveDaily();
    }
    return daily;
  }
  function saveDaily() { try { localStorage.setItem('daily', JSON.stringify(daily)); } catch (_) { /* ок */ } }
  function dailyAdd(id, amount) {
    const D = loadDaily(); let changed = false;
    for (const t of D.list) if (t.id === id && t.p < t.n) {
      t.p = Math.min(t.n, t.p + amount); changed = true;
      if (t.p >= t.n) { wallet.add(700); toast('✅ Задание дня выполнено: ' + DAILY_POOL.find((q) => q.id === id).t(t.n) + (ECON.ON ? ' · +' + fmtC(700) : '')); saveDaily(); audio.tick(); }
    }
    if (changed && (id !== 'km' || clock - dailySaveT > 3)) { dailySaveT = clock; saveDaily(); }
  }
  function renderDaily() {
    const D = loadDaily(), el = $('mpDaily'); if (!el) return;
    el.innerHTML = '<b>📅 Задания дня</b>' + D.list.map((t) => {
      const q = DAILY_POOL.find((x) => x.id === t.id), pc = Math.round((t.p / t.n) * 100), done = t.p >= t.n;
      const val = t.id === 'km' ? t.p.toFixed(1) + ' / ' + t.n : t.n > 1 ? Math.floor(t.p) + ' / ' + t.n : '';
      return `<div class="dTask${done ? ' done' : ''}"><span>${done ? '✅' : '▫️'} ${q.t(t.n)}</span><i>${val}</i><div class="dBar"><div style="width:${pc}%"></div></div></div>`;
    }).join('');
  }
  // маршруты заезда: точки в координатах мира (Гудермес: x = -u, z = w по плану; Площадка — круг)
  function raceRoute() {
    if (mapId === 'grozny') return [[-6, 60], [-8, 140], [-60, 152], [-140, 150], [-150, 60], [-150, -60], [-60, -120], [60, -118], [140, -60], [138, 60], [60, 150], [8, 100], [-6, -40]];
    if (mapId === 'gudermes') {
      return [[7, 30], [6, 86], [-60, 92], [-165, 92], [-170, 30], [-170, -40], [-165, -97], [-60, -97], [60, -97], [110, -60], [110, 40], [110, 140], [105, 185], [30, 185], [6, 120], [7, -30]].map(([u, w]) => [-u, w]);
    }
    if (mapId === 'shali') return [[-6, 80], [-6, -120], [-8, -244], [100, -252], [294, -250], [296, -120], [296, 10], [296, 144], [150, 152], [8, 146]];
    const pts = []; for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; pts.push([Math.sin(a) * 90, Math.cos(a) * 90 - 90]); }
    return pts;
  }
  const M = { id: null, t: 0, cps: [], idx: 0, rings: null, target: 0, startPts: 0 };
  let lastMission = 'race';
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x1fe08a, transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide });
  const ringMat2 = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, toneMapped: false, side: THREE.DoubleSide });
  const ringGeo = new THREE.TorusGeometry(5.5, 0.3, 8, 40);
  const ringPink = new THREE.MeshBasicMaterial({ color: 0xff6fb5, transparent: true, opacity: 0.8, toneMapped: false, side: THREE.DoubleSide });
  const pickArr = (a) => a[Math.floor(Math.random() * a.length)];
  // точка у бордюра на случайной улице: от from не ближе dmin и не дальше dmax
  function curbPoint(from, dmin, dmax) {
    const L0 = curMap && curMap.lanes; if (!L0) return null;
    for (let k = 0; k < 200; k++) {
      const L = L0[Math.floor(Math.random() * L0.length)], t = L.a + 20 + Math.random() * (L.b - L.a - 40);
      if (L.cross.some((c) => Math.abs(c.t - t) < L0[c.o].hw + 10)) continue;
      const s = Math.random() < 0.5 ? 1 : -1, o = L.hw - 1.6, x = L.ns ? L.c + s * o : t, z = L.ns ? t : L.c + s * o;
      const d = Math.hypot(x - from[0], z - from[1]); if (d < dmin || d > dmax) continue;
      const wx = L.ns ? L.c + s * (L.hw + (L.walk || 3) * 0.6) : t, wz = L.ns ? t : L.c + s * (L.hw + (L.walk || 3) * 0.6);
      return { x, z, wx, wz };
    }
    return null;
  }
  const ringBlue = new THREE.MeshBasicMaterial({ color: 0x3b8bff, transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide });
  const ringGold = new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide });
  const ringAt = (x, z, mat) => { const r = new THREE.Mesh(ringGeo, mat); r.position.set(x, 3.2, z); scene.add(r); return r; };
  const flash = () => { const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); };
  function stopMission() {
    if (M.temp) { M.temp.forEach((o) => crowds.removeTemp(o)); M.temp = null; }
    if (M.decor) { scene.remove(M.decor); M.decor = null; }
    if (M.skyWas) { setSky(M.skyWas); M.skyWas = null; }
    if (M.id === 'escape') { traffic.dps = M.dpsWas; if (traffic.wanted) traffic._endAll && traffic._endAll('escaped'); }
    if (M.rings) { M.rings.forEach((r) => scene.remove(r)); M.rings = null; }
    if (M.leader) { traffic.removeLeader(M.leader); M.leader = null; }
    traffic.escort = false;
    M.id = null; $('mHud').classList.remove('on');
  }
  function startMission(id) {
    stopMission(); lastMission = id; M.id = id; M.t = 0; M.idx = 0;
    spawnAt(); skidCount = 0; skidMesh.count = 0;
    if (id === 'race') {
      M.cps = raceRoute();
      M.rings = M.cps.map(([x, z], i) => {
        const n = M.cps[(i + 1) % M.cps.length], p0 = i ? M.cps[i - 1] : [veh.x, veh.z];
        const r = new THREE.Mesh(ringGeo, i ? ringMat2 : ringMat); r.position.set(x, 3.2, z);
        r.rotation.y = Math.atan2(x - p0[0], z - p0[1]); void n; scene.add(r); r.visible = i < 2; return r;
      });
      toast('Заезд! Езжай через зелёные кольца');
    } else if (id === 'drift') {
      M.target = 15000; M.startPts = DR.session; M.limit = 90; toast('Дрифт-зачёт: 15 000 очков за 90 секунд!');
    } else if (id === 'arena') {
      if (!curMap || !curMap.arena) { toast('Ахмат-Арена есть только в Грозном — выбери карту «Грозный»'); M.id = null; return; }
      const ar = curMap.arena; veh.reset(ar.x - ar.a * 0.5, ar.z, Math.PI / 2);
      M.target = 20000; M.startPts = DR.session; M.limit = 75; toast('🏟 Дрифт-шоу! 20 000 очков за 75 секунд — трибуны ждут');
    } else if (id === 'taxi') {
      if (!curMap || !curMap.lanes) { toast('Такси — только в городе: выбери Гудермес или Грозный'); M.id = null; return; }
      const a = curbPoint([veh.x, veh.z], 90, 260); if (!a) { toast('Не нашёл гостя, попробуй ещё'); M.id = null; return; }
      M.stage = 0; M.pick = a; M.comfort = 100; M.temp = [crowds.addTemp({ x: a.wx, z: a.wz, kind: 'wave', tx: a.x, tz: a.z, woman: false, kids: 0 })];
      M.rings = [ringAt(a.x, a.z, ringBlue)]; toast('🚕 Гость ждёт у дороги — едь к синему кольцу');
    } else if (id === 'photo') {
      if (!curMap || !curMap.lanes) { toast('Фото-охота — только в городе: выбери Гудермес или Грозный'); M.id = null; return; }
      M.skyWas = skyMode; setSky('night');
      M.cps = mapId === 'grozny'
        ? [[8, 60, '«Грозный-Сити»'], [-8, -66, 'мечеть «Сердце Чечни»'], [-8, 92, 'Grozny Mall'], [262, -14, 'стройка «Ахмат»'], [262, -122, 'колесо обозрения'], [380, 292, '«Шайба»'], [76, 152.5, '«Ахмат-Арена»']]
        : (() => { const out = []; let from = [veh.x, veh.z]; for (let k = 0; k < 5; k++) { const p = curbPoint(from, 120, 320); if (p) { out.push([p.x, p.z, 'точка ' + (k + 1)]); from = [p.x, p.z]; } } return out; })();
      M.idx = 0; M.hold = 0; M.rings = M.cps.map(([x, z], i) => { const r = ringAt(x, z, i ? ringMat2 : ringGold); r.visible = i < 2; return r; });
      toast('📸 Ночь! Доберись до кольца и остановись — сделаем снимок: ' + M.cps[0][2]);
    } else if (id === 'escape') {
      if (!curMap || !curMap.lanes) { toast('Погоня — только в городе: выбери Гудермес или Грозный'); M.id = null; return; }
      M.dpsWas = traffic.dps; traffic.dps = true; M.end = null; M.start = false;
      traffic._load().then(() => { if (M.id !== 'escape') return; if (trafMap !== curMap) { trafMap = curMap; if (curMap && curMap.lanes && !curMap.tl) curMap.tl = new TrafficLights(curMap); traffic.setMap(curMap); peds.setMap(curMap); crowds.setMap(curMap); } if (!traffic.missionChase(veh, 2)) { toast('ДПС не успели выехать — попробуй ещё раз'); stopMission(); return; } M.start = true; toast('🚨 ДПС на хвосте! Оторвись'); });
    } else if (id === 'ride' || id === 'cortege') {
      if (mapId !== 'gudermes' && mapId !== 'grozny') { toast('Колонна ездит только по городу — выбери Гудермес или Грозный'); M.id = null; return; }
      const wed = id === 'cortege';
      M.ready = false; M.inForm = 0; M.total = 0; M.lostT = 0; M.haz = 0; M.honks = 0; M.hornWas = false;
      toast(wed ? '💍 Кортеж! Аварийка включена — держись в хвосте колонны и сигналь в розовых кольцах' : '🚗 Покатушки! Держись за лидером с зелёной меткой');
      if (ambWed) { traffic.removeLeader(ambWed); ambWed = null; }
      if (wed) { hazard = true; traffic.escort = true; traffic._endAll && traffic.chasing && traffic._endAll('escaped'); }
      traffic.hqOK = !isTouch || G.fx > 0;   // HQ-модели кортежа — только на высокой графике
      traffic._load().then(() => (wed ? traffic.loadHQ() : null)).then(() => {
        if (M.id !== id) return;
        if (trafMap !== curMap) { trafMap = curMap; if (curMap && curMap.lanes && !curMap.tl) curMap.tl = new TrafficLights(curMap); traffic.setMap(curMap); peds.setMap(curMap); crowds.setMap(curMap); }
        const route = traffic.leaderRoute(veh.x, veh.z, wed ? 3 : 4);
        M.leader = traffic.spawnLeader(route, wed ? pickArr(['changan', 'gelik', 's63', 'camry']) : pickArr(['changan', 'volga', 'moskvich', 'niva']), wed ? 0xf6f6f4 : pickArr([0x111214, 0xf2f2f0, 0x7a1e1e, 0x23324a]), wed);
        if (!M.leader) { toast('Не удалось построить маршрут, попробуй ещё раз'); stopMission(); return; }
        M.route = route;
        { const T = M.leader.tail || M.leader; veh.reset(T.x - Math.sin(T.h) * 12, T.z - Math.cos(T.h) * 12, T.h); }   // ставим игрока в хвост колонны
        if (wed) {   // розовые кольца: где сигналить
          M.zones = [0.3, 0.6, 0.85].map((f) => route[Math.floor(route.length * f)]);
          M.rings = M.zones.map(([x, z]) => { const r = new THREE.Mesh(ringGeo, ringPink); r.position.set(x, 3.2, z); scene.add(r); return r; });
          M.zoneHit = M.zones.map(() => false);
        }
        M.ready = true;
      });
    }
    $('mHud').classList.add('on');
  }
  const fmtT = (t) => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');
  function missionResult(title, text, award) {
    if (award === undefined) {
      const fail = /😕|🚓|⏱|💥/.test(title), stars = (title.match(/⭐/g) || []).length;
      award = fail ? 0 : [500, 800, 1200, 1800][stars];
    }
    if (award > 0 && ECON.ON) { flushCoins(); wallet.add(award); text += ' · +' + fmtC(award); }
    $('mrTitle').textContent = title; $('mrText').textContent = text; $('mResult').classList.add('show');
  }
  function radioCycle() {
    const name = radio.cycle(); try { localStorage.setItem('radio', radio.st); } catch (_) { /* ок */ }
    toast('📻 ' + (radio.st === 'mine' && !radio.files.length ? 'Мои треки — добавь музыку в Настройках' : name + (radio.trackName ? ': ' + radio.trackName : '')));
    refreshRadioUi(); return radio.st;
  }
  function refreshRadioUi() {
    document.querySelectorAll('#radioSt [data-st]').forEach((b) => b.classList.toggle('sel', b.dataset.st === radioSt));
    const q = document.querySelector('.qrow [data-act="radio"]'); if (q) q.classList.toggle('lit', radio.st !== 'off');
  }
  {
    const row = $('radioSt');
    RADIO_ST.forEach(([id, n]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.st = id; b.textContent = n; row.appendChild(b); });
    row.addEventListener('click', (e) => { const b = e.target.closest('[data-st]'); if (!b) return; startAudio(); radioSt = b.dataset.st; try { localStorage.setItem('radio', radioSt); } catch (_) { /* ок */ } if (mode === 'drive') radio.set(radioSt); refreshRadioUi(); });
    $('radioFiles').addEventListener('change', (e) => { radio.addFiles(e.target.files); toast('🎵 Треков: ' + radio.files.length + ' — станция «Мои треки»'); radioSt = 'mine'; if (mode === 'drive') radio.set('mine'); refreshRadioUi(); });
    $('cortegeFile').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      cortegeBlob = f; idb((st, res) => { st.put(f, 'cortege'); res(); }); refreshCortegeUi(); toast('💍 Трек для кортежа: ' + f.name);
    });
    $('cortegeClear').addEventListener('click', () => { cortegeBlob = null; idb((st, res) => { st.delete('cortege'); res(); }); refreshCortegeUi(); });
    refreshCortegeUi();
    $('radioVol').value = radioVol; $('radioOut').textContent = Math.round(radioVol * 100) + '%';
    $('radioVol').addEventListener('input', (e) => { radioVol = parseFloat(e.target.value); $('radioOut').textContent = Math.round(radioVol * 100) + '%'; try { localStorage.setItem('radioVol', radioVol); } catch (_) { /* ок */ } });
    refreshRadioUi();
    // погода
    const wr = $('weatherRow');
    [['0', '☀️ Ясно'], ['1', '🌧 Дождь'], ['2', '❄️ Снег']].forEach(([v, n]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.w = v; b.textContent = n; wr.appendChild(b); });
    const showW = () => wr.querySelectorAll('[data-w]').forEach((b) => b.classList.toggle('sel', b.dataset.w === weather));
    wr.addEventListener('click', (e) => { const b = e.target.closest('[data-w]'); if (!b) return; weather = b.dataset.w; rainOn = weather === '1'; try { localStorage.setItem('rain', weather); } catch (_) { /* ок */ } showW(); if (weather === '2') toast('❄️ Пошёл снег — через несколько секунд всё будет белым'); });
    showW();
    // тюнинг+: наклейки, диски, выхлоп, клаксон
    const mkChips = (el, list, key) => list.forEach(([id, n]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset[key] = id; b.textContent = n; el.appendChild(b); });
    mkChips($('decalRow'), DECALS, 'dc'); mkChips($('decalText'), DECAL_TEXTS.map((t) => [t, t]), 'dt'); mkChips($('rimRow'), RIMS, 'rim'); mkChips($('exhRow'), EXHAUSTS, 'ex'); mkChips($('hornRow'), HORN_TYPES, 'hn');
    ['#ffffff', '#111111', '#d01f2a', '#1f6bd0', '#1fe08a', '#ffcf33', '#ff7ab8'].forEach((c) => { const b = document.createElement('button'); b.className = 'chip swatch'; b.dataset.dcol = c; b.style.setProperty('--sw', c); $('decalCol').appendChild(b); });
    const upd = (fn, rebuild = true) => { const st = styleState(carId); fn(st); saveStyle(carId, st); if (rebuild) applyStyle(currentView); refreshStyleUi(); };
    $('decalRow').addEventListener('click', (e) => { const b = e.target.closest('[data-dc]'); if (b) upd((st) => { st.type = b.dataset.dc; }); });
    $('decalText').addEventListener('click', (e) => { const b = e.target.closest('[data-dt]'); if (b) upd((st) => { st.text = b.dataset.dt; st.type = 'side'; }); });
    $('decalCol').addEventListener('click', (e) => { const b = e.target.closest('[data-dcol]'); if (b) upd((st) => { st.col = b.dataset.dcol; }); });
    $('rimRow').addEventListener('click', (e) => { const b = e.target.closest('[data-rim]'); if (b) upd((st) => { st.rim = b.dataset.rim; }); });
    $('exhRow').addEventListener('click', (e) => { const b = e.target.closest('[data-ex]'); if (b) { startAudio(); upd((st) => { st.exh = b.dataset.ex; }); } });
    $('hornRow').addEventListener('click', (e) => { const b = e.target.closest('[data-hn]'); if (!b) return; startAudio(); hornType = b.dataset.hn; try { localStorage.setItem('hornType', hornType); } catch (_) { /* ок */ }
      if (hornType !== 'std') playHornSeq(audio, hornType, vol); else { horn.set(true, vol); setTimeout(() => horn.set(false, vol), 350); } refreshStyleUi(); });
  }
  function refreshStyleUi() {
    const st = styleState(carId);
    document.querySelectorAll('#decalRow [data-dc]').forEach((b) => b.classList.toggle('sel', b.dataset.dc === st.type));
    document.querySelectorAll('#decalText [data-dt]').forEach((b) => b.classList.toggle('sel', b.dataset.dt === st.text && st.type === 'side'));
    document.querySelectorAll('#decalCol [data-dcol]').forEach((b) => b.classList.toggle('sel', b.dataset.dcol === st.col));
    $('decalText').style.display = st.type === 'side' ? '' : 'none';
    $('decalCol').style.display = st.type === 'stripes' || st.type === 'side' ? '' : 'none';
    document.querySelectorAll('#rimRow [data-rim]').forEach((b) => b.classList.toggle('sel', b.dataset.rim === st.rim));
    document.querySelectorAll('#exhRow [data-ex]').forEach((b) => b.classList.toggle('sel', b.dataset.ex === st.exh));
    document.querySelectorAll('#hornRow [data-hn]').forEach((b) => b.classList.toggle('sel', b.dataset.hn === hornType));
  }
  // ---------- фото-режим: пауза, камера вокруг машины, фильтры, сохранить с подписью ----------
  const PHOTO_FX = [['none', 'Обычный', ''], ['warm', 'Тёплый', 'sepia(.25) saturate(1.25) contrast(1.05)'], ['noir', 'Ч/Б', 'grayscale(1) contrast(1.25)'], ['vivid', 'Сочный', 'saturate(1.6) contrast(1.12)'], ['film', 'Плёнка', 'sepia(.35) contrast(.92) brightness(1.05) saturate(.9)']];
  let photo = false, photoFx = 0;
  function photoMode(on) {
    if (on === photo) return; photo = on;
    document.body.classList.toggle('photo', on);
    $('c').style.filter = on ? PHOTO_FX[photoFx][2] : '';
    if (on) { orbit.yaw = 0.8; orbit.pitch = 0.15; toast('📸 Крути камеру пальцем · 🎥 — свободная'); }
    else if (freeCam) exitFreeCam();
  }
  {
    const fr = $('phFx');
    PHOTO_FX.forEach(([id, n], i) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.i = i; b.textContent = n; fr.appendChild(b); });
    const showFx = () => fr.querySelectorAll('[data-i]').forEach((b) => b.classList.toggle('sel', +b.dataset.i === photoFx));
    fr.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; photoFx = +b.dataset.i; $('c').style.filter = PHOTO_FX[photoFx][2]; showFx(); });
    showFx();
    $('phExit').addEventListener('click', () => photoMode(false));
    $('phFree').addEventListener('click', () => { if (freeCam) exitFreeCam(); else enterFreeCam(); });
    let wmOn = true; try { wmOn = localStorage.getItem('photoWm') !== '0'; } catch (_) { /* ок */ }
    const showWm = () => $('phWm').classList.toggle('off', !wmOn); showWm();
    $('phWm').addEventListener('click', () => { wmOn = !wmOn; showWm(); try { localStorage.setItem('photoWm', wmOn ? '1' : '0'); } catch (_) { /* ок */ } toast(wmOn ? 'Подпись на снимках: вкл' : 'Подпись на снимках: выкл'); });
    $('phShot').addEventListener('click', () => {
      // кадр: рендер → в canvas с фильтром и подписью → скачать
      renderer.render(scene, camera);
      const src = renderer.domElement, cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
      const g = cv.getContext('2d'); g.filter = PHOTO_FX[photoFx][2] || 'none'; g.drawImage(src, 0, 0); g.filter = 'none';
      if (PHOTO_FX[photoFx][0] === 'film' || PHOTO_FX[photoFx][0] === 'noir') {   // виньетка
        const gr = g.createRadialGradient(cv.width / 2, cv.height / 2, cv.height * 0.35, cv.width / 2, cv.height / 2, cv.height * 0.85); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);
      }
      const fs = Math.round(cv.height * 0.035); if (wmOn) { g.font = `900 ${fs}px Arial, sans-serif`; g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.85)'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6;
      g.fillText('kavkaz_cars · ' + CARS[carId].name, cv.width - fs, cv.height - fs); }
      const name = 'kavkaz_cars_' + Date.now() + '.png';
      // внутри Claude (артефакт) скачивание — через его «downloads», на сайте — обычной ссылкой
      cv.toBlob(async (blob) => {
        try {
          const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
          if (dl) { await dl.save({ filename: name, data: blob }); toast('📸 Снимок сохранён'); return; }
        } catch (_) { toast('Снимок не сохранён'); return; }
        const a = document.createElement('a'); a.download = name; a.href = URL.createObjectURL(blob); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        toast('📸 Снимок сохранён');
      }, 'image/png');
    });
  }
  // ---------- повтор: последние 25 секунд, кинокамера ----------
  const RP_HZ = 30, RP_LEN = RP_HZ * 25, RP_F = 12;   // кадров в секунду, всего кадров, чисел в кадре
  const rpBuf = new Float32Array(RP_LEN * RP_F); let rpCount = 0, rpHead = 0, rpAcc = 0;
  let replay = null;    // { t, speed, play, snap }
  function rpRecord(dt) {
    rpAcc += dt; if (rpAcc < 1 / RP_HZ) return; rpAcc = 0;
    const o = rpHead * RP_F, w = veh.wheels;
    rpBuf.set([veh.x, veh.z, veh.heading, veh.h, veh.pitch, veh.roll, veh.steer, w[0].omega, w[1].omega, w[2].omega, w[3].omega, veh.u], o);
    rpHead = (rpHead + 1) % RP_LEN; rpCount = Math.min(RP_LEN, rpCount + 1);
  }
  function rpFrame(t) {   // t — секунды от начала записи; плавно между кадрами
    const f = Math.max(0, Math.min(rpCount - 1.001, t * RP_HZ)), i0 = Math.floor(f), k = f - i0;
    const idx = (i) => ((rpHead - rpCount + i + RP_LEN) % RP_LEN) * RP_F;
    const a = idx(i0), b = idx(Math.min(rpCount - 1, i0 + 1)), out = [];
    for (let j = 0; j < RP_F; j++) { let va = rpBuf[a + j], vb = rpBuf[b + j]; if (j === 2) { let d = vb - va; d = Math.atan2(Math.sin(d), Math.cos(d)); vb = va + d; } out.push(va + (vb - va) * k); }
    return out;
  }
  function replayMode(on) {
    if (!!replay === on) return;
    if (on) {
      if (rpCount < RP_HZ * 2) { toast('Повтор пока пустой — покатайся немного'); return; }
      const snap = {}; for (const k of Object.keys(veh)) if (typeof veh[k] === 'number') snap[k] = veh[k];
      snap.wheels = veh.wheels.map((w) => Object.assign({}, w));
      replay = { t: 0, speed: 1, play: true, snap, shot: 0, shotT: 0 };
      traffic.cars.forEach((c) => { c.obj.visible = false; }); peds.group.visible = false;
      document.body.classList.add('replay'); $('rpPlay').textContent = '⏸';
    } else {
      const s0 = replay.snap; for (const k of Object.keys(s0)) if (k !== 'wheels') veh[k] = s0[k];
      veh.wheels.forEach((w, i) => Object.assign(w, s0.wheels[i]));
      traffic.cars.forEach((c) => { c.obj.visible = true; }); peds.group.visible = true;
      replay = null; document.body.classList.remove('replay');
    }
  }
  function replayTick(dt) {
    const R = replay, dur = rpCount / RP_HZ;
    if (R.play) R.t += dt * R.speed;
    if (R.t >= dur) R.t = 0;   // по кругу
    const f = rpFrame(R.t);
    veh.x = f[0]; veh.z = f[1]; veh.heading = f[2]; veh.h = f[3]; veh.pitch = f[4]; veh.roll = f[5]; veh.steer = f[6];
    for (let i = 0; i < 4; i++) veh.wheels[i].omega = R.play ? f[7 + i] * R.speed : 0;
    veh.u = f[11];
    $('rpBarIn').style.width = (100 * R.t / dur).toFixed(1) + '%';
    R.shotT -= dt; if (R.shotT <= 0) { R.shot = (R.shot + 1) % 4; R.shotT = 3.5; R.fix = null; }
  }
  const _rpLook = new THREE.Vector3();
  function replayCam() {
    const R = replay, sh = Math.sin(veh.heading), ch = Math.cos(veh.heading);
    _rpLook.set(veh.x, 0.9, veh.z);
    if (R.shot === 0) camera.position.set(veh.x - sh * 6.5, 2.0, veh.z - ch * 6.5);                    // сзади
    else if (R.shot === 1) camera.position.set(veh.x + ch * 5.5 + sh * 1.5, 1.1, veh.z - sh * 5.5 + ch * 1.5);   // сбоку
    else if (R.shot === 2) {   // с обочины: камера стоит, машина проезжает мимо
      if (!R.fix) { const ft = rpFrame(R.t + 1.6 * R.speed); R.fix = [ft[0] + Math.cos(ft[2]) * 7, ft[1] - Math.sin(ft[2]) * 7]; }
      camera.position.set(R.fix[0], 1.3, R.fix[1]);
    } else camera.position.set(veh.x + sh * 7, 3.2, veh.z + ch * 7);                                          // спереди сверху
    camera.lookAt(_rpLook);
  }
  {
    $('rpPlay').addEventListener('click', () => { if (!replay) return; replay.play = !replay.play; $('rpPlay').textContent = replay.play ? '⏸' : '▶'; });
    $('rpSlow').addEventListener('click', () => { if (!replay) return; replay.speed = replay.speed === 1 ? 0.35 : 1; $('rpSlow').textContent = replay.speed === 1 ? '🐢 Замедлить' : '⏩ Обычно'; });
    $('rpShot').addEventListener('click', () => { if (replay) { replay.shotT = 0; } });
    $('rpExit').addEventListener('click', () => replayMode(false));
  }
  let wantedShown = -1;
  function updateWanted() {
    const w = traffic.wanted; if (w === wantedShown) return; wantedShown = w;
    const el = $('wanted'); el.classList.toggle('on', w > 0); el.textContent = '★'.repeat(w) + '☆'.repeat(3 - w);
  }
  function tickMission(dt) {
    if (!M.id) return;
    M.t += dt;
    if (M.id === 'race') {
      const [cx, cz] = M.cps[M.idx];
      if (Math.hypot(veh.x - cx, veh.z - cz) < 8) {
        audio.tick(); M.rings[M.idx].visible = false; M.idx++;
        if (M.idx >= M.cps.length) {
          const key = 'raceBest_' + mapId; let best = 0; try { best = +localStorage.getItem(key) || 0; } catch (_) { /* ок */ }
          const rec = !best || M.t < best; if (rec) { try { localStorage.setItem(key, M.t.toFixed(2)); } catch (_) { /* ок */ } }
          missionResult(rec ? '🏆 Новый рекорд!' : '🏁 Финиш', 'Время: ' + fmtT(M.t) + (best ? (rec ? '  (было ' + fmtT(best) + ')' : '  · рекорд ' + fmtT(best)) : ''));
          dailyAdd('race', 1); stopMission(); return;
        }
        M.rings.forEach((r, i) => { r.visible = i === M.idx || i === M.idx + 1; r.material = i === M.idx ? ringMat : ringMat2; });
      }
      M.rings.forEach((r) => { r.rotation.z += dt * 0.6; });
      // стрелка на следующую точку относительно взгляда камеры
      const [tx, tz] = M.cps[M.idx], camH = Math.atan2(veh.x - camera.position.x, veh.z - camera.position.z);
      const ang = Math.atan2(tx - veh.x, tz - veh.z) - camH;
      $('mArrow').style.transform = `rotate(${(-ang * 57.3).toFixed(0)}deg)`;
      $('mText').textContent = '🏁 ' + fmtT(M.t) + ' · точка ' + (M.idx + 1) + '/' + M.cps.length + ' · ' + Math.round(Math.hypot(tx - veh.x, tz - veh.z)) + ' м';
    } else if ((M.id === 'ride' || M.id === 'cortege') && M.ready && M.leader) {
      const L = M.leader, wed = M.id === 'cortege';
      // «в строю» — рядом с любой машиной колонны (можно обгонять, ехать внутри колонны)
      let T = L, d = 1e9; for (const cc of (L.convoy || [L])) { const dd = Math.hypot(cc.x - veh.x, cc.z - veh.z); if (dd < d) { d = dd; T = cc; } }
      const lo = wed ? 0 : 5, hi = wed ? 22 : 32;
      M.total += dt; if (d > lo && d < hi) M.inForm += dt;
      if (hazard) M.haz += dt;
      M.lostT = d > 80 ? M.lostT + dt : 0;
      const hornNow = hornActive;
      if (wed && M.zones) M.zones.forEach(([x, z], i) => {
        if (!M.zoneHit[i] && hornNow && Math.hypot(veh.x - x, veh.z - z) < 14) { M.zoneHit[i] = true; M.honks++; M.rings[i].visible = false; toast('📯 Посигналил! ' + M.honks + ' / 3'); audio.tick(); }
      });
      if (M.rings) M.rings.forEach((r) => { r.rotation.y += dt * 0.8; });
      let rem = 0, px = L.x, pz = L.z; for (const w of L.wps) { rem += Math.hypot(w[0] - px, w[1] - pz); px = w[0]; pz = w[1]; }
      const camH = Math.atan2(veh.x - camera.position.x, veh.z - camera.position.z), ang = Math.atan2(T.x - veh.x, T.z - veh.z) - camH;
      $('mArrow').style.transform = `rotate(${(-ang * 57.3).toFixed(0)}deg)`;
      const form = M.total > 0 ? Math.round((M.inForm / M.total) * 100) : 100;
      const km = (m) => (m >= 1000 ? (m / 1000).toFixed(1) + ' км' : Math.round(m) + ' м');
      $('mText').textContent = (wed ? '💍 ' : '🚗 ') + form + '% · ' + km(d) + ' · ещё ' + km(rem) + (wed ? ' · 📯' + M.honks + '/3' : '');
      if (M.lostT > 12) { missionResult('😕 Потерял колонну', 'Отстал больше чем на 80 м. В строю было ' + form + '%'); stopMission(); return; }
      if (L.finished && d < 45) {
        const hz = M.total > 0 ? Math.round((M.haz / M.total) * 100) : 0;
        const score = wed ? Math.round(form * 0.6 + hz * 0.2 + M.honks * 6.7) : form;
        const stars = score >= 85 ? '⭐⭐⭐' : score >= 65 ? '⭐⭐' : score >= 40 ? '⭐' : '';
        missionResult((stars || '🙂') + (wed ? ' Невесту довезли!' : ' Доехали!'), 'В строю ' + form + '%' + (wed ? ' · аварийка ' + hz + '% · посигналил ' + M.honks + '/3' : '') + ' · оценка ' + score + '/100');
        dailyAdd(M.id, 1); stopMission(); return;
      }
    } else if (M.id === 'taxi') {
      const tgt = M.stage === 0 ? M.pick : M.drop, d = Math.hypot(veh.x - tgt.x, veh.z - tgt.z);
      if (M.rings) M.rings.forEach((r) => { r.rotation.y += dt * 0.8; });
      if (M.stage === 1) {   // с гостем: заносы и ручник — гостю неприятно
        if (veh.drift.active && veh.speed > 4) M.comfort = Math.max(0, M.comfort - dt * 18);
        if (veh.speed > 22) M.comfort = Math.max(0, M.comfort - dt * 6);
        if (M.comfort < M.lastWarn - 20) { M.lastWarn = M.comfort; toast(pickArr(['😬 «Брат, полегче!»', '😠 «Я на свадьбу, а не в больницу!»', '🙏 «Аккуратнее, костюм помнётся»'])); }
      }
      if (d < 7 && veh.speed < 3) {
        if (M.stage === 0) {
          M.temp.forEach((o) => crowds.removeTemp(o)); M.temp = []; M.rings.forEach((r) => scene.remove(r));
          const b = curbPoint([veh.x, veh.z], 320, 650) || curbPoint([veh.x, veh.z], 200, 900); if (!b) { stopMission(); return; }
          M.drop = b; M.stage = 1; M.lastWarn = 100; M.t0 = M.t; M.limit = Math.round(Math.hypot(b.x - veh.x, b.z - veh.z) / 8 + 25);
          M.rings = [ringAt(b.x, b.z, ringGold)];
          for (let k = 0; k < 6; k++) M.temp.push(crowds.addTemp({ x: b.wx + Math.cos(k) * 1.6, z: b.wz + Math.sin(k) * 1.6, kind: 'talk', tx: b.wx, tz: b.wz, women: 0.5 }));
          M.temp.push(crowds.addTemp({ x: b.wx, z: b.wz, kind: 'stand', woman: true, dressCol: 0xffffff, tx: b.x, tz: b.z }));   // невеста
          M.decor = new THREE.Group(); scene.add(M.decor);   // арка из шаров у зала
          const bc = [0xffffff, 0xff6fb5, 0xd9b45a];
          for (let k = 0; k <= 12; k++) { const a = k / 12 * Math.PI, m = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshStandardMaterial({ color: bc[k % 3], roughness: 0.3 })); m.position.set(b.wx + Math.cos(a) * 2.6, Math.sin(a) * 3.2 + 0.3, b.wz); M.decor.add(m); }
          audio.tick(); toast('🤵 Гость сел! До банкетного зала ' + Math.round(Math.hypot(b.x - veh.x, b.z - veh.z)) + ' м — успей за ' + M.limit + ' с');
        } else {
          const used = M.t - M.t0, late = used > M.limit, score = Math.round(Math.max(0, M.comfort - (late ? 30 : 0) + (late ? 0 : Math.min(20, (M.limit - used)))));
          const stars = score >= 90 ? '⭐⭐⭐' : score >= 65 ? '⭐⭐' : score >= 40 ? '⭐' : '';
          missionResult((stars || '🙂') + ' Гость на свадьбе!', 'Время ' + fmtT(used) + (late ? ' (опоздал)' : ' из ' + M.limit + ' с') + ' · комфорт ' + Math.round(M.comfort) + '% · оценка ' + Math.min(100, score) + '/100');
          dailyAdd('taxi', 1); stopMission(); return;
        }
      }
      const camH = Math.atan2(veh.x - camera.position.x, veh.z - camera.position.z), ang = Math.atan2(tgt.x - veh.x, tgt.z - veh.z) - camH;
      $('mArrow').style.transform = `rotate(${(-ang * 57.3).toFixed(0)}deg)`;
      $('mText').textContent = M.stage === 0 ? '🚕 к гостю · ' + Math.round(d) + ' м' : '🤵 ' + Math.round(d) + ' м · ' + Math.max(0, Math.round(M.limit - (M.t - M.t0))) + ' с · комфорт ' + Math.round(M.comfort) + '%';
    } else if (M.id === 'photo') {
      const [tx, tz, name] = M.cps[M.idx], d = Math.hypot(veh.x - tx, veh.z - tz);
      M.rings.forEach((r) => { r.rotation.y += dt * 0.7; });
      if (d < 8 && veh.speed < 1.5) { M.hold += dt; if (M.hold > 0.8) {
        flash(); audio.tick(); M.hold = 0; M.rings[M.idx].visible = false; M.idx++;
        if (M.idx >= M.cps.length) { missionResult('📸 Все снимки!', M.cps.length + ' мест за ' + fmtT(M.t)); dailyAdd('photo', 1); stopMission(); return; }
        M.rings.forEach((r, i) => { r.visible = i === M.idx || i === M.idx + 1; r.material = i === M.idx ? ringGold : ringMat2; });
        toast('📸 Снято! Дальше: ' + M.cps[M.idx][2]);
      } } else M.hold = 0;
      const camH = Math.atan2(veh.x - camera.position.x, veh.z - camera.position.z), ang = Math.atan2(tx - veh.x, tz - veh.z) - camH;
      $('mArrow').style.transform = `rotate(${(-ang * 57.3).toFixed(0)}deg)`;
      $('mText').textContent = '📸 ' + (M.idx + 1) + '/' + M.cps.length + ' · ' + name + ' · ' + Math.round(d) + ' м';
    } else if (M.id === 'escape') {
      $('mArrow').style.transform = 'scale(0)';
      if (M.start) {
        if (M.end === 'escaped') { missionResult('😎 Ушёл!', 'Оторвался от ДПС за ' + fmtT(M.t)); stopMission(); return; }
        if (M.end === 'caught') { missionResult('🚓 Прижали', 'Продержался ' + fmtT(M.t) + '. Уходи дворами и через частный сектор!'); stopMission(); return; }
        const ch = traffic.nearestChaser(veh.x, veh.z);
        $('mText').textContent = '🚨 ' + '★'.repeat(traffic.wanted) + ' · ДПС ' + (isFinite(ch) ? Math.round(ch) + ' м' : 'потеряли тебя') + ' · ' + fmtT(M.t);
      } else $('mText').textContent = '🚨 Погоня начинается…';
    } else if (M.id === 'drift' || M.id === 'arena') {
      const pts = DR.session - M.startPts + (veh.drift.active ? Math.round(veh.drift.current) : 0), left = Math.max(0, M.limit - M.t);
      $('mArrow').style.transform = 'scale(0)';
      $('mText').textContent = '💨 ' + pts + ' / ' + M.target + ' · ' + left.toFixed(0) + ' с';
      if (pts >= M.target) { missionResult('🏆 Зачёт сдан!', 'Набрал ' + pts + ' очков за ' + fmtT(M.t)); stopMission(); }
      else if (left <= 0) { missionResult('⏱ Время вышло', 'Набрано ' + pts + ' из ' + M.target + '. Попробуй ещё!'); stopMission(); }
    }
  }
  {
    const row = $('mapRow');
    MAPS.forEach(([id, name]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.map = id; b.textContent = '🗺 ' + name; row.appendChild(b); });
    const show = () => row.querySelectorAll('[data-map]').forEach((b) => b.classList.toggle('sel', b.dataset.map === mapId));
    row.addEventListener('click', (e) => { const b = e.target.closest('[data-map]'); if (!b) return; mapId = b.dataset.map; try { localStorage.setItem('map', mapId); } catch (_) { /* ок */ } show(); if (mode === 'garage' && effMap() !== 'yard') prepareMap(effMap(), null, true).catch(() => {}); });
    show();
  }
  $('toGarage').addEventListener('click', enterGarage);
  {
    // в гараже машину крутим пальцем/мышью
    // слушаем всё окно: оверлеи поверх картинки не должны мешать крутить (кроме кнопок и панелей)
    addEventListener('pointerdown', (e) => { if (mode === 'garage' && !(e.target.closest && e.target.closest('button,input,select,label,a,#steer,#pedals,#sheet,#sgu,#quick,#quick2,#remote,#topbtns,.gpanel,#settings,.gtop .ibtn'))) { gDrag = { id: e.pointerId, x: e.clientX }; gIdle = 0; } });
    addEventListener('pointermove', (e) => { if (gDrag && e.pointerId === gDrag.id) { gYaw += (e.clientX - gDrag.x) * 0.01; gDrag.x = e.clientX; gIdle = 0; } });
    const end = (e) => { if (gDrag && e.pointerId === gDrag.id) gDrag = null; };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => addEventListener(ev, startAudio, { capture: true, passive: true }));
  // вернулись в приложение/вкладку — звук мог «уснуть»
  document.addEventListener('visibilitychange', () => { if (!document.hidden && audio.ctx && audio.ctx.state !== 'running') { try { audio.ctx.resume(); } catch (_) { /* ок */ } } });
  PAINTS.forEach(([name, c]) => {
    const b = document.createElement('button'); b.className = 'chip'; b.dataset.p = name;
    const sw = c ? 'rgb(' + c.map((x) => Math.round(Math.pow(x, 1 / 2.2) * 255)).join(',') + ')' : 'conic-gradient(#c33,#3c3,#33c,#c33)';
    b.innerHTML = '<span class="sw" style="background:' + sw + '"></span>' + name;
    b.addEventListener('click', () => { try { localStorage.setItem(paintKey(carId), name); } catch (_) { /* ок */ } applyPaint(currentView); });
    $('paints').appendChild(b);
  });
  document.querySelectorAll('#ctlmodes .chip').forEach((b) => b.addEventListener('click', () => setCtlMode(b.dataset.mode)));
  // ---- выдвижная панель и пневма ----
  let airAxle = 'rear'; try { airAxle = localStorage.getItem('airAxle') || 'rear'; } catch (_) { /* ок */ }
  const AX_NAME = { rear: ['ЗАД', 'задняя ось'], all: ['ВСЯ', 'вся машина'], front: ['ПЕРЕД', 'передняя ось'] };
  function setAirAxle(a, say) {
    airAxle = a; try { localStorage.setItem('airAxle', a); } catch (_) { /* ок */ }
    $('airSel').innerHTML = AX_NAME[a][0] + '<small>' + AX_NAME[a][1] + '</small>';
    document.querySelectorAll('#airAxleRow [data-ax]').forEach((b) => b.classList.toggle('sel', b.dataset.ax === a));
    if (say) toast('Пневма: ' + AX_NAME[a][1]);
  }
  setAirAxle(airAxle);
  const stopTap = (el, fn) => el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
  stopTap($('drawerTab'), () => $('quick2').classList.toggle('open'));
  stopTap($('airBtn'), () => document.body.classList.toggle('airOpen'));
  stopTap($('airSel'), () => setAirAxle({ rear: 'all', all: 'front', front: 'rear' }[airAxle], true));
  document.querySelectorAll('#airAxleRow [data-ax]').forEach((b) => b.addEventListener('click', () => setAirAxle(b.dataset.ax)));
  {
    const r = $('steerSens'), o = $('steerSensOut');
    const show = () => { o.textContent = steerSens < 0.85 ? 'плавно' : steerSens > 1.15 ? 'резко' : 'обычно'; };
    r.value = steerSens; show();
    r.addEventListener('input', () => { steerSens = +r.value; try { localStorage.setItem('steerSens', steerSens); } catch (_) { /* ок */ } show(); });
  }
  $('drive').addEventListener('change', (e) => { tune.drive = e.target.value || null; refreshUI(); });
  function refreshUI() {
    for (const key in sliderEls) { sliderEls[key].inp.value = tune[key]; sliderEls[key].out.textContent = tune[key].toFixed(2); }
    if ($('gRideF')) refreshTuneTab();
    $('drive').value = tune.drive || '';
    $('drv').textContent = tune.drive || CARS[carId].drive;
  }
  function setSheet(open) {
    $('sheet').classList.toggle('open', open);
    resize();
  }
  // ---------------- пауза: меню, настройки, выбор задания, итоги — игра стоит, звук молчит ----------------
  let paused = false, pausedEls = [];
  const pauseMenu = (on) => { $('pauseMenu').classList.toggle('show', on); };
  function setPaused(on) {
    if (on === paused) return; paused = on;
    document.body.classList.toggle('paused', on);
    if (on) {
      pausedEls = [];
      for (const el of [musEl, music && music.el, radio && radio.el]) if (el && !el.paused) { try { el.pause(); } catch (_) { /* ок */ } pausedEls.push(el); }
      if (audio.ctx && audio.ctx.state === 'running') audio.ctx.suspend().catch(() => {});
      keys.clear(); if (typeof act !== 'undefined' && act.clear) act.clear();
    } else {
      if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
      pausedEls.forEach((el) => { try { const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* ок */ } }); pausedEls = [];
    }
  }
  const needPause = () => mode === 'drive' && ['pauseMenu', 'missionPick', 'mResult', 'ctlAsk'].some((id) => $(id).classList.contains('show'))
    || mode === 'drive' && ($('settings').classList.contains('open') || $('sheet').classList.contains('open') || document.body.classList.contains('editctl'));
  $('menuBtn').addEventListener('click', () => pauseMenu(true));
  $('pmResume').addEventListener('click', () => pauseMenu(false));
  $('pmSettings').addEventListener('click', () => { pauseMenu(false); openSettings(true); });
  $('pmTune').addEventListener('click', () => { pauseMenu(false); setSheet(true); });
  $('pmControls').addEventListener('click', () => { pauseMenu(false); editControls(true); });
  $('pmRestart').addEventListener('click', () => { pauseMenu(false); if (rush.on || rush.over) { $('mResult').classList.remove('show'); rushRestart(); } else { spawnAt(); skidCount = 0; skidMesh.count = 0; } });
  // предложка в Telegram (юзернейм бота вписать сюда — кнопка появится в меню паузы)
  if (TG_BOT) {
    const openTg = () => { const u = 'https://t.me/' + TG_BOT; if (location.host === 'appassets.androidplatform.net') location.href = u; else window.open(u, '_blank'); };
    $('pmIdea').hidden = false; $('pmIdea').addEventListener('click', openTg);
    document.querySelectorAll('.tgName').forEach((e) => { e.textContent = (e.classList.contains('noAt') ? '' : '@') + TG_BOT; });
    document.querySelectorAll('.tgLine').forEach((e) => { e.hidden = false; });
    document.querySelectorAll('.tgOpen').forEach((e) => e.addEventListener('click', openTg));
  }
  $('pmGarage').addEventListener('click', () => { pauseMenu(false); enterGarage(); });
  // свернули приложение во время езды — при возврате игра стоит на паузе
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'drive') pauseMenu(true); });

  $('camBtn').addEventListener('click', () => { camMode = (camMode + 1) % 3; toast(['Камера: сзади', 'Камера: далеко', 'Камера: сверху'][camMode]); });

  // загрузка своей .glb (GLTFLoader подтягиваем лениво; если не вышло — кнопку не показываем)
  {
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/three@0.128.0/examples/js/loaders/GLTFLoader.js';
    let resolveLoader; gltfReady = new Promise((r) => { resolveLoader = r; });
    s.onerror = () => resolveLoader(false);
    s.onload = () => {
      resolveLoader(!!THREE.GLTFLoader);
      if (!THREE.GLTFLoader) return;
      const btn = $('glbBtn'), file = $('glbFile');
      btn.style.display = 'block';
      btn.addEventListener('click', () => file.click());
      file.addEventListener('change', () => {
        const f = file.files && file.files[0]; if (!f) return;
        const rd = new FileReader();
        rd.onload = () => new THREE.GLTFLoader().parse(rd.result, '', (gltf) => { if (applyGlb(currentView, gltf.scene)) toast('Модель загружена'); }, () => toast('Не удалось прочитать модель'));
        rd.readAsArrayBuffer(f);
      });
    };
    document.head.appendChild(s);
  }

  // ===================================================== ЦИКЛ
  let lastHit = 0, hitNow = 0, burnT = 0;
  // ---- очки за дрифт: комбо из связок, множитель, рекорд карты, удар — сгорает текущий ----
  const DR = { prev: false, gap: 9, combo: 0, chain: 0, session: 0, popT: 0 };
  const bestKey = () => 'driftBest_' + (typeof mapId !== 'undefined' ? mapId : 'yard');
  const getBest = () => { try { return +localStorage.getItem(bestKey()) || 0; } catch (_) { return 0; } };
  function driftPop(txt, cls) { const e = $('driftPop'); e.textContent = txt; e.className = cls || ''; void e.offsetWidth; e.classList.add('show'); DR.popT = 1.6; }
  function driftTick(dt, hit) {
    const D = veh.drift;
    if (D.active && !DR.prev) { DR.combo = DR.gap < 1.6 ? DR.combo + 1 : 0; }      // связка: новый занос сразу после прошлого
    if (!D.active) DR.gap += dt; else DR.gap = 0;
    const mult = 1 + DR.combo * 0.5;
    if (hit && (D.active || D.hold < 0.8) && D.current > 0) {
      driftPop('Врезался! −' + Math.round(D.current * mult), 'bad');
      D.current = 0; D.time = 0; D.active = false; D.last = 0; DR.combo = 0; DR.chain = 0;
    }
    if (!D.active && DR.prev && D.last > 0) {                     // занос закончился — начисляем
      const pts = Math.round(D.last * mult);
      DR.chain += pts; DR.session += pts; dailyAdd('drift', pts);
      const lab = pts > 6000 ? 'ЛЕГЕНДА!' : pts > 3000 ? 'Мастер!' : pts > 1200 ? 'Отлично!' : pts > 400 ? 'Хорошо' : '';
      const cn = ECON.ON ? Math.round(pts / 20) : 0; earn(cn);
      driftPop('+' + pts + (DR.combo ? ' ×' + mult.toFixed(1) : '') + (lab ? '  ' + lab : '') + (cn ? '  +' + cn + ' ₭' : ''), pts > 3000 ? 'gold' : '');
      if (DR.session > getBest()) { try { localStorage.setItem(bestKey(), DR.session); } catch (_) { /* ок */ } }
      D.last = 0;
    }
    DR.prev = D.active;
    DR.popT -= dt; if (DR.popT <= 0) $('driftPop').classList.remove('show');
    const box = $('driftBox');
    if (D.active) {
      box.classList.add('on');
      $('dCur').textContent = Math.round(D.current * mult);
      $('dMul').textContent = '×' + mult.toFixed(1);
      $('dAng').textContent = Math.round(Math.abs(veh.beta) * 57.3) + '°';
    } else box.classList.remove('on');
  }
  let garageFree = 1;   // доля экрана, не закрытая меню гаража (машину отодвигаем, чтобы влезла)
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // сдвигаем картинку чуть вверх, чтобы машина не пряталась за кнопками (и панелью настроек)
    let top = h;
    ['steer', 'pedals'].forEach((id) => { const r = $(id).getBoundingClientRect(); if (r.height > 0) top = Math.min(top, r.top); });
    let covered = h - top;
    if (mode === 'garage') {
      const r = document.querySelector('.gpanel').getBoundingClientRect();
      // машина — по центру свободной от меню области
      if (w / h < 1.2) { camera.setViewOffset(w, h, 0, Math.round((h - r.top) * 0.5), w, h); garageFree = Math.max(0.4, r.top / h); }
      else { camera.setViewOffset(w, h, Math.round((w - r.left) * 0.5), 0, w, h); garageFree = Math.max(0.4, r.left / w); }
      camera.updateProjectionMatrix(); return;
    }
    document.documentElement.style.setProperty('--ctrl-h', Math.round(covered) + 'px');
    if ($('sheet').classList.contains('open') && w / h < 1.2) covered += $('sheet').getBoundingClientRect().height;
    camera.setViewOffset(w, h, 0, Math.round(covered * 0.35), w, h);
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 200));

  const STEP = 1 / 240;
  let acc = 0, last = performance.now(), clock = 0, camYaw = 0, hudT = 0, slowFrames = 0, frames = 0;
  camera.position.set(0, 4, -8);

  // камера крутится пальцем (или мышью) по экрану; без касания через ~2 с возвращается за машину.
  // Касания по кнопкам сюда не доходят, поэтому рулить и крутить камеру можно одновременно.
  const orbit = { yaw: 0, pitch: 0, idle: 0, id: null, lx: 0, ly: 0 };
  {
    // камера в поездке: тянуть мышью (любой кнопкой) или пальцем по свободному месту экрана
    addEventListener('pointerdown', (e) => {
      if (mode !== 'drive' || (e.target.closest && e.target.closest('button,input,select,label,a,#steer,#pedals,#sheet,#sgu,#quick,#quick2,#remote,#topbtns,.gpanel,#settings,.gtop .ibtn'))) return;
      if (orbit.id !== null && e.pointerType !== 'mouse') return;
      orbit.id = e.pointerId; orbit.lx = e.clientX; orbit.ly = e.clientY; orbit.idle = 0;
    });
    addEventListener('contextmenu', (e) => { if (e.target === $('c')) e.preventDefault(); });
    addEventListener('pointermove', (e) => {
      if (e.pointerId !== orbit.id) return;
      orbit.yaw -= (e.clientX - orbit.lx) * 0.008;
      orbit.pitch = clamp(orbit.pitch + (e.clientY - orbit.ly) * 0.005, -0.2, 1.1);
      orbit.lx = e.clientX; orbit.ly = e.clientY; orbit.idle = 0;
    });
    const end = (e) => { if (e.pointerId === orbit.id) { orbit.id = null; orbit.idle = 0; } };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (G.fps && now - last < 1000 / G.fps - 3) return;   // ограничение кадров (на 90/120 Гц экранах телефон меньше греется)
    { const ms = now - last; ENGINE.PERF.end(renderer, ms); ENGINE.PERF.begin(renderer); if (!paused && !driveWaiting) { ENGINE.AUTO.target = G.fps ? 1000 / G.fps : 16.7; ENGINE.AUTO.tick(ms, autoRes); } }
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    setPaused(needPause());
    if (paused) { if (take('Escape')) window.__androidBack(); if (mode === 'drive') renderer.render(scene, camera); return; }   // пауза: мир стоит, только картинка
    clock += dt;

    // руль-колесо возвращается в центр, когда палец отпущен
    if (wheelId === null && wheelRot !== 0) { wheelRot *= Math.exp(-dt * 6); if (Math.abs(wheelRot) < 0.01) wheelRot = 0; }   // отпустил — руль сам раскручивается в центр
    if (ctlMode === 'wheel') $('wheelimg').style.transform = 'rotate(' + wheelRot + 'rad)';

    // автоподбор графики под устройство
    autoTune(dt);
    if (!renderer.shadowMap.autoUpdate) renderer.shadowMap.needsUpdate = (shadowTick++ & 1) === 0;   // тени через кадр

    // СГУ (работает и в гараже, и в поездке)
    const shiftG = keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (take('KeyG')) { if (shiftG) nextPattern(); else toggleStrobes(); }
    if (take('KeyJ')) { siren.next(); if (siren.mode !== 'off' && currentView && currentView.strobes) strobesOn = true; refreshSguUi(); }
    const kq = keys.has('KeyK');
    if (kq !== kbdQuack) { kbdQuack = kq; siren.quack(kq); }
    const km = keys.has('KeyL');
    if (km !== kbdMan) { kbdMan = km; siren.man(km); }
    if (take('act:sgu')) { $('sgu').classList.toggle('open'); refreshSguUi(); }
    siren.update(dt);
    {   // клаксон (B / кнопка) и сирена ДПС в погоне
      const hp = mode === 'drive' && (keys.has('KeyY') || act.has('horn'));
      if (hornType === 'std') { horn.set(hp, vol); hornActive = hp; }
      else { horn.set(false, vol); if (hp && !hornPrev) hornSeqT = playHornSeq(audio, hornType, vol); hornSeqT -= dt; hornActive = hornSeqT > 0; }
      hornPrev = hp;
      const dch = mode === 'drive' ? traffic.nearestChaser(veh.x, veh.z) : Infinity;
      if (dch < 400) { const m = dch < 45 ? 'yelp' : 'wail'; if (dpsSiren.mode !== m) dpsSiren.setMode(m); dpsSiren.vol = 0.16 * Math.pow(Math.max(0, 1 - dch / 400), 1.6); }   // тише: фоном, не перекрывает мотор
      else if (dpsSiren.mode !== 'off') dpsSiren.setMode('off');
      dpsSiren.masterVol = vol; dpsSiren.update(dt);
      // кортеж: колонна «играет» спецсигналами — кряки, короткий вой, Yelp; громкость — по ближайшей машине колонны
      // свадьба: задание «кортеж» или свадьба, проезжающая по городу
      const WL = M.id === 'cortege' && M.leader ? M.leader : ambWed;
      const wedOn = mode === 'drive' && !!WL;
      const dW = wedOn ? Math.min(...WL.convoy.map((c) => Math.hypot(c.x - veh.x, c.z - veh.z))) : Infinity;
      const near = Math.pow(Math.max(0, 1 - dW / 220), 1.2);   // звук идёт от колонны: рядом громко, отстал — тише
      // гудки колонны — запись; играет через Web Audio (телефоны не блокируют, звук уже «разбужен» касанием)
      if (wedOn && wedHornsOk && !wedHorns) wedHorns = loopSound(CORTEGE_HORNS);
      if (wedHorns) { if (!wedOn) { wedHorns.stop(); wedHorns = null; } else wedHorns.vol(0.85 * near * vol); }
      if (wedOn && !wedHornsOk) {
        wedSiren.vol = 0.3 * Math.pow(Math.max(0, 1 - dW / 180), 1.3);
        wedSgu.t -= dt;
        if (wedSgu.t <= 0) {
          const r = Math.random();
          if (wedSgu.act === 'quack') wedSiren.quack(false);
          if (r < 0.35) { wedSiren.setMode('off'); wedSgu.act = 'quack'; wedSiren.quack(true); wedSgu.t = 0.12 + Math.random() * 0.25; }
          else if (r < 0.55) { wedSiren.setMode('wail'); wedSgu.act = 'wail'; wedSgu.t = 1.5 + Math.random() * 2.5; }
          else if (r < 0.72) { wedSiren.setMode('yelp'); wedSgu.act = 'yelp'; wedSgu.t = 1 + Math.random() * 2; }
          else if (r < 0.82) { wedSiren.setMode('pulsar'); wedSgu.act = 'pulsar'; wedSgu.t = 1 + Math.random() * 2; }
          else { wedSiren.setMode('off'); wedSgu.act = null; wedSgu.t = 0.3 + Math.random() * 1.5; }
        }
      } else if (wedSiren.mode !== 'off' || wedSgu.act) { wedSiren.setMode('off'); wedSiren.quack(false); wedSgu.act = null; }
      wedSiren.masterVol = vol; wedSiren.update(dt);
      // трек кортежа (Web Audio, звучит от колонны)
      if (wedOn && !wedMusic) {
        const mission = WL === M.leader;   // в задании — своя музыка вместо магнитолы; в городе — свадьба просто слышна, когда рядом
        if (cortegeBlob) { wedMusic = streamSound(cortegeBlob); if (mission) radio.set('off'); }
        else if (CORTEGE_DEFAULT && !IS_ARTIFACT) { wedMusic = streamSound(CORTEGE_DEFAULT); if (mission) radio.set('off'); }   // трек по умолчанию
        else if (mission) { wedMusic = { synth: true, stop() {}, vol() {} }; radio.set('kavkaz'); }   // нет трека — «Кавказ FM»
        else wedMusic = { synth: true, stop() {}, vol() {} };
        wedMusic.mission = mission;
      }
      if (wedMusic) { if (!wedOn) { const ms = wedMusic.mission; wedMusic.stop(); wedMusic = null; if (mode === 'drive' && ms) radio.set(radioSt); } else wedMusic.vol(0.75 * radioVol * vol * (wedMusic.mission ? Math.max(0.06, near) : near)); }
    }
    {   // дождь и магнитола
      const snowOn = weather === '2';
      sky.rainT = rainOn ? 1 : snowOn ? 0.6 : 0;   // в снег небо серое, но без дождя
      const rk = rainOn ? sky.rain || 0 : 0;
      rainFx.update(dt, camera, mode === 'drive' ? rk : 0, vol);
      snowFx.update(dt, camera, snowOn, mode === 'drive');
      if (Math.abs(rk - wetShown) > 0.02) { wetShown = rk; if (curMap && curMap.setWet) curMap.setWet(rk); }
      veh.gripMul = (1 - 0.18 * rk) * (1 - 0.3 * snowFx.cover) * (curMap && curMap.hw ? 1.5 : 1);   // по снегу скользко
      if (mode === 'drive') radio.update(radioVol * vol);
    }
    updateStrobes(dt);
    if (take('Escape')) { if ($('settings').classList.contains('open')) openSettings(false); else if (mode === 'drive') pauseMenu(true); }

    if (mode === 'garage') { garageFrame(dt); return; }

    if (take('KeyM') || take('act:radio')) { radioSt = radioCycle(); }
    if (take('KeyP') || take('act:photo')) photoMode(true);
    if (take('KeyO') || take('act:replay')) replayMode(!replay);
    if (take('KeyH') || take('act:hazard')) { hazard = !hazard; if (!hazard) hazOn = false; audio.tick(); }
    if (take('KeyT')) setSheet(!$('sheet').classList.contains('open'));
    // свободная камера: V — отлететь, Ctrl — назад к машине
    if (take('KeyV') && !freeCam) enterFreeCam();
    if (freeCam && (keys.has('ControlLeft') || keys.has('ControlRight'))) exitFreeCam();
    if (!freeCam && take('KeyC')) { camMode = (camMode + 1) % 3; toast(['Камера: сзади', 'Камера: далеко', 'Камера: сверху'][camMode]); }
    if (take('KeyR') || take('act:reset')) { if (rush.on || rush.over) { $('mResult').classList.remove('show'); rushRestart(); } else { spawnAt(); skidCount = 0; skidMesh.count = 0; } }
    let inp = readInput();
    if (freeCam) inp = { gas: 0, brake: 0, steer: 0, handbrake: 1, rideUp: false, rideDown: false };   // машина стоит на ручнике
    if (take('KeyB') || take('act:dance')) nextDance();
    if (take('KeyN') || take('act:neon')) toggleNeon();
    for (const [code, a, sd] of [['Comma', 'act:blinkL', 1], ['Period', 'act:blinkR', -1]]) if (take(code) || take(a)) { blinkSide = blinkSide === sd ? 0 : sd; blinkHead = veh.heading; audio.tick(); }
    if (take('KeyU')) { const i = SKY_MODES.findIndex(([m]) => m === skyMode); const nm = SKY_MODES[(i + 1) % SKY_MODES.length]; setSky(nm[0]); toast('Небо: ' + nm[1]); }
    updateDance(dt);
    if (take('KeyF') || take('act:hop')) { if (veh.grounded) audio.thump(0.8); veh.hop(-inp.steer * 0.6); }
    if (inp.handbrake && !prevHb) audio.click();
    prevHb = !!inp.handbrake;
    if (veh.grounded && !prevGround) audio.thump(0.6);
    prevGround = veh.grounded;
    const dRide = (inp.rideUp ? 1 : 0) - (inp.rideDown ? 1 : 0);
    if (dRide) {   // пневма: зад / вся машина / перед (настройка и кнопка в выдвижной панели)
      const key = airAxle === 'rear' ? 'rideR' : airAxle === 'front' ? 'rideF' : 'rideHeight';
      tune[key] = clamp((tune[key] || 0) + dRide * dt * 1.1, -1, 1);
      const se = sliderEls[key]; if (se) { se.inp.value = tune[key]; se.out.textContent = tune[key].toFixed(2); }
    }

    if (manual) {
      if (take('ArrowUp') || take('KeyX')) audio.box.request(1);
      if (take('ArrowDown') || take('KeyZ')) audio.box.request(-1);
      const g = audio.box.gear, top = audio.box.tops(CARS[carId].vmax || 50)[g - 1];
      inp.gearCap = top; inp.gearMul = GEAR_MUL[g - 1]; inp.gearPf = powerAt(lastVW / top); inp.gearBlock = audio.box.blockT > 0.05;
    }
    if (replay) replayTick(dt); else if (!photo) rpRecord(dt);
    acc += photo || replay ? 0 : dt;   // фото-режим и повтор — пауза
    while (acc >= STEP) {
      veh.step(STEP, inp); acc -= STEP;
      if (curMap && curMap.hw) {   // «Шашки»: цепкая аркадная физика — машину не уносит в занос, перестроения резкие
        // аркадный руль: руль задаёт угол машины к дороге (не скорость поворота) — отпустил руль, машина сама выровнялась вдоль полос
        const ST = [[0.75, 6], [1, 9], [1.3, 13]][rushOpts.st == null ? 1 : rushOpts.st];
        rushSteer += ((inp.steer || 0) - rushSteer) * Math.min(1, STEP * ST[1] * 1.6);
        const Hmax = Math.max(0.17, Math.min(0.5, 0.5 - Math.abs(veh.u) * 0.008)) * ST[0];
        veh.r = Math.max(-2.5, Math.min(2.5, (rushSteer * Hmax - veh.heading) * ST[1]));
        veh.v *= Math.exp(-STEP * 30);   // без бокового скольжения
        const rh = rush.over ? 0 : 1; if (!rh) { veh.u *= Math.exp(-STEP * 1.5); }
        const tr = rush.collide(veh, CARS[carId]);
        if (tr > 2.5 && clock - lastHit > 0.25) { lastHit = clock; audio.thump(Math.min(1.5, tr / 8)); }
        if (tr > 2 && rush.on) { if (tr > 9) rushCrash(); else if (rush.combo) { rush.combo = 0; rush.comboT = 0; rushUi.pop('КАСАНИЕ — комбо сгорело', '#ff6a5a'); } }
      }
      const hit = collideMap(veh, curMap, CARS[carId]);
      if (hit > 2.5 && clock - lastHit > 0.25) { lastHit = clock; audio.thump(Math.min(1.5, hit / 8)); }
      if (hit > 3) hitNow = Math.max(hitNow, hit);
      const th = traffic.collide(veh, CARS[carId]);
      if (th > 2.5 && clock - lastHit > 0.25) { lastHit = clock; audio.thump(Math.min(1.5, th / 8)); }
      if (th > 3) hitNow = Math.max(hitNow, th);
    }
    if (trafMap !== curMap) {
      trafMap = curMap;
      if (curMap && curMap.lanes && !curMap.tl) curMap.tl = new TrafficLights(curMap);   // светофоры — часть карты
      traffic.setMap(curMap); peds.setMap(curMap); crowds.setMap(curMap);
    }
    if (curMap && curMap.tl) curMap.tl.update(dt);
    traffic.playerDps = !!CARS[carId].dps;
    if (!photo && !replay) traffic.update(dt, veh, true, { drifting: veh.drift.active && veh.speed > 6, siren: siren.mode !== 'off' || strobesOn });
    updateWanted();
    if (veh.speed > 1) dailyAdd('km', veh.speed * dt / 1000);
    if (hornActive && !hornCounted) dailyAdd('horn', 1); hornCounted = hornActive;
    {   // кортеж рядом — прохожие и толпы снимают его на телефоны
      const WLc = M.id === 'cortege' && M.leader ? M.leader : ambWed;
      const wp = WLc && WLc.convoy ? WLc.convoy.map((c) => [c.x, c.z]) : null;
      peds.watch = wp; crowds.watch = wp;
    }
    if (!photo && !replay) peds.update(dt, veh, traffic.cars);
    crowds.group.visible = mode === 'drive'; if (mode === 'drive') crowds.update(dt, camera);
    lezgDrum(dt);
    arenaCheer(dt);
    trafAudio.update(dt, traffic.cars, veh.x, veh.z, vol, !photo && !replay);
    // свадьба в городе: раз в 3–6 минут где-то рядом проезжает кортеж
    if (!photo && !replay) {
      if (ambWed && (M.id === 'cortege' || ambWed.finished || Math.min(...ambWed.convoy.map((c) => Math.hypot(c.x - veh.x, c.z - veh.z))) > 450)) { traffic.removeLeader(ambWed); ambWed = null; ambWedT = 180 + Math.random() * 180; }
      if (!ambWed && !ambWedBusy && !M.id && (mapId === 'gudermes' || mapId === 'grozny') && trafLevel > 0 && curMap && curMap.lanes) {
        ambWedT -= dt;
        if (ambWedT <= 0) {
          ambWedBusy = true;
          traffic.hqOK = !isTouch || G.fx > 0;   // HQ-модели кортежа — только на высокой графике
          traffic._load().then(() => traffic.loadHQ()).then(() => {
            ambWedBusy = false;
            if (M.id || ambWed || !traffic.graph && !traffic.lanes) return;
            if (!traffic.graph) traffic._buildGraph();
            const nodes = traffic.graph.nodes.filter((n) => { const d = Math.hypot(n[0] - veh.x, n[1] - veh.z); return d > 130 && d < 260; });
            if (!nodes.length) { ambWedT = 30; return; }
            const st = nodes[Math.floor(Math.random() * nodes.length)], route = traffic.leaderRoute(st[0], st[1], 3);
            const c = traffic.spawnLeader(route, pickArr(['changan', 'gelik', 's63', 'camry']), 0xf6f6f4, true);
            if (!c) { ambWedT = 30; return; }
            c.ambient = true; if (c.marker) c.marker.visible = false; ambWed = c;
            toast('💍 Где-то рядом едет свадьба — слышишь?');
          }).catch(() => { ambWedBusy = false; ambWedT = 60; });
        }
      }
    }
    if (curMap && curMap.hw) { if (Math.abs(veh.x) > 40 || veh.z < -200) spawnAt(); } else if (Math.hypot(veh.x, veh.z) > (curMap ? 1200 : 600)) spawnAt();
    // «корч» / пончики: газ + тормоз на месте — задние колёса буксуют в дыму; с рулём машина крутится вокруг передних
    const burn = inp.gas > 0.7 && inp.brake > 0.4 && veh.speed < 3.5 && veh.grounded;
    if (burn) {
      const drv = tune.drive || CARS[carId].drive, spinIdx = drv === 'FWD' ? [0, 1] : [2, 3];
      veh.u *= 0.9; veh.v *= 0.9;
      veh.r += (inp.steer * 1.6 - veh.r) * Math.min(1, dt * 3);
      const L = (CARS[carId].a || 1.3);           // поворот вокруг передней оси: центр масс съезжает вбок
      veh.x -= Math.cos(veh.heading) * veh.r * L * dt; veh.z += Math.sin(veh.heading) * veh.r * L * dt;
      for (const i of spinIdx) { const w = veh.wheels[i]; w.omega = 60; w.slide = 1.2; }
      burnT += dt; inp.gas = 1;
    } else burnT = 0;
    driftTick(dt, hitNow);
    if (!photo && !replay && rush.on && curMap && curMap.hw) { rush.update(dt, veh, rushUi); if (hitNow > 9 && rush.on) rushCrash(); }
    if (!photo && !replay) tickMission(dt);
    hitNow = 0;

    syncView(dt, inp);
    updateEffects(dt);
    if (replay) replayCam(); else if (freeCam) updateFreeCam(dt); else updateCamera(dt);
    if (curMap && curMap.update) curMap.update(camera);   // карта: прячем далёкое
    sky.update(dt, camera);
    { // ночь: фонари, фары, свет фар на дороге
      const n = sky.night;
      if (curMap && curMap.setNight) curMap.setNight(n);
      sky.setCityGlow(curMap && curMap.city ? 1 : 0);
      cityAmb.intensity = curMap && curMap.city ? n * (IOS ? 0.42 : 0.32) : 0;
      streetLights(dt, n);
      lightFx(dt, n);
      traffic.setNight(n);
      const sh = Math.sin(veh.heading), ch = Math.cos(veh.heading);
      headSpot.intensity = n * 3.2;
      headSpot.position.set(veh.x + sh * 2.2, 0.9, veh.z + ch * 2.2); headSpot.target.position.set(veh.x + sh * 22, 0, veh.z + ch * 22);
      if (currentView) currentView.headMats.forEach((m) => { m.emissiveIntensity = 0.5 + n * 5; });
    }

    let maxSlide = 0; for (const w of veh.wheels) if (w.slide > maxSlide) maxSlide = w.slide;
    // обороты считаем по ведущим колёсам (при пробуксовке мотор раскручивается)
    const drv = tune.drive || CARS[carId].drive;
    let vW = veh.speed;
    veh.wheels.forEach((w, i) => { const front = i < 2; if (drv === 'AWD' || (drv === 'FWD') === front) vW = Math.max(vW, Math.abs(w.omega) * CARS[carId].wheelR); });
    audio.update(veh.kmh, inp.gas, maxSlide * clamp(veh.speed / 5, 0, 1), { dt, vWheel: vW });
    lastVW = vW;
    if (audio.box.grind) {   // переключили, не отпустив газ (или вниз на слишком высоких оборотах) — скрежет и рывок
      audio.grind(audio.box.grind === 2 ? 0.7 : 1); audio.thump(0.5);
      if (audio.box.grind === 1) veh.u *= 0.985;
      toast(audio.box.grind === 2 ? 'Слишком высокие обороты для пониженной!' : 'Скрежет! Отпускай газ при переключении');
    }
    updateTacho();
    if (manual && audio.box.gear !== shownGear) { shownGear = audio.box.gear; drawShifter(shownGear); }
    if (currentView && currentView.exhaust) updateExhaust(currentView.exhaust, dt);

    hudT += dt;
    if (hudT > 0.08) {
      hudT = 0;
      $('speed').firstChild.nodeValue = Math.round(veh.kmh);
      $('gear').textContent = audio.gear;
      const D = veh.drift;
      void D; $('drift').textContent = 'Дрифт: ' + DR.session + ' · рекорд ' + Math.max(getBest(), DR.session);
      $('lowwarn').style.display = Math.min(tune.rideHeight + (tune.rideF || 0), tune.rideHeight + (tune.rideR || 0)) < -0.85 ? 'block' : 'none';
      $('haz').classList.toggle('blink', hazard && hazOn);
    }
    renderer.render(scene, camera);
  }

  // ---------- кадр гаража ----------
  function garageFrame(dt) {
    const idle = { gas: 0, brake: 0, steer: 0, handbrake: 0 };
    updateDance(dt);
    acc += dt;
    while (acc >= STEP) { veh.step(STEP, idle); acc -= STEP; }
    veh.x = 0; veh.z = 0; veh.heading = 0; veh.u = veh.v = veh.r = 0;
    const gk = (keys.has('KeyX') ? 1 : 0) - (keys.has('KeyZ') ? 1 : 0);
    if (gk) { gYaw += gk * dt * 1.6; gIdle = 0; }
    gIdle += dt; if (!gDrag && gIdle > 1.5) gYaw += dt * 0.25;
    turntable.rotation.y = gYaw;
    const v = currentView;
    if (v) {
      v.root.position.set(0, 0.08, 0); v.root.rotation.set(0, 0, 0);
      v.body.position.y = veh.h; v.body.rotation.x = 0; v.body.rotation.z = 0;
      for (let i = 0; i < 4; i++) { if (i < 2) v.pivots[i].rotation.y = 0.25; }
      const blinkOn = hazard && Math.floor(clock * 2.9) % 2 === 0;
      if (hazard && blinkOn !== hazOn) audio.tick();
      hazOn = blinkOn;
      for (const m of v.turnMats) m.emissiveIntensity = hazOn ? 4.5 : 0.05;
      for (const m of v.tailMats) m.emissiveIntensity = 0.7;
    }
    tickNeon();
    if (garageRoom) garageRoom.update(dt, clock);
    audio.update(0, 0, 0, { dt, garage: true });
    if (currentView && currentView.exhaust) updateExhaust(currentView.exhaust, dt);
    if (manual) { take('ArrowUp'); take('ArrowDown'); }
    // камера: машина в кадре над панелью
    const L = (CARS[carId].length || 4.5), portrait = camera.aspect < 0.9;
    const dist = (L * 0.85 + 2.6) * (portrait ? 1.75 : 1.0) / Math.pow(garageFree, portrait ? 0.35 : 0.75);
    const k = 1 - Math.exp(-dt * 4);
    camera.position.x += (dist * 0.78 - camera.position.x) * k;
    camera.position.y += ((portrait ? 2.6 : 1.7) - camera.position.y) * k;
    camera.position.z += (dist * 0.62 - camera.position.z) * k;
    camera.lookAt(0, 0.65, 0);
    const fov = portrait ? 58 : 42;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); }
    renderer.render(garage, camera);
  }

  function syncView(dt, inp) {
    const v = currentView; if (!v) return;
    v.root.position.set(veh.x, 0, veh.z);
    v.root.rotation.y = veh.heading;
    const vis = 1.2; // небольшое преувеличение крена/клевка для наглядности
    v.body.position.y = veh.h;
    v.body.rotation.x = -veh.pitch * vis;
    v.body.rotation.z = veh.roll * vis;
    for (let i = 0; i < 4; i++) {
      if (i < 2) v.pivots[i].rotation.y = veh.steer * 1.3;  // чуть преувеличено, чтобы поворот передних колёс был виден
      v.spins[i].rotation.x += veh.wheels[i].omega * dt;
    }
    // поворотники: левый/правый (аварийка важнее); сами выключаются после поворота
    const blinking = hazard || blinkSide !== 0;
    const blinkOn = blinking && Math.floor(clock * 2.9) % 2 === 0;
    if (blinking && blinkOn !== hazOn) audio.tick();
    hazOn = blinkOn;
    for (const m of v.turnMats) { const sd = m.userData.side || 0; m.emissiveIntensity = hazOn && (hazard || sd === blinkSide || !sd) ? 4.5 : 0.05; }
    for (const g of v.turnGlows) g.visible = hazOn;
    if (blinkSide && !hazard) {
      let dh = veh.heading - blinkHead; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      if (Math.abs(dh) > 1.1 && Math.abs(veh.steer) < 0.05) blinkSide = 0;
    }
    const braking = inp.brake > 0 && veh.u > 0.8;
    for (const m of v.tailMats) m.emissiveIntensity = braking ? 4 : 0.7;
    if (v.dpsLights) dpsFlash(v.dpsLights, hazard || strobesOn || siren.mode !== 'off', clock);
    tickNeon();
  }

  function updateEffects(dt) {
    const sinH = Math.sin(veh.heading), cosH = Math.cos(veh.heading);
    const vx = veh.u * sinH + veh.v * cosH, vz = veh.u * cosH - veh.v * sinH;
    veh.wheels.forEach((w, i) => {
      addSkid(i, w);
      if (w.slide > 0.65 && veh.grounded) {
        w._acc = (w._acc || 0) + dt * (6 + 15 * w.slide);
        while (w._acc > 1) { w._acc -= 1; if (SMOKE_ON) spawnSmoke(w.worldX, w.worldZ, vx, vz, w.slide); }
      }
    });
    updateSmoke(dt);
  }

  // ---- свободная камера (ПК): WASD — лететь, Пробел/Shift — вверх/вниз, мышь — смотреть, X — быстрее ----
  let freeCam = null;
  function enterFreeCam() {
    const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    freeCam = { yaw: e.y, pitch: e.x, pos: camera.position.clone() };
    document.body.classList.add('freecam');
    if (isTouch) { toast('🎥 Джойстик — лететь, ▲▼ — высота, палец — смотреть'); return; }
    try { renderer.domElement.requestPointerLock && renderer.domElement.requestPointerLock(); } catch (_) { /* ок */ }
    toast('Свободная камера · WASD, мышь, Пробел/Shift · Ctrl — к машине');
  }
  function exitFreeCam() {
    freeCam = null; document.body.classList.remove('freecam'); fcIn.mx = fcIn.mz = fcIn.up = 0;
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (_) { /* ок */ }
    camYaw = veh.heading; orbit.yaw = 0; orbit.pitch = 0;
  }
  addEventListener('mousemove', (e) => {
    if (!freeCam) return;
    if (!document.pointerLockElement && !(e.buttons & 1)) return;   // без захвата мыши — крутим с зажатой кнопкой
    freeCam.yaw -= e.movementX * 0.0025;
    freeCam.pitch = clamp(freeCam.pitch - e.movementY * 0.0025, -1.5, 1.5);
  });
  addEventListener('mousedown', () => { if (freeCam && !document.pointerLockElement) { try { renderer.domElement.requestPointerLock(); } catch (_) { /* ок */ } } });
  // сенсорное управление свободной камерой
  const fcIn = { mx: 0, mz: 0, up: 0, fast: false, stick: null, look: null };
  {
    const st = $('fcStick'), kn = $('fcKnob');
    const setStick = (e) => {
      const r = st.getBoundingClientRect(), R = r.width / 2;
      let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R); const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      kn.style.transform = `translate(${dx}px, ${dy}px)`; fcIn.mx = dx / R; fcIn.mz = -dy / R;
    };
    st.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fcIn.stick = e.pointerId; try { st.setPointerCapture(e.pointerId); } catch (_) { /* ок */ } setStick(e); });
    st.addEventListener('pointermove', (e) => { if (e.pointerId === fcIn.stick) setStick(e); });
    const stEnd = (e) => { if (e.pointerId !== fcIn.stick) return; fcIn.stick = null; fcIn.mx = fcIn.mz = 0; kn.style.transform = ''; };
    st.addEventListener('pointerup', stEnd); st.addEventListener('pointercancel', stEnd); st.addEventListener('lostpointercapture', stEnd);
    for (const [id, v] of [['fcUp', 1], ['fcDn', -1]]) {
      const b = $(id);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fcIn.up = v; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (_) { /* ок */ } });
      const up = () => { if (fcIn.up === v) fcIn.up = 0; b.classList.remove('on'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    }
    $('fcFast').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fcIn.fast = !fcIn.fast; $('fcFast').classList.toggle('on', fcIn.fast); });
    // смотреть: палец по экрану (не по кнопкам)
    $('c').addEventListener('pointerdown', (e) => { if (!freeCam || !isTouch || fcIn.look) return; fcIn.look = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    addEventListener('pointermove', (e) => {
      const L = fcIn.look; if (!freeCam || !L || e.pointerId !== L.id) return;
      freeCam.yaw -= (e.clientX - L.x) * 0.005; freeCam.pitch = clamp(freeCam.pitch - (e.clientY - L.y) * 0.005, -1.5, 1.5); L.x = e.clientX; L.y = e.clientY;
    });
    const lookEnd = (e) => { if (fcIn.look && e.pointerId === fcIn.look.id) fcIn.look = null; };
    addEventListener('pointerup', lookEnd); addEventListener('pointercancel', lookEnd);
  }
  function updateFreeCam(dt) {
    const f = freeCam, sp = (keys.has('KeyX') || fcIn.fast ? 60 : 18) * dt;
    const fx = -Math.sin(f.yaw) * Math.cos(f.pitch), fy = Math.sin(f.pitch), fz = -Math.cos(f.yaw) * Math.cos(f.pitch);
    const rx = Math.cos(f.yaw), rz = -Math.sin(f.yaw);
    const mv = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const st = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const up = (keys.has('Space') ? 1 : 0) - (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0) + fcIn.up;
    const mvT = mv + fcIn.mz, stT = st + fcIn.mx;
    f.pos.x += (fx * mvT + rx * stT) * sp; f.pos.y += (fy * mvT + up) * sp; f.pos.z += (fz * mvT + rz * stT) * sp;
    f.pos.y = clamp(f.pos.y, 0.4, 300);
    camera.position.copy(f.pos);
    camera.rotation.set(f.pitch, f.yaw, 0, 'YXZ');
    sky.sunOffset(sun.position).add(sun.target.position.set(veh.x, 0, veh.z)); sun.target.position.set(veh.x, 0, veh.z);
  }
  function updateCamera(dt) {
    camYaw += angDiff(veh.heading, camYaw) * Math.min(1, dt * 5.5);
    const portrait = camera.aspect < 0.9;

    const mode = [{ d: 5.6, h: 2.15 }, { d: 9, h: 3.7 }, { d: 7, h: 17 }][camMode];
    const z = camMode === 2 ? 1 : camZoom;
    const dist = mode.d * (portrait ? 1.05 : 1) * z, h = mode.h * (0.55 + 0.45 * z);   // без отъезда камеры от скорости
    const kRot = manual ? 0 : (keys.has('KeyX') ? 1 : 0) - (keys.has('KeyZ') ? 1 : 0);
    if (kRot) { orbit.yaw -= kRot * dt * 2.2; orbit.idle = 0; }
    if (orbit.id === null && !kRot) {
      orbit.idle += dt;
      if (orbit.idle > 2) { const f = Math.exp(-dt * 3); orbit.yaw *= f; orbit.pitch *= f; }
    }
    const az = camYaw + orbit.yaw;
    const tx = veh.x - Math.sin(az) * dist, tz = veh.z - Math.cos(az) * dist;
    const k = 1 - Math.exp(-dt * 8);
    const hh = Math.max(0.7, h + orbit.pitch * dist * 0.9);
    camera.position.x += (tx - camera.position.x) * k;
    camera.position.y += (hh - camera.position.y) * k;
    camera.position.z += (tz - camera.position.z) * k;
    const look = (camMode === 2 ? 0 : 3) * Math.max(0, Math.cos(clamp(orbit.yaw, -1.5, 1.5)));
    camera.lookAt(veh.x + Math.sin(camYaw) * look, 1.0 + veh.h, veh.z + Math.cos(camYaw) * look);
    const fov = portrait ? 74 : 62;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); }
    sky.sunOffset(sun.position).add(sun.target.position.set(veh.x, 0, veh.z));
    sun.target.position.set(veh.x, 0, veh.z);
  }

  selectCar(carId);
  refreshUI();
  setCtlMode(ctlMode);
  {
    const rows = document.querySelectorAll('.transModes');
    rows.forEach((row) => {
      [['auto', 'Автомат'], ['manual', 'Механика (6 ступ.)']].forEach(([id, name]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.trans = id; b.textContent = name; row.appendChild(b); });
      row.addEventListener('click', (e) => { const b = e.target.closest('[data-trans]'); if (b) setTrans(b.dataset.trans); });
    });
    setTrans(manual ? 'manual' : 'auto');
  }
  {
    const tr = $('trafModes'), dp = $('dpsModes');
    [[0, 'Выкл'], [1, 'Мало'], [2, 'Много']].forEach(([v, n]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.tr = v; b.textContent = n; tr.appendChild(b); });
    [['1', 'Есть'], ['0', 'Нет']].forEach(([v, n]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.dps = v; b.textContent = n; dp.appendChild(b); });
    const pd = $('pedModes');
    [[0, 'Выкл'], [1, 'Мало'], [2, 'Много']].forEach(([v, n]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.pd = v; b.textContent = n; pd.appendChild(b); });
    pd.addEventListener('click', (e) => { const b = e.target.closest('[data-pd]'); if (b) { pedLevel = +b.dataset.pd; applyTraffic(); } });
    tr.addEventListener('click', (e) => { const b = e.target.closest('[data-tr]'); if (b) { trafLevel = +b.dataset.tr; applyTraffic(); } });
    dp.addEventListener('click', (e) => { const b = e.target.closest('[data-dps]'); if (b) { dpsOn = b.dataset.dps === '1'; traffic.clear(); applyTraffic(); } });
    applyTraffic();
  }
  {
    const row = $('skyModes');
    SKY_MODES.forEach(([id, name]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.sky = id; b.textContent = name; row.appendChild(b); });
    row.addEventListener('click', (e) => { const b = e.target.closest('[data-sky]'); if (b) setSky(b.dataset.sky); });
    setSky(skyMode, true);
  }
  applyLayout();
  applyQuality(); applyVolume();
  enterGarage();
  refreshGarage();
  requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
  // самый первый запуск: сразу в игру и вопрос про управление
  {
    let seen = true; try { seen = localStorage.getItem('onboarded') === '1'; } catch (_) { /* ок */ }
    const done = () => { $('ctlAsk').classList.remove('show'); try { localStorage.setItem('onboarded', '1'); } catch (_) { /* ок */ } };
    $('caKeep').addEventListener('click', done);
    $('caEdit').addEventListener('click', () => { done(); editControls(true); });
    if (!seen && isTouch) { ctlLayout = {}; saveLayout(); applyLayout(); }   // новая раскладка: старые перестановки сбрасываем один раз
    window.__runOnboard = () => { if (!seen && isTouch) setTimeout(() => { if (mode === 'garage') { gmode = 'free'; startDrive(); } $('ctlAsk').classList.add('show'); }, 300); };
  }
  // ---------------- загрузочный экран: машины грузятся заранее, пока идут картинка, советы и музыка ----------------
  {
    const TIPS = [['ПНЕВМА', 'Пневма регулируется: опускай зад, перед или всю машину'], ['КНОПКИ', 'Стрелка ‹ у правого края — там спрятаны редкие кнопки'],
      ['ШАШКИ', 'Проходи машины впритирку — комбо до ×10, на встречке очки ×2'], ['ПОГОДА', 'Включи снег: Настройки → Мир → Погода'],
      ['АРЕНА', 'Дрифтуй на Ахмат-Арене — трибуны встанут и захлопают'], ['ПАУЗА', 'Кнопка «Назад» на телефоне ставит игру на паузу'],
      ['КОРТЕЖ', 'Свадебный кортеж: держись за машиной невесты'], ['РУЛЬ', 'Руль крутится на один оборот в каждую сторону — остроту можно настроить'],
      ['ПРЕДЛОЖКА', 'Идеи и баги пиши в Telegram: @' + TG_BOT], ['РУЧНИК', 'Без ручника машина цепко идёт в поворот, занос — с ручника']];
    let ti = Math.floor(Math.random() * TIPS.length); const tipEl = $('ldTip');
    const nextTip = () => { tipEl.classList.remove('on'); setTimeout(() => { const [h, t] = TIPS[ti++ % TIPS.length]; tipEl.innerHTML = '<i>' + h + '</i>' + t; tipEl.classList.add('on'); }, 850); };
    nextTip(); const tipTimer = setInterval(nextTip, 4500);
    // скриншоты на фоне сменяются плавно
    const slides = [...document.querySelectorAll('#loading .ldBg')];
    for (let i = slides.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [slides[i], slides[j]] = [slides[j], slides[i]]; }   // порядок — случайный каждый запуск
    let si = 0; if (slides[0]) slides[0].classList.add('on');
    const slideTimer = setInterval(() => { if (slides.length < 2) return; slides[si].classList.remove('on'); si = (si + 1) % slides.length; slides[si].classList.add('on'); }, 3800);
    try { startAudio(); } catch (_) { /* в браузере звук включится с первого касания */ }
    const ids = CAR_ORDER.filter((id) => CARS[id].model), total = ids.length + 1; let done = 0, finished = false;
    const prog = (what) => { const k = Math.min(1, done / total); $('ldFill').style.width = Math.round(k * 100) + '%'; $('ldPct').textContent = Math.round(k * 100) + '%'; if (what) $('ldWhat').textContent = what; };
    // приветственные коины: подарок бета-тестеру (один раз) и бонус за вход каждый день
    const econWelcome = () => {
      const g = wallet.betaGift(), d = wallet.dailyLogin();
      if (g) setTimeout(() => toast('🎁 Подарок бета-тестеру: +' + fmtC(g)), 600);
      if (d) setTimeout(() => toast('📅 Бонус за вход' + (wallet.streak > 1 ? ' (' + wallet.streak + ' дн. подряд)' : '') + ': +' + fmtC(d)), g ? 3600 : 600);
    };
    // новость (постер обновления): один раз на устройстве и только первые дни после выхода
    const showNews = (then) => {
      let seen = false; try { seen = localStorage.getItem('news_beta2') === '1'; } catch (_) { /* ок */ }
      if (seen || Date.now() > Date.parse('2026-12-07T00:00:00+03:00')) { then(); return; }
      const fit = () => { const k = Math.min(innerWidth * 0.94 / 1080, (innerHeight - 70) * 0.96 / 1620); $('newsPoster').style.transform = 'scale(' + k + ')'; $('newsWrap').style.width = 1080 * k + 'px'; $('newsWrap').style.height = 1620 * k + 'px'; };
      fit(); addEventListener('resize', fit); $('news').classList.add('show');
      $('newsX').addEventListener('click', () => { $('news').classList.remove('show'); removeEventListener('resize', fit); try { localStorage.setItem('news_beta2', '1'); } catch (_) { /* ок */ } then(); }, { once: true });
    };
    const finish = () => {
      if (finished) return; finished = true; clearInterval(tipTimer); clearInterval(slideTimer); done = total; prog('Готово');
      setTimeout(() => { $('loading').classList.add('done'); setTimeout(() => { $('loading').style.display = 'none'; }, 700); showNews(() => { econWelcome(); if (window.__runOnboard) window.__runOnboard(); }); }, 350);
    };
    (async () => {
      const ok = await (gltfReady || Promise.resolve(false));
      // деревья первыми: файл маленький, а без него карта собирается со старыми деревьями
      if (ok) { prog('Сажаем деревья'); try { await loadForest(renderer); } catch (_) { /* ок — подгрузятся позже */ } }
      if (ok) for (const id of ids) { if (finished) return; prog('Загружаем машину: ' + (CARS[id].name || id)); try { await loadModel(id); } catch (_) { /* пропустим */ } done++; prog(); }
      prog('Загружаем город и трафик'); try { await traffic._load(); } catch (_) { /* ок */ } done++;
      // карта, на которой играли в прошлый раз, строится сейчас — старт будет без рывков
      if (!finished) {
        const id = effMap(); const base = done / total;
        const fill = (k, what) => { const v = Math.min(1, base + (1 - base) * k); $('ldFill').style.width = Math.round(v * 100) + '%'; $('ldPct').textContent = Math.round(v * 100) + '%'; if (what) $('ldWhat').textContent = what; };
        try { if (id !== 'yard') await prepareMap(id, (k, w) => fill(k * 0.9, w)); } catch (e) { console.error(e); }
        // гараж и машина: шейдеры заранее
        fill(0.95, 'Прогреваем гараж'); try { renderer.compile(garage, camera); ENGINE.uploadTextures(renderer, garage); renderer.render(garage, camera); } catch (_) { /* ок */ }
        await ENGINE.nextTick();
      }
      finish();
    })();
    setTimeout(finish, 60000);   // подстраховка: не держим экран загрузки дольше минуты
  }
})();

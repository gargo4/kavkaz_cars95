import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Vehicle } from './vehicle.js';
import { CARS, CAR_ORDER, DEFAULT_TUNE, PRESETS } from './config.js';
import { Input } from './input.js';
import { AudioFX } from './audio.js';

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');

// ============================================================ СЦЕНА
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 2 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);

// небо-градиент
{
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#4f86c9'); gr.addColorStop(0.55, '#a9c6e3'); gr.addColorStop(1, '#e9dcc6');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  scene.background = tex;
}
scene.fog = new THREE.Fog(0xcfd9e3, 90, 520);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x4a4338, 0.55));
const sun = new THREE.DirectionalLight(0xfff0d6, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 160 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

// ---------- земля ----------
function asphaltTexture() {
  const s = 512, cv = document.createElement('canvas'); cv.width = cv.height = s;
  const g = cv.getContext('2d');
  g.fillStyle = '#3a3c40'; g.fillRect(0, 0, s, s);
  const img = g.getImageData(0, 0, s, s);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 36;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 60; i++) { // трещины/пятна
    g.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.1})`;
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath(); let x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 60; y += (Math.random() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(260, 260);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1300, 1300),
  new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.92, metalness: 0 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
scene.add(ground);

// разметка: круги для дрифта, парковочные линии
const paintMat = new THREE.MeshBasicMaterial({ color: 0xe9e9e4, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
function ring(r, w) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r - w / 2, r + w / 2, 128), paintMat);
  m.rotation.x = -Math.PI / 2; m.position.y = 0.01; scene.add(m);
}
ring(22, 0.3); ring(40, 0.3);
for (let i = -6; i <= 6; i++) {
  const l = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 5.2), paintMat);
  l.rotation.x = -Math.PI / 2; l.position.set(-75 + i * 2.7, 0.01, 55); scene.add(l);
}

// двор: дома по кругу, конусы, бетонные блоки
{
  const palette = [0xcdbfa8, 0xb9b2a5, 0xa8a49c, 0xc9b79a, 0x9aa1a8];
  const hMat = palette.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }));
  const winMat = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.3, metalness: 0.4 });
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rnd() * 0.1, r = 135 + rnd() * 70;
    const w = 18 + rnd() * 22, h = 10 + rnd() * 30, d = 14 + rnd() * 12;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hMat[i % hMat.length]);
    b.position.set(Math.sin(a) * r, h / 2, Math.cos(a) * r); b.rotation.y = a; b.castShadow = b.receiveShadow = true;
    scene.add(b);
    const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h * 0.6, 0.3), winMat);
    win.position.set(0, h * 0.05, d / 2 + 0.05); b.add(win);
  }
  const coneG = new THREE.CylinderGeometry(0.05, 0.28, 0.7, 14);
  const coneM = new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.6 });
  for (let i = 0; i < 14; i++) {
    const c = new THREE.Mesh(coneG, coneM);
    c.position.set((i % 2 ? 3.2 : -3.2), 0.35, 30 + i * 9 - 60); c.position.x += 60;
    c.castShadow = true; scene.add(c);
  }
  const blk = new THREE.MeshStandardMaterial({ color: 0x8b8b88, roughness: 0.9 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const b = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.8, 0.8, 2, 0.05), blk);
    b.position.set(Math.sin(a) * 70, 0.4, Math.cos(a) * 70); b.rotation.y = a + Math.PI / 2;
    b.castShadow = b.receiveShadow = true; scene.add(b);
  }
}

// ============================================================ МАШИНА (процедурная заготовка)
const wheelGeo = {};
function buildCarView(cfg) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const turnMats = [], tailMats = [], headMats = [];

  const L = cfg.length, W = cfg.width, H = cfg.height, R = cfg.wheelR;
  const paint = new THREE.MeshPhysicalMaterial({ color: cfg.color, metalness: 0.65, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a1118, metalness: 0.2, roughness: 0.06, envMapIntensity: 1.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.7 });

  const clr = R * 0.75;
  const lowH = H * 0.4;
  const lower = new THREE.Mesh(new RoundedBoxGeometry(W, lowH, L, 4, 0.12), paint);
  lower.position.set(0, clr + lowH / 2, 0);
  const cabH = H * 0.34;
  const cabL = L * (H > 1.7 ? 0.78 : 0.5);
  const cab = new THREE.Mesh(new RoundedBoxGeometry(W * 0.9, cabH, cabL, 4, 0.1), glass);
  cab.position.set(0, clr + lowH + cabH / 2 - 0.04, H > 1.7 ? -0.15 : -L * 0.06);
  const roof = new THREE.Mesh(new RoundedBoxGeometry(W * 0.86, 0.06, cabL * 0.92, 2, 0.03), paint);
  roof.position.set(0, cab.position.y + cabH / 2 - 0.01, cab.position.z);
  const bmpF = new THREE.Mesh(new RoundedBoxGeometry(W * 0.96, lowH * 0.35, 0.25, 2, 0.05), dark);
  bmpF.position.set(0, clr + lowH * 0.22, L / 2 - 0.05);
  const bmpR = bmpF.clone(); bmpR.position.z = -L / 2 + 0.05;
  body.add(lower, cab, roof, bmpF, bmpR);

  const lightBox = (mat, x, y, z, w, h, d) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); body.add(m); return m;
  };
  const ly = clr + lowH * 0.68;
  const head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 1.4 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xff1000, emissiveIntensity: 0.7 });
  const turn = new THREE.MeshStandardMaterial({ color: 0x6b3b00, emissive: 0xff8c00, emissiveIntensity: 0.05 });
  headMats.push(head); tailMats.push(tail); turnMats.push(turn);
  for (const s of [-1, 1]) {
    lightBox(head, s * W * 0.34, ly, L / 2 + 0.01, W * 0.2, 0.1, 0.05);
    lightBox(turn, s * W * 0.46, ly, L / 2 + 0.01, W * 0.08, 0.1, 0.05);
    lightBox(tail, s * W * 0.34, ly, -L / 2 - 0.01, W * 0.22, 0.1, 0.05);
    lightBox(turn, s * W * 0.46, ly, -L / 2 - 0.01, W * 0.08, 0.1, 0.05);
  }

  // колёса: pivot (поворот руля) → spin (вращение) → меши
  const tireM = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.85 });
  const rimM = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.9, roughness: 0.25 });
  const pivots = [], spins = [];
  const t2 = cfg.track / 2;
  const pos = [[t2, cfg.a], [-t2, cfg.a], [t2, -cfg.b], [-t2, -cfg.b]];
  pos.forEach(([x, z], i) => {
    const pivot = new THREE.Group(); pivot.position.set(x, R, z);
    const spin = new THREE.Group(); pivot.add(spin);
    const tw = 0.24;
    const key = R.toFixed(3);
    wheelGeo[key] ??= {
      tire: new THREE.CylinderGeometry(R, R, tw, 28).rotateZ(Math.PI / 2),
      rim: new THREE.CylinderGeometry(R * 0.62, R * 0.62, tw + 0.02, 18).rotateZ(Math.PI / 2),
      spoke: new THREE.BoxGeometry(tw + 0.03, R * 0.12, R * 1.15),
    };
    const g = wheelGeo[key];
    spin.add(new THREE.Mesh(g.tire, tireM), new THREE.Mesh(g.rim, rimM));
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(g.spoke, dark); sp.rotation.x = (k * Math.PI) / 3; spin.add(sp); }
    spin.children.forEach((m) => { m.castShadow = true; });
    root.add(pivot); pivots.push(pivot); spins.push(spin);
  });
  body.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { root, body, pivots, spins, turnMats, tailMats, headMats, custom: false };
}

// Подмена процедурной модели на .glb из assets/cars/<id>.glb (если файл есть).
// Требования к модели — в README.md.
const gltfLoader = new GLTFLoader();
function trySwapModel(view, id) {
  gltfLoader.load(`../assets/cars/${id}.glb`, (gltf) => {
    if (view !== currentView) return;
    const sc = gltf.scene;
    const names = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'];
    const found = names.map((n) => sc.getObjectByName(n));
    if (found.some((f) => !f)) { console.warn(`[${id}.glb] нет узлов wheel_FL/FR/RL/RR — оставляю заготовку`); return; }
    sc.updateMatrixWorld(true);
    const wp = found.map((n) => n.getWorldPosition(new THREE.Vector3()));
    view.body.clear();
    view.spins.forEach((s) => s.clear());
    found.forEach((n, i) => {
      n.parent.remove(n); n.position.set(0, 0, 0);
      view.spins[i].add(n);
      view.pivots[i].position.copy(wp[i]);
    });
    view.turnMats.length = view.tailMats.length = view.headMats.length = 0;
    sc.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      const n = o.name.toLowerCase();
      const tag = n.startsWith('light_turn') ? view.turnMats : n.startsWith('light_brake') ? view.tailMats : n.startsWith('light_head') ? view.headMats : null;
      if (tag) {
        o.material = o.material.clone();
        o.material.emissive = new THREE.Color(tag === view.turnMats ? 0xff8c00 : tag === view.tailMats ? 0xff1000 : 0xfff2cc);
        tag.push(o.material);
      }
    });
    view.body.add(sc);
    view.custom = true;
  }, undefined, () => { /* файла нет — это нормально */ });
}

// ============================================================ ИГРОВОЕ СОСТОЯНИЕ
const tune = { ...DEFAULT_TUNE };
let carId = 'camry';
const veh = new Vehicle(CARS[carId], tune);
let currentView = null;
let hazard = false, hazOn = false;

function selectCar(id) {
  carId = id;
  veh.setCar(CARS[id]);
  if (currentView) scene.remove(currentView.root);
  currentView = buildCarView(CARS[id]);
  scene.add(currentView.root);
  trySwapModel(currentView, id);
  document.querySelectorAll('#cars .chip').forEach((b) => b.classList.toggle('sel', b.dataset.id === id));
  $('carname').textContent = CARS[id].name;
  refreshUI();
}

// ---------- эффекты: дым и следы ----------
const smokeTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const SMOKE_N = 90;
const smoke = [];
for (let i = 0; i < SMOKE_N; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0, color: 0xdfe3e8 }));
  s.visible = false; scene.add(s);
  smoke.push({ s, age: 1, life: 1, vx: 0, vy: 0, vz: 0, size: 1 });
}
let smokeIdx = 0;
function spawnSmoke(x, z, vx, vz, strength) {
  const p = smoke[smokeIdx++ % SMOKE_N];
  p.age = 0; p.life = 0.9 + Math.random() * 0.7; p.size = 0.9 + strength * 0.8;
  p.vx = vx * 0.25 + (Math.random() - 0.5) * 0.8; p.vz = vz * 0.25 + (Math.random() - 0.5) * 0.8; p.vy = 0.5 + Math.random() * 0.8;
  p.s.position.set(x, 0.25, z); p.s.visible = true; p.s.material.opacity = 0.5 * strength;
  p.s.userData.o = 0.45 * strength;
}
function updateSmoke(dt) {
  for (const p of smoke) {
    if (!p.s.visible) continue;
    p.age += dt;
    if (p.age >= p.life) { p.s.visible = false; continue; }
    const k = p.age / p.life;
    p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
    p.s.scale.setScalar(p.size * (1 + k * 3.2));
    p.s.material.opacity = (p.s.userData.o || 0.4) * (1 - k);
  }
}

const SKID_N = 2200;
const skidMesh = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(0.22, 1).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  SKID_N);
skidMesh.frustumCulled = false; skidMesh.count = 0; scene.add(skidMesh);
let skidIdx = 0, skidCount = 0;
const lastSkid = [null, null, null, null];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
function addSkid(i, w) {
  const prev = lastSkid[i];
  if (w.slide < 0.45 || !veh.grounded) { lastSkid[i] = null; return; }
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

// ============================================================ ВВОД, ЗВУК, UI
const input = new Input();
const audio = new AudioFX();
let audioStarted = false;
const startAudio = () => { if (!audioStarted) { audio.start(); audioStarted = true; } };
addEventListener('pointerdown', startAudio); addEventListener('keydown', startAudio);

// выбор машины
CAR_ORDER.forEach((id, i) => {
  const b = document.createElement('button'); b.className = 'chip'; b.dataset.id = id;
  b.textContent = `${i + 1} ${CARS[id].name}`;
  b.addEventListener('click', () => selectCar(id));
  $('cars').appendChild(b);
});

// тюнинг
const SLIDERS = [
  ['rideHeight', 'Высота кузова', -1, 1, 0.01],
  ['springF', 'Пружины перед', 0.4, 2.2, 0.01],
  ['springR', 'Пружины зад', 0.4, 2.2, 0.01],
  ['damper', 'Амортизаторы', 0.3, 2.5, 0.01],
  ['arb', 'Стабилизаторы', 0, 3, 0.01],
  ['gripF', 'Сцепление перед', 0.5, 1.4, 0.01],
  ['gripR', 'Сцепление зад', 0.5, 1.4, 0.01],
  ['assist', 'Помощь в заносе (0 = без)', 0, 1.2, 0.01],
  ['lock', 'Выворот колёс', 0.8, 1.8, 0.01],
  ['power', 'Мощность', 0.4, 2.5, 0.01],
  ['hbMu', 'Ручник (блок. колёс)', 0.2, 1.2, 0.01],
];
const sliderEls = {};
SLIDERS.forEach(([key, label, min, max, step]) => {
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = `<label><span>${label}</span><output></output></label><input type="range" min="${min}" max="${max}" step="${step}">`;
  const inp = row.querySelector('input'), out = row.querySelector('output');
  inp.addEventListener('input', () => { tune[key] = parseFloat(inp.value); out.textContent = tune[key].toFixed(2); });
  inp.addEventListener('change', () => inp.blur());
  sliderEls[key] = { inp, out };
  $('sliders').appendChild(row);
});
Object.keys(PRESETS).forEach((name) => {
  const b = document.createElement('button'); b.className = 'chip'; b.textContent = name;
  b.addEventListener('click', () => { Object.assign(tune, DEFAULT_TUNE, PRESETS[name]); refreshUI(); });
  $('presets').appendChild(b);
});
$('drive').addEventListener('change', (e) => { tune.drive = e.target.value || null; e.target.blur(); refreshUI(); });
$('tunebtn').addEventListener('click', () => $('tune').classList.toggle('open'));
function refreshUI() {
  for (const [key, { inp, out }] of Object.entries(sliderEls)) { inp.value = tune[key]; out.textContent = tune[key].toFixed(2); }
  $('drive').value = tune.drive || '';
  $('drv').textContent = tune.drive || CARS[carId].drive;
}

// ============================================================ ЦИКЛ
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const STEP = 1 / 240;
let acc = 0, last = performance.now(), clock = 0;
let camYaw = 0;
camera.position.set(0, 4, -8);
let hudT = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1); last = now; clock += dt;

  // разовые команды
  CAR_ORDER.forEach((id, i) => { if (input.take('Digit' + (i + 1))) selectCar(id); });
  if (input.take('KeyH') || input.take('act:hazard')) { hazard = !hazard; if (!hazard) { hazOn = false; } audio.tick(); }
  if (input.take('KeyT')) $('tune').classList.toggle('open');
  if (input.take('KeyR') || input.take('act:reset')) { veh.reset(0, 0, 0); skidCount = 0; skidMesh.count = 0; }
  const inp = input.get();
  if (input.take('KeyF') || input.take('act:hop')) veh.hop(-inp.steer * 0.6);
  if (inp.rideUp) { tune.rideHeight = clamp(tune.rideHeight + dt * 1.1, -1, 1); sliderEls.rideHeight.inp.value = tune.rideHeight; sliderEls.rideHeight.out.textContent = tune.rideHeight.toFixed(2); }
  if (inp.rideDown) { tune.rideHeight = clamp(tune.rideHeight - dt * 1.1, -1, 1); sliderEls.rideHeight.inp.value = tune.rideHeight; sliderEls.rideHeight.out.textContent = tune.rideHeight.toFixed(2); }

  // физика с фиксированным шагом
  acc += dt;
  while (acc >= STEP) { veh.step(STEP, inp); acc -= STEP; }
  if (Math.hypot(veh.x, veh.z) > 600) veh.reset(0, 0, 0);

  syncView(dt);
  updateEffects(dt);
  updateCamera(dt);

  // звук
  const maxSlide = Math.max(...veh.wheels.map((w) => w.slide));
  audio.update(veh.kmh, Math.max(0, inp.throttle), maxSlide * clamp(veh.speed / 5, 0, 1));

  // HUD (раз в ~80 мс)
  hudT += dt;
  if (hudT > 0.08) {
    hudT = 0;
    $('speed').firstChild.nodeValue = Math.round(veh.kmh);
    $('gear').textContent = audio.gear;
    const D = veh.drift;
    $('drift').textContent = D.active ? `Дрифт: ${Math.round(D.current)}  ×${(1 + D.time * 0.3).toFixed(1)}` : `Дрифт: ${D.total}` + (D.last ? `  (+${D.last})` : '');
    $('lowwarn').style.display = tune.rideHeight < -0.85 ? 'block' : 'none';
    $('haz').classList.toggle('blink', hazard && hazOn);
  }

  renderer.render(scene, camera);
}

function syncView(dt) {
  const v = currentView; if (!v) return;
  const c = veh.cfg;
  v.root.position.set(veh.x, 0, veh.z);
  v.root.rotation.y = veh.heading;
  const vis = 2.2; // преувеличение крена/клевка для наглядности
  v.body.position.y = veh.h;
  v.body.rotation.x = -veh.pitch * vis;
  v.body.rotation.z = veh.roll * vis;
  for (let i = 0; i < 4; i++) {
    if (i < 2) v.pivots[i].rotation.y = veh.steer;
    v.spins[i].rotation.x += (veh.wheels[i].omega / 1) * dt;
  }
  void c;

  // огни
  const blinkOn = hazard && Math.floor(clock * 2.9) % 2 === 0;
  if (hazard && blinkOn !== hazOn) audio.tick();
  hazOn = blinkOn;
  v.turnMats.forEach((m) => { m.emissiveIntensity = hazOn ? 6 : 0.05; });
  const braking = input.get().throttle < 0 && veh.u > 0.8;
  v.tailMats.forEach((m) => { m.emissiveIntensity = braking ? 4 : 0.7; });
}

function updateEffects(dt) {
  const sinH = Math.sin(veh.heading), cosH = Math.cos(veh.heading);
  const vx = veh.u * sinH + veh.v * cosH, vz = veh.u * cosH - veh.v * sinH;
  veh.wheels.forEach((w, i) => {
    addSkid(i, w);
    if (w.slide > 0.5 && veh.grounded) {
      w._acc = (w._acc || 0) + dt * (18 + 40 * w.slide);
      while (w._acc > 1) { w._acc -= 1; spawnSmoke(w.worldX, w.worldZ, vx, vz, w.slide); }
    }
  });
  updateSmoke(dt);
}

function updateCamera(dt) {
  camYaw += angDiff(veh.heading, camYaw) * Math.min(1, dt * 3.2);
  const dist = 7.4 + veh.speed * 0.035, h = 2.7 + veh.speed * 0.01;
  const tx = veh.x - Math.sin(camYaw) * dist, tz = veh.z - Math.cos(camYaw) * dist;
  const k = 1 - Math.exp(-dt * 8);
  camera.position.x += (tx - camera.position.x) * k;
  camera.position.y += (h - camera.position.y) * k;
  camera.position.z += (tz - camera.position.z) * k;
  camera.lookAt(veh.x + Math.sin(camYaw) * 3, 1.0 + veh.h, veh.z + Math.cos(camYaw) * 3);
  const fov = 62 + clamp(veh.speed * 0.28, 0, 16);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); }

  sun.position.set(veh.x + 35, 70, veh.z + 22);
  sun.target.position.set(veh.x, 0, veh.z);
}

// старт
selectCar(carId);
refreshUI();
{
  const hint = $('hint-load');
  $('loadmsg').textContent = isTouch ? 'Кнопки на экране, звук включится после касания' : 'WASD + пробел. Подробности — в подсказке слева внизу';
  const b = $('startbtn'); b.style.display = 'inline-block';
  b.addEventListener('click', () => { hint.classList.add('hide'); startAudio(); });
}
requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });

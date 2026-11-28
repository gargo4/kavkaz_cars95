// ===================================================== Отстрелы: огонь из выхлопа
// Без моделей: два скрещенных светящихся «языка» на каждый патрубок (видно с любой стороны),
// вспышка-ореол у среза трубы и оранжевый свет, который на долю секунды подсвечивает бампер и асфальт.

let _flameTex = null;
function flameTex() {
  if (_flameTex) return _flameTex;
  const W = 64, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);                                   // 0 — срез трубы, 1 — кончик языка
    const half = 0.16 + 0.34 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.62);   // язык расширяется
    for (let x = 0; x < W; x++) {
      const u = Math.abs(x / (W - 1) - 0.5) / half;          // 0 — ось, 1 — край
      if (u >= 1) continue;
      const edge = Math.pow(1 - u * u, 1.6);
      const fade = Math.pow(1 - v, 1.3) * Math.min(1, v * 14 + 0.25);
      const a = edge * fade;
      const core = Math.max(0, 1 - v * 3.2) * Math.max(0, 1 - u * 1.8);   // голубовато-белое ядро у трубы
      // цвет: ядро белое с голубым → жёлто-оранжевый → красно-оранжевый к кончику
      let r = 255, gg = 200 - 150 * v, b = 60 - 50 * v;
      r = r * (1 - core) + 225 * core; gg = gg * (1 - core) + 235 * core; b = b * (1 - core) + 255 * core;
      const i = (y * W + x) * 4;
      img.data[i] = r; img.data[i + 1] = Math.max(0, gg); img.data[i + 2] = Math.max(0, b); img.data[i + 3] = Math.min(255, a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  _flameTex = new THREE.CanvasTexture(cv); return _flameTex;
}

// точки выхлопа для машин без заданных в конфиге: два патрубка под задним бампером
function defaultExhaust(cfg) {
  const z = -cfg.length / 2 - 0.02, y = cfg.wheelR * 0.75;
  return [[0.42, y, z, 0, 0, -1], [-0.42, y, z, 0, 0, -1]];
}

function buildExhaust(spots, withLight) {
  const g = new THREE.Group(); const tips = [];
  const geo = new THREE.PlaneGeometry(0.2, 1, 1, 1); geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2);   // язык вдоль +Z, основание в 0
  for (const s of spots) {
    const unit = new THREE.Group();
    unit.position.set(s[0], s[1], s[2]);
    unit.lookAt(s[0] + s[3], s[1] + s[4], s[2] + s[5]);
    const mat = new THREE.MeshBasicMaterial({ map: flameTex(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const flame = new THREE.Group();
    const p1 = new THREE.Mesh(geo, mat), p2 = new THREE.Mesh(geo, mat); p2.rotation.z = Math.PI / 2;
    flame.add(p1, p2); flame.visible = false; unit.add(flame);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: strobeGlowTex(), color: 0xff8a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    glow.scale.set(0.5, 0.5, 1); glow.position.z = 0.05; unit.add(glow);
    g.add(unit);
    tips.push({ flame, mat, glow, t: 9, life: 0, len: 0.4, s: 0 });
  }
  let light = null;
  if (withLight && spots.length) {
    const c = spots.reduce((a, s) => [a[0] + s[0] + s[3] * 0.35, a[1] + s[1] + 0.1, a[2] + s[2] + s[5] * 0.35], [0, 0, 0]).map((v) => v / spots.length);
    light = new THREE.PointLight(0xff7a1e, 0, 7, 2); light.position.set(c[0], c[1], c[2]); g.add(light);
  }
  return { group: g, tips, light };
}

// хлопок: все патрубки сразу, у каждого своя длина и мерцание
function fireExhaust(ex, s) {
  for (const tp of ex.tips) {
    tp.t = 0; tp.s = s * (0.75 + Math.random() * 0.4);
    tp.life = 0.07 + 0.07 * s + Math.random() * 0.03;
    tp.len = (0.28 + 0.4 * s) * (0.8 + Math.random() * 0.45);
  }
}

function updateExhaust(ex, dt) {
  let lightLv = 0;
  for (const tp of ex.tips) {
    tp.t += dt;
    const k = tp.t / tp.life;
    if (k >= 1) { tp.flame.visible = false; tp.glow.material.opacity = 0; continue; }
    const fl = 0.7 + 0.3 * Math.random();                  // мерцание пламени
    const a = Math.pow(1 - k, 1.4) * fl * tp.s;
    tp.flame.visible = true;
    tp.flame.scale.set(0.7 + 0.8 * k, 0.7 + 0.8 * k, tp.len * (0.55 + 0.7 * Math.min(1, k * 3)));
    tp.flame.rotation.z = Math.random() * Math.PI;          // язык «крутится», не выглядит плоской картинкой
    tp.mat.opacity = Math.min(1, a * 1.4);
    tp.glow.material.opacity = Math.min(1, a * 1.2);
    tp.glow.scale.setScalar(0.35 + 0.45 * tp.s * (1 - k * 0.5));
    lightLv = Math.max(lightLv, a);
  }
  if (ex.light) ex.light.intensity = lightLv * 9;
}

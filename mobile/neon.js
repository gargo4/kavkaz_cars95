// ===================================================== Неон под машиной
// Пятно света на асфальте (аддитивная плашка) + светящиеся трубки под порогами + одна лампа снизу,
// чтобы подсвечивало колёса и низ кузова. Режимы: горит / дышит / перелив / мигает / полиция.

const NEON_COLORS = [['#00ff88', 'Зелёный'], ['#1e6bff', 'Синий'], ['#ff1e3c', 'Красный'], ['#a23cff', 'Фиолетовый'],
  ['#ff2fd0', 'Розовый'], ['#00e5ff', 'Бирюзовый'], ['#ffffff', 'Белый'], ['#ffb000', 'Жёлтый']];
const NEON_MODES = ['Горит', 'Дышит', 'Перелив', 'Мигает', 'Полиция'];

let neonTexCache = null;
function neonTex() {
  if (neonTexCache) return neonTexCache;
  const W = 128, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), img = g.createImageData(W, H);
  // яркость: максимум по контуру машины, мягко гаснет наружу, внутри — ровная подсветка асфальта
  const bx = 0.30, bz = 0.36;           // полуразмеры «пятна машины» в долях плашки
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.abs((x + 0.5) / W - 0.5), v = Math.abs((y + 0.5) / H - 0.5);
    const dx = Math.max(0, u - bx), dz = Math.max(0, v - bz);
    const out = Math.hypot(dx / 0.2, dz / 0.14);                         // 0 на контуре, 1 — край плашки
    const edge = Math.min(1, Math.max(u / bx, v / bz));                   // 1 на контуре, меньше — внутри
    let a = out > 0 ? Math.exp(-out * out * 4.2) : 0.45 + 0.55 * Math.pow(edge, 3);
    a *= Math.max(0, 1 - out);
    const i = (y * W + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  neonTexCache = new THREE.CanvasTexture(cv);
  return neonTexCache;
}

function buildNeon(cfg, withLight) {
  const W = cfg.width || 1.8, L = cfg.length || 4.5;
  const ground = new THREE.Group(), under = new THREE.Group();
  // пятно на земле: шире и длиннее машины
  const gm = new THREE.MeshBasicMaterial({ map: neonTex(), color: 0x00ff88, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(W / 0.6, L / 0.72), gm);
  plane.rotation.x = -Math.PI / 2; plane.position.y = 0.012; plane.renderOrder = 2;
  ground.add(plane);
  // трубки под порогами и бамперами
  const tm = new THREE.MeshBasicMaterial({ color: 0x00ff88, toneMapped: false });
  const y = (cfg.wheelR || 0.32) * 0.5, r = 0.018;
  const side = new THREE.CylinderGeometry(r, r, L * 0.5, 6); side.rotateX(Math.PI / 2);
  const cross = new THREE.CylinderGeometry(r, r, W * 0.6, 6); cross.rotateZ(Math.PI / 2);
  [[W / 2 - 0.16, 0, side], [-(W / 2 - 0.16), 0, side], [0, L / 2 - 0.5, cross], [0, -(L / 2 - 0.5), cross]].forEach(([x, z, geo]) => {
    const m = new THREE.Mesh(geo, tm); m.position.set(x, y, z); under.add(m);
  });
  let light = null;
  if (withLight) { light = new THREE.PointLight(0x00ff88, 0, 4.2, 2); light.position.set(0, 0.22, 0); ground.add(light); }
  return { ground, under, gm, tm, light, col: new THREE.Color() };
}

// st: {on, c: '#rrggbb', m: индекс режима}; t — время, с
function updateNeon(n, st, t) {
  if (!n) return;
  let f = 0; const col = n.col.set(st.c || '#00ff88');
  if (st.on) {
    switch (st.m | 0) {
      case 1: f = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2.6)); break;                          // дышит
      case 2: col.setHSL((t * 0.12) % 1, 1, 0.55); f = 1; break;                                 // перелив
      case 3: { const p = (t * 1.6) % 1; f = (p < 0.12 || (p > 0.24 && p < 0.36)) ? 1 : 0.06; break; } // мигает (двойная вспышка)
      case 4: { const p = (t * 2.2) % 1; col.set(p < 0.5 ? '#ff1e3c' : '#1e6bff'); f = (p % 0.5) < 0.36 ? 1 : 0.1; break; } // полиция
      default: f = 1;
    }
  }
  n.ground.visible = n.under.visible = f > 0;
  n.gm.color.copy(col).multiplyScalar(0.95 * f);
  n.tm.color.copy(col).multiplyScalar(0.35 + 0.65 * f);
  if (n.light) { n.light.color.copy(col); n.light.intensity = 2.4 * f; }
}

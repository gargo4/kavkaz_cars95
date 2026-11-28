// ===================================================== Диски
// Цвет — перекраска родных дисков; форма — свои диски, которые встают в родную резину машины.
// Резина и диск у разных моделей устроены по-разному, поэтому делим части колеса по геометрии:
// часть, у которой почти все точки далеко от оси (≥ 80% радиуса), — шина; остальное — диск, тормоз и т.п.

const RIM_STYLES = [['stock', 'Родные'], ['star', 'Звезда'], ['mesh', 'Сетка'], ['turbine', 'Турбина'], ['split', 'Двойные спицы'], ['steel', 'Штамповка'], ['deep', 'Глубокие']];
const RIM_COLORS = [['stock', 'Родной', null], ['chrome', 'Хром', [0.92, 0.93, 0.95]], ['black', 'Чёрный', [0.03, 0.03, 0.035]],
  ['graphite', 'Графит', [0.16, 0.17, 0.19]], ['bronze', 'Бронза', [0.55, 0.38, 0.18]], ['gold', 'Золото', [0.85, 0.65, 0.22]],
  ['white', 'Белый', [0.9, 0.9, 0.9]], ['body', 'Под кузов', 'body']];

// разобрать колесо: шина / диск. У части моделей шина и диск — один меш, поэтому делим ПО ТРЕУГОЛЬНИКАМ:
// всё, что дальше границы шины от оси, — резина; ближе — диск, тормоз и т.п. (меш режется на два, буферы общие).
function analyzeWheel(wheelRoot) {
  wheelRoot.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(wheelRoot.matrixWorld).invert();
  const v = new THREE.Vector3(), meshes = [];
  wheelRoot.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.position) meshes.push(o); });
  // 1) радиус каждой вершины в осях колеса
  let rMax = 0;
  const data = meshes.map((o) => {
    const pos = o.geometry.attributes.position, m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const r = new Float32Array(pos.count), x = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); r[i] = Math.hypot(v.y, v.z); x[i] = v.x; if (r[i] > rMax) rMax = r[i]; }
    return { o, r, x };
  });
  // 2) граница шины: у «чистой» шины — её внутренний край, иначе ~78% радиуса
  let thr = 0.78 * rMax;
  for (const d of data) {
    const rs = Array.from(d.r).sort((a, b) => a - b);
    if (rs[rs.length >> 1] > 0.82 * rMax && rs.filter((q) => q > 0.8 * rMax).length > 0.85 * rs.length) thr = Math.max(thr, Math.min(0.86 * rMax, rs[Math.floor(rs.length * 0.03)]));
  }
  // 3) режем по треугольникам
  const tires = [], rims = []; let xMin = Infinity, xMax = -Infinity;
  for (const d of data) {
    const g = d.o.geometry, idx = g.index ? g.index.array : null, n = idx ? idx.length : g.attributes.position.count;
    const tI = [], rI = [];
    for (let k = 0; k < n; k += 3) {
      const a = idx ? idx[k] : k, b = idx ? idx[k + 1] : k + 1, c = idx ? idx[k + 2] : k + 2;
      ((d.r[a] + d.r[b] + d.r[c]) / 3 > thr ? tI : rI).push(a, b, c);
      if ((d.r[a] + d.r[b] + d.r[c]) / 3 > thr) { xMin = Math.min(xMin, d.x[a]); xMax = Math.max(xMax, d.x[a]); }
    }
    if (!rI.length) { tires.push(d.o); continue; }
    if (!tI.length) { rims.push(d.o); continue; }
    const gt = g.clone(); gt.setIndex(tI); const gr = g.clone(); gr.setIndex(rI);
    d.o.geometry = gt; tires.push(d.o);
    const rm = new THREE.Mesh(gr, d.o.material); rm.castShadow = rm.receiveShadow = true;
    rm.position.copy(d.o.position); rm.quaternion.copy(d.o.quaternion); rm.scale.copy(d.o.scale); d.o.parent.add(rm); rims.push(rm);
  }
  if (!isFinite(xMin)) { xMin = -rMax * 0.3; xMax = rMax * 0.3; }
  return { tires, rims, rMax, rimR: thr * 0.995, xMin, xMax };
}

// свой диск: обод + спицы + ступица. side: +1 — наружная сторона колеса смотрит в +X, −1 — в −X
function buildRim(style, R, width, side, mat, darkMat) {
  const g = new THREE.Group();
  const face = side * width * 0.42;                // плоскость спиц — у наружного края
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.97, R * 0.97, width * 0.9, 32, 1, true), darkMat);
  barrel.rotation.z = Math.PI / 2; g.add(barrel);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R * 0.965, R * (style === 'deep' ? 0.06 : 0.035), 8, 40), mat);
  lip.rotation.y = Math.PI / 2; lip.position.x = side * width * 0.46; g.add(lip);
  const dish = style === 'deep' ? -side * width * 0.28 : 0;   // «глубокие»: спицы утоплены внутрь
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.2, R * 0.22, width * 0.18, 20), mat);
  hub.rotation.z = Math.PI / 2; hub.position.x = face + dish; g.add(hub);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.1, R * 0.1, width * 0.2, 16), darkMat);
  cap.rotation.z = Math.PI / 2; cap.position.x = face + dish + side * 0.004; g.add(cap);
  const spoke = (ang, w, th, r0, r1, tilt, depth) => {
    const L = r1 - r0;
    const m = new THREE.Mesh(new THREE.BoxGeometry(th, L, w), mat);
    const piv = new THREE.Group(); piv.rotation.x = ang; g.add(piv);
    m.position.set(face + dish * (1 - (r0 + L / 2) / R) + (depth || 0), r0 + L / 2, 0); m.rotation.x = tilt || 0;
    // «глубокие»: спица идёт от утопленной ступицы к ободу под углом
    if (dish) m.rotation.z = -Math.atan2(dish, L) ;
    piv.add(m);
  };
  const T = Math.PI * 2;
  if (style === 'star') for (let i = 0; i < 5; i++) spoke(i * T / 5, R * 0.3, R * 0.07, R * 0.18, R * 0.95);
  else if (style === 'mesh') {
    for (let i = 0; i < 10; i++) { spoke(i * T / 10, R * 0.07, R * 0.05, R * 0.18, R * 0.95, 0.45); spoke(i * T / 10, R * 0.07, R * 0.05, R * 0.18, R * 0.95, -0.45, side * 0.006); }
  } else if (style === 'turbine') for (let i = 0; i < 18; i++) spoke(i * T / 18, R * 0.09, R * 0.04, R * 0.2, R * 0.95, 0.5);
  else if (style === 'split') for (let i = 0; i < 5; i++) { spoke(i * T / 5 - 0.12, R * 0.11, R * 0.06, R * 0.2, R * 0.95); spoke(i * T / 5 + 0.12, R * 0.11, R * 0.06, R * 0.2, R * 0.95); }
  else if (style === 'deep') for (let i = 0; i < 6; i++) spoke(i * T / 6, R * 0.16, R * 0.07, R * 0.2, R * 0.93);
  else if (style === 'steel') {
    // штамповка: сплошной диск с круглыми окнами и выштамповкой
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.93, R * 0.93, width * 0.05, 36), mat);
    disc.rotation.z = Math.PI / 2; disc.position.x = face - side * width * 0.05; g.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 0.55, R * 0.05, 8, 36), mat); ring.rotation.y = Math.PI / 2; ring.position.x = face; g.add(ring);
    for (let i = 0; i < 8; i++) {
      const a = i * T / 8, hole = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.09, R * 0.09, width * 0.07, 14), darkMat);
      hole.rotation.z = Math.PI / 2; hole.position.set(face - side * width * 0.04, Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72); g.add(hole);
    }
  }
  // тормозной диск за спицами
  const brake = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.72, R * 0.72, width * 0.12, 28), darkMat);
  brake.rotation.z = Math.PI / 2; brake.position.x = -side * width * 0.1; g.add(brake);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

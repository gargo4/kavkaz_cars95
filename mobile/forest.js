// ===================================================== ДЕРЕВЬЯ: настоящие модели вблизи, «фото»-спрайты вдали
// Модели — «Gravel Rally tree pack» (deni_spa, CC BY 4.0), подборка в assets/trees/trees.glb.
// Рядом с камерой — ограниченное число полноценных деревьев (instanced), остальное — плоские спрайты,
// всегда повёрнутые к камере. Спрайты запекаются один раз при загрузке. Зимой лиственные — голые.
const FOREST = { lib: null };
// игровой вид → [модель, масштаб, голая зимняя замена, масштаб замены]
const TREE_KINDS = {
  plane: ['plane', 0.5, 'bareoak', 0.85], oak: ['oak', 0.65, 'bareoak', 0.8], locust: ['locust', 0.62, 'barelocust', 0.68],
  hornbeam: ['hornbeam', 0.75, 'bareoak', 0.78], birch: ['birch', 0.65, 'barelocust', 0.7], fruit: ['fruit', 0.85, 'bareoak', 0.55],
  poplar: ['poplar', 0.62, 'barelocust', 1.0], pine: ['pine', 0.72, null, 0], tallpine: ['tallpine', 0.45, null, 0],
  bush: ['bush', 0.7, null, 0], hazel: ['hazel', 0.65, null, 0],
};
const TREE_ROUND = ['plane', 'oak', 'locust', 'hornbeam', 'birch', 'plane', 'oak'];

function loadForest(renderer) {
  if (FOREST.p) return FOREST.p;
  return (FOREST.p = new Promise((res) => {
    new THREE.GLTFLoader().load('assets/trees/trees.glb', (g) => {
      try {
        const lib = {};
        g.scene.updateMatrixWorld(true);
        g.scene.children.forEach((node) => {
          const parts = [];
          node.traverse((o) => {
            if (!o.isMesh) return;
            const m = o.material, leaf = m.alphaTest > 0 || m.alphaMode === 'MASK' || /^leaf/.test(m.name);
            // листва: без мип-мапов по альфе — иначе вдали листья «тают» и дерево выглядит голым/прозрачным
            if (leaf && m.map) { m.map.minFilter = THREE.LinearFilter; m.map.generateMipmaps = false; m.map.needsUpdate = true; }
            const vc = !!o.geometry.attributes.color;   // оттенок листвы/коры — в цветах вершин (текстуры серые)
            const mat = new THREE.MeshStandardMaterial({ map: m.map, vertexColors: vc, roughness: 0.92, metalness: 0, alphaTest: leaf ? 0.35 : 0, side: leaf ? THREE.DoubleSide : THREE.FrontSide });
            mat.userData.snowMul = leaf ? 2 : 1;   // зимой листва целиком в снегу (белая), летом — зелёная
            parts.push({ geo: o.geometry, mat, leaf });
          });
          const box = new THREE.Box3().setFromObject(node);
          lib[node.name] = { parts, h: box.max.y, r: Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z), node };
        });
        bakeImpostors(renderer, lib);
        FOREST.lib = lib;
      } catch (e) { console.warn('forest', e); FOREST.lib = null; }
      res(FOREST.lib);
    }, undefined, () => { FOREST.p = null; res(null); });
  }));
}

// спрайт каждого вида: вид сбоку на прозрачном фоне, 256×512
function bakeImpostors(renderer, lib) {
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff, 0x6a7060, 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 0.75); sun.position.set(0.4, 1, 0.9); sc.add(sun);
  const prevT = renderer.getRenderTarget(), prevC = new THREE.Color(), prevA = renderer.getClearAlpha(); renderer.getClearColor(prevC);
  const prevTone = renderer.toneMapping;
  for (const id in lib) {
    const L = lib[id];
    const rt = new THREE.WebGLRenderTarget(256, 512, { format: THREE.RGBAFormat });
    rt.texture.encoding = THREE.sRGBEncoding;
    const w = L.r * 1.05, h = L.h * 1.02;
    const cam = new THREE.OrthographicCamera(-w, w, h, 0, 0.1, 100); cam.position.set(0, 0, 50); cam.lookAt(0, 0, 0);
    // чуть шире по высоте, чтобы пропорции спрайта = 1:2 не искажали дерево
    const k = (2 * w) / h * 2; if (k > 1) { cam.top = h * k; } else { cam.left = -w / k; cam.right = w / k; }
    cam.updateProjectionMatrix();
    L.spriteW = cam.right - cam.left; L.spriteH = cam.top;
    const grp = new THREE.Group(); L.parts.forEach((p) => grp.add(new THREE.Mesh(p.geo, new THREE.MeshBasicMaterial({ map: p.mat.map, vertexColors: p.mat.vertexColors, alphaTest: p.leaf ? 0.35 : 0, side: THREE.DoubleSide })))); sc.add(grp);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x3c4a30, 0); renderer.toneMapping = THREE.NoToneMapping; renderer.clear(); renderer.render(sc, cam);
    sc.remove(grp);
    L.sprite = rt.texture;
  }
  renderer.setRenderTarget(prevT); renderer.setClearColor(prevC, prevA); renderer.toneMapping = prevTone;
}

// материал спрайта: квадрат поворачивается к камере вокруг вертикали (в шейдере, без работы на ЦП)
function spriteMaterial(tex) {
  const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, color: 0xc8c8c8 });
  m.userData.snowMul = 0;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n  transformedNormal = normalize( mat3( viewMatrix ) * vec3( 0.0, 0.55, 0.0 ) + vec3( 0.0, 0.0, 0.8 ) );')
      .replace('#include <project_vertex>', `
        vec3 instP = vec3( instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2] );
        float instS = length( vec3( instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2] ) );
        vec3 camR = normalize( vec3( viewMatrix[0][0], 0.0, viewMatrix[2][0] ) );
        vec3 wp = instP + camR * transformed.x * instS + vec3( 0.0, transformed.y * instS, 0.0 );
        vec4 mvPosition = viewMatrix * vec4( wp, 1.0 );
        gl_Position = projectionMatrix * mvPosition;`);
  };
  return m;
}

class Forest {
  // items: [{ x, z, kind, s, rot }] — kind из TREE_KINDS
  constructor(group, items, lowSpec) { if (typeof ENGINE !== 'undefined') ENGINE.PERF.mark('деревья: замена моделей');
    this.lib = FOREST.lib; this.items = items; this.low = lowSpec;
    this.cap = lowSpec ? 28 : 60; this.near = lowSpec ? 45 : 65;
    this.winter = false; this.tick = 0; this.group = group;
    const models = new Set();
    for (const it of items) models.add(TREE_KINDS[it.kind][0]);
    this.full = {}; this.spr = {};
    const cnt = {}; for (const it of items) { const id = TREE_KINDS[it.kind][0]; cnt[id] = (cnt[id] || 0) + 1; }
    for (const id of models) {
      const L = this.lib[id]; if (!L) continue;
      const n = Math.min(cnt[id], this.cap);
      this.full[id] = L.parts.map((p) => { const im = new THREE.InstancedMesh(p.geo, p.mat, n); im.count = 0; im.frustumCulled = false; im.castShadow = !lowSpec; im.receiveShadow = false; group.add(im); return im; });
      const pg = new THREE.PlaneGeometry(L.spriteW, L.spriteH); pg.translate(0, L.spriteH / 2, 0);
      const sm = new THREE.InstancedMesh(pg, spriteMaterial(L.sprite), cnt[id]); sm.count = 0; sm.frustumCulled = false; group.add(sm);
      this.spr[id] = sm;
    }
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.sv = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
    this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere();
    this.d2 = new Float32Array(items.length); this.order = new Uint32Array(items.length);
  }
  model(it) { const K = TREE_KINDS[it.kind]; return this.winter && K[2] ? [K[2], K[3]] : [K[0], K[1]]; }
  update(cam) {
    if ((this.tick++ % 6) !== 0) return;
    // зимой деревья остаются с листвой, но она белеет вместе со снегом; дальние спрайты — тоже
    const sk = typeof SNOW_U !== 'undefined' ? Math.min(1, SNOW_U.value) : 0;
    if (Math.abs(sk - (this.sk || 0)) > 0.01) { this.sk = sk; for (const id in this.spr) { const m = this.spr[id].material; m.color.setScalar(0.78 * (1 - 0.55 * sk)); m.emissive.setScalar(0.62 * sk); } }
    const px = cam.position.x, pz = cam.position.z, far2 = cam.far * cam.far;
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm);
    const items = this.items, n = items.length;
    if (this.d2.length < n) { this.d2 = new Float32Array(n); this.order = new Uint32Array(n); }
    for (let i = 0; i < n; i++) { const dx = items[i].x - px, dz = items[i].z - pz; this.d2[i] = dx * dx + dz * dz; this.order[i] = i; }
    const ord = Array.prototype.slice.call(this.order, 0, n).sort((a, b) => this.d2[a] - this.d2[b]);
    const fc = {}, sc = {}; for (const id in this.full) { fc[id] = 0; sc[id] = 0; }
    let nFull = 0; const near2 = this.near * this.near;
    for (let k = 0; k < n; k++) {
      const i = ord[k], it = items[i]; if (this.d2[i] > far2) break;
      const [id, base] = this.model(it); if (!this.full[id]) continue;
      const L = this.lib[id], s = base * it.s;
      this.sph.center.set(it.x, L.h * s * 0.5, it.z); this.sph.radius = Math.max(L.h, L.r * 2) * s * 0.6;
      if (!this.fr.intersectsSphere(this.sph)) continue;
      if (nFull < this.cap && this.d2[i] < near2 && fc[id] < this.full[id][0].instanceMatrix.count) {
        this.q.setFromAxisAngle(this.up, it.rot); this.m4.compose(this.v.set(it.x, 0, it.z), this.q, this.sv.set(s, s, s));
        for (const im of this.full[id]) im.setMatrixAt(fc[id], this.m4);
        fc[id]++; nFull++;
      } else {
        this.m4.makeScale(s, s, s); this.m4.setPosition(it.x, 0, it.z);
        this.spr[id].setMatrixAt(sc[id]++, this.m4);
      }
    }
    for (const id in this.full) {
      for (const im of this.full[id]) { im.count = fc[id]; im.instanceMatrix.needsUpdate = true; }
      this.spr[id].count = sc[id]; this.spr[id].instanceMatrix.needsUpdate = true;
    }
  }
}

// ===================================================== ТРАВИНКИ: кустики травы, клевер и ромашки на газонах рядом с камерой
// Текстура собрана из «Plants Asset Set» (Em Marshall, CC BY 4.0). Две скрещённые плоскости на кустик, качаются от ветра.
// isGrass(x, z) — газон ли это место (карта собирает его из прямоугольников газонов минус дороги, тротуары и дома).
function groundMask(grass, block, boxes) {
  const B = 24, bucket = (list) => { const m = new Map(); for (const r of list) { for (let i = Math.floor(r[0] / B); i <= Math.floor(r[2] / B); i++) for (let j = Math.floor(r[1] / B); j <= Math.floor(r[3] / B); j++) { const k = i * 100003 + j; let a = m.get(k); if (!a) m.set(k, a = []); a.push(r); } } return m; };
  const G = bucket(grass), K = bucket(block.concat(boxes || []));
  const inside = (m, x, z) => { const a = m.get(Math.floor(x / B) * 100003 + Math.floor(z / B)); if (!a) return false; for (const r of a) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) return true; return false; };
  return (x, z) => inside(G, x, z) && !inside(K, x, z);
}
class Tufts {
  constructor(group, isGrass, lowSpec) {
    this.isGrass = isGrass; this.N = lowSpec ? 900 : 1900; this.R = lowSpec ? 30 : 42; this.cell = lowSpec ? 1.5 : 1.25;
    const tex = new THREE.TextureLoader().load('assets/trees/tufts.png'); tex.encoding = THREE.sRGBEncoding;
    const g = new THREE.BufferGeometry(), P = [], U = [], N = [], I = [];
    for (let k = 0; k < 2; k++) {   // две скрещённые плоскости
      const a = k * Math.PI / 2, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, b = k * 4;
      P.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); U.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) N.push(0, 1, 0);
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    this.tile = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 2), 2); g.setAttribute('tileOff', this.tile);
    const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1 });
    m.userData.snowMul = 2;   // в снег травинки белеют, как листва
    this.uT = { value: 0 };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uT = this.uT;
      sh.vertexShader = 'attribute vec2 tileOff;\nuniform float uT;\n' + sh.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vUv = uv * 0.5 + tileOff;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.23;
          transformed.x += sin(uT * 1.9 + ph) * 0.09 * position.y; transformed.z += cos(uT * 1.4 + ph) * 0.06 * position.y;`);
      THREE.Material.prototype.onBeforeCompile.call(m, sh);   // снег
    };
    m.customProgramCacheKey = () => 'tufts';
    this.mesh = new THREE.InstancedMesh(g, m, this.N); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    group.add(this.mesh);
    this.cx = 1e9; this.cz = 1e9; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  update(cam, dt) {
    this.uT.value += dt || 0.016;
    const x0 = cam.position.x, z0 = cam.position.z;
    if (cam.position.y > 60) { this.mesh.visible = false; return; }   // с высоты их не видно
    this.mesh.visible = true;
    if (Math.hypot(x0 - this.cx, z0 - this.cz) < 5) return;
    this.cx = x0; this.cz = z0;
    const C = this.cell, R = this.R, h = (i, j, k) => { let n = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791); n = Math.imul(n ^ (n >>> 13), 0x5bd1e995); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
    let n = 0; const T = this.tile.array;
    const i0 = Math.floor((x0 - R) / C), i1 = Math.floor((x0 + R) / C), j0 = Math.floor((z0 - R) / C), j1 = Math.floor((z0 + R) / C);
    for (let i = i0; i <= i1 && n < this.N; i++) for (let j = j0; j <= j1 && n < this.N; j++) {
      const dens = h(Math.floor(i / 9), Math.floor(j / 9), 7);   // есть густые и пустые участки газона
      if (h(i, j, 1) > 0.25 + dens * 0.55) continue;
      const x = (i + h(i, j, 2)) * C, z = (j + h(i, j, 3)) * C, d = Math.hypot(x - x0, z - z0);
      if (d > R || !this.isGrass(x, z)) continue;
      const r = h(i, j, 4), t = r < 0.45 ? 0 : r < 0.72 ? 1 : r < 0.84 ? 2 : 3;
      const fade = 1 - Math.max(0, (d - R * 0.75) / (R * 0.25));   // к краю круга — мельче, без резкой границы
      const sc = (0.45 + h(i, j, 5) * 0.5) * fade;
      this.m4.compose(this.v.set(x, 0, z), this.q.setFromAxisAngle(this.up, h(i, j, 6) * 6.28), this.s.set(sc * 1.15, sc, sc * 1.15));
      this.mesh.setMatrixAt(n, this.m4); T[n * 2] = (t % 2) * 0.5; T[n * 2 + 1] = t < 2 ? 0.5 : 0; n++;   // атлас: верх — трава, низ — цветы/клевер
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.tile.needsUpdate = true;
  }
}

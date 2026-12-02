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
  constructor(group, items, lowSpec) {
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

// ===================================================== Трафик: машины ездят по полосам Гудермеса
// Лёгкие модели (assets/traffic, ~9–12 тыс. треугольников, текстуры 256 px) — свою машину это не трогает.
// Логика простая и дешёвая: машина едет по своей полосе, на перекрёстке случайно — прямо/направо/налево,
// тормозит перед машиной впереди и перед игроком, в тупике разворачивается. Далеко от игрока — пересаживается ближе.

const TRAFFIC_MODELS = [
  { id: 'niva', url: 'assets/traffic/niva.glb', w: 3 },
  { id: 'volga', url: 'assets/traffic/volga.glb', w: 2 },
  { id: 'changan', url: 'assets/traffic/changan.glb', w: 2 },
  { id: 'moskvich', url: 'assets/traffic/moskvich.glb', w: 2 },
  { id: 'sprinter', url: 'assets/traffic/sprinter.glb', w: 1 },
];
// ДПС: Шкода (лицензия CC-BY-NC — только в бесплатной версии) + мигалка
const DPS_MODEL = { id: 'skoda', url: 'assets/traffic/skoda.glb', nc: true };
const SIREN_URL = 'assets/traffic/siren.glb';
const TRAFFIC_PAINT = [0xf2f2f0, 0x111214, 0xb8bcc2, 0x7a1e1e, 0x23324a, 0x3b4a3a, 0xd8d2c0, 0x5a5f66];

class Traffic {
  constructor(scene, loadGlb) {
    this.scene = scene; this.loadGlb = loadGlb;
    this.cars = []; this.lanes = null; this.level = 0; this.dps = true; this.templates = null; this.loading = null;
    this.paid = typeof PAID_BUILD !== 'undefined' && PAID_BUILD;
  }
  // уровень: 0 — выкл, 1 — мало, 2 — много
  configure(level, dps, isTouch) { this.level = level; this.dps = dps; this.max = level === 0 ? 0 : (level === 1 ? 6 : 12) + (isTouch ? 0 : 4); }
  setMap(map) { this.clear(); this.lanes = map && map.lanes ? map.lanes : null; }
  clear() { this.cars.forEach((c) => this.scene.remove(c.obj)); this.cars = []; }
  _load() {
    if (this.loading) return this.loading;
    const list = TRAFFIC_MODELS.slice(); const useDps = !(this.paid && DPS_MODEL.nc);
    this.loading = Promise.all([...list.map((m) => this.loadGlb(m.url)), useDps ? this.loadGlb(DPS_MODEL.url) : null, useDps ? this.loadGlb(SIREN_URL) : null])
      .then((res) => {
        this.templates = list.map((m, i) => ({ m, obj: res[i] })).filter((t) => t.obj);
        this.templates.forEach((t) => this._prep(t.obj));
        const dps = res[list.length], siren = res[list.length + 1];
        this.dpsTpl = dps && siren ? this._makeDps(dps, siren) : null;
      });
    return this.loading;
  }
  _prep(obj) { obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } }); }
  // ливрея ДПС: белый кузов, синяя полоса по борту, надпись «ДПС», мигалка на крыше
  _makeDps(car, siren) {
    this._prep(car);
    car.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'paint') { o.material = o.material.clone(); o.material.color.set(0xf6f6f4); } });
    car.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(car), H = box.max.y, L = box.max.z - box.min.z;
    const meshes = []; car.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const rc = new THREE.Raycaster(); const hitX = (y, z, side) => {
      rc.set(new THREE.Vector3(side * 5, y, z), new THREE.Vector3(-side, 0, 0)); const h = rc.intersectObjects(meshes, false)[0];
      return h ? h.point.x : null;
    };
    // полоса: тонкая лента, повторяющая борт (в каждой точке по длине ищем поверхность кузова лучом)
    const band = (y0, y1, z0, z1, side, mat) => {
      const P = [], UV = [], I = []; let n = 0;
      for (let z = z0; z <= z1 + 1e-6; z += 0.12) {
        const xa = hitX(y0, z, side), xb = hitX(y1, z, side); if (xa == null || xb == null) continue;
        P.push(xa + side * 0.012, y0, z, xb + side * 0.012, y1, z); UV.push((z - z0) / (z1 - z0), 0, (z - z0) / (z1 - z0), 1); n++;
      }
      for (let i = 0; i < n - 1; i++) { const a = i * 2; if (side > 0) I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); car.add(m); return m;
    };
    const blue = new THREE.MeshStandardMaterial({ color: 0x1d4fb8, roughness: 0.4, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 });
    const txt = (() => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d');
      g.fillStyle = '#1d4fb8'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#fff'; g.font = '900 96px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ДПС', 256, 68);
      const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return t; })();
    const zA = box.min.z + L * 0.12, zB = box.max.z - L * 0.1, yS = H * 0.42;
    for (const side of [-1, 1]) {
      band(yS, yS + 0.13, zA, zB, side, blue);
      // надпись на передней двери: на левом борту (x>0) текст читается при развороте UV
      const tm = new THREE.MeshStandardMaterial({ map: txt, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3 });
      const m = band(yS + 0.15, yS + 0.42, box.min.z + L * 0.52, box.min.z + L * 0.72, side, tm);
      if (side > 0) { const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
    }
    // мигалка на крыше
    rc.set(new THREE.Vector3(0, 5, box.min.z + L * 0.45), new THREE.Vector3(0, -1, 0));
    const top = rc.intersectObjects(meshes, false)[0]; const ty = top ? top.point.y : H;
    siren.rotation.y = Math.PI / 2; siren.position.set(0, ty - 0.01, box.min.z + L * 0.45);
    siren.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.3, metalness: 0.4 }); });
    car.add(siren);
    const red = new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }), blu = new THREE.MeshBasicMaterial({ color: 0x2050ff, toneMapped: false });
    const lens = (mat, x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.2), mat); m.position.set(x, ty + 0.09, box.min.z + L * 0.45); car.add(m); return m; };
    car.userData.dpsLights = [lens(red, 0.3), lens(blu, -0.3)];
    return car;
  }
  _spawnPos(px, pz) {
    const L = this.lanes; if (!L) return null;
    for (let k = 0; k < 20; k++) {
      const li = Math.floor(Math.random() * L.length), r = L[li];
      if (r.b - r.a < 30) continue;
      const t = r.a + Math.random() * (r.b - r.a), x = r.ns ? r.c : t, z = r.ns ? t : r.c, d = Math.hypot(x - px, z - pz);
      if (d < 70 || d > 260 || this.cars.some((o) => Math.hypot(o.x - x, o.z - z) < 18)) continue;
      return { li, t, dir: Math.random() < 0.5 ? 1 : -1 };
    }
    return null;
  }
  _pose(c) {
    const r = this.lanes[c.li], off = r.offs[c.lane % r.offs.length];
    if (r.ns) return [r.c - c.dir * off, c.t, c.dir > 0 ? 0 : Math.PI];
    return [c.t, r.c + c.dir * off, c.dir > 0 ? Math.PI / 2 : -Math.PI / 2];
  }
  _add(px, pz) {
    const sp = this._spawnPos(px, pz); if (!sp) return;
    const wantDps = this.dps && this.dpsTpl && !this.cars.some((c) => c.dps) && Math.random() < 0.5;
    let obj, dps = false;
    if (wantDps) { obj = this.dpsTpl.clone(true); dps = true; obj.userData.dpsLights = []; obj.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshBasicMaterial && o.geometry.type === 'BoxGeometry') obj.userData.dpsLights.push(o); }); }
    else {
      let tot = 0; this.templates.forEach((t) => { tot += t.m.w; }); let r = Math.random() * tot, tp = this.templates[0];
      for (const t of this.templates) { r -= t.m.w; if (r <= 0) { tp = t; break; } }
      obj = tp.obj.clone(true);
      const col = TRAFFIC_PAINT[Math.floor(Math.random() * TRAFFIC_PAINT.length)];
      obj.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'paint') { o.material = o.material.clone(); o.material.color.setHex(col); } });
    }
    const c = { obj, dps, li: sp.li, t: sp.t, dir: sp.dir, lane: Math.floor(Math.random() * 2), v: 9, vmax: (dps ? 13 : 8 + Math.random() * 6), wait: 0 };
    const [x, z, h] = this._pose(c); c.x = x; c.z = z; c.h = h; obj.position.set(x, 0, z); obj.rotation.y = h;
    this.scene.add(obj); this.cars.push(c);
  }
  _turn(c, cr) {
    // варианты: прямо (если дорога дальше есть), направо, налево; без разворота
    const r = this.lanes[c.li], o = this.lanes[cr.o];
    const opts = [];
    if ((c.dir > 0 ? r.b - cr.t : cr.t - r.a) > 25) opts.push(['s', 0.55]);
    // направление вдоль поперечной дороги: dirO = +1 / -1; правый/левый поворот по знаку векторного произведения
    for (const d2 of [1, -1]) {
      if ((d2 > 0 ? o.b - r.c : r.c - o.a) < 25) continue;
      const f1 = r.ns ? [0, c.dir] : [c.dir, 0], f2 = o.ns ? [0, d2] : [d2, 0];
      const cross = f1[0] * f2[1] - f1[1] * f2[0];                    // >0 — налево (против часовой в плане x-z с правой стороной -x)
      opts.push([d2, cross > 0 ? 0.22 : 0.23]);
    }
    if (!opts.length) { c.dir *= -1; return; }
    let tot = 0; opts.forEach((p) => { tot += p[1]; }); let rr = Math.random() * tot, pick = opts[0];
    for (const p of opts) { rr -= p[1]; if (rr <= 0) { pick = p; break; } }
    if (pick[0] === 's') return;
    c.li = cr.o; c.dir = pick[0]; c.t = r.c; c.lane = 0;
  }
  update(dt, veh, playerOn) {
    if (!this.lanes || !this.max) { if (this.cars.length) this.clear(); return; }
    if (!this.templates) { this._load(); return; }
    const px = veh.x, pz = veh.z;
    // дальние — убрать, недостающих — добавить
    for (let i = this.cars.length - 1; i >= 0; i--) { const c = this.cars[i]; if (Math.hypot(c.x - px, c.z - pz) > 320) { this.scene.remove(c.obj); this.cars.splice(i, 1); } }
    if (this.cars.length < this.max && Math.random() < 0.2) this._add(px, pz);
    while (this.cars.length > this.max) { const c = this.cars.pop(); this.scene.remove(c.obj); }
    const blink = Math.floor(performance.now() / 160) % 2;
    for (const c of this.cars) {
      const r = this.lanes[c.li];
      // впереди машина (та же полоса и направление) или игрок — тормозим
      let gap = 1e9;
      const fx = Math.sin(c.h), fz = Math.cos(c.h);
      const cone = (x, z, w) => { const dx = x - c.x, dz = z - c.z, ahead = dx * fx + dz * fz; if (ahead > 0 && ahead < gap && Math.abs(dx * fz - dz * fx) < w) gap = ahead; };
      for (const o of this.cars) if (o !== c) {
        const same = o.li === c.li && o.dir === c.dir && o.lane === c.lane;
        if (same) { const d = (o.t - c.t) * c.dir; if (d > 0 && d < gap) gap = d; }
        else if (c.wait < 2.5) cone(o.x, o.z, 2.2);        // поперечные на перекрёстке; если стоим долго — проезжаем (без клинча)
      }
      if (playerOn) cone(px, pz, 2.6);
      const want = gap < 7 ? 0 : gap < 18 ? c.vmax * (gap - 7) / 11 : c.vmax;
      c.v += Math.max(-9 * dt, Math.min(3 * dt, want - c.v));
      c.wait = c.v < 0.5 ? c.wait + dt : Math.max(0, c.wait - dt * 0.5); if (c.wait > 4) c.wait = 0;
      const tPrev = c.t; c.t += c.dir * c.v * dt;
      // перекрёсток пройден — решаем, куда дальше
      for (const cr of r.cross) { if ((cr.t - tPrev) * c.dir > 0 && (cr.t - c.t) * c.dir <= 0 && Math.abs(cr.t - c.t) < 5) { this._turn(c, cr); break; } }
      const rr = this.lanes[c.li];
      if (c.t < rr.a + 2 && c.dir < 0) { c.dir = 1; } else if (c.t > rr.b - 2 && c.dir > 0) { c.dir = -1; }
      const [x, z, h] = this._pose(c);
      const k = 1 - Math.exp(-dt * 5);
      c.x += (x - c.x) * k; c.z += (z - c.z) * k;
      let dh = h - c.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); c.h += dh * Math.min(1, dt * 5);
      c.obj.position.set(c.x, 0, c.z); c.obj.rotation.y = c.h;
      if (c.dps && c.obj.userData.dpsLights) c.obj.userData.dpsLights.forEach((m, i) => { m.visible = (i + blink) % 2 === 0; });
    }
  }
  // столкновения машины игрока с трафиком: машину игрока отталкиваем, трафик останавливается
  collide(veh, cfg) {
    let hit = 0;
    const r0 = (cfg.width || 1.8) * 0.5;
    for (const c of this.cars) {
      const fx = Math.sin(c.h), fz = Math.cos(c.h);
      for (const off of [1.3, -1.3]) {
        const cx = c.x + fx * off, cz = c.z + fz * off, dx = veh.x - cx, dz = veh.z - cz, d = Math.hypot(dx, dz), rr = r0 + 1.0;
        if (d < rr && d > 1e-4) {
          const nx = dx / d, nz = dz / d, p = rr - d; veh.x += nx * p; veh.z += nz * p;
          const sh = Math.sin(veh.heading), ch = Math.cos(veh.heading);
          let vx = veh.u * sh + veh.v * ch, vz = veh.u * ch - veh.v * sh; const vn = vx * nx + vz * nz;
          if (vn < 0) { vx -= nx * vn * 1.3; vz -= nz * vn * 1.3; veh.u = vx * sh + vz * ch; veh.v = vx * ch - vz * sh; hit = Math.max(hit, -vn); }
          c.v = 0;
        }
      }
    }
    return hit;
  }
}

// ===================================================== Город: светофоры и пешеходы (Гудермес)
// Всё дёшево: светофоры — 5 инстанс-мешей на всю карту, пешеходы — 6 инстанс-мешей (тело, голова, руки, ноги).

// ---------------- Светофоры ----------------
// Фазы: «вдоль» (ns) зелёный → жёлтый → все красные → «поперёк» (ew) зелёный → жёлтый → все красные.
const TL_G = 13, TL_Y = 3, TL_R = 1.5, TL_CYCLE = 2 * (TL_G + TL_Y + TL_R);
const TL_PAIRS = [['AV', 'A'], ['AV', 'B'], ['AV', 'C'], ['AV', 'D'], ['AV', 'STN'], ['AV', 'HW'], ['AV', 'ew300'], ['B', 'W2'], ['B', 'E2'], ['C', 'W2'], ['HW', 'W2'],
  ['KAD', 'PUT'], ['KAD', 'e-120'], ['KAD', 'e150'], ['PUT', 'n-150'], ['PUT', 'n140'], ['KAD', 'e290'], ['PUT', 'n300']];   // + Грозный

class TrafficLights {
  constructor(map) {
    this.lanes = map.lanes; this.list = []; this.byPair = new Map(); this.t = 0;
    const idx = (id) => this.lanes.findIndex((L) => L.id === id);
    TL_PAIRS.forEach(([a, b], k) => {
      let ia = idx(a), ib = idx(b); if (ia < 0 || ib < 0) return;
      if (!this.lanes[ia].ns) [ia, ib] = [ib, ia];                 // ia — вдоль (ns), ib — поперёк (ew)
      const N = this.lanes[ia], E = this.lanes[ib];
      if (!N.cross.some((c) => c.o === ib)) return;
      const ix = { n: ia, e: ib, x: N.c, z: E.c, hwN: N.hw, hwE: E.hw, off: (k * 7.3) % TL_CYCLE };
      this.byPair.set(ia + ':' + ib, this.list.length); this.byPair.set(ib + ':' + ia, this.list.length);
      this.list.push(ix);
    });
    this._build(map.group);
  }
  // расстояние стоп-линии от центра перекрёстка для машины, едущей по дороге R через дорогу Q
  stopDist(ri, qi) { const R = this.lanes[ri], Q = this.lanes[qi]; return Q.hw + (R.id === 'AV' || Q.id === 'AV' ? 4.6 : 1.6); }
  find(ri, qi) { const k = this.byPair.get(ri + ':' + qi); return k === undefined ? -1 : k; }
  // состояние для оси: 'g' | 'y' | 'r'
  state(k, ns) {
    const ph = (this.t + this.list[k].off) % TL_CYCLE, h = TL_G + TL_Y + TL_R;
    const p = ns ? ph : (ph + h) % TL_CYCLE;
    return p < TL_G ? 'g' : p < TL_G + TL_Y ? 'y' : 'r';
  }
  // сколько секунд ещё гореть зелёному (для пешеходов: успеют ли перейти)
  greenLeft(k, ns) {
    const ph = (this.t + this.list[k].off) % TL_CYCLE, h = TL_G + TL_Y + TL_R;
    const p = ns ? ph : (ph + h) % TL_CYCLE;
    return p < TL_G ? TL_G - p : 0;
  }
  _build(group) {
    // на каждом перекрёстке 4 столба: справа перед перекрёстком для каждого подхода
    const heads = [];
    this.list.forEach((ix, k) => {
      for (const ns of [true, false]) for (const d of [1, -1]) {
        const R = this.lanes[ns ? ix.n : ix.e], Q = this.lanes[ns ? ix.e : ix.n];
        const along = Q.c - d * (this.stopDist(ns ? ix.n : ix.e, ns ? ix.e : ix.n) + 0.4);
        const side = R.hw + 0.9;
        const x = ns ? R.c - d * side : along, z = ns ? along : R.c + d * side;
        const face = ns ? (d > 0 ? Math.PI : 0) : (d > 0 ? -Math.PI / 2 : Math.PI / 2);   // смотрит навстречу машинам
        heads.push({ k, ns, x, z, face, arm: R.hw > 8 ? Math.min(5, R.hw * 0.45) : 0, d });
      }
    });
    this.heads = heads;
    const n = heads.length, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b2e31, roughness: 0.6, metalness: 0.3 });
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 4.2, 8), dark, n);
    const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 0.08), dark, n);
    const box = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 1.0, 0.26), new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: 0.5 }), n * 2);
    const lampGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.04, 14); lampGeo.rotateX(Math.PI / 2);
    this.lamps = [0, 1, 2].map(() => { const m = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ toneMapped: false }), n * 2); m.instanceMatrix.setUsage(THREE.StaticDrawUsage); return m; });
    const LY = [0.32, 0, -0.32];   // красный, жёлтый, зелёный
    heads.forEach((h, i) => {
      Q.setFromAxisAngle(Y, h.face);
      M.compose(P.set(h.x, 2.1, h.z), Q, S); pole.setMatrixAt(i, M);
      // кронштейн над дорогой на широких улицах (второй блок над полосой)
      const fx = Math.sin(h.face), fz = Math.cos(h.face), rx = fz, rz = -fx;   // «вправо» от взгляда светофора
      const ax = h.ns ? h.d : 0, az = h.ns ? 0 : -h.d;                          // от обочины к центру дороги
      void rx; void rz;
      M.compose(P.set(h.x + ax * h.arm / 2, 3.95, h.z + az * h.arm / 2), new THREE.Quaternion().setFromAxisAngle(Y, h.ns ? 0 : Math.PI / 2), new THREE.Vector3(Math.max(0.01, h.arm), 1, 1)); arm.setMatrixAt(i, M);
      const spots = [[h.x, 3.2, h.z], [h.x + ax * h.arm, 3.55, h.z + az * h.arm]];
      spots.forEach((sp, j) => {
        const vis = j === 0 || h.arm > 0; const sc = vis ? S : new THREE.Vector3(0.0001, 0.0001, 0.0001);
        M.compose(P.set(sp[0], sp[1], sp[2]), Q, sc); box.setMatrixAt(i * 2 + j, M);
        for (let c = 0; c < 3; c++) {
          M.compose(P.set(sp[0] + fx * 0.14, sp[1] + LY[c], sp[2] + fz * 0.14), Q, sc); this.lamps[c].setMatrixAt(i * 2 + j, M);
        }
      });
    });
    [pole, arm, box, ...this.lamps].forEach((m) => { m.frustumCulled = false; m.castShadow = m !== this.lamps[0] && m !== this.lamps[1] && m !== this.lamps[2]; group.add(m); });
    this.col = { on: [new THREE.Color(0xff2a1a), new THREE.Color(0xffb000), new THREE.Color(0x2bff6a)], off: [new THREE.Color(0x3a0d0a), new THREE.Color(0x3a2c08), new THREE.Color(0x0b2a14)] };
    this.lamps.forEach((m) => { for (let i = 0; i < n * 2; i++) m.setColorAt(i, this.col.off[0]); });
    this.last = '';
    this._paint();
  }
  _paint() {
    let sig = '';
    this.heads.forEach((h) => { sig += this.state(h.k, h.ns); });
    if (sig === this.last) return; this.last = sig;
    this.heads.forEach((h, i) => {
      const st = sig[i], on = [st === 'r', st === 'y', st === 'g'];
      for (let c = 0; c < 3; c++) for (let j = 0; j < 2; j++) this.lamps[c].setColorAt(i * 2 + j, on[c] ? this.col.on[c] : this.col.off[c]);
    });
    this.lamps.forEach((m) => { m.instanceColor.needsUpdate = true; });
  }
  update(dt) { this.t += dt; this._paint(); }
}

// ---------------- Пешеходы ----------------
// Ходят по тротуарам вдоль дорог; на углу — идут дальше через улицу по переходу, сворачивают или разворачиваются.
// На светофоре ждут своего зелёного, без светофора — пока машины не проедут. От машины игрока отскакивают.
// одежда: мужчины — рубашки/куртки/спортивки, брюки, тёмные волосы, иногда кепка или тюбетейка;
// женщины — длинная юбка/платье и платок; дети — поменьше. Кожа и цвета — разные.
const PED_SHIRT = [0x2d3e55, 0x6b2020, 0xe6e6e0, 0x2f4f2f, 0x141414, 0x7a6a4f, 0x3b5f8a, 0x8a3b6b, 0xc9a227, 0x4a4a4a, 0x1f2b44, 0x5e4632, 0xd9d4c5, 0x8b1e2e, 0x2a6b6b];
const PED_JACKET = [0x161616, 0x23272e, 0x3a3027, 0x2b3a2a, 0x4a3b2c, 0x1d2638];
const PED_PANTS = [0x1b1d22, 0x2c3440, 0x3b3226, 0x111111, 0x4d4d52, 0x2a3a55];
const PED_DRESS = [0x1a1a1f, 0x23304a, 0x4a2a3a, 0x3b3f2a, 0x5a3b2a, 0x2c2c38, 0x6b4f6b, 0x30455a];
const PED_SCARF = [0x111111, 0xf2efe8, 0xd8c8a8, 0x6d7f9a, 0xa07a8c, 0x3a4a3a, 0xc9b28a, 0x2b2b3d, 0x8a5a4a];
const PED_SKIN = [0xe6c3a2, 0xd8b090, 0xc69a74, 0xb5835d, 0xe2c0a0, 0xa8754f];
const PED_HAIR = [0x161210, 0x241a14, 0x3a2a1c, 0x101010, 0x5a4a3a];
const PED_HAT = [0x111111, 0x2a2a2a, 0x3a3a46, 0xe8e4da, 0x1e3a2e];

class Pedestrians {
  constructor(scene) {
    this.scene = scene; this.peds = []; this.max = 0; this.lanes = null; this.t = 0;
    const N = this.cap = 80;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 }); mat.userData.snowMul = 0;
    const mk = (geo) => { const m = new THREE.InstancedMesh(geo, mat, N);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3);   // буфер цветов на всех (setColorAt создаёт его по count, а count = 0 → были чёрные)
      m.count = 0; m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };
    const leg = new THREE.BoxGeometry(0.15, 0.82, 0.17); leg.translate(0, -0.41, 0);
    const armG = new THREE.BoxGeometry(0.11, 0.66, 0.12); armG.translate(0, -0.33, 0);
    const hair = new THREE.SphereGeometry(0.138, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const hat = new THREE.CylinderGeometry(0.135, 0.14, 0.1, 10); hat.translate(0, 0.08, 0);
    const scarf = new THREE.SphereGeometry(0.16, 12, 9); scarf.scale(1, 1.08, 1.02); scarf.translate(0, -0.01, -0.035);
    const skirt = new THREE.CylinderGeometry(0.2, 0.32, 0.92, 12); skirt.translate(0, -0.46, 0);
    this.parts = {
      body: mk(new THREE.BoxGeometry(0.44, 0.62, 0.25)), head: mk(new THREE.SphereGeometry(0.13, 10, 8)),
      legL: mk(leg), legR: mk(leg), armL: mk(armG), armR: mk(armG),
      hair: mk(hair), hat: mk(hat), scarf: mk(scarf), skirt: mk(skirt), phone: mk(new THREE.BoxGeometry(0.075, 0.14, 0.018)),
    };
    this.phoneCol = new THREE.Color(0x15171c); this.watch = null;
    // цвета у инстансов — сразу, до первой отрисовки (иначе шейдер соберётся без них и все будут белыми)

    this.group = new THREE.Group(); Object.values(this.parts).forEach((m) => this.group.add(m)); scene.add(this.group);
    this._tmp = new THREE.Vector3(); this._yAxis = new THREE.Vector3(0, 1, 0); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._e = new THREE.Euler();
  }
  configure(level, isTouch) { this.max = level === 0 ? 0 : level === 1 ? (isTouch ? 22 : 32) : (isTouch ? 40 : 70); }
  setMap(map) { this.peds = []; this.lanes = map && map.lanes ? map.lanes : null; this.tl = map ? map.tl : null; }
  // точка на тротуаре: дорога li, сторона s (±1), позиция t
  _pt(li, s, t) { const L = this.lanes[li], o = L.hw + (L.walk || 3) * 0.5; return L.ns ? [L.c + s * o, t] : [t, L.c + s * o]; }
  _spawn(px, pz) {
    for (let k = 0; k < 15; k++) {
      const li = Math.floor(Math.random() * this.lanes.length), L = this.lanes[li];
      const t = L.a + 5 + Math.random() * (L.b - L.a - 10), s = Math.random() < 0.5 ? 1 : -1;
      // не на перекрёстке
      if (L.cross.some((c) => Math.abs(c.t - t) < this.lanes[c.o].hw + 4)) continue;
      const [x, z] = this._pt(li, s, t), d = Math.hypot(x - px, z - pz);
      if (d < 35 || d > 150) continue;
      const pick = (a) => new THREE.Color(a[Math.floor(Math.random() * a.length)]);
      const r = Math.random(), woman = r < 0.38, kid = Math.random() < 0.14;
      const top = !woman && Math.random() < 0.35 ? pick(PED_JACKET) : pick(PED_SHIRT);
      this.peds.push({ li, s, t, dir: Math.random() < 0.5 ? 1 : -1, x, z, h: 0, v: (kid ? 1.25 : 1.05) + Math.random() * 0.5, mode: 'walk', wait: 0, ph: Math.random() * 6,
        woman, shirt: top, pants: pick(PED_PANTS), skin: pick(PED_SKIN), hair: pick(PED_HAIR),
        dress: pick(PED_DRESS), scarf: pick(PED_SCARF), hat: !woman && Math.random() < 0.3 ? pick(PED_HAT) : null, wide: woman ? 0.9 : 1 + Math.random() * 0.15,
        scale: kid ? 0.6 + Math.random() * 0.12 : (woman ? 0.9 : 0.95) + Math.random() * 0.12, dx: 0, dz: 0 });
      return;
    }
  }
  // переход через дорогу Q по ходу движения: можно ли идти
  _canCross(p, cr, cars) {
    const k = this.tl ? this.tl.find(p.li, cr.o) : -1;
    if (k >= 0) {   // светофор: идём на зелёный для своей оси (параллельные машины едут, поперечные стоят)
      const L = this.lanes[p.li], Q = this.lanes[cr.o];
      return this.tl.state(k, L.ns) === 'g' && this.tl.greenLeft(k, L.ns) > (Q.hw * 2 + 4) / p.v;
    }
    // без светофора — нет машин рядом с переходом
    const [cx, cz] = this._pt(p.li, p.s, cr.t);
    return !cars.some((c) => c.v > 0.5 && Math.hypot(c.x - cx, c.z - cz) < 22);
  }
  update(dt, veh, cars) {
    if (!this.lanes || !this.max) { this._draw(0); this.peds = []; return; }
    this.t += dt;
    const px = veh.x, pz = veh.z, pv = Math.hypot(veh.u, veh.v), vfx = Math.sin(veh.heading), vfz = Math.cos(veh.heading);
    this.peds = this.peds.filter((p) => Math.hypot(p.x - px, p.z - pz) < 190);
    if (this.peds.length < this.max && Math.random() < 0.3) this._spawn(px, pz);
    while (this.peds.length > this.max) this.peds.pop();
    for (const p of this.peds) {
      const L = this.lanes[p.li];
      let moving = true;
      if (p.mode === 'walk' || p.mode === 'cross') {
        // ближайший угол впереди
        let next = null, best = 1e9;
        for (const cr of L.cross) {
          const Q = this.lanes[cr.o], edge = cr.t - p.dir * (Q.hw + 0.3), ah = (edge - p.t) * p.dir;
          if (ah > -0.01 && ah < best) { best = ah; next = { cr, edge, Q }; }
        }
        if (p.mode === 'walk' && next && best < 0.25) {
          // на углу: дальше через улицу (60%), свернуть (25%), назад (15%)
          const r = Math.random();
          if (r < 0.6 && (p.dir > 0 ? L.b - next.cr.t : next.cr.t - L.a) > next.Q.hw + 10) { p.mode = 'waitX'; p.cross = next.cr; p.wait = 0; }
          else if (r < 0.85) {
            // на тротуар поперечной улицы, уходя от этой дороги
            const [x, z] = this._pt(p.li, p.s, p.t), Q = next.Q;
            p.done = p.li; p.li = next.cr.o; p.t = Q.ns ? z : x;
            p.dir = L.ns ? (Math.sign(x - L.c) || 1) : (Math.sign(z - L.c) || 1);     // уходим от прежней дороги
            p.s = L.ns ? (Math.sign(z - Q.c) || 1) : (Math.sign(x - Q.c) || 1);       // тротуар поперечной улицы на нашей стороне
            const [nx2, nz2] = this._pt(p.li, p.s, p.t); p.dx = p.x - nx2; p.dz = p.z - nz2;   // без рывка: плавно на новую линию
          } else p.dir *= -1;
        }
        if (p.mode === 'cross' && p.cross) {
          const far = p.cross.t + p.dir * (this.lanes[p.cross.o].hw + 0.6);
          if ((p.t - far) * p.dir > 0) { p.mode = 'walk'; p.done = p.cross.o; p.cross = null; }
        }
        // конец улицы — назад
        if (p.t < L.a + 2 && p.dir < 0) p.dir = 1; else if (p.t > L.b - 2 && p.dir > 0) p.dir = -1;
      }
      if (p.mode === 'waitX') {
        moving = false; p.wait += dt;
        if (this._canCross(p, p.cross, cars) || p.wait > 25) { p.mode = 'cross'; }
      }
      if (p.mode === 'cross') {
        // на переходе: если машина уже вплотную — притормозить
        moving = !cars.some((c) => c.v > 3 && Math.hypot(c.x - p.x, c.z - p.z) < 4);
      }
      // кортеж рядом — остановиться, повернуться и снимать на телефон
      p.film = 0;
      if (this.watch && p.mode === 'walk') { let bd = 30 * 30, fw = null; for (const w of this.watch) { const d = (w[0] - p.x) ** 2 + (w[1] - p.z) ** 2; if (d < bd) { bd = d; fw = w; } } if (fw) { p.film = 1; moving = false; p.fx = fw[0]; p.fz = fw[1]; } }
      if (moving) p.t += p.dir * p.v * dt * (p.mode === 'cross' ? 1.25 : 1);
      // уворот от машины игрока: если едет на пешехода — отпрыгнуть вбок
      const ex = p.x - px, ez = p.z - pz, ah = ex * vfx + ez * vfz, lat = ex * vfz - ez * vfx;
      if (pv > 3 && ah > -1 && ah < 4 + pv * 0.7 && Math.abs(lat) < 2.2) {
        const sgn = lat >= 0 ? 1 : -1; p.dx += vfz * sgn * 6 * dt; p.dz += -vfx * sgn * 6 * dt; p.jump = 0.35;
      } else { p.dx *= Math.exp(-dt * 1.5); p.dz *= Math.exp(-dt * 1.5); }
      const [bx, bz] = this._pt(p.li, p.s, p.t);
      const nx = bx + p.dx, nz = bz + p.dz;
      const mv = Math.hypot(nx - p.x, nz - p.z);
      if (p.film) { const th = Math.atan2(p.fx - p.x, p.fz - p.z); let dh = th - p.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); p.h += dh * Math.min(1, dt * 5); }
      else if (mv > 1e-4) { const th = Math.atan2(nx - p.x, nz - p.z); let dh = th - p.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); p.h += dh * Math.min(1, dt * 10); }
      p.x = nx; p.z = nz; p.spd = mv / Math.max(dt, 1e-3);
      if (p.jump > 0) p.jump -= dt;
      // если всё же задел — оттолкнуть
      const d = Math.hypot(p.x - px, p.z - pz);
      if (d < 1.6) { const k = (1.6 - d) / Math.max(d, 0.01); p.dx += (p.x - px) * k; p.dz += (p.z - pz) * k; }
      p.ph += dt * p.spd * 4.2;
    }
    this._draw(this.peds.length);
  }
  // машины трафика считают пешеходов на проезжей части препятствием
  inRoad() { return this.peds.filter((p) => p.mode === 'cross'); }
  _draw(n) {
    const P = this.parts, M = this._m, q = this._q, q2 = this._q2, v = this._v, s = this._s, e = this._e, Z = new THREE.Vector3(0, 0, 0);
    for (const k in P) P[k].count = n;
    for (let i = 0; i < n; i++) {
      const p = this.peds[i], sc = p.scale, sw = Math.min(1, p.spd / 1.2) * Math.sin(p.ph) * 0.55, hop = p.jump > 0 ? Math.sin((0.35 - p.jump) / 0.35 * Math.PI) * 0.25 : 0;
      q.setFromAxisAngle(this._yAxis, p.h);
      const base = hop + Math.abs(Math.cos(p.ph)) * 0.03 * Math.min(1, p.spd);
      const put = (mesh, lx, ly, lz, swing, col, show = true, sx = 1) => {
        v.set(lx * sc, ly * sc + base, lz * sc).applyQuaternion(q).add(this._tmp.set(p.x, 0, p.z));
        e.set(swing, 0, 0); q2.setFromEuler(e).premultiply(q);
        if (show) s.set(sc * sx, sc, sc); else s.copy(Z);
        M.compose(v, q2, s); mesh.setMatrixAt(i, M); mesh.setColorAt(i, col);
      };
      const w = p.woman;
      put(P.legL, 0.11, 0.84, 0, sw, p.pants, !w); put(P.legR, -0.11, 0.84, 0, -sw, p.pants, !w);
      put(P.skirt, 0, 0.94, 0, 0, p.dress, w);
      put(P.body, 0, 1.15, 0, 0, w ? p.dress : p.shirt, true, p.wide); put(P.head, 0, 1.6, 0, 0, p.skin);
      put(P.armL, 0.29 * p.wide, 1.43, 0, -sw * 0.8, w ? p.dress : p.shirt); put(P.armR, -0.29 * p.wide, 1.43, 0, p.film ? -1.55 : sw * 0.8, w ? p.dress : p.shirt);
      put(P.phone, -0.29 * p.wide, 1.43 + Math.cos(-1.55) * -0.7, -Math.sin(-1.55) * -0.7 * -1, -1.55 + Math.PI / 2, this.phoneCol, !!p.film);
      put(P.hair, 0, 1.61, -0.005, 0, p.hair, !w && !p.hat);
      put(P.hat, 0, 1.63, 0, 0, p.hat || p.hair, !w && !!p.hat);
      put(P.scarf, 0, 1.6, 0, 0, p.scarf, w);
    }
    for (const k in P) { P[k].instanceMatrix.needsUpdate = true; if (P[k].instanceColor) P[k].instanceColor.needsUpdate = true; }
  }
}

// ===================================================== ЛЮДИ НА МЕСТАХ (толпы, выступления)
// Стоят/сидят/болтают у фонтанов, мечетей, кафе, на остановках; у Grozny Mall — лайкеры с задним сальто и круг лезгинки.
// Когда мимо едет кортеж — поворачиваются и снимают на телефон. Рисуются те же простые фигуры, что и прохожие (InstancedMesh),
// но с поворотом всего тела (сальто) и руками в стороны (лезгинка).
// kind: flip — сальто назад; lezg / lezgF — танцоры лезгинки (ходят по кругу); clap — хлопают; film — снимают на телефон;
//       talk — болтают; sit — сидят; stand — стоят; run — дети бегают кругами
class Crowds {
  constructor(scene, cap = 110) {
    this.scene = scene; this.list = []; this.t = 0; this.watch = null; this.cheer = 0;   // cheer > 0 — болельщики на трибунах встают и хлопают
    const N = this.cap = cap;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 }); mat.userData.snowMul = 0;   // люди не белеют от снега
    const mk = (geo) => { const m = new THREE.InstancedMesh(geo, mat, N);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3);
      m.count = 0; m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };
    const leg = new THREE.BoxGeometry(0.15, 0.82, 0.17); leg.translate(0, -0.41, 0);
    const upG = new THREE.BoxGeometry(0.115, 0.35, 0.125); upG.translate(0, -0.175, 0);   // плечо
    const loG = new THREE.BoxGeometry(0.1, 0.34, 0.11); loG.translate(0, -0.17, 0);       // предплечье (сгибается в локте)
    const hair = new THREE.SphereGeometry(0.138, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const hat = new THREE.CylinderGeometry(0.135, 0.14, 0.1, 10); hat.translate(0, 0.08, 0);
    const scarf = new THREE.SphereGeometry(0.16, 12, 9); scarf.scale(1, 1.08, 1.02); scarf.translate(0, -0.01, -0.035);
    const skirt = new THREE.CylinderGeometry(0.2, 0.32, 0.92, 12); skirt.translate(0, -0.46, 0);
    const phone = new THREE.BoxGeometry(0.075, 0.14, 0.018);
    this.parts = { body: mk(new THREE.BoxGeometry(0.44, 0.62, 0.25)), head: mk(new THREE.SphereGeometry(0.13, 10, 8)), legL: mk(leg), legR: mk(leg), upL: mk(upG), upR: mk(upG), loL: mk(loG), loR: mk(loG),
      hair: mk(hair), hat: mk(hat), scarf: mk(scarf), skirt: mk(skirt), phone: mk(phone) };
    this.group = new THREE.Group(); Object.values(this.parts).forEach((m) => this.group.add(m)); scene.add(this.group);
    this._m = new THREE.Matrix4(); this._qy = new THREE.Quaternion(); this._qf = new THREE.Quaternion(); this._qr = new THREE.Quaternion(); this._qp = new THREE.Quaternion();
    this._v = new THREE.Vector3(); this._w = new THREE.Vector3(); this._s = new THREE.Vector3(); this._e = new THREE.Euler(); this._X = new THREE.Vector3(1, 0, 0); this._Y = new THREE.Vector3(0, 1, 0);
    this.phoneCol = new THREE.Color(0x15171c); this.vis = [];
  }
  // временные люди (задания): добавить / убрать
  addTemp(c) { const o = this._make(c); this.list.push(o); return o; }
  removeTemp(o) { const i = this.list.indexOf(o); if (i >= 0) this.list.splice(i, 1); }
  setMap(map) { this.list = (map && map.crowds ? map.crowds : []).map((c) => this._make(c)); }
  _make(c) {
    const pick = (a) => new THREE.Color(a[Math.floor(Math.random() * a.length)]);
    {
      const woman = c.kind === 'lezgF' || (c.kind !== 'flip' && c.kind !== 'lezg' && c.woman !== false && Math.random() < (c.women || 0.3));
      const kid = c.kind === 'run' || (!woman && c.kind !== 'flip' && c.kind !== 'lezg' && Math.random() < (c.kids || 0.08));
      const sporty = c.kind === 'flip';
      return Object.assign({ ph: Math.random() * 10, woman, kid, h: c.h || 0, x0: c.x, z0: c.z, x: c.x, z: c.z,
        shirt: c.fanCol != null ? new THREE.Color(c.fanCol) : sporty ? pick([0xf2f2f2, 0x141414, 0xd23a3a, 0x2a6fd0, 0xf0b21a]) : c.kind === 'lezg' ? new THREE.Color(0x141414) : pick(PED_SHIRT),
        pants: c.kind === 'lezg' ? new THREE.Color(0x141414) : pick(PED_PANTS), skin: pick(PED_SKIN), hair: pick(PED_HAIR),
        dress: c.dressCol != null ? new THREE.Color(c.dressCol) : c.kind === 'lezgF' ? pick([0xf2efe8, 0x8b1e2e, 0x1f2b44]) : pick(PED_DRESS), scarf: pick(PED_SCARF),
        hat: c.kind === 'lezg' ? new THREE.Color(0x2a2a2a) : (!woman && Math.random() < 0.25 ? pick(PED_HAT) : null),
        tall: c.kind === 'lezg' ? 1.6 : 1, scale: kid ? 0.62 + Math.random() * 0.1 : (woman ? 0.9 : 0.95) + Math.random() * 0.12, wide: woman ? 0.9 : 1 + Math.random() * 0.12 }, c);
    }
  }
  update(dt, cam) {
    this.t += dt; if (this.cheer > 0) this.cheer -= dt;
    const P = this.parts, cx = cam.position.x, cz = cam.position.z;
    // рисуем ближайших (до 120 м), не больше cap
    const vis = this.vis; vis.length = 0;
    for (const p of this.list) { const d = (p.x0 - cx) ** 2 + (p.z0 - cz) ** 2; if (d < 120 * 120) vis.push([d, p]); }
    if (vis.length > this.cap) { vis.sort((a, b) => a[0] - b[0]); vis.length = this.cap; }
    const W = this.watch;
    let n = 0;
    for (const [, p] of vis) {
      // кортеж рядом — все поворачиваются и снимают (кроме выступающих)
      let filming = p.kind === 'film', face = null;
      if (W && p.kind !== 'flip' && p.kind !== 'lezg' && p.kind !== 'lezgF' && p.kind !== 'fan') {
        let bd = 32 * 32; for (const w of W) { const d = (w[0] - p.x) ** 2 + (w[1] - p.z) ** 2; if (d < bd) { bd = d; face = w; } }
        if (face) filming = true;
      }
      this._pose(p, dt, face, filming);
      this._draw(n++, p);
    }
    for (const k in P) { P[k].count = n; P[k].instanceMatrix.needsUpdate = true; if (P[k].instanceColor) P[k].instanceColor.needsUpdate = true; }
  }
  // поза: позиция, поворот, сальто, ноги/руки
  _pose(p, dt, face, filming) {
    const t = this.t + p.ph, k = p.kind;
    const ps = p.pose || (p.pose = {}); ps.lift = 0; ps.flip = 0; ps.legL = 0; ps.legR = 0; ps.armL = [0, 0]; ps.armR = [0, 0]; ps.elbL = [-0.15, 0]; ps.elbR = [-0.15, 0]; ps.sit = 0; ps.phone = false;
    if (k === 'flip') {   // сальто назад: стоит → присел → прыжок с оборотом → приземлился (цикл 3,4 с)
      const T = 3.4, c = ((t % T) + T) % T;
      if (c < 0.9) { ps.armL = [-0.2 + Math.sin(t * 3) * 0.1, 0.15]; ps.armR = [-0.2, -0.15]; }
      else if (c < 1.15) { const s = (c - 0.9) / 0.25; ps.lift = -0.28 * s; ps.armL = [0.9 * s, 0.1]; ps.armR = [0.9 * s, -0.1]; ps.legL = ps.legR = -0.7 * s; }
      else if (c < 1.85) { const s = (c - 1.15) / 0.7, e = s * s * (3 - 2 * s); ps.lift = 4 * 1.35 * s * (1 - s) - 0.28 * (1 - s); ps.flip = -Math.PI * 2 * e; ps.armL = [-2.6, 0.25]; ps.armR = [-2.6, -0.25]; ps.legL = ps.legR = -1.2 * Math.sin(s * Math.PI); }
      else if (c < 2.1) { const s = (c - 1.85) / 0.25; ps.lift = -0.25 * (1 - s); ps.legL = ps.legR = -0.6 * (1 - s); ps.armL = [-1.4 * (1 - s), 0.9 * (1 - s)]; ps.armR = [-1.4 * (1 - s), -0.9 * (1 - s)]; }
      else { ps.armL = [0, 0.1]; ps.armR = [0, -0.1]; }
      p.h = p.face != null ? p.face : p.h;
    } else if (k === 'lezg' || k === 'lezgF') {   // лезгинка: по кругу, частые шаги; парень — руки в стороны (одна вверх-вбок), девушка плывёт
      const om = (k === 'lezg' ? 0.9 : 0.55) * (p.dirc || 1), a = (p.a0 || 0) + t * om, R = p.r || 2.2;
      p.x = p.cx + Math.cos(a) * R; p.z = p.cz + Math.sin(a) * R;
      p.h = Math.atan2(-Math.sin(a) * om, Math.cos(a) * om) + (k === 'lezg' && Math.floor(t / 2.5) % 3 === 2 ? t * 9 : 0);   // иногда кружится
      if (k === 'lezg') {
        // ноги: частые шаги на носках, колено высоко
        const st = Math.sin(t * 11); ps.legL = Math.max(-0.2, st) * 1.0 - 0.1; ps.legR = Math.max(-0.2, -st) * 1.0 - 0.1; ps.lift = 0.06 + Math.abs(st) * 0.1;
        // руки: одна вытянута в сторону на уровне плеча (кисть чуть вверх), другая согнута в локте перед грудью; меняются местами.
        // каждые несколько тактов — обе руки вверх, согнуты в локтях (как с кинжалами)
        const ph = (t % 6) / 6, side = Math.floor(t / 1.5) % 2;
        if (ph > 0.83) { ps.armL = [-0.2, 2.5]; ps.elbL = [0, -1.1]; ps.armR = [-0.2, -2.5]; ps.elbR = [0, 1.1]; }
        else if (side) { ps.armL = [-0.1, 1.55]; ps.elbL = [0, 0.25]; ps.armR = [-1.35, -0.25]; ps.elbR = [0, 1.55]; }
        else { ps.armR = [-0.1, -1.55]; ps.elbR = [0, -0.25]; ps.armL = [-1.35, 0.25]; ps.elbL = [0, -1.55]; }
      } else { const st = Math.sin(t * 7); ps.legL = st * 0.15; ps.legR = -st * 0.15; ps.armL = [-0.35, 1.15]; ps.elbL = [0, 0.45]; ps.armR = [-0.2, -1.25 + Math.sin(t * 1.3) * 0.15]; ps.elbR = [0, -0.5]; }   // девушка: руки плавно в стороны, кисти чуть вверх
    } else if (k === 'walk') {   // ходит по двору туда-обратно между двумя точками
      const dx = p.wx - p.x0, dz = p.wz - p.z0, L = Math.hypot(dx, dz) || 1, per = 2 * L / (p.spd || 1.2), c = ((t % per) + per) % per, there = c < per / 2, f = there ? c / (per / 2) : 2 - c / (per / 2);
      p.x = p.x0 + dx * f; p.z = p.z0 + dz * f; p.h = Math.atan2(there ? dx : -dx, there ? dz : -dz);
      const st = Math.sin(t * 6.5); ps.legL = st * 0.5; ps.legR = -st * 0.5; ps.armL = [-st * 0.4, 0.06]; ps.armR = [st * 0.4, -0.06];
    } else if (k === 'run') {   // дети бегают кругами
      const a = (p.a0 || 0) + t * 1.6 * (p.dirc || 1), R = p.r || 3;
      p.x = p.cx + Math.cos(a) * R; p.z = p.cz + Math.sin(a) * R; p.h = Math.atan2(-Math.sin(a) * (p.dirc || 1), Math.cos(a) * (p.dirc || 1));
      const st = Math.sin(t * 12); ps.legL = st * 0.8; ps.legR = -st * 0.8; ps.armL = [-st * 0.9, 0.1]; ps.armR = [st * 0.9, -0.1]; ps.lift = Math.abs(st) * 0.08;
    } else if (k === 'clap') {
      const c = Math.sin(t * 15) * 0.18; ps.armL = [-0.75, 0.3]; ps.elbL = [-0.7, -0.75 - c]; ps.armR = [-0.75, -0.3]; ps.elbR = [-0.7, 0.75 + c]; ps.lift = Math.abs(Math.sin(t * 7.5)) * 0.03;
      if (p.cx != null) p.h = Math.atan2(p.cx - p.x, p.cz - p.z);
    } else if (k === 'fan') {   // болельщик: сидит; во время дрифта на поле — встаёт, хлопает над головой, подпрыгивает
      if (this.cheer > 0) { const c = Math.sin(t * 13) * 0.2; ps.armL = [-0.4, 2.6]; ps.elbL = [0, -0.9 - c]; ps.armR = [-0.4, -2.6]; ps.elbR = [0, 0.9 + c]; ps.lift = Math.max(0, Math.sin(t * 6.5)) * 0.28; }
      else { ps.sit = 1; ps.armL = [-0.35, 0.1]; ps.elbL = [-0.9, 0]; ps.armR = [-0.35, -0.1]; ps.elbR = [-0.9, 0]; }
    } else if (k === 'wave') {   // машет рукой: «я здесь!»
      ps.armR = [-0.3, -2.7]; ps.elbR = [0, 0.4 + Math.sin(t * 9) * 0.5]; ps.armL = [0, 0.06];
    } else if (k === 'sit') { ps.sit = 1; ps.armL = [-0.35, 0.1]; ps.elbL = [-0.9, 0]; ps.armR = [-0.35, -0.1]; ps.elbR = [-0.9 + Math.sin(t * 0.9) * 0.2, 0]; }
    else if (k === 'talk') { const g = Math.max(0, Math.sin(t * 1.7)); ps.armL = [-0.35 * g, 0.12]; ps.elbL = [-1.1 * g - 0.1, 0]; ps.armR = [-0.1 + Math.sin(t * 1.1) * 0.1, -0.1]; }
    else { ps.armL = [0, 0.06]; ps.armR = [0, -0.06]; }
    if (filming && k !== 'flip' && k !== 'lezg' && k !== 'lezgF') {
      ps.armR = [-1.2, -0.2]; ps.elbR = [-0.55, 0.15]; ps.phone = true;
      if (face) p.h += Math.atan2(Math.sin(Math.atan2(face[0] - p.x, face[1] - p.z) - p.h), Math.cos(Math.atan2(face[0] - p.x, face[1] - p.z) - p.h)) * Math.min(1, dt * 4);
      else if (p.tx != null) p.h = Math.atan2(p.tx - p.x, p.tz - p.z);
    } else if (k === 'talk' || k === 'stand' || k === 'sit' || k === 'wave') { if (p.tx != null) p.h = Math.atan2(p.tx - p.x, p.tz - p.z); }
  }
  _draw(i, p) {
    const P = this.parts, ps = p.pose, sc = p.scale, M = this._m, v = this._v, w = this._w, s = this._s, e = this._e;
    const qy = this._qy.setFromAxisAngle(this._Y, p.h), qf = this._qf.setFromAxisAngle(this._X, ps.flip), pivot = 1.0 * sc;
    const sitDrop = ps.sit * 0.42;
    // точка тела (lx,ly,lz) → мир: вокруг таза — сальто, потом поворот, потом позиция
    const put = (mesh, lx, ly, lz, ex, ez, col, show = true, sx = 1, sy = 1, ey = 0) => {
      v.set(lx * sc, ly * sc - sitDrop - pivot, lz * sc).applyQuaternion(qf); v.y += pivot; v.applyQuaternion(qy);
      v.x += p.x; v.y += ps.lift + (p.y || 0); v.z += p.z;
      e.set(ex, ey, ez); this._qr.setFromEuler(e); this._qp.copy(qy).multiply(qf).multiply(this._qr);
      if (show) s.set(sc * sx, sc * sy, sc); else s.set(0, 0, 0);
      M.compose(v, this._qp, s); mesh.setMatrixAt(i, M); mesh.setColorAt(i, col);
    };
    const wo = p.woman, legSit = -1.45 * ps.sit;
    put(P.legL, 0.11, 0.84, 0, ps.legL + legSit, 0, p.pants, !wo); put(P.legR, -0.11, 0.84, 0, ps.legR + legSit, 0, p.pants, !wo);
    put(P.skirt, 0, 0.94, ps.sit * 0.18, 0, 0, p.dress, wo, 1, 1 - ps.sit * 0.45);
    put(P.body, 0, 1.15, 0, 0, 0, wo ? p.dress : p.shirt, true, p.wide); put(P.head, 0, 1.6, 0, 0, 0, p.skin);
    // руки: плечо от плечевого сустава, предплечье — от локтя (поворот локтя в системе плеча)
    const sleeve = wo ? p.dress : p.shirt, qu = this._qu || (this._qu = new THREE.Quaternion()), qe = this._qe || (this._qe = new THREE.Quaternion()), el = this._el || (this._el = new THREE.Vector3());
    const arm = (up, lo, sx, a, eb) => {
      put(up, sx, 1.43, 0, a[0], a[1], sleeve);
      e.set(a[0], 0, a[1]); qu.setFromEuler(e); el.set(0, -0.35, 0).applyQuaternion(qu);                       // где локоть
      e.set(eb[0], 0, eb[1]); qe.setFromEuler(e); qe.premultiply(qu);                                         // поворот предплечья
      this._e2 = this._e2 || new THREE.Euler(); this._e2.setFromQuaternion(qe);
      put(lo, sx + el.x, 1.43 + el.y, el.z, this._e2.x, this._e2.z, sleeve, true, 1, 1, this._e2.y);
      return qe;
    };
    arm(P.upL, P.loL, 0.29 * p.wide, ps.armL, ps.elbL);
    const qR = arm(P.upR, P.loR, -0.29 * p.wide, ps.armR, ps.elbR).clone();
    put(P.hair, 0, 1.61, -0.005, 0, 0, p.hair, !wo && !p.hat);
    put(P.hat, 0, 1.63, 0, 0, 0, p.hat || p.hair, !wo && !!p.hat, 1, p.tall);
    put(P.scarf, 0, 1.6, 0, 0, 0, p.scarf, wo);
    // телефон в правой руке: кисть = плечо + поворот руки × (0, -0.68, 0)
    e.set(ps.armR[0], 0, ps.armR[1]); this._qr.setFromEuler(e); w.set(0, -0.35, 0).applyQuaternion(this._qr);
    const w2 = new THREE.Vector3(0, -0.36, 0).applyQuaternion(qR); w.add(w2);
    put(P.phone, -0.29 * p.wide + w.x, 1.43 + w.y, w.z + 0.02, ps.armR[0] + ps.elbR[0] + Math.PI / 2, 0, this.phoneCol, ps.phone);
  }
}

// компании людей на тротуарах любой карты: у перекрёстков болтают (2–4 чел.), ждут переход; dist — не ближе к старту
function autoCrowds(lanes, n, avoid) {
  const out = [], R = Math.random;
  for (let k = 0, tries = 0; k < n && tries < n * 20; tries++) {
    const L = lanes[Math.floor(R() * lanes.length)]; if (!L.cross || !L.cross.length) continue;
    const cr = L.cross[Math.floor(R() * L.cross.length)], Q = lanes[cr.o], sd = R() < 0.5 ? -1 : 1, s = R() < 0.5 ? -1 : 1;
    const t = cr.t + sd * (Q.hw + (Q.walk || 3) + 6 + R() * 14); if (t < L.a + 4 || t > L.b - 4) continue;
    const o = L.hw + (L.walk || 3) * 0.72, x = L.ns ? L.c + s * o : t, z = L.ns ? t : L.c + s * o;
    if (avoid && avoid(x, z)) continue;
    const m = 2 + Math.floor(R() * 3);
    for (let j = 0; j < m; j++) { const a = j / m * Math.PI * 2 + R(), r = 0.55 + R() * 0.2; out.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, kind: R() < 0.15 ? 'stand' : 'talk', tx: x, tz: z, women: 0.25, kids: 0.12 }); }
    k++;
  }
  return out;
}

// ---------------- Жизнь во дворах: площадки, нарды, бабушки на лавках, футбол, гаражи, бельё, мусорки, прохожие ----------------
// всё — одной сеткой с цветами вершин (1 вызов отрисовки на весь город), люди — через Crowds.
// snowmen — снеговики, видны только когда лежит снег.
function yardLife(group, freeAt, boxes, rnd, count, lowSpec) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const b of boxes) { if (b[0] < x0) x0 = b[0]; if (b[2] > x1) x1 = b[2]; if (b[1] < z0) z0 = b[1]; if (b[3] > z1) z1 = b[3]; }
  const P = [], C = [], N = [], crowds = [], snow = [];
  const col = new THREE.Color();
  const box = (cx, cy, cz, w, h, d, c, ry = 0) => {   // коробка в общую сетку
    col.set(c); const cs = Math.cos(ry), sn = Math.sin(ry), hw = w / 2, hh = h / 2, hd = d / 2;
    const F = [[[1, 0, 0], [[hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd], [hw, -hh, hd]]], [[-1, 0, 0], [[-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd], [-hw, -hh, -hd]]],
      [[0, 1, 0], [[-hw, hh, -hd], [-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd]]], [[0, 0, 1], [[hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd], [-hw, -hh, hd]]], [[0, 0, -1], [[-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd], [hw, -hh, -hd]]]];
    for (const [n, q] of F) {
      const nx = n[0] * cs + n[2] * sn, nz = -n[0] * sn + n[2] * cs;
      for (const i of [0, 1, 2, 0, 2, 3]) { const [x, y, z] = q[i]; P.push(cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs); N.push(nx, n[1], nz); C.push(col.r, col.g, col.b); }
    }
  };
  const solid = (cx, cz, w, d) => boxes.push([cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2]);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const bench = (x, z, ry) => { box(x, 0.45, z, 1.8, 0.08, 0.45, 0x8a5a32, ry); box(x - 0.75 * Math.cos(ry), 0.22, z + 0.75 * Math.sin(ry), 0.1, 0.45, 0.4, 0x2b2b2b, ry); box(x + 0.75 * Math.cos(ry), 0.22, z - 0.75 * Math.sin(ry), 0.1, 0.45, 0.4, 0x2b2b2b, ry); box(x - 0.2 * Math.sin(ry), 0.75, z - 0.2 * Math.cos(ry), 1.8, 0.4, 0.06, 0x8a5a32, ry); };
  const SETS = {
    playground(x, z) {   // песочница, качели, горка, турник, лавка, дети и мамы
      box(x - 3, 0.15, z - 2, 2.6, 0.3, 2.6, 0xd23a3a); box(x - 3, 0.2, z - 2, 2.3, 0.3, 2.3, 0xe8d39a);
      for (const sx of [-1.1, 1.1]) for (const sz of [-0.5, 0.5]) box(x + 2 + sx, 1.1, z - 2 + sz, 0.08, 2.2, 0.08, 0x2a6fd0);
      box(x + 2, 2.2, z - 2, 2.4, 0.1, 1.2, 0x2a6fd0); box(x + 2, 0.55, z - 2, 0.6, 0.06, 0.35, 0xf0b21a);
      for (let k = 0; k < 4; k++) box(x - 2.6 + k * 0.5, 0.3 + k * 0.42, z + 2.6, 0.9, 0.08, 0.9, 0xf0b21a);      // горка ступеньками
      box(x - 0.4, 1.4, z + 2.6, 0.9, 0.08, 0.9, 0xd23a3a); box(x + 0.8, 0.8, z + 2.6, 1.8, 0.08, 0.8, 0x1fa85a, 0);
      box(x + 3, 1.0, z + 2.5, 0.07, 2, 0.07, 0x555555); box(x + 4.4, 1.0, z + 2.5, 0.07, 2, 0.07, 0x555555); box(x + 3.7, 2, z + 2.5, 1.5, 0.06, 0.06, 0x555555);
      bench(x - 5.5, z + 1, Math.PI / 2);
      solid(x - 3, z - 2, 2.6, 2.6); solid(x + 2, z - 2, 2.6, 1.4);
      const n = 2 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) crowds.push({ x, z, kind: 'run', cx: x - 1 + rnd() * 2, cz: z + rnd() * 2 - 1, r: 1.5 + rnd() * 2, a0: rnd() * 6, dirc: rnd() < 0.5 ? 1 : -1 });
      crowds.push({ x: x - 5.4, z: z + 0.6, kind: 'sit', h: Math.PI / 2, women: 0.9 }, { x: x - 4.5, z: z + 3, kind: 'talk', tx: x, tz: z, women: 0.8 });
    },
    nardy(x, z) {        // стол, лавки, двое играют в нарды, рядом смотрят
      box(x, 0.72, z, 1.2, 0.06, 0.8, 0x7a5232); box(x, 0.36, z, 0.12, 0.72, 0.12, 0x3a3a3a); box(x, 0.77, z, 0.5, 0.04, 0.35, 0xc8a060);
      box(x, 0.4, z - 1.0, 1.4, 0.07, 0.35, 0x7a5232); box(x, 0.4, z + 1.0, 1.4, 0.07, 0.35, 0x7a5232);
      box(x, 2.6, z, 3.2, 0.12, 3.2, 0x3f6b4a); for (const sx of [-1.5, 1.5]) for (const sz of [-1.5, 1.5]) box(x + sx, 1.3, z + sz, 0.1, 2.6, 0.1, 0x5a4030);   // беседка
      solid(x, z, 3.2, 3.2);
      crowds.push({ x, z: z - 0.95, kind: 'sit', h: 0, woman: false, kids: 0 }, { x, z: z + 0.95, kind: 'sit', h: Math.PI, woman: false, kids: 0 });
      crowds.push({ x: x + 1.2, z: z + 0.3, kind: 'stand', tx: x, tz: z, woman: false, kids: 0 }); if (rnd() < 0.6) crowds.push({ x: x - 1.25, z: z - 0.2, kind: 'talk', tx: x, tz: z, woman: false, kids: 0 });
    },
    babushki(x, z) {     // две лавки у подъезда, бабушки, урна, клумба
      bench(x, z, 0); bench(x + 2.4, z, 0); box(x + 1.2, 0.35, z - 0.1, 0.35, 0.7, 0.35, 0x3a4a3a);
      box(x + 1.2, 0.2, z + 2, 3, 0.4, 1, 0x9a8a78); box(x + 1.2, 0.45, z + 2, 2.8, 0.1, 0.8, 0x3f7a35);
      for (let k = 0; k < 3; k++) box(x + 0.2 + k * 1, 0.62, z + 2, 0.25, 0.25, 0.25, pick([0xff6b8a, 0xffd23f, 0xff8c3a, 0xffffff]));
      const n = 2 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) crowds.push({ x: x - 0.5 + k * 0.9 + (k > 1 ? 0.6 : 0), z: z + 0.05, kind: 'sit', h: Math.PI, women: 0.95, kids: 0 });
    },
    football(x, z) {     // коробка: поле, бортики, ворота, дети гоняют мяч
      box(x, 0.03, z, 16, 0.04, 10, 0x2f8a46); box(x, 0.06, z, 0.12, 0.02, 10, 0xffffff);
      for (const sx of [-1, 1]) { box(x + sx * 8, 0.5, z, 0.1, 1, 10, 0x2a6fd0); box(x + sx * 7.6, 1, z, 0.08, 2, 3, 0xffffff); box(x + sx * 7.6, 2, z, 0.6, 0.08, 3, 0xffffff); }
      for (const sz of [-1, 1]) box(x, 0.5, z + sz * 5, 16, 1, 0.1, 0x2a6fd0);
      solid(x, z - 5, 16, 0.4); solid(x, z + 5, 16, 0.4); solid(x - 8, z, 0.4, 10); solid(x + 8, z, 0.4, 10);
      const n = 4 + Math.floor(rnd() * 4); for (let k = 0; k < n; k++) crowds.push({ x, z, kind: 'run', cx: x + (rnd() - 0.5) * 8, cz: z + (rnd() - 0.5) * 4, r: 1.2 + rnd() * 2.2, a0: rnd() * 6, dirc: rnd() < 0.5 ? 1 : -1 });
    },
    garages(x, z) {      // ряд гаражей-«ракушек», у одного открыт — мужик с машиной
      const n = 3 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) { const gx = x - (n - 1) * 1.7 + k * 3.4, c = pick([0x7a8590, 0x5a6b55, 0x8a6a4a, 0x6a6a7a, 0x9a9488]);
        box(gx, 1.2, z, 3.2, 2.4, 6, c); box(gx, 1.05, z + 3.02, 2.6, 2.1, 0.05, k === 1 ? 0x111111 : 0x4a4f55); box(gx, 2.45, z, 3.4, 0.1, 6.3, 0x3a3a3a); }
      solid(x, z, n * 3.4, 6.2);
      box(x - (n - 1) * 1.7 + 3.4, 0.62, z + 6, 1.8, 0.7, 4.2, pick([0xd9d4c5, 0x7a1d1d, 0x1d2f4a, 0x3a3f36])); box(x - (n - 1) * 1.7 + 3.4, 1.15, z + 6.2, 1.6, 0.5, 2.1, 0x1b2228);
      solid(x - (n - 1) * 1.7 + 3.4, z + 6, 1.9, 4.4);
      crowds.push({ x: x - (n - 1) * 1.7 + 4.8, z: z + 4.2, kind: 'stand', tx: x, tz: z + 6, woman: false, kids: 0 });
    },
    laundry(x, z) {      // бельё на верёвках
      for (const sx of [-3, 3]) { box(x + sx, 1.2, z - 1, 0.08, 2.4, 0.08, 0x666666); box(x + sx, 1.2, z + 1, 0.08, 2.4, 0.08, 0x666666); }
      for (const sz of [-1, 1]) { box(x, 2.2, z + sz, 6, 0.02, 0.02, 0xdddddd); for (let k = 0; k < 5; k++) box(x - 2.4 + k * 1.2, 1.85, z + sz, 0.8, 0.7, 0.03, pick([0xffffff, 0xff9ac8, 0x8fd3ff, 0xffd23f, 0xd23a3a, 0x7ad08a])); }
      if (rnd() < 0.5) crowds.push({ x: x + 1, z: z + 2, kind: 'stand', tx: x, tz: z, women: 1 });
    },
    trash(x, z) {        // контейнерная площадка
      box(x, 0.05, z, 5.4, 0.1, 2.4, 0x9a9a96); box(x, 1, z - 1.15, 5.4, 2, 0.08, 0x8d8a80);
      for (let k = 0; k < 3; k++) box(x - 1.7 + k * 1.7, 0.65, z, 1.4, 1.3, 1.1, pick([0x2f6b3a, 0x2a5aa0, 0x6a6a6a, 0xd2962a]));
      solid(x, z, 5.4, 2.4);
    },
    walkers(x, z) {      // прохожие идут через двор
      const n = 2 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const a = rnd() * Math.PI * 2, L = 8 + rnd() * 14, wx = x + Math.cos(a) * L, wz = z + Math.sin(a) * L;
        if (!freeAt(wx, wz, 1) || !freeAt((x + wx) / 2, (z + wz) / 2, 1)) continue;
        crowds.push({ x, z, kind: 'walk', wx, wz, spd: 1 + rnd() * 0.5, women: 0.45, kids: 0.15 });
      }
    },
  };
  const W = [['playground', 3], ['nardy', 2], ['babushki', 3], ['football', 1], ['garages', 1.5], ['laundry', 1], ['trash', 1.5], ['walkers', 4]];
  const tot = W.reduce((a, b) => a + b[1], 0);
  const NEED = { playground: 7, nardy: 3, babushki: 3.5, football: 9.5, garages: 9, laundry: 4, trash: 3.5, walkers: 3 };
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 40; tries++) {
    const x = x0 + 20 + rnd() * (x1 - x0 - 40), z = z0 + 20 + rnd() * (z1 - z0 - 40);
    let r = rnd() * tot, kind = W[0][0]; for (const [k, w] of W) { r -= w; if (r <= 0) { kind = k; break; } }
    if (!freeAt(x, z, NEED[kind])) continue;
    // двор = место, окружённое домами: рядом (до 35 м) должны быть стены хотя бы с двух сторон
    let sides = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { for (let d = 8; d <= 35; d += 6) if (!freeAt(x + dx * d, z + dz * d, 1)) { sides++; break; } }
    if (sides < 2) continue;
    SETS[kind](x, z); placed++;
    if (rnd() < 0.35 && freeAt(x + 6, z + 6, 1.5)) snow.push([x + 6, z + 6]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })); mesh.castShadow = !lowSpec; mesh.receiveShadow = true; group.add(mesh);
  // снеговики: 3 шара + морковка; показываем, когда лежит снег
  const sg = new THREE.Group(); sg.visible = false; group.add(sg);
  if (snow.length) {
    const ball = new THREE.SphereGeometry(1, 12, 9), wm = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.9 });
    const balls = new THREE.InstancedMesh(ball, wm, snow.length * 3), nose = new THREE.InstancedMesh(new THREE.ConeGeometry(0.05, 0.3, 6), new THREE.MeshStandardMaterial({ color: 0xff7a1a }), snow.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    snow.forEach(([x, z], i) => {
      const ry = rnd() * 6.28;
      [[0.5, 0.45], [1.2, 0.34], [1.72, 0.24]].forEach(([y, r], k) => { m4.compose(new THREE.Vector3(x, y, z), q.identity(), new THREE.Vector3(r, r, r)); balls.setMatrixAt(i * 3 + k, m4); });
      e.set(Math.PI / 2, ry, 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(x + Math.sin(ry) * 0.25, 1.72, z + Math.cos(ry) * 0.25), q, new THREE.Vector3(1, 1, 1)); nose.setMatrixAt(i, m4);
    });
    balls.castShadow = true; sg.add(balls, nose);
  }
  return { crowds, update() { const on = typeof SNOW_U !== 'undefined' && SNOW_U.value > 0.45; if (sg.visible !== on) sg.visible = on; } };
}

// ===================================================== Город: светофоры и пешеходы (Гудермес)
// Всё дёшево: светофоры — 5 инстанс-мешей на всю карту, пешеходы — 6 инстанс-мешей (тело, голова, руки, ноги).

// ---------------- Светофоры ----------------
// Фазы: «вдоль» (ns) зелёный → жёлтый → все красные → «поперёк» (ew) зелёный → жёлтый → все красные.
const TL_G = 13, TL_Y = 3, TL_R = 1.5, TL_CYCLE = 2 * (TL_G + TL_Y + TL_R);
const TL_PAIRS = [['AV', 'A'], ['AV', 'B'], ['AV', 'C'], ['AV', 'D'], ['AV', 'STN'], ['AV', 'HW'], ['AV', 'ew300'], ['B', 'W2'], ['B', 'E2'], ['C', 'W2'], ['HW', 'W2']];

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
const PED_SHIRT = [0x2d3e55, 0x6b2020, 0xe6e6e0, 0x2f4f2f, 0x111111, 0x7a6a4f, 0x3b5f8a, 0x8a3b6b, 0xc9a227, 0x4a4a4a];
const PED_PANTS = [0x1b1d22, 0x2c3440, 0x3b3226, 0x111111, 0x4d4d52];
const PED_SKIN = [0xd8b090, 0xc69a74, 0xb5835d, 0xe2c0a0];

class Pedestrians {
  constructor(scene) {
    this.scene = scene; this.peds = []; this.max = 0; this.lanes = null; this.t = 0;
    const N = this.cap = 60;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    const mk = (geo) => { const m = new THREE.InstancedMesh(geo, mat, N); m.count = 0; m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };
    const leg = new THREE.BoxGeometry(0.15, 0.82, 0.17); leg.translate(0, -0.41, 0);
    const armG = new THREE.BoxGeometry(0.11, 0.66, 0.12); armG.translate(0, -0.33, 0);
    this.parts = {
      body: mk(new THREE.BoxGeometry(0.44, 0.62, 0.25)), head: mk(new THREE.SphereGeometry(0.13, 10, 8)),
      legL: mk(leg), legR: mk(leg), armL: mk(armG), armR: mk(armG),
    };
    this.group = new THREE.Group(); Object.values(this.parts).forEach((m) => this.group.add(m)); scene.add(this.group);
    this._tmp = new THREE.Vector3(); this._yAxis = new THREE.Vector3(0, 1, 0); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._e = new THREE.Euler();
  }
  configure(level, isTouch) { this.max = level === 0 ? 0 : level === 1 ? (isTouch ? 14 : 20) : (isTouch ? 28 : 45); }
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
      this.peds.push({ li, s, t, dir: Math.random() < 0.5 ? 1 : -1, x, z, h: 0, v: 1.1 + Math.random() * 0.5, mode: 'walk', wait: 0, ph: Math.random() * 6,
        shirt: pick(PED_SHIRT), pants: pick(PED_PANTS), skin: pick(PED_SKIN), scale: 0.92 + Math.random() * 0.16, dx: 0, dz: 0, done: -1 });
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
      if (moving) p.t += p.dir * p.v * dt * (p.mode === 'cross' ? 1.25 : 1);
      // уворот от машины игрока: если едет на пешехода — отпрыгнуть вбок
      const ex = p.x - px, ez = p.z - pz, ah = ex * vfx + ez * vfz, lat = ex * vfz - ez * vfx;
      if (pv > 3 && ah > -1 && ah < 4 + pv * 0.7 && Math.abs(lat) < 2.2) {
        const sgn = lat >= 0 ? 1 : -1; p.dx += vfz * sgn * 6 * dt; p.dz += -vfx * sgn * 6 * dt; p.jump = 0.35;
      } else { p.dx *= Math.exp(-dt * 1.5); p.dz *= Math.exp(-dt * 1.5); }
      const [bx, bz] = this._pt(p.li, p.s, p.t);
      const nx = bx + p.dx, nz = bz + p.dz;
      const mv = Math.hypot(nx - p.x, nz - p.z);
      if (mv > 1e-4) { const th = Math.atan2(nx - p.x, nz - p.z); let dh = th - p.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); p.h += dh * Math.min(1, dt * 10); }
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
    const P = this.parts, M = this._m, q = this._q, q2 = this._q2, v = this._v, s = this._s, e = this._e;
    for (const k in P) P[k].count = n;
    for (let i = 0; i < n; i++) {
      const p = this.peds[i], sc = p.scale, sw = Math.min(1, p.spd / 1.2) * Math.sin(p.ph) * 0.55, hop = p.jump > 0 ? Math.sin((0.35 - p.jump) / 0.35 * Math.PI) * 0.25 : 0;
      q.setFromAxisAngle(this._yAxis, p.h);
      const base = hop + Math.abs(Math.cos(p.ph)) * 0.03 * Math.min(1, p.spd);
      s.set(sc, sc, sc);
      const put = (mesh, lx, ly, lz, swing, col) => {
        v.set(lx * sc, ly * sc + base, lz * sc).applyQuaternion(q).add(this._tmp.set(p.x, 0, p.z));
        e.set(swing, 0, 0); q2.setFromEuler(e).premultiply(q);
        M.compose(v, q2, s); mesh.setMatrixAt(i, M); mesh.setColorAt(i, col);
      };
      put(P.legL, 0.11, 0.84, 0, sw, p.pants); put(P.legR, -0.11, 0.84, 0, -sw, p.pants);
      put(P.body, 0, 1.15, 0, 0, p.shirt); put(P.head, 0, 1.6, 0, 0, p.skin);
      put(P.armL, 0.29, 1.43, 0, -sw * 0.8, p.shirt); put(P.armR, -0.29, 1.43, 0, sw * 0.8, p.shirt);
    }
    for (const k in P) { P[k].instanceMatrix.needsUpdate = true; if (P[k].instanceColor) P[k].instanceColor.needsUpdate = true; }
  }
}

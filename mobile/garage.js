// ===================================================== ГАРАЖ-ЛОББИ: детализированный бокс
// Камера смотрит из (+x,+z) в центр, поэтому детали — на задних стенах x=-R и z=-R.
// Статика — одна сетка с цветами вершин; текстурные щиты — отдельные плоскости.
function buildGarageRoom(garage, turntable, lowSpec) {
  const R = 15, HGT = 7.2;
  const anis = 4;
  const P = [], C = [], N = [];
  const col = new THREE.Color();
  const box = (cx, cy, cz, w, h, d, c, ry = 0) => {
    col.set(c); const cs = Math.cos(ry), sn = Math.sin(ry), hw = w / 2, hh = h / 2, hd = d / 2;
    const F = [[[1, 0, 0], [[hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd], [hw, -hh, hd]]], [[-1, 0, 0], [[-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd], [-hw, -hh, -hd]]],
      [[0, 1, 0], [[-hw, hh, -hd], [-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd]]], [[0, -1, 0], [[-hw, -hh, hd], [-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd]]],
      [[0, 0, 1], [[hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd], [-hw, -hh, hd]]], [[0, 0, -1], [[-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd], [hw, -hh, -hd]]]];
    for (const [n, q] of F) {
      const nx = n[0] * cs + n[2] * sn, nz = -n[0] * sn + n[2] * cs;
      for (const i of [0, 1, 2, 0, 2, 3]) { const [x, y, z] = q[i]; P.push(cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs); N.push(nx, n[1], nz); C.push(col.r, col.g, col.b); }
    }
  };
  // цилиндр (вертикальный или лежачий вдоль x/z) в общую сетку
  const cyl = (cx, cy, cz, r, h, c, seg = 14, axis = 'y', r2 = r) => {
    col.set(c);
    const pt = (a, y, rr) => { const u = Math.cos(a) * rr, v = Math.sin(a) * rr; return axis === 'y' ? [cx + u, cy + y, cz + v] : axis === 'x' ? [cx + y, cy + u, cz + v] : [cx + u, cy + v, cz + y]; };
    const nr = (a) => { const u = Math.cos(a), v = Math.sin(a); return axis === 'y' ? [u, 0, v] : axis === 'x' ? [0, u, v] : [u, v, 0]; };
    const cap = axis === 'y' ? [0, 1, 0] : axis === 'x' ? [1, 0, 0] : [0, 0, 1];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const q = [pt(a0, -h / 2, r), pt(a1, -h / 2, r), pt(a1, h / 2, r2), pt(a0, h / 2, r2)], nn = [nr(a0), nr(a1), nr(a1), nr(a0)];
      for (const k of [0, 2, 1, 0, 3, 2]) { P.push(...q[k]); N.push(...nn[k]); C.push(col.r, col.g, col.b); }
      for (const [s, rr] of [[1, r2], [-1, r]]) {
        const c0 = pt(0, s * h / 2, 0), p0 = pt(a0, s * h / 2, rr), p1 = pt(a1, s * h / 2, rr);
        const tri = s > 0 ? [c0, p1, p0] : [c0, p0, p1];
        for (const v of tri) { P.push(...v); N.push(cap[0] * s, cap[1] * s, cap[2] * s); C.push(col.r, col.g, col.b); }
      }
    }
  };
  const tex = (w, h, draw, rep) => {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = anis;
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  };
  const rnd = (() => { let s = 7; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296; })();
  const mats = [];
  const plane = (w, h, mat, x, y, z, ry = 0, rx = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); garage.add(m); mats.push(mat); return m;
  };

  // ---------- пол: наливной, пятна, швы плит, жёлто-чёрная разметка бокса
  const floorTex = tex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#2a2d33'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 30 + rnd() * 40 | 0; g.fillStyle = `rgba(${v},${v + 2},${v + 6},${0.25 + rnd() * 0.4})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
    for (let i = 0; i < 16; i++) { const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 90; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(8,8,10,0.35)'); gr.addColorStop(1, 'rgba(8,8,10,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * (0.5 + rnd() * 0.5), rnd() * 3, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2);
    g.strokeStyle = 'rgba(255,255,255,0.04)'; g.lineWidth = 1; g.strokeRect(4, 4, w - 8, h - 8);
  }, [8, 8]);
  const floorM = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.32, metalness: 0.15 });
  const floor = plane(R * 2 + 12, R * 2 + 12, floorM, 0, 0, 0, 0, -Math.PI / 2); floor.receiveShadow = true;
  // разметка: жёлтая рамка бокса и «зебра» у ворот
  const stripeM = new THREE.MeshStandardMaterial({ color: 0xf2b81c, roughness: 0.6 }); mats.push(stripeM);
  const zebraTex = tex(512, 64, (g, w, h) => { g.fillStyle = '#f2b81c'; g.fillRect(0, 0, w, h); g.fillStyle = '#16161a'; for (let x = -64; x < w; x += 64) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, 0); g.lineTo(x + 64, 0); g.lineTo(x + 32, h); g.fill(); } });
  const zebraM = new THREE.MeshStandardMaterial({ map: zebraTex, roughness: 0.6 });
  for (const [x, z, w, d] of [[0, -5.2, 10.4, 0.12], [0, 5.2, 10.4, 0.12], [-5.2, 0, 0.12, 10.4], [5.2, 0, 0.12, 10.4]]) { const m = plane(w, d, stripeM, x, 0.006, z, 0, -Math.PI / 2); m.receiveShadow = true; }
  plane(5, 0.5, zebraM, 7.5, 0.007, -R + 1.0, 0, -Math.PI / 2);
  // решётка ливнёвки
  for (let i = 0; i < 18; i++) box(-9 + i * 0.12, 0.004, 6.5, 0.05, 0.008, 0.45, 0x0c0d10);
  box(-7.98, 0.002, 6.5, 2.3, 0.004, 0.55, 0x3a3d42);

  // ---------- стены: низ — панели, верх — кирпич с копотью
  const brickTex = (tint) => tex(512, 512, (g, w, h) => {
    g.fillStyle = '#2c2522'; g.fillRect(0, 0, w, h);
    const bw = 64, bh = 28;
    for (let y = 0, row = 0; y < h; y += bh + 4, row++) for (let x = (row % 2) * -32; x < w; x += bw + 4) {
      const v = rnd(); const r = tint[0] + v * 30 | 0, gg = tint[1] + v * 18 | 0, b = tint[2] + v * 14 | 0;
      g.fillStyle = `rgb(${r},${gg},${b})`; g.fillRect(x, y, bw, bh);
      for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.18})`; g.fillRect(x + rnd() * bw, y + rnd() * bh, 3 + rnd() * 8, 2 + rnd() * 4); }
    }
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0.45)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, [6, 2]);
  const brickM = new THREE.MeshStandardMaterial({ map: brickTex([92, 52, 40]), roughness: 0.95 });
  const panelTex = tex(256, 128, (g, w, h) => { g.fillStyle = '#1c2026'; g.fillRect(0, 0, w, h); g.fillStyle = '#262b33'; g.fillRect(6, 6, w - 12, h - 12); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(6, 6, w - 12, 3); for (let i = 0; i < 4; i++) { g.fillStyle = '#5a5f66'; g.beginPath(); g.arc(i % 2 ? w - 14 : 14, i < 2 ? 14 : h - 14, 3, 0, 7); g.fill(); } }, [12, 1]);
  const panelM = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.6, metalness: 0.4 });
  const ceilM = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 1 }); mats.push(ceilM);
  // задняя (z=-R) и левая (x=-R)
  plane(R * 2, HGT - 1.4, brickM, 0, 1.4 + (HGT - 1.4) / 2, -R);
  plane(R * 2, HGT - 1.4, brickM, -R, 1.4 + (HGT - 1.4) / 2, 0, Math.PI / 2);
  plane(R * 2, 1.4, panelM, 0, 0.7, -R + 0.01);
  plane(R * 2, 1.4, panelM, -R + 0.01, 0.7, 0, Math.PI / 2);
  // боковые «дальние» стены за камерой не строим — там всё равно туман
  plane(R * 2 + 12, R * 2 + 12, ceilM, 0, HGT, 0, 0, Math.PI / 2);
  // плинтус и кабель-канал
  box(0, 1.42, -R + 0.05, R * 2, 0.06, 0.1, 0x3b4048); box(-R + 0.05, 1.42, 0, 0.1, 0.06, R * 2, 0x3b4048);
  box(0, 0.06, -R + 0.04, R * 2, 0.12, 0.08, 0x0c0d10); box(-R + 0.04, 0.06, 0, 0.08, 0.12, R * 2, 0x0c0d10);
  // колонны и фермы потолка
  for (const p of [-10, -3, 4, 11]) {
    box(p, HGT / 2, -R + 0.25, 0.45, HGT, 0.45, 0x2a2e35); box(-R + 0.25, HGT / 2, p, 0.45, HGT, 0.45, 0x2a2e35);
    box(p, HGT - 0.25, 0, 0.3, 0.5, R * 2, 0x23262c);
    for (let z = -R; z < R; z += 1.5) box(p, HGT - 0.55, z + 0.75, 0.06, 0.6, 0.06, 0x1d2025, 0);
  }

  // ---------- рольворота с окошками (на задней стене)
  const doorTex = tex(256, 512, (g, w, h) => {
    for (let y = 0; y < h; y += 16) { const gr = g.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#9aa0a8'); gr.addColorStop(0.5, '#6d737b'); gr.addColorStop(1, '#4a4f56'); g.fillStyle = gr; g.fillRect(0, y, w, 16); }
    g.fillStyle = 'rgba(30,20,10,0.25)'; for (let i = 0; i < 40; i++) g.fillRect(rnd() * w, h - rnd() * 120, 2, 10 + rnd() * 40);
    g.fillStyle = '#0d1a2a'; for (let i = 0; i < 4; i++) g.fillRect(20 + i * 58, 150, 42, 22);
  });
  const doorM = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.45, metalness: 0.6 });
  plane(5, 4.4, doorM, 7.5, 2.2, -R + 0.03);
  box(7.5, 4.62, -R + 0.2, 5.6, 0.44, 0.4, 0x2c3036); box(4.85, 2.3, -R + 0.1, 0.18, 4.6, 0.2, 0xf2b81c); box(10.15, 2.3, -R + 0.1, 0.18, 4.6, 0.2, 0xf2b81c);
  // ---------- окно со снежной ночью (на левой стене)
  const winTex = tex(256, 192, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1a34'); gr.addColorStop(1, '#3b5a86'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0a0f18'; for (let i = 0; i < 8; i++) { const x = i * 34, bh = 50 + rnd() * 70; g.fillRect(x, h - bh, 30, bh); g.fillStyle = '#e9c76a'; for (let k = 0; k < 6; k++) if (rnd() < 0.5) g.fillRect(x + 4 + (k % 2) * 13, h - bh + 8 + (k >> 1) * 14, 7, 7); g.fillStyle = '#0a0f18'; }
    g.fillStyle = '#e8eef8'; g.fillRect(0, h - 14, w, 14);
    for (let i = 0; i < 160; i++) { g.globalAlpha = 0.4 + rnd() * 0.6; g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 1.6, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = '#d8e2ee'; g.fillRect(0, h - 6, w, 6);
  });
  for (const z of [-2.5, 6]) {
    plane(3, 1.6, new THREE.MeshBasicMaterial({ map: winTex }), -R + 0.03, 4.4, z, Math.PI / 2);
    box(-R + 0.08, 4.4, z, 0.08, 1.6, 0.08, 0x30353c); box(-R + 0.08, 4.4, z, 0.08, 0.08, 3, 0x30353c);
    box(-R + 0.1, 3.55, z, 0.25, 0.1, 3.2, 0xdfe6ee);    // снег на отливе
  }

  // ---------- неоновая вывеска KAVKAZ CARS + эмблема
  const neonTex = tex(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const draw = (blur, a) => {
      g.save(); g.shadowColor = '#16e08a'; g.shadowBlur = blur; g.globalAlpha = a;
      g.strokeStyle = '#b6ffd9'; g.lineWidth = 7; g.beginPath(); g.arc(128, 128, 92, 0, 7); g.stroke();
      g.font = '900 128px "Russo One", "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#d8ffe9'; g.fillText('K', 128, 134);
      g.font = '900 104px "Russo One", "Arial Black", sans-serif'; g.textAlign = 'left'; g.fillText('KAVKAZ CARS', 250, 134);
      g.restore();
    };
    draw(40, 1); draw(18, 1); draw(0, 1);
  });
  const neonM = new THREE.MeshBasicMaterial({ map: neonTex, transparent: true, depthWrite: false, toneMapped: false });
  const neon = plane(8, 2, neonM, -2.5, 5.2, -R + 0.06);
  const neonGlowTex = tex(128, 64, (g, w, h) => { const gr = g.createRadialGradient(64, 32, 0, 64, 32, 64); gr.addColorStop(0, 'rgba(22,224,138,0.55)'); gr.addColorStop(1, 'rgba(22,224,138,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const neonGlow = plane(12, 5, new THREE.MeshBasicMaterial({ map: neonGlowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), -2.5, 5.2, -R + 0.04);
  box(-2.5, 5.2, -R + 0.03, 8.2, 2.1, 0.03, 0x0b0c0f);

  // ---------- инструментальная стена: перфощит с ключами, тележки, верстак
  const pegTex = tex(512, 256, (g, w, h) => {
    g.fillStyle = '#4a3a2a'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2018';
    for (let y = 8; y < h; y += 16) for (let x = 8; x < w; x += 16) { g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); }
    const tool = (x, y, len, c, kind) => {
      g.strokeStyle = c; g.fillStyle = c; g.lineCap = 'round';
      if (kind === 0) { g.lineWidth = 7; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + len); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(x, y - 3, 9, 0.6, 5.7); g.stroke(); g.beginPath(); g.arc(x, y + len + 4, 8, 0, 7); g.stroke(); }
      else if (kind === 1) { g.fillStyle = '#c33'; g.fillRect(x - 6, y + len * 0.45, 12, len * 0.55); g.fillStyle = '#bbb'; g.fillRect(x - 2, y, 4, len * 0.45); }
      else { g.fillStyle = '#7a4a2a'; g.fillRect(x - 4, y + 12, 8, len - 12); g.fillStyle = '#9aa'; g.fillRect(x - 16, y, 32, 14); }
    };
    for (let i = 0; i < 11; i++) tool(30 + i * 22, 30, 70 + i * 6, '#b9c0c8', 0);
    for (let i = 0; i < 6; i++) tool(300 + i * 24, 40, 80, '#ccc', 1);
    tool(470, 30, 100, '#888', 2);
    g.strokeStyle = '#b9c0c8'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(80 + i * 60, 200, 22, 0, 7); g.stroke(); }
    g.fillStyle = '#e0a020'; g.fillRect(330, 170, 150, 60); g.fillStyle = '#222'; g.font = 'bold 22px sans-serif'; g.fillText('ТЕХНИКА', 352, 208);
  });
  plane(5, 2.5, new THREE.MeshStandardMaterial({ map: pegTex, roughness: 0.85 }), -R + 0.04, 2.9, -8, Math.PI / 2);
  // красные тумбы с ящиками
  const chest = (x, z, ry, w) => {
    box(x, 0.55, z, w, 1.0, 0.6, 0xb3201c, ry);
    for (let i = 0; i < 5; i++) box(x + Math.sin(ry) * 0.31, 0.2 + i * 0.19, z + Math.cos(ry) * 0.31, w * 0.92, 0.012, 0.01, 0x5a0d0c, ry), box(x + Math.sin(ry) * 0.31, 0.27 + i * 0.19, z + Math.cos(ry) * 0.31, w * 0.5, 0.025, 0.02, 0xc8ccd2, ry);
    box(x, 1.07, z, w + 0.04, 0.05, 0.64, 0x23262b, ry);
    for (const s of [-1, 1]) cyl(x + Math.cos(ry) * s * (w / 2 - 0.08), 0.04, z - Math.sin(ry) * s * (w / 2 - 0.08), 0.04, 0.08, 0x111111, 8);
  };
  chest(-R + 0.4, -9.3, Math.PI / 2, 1.6); chest(-R + 0.4, -7.5, Math.PI / 2, 1.6);
  // верхний шкаф на тумбе
  box(-R + 0.35, 1.45, -8.4, 0.5, 0.7, 3.4, 0xa51d19); box(-R + 0.62, 1.45, -8.4, 0.02, 0.6, 3.3, 0x5a0d0c);
  // верстак с тисками и лампой
  box(-R + 0.5, 0.92, -4.3, 0.9, 0.08, 2.6, 0x6b4a2a); for (const z of [-5.5, -3.1]) box(-R + 0.5, 0.45, z, 0.8, 0.9, 0.06, 0x30343a);
  box(-R + 0.5, 0.25, -4.3, 0.8, 0.04, 2.5, 0x30343a);
  box(-R + 0.75, 1.04, -3.5, 0.2, 0.16, 0.3, 0x2a5aa0); box(-R + 0.88, 1.08, -3.5, 0.08, 0.1, 0.36, 0x9aa2aa);
  box(-R + 0.5, 1.0, -4.9, 0.4, 0.08, 0.3, 0x1c1c1c); box(-R + 0.5, 1.06, -4.9, 0.3, 0.06, 0.12, 0xd0b040);   // кейс + рулетка
  cyl(-R + 0.35, 1.2, -5.4, 0.03, 0.5, 0x222222, 6); box(-R + 0.55, 1.47, -5.4, 0.45, 0.04, 0.04, 0x222222); cyl(-R + 0.78, 1.38, -5.4, 0.1, 0.14, 0xd8d8d8, 10, 'y', 0.03);

  // ---------- стеллаж с колёсами и канистрами (левая стена ближе к камере)
  for (let lv = 0; lv < 3; lv++) box(-R + 0.5, 0.5 + lv * 1.3, 1.6, 0.9, 0.05, 3.6, 0x2f6cb5);
  for (const z of [-0.2, 3.4]) for (const x of [-R + 0.08, -R + 0.92]) box(x, 1.9, z, 0.06, 3.8, 0.06, 0x2f6cb5);
  for (let lv = 0; lv < 3; lv++) for (let k = 0; k < 4; k++) {
    if (lv === 2 && k > 1) {      // канистры и банки масла
      box(-R + 0.4 + (k % 2) * 0.2, 2.6 + 0.28 + lv * 0, 1.0 + k * 0.6, 0.24, 0.5, 0.36, k % 2 ? 0xc8282a : 0x1f6f3a);
      continue;
    }
    const z = 0.15 + k * 0.85, y = 0.53 + lv * 1.3 + 0.33;
    cyl(-R + 0.5, y, z, 0.33, 0.24, 0x121314, 16, 'z'); cyl(-R + 0.5, y, z, 0.2, 0.25, 0x6b7078, 12, 'z');
  }
  // стопка резины на полу у колонны
  for (let i = 0; i < 4; i++) { cyl(-9.4, 0.12 + i * 0.25, -R + 1.4, 0.36, 0.24, 0x121314, 18); cyl(-9.4, 0.125 + i * 0.25, -R + 1.4, 0.2, 0.245, 0x070707, 12); }
  for (let i = 0; i < 3; i++) { cyl(-10.3, 0.12 + i * 0.25, -R + 1.0, 0.34, 0.24, 0x141516, 18); cyl(-10.3, 0.125 + i * 0.25, -R + 1.0, 0.19, 0.245, 0x070707, 12); }
  // бочки с маслом
  for (const [x, z, c] of [[3.0, -R + 0.8, 0x1d4c8f], [3.75, -R + 0.75, 0xb3201c], [3.35, -R + 1.45, 0x1d4c8f]]) { cyl(x, 0.45, z, 0.3, 0.9, c, 16); cyl(x, 0.3, z, 0.305, 0.04, 0x111111, 16); cyl(x, 0.62, z, 0.305, 0.04, 0x111111, 16); }
  // компрессор, домкрат, тележка, табурет
  cyl(1.2, 0.35, -R + 0.9, 0.26, 1.0, 0xd03a24, 14, 'x'); box(1.2, 0.75, -R + 0.9, 0.5, 0.3, 0.4, 0x2a2a2a); cyl(1.2, 0.95, -R + 0.9, 0.12, 0.08, 0x777777, 10, 'z');
  box(-6.4, 0.12, -8.2, 0.4, 0.12, 1.3, 0xc8282a, 0.4); box(-6.6, 0.4, -7.3, 0.06, 0.6, 0.06, 0x333333, 0.4); cyl(-6.25, 0.06, -8.7, 0.06, 0.06, 0x111111, 8, 'x');
  cyl(-11.2, 0.5, -5.6, 0.22, 0.06, 0x111111, 16); cyl(-11.2, 0.27, -5.6, 0.03, 0.45, 0x888888, 6); for (let i = 0; i < 5; i++) { const a = i * 1.256; box(-11.2 + Math.cos(a) * 0.15, 0.05, -5.6 + Math.sin(a) * 0.15, 0.3, 0.03, 0.04, 0x222222, -a); }
  // конусы
  const cone = (x, z) => { cyl(x, 0.3, z, 0.17, 0.56, 0xff5a14, 12, 'y', 0.03); cyl(x, 0.3, z, 0.12, 0.08, 0xf0f0f0, 12); box(x, 0.02, z, 0.42, 0.04, 0.42, 0x1a1a1a); };
  cone(6.2, -9.5); cone(9.2, -9.2); cone(-5.6, 7.6);
  // двухстоечный подъёмник (пустой) на задней стене слева
  for (const x of [-7.5, -3.3]) { box(x, 2.1, -R + 1.6, 0.35, 4.2, 0.35, 0x2a5aa0); box(x, 4.25, -R + 1.6, 0.45, 0.12, 0.45, 0x1c1f24); for (const s of [-1, 1]) box(x + s * 0.45, 0.6, -R + 2.0, 0.9, 0.08, 0.12, 0xe2a41c, s * 0.5); }
  box(-5.4, 4.2, -R + 1.6, 4.2, 0.15, 0.2, 0x2a5aa0);
  box(-5.4, 0.01, -R + 1.6, 4.4, 0.02, 0.6, 0x3a3d42);
  // зона отдыха: диван, столик, автомат с газировкой — справа от вывески
  box(1.2, 0.25, -R + 3.2, 2.4, 0.4, 0.9, 0x2b2b2e); box(1.2, 0.65, -R + 2.8, 2.4, 0.5, 0.2, 0x2b2b2e); for (const s of [-1, 1]) box(1.2 + s * 1.15, 0.5, -R + 3.2, 0.2, 0.55, 0.9, 0x2b2b2e);
  box(1.2, 0.4, -R + 4.3, 1.2, 0.05, 0.6, 0x5a3a22); for (const s of [-0.5, 0.5]) box(1.2 + s, 0.2, -R + 4.3, 0.05, 0.4, 0.5, 0x111111);
  box(1.0, 0.47, -R + 4.3, 0.12, 0.1, 0.12, 0xd0d0d0); box(1.4, 0.44, -R + 4.25, 0.28, 0.03, 0.2, 0x1c1c1c);  // кружка, нарды
  box(4.0, 1.0, -R + 0.5, 0.95, 2.0, 0.75, 0xb3201c);

  // ---------- постеры и таблички
  const poster = (x, y, z, ry, w, h, draw) => plane(w, h, new THREE.MeshStandardMaterial({ map: tex(256, Math.round(256 * h / w), draw), roughness: 0.8 }), x, y, z, ry);
  poster(5.2, 3.0, -R + 0.03, 0, 1.2, 1.7, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0c3a26'); gr.addColorStop(1, '#030806'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#18e08a'; g.font = '900 150px "Russo One","Arial Black",sans-serif'; g.textAlign = 'center'; g.fillText('95', w / 2, 200);
    g.fillStyle = '#fff'; g.font = '900 26px sans-serif'; g.fillText('KAVKAZ', w / 2, 260); g.fillText('CARS', w / 2, 292);
    g.fillStyle = '#18e08a'; g.fillRect(30, 310, w - 60, 4);
  });
  poster(-R + 0.03, 3.0, 4.2, Math.PI / 2, 1.0, 1.4, (g, w, h) => {
    g.fillStyle = '#f2b81c'; g.fillRect(0, 0, w, h); g.fillStyle = '#16161a'; g.font = '900 40px sans-serif'; g.textAlign = 'center'; g.fillText('2027', w / 2, 60);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) { g.fillStyle = c > 4 ? '#b3201c' : '#16161a'; g.font = 'bold 20px sans-serif'; g.fillText(String(r * 7 + c + 1 > 31 ? '' : r * 7 + c + 1), 24 + c * 34, 110 + r * 40); }
  });
  poster(-R + 0.03, 1.95, -1.0, Math.PI / 2, 0.6, 0.4, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c00'; g.lineWidth = 14; g.beginPath(); g.arc(70, h / 2, 50, 0, 7); g.moveTo(35, h / 2 + 35); g.lineTo(105, h / 2 - 35); g.stroke(); g.fillStyle = '#111'; g.font = 'bold 26px sans-serif'; g.fillText('НЕ', 140, 75); g.fillText('КУРИТЬ', 140, 110); });
  // часы
  const clockTex = tex(128, 128, (g) => { g.fillStyle = '#f4f4f0'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 6; g.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.fillStyle = '#111'; g.fillRect(64 + Math.sin(a) * 50 - 2, 64 - Math.cos(a) * 50 - 2, 4, 4); } });
  const clockM = new THREE.MeshStandardMaterial({ map: clockTex, transparent: true, roughness: 0.4 });
  plane(0.7, 0.7, clockM, 9.6, 5.6, -R + 0.04);
  const handM = new THREE.MeshBasicMaterial({ color: 0x111111 }); mats.push(handM);
  const hH = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.01), handM); hH.geometry.translate(0, 0.09, 0);
  const hM = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.27, 0.01), handM); hM.geometry.translate(0, 0.135, 0);
  for (const h of [hH, hM]) { h.position.set(9.6, 5.6, -R + 0.06); garage.add(h); }

  // ---------- лампы: подвесные светодиодные трубки (блики на краске)
  const lampM = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }); mats.push(lampM);
  const lampGeo = new THREE.BoxGeometry(4.2, 0.06, 0.16);
  for (const z of [-2.4, 0, 2.4]) { const l = new THREE.Mesh(lampGeo, lampM); l.position.set(0, 5.4, z); garage.add(l); box(0, 5.47, z, 4.3, 0.06, 0.24, 0x22252a); for (const s of [-1.8, 1.8]) box(s, 6.3, z, 0.015, 1.7, 0.015, 0x111111); }
  for (const [x, z] of [[-9, -9], [-9, -2], [-2, -9], [6, -9], [-9, 5]]) { const l = new THREE.Mesh(lampGeo, lampM); l.position.set(x, 5.8, z); l.rotation.y = x < -8 ? Math.PI / 2 : 0; l.scale.set(0.7, 1, 1); garage.add(l); }

  // ---------- новогодняя ёлка в углу + гирлянды по стенам
  const treeG = new THREE.Group(); treeG.position.set(-R + 2.0, 0, -R + 2.0); garage.add(treeG);
  const needleM = new THREE.MeshStandardMaterial({ color: 0x15502c, roughness: 0.9, flatShading: true }); mats.push(needleM);
  const snowTipM = new THREE.MeshStandardMaterial({ color: 0xe8eef6, roughness: 0.7, flatShading: true }); mats.push(snowTipM);
  [[1.3, 1.6, 0.9], [1.05, 1.4, 1.8], [0.8, 1.2, 2.55], [0.5, 1.0, 3.2]].forEach(([r, h, y]) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10, 2), needleM); c.position.y = y; c.rotation.y = y; treeG.add(c);
    const s = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.32, 10), snowTipM); s.position.y = y + h * 0.36; treeG.add(s);
  });
  cyl(-R + 2.0, 0.2, -R + 2.0, 0.12, 0.4, 0x4a2e18, 8); cyl(-R + 2.0, 0.15, -R + 2.0, 0.45, 0.3, 0x8a1c1c, 12);
  const starM = new THREE.MeshBasicMaterial({ color: 0xffd24a, toneMapped: false }); mats.push(starM);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), starM); star.position.y = 3.95; treeG.add(star);
  // подарки
  for (const [dx, dz, s, c] of [[0.9, 0.6, 0.4, 0xc8282a], [1.2, -0.3, 0.3, 0x2a6fd0], [-0.2, 1.1, 0.35, 0xe0b020], [0.5, 1.3, 0.25, 0x1fa85a]]) {
    box(-R + 2 + dx, s / 2, -R + 2 + dz, s, s, s, c, dx); box(-R + 2 + dx, s / 2, -R + 2 + dz, s * 1.02, s * 1.02, 0.05, 0xf4f4f4, dx);
  }
  // лампочки: на ёлке спиралью + провисающие нити по стенам (instanced, мигают)
  const bulbs = [];
  for (let i = 0; i < 70; i++) { const t = i / 70, y = 0.5 + t * 3.1, r = (1.25 - t * 1.1) * 0.98; const a = t * 6.283 * 4.5; bulbs.push([-R + 2 + Math.cos(a) * r, y, -R + 2 + Math.sin(a) * r]); }
  const swag = (ax, az, bx, bz, y, n, sag) => { for (let i = 0; i <= n; i++) { const t = i / n; bulbs.push([ax + (bx - ax) * t, y - Math.sin(t * Math.PI) * sag, az + (bz - az) * t]); } };
  for (let s = -R + 0.6; s < R - 2; s += 3.2) { swag(s, -R + 0.12, s + 3.2, -R + 0.12, 6.55, 14, 0.45); swag(-R + 0.12, s, -R + 0.12, s + 3.2, 6.55, 14, 0.45); }
  const bulbM = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }); mats.push(bulbM);
  const bulbIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 4), bulbM, bulbs.length);
  const m4 = new THREE.Matrix4(); bulbs.forEach((b, i) => { m4.makeTranslation(b[0], b[1], b[2]); bulbIM.setMatrixAt(i, m4); });
  const PAL = [0xff3b30, 0xffc040, 0x30a0ff, 0x40e070, 0xff60d0].map((c) => new THREE.Color(c));
  const dim = new THREE.Color();
  bulbs.forEach((b, i) => bulbIM.setColorAt(i, PAL[i % PAL.length]));
  garage.add(bulbIM);
  // провод гирлянды
  const wireM = new THREE.LineBasicMaterial({ color: 0x1a1a1a }); mats.push(wireM);
  const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints(bulbs.slice(70).map((b) => new THREE.Vector3(b[0], b[1] + 0.03, b[2]))), wireM);
  garage.add(wire);
  // тёплый свет от ёлки
  const treeLight = new THREE.PointLight(0xffa860, 1.2, 7, 2); treeLight.position.set(-R + 2.6, 2.0, -R + 2.6); garage.add(treeLight);

  // ---------- поворотный круг: рифлёный металл и кольцевая подсветка
  const plateTex = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#30343b'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) { g.save(); g.translate(x + 16, y + 16); g.rotate(((x + y) / 32) % 2 ? 0.78 : -0.78); const gr = g.createLinearGradient(-10, 0, 10, 0); gr.addColorStop(0, '#585e68'); gr.addColorStop(1, '#22262c'); g.fillStyle = gr; g.fillRect(-11, -3, 22, 6); g.restore(); }
  }, [3, 3]);
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.42, 0.1, 72), new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35, metalness: 0.75 }));
  plat.position.y = 0.05; plat.receiveShadow = true; turntable.add(plat); mats.push(plat.material);
  const ringM = new THREE.MeshBasicMaterial({ color: 0x18e08a, toneMapped: false }); mats.push(ringM);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.38, 0.025, 8, 120), ringM); rim.rotation.x = Math.PI / 2; rim.position.y = 0.09; turntable.add(rim);
  const rimGlow = new THREE.Mesh(new THREE.RingGeometry(3.3, 4.3, 96), new THREE.MeshBasicMaterial({ map: tex(256, 16, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(24,224,138,0.45)'); gr.addColorStop(1, 'rgba(24,224,138,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  // UV кольца: u по радиусу
  { const uv = rimGlow.geometry.attributes.uv, pos = rimGlow.geometry.attributes.position; for (let i = 0; i < uv.count; i++) { const r = Math.hypot(pos.getX(i), pos.getY(i)); uv.setXY(i, (r - 3.3) / 1.0, 0.5); } }
  rimGlow.rotation.x = -Math.PI / 2; rimGlow.position.y = 0.012; garage.add(rimGlow); mats.push(rimGlow.material);
  // кольцо-окантовка пола вокруг круга
  const edge = new THREE.Mesh(new THREE.RingGeometry(3.42, 3.62, 96), new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.4, metalness: 0.6 }));
  edge.rotation.x = -Math.PI / 2; edge.position.y = 0.01; edge.receiveShadow = true; garage.add(edge); mats.push(edge.material);

  // ---------- общая статика
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const statM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.15 }); mats.push(statM);
  const stat = new THREE.Mesh(geo, statM); stat.receiveShadow = !lowSpec; garage.add(stat);
  for (const m of mats) { m.userData.snowMul = 0; }

  let tAcc = 0;
  return {
    update(dt, t) {
      tAcc += dt;
      // гирлянда: бегущая волна + мерцание, ~12 обновлений в секунду
      if (tAcc > 0.08) {
        tAcc = 0;
        for (let i = 0; i < bulbs.length; i++) {
          const k = 0.35 + 0.65 * Math.max(0, Math.sin(i * 0.55 - t * 3.2));
          dim.copy(PAL[i % PAL.length]).multiplyScalar(k); bulbIM.setColorAt(i, dim);
        }
        bulbIM.instanceColor.needsUpdate = true;
        treeLight.intensity = 1.0 + 0.25 * Math.sin(t * 5.3) * Math.sin(t * 2.1);
        const n = 0.92 + 0.08 * (Math.sin(t * 37) > 0.97 ? 0 : 1);   // неон иногда «моргает»
        neonM.opacity = n; neonGlow.material.opacity = 0.85 * n;
        const d = new Date(), mi = d.getMinutes() + d.getSeconds() / 60, ho = (d.getHours() % 12) + mi / 60;
        hM.rotation.z = -mi / 60 * Math.PI * 2; hH.rotation.z = -ho / 12 * Math.PI * 2;
      }
      star.rotation.y = t * 0.8;
    },
  };
}

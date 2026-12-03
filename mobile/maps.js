// ===================================================== Карты
// «Гудермес — центр»: широкий проспект с разделительной, поперечные улицы, кварталы высоток
// (как «Гудермес-Сити»: восемь 16-этажных домов и 18-этажный стеклянный бизнес-центр у проспекта),
// девятиэтажки, новостройки, фонари, деревья. Пока набросок — дальше будем прорабатывать.
// Здания склеены в несколько больших мешей (мало вызовов отрисовки — важно для телефона).
// Столкновения: прямоугольники (AABB) и круги (столбы, деревья).

const MAPS = [['yard', 'Площадка'], ['gudermes', 'Гудермес — центр'], ['grozny', 'Грозный (набросок)'], ['shali', 'Шали — центр (новая)']];

function mapRand(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// ---------- фасады: клетка 128×128 = 2 окна × 2 этажа (модуль окна 3.2 × 3.1 м) ----------
// Стена (кирпич / штукатурка / панели / плитка) с шумом, окна с рамой, подоконником и откосами,
// разные окна в одной клетке (шторы, жалюзи, тёмные, кондиционер), чтобы фасад не был «под копирку».
// Полоса y 3…18 каждой клетки — гладкая (перемычка): её берут заборы и парапеты (FLAT).
const FS = 128, FC = 64;
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 2147483646 + 1; }
function rgbOf(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function shade(c, k) { const [r, g, b] = rgbOf(c); const f = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(r)},${f(g)},${f(b)})`; }
// Без чтения пикселей (getImageData): Safari на iPhone подмешивает к прочитанным пикселям цветной шум
// (защита от «отпечатков»), и текстуры покрывались разноцветными точками. Шум рисуем поверх отдельным слоем.
function noise(g, x, y, w, h, amp, rnd) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  const tc = document.createElement('canvas'); tc.width = w; tc.height = h;
  const tg = tc.getContext('2d'), img = tg.createImageData(w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * amp, v = n > 0 ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = Math.min(255, Math.abs(n) * 2); }
  tg.putImageData(img, 0, 0); g.drawImage(tc, Math.round(x), Math.round(y));
}
const hexRgb = (h) => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; };
function wallBase(g, kind, wall, rnd) {
  g.fillStyle = wall; g.fillRect(0, 0, FS, FS);
  if (kind === 'brick') {
    g.fillStyle = shade(wall, 0.35); g.fillRect(0, 0, FS, FS);                 // раствор
    for (let row = 0; row < FS / 4; row++) {
      const off = (row % 2) * 8;
      for (let x = -off; x < FS; x += 16) {
        g.fillStyle = shade(wall, (rnd() - 0.5) * 0.22);
        g.fillRect(x + 1, row * 4 + 1, 14, 3);
      }
    }
    noise(g, 0, 0, FS, FS, 14, rnd);
  } else if (kind === 'panel') {
    noise(g, 0, 0, FS, FS, 10, rnd);
    g.fillStyle = 'rgba(0,0,0,.22)';
    for (const y of [FC - 1, FS - 1]) g.fillRect(0, y, FS, 1);
    for (const x of [0, FC]) g.fillRect(x, 0, 1, FS);
    g.fillStyle = 'rgba(255,255,255,.18)';
    for (const y of [0, FC]) g.fillRect(0, y, FS, 1);
  } else if (kind === 'tile') {
    noise(g, 0, 0, FS, FS, 8, rnd);
    g.fillStyle = 'rgba(255,255,255,.22)';
    for (let k = 0; k < FS; k += 8) { g.fillRect(k, 0, 1, FS); g.fillRect(0, k, FS, 1); }
  } else {                                                                       // штукатурка: шум и подтёки
    noise(g, 0, 0, FS, FS, 12, rnd);
    for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(60,50,40,${0.03 + rnd() * 0.05})`; g.fillRect(rnd() * FS, rnd() * FS, 2 + rnd() * 6, 10 + rnd() * 40); }
  }
  // гладкие перемычки над окнами (и для заборов/парапетов)
  for (const cy of [0, FC]) { g.fillStyle = wall; g.fillRect(0, cy + 3, FS, 16); noise(g, 0, cy + 3, FS, 16, 6, rnd); }
  g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, FC - 3, FS, 3); g.fillRect(0, FS - 3, FS, 3);   // тень от перекрытия
}
// стекло помечаем альфой 150: ночью шейдер атласа зажигает часть окон тёплым светом (какие — случайно по окну)
function markGlass(g, x, y, w, h) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  // destination-in действует на ВЕСЬ холст — ограничиваем окном (clip), иначе стирается весь фасад
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.globalCompositeOperation = 'destination-in'; g.fillStyle = 'rgba(0,0,0,' + (150 / 255) + ')'; g.fillRect(x, y, w, h); g.restore();
}
const CURTAINS = ['#e9dcc4', '#d8c7a8', '#c9d6dd', '#e6c9c9', '#d9e2cf', '#f2efe6'];
function glassFill(g, x, y, w, h, glass, rnd, tone = 0) {
  const gr = g.createLinearGradient(x, y, x + w * 0.4, y + h);
  gr.addColorStop(0, shade('#a9c2d6', tone)); gr.addColorStop(0.55, shade(glass, tone)); gr.addColorStop(1, shade(glass, tone - 0.25));
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,255,255,.16)';                                        // блик по диагонали
  g.beginPath(); g.moveTo(x + w * 0.15, y + h); g.lineTo(x + w * 0.45, y + h); g.lineTo(x + w * 0.9, y); g.lineTo(x + w * 0.6, y); g.closePath(); g.fill();
}
// окно в клетке (cx, cy) — вариант v: 0 обычное, 1 шторы, 2 жалюзи/тёмное, 3 с кондиционером
function windowCell(g, cx, cy, v, glass, opts, rnd) {
  const fr = opts.frame || '#f1f1ee', x0 = cx + 14, y0 = cy + 21, W = 36, H = 32;
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x0 - 1, y0 - 1, W + 2, H + 2);    // откос
  g.fillStyle = fr; g.fillRect(x0, y0, W, H);
  glassFill(g, x0 + 2, y0 + 2, W - 4, H - 4, glass, rnd, v === 2 ? -0.35 : (rnd() - 0.5) * 0.12);
  if (v === 1) {                                                                 // шторы по краям
    g.fillStyle = CURTAINS[Math.floor(rnd() * CURTAINS.length)];
    g.fillRect(x0 + 2, y0 + 2, 7, H - 4); g.fillRect(x0 + W - 9, y0 + 2, 7, H - 4);
    g.fillStyle = 'rgba(0,0,0,.12)'; for (let k = 0; k < 3; k++) { g.fillRect(x0 + 3 + k * 2, y0 + 2, 1, H - 4); g.fillRect(x0 + W - 8 + k * 2, y0 + 2, 1, H - 4); }
  } else if (v === 2 && rnd() < 0.6) {                                           // жалюзи
    g.fillStyle = 'rgba(235,235,230,.55)'; for (let k = y0 + 3; k < y0 + H - 6; k += 3) g.fillRect(x0 + 2, k, W - 4, 1.5);
  }
  g.fillStyle = fr; g.fillRect(x0 + W / 2 - 1, y0, 2, H); g.fillRect(x0, y0 + 10, W / 2, 2);   // импост и фрамуга
  markGlass(g, x0 + 2, y0 + 2, W - 4, H - 4);
  g.fillStyle = fr; g.fillRect(x0 + W / 2 - 1, y0, 2, H); g.fillRect(x0, y0 + 10, W / 2, 2);
  g.fillStyle = '#d9d9d4'; g.fillRect(x0 - 2, y0 + H, W + 4, 3);                // подоконник
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0 - 2, y0 + H + 3, W + 4, 1.5);
  if (v === 3) {                                                                 // кондиционер справа
    g.fillStyle = '#ecebe7'; g.fillRect(cx + 51, cy + 38, 11, 10);
    g.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < 4; k++) g.fillRect(cx + 52, cy + 40 + k * 2, 9, 1);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(cx + 51, cy + 48, 11, 1.5);
  }
  if (opts.balcony) {                                                            // балкон/лоджия: парапет и поручень
    g.fillStyle = opts.balcony; g.fillRect(cx + 8, cy + 44, 48, 17);
    g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(cx + 8, cy + 44, 48, 1.5);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(cx + 8, cy + 60, 48, 1.5);
  }
}
// ---------- кровля: светлая «серая» текстура, цвет даёт сама крыша (умножение) ----------
// metal — профнастил (рёбра вдоль ската), tile — черепица (ряды «чешуи»), flat — плоская кровля (рубероид, швы)
function roofTex(kind) {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), rnd = mapRand(hashStr('roof' + kind));
  if (kind === 'tile') {
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, S, S);
    const RH = S / 8, RW = S / 8;
    for (let row = 0; row < 8; row++) {
      const off = (row % 2) * RW / 2;
      for (let k = -1; k < 9; k++) {
        const x = k * RW + off, y = row * RH, l = 215 + Math.floor((rnd() - 0.5) * 28);
        const gr = g.createLinearGradient(0, y, 0, y + RH);                     // каждая черепица: светлая середина, тень снизу
        gr.addColorStop(0, `rgb(${l - 30},${l - 30},${l - 30})`); gr.addColorStop(0.3, `rgb(${l},${l},${l})`); gr.addColorStop(0.85, `rgb(${l - 18},${l - 18},${l - 18})`); gr.addColorStop(1, `rgb(${l - 70},${l - 70},${l - 70})`);
        g.fillStyle = gr; g.fillRect(x + 0.5, y, RW - 1, RH);
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + RW - 0.5, y, 1, RH);    // зазор между черепицами
      }
    }
    noise(g, 0, 0, S, S, 14, rnd);
  } else if (kind === 'metal') {
    g.fillStyle = '#e0e0e0'; g.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 16) {                                            // рёбра профнастила
      const gr = g.createLinearGradient(x, 0, x + 16, 0);
      gr.addColorStop(0, '#c4c4c4'); gr.addColorStop(0.2, '#f2f2f2'); gr.addColorStop(0.35, '#a8a8a8'); gr.addColorStop(0.5, '#dcdcdc'); gr.addColorStop(1, '#d0d0d0');
      g.fillStyle = gr; g.fillRect(x, 0, 16, S);
    }
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, S / 2, S, 1); g.fillRect(0, 0, S, 1);   // стыки листов
    noise(g, 0, 0, S, S, 8, rnd);
  } else {
    g.fillStyle = '#6a6c6e'; g.fillRect(0, 0, S, S);
    noise(g, 0, 0, S, S, 26, rnd);
    for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '30,30,32' : '150,150,150'},${0.1 + rnd() * 0.15})`; g.fillRect(rnd() * S, rnd() * S, 10 + rnd() * 40, 6 + rnd() * 30); }   // заплатки
    g.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < S; k += 32) g.fillRect(k, 0, 1, S);              // швы рулонов
  }
  return finishTex(cv);
}
function finishTex(cv) { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; }
function facadeTex(wall, glass, opts = {}) {
  const cv = document.createElement('canvas'); cv.width = cv.height = FS;
  const g = cv.getContext('2d'), rnd = mapRand(hashStr(wall + glass + (opts.kind || '')));
  if (opts.curtain) {                                                            // сплошное остекление: панели с разным оттенком
    for (let i = 0; i < 4; i++) {
      const cx = (i % 2) * FC, cy = Math.floor(i / 2) * FC;
      glassFill(g, cx, cy, FC, FC, glass, rnd, (rnd() - 0.5) * 0.2);
      markGlass(g, cx + 3, cy + 1, FC - 4, FC - 12);
      g.fillStyle = wall; g.fillRect(cx, cy + FC - 10, FC, 10);                  // межэтажная полоса
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(cx, cy + FC - 10, FC, 1);
      g.fillStyle = shade(wall, 0.25); g.fillRect(cx, cy, 2, FC); g.fillRect(cx + FC / 2, cy, 1, FC - 10);
    }
    g.fillStyle = wall; for (const cy of [0, FC]) g.fillRect(0, cy + 3, FS, 16);   // гладкая полоса (для парапета)
    for (const cy of [0, FC]) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, cy + 3, FS, 16); }
    return finishTex(cv);
  }
  wallBase(g, opts.kind || 'plaster', wall, rnd);
  const vs = [0, 1, 2, 3].sort(() => rnd() - 0.5);
  for (let i = 0; i < 4; i++) windowCell(g, (i % 2) * FC, Math.floor(i / 2) * FC, vs[i] === 3 && opts.noAC ? 0 : vs[i], glass, opts, rnd);
  return finishTex(cv);
}
// бордовые пилоны и ригели, белые лоджии с окнами (длинные пятиэтажки центра)
function frameTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = FS;
  const g = cv.getContext('2d'), rnd = mapRand(77);
  wallBase(g, 'plaster', '#7a2e28', rnd);
  for (let i = 0; i < 4; i++) {
    const cx = (i % 2) * FC, cy = Math.floor(i / 2) * FC;
    g.fillStyle = '#5a4a3a'; g.fillRect(cx + 5, cy + 20, 54, 22);
    for (let k = 0; k < 4; k++) { glassFill(g, cx + 6 + k * 13.2, cy + 21, 12, 20, '#3a4a58', rnd, (rnd() - 0.5) * 0.15); markGlass(g, cx + 6 + k * 13.2, cy + 21, 12, 20); }
    g.fillStyle = '#f2efe8'; g.fillRect(cx + 5, cy + 42, 54, 18);                 // белый парапет лоджии
    noise(g, cx + 5, cy + 42, 54, 18, 8, rnd);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(cx + 5, cy + 59, 54, 1.5);
    if (rnd() < 0.5) { g.fillStyle = CURTAINS[Math.floor(rnd() * CURTAINS.length)]; g.fillRect(cx + 6, cy + 21, 6, 20); }
  }
  return finishTex(cv);
}
// фасад с окнами и белым поясом на каждом этаже (средне-этажки с фото)
function bandTex(wall, band) {
  const cv = document.createElement('canvas'); cv.width = cv.height = FS;
  const g = cv.getContext('2d'), rnd = mapRand(hashStr(wall + band));
  wallBase(g, 'plaster', wall, rnd);
  const vs = [0, 1, 2, 1];
  for (let i = 0; i < 4; i++) {
    const cx = (i % 2) * FC, cy = Math.floor(i / 2) * FC;
    g.fillStyle = band; g.fillRect(cx, cy + 57, FC, 7);                          // белый пояс
    g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(cx, cy + 63, FC, 1);
    g.fillStyle = '#f4f1ea'; g.fillRect(cx + 11, cy + 19, 42, 37);               // белое обрамление окна
    windowCell(g, cx, cy, vs[i], '#2b3a48', { frame: '#ffffff' }, rnd);
  }
  return finishTex(cv);
}
function tileTex(base, line, cell) {
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), img = g.createImageData(S, S), [br, bg, bb] = hexRgb(base);
  for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 18; img.data[i] = br + n; img.data[i + 1] = bg + n; img.data[i + 2] = bb + n; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  if (line) { g.strokeStyle = line; g.lineWidth = 2; for (let k = 0; k <= S; k += S / cell) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, S); g.moveTo(0, k); g.lineTo(S, k); g.stroke(); } }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
  return t;
}

// склейка коробок: стены и крыши отдельно, UV в метрах / модуль (окна не растягиваются)
// Кусками по CHUNK метров: каждый кусок — свой меш, и камера рисует только то, что попало в «конус» обзора
// (и не дальше дальности прорисовки). Один меш на всю карту рисовался бы всегда.
const CHUNK = 70;
const BOX_FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]];
// сетка прямоугольников для быстрых проверок «свободно ли место» и столкновений
const GRID = 24;
function boxGrid() {
  const cells = new Map(), list = [];
  const key = (i, j) => i * 100003 + j;
  list.push = function (...bs) {
    for (const b of bs) {
      Array.prototype.push.call(this, b);
      for (let i = Math.floor(b[0] / GRID); i <= Math.floor(b[2] / GRID); i++) for (let j = Math.floor(b[1] / GRID); j <= Math.floor(b[3] / GRID); j++) {
        const k = key(i, j); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(b);
      }
    }
    return this.length;
  };
  list.near = (x, z, r) => {
    const out = new Set();
    for (let i = Math.floor((x - r) / GRID); i <= Math.floor((x + r) / GRID); i++) for (let j = Math.floor((z - r) / GRID); j <= Math.floor((z + r) / GRID); j++) {
      const c = cells.get(key(i, j)); if (c) c.forEach((b) => out.add(b));
    }
    return out;
  };
  return list;
}
// UV стены: целое число окон по ширине и этажей по высоте (окна не режутся на углах и не растягиваются).
// Клетка текстуры = 2 окна × 2 этажа. FLAT (mod[1] ≥ 10) — гладкая полоса текстуры (заборы, парапеты).
function faceUV(a, len, y, h, mod, vOff) {
  if (mod[1] >= 10) return [a / mod[0] * 0.5, y / mod[1] + vOff];
  const nb = Math.max(1, Math.round(len / mod[0])), nf = Math.max(1, Math.round(h / mod[1]));
  return [(a / len + 0.5) * nb * 0.5, (y / h) * nf * 0.5 + vOff];
}
const chunkKey = (x, z) => Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
class BoxBatch {
  constructor() { this.parts = {}; }
  part(key) { return this.parts[key] || (this.parts[key] = { w: { p: [], n: [], u: [] }, r: { p: [], n: [], u: [] } }); }
  add(cx, cy, cz, w, h, d, mod = [3.2, 3.1], vOff = 0) {
    const part = this.part(chunkKey(cx, cz));
    const hx = w / 2, hy = h / 2, hz = d / 2;
    // 5 граней (без низа): +x, -x, +y, +z, -z; по 2 треугольника
    for (const [nx, ny, nz] of BOX_FACES) {
      const dst = ny > 0.5 ? part.r : part.w;
      // базис грани: t1, t2 — оси в плоскости грани
      const t1 = nx ? [0, 0, -nx] : nz ? [nz, 0, 0] : [1, 0, 0], t2 = ny ? [0, 0, -1] : [0, 1, 0];
      const corner = (a, b) => {
        const x = nx * hx + (t1[0] * a + t2[0] * b) * hx, y = ny * hy + (t1[1] * a + t2[1] * b) * hy, z = nz * hz + (t1[2] * a + t2[2] * b) * hz;
        dst.p.push(x + cx, y + cy, z + cz); dst.n.push(nx, ny, nz);
        if (ny > 0.5) dst.u.push((x + cx) / 4, (z + cz) / 4);
        else dst.u.push(...faceUV(nx ? z : x, nx ? d : w, y + hy, h, mod, vOff));
      };
      corner(-1, -1); corner(1, -1); corner(1, 1); corner(-1, -1); corner(1, 1); corner(-1, 1);
    }
  }
  // все куски в группу; shadow=false — без теней (дальний фон)
  addTo(group, which, mat, shadow = true) {
    for (const part of Object.values(this.parts)) {
      const s = part[which]; if (!s.p.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; group.add(m);
    }
  }
}

// ---------- атлас фасадов: все текстуры зданий в одной картинке ----------
// Благодаря этому все дома одного куска карты рисуются ОДНИМ вызовом (а не по одному на каждый цвет/стиль).
// Каждая клетка 256×256 содержит текстуру 128×128 (2 окна × 2 этажа), повторённую 2×2; шейдер берёт её центр через fract(),
// поэтому окна повторяются по фасаду без швов, как и раньше.
class Atlas {
  constructor() { this.list = []; this.idx = {}; }
  tile(name, src) {
    if (this.idx[name] != null) return this.idx[name];
    this.list.push({ name, src }); return (this.idx[name] = this.list.length - 1);
  }
  build(small) {
    // слабый телефон — атлас вдвое меньше (клетка 128, текстура 64)
    const S = small ? 128 : 256, T = S / 2, C = 8, R = Math.ceil(this.list.length / C), cv = document.createElement('canvas');
    cv.width = S * C; cv.height = S * Math.max(1, R);
    const g = cv.getContext('2d');
    this.list.forEach((t, i) => {
      const x = (i % C) * S, y = Math.floor(i / C) * S;
      if (typeof t.src === 'string') { g.fillStyle = t.src; g.fillRect(x, y, S, S); }
      else { const im = t.src.image || t.src; for (const dx of [0, T]) for (const dy of [0, T]) g.drawImage(im, x + dx, y + dy, T, T); }
    });
    this.W = cv.width; this.H = cv.height; this.C = C;
    this.off = this.list.map((t, i) => [((i % C) * S) / this.W, 1 - (Math.floor(i / C) + 1) * S / this.H]);
    const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    this.tex = tex; this.ts = [S / this.W, S / this.H];
    return tex;
  }
  material(opts) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ map: this.tex }, opts));
    const ts = this.ts, uNight = this.uNight || (this.uNight = { value: 0 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = uNight;
      sh.fragmentShader = 'uniform float uNight;\nfloat litMask = 0.0;\n' + sh.fragmentShader;
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          // ночные окна: тёплый свет в ~40% окон (выбор — по номеру окна и клетке атласа)
          float wh = fract(sin(dot(floor(vUv * 2.0) + vTile * 917.0, vec2(12.9898, 78.233))) * 43758.5453);
          totalEmissiveRadiance += vec3(1.0, 0.74, 0.42) * litMask * step(wh, 0.58) * uNight * (1.15 + wh * 1.4);`);
      sh.vertexShader = sh.vertexShader.replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nattribute vec2 tileOff;\nvarying vec2 vTile;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvTile = tileOff;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <uv_pars_fragment>', '#include <uv_pars_fragment>\nvarying vec2 vTile;')
        .replace('#include <map_fragment>', `
          vec2 TS = vec2(${ts[0].toFixed(6)}, ${ts[1].toFixed(6)});
          vec2 auv = vTile + (0.25 + fract(vUv) * 0.5) * TS;
          #if __VERSION__ >= 300
            vec4 texelColor = textureGrad(map, auv, dFdx(vUv) * 0.5 * TS, dFdy(vUv) * 0.5 * TS);
          #else
            vec4 texelColor = texture2D(map, auv);
          #endif
          litMask = clamp((1.0 - texelColor.a) * 2.4, 0.0, 1.0); texelColor.a = 1.0;
          texelColor = mapTexelToLinear(texelColor);
          diffuseColor *= texelColor;`);
      THREE.Material.prototype.onBeforeCompile.call(m, sh);   // снежный покров и для домов из атласа
    };
    m.customProgramCacheKey = () => 'atlas' + ts.join();
    return m;
  }
}
// склеенные коробки кусками по CHUNK м, с номером клетки атласа на каждой вершине
class AtlasStore {
  constructor(atlas) { this.atlas = atlas; this.parts = {}; }
  add(tw, tr, cx, cy, cz, w, h, d, mod = [3.2, 3.1], vOff = 0) {
    const key = chunkKey(cx, cz), part = this.parts[key] || (this.parts[key] = { p: [], n: [], u: [], t: [] });
    const hx = w / 2, hy = h / 2, hz = d / 2;
    for (const [nx, ny, nz] of BOX_FACES) {
      const tile = ny > 0.5 ? tr : tw;
      const t1 = nx ? [0, 0, -nx] : nz ? [nz, 0, 0] : [1, 0, 0], t2 = ny ? [0, 0, -1] : [0, 1, 0];
      const corner = (a, b) => {
        const x = nx * hx + (t1[0] * a + t2[0] * b) * hx, y = ny * hy + (t1[1] * a + t2[1] * b) * hy, z = nz * hz + (t1[2] * a + t2[2] * b) * hz;
        part.p.push(x + cx, y + cy, z + cz); part.n.push(nx, ny, nz); part.t.push(tile, 0);
        if (ny > 0.5) part.u.push((x + cx) / 4, (z + cz) / 4);
        else part.u.push(...faceUV(nx ? z : x, nx ? d : w, y + hy, h, mod, vOff));
      };
      corner(-1, -1); corner(1, -1); corner(1, 1); corner(-1, -1); corner(1, 1); corner(-1, 1);
    }
  }
  // в группу; maxD — дальше этого куска не рисуем (cull — список для отсечения по дальности)
  addTo(group, mat, cull, maxD, shadow = true) {
    const off = this.atlas.off;
    for (const part of Object.values(this.parts)) {
      if (!part.p.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(part.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(part.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(part.u, 2));
      const to = new Float32Array(part.t.length);
      for (let i = 0; i < part.t.length; i += 2) { const o = off[part.t[i]]; to[i] = o[0]; to[i + 1] = o[1]; }
      g.setAttribute('tileOff', new THREE.BufferAttribute(to, 2));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; group.add(m);
      if (cull) { const bs = g.boundingSphere; cull.push({ o: m, x: bs.center.x, z: bs.center.z, r: bs.radius, d: maxD }); }
    }
  }
}

// одинаковые предметы (фонари, деревья) — InstancedMesh, тоже кусками; у r128 отсечение у InstancedMesh
// идёт по сфере исходной геометрии, поэтому каждому куску — своя копия геометрии с правильной сферой
let CULL = null;          // текущий список отсечения по дальности (заполняется при сборке карты)
const IKEY = (x, z) => Math.floor(x / 140) + ',' + Math.floor(z / 140);    // для мелочей куски крупнее — меньше вызовов
function instancedChunks(group, geo, mat, items, shadow, setColor, maxD = Infinity) {
  const byKey = {};
  items.forEach((it) => { (byKey[IKEY(it.x, it.z)] = byKey[IKEY(it.x, it.z)] || []).push(it); });
  geo.computeBoundingSphere(); const bc = geo.boundingSphere.center, r0 = geo.boundingSphere.radius + Math.hypot(bc.x, bc.y, bc.z);
  for (const list of Object.values(byKey)) {
    const g = geo.clone(); let cx = 0, cz = 0;
    list.forEach((it) => { cx += it.x; cz += it.z; }); cx /= list.length; cz /= list.length;
    let rr = 0; list.forEach((it) => { rr = Math.max(rr, Math.hypot(it.x - cx, it.z - cz)); });
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 4, cz), rr + r0 * 1.6 + 4);
    const im = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((it, i) => { im.setMatrixAt(i, it.m); if (setColor) im.setColorAt(i, it.c); });
    im.castShadow = shadow; group.add(im);
    if (CULL) CULL.push({ o: im, x: cx, z: cz, r: rr + r0, d: maxD });
  }
}

// плоские полосы на земле (дороги, тротуары, разметка), тоже склеенные
class FlatBatch {
  constructor(y, uvScale) { this.y = y; this.k = uvScale; this.p = []; this.u = []; this.r = []; }
  rect(x0, z0, x1, z1) {
    const y = this.y, k = this.k;
    this.r.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]);
    const q = [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]];
    for (const [x, z] of q) { this.p.push(x, y, z); this.u.push(x / k, z / k); }
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    const n = new Float32Array(this.p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
  }
}

// ---------- знак «Я ❤ ГУДЕРМЕС»: объёмные буквы (несколько слоёв вырезанной текстуры) на постаменте ----------
function loveSign(x, z, rotY) {
  const W = 2048, H = 300, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.font = '900 230px Arial Black, Arial, sans-serif'; g.textBaseline = 'alphabetic';
  const a = 'Я', b = 'ГУДЕРМЕС', wa = g.measureText(a).width, wb = g.measureText(b).width, hw = 250, gap = 40;
  const total = wa + gap + hw + gap + wb, x0 = (W - total) / 2, base = 250;
  g.fillStyle = '#ffffff'; g.fillText(a, x0, base); g.fillText(b, x0 + wa + gap + hw + gap, base);
  // сердце
  const hx = x0 + wa + gap + hw / 2, hy = 150, r = 62;
  g.fillStyle = '#e0202e'; g.beginPath();
  g.moveTo(hx, hy + 95);
  g.bezierCurveTo(hx - 150, hy + 5, hx - 95, hy - 110, hx, hy - 40);
  g.bezierCurveTo(hx + 95, hy - 110, hx + 150, hy + 5, hx, hy + 95);
  g.fill(); void r;
  const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rotY;
  const L = 16, Hh = L * H / W, layers = 9, depth = 0.5;
  const geo = new THREE.PlaneGeometry(L, Hh);
  for (let i = 0; i < layers; i++) {
    const front = i === 0 || i === layers - 1, k = front ? 1 : 0.55;
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide,
      color: new THREE.Color(k, k, k), emissive: front ? 0x332222 : 0x000000, roughness: 0.35, metalness: front ? 0.1 : 0.3 }));
    m.position.set(0, 1.0 + Hh / 2, -depth / 2 + (depth * i) / (layers - 1)); m.castShadow = true; grp.add(m);
  }
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(L + 0.6, 1.0, 1.4), new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.8 }));
  plinth.position.y = 0.5; plinth.castShadow = plinth.receiveShadow = true; grp.add(plinth);
  // подсветка снизу — узкие светящиеся полосы
  const led = new THREE.Mesh(new THREE.BoxGeometry(L, 0.08, 0.1), new THREE.MeshBasicMaterial({ color: 0xfff1d8, toneMapped: false }));
  led.position.set(0, 1.02, 0.66); grp.add(led);
  return grp;
}

// ---------- ночное свечение города: тёплые пятна света под фонарями и ореолы вокруг ламп (как на ночных фото Грозного) ----------
// heads: [[x, y, z]] — где лампы; pools: [[x, z, размер]] — пятна на земле. Возвращает setNight(n).
let _poolTex = null;
function glowPoolTex() {
  if (_poolTex) return _poolTex;
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S); _poolTex = new THREE.CanvasTexture(cv); return _poolTex;
}
function cityGlow(group, heads, pools, lowSpec) {
  const poolMat = new THREE.MeshBasicMaterial({ map: glowPoolTex(), color: 0xffb25e, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const haloMat = new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const poolG = new THREE.PlaneGeometry(1, 1); poolG.rotateX(-Math.PI / 2); poolG.translate(0, 0.13, 0);   // повыше над землёй: на iPhone близкие слои мерцали «блёстками»
  const haloG = new THREE.SphereGeometry(0.75, lowSpec ? 6 : 10, lowSpec ? 4 : 6);
  const S = new THREE.Vector3(), Q = new THREE.Quaternion(), P = new THREE.Vector3();
  const start = group.children.length;
  instancedChunks(group, poolG, poolMat, pools.map(([x, z, sz]) => ({ x, z, m: new THREE.Matrix4().compose(P.set(x, 0, z), Q, S.set(sz, 1, sz)) })), false, false, 220);
  instancedChunks(group, haloG, haloMat, heads.map(([x, y, z]) => ({ x, z, m: new THREE.Matrix4().makeTranslation(x, y, z) })), false, false, 320);
  const meshes = group.children.slice(start);
  meshes.forEach((m) => { m.visible = false; m.renderOrder = 2; });
  return (n) => { const on = n > 0.08; meshes.forEach((m) => { m.visible = on; }); poolMat.opacity = n * 0.62; haloMat.opacity = n * 0.85; };
}

// ---------- мечеть: подробная — арочные окна, портал, колоннады, барабан с окнами, минареты с балконами, полумесяцы ----------
function buildMosque(x, z, circles, boxes) {
  const mg = new THREE.Group(); mg.position.set(x, 0, z);
  const arch = (() => {   // текстура стены с арочным окном
    const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
    // кремовая стена; высокая арка с красно-оранжевой обводкой, внутри — решётка маленьких окон, внизу — прямоугольное окно
    g.fillStyle = '#eee2c8'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#c8553a'; g.lineWidth = 5; g.beginPath(); g.moveTo(22, 128); g.lineTo(22, 46); g.arc(64, 46, 42, Math.PI, 0); g.lineTo(106, 128); g.stroke();
    g.fillStyle = '#e6d6b6'; g.beginPath(); g.moveTo(26, 128); g.lineTo(26, 48); g.arc(64, 48, 38, Math.PI, 0); g.lineTo(102, 128); g.closePath(); g.fill();
    g.fillStyle = '#41505c';
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { if (r === 0 && c !== 1) continue; g.fillRect(44 + c * 14, 22 + r * 14, 8, 10); }
    g.fillStyle = '#6b2a22'; g.fillRect(48, 90, 32, 30); g.fillStyle = '#2f3a44'; g.fillRect(51, 93, 26, 24);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  })();
  const wallM = (rx, ry) => { const t = arch.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }); };
  const white = new THREE.MeshStandardMaterial({ color: 0xeee2c8, roughness: 0.6 });                 // кремовый камень
  const trim = new THREE.MeshStandardMaterial({ color: 0xc8553a, roughness: 0.5 });                  // красно-оранжевые пояса
  const domeM = new THREE.MeshStandardMaterial({ color: 0x7f8a91, roughness: 0.45, metalness: 0.35, envMapIntensity: 1.2 });   // серые свинцовые купола
  const gold = new THREE.MeshStandardMaterial({ color: 0xe2bf5e, roughness: 0.25, metalness: 0.95, envMapIntensity: 1.5 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x35607f, roughness: 0.1, metalness: 0.4 });
  const add = (geo, mat, px, py, pz, ry) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); if (ry) m.rotation.y = ry; m.castShadow = m.receiveShadow = true; mg.add(m); return m; };
  const crescent = (px, py, pz, s) => {
    const c = add(new THREE.TorusGeometry(0.55 * s, 0.11 * s, 6, 20, Math.PI * 1.45), gold, px, py, pz); c.rotation.z = Math.PI * 0.27;
    add(new THREE.SphereGeometry(0.22 * s, 10, 8), gold, px, py - 0.85 * s, pz);
  };
  // основной объём с арочными окнами (на длинных сторонах 9 окон, на коротких 6), карниз, цоколь
  const W = 28, L = 44, H = 13;
  add(new THREE.BoxGeometry(W, H, L), [wallM(9, 2), wallM(9, 2), white, white, wallM(6, 2), wallM(6, 2)], 0, H / 2, 0);
  add(new THREE.BoxGeometry(W + 1.2, 0.8, L + 1.2), trim, 0, H + 0.1, 0);
  add(new THREE.BoxGeometry(W + 1.6, 1.0, L + 1.6), white, 0, 0.5, 0);
  // зубчатый парапет
  for (let i = -6; i <= 6; i++) for (const sd of [-1, 1]) { add(new THREE.BoxGeometry(1, 1, 0.4), white, i * 2.1, H + 0.9, sd * (L / 2 + 0.4)); }
  for (let i = -10; i <= 10; i++) for (const sd of [-1, 1]) { add(new THREE.BoxGeometry(0.4, 1, 1), white, sd * (W / 2 + 0.4), H + 0.9, i * 2.1); }
  // портал входа (север): высокая арка с золотой рамкой
  add(new THREE.BoxGeometry(16, 16, 6), [white, white, white, white, wallM(2, 2), white], 0, 8, L / 2 + 3);
  add(new THREE.BoxGeometry(7, 10, 0.4), glassM, 0, 5.5, L / 2 + 6.05);
  add(new THREE.TorusGeometry(3.5, 0.35, 8, 20, Math.PI), gold, 0, 10.5, L / 2 + 6.1);
  for (const sd of [-1, 1]) add(new THREE.BoxGeometry(0.7, 10.5, 0.7), gold, sd * 3.5, 5.25, L / 2 + 6.1);
  for (const sd of [-1, 1]) add(new THREE.SphereGeometry(1.6, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), domeM, sd * 6, 16, L / 2 + 3);
  // главный купол: восьмигранный барабан с окнами, купол, золотое навершие с полумесяцем
  const dz = -4;
  add(new THREE.CylinderGeometry(10, 10.5, 2, 32), trim, 0, H + 1.5, dz);
  add(new THREE.CylinderGeometry(9.2, 9.2, 4.5, 32), white, 0, H + 4.7, dz);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; add(new THREE.BoxGeometry(1.2, 2.6, 0.3), glassM, Math.sin(a) * 9.25, H + 4.7, dz + Math.cos(a) * 9.25, a); }
  add(new THREE.CylinderGeometry(9.6, 9.6, 0.6, 32), trim, 0, H + 7.2, dz);
  add(new THREE.SphereGeometry(9.3, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), domeM, 0, H + 7.4, dz).scale.y = 1.15;
  add(new THREE.CylinderGeometry(0.5, 0.9, 1.6, 12), gold, 0, H + 18.8, dz);
  add(new THREE.SphereGeometry(0.75, 12, 10), gold, 0, H + 20, dz);
  add(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 6), gold, 0, H + 21.6, dz);
  crescent(0, H + 23.8, dz, 1.4);
  // малые купола по углам крыши
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
    add(new THREE.CylinderGeometry(2.8, 2.8, 1.4, 16), white, a * 9.5, H + 1.2, b * 14);
    add(new THREE.SphereGeometry(2.8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeM, a * 9.5, H + 1.9, b * 14);
    add(new THREE.ConeGeometry(0.15, 1.6, 6), gold, a * 9.5, H + 5.4, b * 14);
  });
  // колоннады вдоль длинных сторон: колонны + арки-перемычки + крыша галереи
  const colG = new THREE.CylinderGeometry(0.35, 0.4, 6, 10);
  for (const sd of [-1, 1]) {
    for (let i = -6; i <= 6; i++) {
      add(colG, white, sd * (W / 2 + 4), 3, i * 3.4);
      if (i < 6) { const ar = add(new THREE.TorusGeometry(1.7, 0.22, 6, 12, Math.PI), trim, sd * (W / 2 + 4), 6, i * 3.4 + 1.7, Math.PI / 2); void ar; }
    }
    add(new THREE.BoxGeometry(4.6, 0.6, 44), white, sd * (W / 2 + 2.2), 7.9, 0);
    add(new THREE.BoxGeometry(0.5, 0.9, 44), trim, sd * (W / 2 + 4.4), 8.2, 0);
  }
  // минареты — очень высокие и тонкие (как у мечети на фото): ствол, три балкона с красными поясами, серый «карандаш» сверху
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
    const mx = a * 19.5, mz = b * 25.5, HM = 56;
    add(new THREE.CylinderGeometry(2.0, 2.2, 8, 8), white, mx, 4, mz);
    add(new THREE.CylinderGeometry(0.95, 1.25, HM - 8, 16), white, mx, 8 + (HM - 8) / 2, mz);
    for (const by of [30, 42, 52]) {
      add(new THREE.CylinderGeometry(1.9, 1.1, 1.3, 16), white, mx, by, mz);
      add(new THREE.CylinderGeometry(1.95, 1.95, 0.8, 16, 1, true), white, mx, by + 1.0, mz);
      add(new THREE.CylinderGeometry(1.12, 1.12, 0.35, 16), trim, mx, by - 1.2, mz);
    }
    add(new THREE.CylinderGeometry(0.85, 0.95, 3, 12), white, mx, HM + 0.5, mz);
    add(new THREE.ConeGeometry(0.95, 8, 16), domeM, mx, HM + 6, mz);
    add(new THREE.SphereGeometry(0.28, 10, 8), gold, mx, HM + 10.2, mz);
    crescent(mx, HM + 11.6, mz, 0.8);
    circles.push([x + mx, z + mz, 2.2]);
  });
  // каскад: полукупола у главного купола и башенки-пинакли по углам
  for (const [dx, dzz, ry] of [[0, -14.5, 0], [0, 6.5, Math.PI], [-10.5, -4, Math.PI / 2], [10.5, -4, -Math.PI / 2]]) {
    const hd = add(new THREE.SphereGeometry(5.2, 20, 10, 0, Math.PI, 0, Math.PI / 2), domeM, dx, H + 0.6, dzz, ry); void hd;
  }
  for (const [a2, b2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    add(new THREE.CylinderGeometry(0.7, 0.8, 3.5, 10), white, a2 * 13.2, H + 1.8, b2 * 20.8);
    add(new THREE.ConeGeometry(0.85, 2.4, 10), domeM, a2 * 13.2, H + 4.7, b2 * 20.8);
  }
  boxes.push([x - W / 2 - 4.5, z - L / 2 - 0.8, x + W / 2 + 4.5, z + L / 2 + 6.5]);
  return mg;
}

// ---------- дальний фон: нарисованная панорама города по кругу (дома, тополя, высотки, минареты, гора) ----------
// Цилиндр вокруг камеры на краю дальности прорисовки; сам двигается за камерой, туман на него не действует.
function skylineMesh(rnd) {
  const W = 4096, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const base = 430;   // линия горизонта на текстуре
  const haze = (c, k) => { // смешиваем цвет с дымкой
    const a = parseInt(c.slice(1), 16), h = [196, 210, 220];
    const r = ((a >> 16) & 255) * (1 - k) + h[0] * k, gg = ((a >> 8) & 255) * (1 - k) + h[1] * k, b = (a & 255) * (1 - k) + h[2] * k;
    return `rgb(${r | 0},${gg | 0},${b | 0})`;
  };
  // горы: дальний хребет и большая гора за городом (как на фото)
  const ridge = (y0, amp, col, seed) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, base);
    for (let x = 0; x <= W; x += 16) {
      const t = x / W * Math.PI * 2;
      g.lineTo(x, y0 - amp * (0.5 + 0.3 * Math.sin(t * 3 + seed) + 0.2 * Math.sin(t * 7 + seed * 2) + 0.12 * Math.sin(t * 17 + seed)));
    }
    g.lineTo(W, base); g.closePath(); g.fill();
  };
  ridge(base - 30, 60, haze('#6f7f8a', 0.6), 1.3);
  g.fillStyle = haze('#6e7d5e', 0.45); g.beginPath(); g.moveTo(W * 0.18, base);
  g.bezierCurveTo(W * 0.22, base - 120, W * 0.3, base - 150, W * 0.36, base - 120); g.bezierCurveTo(W * 0.4, base - 95, W * 0.44, base - 40, W * 0.48, base); g.fill();
  // город: три слоя по глубине — дальний светлее (дымка), ближний темнее и крупнее
  const ROOF = ['#9a3b32', '#7a3e32', '#2f6b55', '#3d5f9e', '#8a3a35', '#a0522d'], WALL = ['#e3d6bd', '#efe4cc', '#d8c7a8', '#c9b49a', '#f0eee8', '#c28a68'];
  for (const [k, sc] of [[0.62, 0.55], [0.42, 0.8], [0.22, 1.1]]) {
    for (let x = -40; x < W + 40;) {
      const r = rnd(), w = (18 + r * 34) * sc;
      if (r < 0.05) {          // высотка с куполом
        const hh = (70 + rnd() * 60) * sc, bw = 26 * sc;
        g.fillStyle = haze(rnd() < 0.5 ? '#3a4f52' : '#e6dcc4', k); g.fillRect(x, base - hh, bw, hh);
        g.fillStyle = haze('#2fa39a', k); g.beginPath(); g.arc(x + bw / 2, base - hh, bw * 0.28, Math.PI, 0); g.fill();
        x += bw + 6 * sc; continue;
      }
      if (r < 0.09) {          // 5–9 эт.
        const hh = (30 + rnd() * 25) * sc, bw = (50 + rnd() * 50) * sc;
        g.fillStyle = haze(WALL[(rnd() * WALL.length) | 0], k); g.fillRect(x, base - hh, bw, hh);
        g.fillStyle = haze(ROOF[(rnd() * ROOF.length) | 0], k); g.beginPath(); g.moveTo(x - 2, base - hh); g.lineTo(x + 8 * sc, base - hh - 9 * sc); g.lineTo(x + bw - 8 * sc, base - hh - 9 * sc); g.lineTo(x + bw + 2, base - hh); g.fill();
        x += bw + 4 * sc; continue;
      }
      if (r < 0.2) {           // тополь / дерево
        g.fillStyle = haze(rnd() < 0.5 ? '#3c5a2c' : '#4f6e34', k);
        if (rnd() < 0.5) { g.beginPath(); g.ellipse(x + 5 * sc, base - 26 * sc, 5 * sc, 26 * sc, 0, 0, Math.PI * 2); g.fill(); }
        else { g.beginPath(); g.arc(x + 10 * sc, base - 16 * sc, 13 * sc, 0, Math.PI * 2); g.fill(); }
        x += 12 * sc; continue;
      }
      // частный дом с крышей
      const hh = (12 + rnd() * 10) * sc;
      g.fillStyle = haze(WALL[(rnd() * WALL.length) | 0], k); g.fillRect(x, base - hh, w, hh);
      g.fillStyle = haze(ROOF[(rnd() * ROOF.length) | 0], k); g.beginPath(); g.moveTo(x - 3, base - hh); g.lineTo(x + w / 2, base - hh - w * 0.32); g.lineTo(x + w + 3, base - hh); g.fill();
      x += w + (rnd() < 0.3 ? 0 : 3 * sc);
    }
  }
  // мечеть с четырьмя минаретами вдалеке
  { const mx = W * 0.62, k = 0.5; g.fillStyle = haze('#f2f0ea', k);
    g.fillRect(mx, base - 34, 70, 34); g.beginPath(); g.arc(mx + 35, base - 34, 22, Math.PI, 0); g.fill();
    for (const dx of [-14, 2, 68, 84]) { g.fillRect(mx + dx, base - 110, 6, 110); g.beginPath(); g.moveTo(mx + dx - 1, base - 110); g.lineTo(mx + dx + 3, base - 126); g.lineTo(mx + dx + 7, base - 110); g.fill(); } }
  // нижняя дымка + прозрачное небо сверху
  const gr = g.createLinearGradient(0, base - 60, 0, H); gr.addColorStop(0, 'rgba(196,210,220,0)'); gr.addColorStop(0.6, 'rgba(196,210,220,0.55)'); gr.addColorStop(1, 'rgba(160,170,150,1)');
  g.fillStyle = gr; g.fillRect(0, base - 60, W, H - base + 60);
  const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = 2; tex.anisotropy = 4;
  const geo = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true); geo.translate(0, 0.5, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  mesh.frustumCulled = false; mesh.renderOrder = -1;
  mesh.onBeforeRender = (r, sc, cam) => {
    const R = cam.far * 0.9;
    mesh.position.set(cam.position.x, -R * 0.012, cam.position.z); mesh.scale.set(R, R * 0.125, R);
    mesh.updateMatrixWorld(); mesh.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, mesh.matrixWorld); mesh.normalMatrix.getNormalMatrix(mesh.modelViewMatrix);
  };
  return mesh;
}

// Раскладка по спутниковому снимку центра Гудермеса (масштаб ~0.5 м/пиксель, сетка улиц повёрнута ~15°,
// здесь выпрямлена: проспект идёт с юга на север). Координаты плана: u — на восток, w — на север (метры),
// в мире: x = -u, z = w. Ноль — перекрёсток проспекта с улицей B.
function* buildGudermes(asphaltMap, lowSpec) {
  const group = new THREE.Group(), boxes = boxGrid(), circles = [];
  yield; let skyline = null;
  yield;
  const rnd = mapRand(95);
  yield;
  // карта: центр (детально, по крупному снимку) + окрестности по общему снимку города (~1,4 × 1,1 км)
  const U0 = -720, U1 = 640, W0 = -560, W1 = 540;
  yield;          // границы плана
  const WC0 = -241, WC1 = 218;
  yield;                              // центр: юг — до новой улицы (-250), север — до железной дороги
  const PW = 9.5, MED = 2.5, SW = 5, SR = 4.5, SSW = 3;
  yield;    // проспект / улицы / тротуары
  const AVH = PW + MED;
  yield;                                     // полуширина проспекта (12)
  const P = (u, w) => [-u, w];
  yield;
  const rectUW = (u0, u1, w0, w1) => [-u1, w0, -u0, w1];
  yield;   // [x0, z0, x1, z1]

  // ---------------- улицы ----------------
  // ns — вдоль проспекта (с юга на север), ew — поперёк
  const RAIL0 = 222, RAIL1 = 256;
  yield;                            // полоса железной дороги (во всю ширину, переезд — только на проспекте)
  const roads = [
    { id: 'AV', ns: true, c: 0, h: AVH, a: W0 - 60, b: W1 + 60, walk: SW },
    { id: 'A', ns: false, c: 92, h: SR, a: U0 - 60, b: 110, walk: SSW },
    { id: 'B', ns: false, c: 0, h: SR, a: U0 - 60, b: U1 + 60, walk: SSW },
    { id: 'C', ns: false, c: -97, h: SR, a: U0 - 60, b: U1 + 60, walk: SSW },
    { id: 'D', ns: false, c: -170, h: SR, a: U0 - 60, b: U1 + 60, walk: SSW },
    { id: 'STN', ns: false, c: 185, h: 4, a: 0, b: U1 + 60, walk: SSW },
    { id: 'W2', ns: true, c: -170, h: SR, a: W0 - 60, b: RAIL0 - 4, walk: SSW },
    { id: 'W1', ns: true, c: -325, h: SR, a: W0 - 60, b: RAIL0 - 4, walk: SSW },
    { id: 'E1', ns: true, c: 110, h: SR, a: -97, b: 185, walk: SSW },
    { id: 'E2', ns: true, c: 240, h: SR, a: W0 - 60, b: 185, walk: SSW },
    // трасса Р-217 «Кавказ» — по диагонали через юг города (здесь выпрямлена), 4 полосы
    { id: 'HW', ns: false, c: -330, h: 7.5, a: U0 - 60, b: U1 + 60, walk: 3, hw: true },
  ];
  yield;
  const NS_S = [-640, -555, -470, -400, 330, 420, 510, 600], NS_N = [-600, -480, -360, -240, -120, 140, 280, 420, 560];
  yield;
  const EW_S = [-500, -420, -250], EW_N = [300, 380, 460];
  yield;
  NS_S.forEach((c) => roads.push({ id: 'ns' + c, ns: true, c, h: SR, a: W0 - 60, b: RAIL0 - 4, walk: SSW }));
  yield;
  NS_N.forEach((c) => roads.push({ id: 'nn' + c, ns: true, c, h: SR, a: RAIL1 + 4, b: W1 + 60, walk: SSW }));
  yield;
  EW_S.concat(EW_N).forEach((c) => roads.push({ id: 'ew' + c, ns: false, c, h: SR, a: U0 - 60, b: U1 + 60, walk: SSW }));
  yield;

  // прямоугольник проезжей части в координатах плана
  const rUW = (r, pad = 0) => (r.ns ? [r.c - r.h - pad, r.c + r.h + pad, r.a, r.b] : [r.a, r.b, r.c - r.h - pad, r.c + r.h + pad]);
  yield;
  // отрезки [lo, hi] минус перекрытия другими дорогами (по длинной оси)
  function freeSegs(r, lo, hi, across0, across1, pad) {
    const cuts = [];
    roads.forEach((o) => {
      if (o === r || o.ns === r.ns) return;
      const q = rUW(o, pad); // o поперёк r
      const [c0, c1, l0, l1] = r.ns ? [q[0], q[1], q[2], q[3]] : [q[2], q[3], q[0], q[1]];
      // o перекрывает полосу r по поперечной оси?
      if (c1 < across0 || c0 > across1) return;
      if (r.ns) cuts.push([q[2], q[3]]); else cuts.push([q[0], q[1]]);
      void l0; void l1;
    });
    cuts.sort((p, q) => p[0] - q[0]);
    const out = []; let a = lo;
    cuts.forEach(([c0, c1]) => { if (c1 <= a) return; if (c0 > a) out.push([a, Math.min(c0, hi)]); a = Math.max(a, c1); });
    if (a < hi) out.push([a, hi]);
    return out.filter(([p, q]) => q - p > 0.5);
  }

  const grass = new THREE.MeshStandardMaterial({ map: tileTex('#5d7a3e', null, 1), roughness: 1 });
  yield; grass.userData.grassVar = 1;
  yield;
  const base = new FlatBatch(0, 6);
  yield; base.rect(-U1 - 400, W0 - 400, -U0 + 400, W1 + 400);
  yield;
  group.add(base.mesh(grass));
  yield;
  const road = new FlatBatch(0.02, 5), walk = new FlatBatch(0.035, 2), yard = new FlatBatch(0.025, 5), parks = new FlatBatch(0.03, 3), paving = new FlatBatch(0.04, 2);
  yield;
  const paint = new FlatBatch(0.03, 1);
  yield;
  const addUW = (fb, u0, u1, w0, w1) => { const q = rectUW(u0, u1, w0, w1); fb.rect(q[0], q[1], q[2], q[3]); };
  yield;

  roads.forEach((r) => {
    const [u0, u1, w0, w1] = rUW(r); addUW(road, u0, u1, w0, w1);
    // тротуары с обеих сторон, без перекрёстков
    [-1, 1].forEach((s) => {
      const c0 = r.c + s * r.h + (s > 0 ? 0 : -r.walk), c1 = r.c + s * r.h + (s > 0 ? r.walk : 0);
      freeSegs(r, r.a, r.b, c0, c1, 0).forEach(([a, b]) => (r.ns ? addUW(walk, c0, c1, a, b) : addUW(walk, a, b, c0, c1)));
    });
    // разметка: двухполосные улицы — прерывистая по оси
    if (r.hw) freeSegs(r, Math.max(r.a, U0), Math.min(r.b, U1), r.c - 1, r.c + 1, 6).forEach(([a, b]) => {
      addUW(paint, a, b, r.c - 0.3, r.c - 0.15); addUW(paint, a, b, r.c + 0.15, r.c + 0.3);     // двойная сплошная
      for (const o of [-3.75, 3.75]) for (let t = a + 2; t + 4 < b; t += 9) addUW(paint, t, t + 4, r.c + o - 0.08, r.c + o + 0.08);
    });
    else if (r.id !== 'AV') freeSegs(r, Math.max(r.a, r.ns ? W0 : U0), Math.min(r.b, r.ns ? W1 : U1), r.c - 1, r.c + 1, 6).forEach(([a, b]) => {
      for (let t = a + 2; t + 4 < b; t += 9) (r.ns ? addUW(paint, r.c - 0.08, r.c + 0.08, t, t + 4) : addUW(paint, t, t + 4, r.c - 0.08, r.c + 0.08));
    });
  });
  yield;
  // проспект: разделительная с разрывами на перекрёстках, полосы, края, зебры
  const AV = roads[0];
  yield;
  const medSegs = freeSegs(AV, AV.a, AV.b, -MED, MED, 3);
  yield;
  const med = new FlatBatch(0.05, 3), kerb = new FlatBatch(0.045, 1);
  yield;
  medSegs.forEach(([a, b]) => { addUW(med, -MED + 0.3, MED - 0.3, a + 0.3, b - 0.3); addUW(kerb, -MED, -MED + 0.3, a, b); addUW(kerb, MED - 0.3, MED, a, b); addUW(kerb, -MED, MED, a, a + 0.3); addUW(kerb, -MED, MED, b - 0.3, b); });
  yield;
  group.add(med.mesh(grass));
  yield;
  // бордюры проспекта красно-белые (как в Гудермесе): чередующиеся блоки по краю разделительной и тротуаров
  const curbIt = [[], []];
  yield;
  for (const [a, b] of medSegs) for (let t = a; t < b - 1; t += 1.2) for (const uc of [-MED + 0.15, MED - 0.15]) { yield; const [x, z] = P(uc, t + 0.6); curbIt[Math.round(t / 1.2) & 1].push({ x, z }); }
  yield;
  for (const s2 of [-1, 1]) freeSegs(AV, W0, W1, s2 > 0 ? AVH : -AVH - 0.3, s2 > 0 ? AVH + 0.3 : -AVH, 0).forEach(([a, b]) => {
    for (let t = a; t < b - 1; t += 1.2) { const [x, z] = P(s2 * (AVH + 0.15), t + 0.6); curbIt[Math.round(t / 1.2) & 1].push({ x, z }); }
  });
  yield;
  const curbG = new THREE.BoxGeometry(0.3, 0.18, 1.2);
  yield; curbG.translate(0, 0.09, 0);
  yield;
  [0xc8302c, 0xf2f2ee].forEach((c, i) => instancedChunks(group, curbG, new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }),
    curbIt[i].map((q) => ({ x: q.x, z: q.z, m: new THREE.Matrix4().makeTranslation(q.x, 0, q.z) })), false, false, 150));
  yield;
  group.add(kerb.mesh(new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.8 })));
  yield;
  [-1, 1].forEach((s) => {
    const segs = freeSegs(AV, AV.a, AV.b, s > 0 ? MED : -AVH, s > 0 ? AVH : -MED, 4);
    segs.forEach(([a, b]) => {
      const ul = s * (MED + PW / 2), ue = s * (AVH - 0.4);
      for (let t = a + 2; t + 4 < b; t += 9) addUW(paint, ul - 0.08, ul + 0.08, t, t + 4);
      addUW(paint, ue - 0.08, ue + 0.08, a, b);
    });
  });
  yield;
  roads.forEach((r) => {
    if (r.ns) return;
    if (!(r.a < AVH && r.b > -AVH)) return;       // улица не выходит на проспект
    [-1, 1].forEach((s) => {   // зебры поперёк проспекта по обе стороны от улицы
      const w0 = r.c + s * (r.h + 1.2), w1 = w0 + s * 3;
      for (let u = -AVH + 0.6; u < AVH - 0.6; u += 1.2) addUW(paint, u, u + 0.6, Math.min(w0, w1), Math.max(w0, w1));
    });
  });
  yield;
  const asph = new THREE.MeshStandardMaterial({ map: asphaltMap.clone(), roughness: 0.9 });
  yield; asph.map.repeat.set(1, 1);
  yield; asph.map.needsUpdate = true;
  yield;
  group.add(road.mesh(asph));
  yield;
  const walkM = new THREE.MeshStandardMaterial({ map: tileTex('#9c9a94', 'rgba(60,60,60,.35)', 4), roughness: 0.95 });
  yield;
  group.add(walk.mesh(walkM));
  yield;
  group.add(paint.mesh(new THREE.MeshBasicMaterial({ color: 0xe9e9e2, toneMapped: false })));
  yield;

  // ---------------- здания ----------------
  const styles = {
    panel: facadeTex('#a3a6a8', '#2d3a46', { kind: 'panel', balcony: 'rgba(80,80,80,.55)' }),
    beige: facadeTex('#d9c7a6', '#293848', { kind: 'panel' }),
    white: facadeTex('#e4e3de', '#253545', { kind: 'panel', balcony: 'rgba(160,150,140,.6)' }),
    terra: facadeTex('#b97a5e', '#2b3644', { kind: 'brick' }),
    grey: facadeTex('#7f858c', '#1f2c38', { kind: 'panel' }),
    glass: facadeTex('#5b6b78', '#2f5a80', { curtain: true }),
    cityW: facadeTex('#ecebe6', '#1f6b62', { balcony: 'rgba(31,110,100,.6)', frame: '#e8f0ee' }),
    cityDark: facadeTex('#3a4f52', '#1e4a50', { curtain: true }),           // тёмное сине-зелёное остекление (как на фото)
    pilaster: facadeTex('#e3d3b0', '#e3d3b0'),                               // бежевые пилоны-рамки
    peachBand: bandTex('#e9a560', '#f4efe6'),                                // оранжевые 5–7 эт. с белыми поясами
    creamBand: bandTex('#efe4cc', '#ffffff'),
    cityB: facadeTex('#dccbaa', '#1d5f70', { balcony: 'rgba(30,95,112,.55)' }),
    glassG: facadeTex('#4f6a66', '#1c6a5c', { curtain: true }),
    house: facadeTex('#e3d6bd', '#3a4450'),
    house2: facadeTex('#f0eee8', '#3a4450', { frame: '#7a4f30' }),           // деревянные рамы
    brick: facadeTex('#a8644a', '#38404a', { kind: 'brick' }),
    yellow: facadeTex('#e8d27a', '#3a4450'),
    shop: facadeTex('#d8d4cc', '#2c4a63', { kind: 'tile', balcony: 'rgba(40,70,100,.35)', noAC: true }),
    pink: facadeTex('#e6c3b4', '#3a4450'),
    mint: facadeTex('#cfe0cc', '#34424e'),
    cream: facadeTex('#efe2bf', '#3a4450'),
    stone: facadeTex('#c4b59a', '#323c46', { kind: 'tile', balcony: 'rgba(120,100,80,.35)' }),
    brickL: facadeTex('#c28a68', '#38404a', { kind: 'brick' }),
    peach: facadeTex('#f0cfa0', '#3a4450'),
    brickR: facadeTex('#b84a30', '#38404a', { kind: 'brick' }),                // красный кирпич частных домов
    redShop: facadeTex('#c9302c', '#2c4a63', { kind: 'tile', balcony: 'rgba(255,255,255,.25)', noAC: true }),
    maroonFrame: frameTex(),                                                 // бордовый каркас, белые лоджии (пятиэтажки на фото)
    // новые: жёлтый и белый (силикатный) кирпич, тёмный клинкер, голубая и зелёная штукатурка, бежевые панели
    brickY: facadeTex('#d6b25e', '#36404a', { kind: 'brick' }),
    brickW: facadeTex('#ddd8cc', '#33404c', { kind: 'brick' }),
    brickD: facadeTex('#6e3b2a', '#3a444e', { kind: 'brick', frame: '#e9e4d8' }),
    blue: facadeTex('#b9cddc', '#2f3e4c'),
    green: facadeTex('#a9c7a8', '#2f3e48'),
    panelB: facadeTex('#cbbfa6', '#2a3846', { kind: 'panel', balcony: 'rgba(120,90,70,.5)' }),
  };
  yield;
  // как на улицах с фото: много ярко-красного кирпича и кремовой штукатурки
  const HOUSE_ST = ['brickR', 'brickR', 'brickR', 'cream', 'cream', 'house', 'house2', 'brick', 'pink', 'mint', 'stone', 'brickL', 'peach', 'yellow', 'white', 'brickY', 'brickW', 'brickD', 'blue', 'green'];
  yield;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  yield;
  const ledBoxes = [];
  yield;
  const crowns = [], domes = [], hroofs = [], groofs = [], dishes = [], flowers = [], archs = [], pergolas = [], rotundas = [];
  yield;
  // все коробки — в атлас: низкие (дома, заборы, мелочи) отдельно от высоких (видны издалека), стекло отдельно
  CULL = [];
  yield; const cull = CULL;
  yield;
  const atlas = new Atlas();
  yield;
  const lowS = new AtlasStore(atlas), tallS = new AtlasStore(atlas), glassS = new AtlasStore(atlas), farS = new AtlasStore(atlas);
  yield;
  let cur = lowS;
  yield;
  const hex = (c) => '#' + c.toString(16).padStart(6, '0');
  yield;
  const roofT = atlas.tile('roof', roofTex('flat')), techT = atlas.tile('tech', '#8d9093');
  yield;
  const view = (tw, tr = roofT, store = null) => ({ add: (...a) => (store || cur).add(tw, tr, ...a) });
  yield;
  const solid = (c, store) => { const t = atlas.tile('c' + c, hex(c)); return view(t, t, store); };
  yield;
  const signC = [0xd0302a, 0x1f8a4c, 0x2456b8, 0xe0a81c, 0x7a2fa0], signs = signC.map((c) => solid(c));
  yield;
  const gateC = [0x2f4a3a, 0x5a3a28, 0x22303f, 0x6b6e70], gates = gateC.map((c) => solid(c));
  yield;
  const batches = {};
  yield; Object.keys(styles).forEach((k) => { batches[k] = view(atlas.tile(k, styles[k]), roofT, k === 'glass' ? glassS : null); });
  yield;
  const tech = view(techT, techT);
  yield;
  const FL = 3.1;
  yield;
  const FLAT = [3.2, 30], WALLV = 0.88;
  yield;
  // свободно ли место: ни коробок рядом, ни дороги с тротуаром (скамейки, деревья, дома не ставим на проезжую часть)
  const onRoadUW = (u, w, r) => roads.some((q) => { const pad = q.h + (q.walk || 3) + r; return q.ns ? Math.abs(u - q.c) < pad && w > q.a - r && w < q.b + r : Math.abs(w - q.c) < pad && u > q.a - r && u < q.b + r; });
  yield;
  const freeAt = (x, z, r) => { if (onRoadUW(-x, z, r)) return false; for (const b of boxes.near(x, z, r)) if (x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r) return false; return true; };
  yield;

  // дома не должны залезать на дорогу и тротуар: сдвигаем коробку (план u,w; размеры sx по u, sz по w) от дороги.
  // Если зажата между дорогами — null (не строим)
  function clearRoads(u, w, sx, sz) {
    for (let it = 0; it < 4; it++) {
      let moved = false;
      for (const r of roads) {
        const pad = r.h + (r.walk || 3) + 0.4;
        if (r.ns) {
          if (w + sz / 2 <= r.a || w - sz / 2 >= r.b) continue;
          if (Math.abs(u - r.c) >= pad + sx / 2) continue;
          u = u >= r.c ? r.c + pad + sx / 2 : r.c - pad - sx / 2; moved = true;
        } else {
          if (u + sx / 2 <= r.a || u - sx / 2 >= r.b) continue;
          if (Math.abs(w - r.c) >= pad + sz / 2) continue;
          w = w >= r.c ? r.c + pad + sz / 2 : r.c - pad - sz / 2; moved = true;
        }
      }
      if (!moved) return [u, w];
    }
    return null;
  }
  let inHouse = 0;
  yield;

  // многоэтажка (центр в координатах плана)
  function building(u, w, sx, sz, floors, style, crown, dome) {
    const cr = clearRoads(u, w, sx + 2, sz + 2); if (!cr) return; [u, w] = cr;
    const prevStore = cur; cur = tallS;
    const [cx, cz] = P(u, w);
    const h = floors * FL + 1.2, B = batches[style];
    B.add(cx, h / 2, cz, sx, h, sz);
    const pt = 0.25, ph = 0.9;
    B.add(cx, h + ph / 2, cz - sz / 2 + pt / 2, sx, ph, pt, FLAT, WALLV);
    B.add(cx, h + ph / 2, cz + sz / 2 - pt / 2, sx, ph, pt, FLAT, WALLV);
    B.add(cx - sx / 2 + pt / 2, h + ph / 2, cz, pt, ph, sz - 2 * pt, FLAT, WALLV);
    B.add(cx + sx / 2 - pt / 2, h + ph / 2, cz, pt, ph, sz - 2 * pt, FLAT, WALLV);
    if (floors >= 9) {   // ночная подсветка высоток: тёплые белые линии по углам, поясам и по крыше (как в Гудермесе)
      const o = 0.12, t = 0.16;
      for (const [sx2, sz2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ledBoxes.push([cx + sx2 * (sx / 2 + o), h / 2 + 1, cz + sz2 * (sz / 2 + o), t, h - 2, t]);
      const bands = [h - 0.25]; for (let f = 4; f < floors - 1; f += 4) bands.push(f * FL + 1.2);
      for (const y of bands) {
        ledBoxes.push([cx, y, cz - sz / 2 - o, sx + 2 * o, t, t], [cx, y, cz + sz / 2 + o, sx + 2 * o, t, t]);
        ledBoxes.push([cx - sx / 2 - o, y, cz, t, t, sz + 2 * o], [cx + sx / 2 + o, y, cz, t, t, sz + 2 * o]);
      }
    }
    if (floors >= 9 && !crown && !dome) tech.add(cx + (rnd() - 0.5) * sx * 0.3, h + 1.6, cz + (rnd() - 0.5) * sz * 0.3, Math.min(6, sx * 0.3), 3.2, Math.min(5, sz * 0.3), [4, 4]);
    boxes.push([cx - sx / 2 - 0.6, cz - sz / 2 - 0.6, cx + sx / 2 + 0.6, cz + sz / 2 + 0.6]);
    if (crown) crowns.push({ x: cx, z: cz, y: h + 0.9, s: Math.min(sx, sz), c: crown });
    if (dome) domes.push({ x: cx, z: cz, y: h + 1.1, s: Math.min(sx, sz) * 0.3, c: dome });
    relief(B, cx, cz, sx, sz, h, floors, style);
    // кондиционеры на фасадах, козырёк над входом, тарелки на крыше
    const n = Math.round(floors * 1.4);
    for (let i = 0; i < n; i++) {
      const f = 2 + Math.floor(rnd() * (floors - 2)), side = Math.floor(rnd() * 4), t = (rnd() - 0.5) * 0.8, y = 1.2 + f * FL + 0.5;
      if (side < 2) tech.add(cx + t * sx, y, cz + (side ? 1 : -1) * (sz / 2 + 0.25), 0.9, 0.55, 0.5, [4, 4]);
      else tech.add(cx + (side === 2 ? 1 : -1) * (sx / 2 + 0.25), y, cz + t * sz, 0.5, 0.55, 0.9, [4, 4]);
    }
    tech.add(cx, 3.6, cz - sz / 2 - 2.2, Math.min(8, sx * 0.5), 0.3, 3.2, [4, 4]);
    // разнообразие: пентхаус-надстройка или ступенчатая пристройка (не у «Гудермес-Сити»)
    if (!crown && !dome && style !== 'glass' && floors >= 9) {
      const r = rnd();
      if (r < 0.4) { const ph2 = FL * (1 + Math.floor(rnd() * 2)); B.add(cx + (rnd() - 0.5) * sx * 0.2, h + ph2 / 2 + 0.9, cz, sx * 0.55, ph2, sz * 0.6, [3.2, 3.1]); }
      else if (r < 0.75) {
        const long = sx >= sz, af = Math.max(4, Math.round(floors * (0.4 + rnd() * 0.25))), ah = af * FL + 1.2, aw = (long ? sz : sx) * 0.9, al = 9 + rnd() * 6;
        const st2 = pick(['beige', 'white', 'terra', 'panel', 'stone', 'cream', 'panelB', 'brickW', 'brickY']);
        if (long) { batches[st2].add(cx + sx / 2 + al / 2 - 0.5, ah / 2, cz, al, ah, aw); boxes.push([cx + sx / 2 - 0.5, cz - aw / 2, cx + sx / 2 + al, cz + aw / 2]); }
        else { batches[st2].add(cx, ah / 2, cz + sz / 2 + al / 2 - 0.5, aw, ah, al); boxes.push([cx - aw / 2, cz + sz / 2 - 0.5, cx + aw / 2, cz + sz / 2 + al]); }
      }
    }
    for (let i = 0; i < 3; i++) dishes.push([cx + (rnd() - 0.5) * sx * 0.7, h + 0.9, cz + (rnd() - 0.5) * sz * 0.7]);
    cur = prevStore;
  }
  function relief(B, cx, cz, w, d, h, floors, style) {
    const city = style === 'cityW' || style === 'cityB';
    if (style === 'cityDark' || style === 'glass') {
      // тёмное стекло в бежевой «раме»: угловые пилоны, вертикальные пилястры по центру граней, светлый венец и цоколь
      const Pl = batches.pilaster, ph0 = 2 * FL;
      Pl.add(cx, ph0 / 2, cz, w + 1.0, ph0, d + 1.0, FLAT, WALLV);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) Pl.add(cx + sx * (w / 2 - 1.0), h / 2 + 0.6, cz + sz * (d / 2 - 1.0), 2.4, h + 1.2, 2.4, FLAT, WALLV);
      for (const k of [-0.18, 0.18]) {
        Pl.add(cx + k * w, h / 2, cz + d / 2 + 0.2, 0.7, h, 0.4, FLAT, WALLV); Pl.add(cx + k * w, h / 2, cz - d / 2 - 0.2, 0.7, h, 0.4, FLAT, WALLV);
        Pl.add(cx + w / 2 + 0.2, h / 2, cz + k * d, 0.4, h, 0.7, FLAT, WALLV); Pl.add(cx - w / 2 - 0.2, h / 2, cz + k * d, 0.4, h, 0.7, FLAT, WALLV);
      }
      Pl.add(cx, h + 0.3, cz, w + 1.4, 1.6, d + 1.4, FLAT, WALLV);
      if (style === 'glass') {   // бизнес-центр: белые арки на фасадах во всю высоту
        for (const sd of [-1, 1]) {
          batches.white.add(cx - w * 0.22, h * 0.5, cz + sd * (d / 2 + 0.35), 0.6, h * 0.82, 0.3, FLAT, WALLV);
          batches.white.add(cx + w * 0.22, h * 0.5, cz + sd * (d / 2 + 0.35), 0.6, h * 0.82, 0.3, FLAT, WALLV);
          archs.push({ x: cx, y: h * 0.91, z: cz + sd * (d / 2 + 0.35), r: w * 0.22, ry: 0 });
        }
      }
      return;
    }
    const ph = floors >= 9 ? 2 * FL : FL;
    batches[style === 'glass' ? 'grey' : style].add(cx, ph / 2, cz, w + 1.0, ph, d + 1.0, FLAT, 0.62);   // витрины первого этажа
    const step = floors >= 12 ? 4 : 5;
    for (let f = step; f < floors; f += step) B.add(cx, 1.2 + f * FL, cz, w + 0.6, 0.35, d + 0.6, FLAT, WALLV);
    B.add(cx, h - 0.2, cz, w + 0.9, 0.5, d + 0.9, FLAT, WALLV);
    if (city || style === 'glass') {
      const G = batches[style === 'glass' ? 'grey' : 'glassG'];
      const bw = w * 0.34, bd = d * 0.34, out = 1.0, hh = h - ph - 0.6, yy = ph + hh / 2;
      G.add(cx, yy, cz + d / 2 + out / 2, bw, hh, out, [3.2, 3.1]);
      G.add(cx, yy, cz - d / 2 - out / 2, bw, hh, out, [3.2, 3.1]);
      G.add(cx + w / 2 + out / 2, yy, cz, out, hh, bd, [3.2, 3.1]);
      G.add(cx - w / 2 - out / 2, yy, cz, out, hh, bd, [3.2, 3.1]);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add(cx + sx * (w / 2 - 1.2), h / 2 + 0.3, cz + sz * (d / 2 - 1.2), 2.8, h + 0.6, 2.8, FLAT, WALLV);
      return;
    }
    if (floors >= 12) {
      const long = w >= d, L = long ? w : d, ew = Math.min(6, L * 0.22), out = 0.9, eh = h - ph, ey = ph + eh / 2;
      for (const k of [-0.25, 0.25]) for (const sd of [-1, 1]) {
        if (long) B.add(cx + k * L, ey, cz + sd * (d / 2 + out / 2), ew, eh, out);
        else B.add(cx + sd * (w / 2 + out / 2), ey, cz + k * L, out, eh, ew);
      }
      return;
    }
    if (floors < 5) return;
    const long = w >= d, L = (long ? w : d) * 0.8, out = 1.2;
    for (let f = 1; f < floors; f++) {
      const y = 1.2 + f * FL;
      for (const sd of [-1, 1]) {
        if (long) { B.add(cx, y + 0.1, cz + sd * (d / 2 + out / 2), L, 0.2, out, FLAT, WALLV); B.add(cx, y + 0.6, cz + sd * (d / 2 + out - 0.06), L, 1.0, 0.12, FLAT, WALLV); }
        else { B.add(cx + sd * (w / 2 + out / 2), y + 0.1, cz, out, 0.2, L, FLAT, WALLV); B.add(cx + sd * (w / 2 + out - 0.06), y + 0.6, cz, 0.12, 1.0, L, FLAT, WALLV); }
      }
    }
  }
  // невысокое здание с вальмовой крышей (школы, магазины, администрации, частные дома)
  // крыши: зелёный и серый металл — чаще всего, дальше красная/бордовая/коричневая/синяя
  const ROOFC = [0x2f7a4a, 0x2f7a4a, 0x3a8a55, 0x2f6b55, 0x9aa0a6, 0x8e959b, 0xb8433a, 0xc0503f, 0x3d5f9e, 0x8a3a35, 0x5a6f8c, 0x7a4a3a, 0xa0522d, 0x6e2f2a,
    0xb3392a, 0xc4562f, 0x9c2f26, 0xb5502e, 0x7d2a24, 0x5b3326, 0xc06a3a];
  yield;   // + красная/терракотовая/вишнёвая черепица
  // частный дом: разные формы — с пристройкой буквой Г, верандой с колоннами, балконом, гаражом, трубой;
  // разные стены (кирпич, штукатурка разных цветов, камень) и крыши (вальмовая/двускатная/плоская, металл/черепица)
  // fw — куда смотрит фасад (по w: +1 / -1)
  function house(u, w, fw) {
    const sx = 8 + rnd() * 3.5, sz = 7.5 + rnd() * 3, fl = rnd() < 0.62 ? 2 : 1, st = pick(HOUSE_ST);
    const cr = clearRoads(u, w, sx + 8, sz + 4); if (!cr) return; [u, w] = cr;   // с запасом на пристройку и веранду
    inHouse++; try { houseBody(u, w, fw, sx, sz, fl, st); } finally { inHouse--; }
  }
  function houseBody(u, w, fw, sx, sz, fl, st) {
    const rt = rnd() < 0.45 ? 'gable' : rnd() < 0.9 ? 'hip' : 'flat', rc = pick(ROOFC), pitch = 0.22 + rnd() * 0.16;
    low(u, w, sx, sz, fl, st, rc, pitch, rt);
    const [cx, cz] = P(u, w), fz = cz + fw * sz / 2, h = fl * 3.1 + 0.6;
    const W = batches.white;
    const r = rnd();
    if (r < 0.3) {          // пристройка сбоку (буквой Г)
      const s2 = rnd() < 0.5 ? -1 : 1, wx = 4 + rnd() * 3, wz = 5 + rnd() * 3;
      const [ax] = P(u + s2 * (sx / 2 + wx / 2 - 0.3), w);
      low(-ax, w + fw * (sz - wz) / 2 * (rnd() < 0.5 ? 1 : -1) * 0.5, wx, wz, 1, rnd() < 0.5 ? st : pick(HOUSE_ST), rnd() < 0.5 ? rc : pick(ROOFC), 0.25, rnd() < 0.5 ? 'gable' : 'hip');
    } else if (r < 0.55) {  // гараж с плоской крышей
      const s2 = rnd() < 0.5 ? -1 : 1, [ax] = P(u + s2 * (sx / 2 + 2.6), w);
      low(-ax, w + fw * 1, 5, 6, 1, pick(['grey', 'stone', st]), 0x777777, 0.1, 'flat');
    }
    if (rnd() < 0.55) {     // веранда: плита, колонны, навес
      const vw = sx * (0.5 + rnd() * 0.4), dz = fw * 1.4;
      W.add(cx, 0.25, fz + dz, vw, 0.5, 2.8, FLAT, WALLV);
      for (const k of [-0.45, 0, 0.45]) if (k || rnd() < 0.5) W.add(cx + k * vw, 1.75, fz + fw * 2.5, 0.28, 2.5, 0.28, FLAT, WALLV);
      tech.add(cx, 3.05, fz + dz, vw + 0.4, 0.15, 3.0, [4, 4]);
    }
    if (fl === 2 && rnd() < 0.5) {   // балкон второго этажа с ограждением
      const bw = sx * 0.4, bx = cx + (rnd() - 0.5) * sx * 0.3;
      W.add(bx, 3.8, fz + fw * 0.7, bw, 0.18, 1.4, FLAT, WALLV);
      gates[Math.floor(rnd() * gates.length)].add(bx, 4.35, fz + fw * 1.35, bw, 0.9, 0.06, [4, 4]);
    }
    if (rnd() < 0.5) tech.add(cx + (rnd() - 0.5) * sx * 0.5, h + 1.6, cz + (rnd() - 0.5) * sz * 0.4, 0.7, 2.2, 0.7, [4, 4]);   // труба
    if (rnd() < 0.35) dishes.push([cx + (rnd() - 0.5) * sx * 0.6, h + 0.2, cz + (rnd() - 0.5) * sz * 0.6]);
  }
  function low(u, w, sx, sz, floors, style, roof, pitch = 0.32, rtype = 'hip') {
    { const cr = clearRoads(u, w, sx + 1, sz + 1); if (!cr) return;
      if (inHouse) { if (Math.abs(cr[0] - u) > 0.01 || Math.abs(cr[1] - w) > 0.01) return; }   // пристройка/гараж не влезают — без них
      else [u, w] = cr; }
    const [cx, cz] = P(u, w);
    const h = floors * 3.1 + 0.6;
    batches[style].add(cx, h / 2, cz, sx, h, sz, [3.2, 3.1]);
    const rc = roof != null ? roof : pick(ROOFC);
    if (rtype === 'gable') groofs.push({ x: cx, z: cz, y: h, w: sx + 0.9, d: sz + 0.9, h: Math.min(sx, sz) * pitch * 1.1, c: rc });
    else if (rtype === 'flat') {
      tech.add(cx, h + 0.35, cz - sz / 2 + 0.12, sx, 0.7, 0.25, [4, 4]); tech.add(cx, h + 0.35, cz + sz / 2 - 0.12, sx, 0.7, 0.25, [4, 4]);
      tech.add(cx - sx / 2 + 0.12, h + 0.35, cz, 0.25, 0.7, sz, [4, 4]); tech.add(cx + sx / 2 - 0.12, h + 0.35, cz, 0.25, 0.7, sz, [4, 4]);
    } else hroofs.push({ x: cx, z: cz, y: h, w: sx + 0.9, d: sz + 0.9, p: pitch, c: rc });
    boxes.push([cx - sx / 2, cz - sz / 2, cx + sx / 2, cz + sz / 2]);
    // вывески и козырьки у магазинов
    if ((style === 'shop' || style === 'brick' || style === 'yellow' || style === 'white' || style === 'redShop' || style === 'brickL') && floors <= 3) {
      // торговые ряды как на улице 40 лет Победы: крупные цветные вывески по фасаду, несколько на одном здании, козырёк над входами
      const long = sx >= sz, Lf = long ? sx : sz;
      for (const sd of [-1, 1]) {
        if (rnd() < 0.25) continue;
        const n = 1 + Math.floor(rnd() * 3), seg = Lf / n;
        for (let i = 0; i < n; i++) {
          const k = Math.floor(rnd() * signs.length), L = seg * (0.7 + rnd() * 0.25), off = -Lf / 2 + seg * (i + 0.5), hh = 1.0 + rnd() * 1.4, yy = 3.4 + hh / 2;
          if (long) signs[k].add(cx + off, yy, cz + sd * (sz / 2 + 0.12), L, hh, 0.2, [4, 4]);
          else signs[k].add(cx + sd * (sx / 2 + 0.12), yy, cz + off, 0.2, hh, L, [4, 4]);
        }
        if (long) tech.add(cx, 3.0, cz + sd * (sz / 2 + 0.9), Lf * 0.9, 0.12, 1.8, [4, 4]); else tech.add(cx + sd * (sx / 2 + 0.9), 3.0, cz, 1.8, 0.12, Lf * 0.9, [4, 4]);
      }
    }
  }
  // забор вдоль линии (в плане), ворота — разрывы
  const FENCEC = ['brickR', 'brickR', 'cream', 'beige', 'brick', 'grey', 'brickY', 'brickW'];
  yield;
  function fence(u0, w0, u1, w1) {
    const [x0, z0] = P(u0, w0), [x1, z1] = P(u1, w1);
    const st = FENCEC[Math.floor(rnd() * FENCEC.length)];
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lx = Math.abs(x1 - x0), lz = Math.abs(z1 - z0);
    batches[st].add(cx, 1.1, cz, Math.max(lx, 0.25), 2.2, Math.max(lz, 0.25), FLAT, WALLV);
    boxes.push([cx - Math.max(lx, 0.25) / 2, cz - Math.max(lz, 0.25) / 2, cx + Math.max(lx, 0.25) / 2, cz + Math.max(lz, 0.25) / 2]);
  }
  // частный сектор: плотные участки по периметру квартала + забор с воротами по улицам
  function privateSector(u0, u1, w0, w1, dens = 60) {
    addUW(parks, u0, u1, w0, w1);          // дворы — трава
    // ряды вдоль северной и южной сторон квартала, участки по 12–14 м
    for (const edge of [w1, w0]) {
      const s = edge === w1 ? -1 : 1;
      let u = u0 + 0.5;
      const gatesAt = [];
      while (u + 9 < u1) {
        const plot = 12 + rnd() * 2.5, uw = u + plot / 2 - 1, ww = edge + s * (5.4 + rnd() * 1.6);
        if (freeAt(-uw, ww, 0.6)) house(uw, ww, -s);
        gatesAt.push(u + plot - 3.6);
        u += plot;
      }
      // забор с воротами у каждого участка, к воротам — плиточный заезд
      let f0 = u0;
      gatesAt.forEach((g) => {
        if (g + 3.6 > u1) return;
        if (g - f0 > 0.5) fence(f0, edge, g, edge);
        const [gx, gz] = P(g + 1.8, edge), k = Math.floor(rnd() * gates.length);
        gates[k].add(gx, 1.25, gz, 3.6, 2.5, 0.12, [4, 4]); tech.add(gx, 2.6, gz, 4.0, 0.25, 0.4, [4, 4]);
        boxes.push([gx - 1.8, gz - 0.2, gx + 1.8, gz + 0.2]);
        addUW(paving, g, g + 3.6, Math.min(edge, edge + s * 7), Math.max(edge, edge + s * 7));
        f0 = g + 3.6;
      });
      if (u1 - f0 > 0.5) fence(f0, edge, u1, edge);
    }
    // глубина квартала — плотные ряды домов
    for (let w = w0 + 22; w < w1 - 20; w += 13.5) for (let u = u0 + 3; u + 9 < u1; u += 13 + rnd() * 2) {
      const uw = u + 5, ww = w + (rnd() - 0.5) * 3;
      if (freeAt(-uw, ww, 1.2)) house(uw, ww, rnd() < 0.5 ? 1 : -1);
    }
    // сады: фруктовые деревья, тополя, кусты
    for (let k = 0; k < (u1 - u0) * (w1 - w0) / dens; k++) {
      const u = u0 + rnd() * (u1 - u0), w = w0 + rnd() * (w1 - w0), [x, z] = P(u, w), t = rnd();
      if (freeAt(x, z, t < 0.75 ? 1.3 : 0.6)) trees.push([x, z, t < 0.5 ? 0 : t < 0.62 ? 1 : t < 0.75 ? 3 : 2]);
    }
  }
  // плотная застройка по краям квартала: магазины, конторы, дома 1–3 эт. фасадом к улице (где свободно)
  function fillEdges(u0, u1, w0, w1, opts = {}) {
    const sts = opts.st || ['shop', 'redShop', 'brickL', 'brickR', 'cream', 'shop', 'brick', 'white', 'peach', 'brickY', 'brickD', 'blue', 'green'];
    const edges = [[w1, -1, true], [w0, 1, true], [u0, 1, false], [u1, -1, false]];
    for (const [e, s, alongU] of edges) {
      const lo = alongU ? u0 : w0, hi = alongU ? u1 : w1;
      for (let t = lo + 1; t + 8 < hi;) {
        const len = 9 + rnd() * 9, dep = 8 + rnd() * 5, fl = 1 + Math.floor(rnd() * 3);
        const cU = alongU ? t + len / 2 : e + s * (dep / 2 + 0.8), cW = alongU ? e + s * (dep / 2 + 0.8) : t + len / 2;
        const sx = alongU ? len : dep, sz = alongU ? dep : len, [x, z] = P(cU, cW);
        if (freeAt(x, z, Math.max(sx, sz) / 2 + 0.8)) {
          const rt = rnd() < 0.35 ? 'flat' : rnd() < 0.6 ? 'gable' : 'hip';
          low(cU, cW, sx, sz, fl, pick(sts), pick(ROOFC), 0.2 + rnd() * 0.12, rt);
        }
        t += len + 0.6 + rnd() * 2.5;
      }
    }
    for (let k = 0; k < (u1 - u0) * (w1 - w0) / 160; k++) { const u = u0 + rnd() * (u1 - u0), w = w0 + rnd() * (w1 - w0), [x, z] = P(u, w), t = rnd(); if (freeAt(x, z, 1.5)) trees.push([x, z, t < 0.5 ? 0 : t < 0.65 ? 3 : t < 0.75 ? 1 : 2]); }
    // газоны во дворах
    for (let k = 0; k < 3; k++) { const a = u0 + 14 + rnd() * Math.max(1, u1 - u0 - 40), b = w0 + 14 + rnd() * Math.max(1, w1 - w0 - 40); addUW(parks, a, a + 10 + rnd() * 14, b, b + 8 + rnd() * 12); }
  }
  const trees = [], lamps = [];
  yield;
  let mosque = null;
  yield; const fountains = [];
  yield;
  const I = 9, IA = AVH + SW + 1.5;
  yield;   // отступ квартала от оси улицы / проспекта

  // --- «Гудермес-Сити»: два квартала башен между проспектом и улицей W2 (позиции со снимка) ---
  addUW(parks, -170 + I, -IA, I, 92 - I);
  yield;
  addUW(parks, -170 + I, -IA, -97 + I, -I);
  yield;
  const TW = 17;
  yield;
  const TEAL = 0x2fa39a, BLUE = 0x2a4f9a;
  yield;   // бирюзовые стеклянные купола и синие шатры, как на фото
  [[-120, 74, 'cityDark', 0, TEAL], [-133, 29, 'cityW', BLUE], [-98, 31, 'cityB', 0, TEAL], [-52, 37, 'cityDark', 0, TEAL], [-34, 73, 'cityW', 0, TEAL],
    [-141, -36, 'cityDark', 0, TEAL], [-47, -19, 'cityW', BLUE], [-127, -78, 'cityB', 0, TEAL], [-43, -67, 'cityDark', 0, TEAL]]
    .forEach(([u, w, st, cr, dm]) => building(u, w, TW, TW, 16, st, cr || null, dm || null));
  yield;
  building(-88, -38, 22, 24, 18, 'glass', null, TEAL);
  yield;                // бизнес-центр 18 эт.: тёмное стекло, белые арки, купол
  for (let k = 0; k < 110; k++) { yield; const u = -165 + rnd() * 145, w = -90 + rnd() * 175, [x, z] = P(u, w), t = rnd(); if (Math.abs(w) > 10 && freeAt(x, z, 2.5)) trees.push([x, z, t < 0.6 ? 0 : t < 0.75 ? 3 : t < 0.85 ? 1 : 2]); }
  yield;
  // белые арки-беседки и ротонда в сквере (как на фото у проспекта)
  for (const [u, w, ry] of [[-30, -30, 0], [-30, -50, 0], [-30, -70, 0], [-60, -84, Math.PI / 2], [-30, 30, 0], [-30, 50, 0]]) { yield; const [x, z] = P(u, w); if (freeAt(x, z, 2)) pergolas.push({ x, z, ry }); }
  yield;
  rotundas.push(P(-75, 12), P(-150, 58));
  yield;
  fountains.push(P(-85, 55), P(-95, -62));
  yield;
  // клумбы и кусты в скверах «Гудермес-Сити»
  for (let k = 0; k < 60; k++) { yield;
    const u = -165 + rnd() * 145, w = -90 + rnd() * 175, [x, z] = P(u, w);
    if (Math.abs(w) < 10 || !freeAt(x, z, 2)) continue;
    if (k % 3 === 0) flowers.push([x, z, 1.2 + rnd() * 1.6]); else trees.push([x, z, 2]);
  }
  yield;

  // --- севернее улицы A: новые башни (на снимке — стройка) ---
  addUW(yard, -170 + I, -IA, 92 + I, WC1);
  yield;
  building(-60, 134, 18, 18, 16, 'beige', 0x2a8f7a);
  yield; building(-30, 137, 16, 16, 16, 'white', 0x2a8f7a);
  yield;
  building(-120, 150, 18, 30, 12, 'beige');
  yield; building(-70, 205, 40, 14, 9, 'panel');
  yield;
  fillEdges(-170 + I, -IA, 92 + I, WC1);
  yield;
  addUW(yard, -325 + I, -170 - I, 92 + I, 160);
  yield;
  building(-267, 131, 18, 18, 18, 'white', 0x2f6fa0);
  yield; building(-226, 132, 18, 18, 18, 'beige', 0x2f6fa0);
  yield;
  privateSector(-325 + I, -170 - I, 160, WC1);
  yield;

  // --- запад: частный сектор + школа ---
  low(-275, 55, 40, 16, 3, 'brick', 0xb8433a);
  yield; low(-292, 35, 12, 26, 3, 'brick', 0xb8433a);
  yield;   // школа (буквой Г)
  privateSector(-325 + I, -170 - I, -97 + I, -I);
  yield;
  privateSector(-325 + I, -170 - I, -170 + I, -97 - I);
  yield;
  privateSector(-325 + I, -170 - I, WC0, -170 - I);
  yield;
  { // у школы — двор и дома по краям
    addUW(yard, -325 + I, -170 - I, I, 92 - I);
    for (let u = -232; u < -185; u += 16) low(u, 75, 11, 10, 2, rnd() < 0.5 ? 'house' : 'house2');
    for (let u = -232; u < -185; u += 16) low(u, 18, 11, 10, 2, rnd() < 0.5 ? 'house' : 'house2');
  }
  yield;
  fillEdges(-325 + I, -170 - I, I, 92 - I, { st: HOUSE_ST });
  yield;
  fillEdges(-325 + I, -170 - I, 92 + I, 156, { st: HOUSE_ST });
  yield;

  // --- юг, западнее проспекта: пятиэтажки с синими крышами и девятиэтажка ---
  addUW(yard, -170 + I, -IA, -170 + I, -97 - I);
  yield;
  low(-40, -134, 14, 52, 6, 'peachBand', 0x7a3e32, 0.2);
  yield; low(-75, -134, 14, 52, 6, 'peachBand', 0x7a3e32, 0.2);
  yield;
  building(-125, -120, 44, 13, 9, 'maroonFrame');
  yield;
  low(-125, -150, 30, 12, 2, 'shop', 0x8a3a35);
  yield;
  addUW(yard, -170 + I, -IA, WC0, -170 - I);
  yield;
  low(-45, -200, 13, 30, 5, 'creamBand', 0x2f6b4f, 0.18);
  yield; low(-100, -195, 40, 13, 5, 'peachBand', 0x7a3e32, 0.18);
  yield;
  fillEdges(-170 + I, -IA, -170 + I, -97 - I);
  yield; fillEdges(-170 + I, -IA, WC0, -170 - I);
  yield;

  // --- восток, A…вокзальная: административные здания, синяя крыша ---
  addUW(yard, IA, 110 - I, 92 + I, 185 - I);
  yield;
  low(65, 150, 34, 22, 3, 'white', 0x3d5f9e);
  yield; low(40, 112, 20, 12, 2, 'brick', 0xb8433a);
  yield; low(80, 112, 18, 12, 2, 'brick', 0xa8473b);
  yield;
  fillEdges(IA, 110 - I, 92 + I, 185 - I);
  yield;

  // --- восток, B…A: красные крыши вдоль улиц, плотно ---
  addUW(yard, IA, 110 - I, I, 92 - I);
  yield;
  [[32, 75, 18, 12], [55, 75, 18, 12], [80, 74, 20, 12], [30, 45, 14, 20], [70, 40, 24, 14], [92, 20, 14, 18], [40, 17, 22, 12], [62, 17, 14, 12]].forEach(([u, w, a, b]) => low(u, w, a, b, 2 + (rnd() < 0.4 ? 1 : 0), rnd() < 0.5 ? 'brick' : 'house', rnd() < 0.7 ? 0xb8433a : 0x8a3a35));
  yield;

  fillEdges(IA, 110 - I, I, 92 - I);
  yield;

  // --- мечеть в парке (восточнее улицы E1) ---
  addUW(parks, 110 + I, 240 - I, I, 185 - I);
  yield;
  mosque = { x: -170, z: 98 };
  yield;
  fountains.push(P(170, 40));
  yield;
  addUW(paving, 160, 180, I, 185 - I);
  yield; addUW(paving, 110 + I, 240 - I, 32, 48);
  yield; addUW(paving, 110 + I, 240 - I, 150, 160);
  yield;
  for (let k = 0; k < 60; k++) { yield;
    const u = 120 + rnd() * 110, w = 12 + rnd() * 165, [x, z] = P(u, w);
    if (Math.abs(u - 170) < 26 || !freeAt(x, z, 2)) continue;
    const t = rnd(); if (t < 0.4) trees.push([x, z, 0]); else if (t < 0.55) trees.push([x, z, 1]); else if (t < 0.8) trees.push([x, z, 2]); else flowers.push([x, z, 1 + rnd() * 1.5]);
  }
  yield;
  // аллея тополей вдоль дорожки к мечети
  for (let w = 14; w < 175; w += 7) for (const du of [-12, 12]) { yield; const [x, z] = P(170 + du, w); if (freeAt(x, z, 1.5)) trees.push([x, z, 1]); }
  yield;

  // --- восток, C…B: торговые 2–3 эт., жёлтое здание, пятиэтажка у проспекта ---
  addUW(yard, IA, 240 - I, -97 + I, -I);
  yield;
  low(30, -50, 13, 56, 5, 'maroonFrame', 0x2f6b4f, 0.16);
  yield;    // длинная пятиэтажка: бордовый каркас, белые лоджии, зелёная крыша
  for (let i = 0; i < 26; i++) dishes.push([-30 + (rnd() < 0.5 ? -6.9 : 6.9) * 0, 1.2 + (1 + Math.floor(rnd() * 4)) * 3.1, -50 + (rnd() - 0.5) * 50].map((v, j) => (j === 0 ? -(30 + (rnd() < 0.5 ? -6.8 : 6.8)) : v)));
  yield;
  low(75, -40, 7, 34, 2, 'yellow', 0xd9c46a, 0.15);
  yield;
  [[60, -78, 22, 12], [95, -75, 16, 14], [125, -20, 14, 12], [150, -25, 18, 14], [180, -20, 16, 12], [205, -30, 18, 20], [130, -70, 26, 14], [170, -72, 20, 14], [205, -72, 18, 12], [100, -30, 12, 14]]
    .forEach(([u, w, a, b]) => low(u, w, a, b, 2 + (rnd() < 0.5 ? 1 : 0), ['brick', 'house', 'shop', 'house2'][Math.floor(rnd() * 4)]));
  yield;

  fillEdges(IA, 240 - I, -97 + I, -I);
  yield;

  // --- восток, D…C: рынок — длинные ряды под одной крышей ---
  addUW(yard, IA, 240 - I, -170 + I, -97 - I);
  yield;
  for (let w = -112; w > -162; w -= 12) low(185, w, 70, 7.5, 1, 'shop', 0x6d5446, 0.12);
  yield;
  low(45, -130, 30, 24, 3, 'shop', 0x8a3a35);
  yield; low(95, -150, 34, 14, 2, 'brick', 0xb8433a);
  yield; low(95, -115, 30, 12, 2, 'white', 0xc0503f);
  yield;
  addUW(yard, IA, 240 - I, WC0, -170 - I);
  yield;
  for (let w = -185; w > -210; w -= 12) low(185, w, 70, 7.5, 1, 'shop', 0x6d5446, 0.12);
  yield;
  low(50, -195, 34, 14, 3, 'brick', 0xb8433a);
  yield;
  fillEdges(IA, 150, -170 + I, -97 - I);
  yield; fillEdges(IA, 150, WC0, -170 - I);
  yield;

  // --- северо-восток: вокзал и железная дорога ---
  addUW(yard, IA, 240 - I, 185 + I, 222);
  yield;
  low(150, 205, 70, 14, 2, 'white', 0x3f7f5a, 0.2);
  yield;     // вокзал
  low(60, 205, 26, 12, 2, 'house2', 0x3d5f9e);
  yield;
  fillEdges(IA, 240 - I, 185 + I, 220, { st: ['white', 'cream', 'stone', 'shop'] });
  yield;
  const rails = new FlatBatch(0.03, 4);
  yield;
  addUW(rails, U0, -AVH - 1, RAIL0 + 4, RAIL1 - 4);
  yield; addUW(rails, AVH + 1, U1, RAIL0 + 4, RAIL1 - 4);
  yield;
  group.add(rails.mesh(new THREE.MeshStandardMaterial({ color: 0x6b6459, roughness: 1 })));
  yield;
  const railMat = new THREE.MeshStandardMaterial({ color: 0x8a8d90, metalness: 0.8, roughness: 0.4 });
  yield;
  const rb = solid(0x8a8d90);
  yield;
  for (const tw of [232, 239, 246]) for (const o of [-0.76, 0.76]) for (const [ua, ub] of [[U0, -AVH], [-AVH, AVH], [AVH, U1]]) { yield;
    const [x0, z0] = P(ua, tw + o), [x1] = P(ub, tw + o); rb.add((x0 + x1) / 2, ua === -AVH ? 0.03 : 0.12, z0, Math.abs(x1 - x0), ua === -AVH ? 0.04 : 0.16, 0.12, [4, 4]);
  }
  yield;
  // переезд на проспекте: шлагбаумы (подняты) и светофоры с красными огнями
  for (const [su, sw] of [[-1, RAIL0 - 1], [1, RAIL1 + 1]]) { yield;
    const [bx, bz] = P(su * (AVH + 1.2), sw), m = new THREE.Group(); m.position.set(bx, 0, bz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3, 8), new THREE.MeshStandardMaterial({ color: 0xeeeeee })); post.position.y = 1.5; m.add(post);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 7, 0.12), new THREE.MeshStandardMaterial({ color: 0xd8302c })); arm.position.set(0, 4.9, 0); m.add(arm);
    for (const k of [-0.3, 0.3]) { yield; const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false })); l.position.set(k, 2.6, su * 0.15); m.add(l); }
    group.add(m); circles.push([bx, bz, 0.3]);
  }
  yield;
  void railMat;
  yield;
  // красная электричка на путях
  const train = view(atlas.tile('c' + 0xc4302b, '#c4302b'), atlas.tile('c' + 0x9a9da0, '#9a9da0'), tallS);
  yield;
  for (let i = 0; i < 4; i++) { yield; const [x, z] = P(70 + i * 26, 239); train.add(x, 2.3, z, 25, 3.6, 3.3, [25, 4]); }
  yield;
  for (const [ua, ub] of [[U0, -AVH - 1], [AVH + 1, U1]]) { yield; const [x0, z0] = P(ua, RAIL0), [x1] = P(ub, RAIL0); boxes.push([Math.min(x0, x1), z0 - 0.3, Math.max(x0, x1), RAIL1 + 0.3]); }
  yield;
  for (const sw of [RAIL0 + 1, RAIL1 - 1]) for (let u = U0; u < U1 - 1; u += 30) { yield;
    const e = Math.min(u + 30, U1), g0 = -AVH - 2, g1 = AVH + 2;
    if (e <= g0 || u >= g1) fence(u, sw, e, sw);
    else { if (u < g0) fence(u, sw, g0, sw); if (e > g1) fence(g1, sw, e, sw); }
  }
  yield;

  // ================= окрестности: частный сектор кварталами, трасса, стадион, парк с прудом =================
  const ROADS_BY = (v, ns) => roads.find((r) => r.ns === ns && r.c === v);
  yield;
  const ins = (v, ns) => { const r = ROADS_BY(v, ns); return r ? r.h + r.walk + 1.5 : (v === RAIL0 || v === RAIL1 ? 3 : 3); };
  yield;
  function cells(us, ws, fn) {
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < ws.length - 1; j++) {
      const u0 = us[i] + ins(us[i], true), u1 = us[i + 1] - ins(us[i + 1], true), w0 = ws[j] + ins(ws[j], false), w1 = ws[j + 1] - ins(ws[j + 1], false);
      if (u1 - u0 > 20 && w1 - w0 > 20) fn(u0, u1, w0, w1, ws[j], ws[j + 1]);
    }
  }
  // вдоль трассы — магазины, шиномонтажи, кафе; дальше — дома
  function nearHighway(u0, u1, w0, w1, wa, wb) {
    const top = wb === -330, bot = wa === -330;
    if (!top && !bot) return [w0, w1];
    const edge = top ? w1 : w0, s2 = top ? -1 : 1;
    for (let u = u0 + 1; u + 10 < u1; u += 15 + rnd() * 8) {
      const len = 11 + rnd() * 9, dep = 9 + rnd() * 5, [x, z] = P(u + len / 2, edge + s2 * (dep / 2 + 4));
      if (freeAt(x, z, Math.max(len, dep) / 2)) low(u + len / 2, edge + s2 * (dep / 2 + 4), len, dep, 1 + (rnd() < 0.4 ? 1 : 0), pick(['shop', 'white', 'cream', 'stone', 'brickL', 'brickW', 'blue']), pick(ROOFC), 0.15, rnd() < 0.6 ? 'flat' : 'gable');
    }
    addUW(yard, u0, u1, top ? edge - 22 : edge, top ? edge : edge + 22);
    return top ? [w0, w1 - 24] : [w0 + 24, w1];
  }
  const fillCell = (u0, u1, w0, w1, wa, wb) => { const [a, b] = nearHighway(u0, u1, w0, w1, wa, wb); if (b - a > 20) privateSector(u0, u1, a, b, 110); };
  yield;
  // запад и восток от центра (между железной дорогой и улицей -250)
  cells([U0, -640, -555, -470, -400, -325], [-250, -170, -97, 0, 92, RAIL0], fillCell);
  yield;
  cells([240, 330, 420, 510, 600, U1], [-250, -170, -97, 0, 185], fillCell);
  yield;
  // юг: от улицы -250 до края, через трассу
  cells([U0, -640, -555, -470, -400, -325, -170, 0, 240, 330, 420, 510, 600, U1], [W0, -500, -420, -330, -250], (u0, u1, w0, w1, wa, wb) => {
    if (u0 > 0 && u0 < 40 && wb === -330) {   // АЗС у трассы
      const [x, z] = P(70, -352); const az = new THREE.Group(); az.position.set(x, 0, z);
      const wm = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.5 }), gm = new THREE.MeshStandardMaterial({ color: 0x1f8a4c, roughness: 0.4 });
      const cnp = new THREE.Mesh(new THREE.BoxGeometry(22, 1.2, 12), wm); cnp.position.y = 5.6; az.add(cnp);
      const band = new THREE.Mesh(new THREE.BoxGeometry(22.2, 0.5, 12.2), gm); band.position.y = 5.2; az.add(band);
      for (const [dx, dz] of [[-8, -4], [8, -4], [-8, 4], [8, 4]]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5, 0.6), wm); c.position.set(dx, 2.5, dz); az.add(c); circles.push([x + dx, z + dz, 0.5]); }
      for (const dx of [-4, 4]) { const pmp = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.8, 0.8), gm); pmp.position.set(dx, 0.9, 0); az.add(pmp); circles.push([x + dx, z, 0.8]); }
      const sg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 2.6), gm); sg.position.set(14, 4.5, 8); az.add(sg); circles.push([x + 14, z + 8, 1.4]);
      az.traverse((o) => { o.castShadow = true; }); group.add(az);
      addUW(yard, u0, u1, w1 - 40, w1);
      low(130, -365, 16, 10, 1, 'white', 0x1f8a4c, 0.1, 'flat');
      privateSector(u0, u1, w0, w1 - 44, 110); return;
    }
    fillCell(u0, u1, w0, w1, wa, wb);
  });
  yield;
  // за железной дорогой: частный сектор, стадион, парк с прудом и аквапарком (как на снимке)
  cells([U0, -600, -480, -360, -240, -120, 0, 140, 280, 420, 560, U1], [RAIL1, 300, 380, 460, W1], (u0, u1, w0, w1, wa, wb) => {
    if (u0 > 140 && u1 < 290 && wa === 300) {             // стадион
      addUW(parks, u0, u1, w0, w1);
      const [x, z] = P((u0 + u1) / 2, (w0 + w1) / 2), st = new THREE.Group(); st.position.set(x, 0, z);
      const track = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.06, 40), new THREE.MeshStandardMaterial({ color: 0xa44a3c, roughness: 0.9 })); track.scale.set(28, 1, 48); track.position.y = 0.04; st.add(track);
      const field = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.08, 40), new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 1 })); field.scale.set(22, 1, 42); field.position.y = 0.06; st.add(field);
      for (const sd of [-1, 1]) { const tr = new THREE.Mesh(new THREE.BoxGeometry(6, 5, 60), new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.8 })); tr.position.set(sd * 33, 2.5, 0); tr.castShadow = true; st.add(tr); boxes.push([x + sd * 33 - 3, z - 30, x + sd * 33 + 3, z + 30]); }
      group.add(st); return;
    }
    if (u1 < -350 && wa >= 300 && wb <= 460) {          // парк с прудом
      addUW(parks, u0, u1, w0, w1);
      const [x, z] = P((u0 + u1) / 2, (w0 + w1) / 2);
      const pond = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 36), new THREE.MeshStandardMaterial({ color: 0x3f7f98, roughness: 0.05, metalness: 0.3, envMapIntensity: 1.5 }));
      pond.scale.set((u1 - u0) * 0.3, 1, (w1 - w0) * 0.3); pond.position.set(x, 0.05, z); group.add(pond);
      boxes.push([x - (u1 - u0) * 0.27, z - (w1 - w0) * 0.27, x + (u1 - u0) * 0.27, z + (w1 - w0) * 0.27]);
      for (let k = 0; k < 40; k++) { const a = rnd() * 6.28, rr = 0.33 + rnd() * 0.12; const tx = x + Math.cos(a) * (u1 - u0) * rr, tz = z + Math.sin(a) * (w1 - w0) * rr; if (freeAt(tx, tz, 1.5)) trees.push([tx, tz, rnd() < 0.7 ? 0 : 1]); }
      if (wa === 300) { low((u0 + u1) / 2 - 20, w0 + 12, 26, 14, 2, 'white', 0x2456b8, 0.1, 'flat'); low((u0 + u1) / 2 + 15, w0 + 12, 14, 14, 1, 'mint', 0x2fa39a); }   // аквапарк
      return;
    }
    privateSector(u0, u1, w0, w1, 110);
  });
  yield;

  // остановки вдоль проспекта
  const stopB = solid(0x3c4a55);
  yield;
  for (const [u, w] of [[AVH + 2.6, -60], [-(AVH + 2.6), -30], [AVH + 2.6, 45], [-(AVH + 2.6), 130], [AVH + 2.6, 150]]) { yield;
    const [x, z] = P(u, w), sx = u > 0 ? -1 : 1;
    stopB.add(x, 2.7, z, 1.9, 0.12, 5, [4, 4]);                       // крыша
    batches.glass.add(x + sx * 0.85, 1.4, z, 0.08, 2.4, 4.6, [4.6, 2.4]);   // стекло сзади
    stopB.add(x - sx * 0.8, 1.35, z - 2.3, 0.1, 2.7, 0.1, [4, 4]); stopB.add(x - sx * 0.8, 1.35, z + 2.3, 0.1, 2.7, 0.1, [4, 4]);
    stopB.add(x + sx * 0.5, 0.45, z, 0.45, 0.1, 3.5, [4, 4]);           // скамейка
    boxes.push([x - 0.95, z - 2.5, x + 0.95, z + 2.5]);
  }
  yield;
  // скамейки в скверах
  const bench = solid(0x7a5232);
  yield;
  for (let k = 0; k < 30; k++) { yield;
    const inMosque = k < 14, u = inMosque ? 150 + rnd() * 40 : -160 + rnd() * 135, w = inMosque ? 34 + (k % 2) * 18 + rnd() * 2 : -85 + rnd() * 170;
    const [x, z] = P(u, w); if (!freeAt(x, z, 1.5)) continue;
    bench.add(x, 0.45, z, 1.8, 0.08, 0.5, [4, 4]); bench.add(x, 0.75, z + 0.25, 1.8, 0.5, 0.06, [4, 4]); bench.add(x, 0.22, z, 1.6, 0.44, 0.08, [4, 4]);
    boxes.push([x - 0.9, z - 0.3, x + 0.9, z + 0.3]);
  }
  yield;
  {
    const dG = new THREE.SphereGeometry(0.55, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2); dG.rotateX(-Math.PI / 2.4); dG.translate(0, 0.7, 0);
    const Q3 = new THREE.Quaternion(), V3 = new THREE.Vector3(), UP3 = new THREE.Vector3(0, 1, 0);
    instancedChunks(group, dG, new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.5, side: THREE.DoubleSide }),
      dishes.map(([x, y, z]) => ({ x, z, m: new THREE.Matrix4().compose(V3.set(x, y, z), Q3.setFromAxisAngle(UP3, rnd() * 6.28), new THREE.Vector3(1, 1, 1)) })), false, false, 110);
  }
  yield;
  // живая изгородь вдоль проспекта за тротуаром
  const hedge = [];
  yield;
  [-1, 1].forEach((s2) => freeSegs(AV, W0, W1, s2 > 0 ? AVH + SW : -AVH - SW - 1.2, s2 > 0 ? AVH + SW + 1.2 : -AVH - SW, 4).forEach(([a, b]) => {
    for (let t = a + 1; t < b - 3; t += 3.2) { if (rnd() < 0.15) continue; const [x, z] = P(s2 * (AVH + SW + 0.6), t + 1.5); hedge.push({ x, z, m: new THREE.Matrix4().makeTranslation(x, 0, z), c: new THREE.Color().setHSL(0.27, 0.45, 0.2 + rnd() * 0.05) }); }
  }));
  yield;
  { const hG = new THREE.BoxGeometry(0.8, 0.9, 3.0); hG.translate(0, 0.45, 0); instancedChunks(group, hG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), hedge, false, true, 170); }
  yield;
  // стела с часами на разделительной у улицы A
  {
    const [x, z] = P(0, 108), st = new THREE.Group(); st.position.set(x, 0, z);
    const cream = new THREE.MeshStandardMaterial({ color: 0xe9dfc8, roughness: 0.6 }), green = new THREE.MeshStandardMaterial({ color: 0x2fa39a, roughness: 0.25, metalness: 0.5 });
    const add = (g, m, y) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = true; st.add(o); };
    add(new THREE.CylinderGeometry(1.6, 1.8, 0.6, 16), cream, 0.3); add(new THREE.CylinderGeometry(0.55, 0.7, 5, 12), cream, 3.1);
    add(new THREE.BoxGeometry(1.5, 1.5, 1.5), cream, 6.3); add(new THREE.CylinderGeometry(0.55, 0.55, 1.52, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x777777 }), 6.3);
    add(new THREE.SphereGeometry(0.8, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), green, 7.05); add(new THREE.ConeGeometry(0.08, 0.9, 6), green, 8.1);
    group.add(st); circles.push([x, z, 1.8]);
  }
  yield;
  // знак «Я ❤ ГУДЕРМЕС» у проспекта, в сквере «Гудермес-Сити», лицом к дороге
  { const [x, z] = P(-(AVH + SW + 7), 20); group.add(loveSign(x, z, -Math.PI / 2)); boxes.push([x - 0.9, z - 8, x + 0.9, z + 8]); }
  yield;

  group.add(yard.mesh(new THREE.MeshStandardMaterial({ map: tileTex('#5a5c5f', null, 1), roughness: 0.95 })));
  yield;
  group.add(parks.mesh(grass));
  yield;
  group.add(paving.mesh(new THREE.MeshStandardMaterial({ map: tileTex('#c9c3b5', 'rgba(90,80,70,.3)', 4), roughness: 0.9 })));
  yield;

  // ---------------- крыши, купола, мечеть, фонтаны ----------------
  {
    const Q2 = new THREE.Quaternion(), V2 = new THREE.Vector3();
    const capG = new THREE.ConeGeometry(0.62, 0.55, 4, 1); capG.rotateY(Math.PI / 4); capG.translate(0, 0.275, 0);
    const spireG = new THREE.ConeGeometry(0.03, 0.35, 6); spireG.translate(0, 0.72, 0);
    const it = crowns.map((c) => ({ x: c.x, z: c.z, m: new THREE.Matrix4().compose(V2.set(c.x, c.y, c.z), Q2.identity(), new THREE.Vector3(c.s, c.s * 0.9, c.s)), c: new THREE.Color(c.c) }));
    const shiny = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.55, envMapIntensity: 1.4 });
    instancedChunks(group, capG, shiny, it, true, true);
    instancedChunks(group, spireG, new THREE.MeshStandardMaterial({ color: 0xd9c27a, roughness: 0.3, metalness: 0.9 }), it, false);
    // купола на башнях (как белые купола на снимке) — барабан + полусфера + шпиль
    const dG = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); dG.translate(0, 0.55, 0);
    const drumG = new THREE.CylinderGeometry(1.05, 1.05, 0.55, 20); drumG.translate(0, 0.27, 0);
    const di = domes.map((d) => ({ x: d.x, z: d.z, m: new THREE.Matrix4().compose(V2.set(d.x, d.y, d.z), Q2.identity(), new THREE.Vector3(d.s, d.s, d.s)), c: new THREE.Color(d.c) }));
    instancedChunks(group, dG, shiny, di, true, true);
    instancedChunks(group, drumG, new THREE.MeshStandardMaterial({ color: 0xe9e6de, roughness: 0.7 }), di, true);
    // вальмовые крыши невысоких домов
    // черепица — красные/коричневые/терракотовые, остальное — профнастил (зелёный, серый, синий)
    const isTile = (c) => { const r = (c >> 16) & 255, gg = (c >> 8) & 255, b = c & 255; return r > gg * 1.35 && r > b * 1.35; };
    const roofMat = { tile: new THREE.MeshStandardMaterial({ map: roofTex('tile'), roughness: 0.8 }), metal: new THREE.MeshStandardMaterial({ map: roofTex('metal'), roughness: 0.45, metalness: 0.35 }) };
    const hG = new THREE.ConeGeometry(0.71, 1, 4, 1); hG.rotateY(Math.PI / 4); hG.translate(0, 0.5, 0);
    { const uv = hG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 16, uv.getY(i) * 5); }   // ~4 повтора на скат
    const hit = hroofs.map((r) => ({ x: r.x, z: r.z, m: new THREE.Matrix4().compose(V2.set(r.x, r.y, r.z), Q2.identity(), new THREE.Vector3(r.w, Math.min(r.w, r.d) * r.p, r.d)), c: new THREE.Color(r.c), t: isTile(r.c) }));
    for (const k of ['tile', 'metal']) instancedChunks(group, hG, roofMat[k], hit.filter((r) => r.t === (k === 'tile')), true, true, 330);
    // двускатные крыши: призма, конёк вдоль длинной стороны
    const pg = new THREE.BufferGeometry();
    const pv = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0, 1, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, 0, 1, 0.5,
      -0.5, 0, -0.5, 0, 1, -0.5, 0, 1, 0.5, -0.5, 0, -0.5, 0, 1, 0.5, -0.5, 0, 0.5,
      0.5, 0, -0.5, 0.5, 0, 0.5, 0, 1, 0.5, 0.5, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5];
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pv, 3)); pg.computeVertexNormals();
    // UV: на скатах — вдоль конька и вверх по скату; торцы — одним цветом
    { const uvs = []; for (let i = 0; i < pv.length / 3; i++) { yield; const x = pv[i * 3], y = pv[i * 3 + 1], z = pv[i * 3 + 2]; uvs.push(i < 6 ? 0.02 : (z + 0.5) * 6, i < 6 ? 0.02 : (1 - y) * 4 + Math.abs(x) * 0); } pg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); }
    const UPg = new THREE.Vector3(0, 1, 0);
    const git = groofs.map((r) => {
      const along = r.d >= r.w;       // конёк вдоль z
      return { x: r.x, z: r.z, m: new THREE.Matrix4().compose(V2.set(r.x, r.y, r.z), Q2.setFromAxisAngle(UPg, along ? 0 : Math.PI / 2), along ? new THREE.Vector3(r.w, r.h, r.d) : new THREE.Vector3(r.d, r.h, r.w)), c: new THREE.Color(r.c), c0: r.c };
    });
    for (const k of ['tile', 'metal']) { yield;
      const m = roofMat[k].clone(); m.side = THREE.DoubleSide;
      instancedChunks(group, pg, m, git.filter((r) => isTile(r.c0) === (k === 'tile')), true, true, 330);
    }
    // белые арки на фасаде бизнес-центра
    const archG = new THREE.TorusGeometry(1, 0.05, 6, 24, Math.PI);
    instancedChunks(group, archG, new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.5 }),
      archs.map((a) => ({ x: a.x, z: a.z, m: new THREE.Matrix4().compose(V2.set(a.x, a.y, a.z), Q2.identity(), new THREE.Vector3(a.r, a.r, 6)) })), false);
    // арки-беседки в сквере: две колонны + арка; ротонды: кольцо колонн и купол
    const creamM = new THREE.MeshStandardMaterial({ color: 0xf1ead8, roughness: 0.55 });
    const colG2 = new THREE.CylinderGeometry(0.22, 0.26, 3.4, 10); colG2.translate(0, 1.7, 0);
    const pArchG = new THREE.TorusGeometry(1.4, 0.22, 8, 16, Math.PI); pArchG.translate(0, 3.4, 0);
    const cols = [], arcs = [];
    pergolas.forEach((p2) => {
      const c = Math.cos(p2.ry), s2 = Math.sin(p2.ry);
      for (const k of [-1.4, 1.4]) { const x = p2.x + c * k, z = p2.z - s2 * k; cols.push({ x, z, m: new THREE.Matrix4().makeTranslation(x, 0, z) }); circles.push([x, z, 0.3]); }
      arcs.push({ x: p2.x, z: p2.z, m: new THREE.Matrix4().compose(V2.set(p2.x, 0, p2.z), Q2.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p2.ry), new THREE.Vector3(1, 1, 1)) });
    });
    rotundas.forEach(([rx, rz]) => {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, x = rx + Math.sin(a) * 3, z = rz + Math.cos(a) * 3; cols.push({ x, z, m: new THREE.Matrix4().makeTranslation(x, 0, z) }); }
      const rg = new THREE.Group(); rg.position.set(rx, 0, rz);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 0.5, 24), creamM); ring.position.y = 3.65; rg.add(ring);
      const dm = new THREE.Mesh(new THREE.SphereGeometry(3.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2fa39a, roughness: 0.3, metalness: 0.4 })); dm.position.y = 3.9; dm.scale.y = 0.6; rg.add(dm);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.9, 0.3, 24), creamM); base.position.y = 0.15; rg.add(base);
      rg.traverse((o) => { o.castShadow = true; }); group.add(rg); circles.push([rx, rz, 3.9]);
    });
    instancedChunks(group, colG2, creamM, cols, true, false, 200);
    instancedChunks(group, pArchG, creamM, arcs, true, false, 200);
    // клумбы: каменный бортик + цветы
    const fbG = new THREE.CylinderGeometry(1, 1, 0.35, 16); fbG.translate(0, 0.17, 0);
    const flG = new THREE.CylinderGeometry(0.9, 0.95, 0.12, 16); flG.translate(0, 0.38, 0);
    const FLC = [0xd8344a, 0xf0c02a, 0xc04fb0, 0xf2f2f2, 0xff7a2a];
    const fit = flowers.map(([fx, fz, fr]) => ({ x: fx, z: fz, m: new THREE.Matrix4().compose(V2.set(fx, 0, fz), Q2.identity(), new THREE.Vector3(fr, 1, fr)), c: new THREE.Color(FLC[Math.floor(rnd() * FLC.length)]) }));
    instancedChunks(group, fbG, new THREE.MeshStandardMaterial({ color: 0xcfc8bb, roughness: 0.8 }), fit, false, false, 110);
    instancedChunks(group, flG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), fit, false, true, 110);
    if (mosque) { group.add(buildMosque(mosque.x, mosque.z, circles, boxes)); }
    fountains.forEach(([x, z]) => {
      const f = new THREE.Group(); f.position.set(x, 0, z);
      const stone = new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.7 });
      const water = new THREE.MeshStandardMaterial({ color: 0x4f8fb5, roughness: 0.05, metalness: 0.3, envMapIntensity: 1.5 });
      const m1 = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.3, 0.7, 24), stone); m1.position.y = 0.35;
      const m2 = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.1, 24), water); m2.position.y = 0.66;
      const m3 = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 2.2, 12), stone); m3.position.y = 1.1;
      f.add(m1, m2, m3); group.add(f); circles.push([x, z, 5.3]);
    });
  }
  yield;


  // фон за краем: частный сектор и пара высоток, дальше — горы
  const [cxM, czM] = P((U0 + U1) / 2, (W0 + W1) / 2), RX = (U1 - U0) / 2, RZ = (W1 - W0) / 2;
  yield;
  {
    const far = view(atlas.tile('house', styles.house), atlas.tile('c' + 0x9a4a3c, '#9a4a3c'), farS);
    for (let i = 0; i < 70; i++) { yield;
      const a = (i / 70) * Math.PI * 2, rx = RX + 40 + rnd() * 90, rz = RZ + 40 + rnd() * 90;
      const tall = rnd() < 0.15, w = tall ? 18 : 10 + rnd() * 10, h = tall ? 30 + rnd() * 20 : 4 + rnd() * 4, d = tall ? 18 : 10 + rnd() * 8;
      far.add(cxM + Math.sin(a) * rx, h / 2, czM + Math.cos(a) * rz, w, h, d);
    }
    skyline = skylineMesh(rnd); group.add(skyline);
    // все коробки собраны — строим атлас и меши кусками
    atlas.build(lowSpec);
    const mainMat = atlas.material({ roughness: 0.85, envMapIntensity: 0.6 });
    lowS.addTo(group, mainMat, cull, 330);           // невысокие дома дальше ~330 м всё равно закрыты другими домами и дымкой
    tallS.addTo(group, mainMat, cull, Infinity);    // высотки видно далеко
    glassS.addTo(group, atlas.material({ roughness: 0.15, metalness: 0.5, envMapIntensity: 1.4 }), cull, Infinity);
    farS.addTo(group, mainMat, null, 0, false);
    // гора и хребет — только на дальней панораме (раньше 3D-гора стояла внутри большой карты)
  }
  yield;

  // ---------------- фонари и деревья вдоль улиц ----------------
  freeSegs(AV, W0, W1, -MED, MED, 6).forEach(([a, b]) => { for (let w = a + 6; w < b - 4; w += 32) lamps.push([0, w, 2]); });
  yield;
  [-1, 1].forEach((s) => freeSegs(AV, W0, W1, s > 0 ? AVH : -AVH - SW, s > 0 ? AVH + SW : -AVH, 6).forEach(([a, b]) => {
    for (let w = a + 10; w < b - 4; w += 32) { const [x] = P(s * (AVH + 0.8), 0); lamps.push([x, w, s > 0 ? 1 : -1]); }
    for (let w = a + 4; w < b - 2; w += 9) { const [x] = P(s * (AVH + SW - 1.2), 0); trees.push([x, w, (w / 9 | 0) % 3 === 0 ? 1 : 0]); }
    for (let w = a + 8; w < b - 2; w += 18) { const [x] = P(s * (AVH + SW + 2.5), 0); if (freeAt(x, w, 1)) trees.push([x, w, 2]); }
  }));
  yield;
  // столбы с проводами вдоль улиц (на противоположной от фонарей стороне), как на снимках улиц
  const poles = [], wires = [];
  yield;
  roads.forEach((r) => {
    if (r.id === 'AV' || r.hw) return;
    const lo = r.ns ? Math.max(r.a, W0) : Math.max(r.a, U0), hi = r.ns ? Math.min(r.b, W1) : Math.min(r.b, U1);
    freeSegs(r, lo, hi, r.c - r.h - r.walk, r.c - r.h, 6).forEach(([a, b]) => {
      let prev = null;
      for (let t = a + 4; t < b - 2; t += 32) {
        const [x, z] = r.ns ? P(r.c - r.h - 0.5, t) : P(t, r.c - r.h - 0.5);
        poles.push({ x, z, ns: r.ns }); circles.push([x, z, 0.25]);
        if (prev) for (const [dy, o] of [[8.6, -0.5], [8.6, 0.5], [7.9, 0]]) {
          const ox = r.ns ? o : 0, oz = r.ns ? 0 : o;
          wires.push(prev.x + ox, dy, prev.z + oz, (prev.x + x) / 2 + ox, dy - 0.6, (prev.z + z) / 2 + oz, (prev.x + x) / 2 + ox, dy - 0.6, (prev.z + z) / 2 + oz, x + ox, dy, z + oz);
        }
        prev = { x, z };
      }
    });
  });
  yield;
  {
    const pG = new THREE.CylinderGeometry(0.1, 0.16, 9, 6); pG.translate(0, 4.5, 0);
    const xG = new THREE.BoxGeometry(1.4, 0.1, 0.1); xG.translate(0, 8.6, 0);
    const Qp = new THREE.Quaternion(), Vp = new THREE.Vector3(), UPp = new THREE.Vector3(0, 1, 0), Sp = new THREE.Vector3(1, 1, 1);
    const it = poles.map((q) => ({ x: q.x, z: q.z, m: new THREE.Matrix4().compose(Vp.set(q.x, 0, q.z), Qp.setFromAxisAngle(UPp, q.ns ? 0 : Math.PI / 2), Sp) }));
    const pm = new THREE.MeshStandardMaterial({ color: 0x8b8f92, roughness: 0.8 });
    instancedChunks(group, pG, pm, it, true, false, 230); instancedChunks(group, xG, pm, it, false, false, 160);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    const wl = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x2a2a2a })); wl.frustumCulled = false; group.add(wl);
  }
  yield;
  roads.forEach((r) => {
    if (r.id === 'AV') return;
    const lo = r.ns ? Math.max(r.a, W0) : Math.max(r.a, U0), hi = r.ns ? Math.min(r.b, W1) : Math.min(r.b, U1);
    freeSegs(r, lo, hi, r.c + r.h, r.c + r.h + r.walk, 6).forEach(([a, b]) => {
      for (let t = a + 8; t < b - 4; t += 36) {
        if (r.ns) { const [x, z] = P(r.c + r.h + 0.7, t); lamps.push([x, z, 1]); }
        else { const [x, z] = P(t, r.c + r.h + 0.7); lamps.push([x, z, 0]); }
      }
    });
  });
  yield;
  // фонари: dir 2 — двойной (разделительная), 1/-1 — консоль к дороге по x, 0 — по z
  const pole = new THREE.MeshStandardMaterial({ color: 0x4a4f55, roughness: 0.5, metalness: 0.6 });
  yield;
  const head = new THREE.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xfff1d0, emissiveIntensity: 0.6, roughness: 0.4 });
  yield;
  const poleG = new THREE.CylinderGeometry(0.08, 0.13, 9, 8);
  yield; poleG.translate(0, 4.5, 0);
  yield;
  const armG = new THREE.BoxGeometry(0.08, 0.08, 1.8);
  yield; armG.translate(0, 8.9, 0.9);
  yield;
  const headG = new THREE.BoxGeometry(0.4, 0.14, 0.75);
  yield; headG.translate(0, 8.82, 1.75);
  yield;
  const arms = [];
  yield; lamps.forEach(([x, z, dir]) => {
    circles.push([x, z, 0.3]);
    const dirs = dir === 2 ? [Math.PI / 2, -Math.PI / 2] : dir === 0 ? [Math.PI] : [dir > 0 ? Math.PI / 2 : -Math.PI / 2];
    dirs.forEach((a) => arms.push([x, z, a]));
  });
  yield;
  const Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  yield;
  const mat4 = (x, z, a, s) => new THREE.Matrix4().compose(V.set(x, 0, z), Q.setFromAxisAngle(UP, a), s || S1);
  yield;
  instancedChunks(group, poleG, pole, lamps.map(([x, z]) => ({ x, z, m: mat4(x, z, 0) })), true, false, 280);
  yield;
  const armIt = arms.map(([x, z, a]) => ({ x, z, m: mat4(x, z, a) }));
  yield;
  instancedChunks(group, armG, pole, armIt, true, false, 220);
  yield;
  instancedChunks(group, headG, head, armIt, false, false, 280);
  yield;
  // ночью под фонарями — тёплые пятна света на асфальте (днём скрыты)
  const poolTex = (() => { const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S); return new THREE.CanvasTexture(cv); })();
  yield;
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffc27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  yield;
  const poolG = new THREE.PlaneGeometry(13, 13);
  yield; poolG.rotateX(-Math.PI / 2);
  yield; poolG.translate(0, 0.13, 0);
  yield;
  const pools = arms.map(([x, z, a]) => { const px = x + Math.sin(a) * 2.5, pz = z + Math.cos(a) * 2.5; return { x: px, z: pz, m: new THREE.Matrix4().makeTranslation(px, 0, pz) }; });
  yield;
  const poolStart = group.children.length;
  yield;
  instancedChunks(group, poolG, poolMat, pools, false, false, 200);
  yield;
  const poolMeshes = group.children.slice(poolStart);
  yield;
  const lampHeads = armIt.map((it, i) => { const [x, z, a] = arms[i]; return [x + Math.sin(a) * 1.75, 8.7, z + Math.cos(a) * 1.75]; });
  yield;
  const glowSet = cityGlow(group, lampHeads, [], lowSpec);
  yield;

  // деревья трёх видов: лиственное (0), тополь (1), куст (2)
  const trunkG = new THREE.CylinderGeometry(0.12, 0.18, 2.4, 6);
  yield; trunkG.translate(0, 1.2, 0);
  yield;
  const crownG = new THREE.IcosahedronGeometry(1.7, lowSpec ? 0 : 1);
  yield; crownG.translate(0, 3.6, 0);
  yield;
  const popTrunkG = new THREE.CylinderGeometry(0.1, 0.16, 3, 6);
  yield; popTrunkG.translate(0, 1.5, 0);
  yield;
  const popG = new THREE.ConeGeometry(1.1, 8, 8, 2);
  yield; popG.translate(0, 6.2, 0);
  yield;
  const bushG = new THREE.IcosahedronGeometry(0.9, lowSpec ? 0 : 1);
  yield; bushG.translate(0, 0.6, 0);
  yield;
  const tByType = [[], [], [], []];
  yield;
  const cypG = new THREE.ConeGeometry(0.75, 4.2, 8, 2);
  yield; cypG.translate(0, 2.4, 0);
  yield;
  const sleeveG = new THREE.CylinderGeometry(0.2, 0.22, 1.1, 6);
  yield; sleeveG.translate(0, 0.55, 0);
  yield;   // побелённые стволы
  trees.forEach(([x, z, t]) => {
    const ty = t || 0, s = ty === 2 ? 0.7 + rnd() * 0.8 : 0.75 + rnd() * 0.6;
    if (ty !== 2 && ty !== 3) circles.push([x, z, 0.35 * s]); else if (ty === 3) circles.push([x, z, 0.6]);
    tByType[ty].push({ x, z, m: mat4(x, z, rnd() * 6.28, new THREE.Vector3(s, s * (0.85 + rnd() * 0.35), s)), c: new THREE.Color().setHSL(0.2 + rnd() * 0.1, 0.42 + rnd() * 0.15, ty === 1 || ty === 3 ? 0.2 + rnd() * 0.06 : 0.25 + rnd() * 0.12) });
  });
  yield;
  // деревья: список для настоящих моделей; пока модели не загрузились (медленный интернет) — простые,
  // как только загрузятся — подменяем прямо на ходу
  let forest = null;
  yield;
  const treeGrp = new THREE.Group();
  yield; group.add(treeGrp);
  yield;
  {

    // настоящие деревья: лиственные — смесь пород, тополя — тополя, кусты — кусты, кипарисы — сосны
    const fi = [], pick = (a) => a[Math.floor(rnd() * a.length)];
    tByType.forEach((list, ty) => list.forEach((it) => fi.push({ x: it.x, z: it.z, kind: ty === 0 ? pick(TREE_ROUND) : ty === 1 ? 'poplar' : ty === 2 ? pick(['bush', 'bush', 'hazel']) : 'pine', s: 0.85 + rnd() * 0.3, rot: rnd() * 6.28 })));
    var forestItems = fi;
  }
  yield;
  const growForest = () => { if (!forest && FOREST.lib) { forest = new Forest(group, forestItems, lowSpec); treeGrp.visible = false; } };
  yield;
  if (FOREST.lib) growForest();
  else {
    const barkM = new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 1 }), leafM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
    instancedChunks(treeGrp, trunkG, barkM, tByType[0], true, false, 300);
    instancedChunks(treeGrp, crownG, leafM, tByType[0], true, true, 330);
    instancedChunks(treeGrp, popTrunkG, barkM, tByType[1], true, false, 330);
    instancedChunks(treeGrp, popG, leafM, tByType[1], true, true, 360);
    instancedChunks(treeGrp, bushG, leafM, tByType[2], false, true, 140);
    instancedChunks(treeGrp, cypG, leafM, tByType[3], true, true, 260);
    instancedChunks(treeGrp, sleeveG, new THREE.MeshStandardMaterial({ color: 0xf4f4ee, roughness: 0.9 }), tByType[0].concat(tByType[1]), false, false, 120);
  }
  yield;

  // невидимые стены по краю плана
  const [bx0, bz0, bx1, bz1] = rectUW(U0, U1, W0, W1);
  yield;
  boxes.push([bx0 - 50, bz0 - 50, bx0, bz1 + 50], [bx1, bz0 - 50, bx1 + 50, bz1 + 50], [bx0, bz0 - 50, bx1, bz0], [bx0, bz1, bx1, bz1 + 50]);
  yield;

  // старт: на проспекте у «Гудермес-Сити», по правой стороне, лицом на север
  const sp = P(MED + PW / 2, -45);
  yield;
  // отсечение по дальности: раз в 4 кадра прячем куски дальше их предела (и дальше дальности прорисовки камеры);
  // то, что вне «конуса» камеры, three.js отбрасывает сам
  const cullList = cull;
  yield; CULL = null;
  yield; let tick = 0;
  yield;
  const update = (cam) => {
    if ((tick++ & 3) !== 0) return;
    const px = cam.position.x, pz = cam.position.z, far = cam.far;
    for (const e of cullList) { const d = Math.hypot(e.x - px, e.z - pz) - e.r; e.o.visible = d < (e.d < far ? e.d : far); }
  };
  yield;
  // светодиодные линии высоток: один меш на всю карту, ночью светятся тёплым белым
  let ledMesh = null;
  yield;
  if (ledBoxes.length) {
    const P3 = [], I3 = []; let nv = 0;
    for (const [x, y, z, w, hh, d] of ledBoxes) { yield;
      for (const sx2 of [-1, 1]) for (const sy of [-1, 1]) for (const sz2 of [-1, 1]) P3.push(x + sx2 * w / 2, y + sy * hh / 2, z + sz2 * d / 2);
      for (const f of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) I3.push(nv + f[0], nv + f[1], nv + f[2], nv + f[0], nv + f[2], nv + f[3]);
      nv += 8;
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); lg.setIndex(I3); lg.computeBoundingSphere();
    ledMesh = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: 0xffe0b0, toneMapped: false, side: THREE.DoubleSide }));
    ledMesh.visible = false; group.add(ledMesh);
  }
  yield;
  let lastNight = -1;
  yield;
  const setNight = (n) => {
    if (Math.abs(n - lastNight) < 0.01) return; lastNight = n;
    if (atlas.uNight) atlas.uNight.value = Math.max(0, (n - 0.15) / 0.85);
    if (ledMesh) { ledMesh.visible = n > 0.3; ledMesh.material.color.setRGB(1, 0.88, 0.69).multiplyScalar(0.6 + n * 1.4); }
    head.emissiveIntensity = 0.6 + n * 3.5;
    poolMat.opacity = Math.max(0, n - 0.2) * 0.9; poolMeshes.forEach((m) => { m.userData.night = n > 0.25; });
    glowSet(n); poolMat.color.setHex(0xffb25e);
    if (skyline) skyline.material.color.setRGB(1 - n * 0.82, 1 - n * 0.8, 1 - n * 0.65 + (n > 0.3 && n < 0.7 ? 0.05 : 0));
  };
  yield;
  // мокрый асфальт: темнее и блестит (отражает небо и фары)
  asph.userData.snowMul = 0.4;
  yield;
  const setWet = (k) => {
    asph.roughness = 0.9 - 0.62 * k; asph.metalness = 0.15 * k; asph.color.setScalar(1 - 0.38 * k); asph.envMapIntensity = 1 + 1.5 * k;
    walkM.roughness = 0.95 - 0.5 * k; walkM.color.setScalar(1 - 0.3 * k);
  };
  yield;
  const update2 = (cam) => { update(cam); if (lastNight < 0.25) poolMeshes.forEach((m) => { m.visible = false; }); };
  yield;
  // полосы для трафика в координатах мира: ns — вдоль z (x = const), ew — вдоль x (z = const)
  const lanes = roads.map((r) => {
    const offs = r.id === 'AV' ? [MED + PW * 0.25, MED + PW * 0.75] : r.hw ? [r.h * 0.27, r.h * 0.75] : [r.h * 0.5];
    const hw = r.id === 'AV' ? MED + PW : r.h;   // полуширина проезжей части
    if (r.ns) return { ns: true, c: -r.c, a: Math.max(r.a, W0 + 3), b: Math.min(r.b, W1 - 3), offs, id: r.id, hw, walk: r.walk };
    return { ns: false, c: r.c, a: -Math.min(r.b, U1 - 3), b: -Math.max(r.a, U0 + 3), offs, id: r.id, hw, walk: r.walk };
  });
  yield;
  lanes.forEach((L) => {   // перекрёстки: где поперечная дорога пересекает эту
    L.cross = [];
    lanes.forEach((O, oi) => { if (O.ns !== L.ns && O.c >= L.a - 1 && O.c <= L.b + 1 && L.c >= O.a - 1 && L.c <= O.b + 1) L.cross.push({ t: O.c, o: oi }); });
    L.cross.sort((p, q) => p.t - q.t);
  });
  yield;
  const yardL = yardLife(group, freeAt, boxes, mapRand(9071), lowSpec ? 35 : 70, lowSpec);
  yield;   // жизнь во дворах
  const tufts = new Tufts(group, groundMask(base.r.concat(parks.r, med.r), road.r.concat(walk.r, yard.r, paving.r, kerb.r, rails.r), boxes), lowSpec);
  yield;
  return { group, boxes, circles, spawn: [sp[0], sp[1], 0], fogFar: 600, update: (cam) => { update2(cam); yardL.update(); growForest(); if (forest) forest.update(cam); tufts.update(cam); }, setNight, setWet, lanes, lights: lampHeads, city: true, crowds: autoCrowds(lanes, 34).concat(yardL.crowds) };
}

// столкновение машины с картой: три круга вдоль кузова против прямоугольников и столбов
function collideMap(veh, map, cfg) {
  if (!map) return 0;
  if (!map.cgrid) {   // круги (столбы, деревья) — по ячейкам с запасом на радиус машины
    map.cgrid = new Map();
    for (const c of map.circles) {
      const R = c[2] + 3;
      for (let i = Math.floor((c[0] - R) / GRID); i <= Math.floor((c[0] + R) / GRID); i++) for (let j = Math.floor((c[1] - R) / GRID); j <= Math.floor((c[1] + R) / GRID); j++) {
        const k = i * 100003 + j; let a = map.cgrid.get(k); if (!a) map.cgrid.set(k, a = []); a.push(c);
      }
    }
  }
  const r = (cfg.width || 1.8) * 0.5, half = (cfg.length || 4.5) * 0.5 - r;
  const sh = Math.sin(veh.heading), ch = Math.cos(veh.heading);
  let hit = 0;
  for (const off of [half, 0, -half]) {
    const px = veh.x + sh * off, pz = veh.z + ch * off;
    let nx = 0, nz = 0, pen = 0;
    for (const b of (map.boxes.near ? map.boxes.near(px, pz, r + 1) : map.boxes)) {
      if (px < b[0] - r || px > b[2] + r || pz < b[1] - r || pz > b[3] + r) continue;
      const qx = Math.min(Math.max(px, b[0]), b[2]), qz = Math.min(Math.max(pz, b[1]), b[3]);
      let dx = px - qx, dz = pz - qz, d = Math.hypot(dx, dz);
      if (d === 0) {     // центр внутри — выталкиваем к ближайшей стороне
        const opts = [[px - b[0], -1, 0], [b[2] - px, 1, 0], [pz - b[1], 0, -1], [b[3] - pz, 0, 1]].sort((a, c) => a[0] - c[0])[0];
        dx = opts[1]; dz = opts[2]; d = -opts[0];
      } else { dx /= d; dz /= d; }
      if (d < r) { const p = r - d; if (p > pen) { pen = p; nx = dx; nz = dz; } }
    }
    for (const c of (map.cgrid ? (map.cgrid.get(Math.floor(px / GRID) * 100003 + Math.floor(pz / GRID)) || []) : map.circles)) {
      const dx = px - c[0], dz = pz - c[1], d = Math.hypot(dx, dz), rr = r * 0.8 + c[2];
      if (d < rr && d > 1e-6 && rr - d > pen) { pen = rr - d; nx = dx / d; nz = dz / d; }
    }
    if (pen > 0) {
      veh.x += nx * pen; veh.z += nz * pen;
      let vx = veh.u * sh + veh.v * ch, vz = veh.u * ch - veh.v * sh;
      const vn = vx * nx + vz * nz;
      if (vn < 0) {
        vx -= nx * vn * 1.25; vz -= nz * vn * 1.25;           // гасим удар + лёгкий отскок
        vx *= 0.85; vz *= 0.85;
        veh.u = vx * sh + vz * ch; veh.v = vx * ch - vz * sh; veh.r *= 0.6;
        hit = Math.max(hit, -vn);
      }
    }
  }
  return hit;
}

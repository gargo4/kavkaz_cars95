// ===================================================== Номера
// Свои номера: Россия (с регионом), Казахстан, Армения, Грузия. Рисуются на canvas → текстура на табличку 520×112 мм.

const PLATE_COUNTRIES = [['ru', 'Россия'], ['kz', 'Казахстан'], ['am', 'Армения'], ['ge', 'Грузия']];
const RU_REGIONS = [['95', 'Чечня'], ['05', 'Дагестан'], ['06', 'Ингушетия'], ['07', 'КБР'], ['15', 'Осетия'], ['116', 'Татарстан'], ['777', 'Москва'], ['199', 'Москва']];
const KZ_REGIONS = [['01', 'Астана'], ['02', 'Алматы'], ['17', 'Шымкент']];
const PLATE_PRESETS = {
  ru: ['А777АА', 'О001ОО', 'Х777ХХ', 'М555ММ', 'Е001КХ', 'В777ОР'],
  kz: ['777AAA', '001KZ1', '555BBB'], am: ['77AA777', '01AM001', '55OO555'], ge: ['AA777AA', 'GE001GE', 'BB555BB'],
};
const RU_LET = 'АВЕКМНОРСТУХ';
const LAT2CYR = { A: 'А', B: 'В', E: 'Е', K: 'К', M: 'М', H: 'Н', O: 'О', P: 'Р', C: 'С', T: 'Т', Y: 'У', X: 'Х' };
// шаблон: L — буква, D — цифра
const PLATE_PATTERN = { ru: 'LDDDLL', kz: 'DDDLLL', am: 'DDLLDDD', ge: 'LLDDDLL' };

// привести ввод к формату страны: лишнее выкидываем, недостающее добиваем
function normPlate(c, text) {
  const pat = PLATE_PATTERN[c] || PLATE_PATTERN.ru;
  let src = String(text || '').toUpperCase().replace(/[^0-9A-ZА-ЯЁ]/g, '');
  if (c === 'ru') src = src.replace(/[A-Z]/g, (ch) => LAT2CYR[ch] || '');
  else src = src.replace(/[А-ЯЁ]/g, (ch) => ({ А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X' }[ch] || ''));
  const isL = (ch) => (c === 'ru' ? RU_LET.includes(ch) : /[A-Z]/.test(ch)), isD = (ch) => /[0-9]/.test(ch);
  // буквы и цифры раскладываем по своим местам шаблона по порядку ввода
  const Ls = [...src].filter(isL), Ds = [...src].filter(isD);
  let out = '';
  for (const slot of pat) out += slot === 'L' ? (Ls.shift() || (c === 'ru' ? 'А' : 'A')) : (Ds.shift() || '0');
  return out;
}
function randomPlate(c) {
  const pat = PLATE_PATTERN[c]; const L = c === 'ru' ? RU_LET : 'ABCEHKMOPTXZ';
  let s = ''; for (const slot of pat) s += slot === 'L' ? L[Math.floor(Math.random() * L.length)] : String(Math.floor(Math.random() * 10));
  return s;
}

function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function plateFont(px) { return `bold ${px}px "Arial Narrow","Roboto Condensed","Helvetica Neue",Arial,sans-serif`; }
// текст, сжатый по ширине (номерной шрифт узкий)
function narrowText(g, txt, x, y, px, sx, align) {
  g.save(); g.font = plateFont(px); g.textBaseline = 'alphabetic'; g.textAlign = align || 'left';
  g.translate(x, y); g.scale(sx, 1); g.fillText(txt, 0, 0); g.restore();
}
// символы одной сплошной группой: части [текст, кегль] встык, по центру cx, по общей базовой линии
function plateRun(g, parts, cx, base, maxW, sx) {
  const gap = 3;
  const ws = parts.map(([t, px]) => { g.font = plateFont(px); return [...t].map((ch) => g.measureText(ch).width); });
  let total = 0; ws.forEach((a) => a.forEach((w) => { total += w * sx + gap; })); total -= gap;
  const k = total > maxW ? maxW / total : 1;          // не влезает — ужимаем по ширине
  let x = cx - total * k / 2;
  parts.forEach(([t, px], i) => {
    [...t].forEach((ch, j) => {
      g.save(); g.font = plateFont(px); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      g.translate(x, base); g.scale(sx * k, 1); g.fillText(ch, 0, 0); g.restore();
      x += (ws[i][j] * sx + gap) * k;
    });
  });
}
function blueBand(g, H, code, drawFlag) {
  g.fillStyle = '#1f4fb4'; g.fillRect(14, 14, 92, H - 28);
  drawFlag(g, 26, 34, 68, 44);
  g.fillStyle = '#fff'; narrowText(g, code, 60, H - 34, 54, 0.9, 'center');
}

// нарисовать номер в canvas 1040×224 (2 пикселя на мм)
function drawPlate(cv, st) {
  const W = 1040, H = 224; cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const c = st.c || 'ru', t = normPlate(c, st.t);
  g.clearRect(0, 0, W, H);
  rrect(g, 2, 2, W - 4, H - 4, 18); g.fillStyle = '#f4f5f2'; g.fill();
  g.lineWidth = 7; g.strokeStyle = '#111'; rrect(g, 7, 7, W - 14, H - 14, 14); g.stroke();
  g.fillStyle = '#111';
  if (c === 'ru') {
    // Х 000 ХХ | регион; буквы ниже цифр, как по ГОСТу
    const reg = String(st.r || '95').replace(/\D/g, '').slice(0, 3) || '95';
    const rx = 760;
    g.lineWidth = 6; g.beginPath(); g.moveTo(rx, 10); g.lineTo(rx, H - 10); g.stroke();
    plateRun(g, [[t[0], 150], [t.slice(1, 4), 190], [t.slice(4, 6), 150]], (14 + rx) / 2, 192, rx - 50, 0.95);
    narrowText(g, reg, (rx + W - 10) / 2, 132, reg.length === 3 ? 118 : 128, reg.length === 3 ? 0.78 : 0.95, 'center');
    narrowText(g, 'RUS', 840, 200, 44, 0.95, 'center');
    const fx = 895, fy = 168, fw = 66, fh = 36;
    g.fillStyle = '#fff'; g.fillRect(fx, fy, fw, fh / 3); g.fillStyle = '#1d47b8'; g.fillRect(fx, fy + fh / 3, fw, fh / 3); g.fillStyle = '#d32f2f'; g.fillRect(fx, fy + 2 * fh / 3, fw, fh / 3);
    g.strokeStyle = '#111'; g.lineWidth = 2; g.strokeRect(fx, fy, fw, fh);
  } else if (c === 'kz') {
    blueBand(g, H, 'KZ', (gg, x, y, w, h) => {
      gg.fillStyle = '#00aed9'; gg.fillRect(x, y, w, h); gg.fillStyle = '#ffd400'; gg.beginPath(); gg.arc(x + w / 2, y + h / 2 - 2, 11, 0, Math.PI * 2); gg.fill();
      gg.fillRect(x + 14, y + h - 9, w - 28, 3);
    });
    const reg = String(st.r || '01').replace(/\D/g, '').slice(0, 2).padStart(2, '0');
    g.fillStyle = '#111';
    plateRun(g, [[t, 180]], (106 + 830) / 2, 190, 690, 0.9);
    g.lineWidth = 6; g.beginPath(); g.moveTo(830, 10); g.lineTo(830, H - 10); g.stroke();
    narrowText(g, reg, 932, 180, 160, 0.9, 'center');
  } else if (c === 'am') {
    blueBand(g, H, 'AM', (gg, x, y, w, h) => {
      const cols = ['#d90012', '#0033a0', '#f2a800']; cols.forEach((col, i) => { gg.fillStyle = col; gg.fillRect(x, y + i * h / 3, w, h / 3 + 1); });
    });
    g.fillStyle = '#111';
    plateRun(g, [[t, 180]], 575, 190, 880, 0.9);
  } else {
    blueBand(g, H, 'GE', (gg, x, y, w, h) => {
      gg.fillStyle = '#fff'; gg.fillRect(x, y, w, h); gg.fillStyle = '#e8112d';
      gg.fillRect(x + w / 2 - 4, y, 8, h); gg.fillRect(x, y + h / 2 - 4, w, 8);
      [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].forEach(([a, b]) => { gg.fillRect(x + w * a - 5, y + h * b - 1.5, 10, 3); gg.fillRect(x + w * a - 1.5, y + h * b - 5, 3, 10); });
    });
    g.fillStyle = '#111';
    plateRun(g, [[t, 180]], 575, 190, 880, 0.9);
  }
  return cv;
}

// таблички на машину: front/rear — [x, y, z] в координатах машины
function buildPlates(spots, st) {
  const cv = drawPlate(document.createElement('canvas'), st);
  const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.05, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.06,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });   // не мерцает на бампере
  const geo = new THREE.PlaneGeometry(0.52, 0.112);
  const g = new THREE.Group();
  for (const [side, p] of Object.entries(spots)) {
    if (!p) continue;
    const m = new THREE.Mesh(geo, mat); m.position.set(p[0], p[1], p[2]);
    if (side === 'rear') m.rotation.y = Math.PI;
    if (p[3]) m.rotation.x = p[3];                     // наклон таблички, если надо
    g.add(m);
  }
  return { group: g, tex, canvas: cv, mat };
}
function updatePlates(pl, st) { drawPlate(pl.canvas, st); pl.tex.needsUpdate = true; }
function defaultPlateSpots(cfg) {
  return { front: [0, cfg.wheelR * 1.05, cfg.length / 2 + 0.01], rear: [0, cfg.wheelR * 1.7, -cfg.length / 2 - 0.01] };
}

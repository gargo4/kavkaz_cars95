// ===================================================== ЭКОНОМИКА: коины ₭, покупка/продажа машин, промокоды
// Всё хранится на устройстве. Промокоды проверяются без сервера: контрольная сумма от соли (та же в боте).
const ECON = {
  ON: false,                   // экономика выключена на время беты: все машины открыты, коинов нет (включить — true)
  CUR: '₭',
  START: 5000,                 // стартовый кошелёк
  BETA_GIFT: 25000,            // подарок бета-тестерам (один раз)
  SELL_K: 0.6,                 // продажа — 60% цены
  PRICES: { vaz2107: 0, priora: 0, niva: 9000, changan: 18000, camry70: 32000, skoda_dps: 26000, bumer: 40000, prado: 55000, s63: 75000, gelik: 95000, rangerover: 110000 },
  AMOUNTS: { A: 1000, B: 2000, C: 5000, D: 10000, E: 25000 },
  SALT: 'kc95-predlozhka-2026',
};
const B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function fnv32(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
function b32(n, len) { let o = ''; for (let i = 0; i < len; i++) { o += B32[n % 32]; n = Math.floor(n / 32); } return o; }
// код: KC-<буква суммы><5 символов>-<6 символов проверки>
function promoCheck(amountLetter, body) { return b32(fnv32(ECON.SALT + amountLetter + body), 6); }
function promoParse(raw) {
  const s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = s.match(/^KC([A-E])([A-Z2-9]{5})([A-Z2-9]{6})$/);
  if (!m || promoCheck(m[1], m[2]) !== m[3]) return null;
  return { id: m[1] + m[2], amount: ECON.AMOUNTS[m[1]] };
}

class Wallet {
  constructor() {
    this.k = 'kc_wallet'; this.coins = ECON.START; this.owned = ['vaz2107', 'priora']; this.used = []; this.daily = '';
    this.streak = 0; this.beta = false; this.listeners = [];
    try {
      const d = JSON.parse(localStorage.getItem(this.k) || 'null');
      if (d && d.h === this.sign(d)) Object.assign(this, { coins: d.coins, owned: d.owned, used: d.used || [], daily: d.daily || '', streak: d.streak || 0, beta: !!d.beta });
    } catch (_) { /* первый запуск или правка руками — начинаем заново */ }
    for (const id in ECON.PRICES) if (!ECON.PRICES[id] && this.owned.indexOf(id) < 0) this.owned.push(id);
  }
  sign(d) { return b32(fnv32(ECON.SALT + '|' + d.coins + '|' + (d.owned || []).join(',') + '|' + (d.used || []).join(',') + '|' + (d.daily || '') + '|' + (d.streak || 0) + '|' + (d.beta ? 1 : 0)), 7); }
  save() {
    const d = { coins: Math.floor(this.coins), owned: this.owned, used: this.used.slice(-200), daily: this.daily, streak: this.streak, beta: this.beta };
    d.h = this.sign(d);
    try { localStorage.setItem(this.k, JSON.stringify(d)); } catch (_) { /* ок */ }
    this.listeners.forEach((f) => f(this));
  }
  onChange(f) { this.listeners.push(f); }
  add(n) { n = Math.floor(n); if (n <= 0 || !ECON.ON) return 0; this.coins += n; this.save(); return n; }
  has(id) { return !ECON.ON || !ECON.PRICES[id] || this.owned.indexOf(id) >= 0; }
  price(id) { return ECON.PRICES[id] || 0; }
  buy(id) { const p = this.price(id); if (this.has(id)) return true; if (this.coins < p) return false; this.coins -= p; this.owned.push(id); this.save(); return true; }
  sell(id) { const p = this.price(id); if (!p || !this.has(id)) return 0; this.owned = this.owned.filter((x) => x !== id); const g = Math.floor(p * ECON.SELL_K); this.coins += g; this.save(); return g; }
  redeem(raw) {
    const c = promoParse(raw); if (!c) return { ok: false, msg: 'Код не подходит' };
    if (this.used.indexOf(c.id) >= 0) return { ok: false, msg: 'Этот код уже активирован' };
    this.used.push(c.id); this.coins += c.amount; this.save(); return { ok: true, amount: c.amount };
  }
  // вход за день: 300 + 100 за каждый день серии (до 1000)
  dailyLogin() {
    if (!ECON.ON) return 0;
    const d = new Date(), key = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    if (this.daily === key) return 0;
    const y = new Date(d.getTime() - 864e5), ykey = y.getFullYear() + '-' + (y.getMonth() + 1) + '-' + y.getDate();
    this.streak = this.daily === ykey ? this.streak + 1 : 1; this.daily = key;
    const g = Math.min(1000, 300 + (this.streak - 1) * 100); this.coins += g; this.save(); return g;
  }
  betaGift() { if (this.beta || !ECON.ON) return 0; this.beta = true; this.coins += ECON.BETA_GIFT; this.save(); return ECON.BETA_GIFT; }
}
const fmtC = (n) => Math.floor(n).toLocaleString('ru-RU') + ' ' + ECON.CUR;

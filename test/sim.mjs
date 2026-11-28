import { Vehicle } from '../src/vehicle.js';
import { CARS, DEFAULT_TUNE } from '../src/config.js';

const H = 1 / 240;
const fmt = (x, n = 2) => Number(x).toFixed(n);
const fail = [];
const check = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${info}`); if (!ok) fail.push(name); };
const finite = (v) => [v.x, v.z, v.heading, v.u, v.v, v.r, v.h, v.pitch, v.roll].every(Number.isFinite);

function run(v, seconds, fn) {
  const n = Math.round(seconds / H);
  for (let i = 0; i < n; i++) {
    const t = i * H;
    v.step(H, fn(t, v));
    if (!finite(v)) return false;
  }
  return true;
}

// 1. разгон 0-100 для каждой машины
for (const id of Object.keys(CARS)) {
  const v = new Vehicle(CARS[id], { ...DEFAULT_TUNE });
  let t100 = null;
  const ok = run(v, 25, (t, car) => { if (t100 === null && car.kmh >= 100) t100 = t; return { throttle: 1, steer: 0, handbrake: 0 }; });
  check(`разгон ${CARS[id].name}`, ok && Math.abs(v.v) < 0.05, `0-100: ${t100 ? fmt(t100, 1) + 'с' : 'не достигла'}, макс ~${fmt(v.kmh, 0)} км/ч, снос ${fmt(v.v, 3)}`);
}

// 2. держит ли прямую и тормозит
{
  const v = new Vehicle(CARS.camry, { ...DEFAULT_TUNE });
  run(v, 8, () => ({ throttle: 1, steer: 0, handbrake: 0 }));
  const v0 = v.kmh;
  let tStop = null;
  run(v, 6, (t, c) => { if (tStop === null && c.u < 0.9) tStop = t; return { throttle: -1, steer: 0, handbrake: 0 }; });
  check('торможение до остановки', tStop !== null && tStop < 5, `со ${fmt(v0, 0)} км/ч остановилась за ${tStop ? fmt(tStop, 1) : '—'} с`);
  check('реверс после остановки (зажат тормоз)', v.u < -1, `u=${fmt(v.u)}`);
}

// 3. стационарный поворот: боковое ускорение не выше ~mu*g
{
  const v = new Vehicle(CARS.camry, { ...DEFAULT_TUNE });
  run(v, 6, (t, c) => ({ throttle: c.kmh < 60 ? 0.6 : 0.15, steer: 0, handbrake: 0 }));
  let maxLat = 0;
  run(v, 5, (t, c) => { maxLat = Math.max(maxLat, Math.abs(c.u * c.r)); return { throttle: 0.2, steer: 0.5, handbrake: 0 }; });
  check('поворот на скорости', maxLat > 6 && maxLat < 13, `боковое ускорение макс ${fmt(maxLat / 9.81)} g, крен ${fmt(v.roll * 57.3, 1)}°`);
}

// 4. ручник на скорости с поворотом → занос (угол скольжения вырастает), потом ловится
{
  const v = new Vehicle(CARS.bumer, { ...DEFAULT_TUNE, drive: 'RWD', assist: 0.7 });
  run(v, 8, (t, c) => ({ throttle: c.kmh < 80 ? 1 : 0.4, steer: 0, handbrake: 0 }));
  let maxBeta = 0;
  run(v, 0.5, () => ({ throttle: 0.6, steer: 0.8, handbrake: 1 }));
  run(v, 4, (t, c) => { maxBeta = Math.max(maxBeta, Math.abs(c.beta)); return { throttle: 0.7, steer: -0.2, handbrake: 0 }; });
  check('ручник даёт занос', maxBeta > 0.35, `макс угол ${fmt(maxBeta * 57.3, 0)}°, очки дрифта ${v.drift.current | 0}+${v.drift.total}`);
  check('после заноса машину можно поймать', Math.abs(v.beta) < 1.2 && finite(v), `угол сейчас ${fmt(v.beta * 57.3, 0)}°, ${fmt(v.kmh, 0)} км/ч`);
}

// 5. подвеска: клиренс, равновесие, прыжок
{
  const v = new Vehicle(CARS.camry, { ...DEFAULT_TUNE });
  run(v, 3, () => ({ throttle: 0, steer: 0, handbrake: 0 }));
  check('стоит ровно, без дрожи', Math.abs(v.h) < 0.005 && Math.abs(v.pitch) < 0.005, `h=${fmt(v.h, 4)}`);
  v.tune.rideHeight = -1;
  run(v, 3, () => ({ throttle: 0, steer: 0, handbrake: 0 }));
  check('опускание кузова', Math.abs(v.h - -0.12) < 0.01, `h=${fmt(v.h, 3)} (ожидалось -0.12)`);
  v.tune.rideHeight = 1;
  run(v, 3, () => ({ throttle: 0, steer: 0, handbrake: 0 }));
  check('подъём кузова', Math.abs(v.h - 0.12) < 0.01, `h=${fmt(v.h, 3)} (ожидалось +0.12)`);
  v.tune.rideHeight = 0;
  run(v, 3, () => ({ throttle: 0, steer: 0, handbrake: 0 }));
  let maxH = 0, air = 0;
  v.hop(0);
  run(v, 1.5, (t, c) => { maxH = Math.max(maxH, c.h); if (!c.grounded) air += H; return { throttle: 0, steer: 0, handbrake: 0 }; });
  check('прыжок', maxH > 0.05, `подъём ${fmt(maxH, 3)} м, в воздухе ${fmt(air, 2)} с`);
}

// 6. перенос веса при торможении: нос вниз
{
  const v = new Vehicle(CARS.camry, { ...DEFAULT_TUNE });
  run(v, 6, () => ({ throttle: 1, steer: 0, handbrake: 0 }));
  let minPitch = 0;
  run(v, 1.5, (t, c) => { minPitch = Math.min(minPitch, c.pitch); return { throttle: -1, steer: 0, handbrake: 0 }; });
  check('клевок носом при торможении', minPitch < -0.005, `тангаж мин ${fmt(minPitch * 57.3, 2)}°`);
}

// 8. отзывчивость руля: поворот должен идти от передних колёс
for (const id of ['camry', 'gelik', 'priora']) {
  // низкая скорость (~5 м/с): задняя ось почти не сносится, угловая скорость ≈ кинематической
  const v = new Vehicle(CARS[id], { ...DEFAULT_TUNE });
  run(v, 6, (t, c) => ({ throttle: c.u < 5 ? 0.5 : 0.1, steer: 0, handbrake: 0 }));
  let tReach = null, maxRearSlip = 0;
  const u0 = v.u;
  run(v, 1.0, (t, c) => {
    const L = c.cfg.a + c.cfg.b, rK = c.u * Math.tan(c.steer) / L;
    if (tReach === null && Math.abs(rK) > 0.2 && Math.abs(c.r) >= 0.8 * Math.abs(rK)) tReach = t;
    maxRearSlip = Math.max(maxRearSlip, Math.abs(c.v - c.r * c.cfg.b));
    return { throttle: 0.1, steer: 1, handbrake: 0 };
  });
  check(`руль на малой скорости ${CARS[id].name}`, tReach !== null && tReach < 0.4 && maxRearSlip < 0.8,
    `скорость ${fmt(u0, 1)} м/с, 80% поворота за ${tReach === null ? '—' : fmt(tReach, 2)} с, снос задней оси макс ${fmt(maxRearSlip, 2)} м/с, yaw ${fmt(v.r, 2)} рад/с`);

  // средняя скорость (~15 м/с): отклик рыскания на руль
  const w = new Vehicle(CARS[id], { ...DEFAULT_TUNE });
  run(w, 10, (t, c) => ({ throttle: c.u < 15 ? 0.8 : 0.15, steer: 0, handbrake: 0 }));
  const rec = [];
  run(w, 1.5, (t, c) => { rec.push(c.r); return { throttle: 0.15, steer: 0.5, handbrake: 0 }; });
  const rEnd = rec[rec.length - 1];
  const t80 = rec.findIndex((x) => x >= 0.8 * rEnd) * H;
  check(`отклик на руль на 55 км/ч ${CARS[id].name}`, t80 < 0.45, `80% угловой скорости за ${fmt(t80, 2)} с (yaw ${fmt(rEnd, 2)} рад/с)`);
}

// 9. в обычном повороте нет дыма и следов
{
  const v = new Vehicle(CARS.camry, { ...DEFAULT_TUNE });
  run(v, 6, (t, c) => ({ throttle: c.u < 15 ? 0.7 : 0.15, steer: 0, handbrake: 0 }));
  let maxSlide = 0;
  run(v, 4, (t, c) => { maxSlide = Math.max(maxSlide, ...c.wheels.map((w) => w.slide)); return { throttle: 0.15, steer: 0.3, handbrake: 0 }; });
  check('обычный поворот без дыма', maxSlide < 0.3, `макс slide ${fmt(maxSlide, 2)}`);
  let maxHb = 0;
  run(v, 0.6, (t, c) => { maxHb = Math.max(maxHb, ...c.wheels.map((w) => w.slide)); return { throttle: 0.5, steer: 0.5, handbrake: 1 }; });
  check('ручник даёт дым/следы', maxHb > 0.6, `макс slide ${fmt(maxHb, 2)}`);
}

// 10. подвеска: крен в повороте и в дрифте небольшой, кузов не "желейный"
for (const id of ['camry', 'gelik', 'priora', 'bumer']) {
  const v = new Vehicle(CARS[id], { ...DEFAULT_TUNE });
  run(v, 6, (t, c) => ({ gas: c.u < 16 ? 0.7 : 0.15, steer: 0 }));
  let maxRoll = 0, cross = 0, lastS = 0;
  run(v, 4, (t, c) => { maxRoll = Math.max(maxRoll, Math.abs(c.roll)); return { gas: 0.15, steer: 0.45 }; });
  // колебания: после снятия руля крен должен гаснуть без качания (не более 1-2 пересечений нуля)
  run(v, 2, (t, c) => { const s = Math.abs(c.roll) > 0.003 ? Math.sign(c.roll) : 0; if (lastS && s && s !== lastS) cross++; if (s) lastS = s; return { gas: 0.15, steer: 0 }; });
  check(`крен в повороте ${CARS[id].name}`, maxRoll * 57.3 < 4.2 && cross <= 1, `макс ${fmt(maxRoll * 57.3, 1)}°, колебаний после руля: ${cross}`);
}
{
  const v = new Vehicle(CARS.bumer, { ...DEFAULT_TUNE, drive: 'RWD', assist: 0.7 });
  run(v, 8, (t, c) => ({ gas: c.kmh < 80 ? 1 : 0.4, steer: 0 }));
  let maxRoll = 0;
  run(v, 0.5, () => ({ gas: 0.6, steer: 0.8, handbrake: 1 }));
  run(v, 3, (t, c) => { maxRoll = Math.max(maxRoll, Math.abs(c.roll)); return { gas: 0.7, steer: -0.2 }; });
  check('крен в дрифте', maxRoll * 57.3 < 6, `макс ${fmt(maxRoll * 57.3, 1)}°`);
}

// 11. газ и тормоз одновременно (независимые каналы)
{
  const mk = () => { const v = new Vehicle(CARS.camry, { ...DEFAULT_TUNE }); run(v, 8, (t, c) => ({ gas: c.kmh < 90 ? 1 : 0.3, steer: 0 })); return v; };
  const a = mk(), b = mk(), g = mk();
  const s0 = a.u;
  run(a, 1, () => ({ gas: 1, brake: 1, steer: 0 }));
  run(b, 1, () => ({ gas: 0, brake: 1, steer: 0 }));
  run(g, 1, () => ({ gas: 1, brake: 0, steer: 0 }));
  check('газ+тормоз вместе', a.u < s0 && a.u > b.u && a.u < g.u, `через 1с: газ ${fmt(g.u * 3.6, 0)}, оба ${fmt(a.u * 3.6, 0)}, тормоз ${fmt(b.u * 3.6, 0)} км/ч (было ${fmt(s0 * 3.6, 0)})`);
}

// 7. стресс: случайный ввод 60 секунд на каждой машине, без NaN
for (const id of Object.keys(CARS)) {
  const v = new Vehicle(CARS[id], { ...DEFAULT_TUNE, drive: null });
  let s = 1234;
  const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  let inp = { throttle: 1, steer: 0, handbrake: 0 };
  const ok = run(v, 60, (t) => {
    if (Math.floor(t * 4) !== Math.floor((t - H) * 4)) inp = { throttle: rnd() * 2 - 0.6, steer: rnd() * 2 - 1, handbrake: rnd() > 0.8 ? 1 : 0 };
    return inp;
  });
  check(`стресс ${CARS[id].name}`, ok && v.speed < 120, `скорость ${fmt(v.kmh, 0)} км/ч`);
}

console.log(fail.length ? `\nПровалено: ${fail.length}` : '\nВсе проверки прошли');
process.exit(fail.length ? 1 : 0);

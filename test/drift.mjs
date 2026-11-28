// Сценарии дрифта: держится ли занос или машина уходит в "волчок".
import { Vehicle } from '../src/vehicle.js';
import { CARS, DEFAULT_TUNE, PRESETS } from '../src/config.js';
const H = 1 / 240, d = (x) => (x * 57.3).toFixed(0);
function scen(name, tune, driver, carId = 'bumer') {
  const v = new Vehicle(CARS[carId], { ...DEFAULT_TUNE, ...tune });
  const run = (s, f) => { for (let i = 0; i < s / H; i++) v.step(H, f(v)); };
  run(9, (c) => ({ gas: c.kmh < 70 ? 1 : 0.35, steer: 0 }));
  run(0.45, () => ({ gas: 0.6, steer: 1, handbrake: 1 }));          // вход ручником
  let maxB = 0, spin = false, sum = 0, n = 0, inDrift = 0;
  run(5, (c) => {
    const b = Math.abs(c.beta); maxB = Math.max(maxB, b);
    if (c.u < 0.5 || Math.abs(Math.atan2(c.v, c.u)) > 1.65) spin = true;
    if (b > 0.25) inDrift += H; sum += b; n++;
    return driver(c);
  });
  console.log(`${spin ? 'ВОЛЧОК ' : 'держит  '} ${name.padEnd(38)} макс угол ${d(maxB).padStart(3)}°, средний ${d(sum / n).padStart(3)}°, в заносе ${inDrift.toFixed(1)}с, итог ${v.kmh.toFixed(0)} км/ч`);
  return { spin, maxB, inDrift };
}
const res = [];
const P = PRESETS['Дрифт'];
res.push(['A', scen('Дрифт-пресет: газ в пол, руль в поворот', P, () => ({ gas: 1, steer: 1 }))]);
res.push(['B', scen('Дрифт-пресет: газ в пол, руль прямо', P, () => ({ gas: 1, steer: 0 }))]);
res.push(['C', scen('Дрифт-пресет: газ 70%, руль в поворот 0.5', P, () => ({ gas: 0.7, steer: 0.5 }))]);
res.push(['D', scen('Сток RWD: газ в пол, руль в поворот', { drive: 'RWD' }, () => ({ gas: 1, steer: 1 }))]);
res.push(['E', scen('Без помощи, человек контррулит', { ...P, assist: 0 }, (c) => ({ gas: Math.abs(c.beta) > 0.6 ? 0.35 : 0.8, steer: Math.max(-1, Math.min(1, c.beta / 0.45)) }))]);
res.push(['F', scen('Без помощи, газ в пол, руль в поворот', { ...P, assist: 0 }, () => ({ gas: 1, steer: 1 }))]);
res.push(['G', scen('Семёрка, дрифт-пресет, газ+руль', P, () => ({ gas: 1, steer: 1 }), 'vaz2107')]);
res.push(['H', scen('Камри FWD сток, ручник и газ', {}, () => ({ gas: 1, steer: 0.6 }), 'camry')]);
export default res;

// выход из заноса: отпустили газ и руль — машина выравнивается
{
  const v = new Vehicle(CARS.bumer, { ...DEFAULT_TUNE, ...P });
  const run = (s, f) => { for (let i = 0; i < s / H; i++) v.step(H, f(v)); };
  run(9, (c) => ({ gas: c.kmh < 70 ? 1 : 0.35, steer: 0 }));
  run(0.45, () => ({ gas: 0.6, steer: 1, handbrake: 1 }));
  run(2, () => ({ gas: 1, steer: 0.5 }));
  const b0 = Math.abs(v.beta);
  let tOut = null, t = 0;
  run(3, (c) => { t += H; if (tOut === null && Math.abs(c.beta) < 0.08) tOut = t; return { gas: 0.2, steer: 0 }; });
  console.log(`${tOut !== null && tOut < 2 ? 'OK      ' : 'ПЛОХО   '} выход из заноса: угол был ${d(b0)}°, выровнялась за ${tOut === null ? '—' : tOut.toFixed(2) + 'с'}, ${v.kmh.toFixed(0)} км/ч`);
  res.push(['exit', { spin: !(tOut !== null && tOut < 2) }]);
}
const bad = res.filter(([k, r]) => k !== 'F' && r.spin).map(([k]) => k);
console.log(bad.length ? `\nПроблемы в сценариях: ${bad.join(', ')}` : '\nДрифт: все сценарии в норме (F — без помощи, разворот там ожидаем)');
process.exitCode = bad.length ? 1 : 0;

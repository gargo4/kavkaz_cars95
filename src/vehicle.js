// Собственная физика машины. Без внешних библиотек, чистый ES-модуль:
// работает и в браузере, и в Node (для тестов).
//
// Система координат (как в Three.js): ось Y вверх, вперёд = +Z машины, влево = +X машины.
// heading = поворот вокруг Y; вектор "вперёд" в мире = (sin h, cos h) по (x, z).
//
// Что внутри:
//  * плоское движение корпуса (u — вперёд, v — влево, r — скорость рыскания);
//  * подвеска 3 степени свободы (подъём h, тангаж pitch, крен roll) на 4 пружинах
//    с демпферами и стабилизаторами → перенос веса получается сам, а не "нарисован";
//  * шина на каждом колесе: угол увода → боковая сила (кривая Pacejka-типа),
//    круг трения (газ/тормоз отнимает боковое сцепление) → заносы и дрифт;
//  * ручник, привод FWD/RWD/AWD, авто-контрруление, прыжок подвески.

const G = 9.81;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

export class Vehicle {
  constructor(cfg, tune) {
    this.cfg = cfg;
    this.tune = tune;
    this.reset();
  }

  setCar(cfg) {
    this.cfg = cfg;
    this.reset(this.x, this.z, this.heading);
  }

  reset(x = 0, z = 0, heading = 0) {
    const c = this.cfg;
    this.x = x; this.z = z; this.heading = heading;
    this.u = 0; this.v = 0; this.r = 0;           // скорости в осях корпуса
    this.h = 0; this.hv = 0;                      // подъём кузова (м), скорость
    this.pitch = 0; this.pitchV = 0;              // + нос вверх
    this.roll = 0; this.rollV = 0;                // + левый борт вверх
    this.fyF = 0; this.fxF = 0;                   // сглаженные силы шин для крена/клевка
    this.steerPos = 0; this.steer = 0;            // ввод руля / реальный угол колёс
    this.gasS = 0;                                // сглаженная педаль газа
    this.prevBeta = 0;
    this.beta = 0;                                // угол скольжения корпуса
    this.speed = 0; this.kmh = 0; this.accel = 0;
    this.grounded = true;
    this.drift = { active: false, current: 0, total: 0, last: 0, time: 0, hold: 0 };
    const t2 = c.track / 2;
    this.wheels = [
      { px: c.a, py: t2 }, { px: c.a, py: -t2 },
      { px: -c.b, py: t2 }, { px: -c.b, py: -t2 },
    ].map((w) => ({ ...w, fz: 0, slide: 0, omega: 0, worldX: x, worldZ: z, load: 0 }));
  }

  // Прыжок подвески. side: -1..1 — качнуть на борт (для "лоурайдера").
  hop(side = 0) {
    if (!this.grounded) return;
    this.hv += this.cfg.hopSpeed;
    this.rollV += side * 1.4;
  }

  step(dt, inp) {
    const c = this.cfg, t = this.tune, W = this.wheels;
    const M = c.mass, L = c.a + c.b;
    const Iz = M * c.a * c.b * c.izFactor;
    const Ip = M * Math.pow(0.35 * L, 2);
    // момент инерции крена: радиус инерции ~0.6 м (раньше 0.45 — кузов «дёргался» с частотой ~4 Гц,
    // у настоящих машин крен раскачивается 1.5–2.5 раза в секунду)
    const Ir = M * Math.pow(c.rollGyr || 0.6, 2);
    const speed = Math.hypot(this.u, this.v);

    // ---------- руль ----------
    const tgt = clamp(inp.steer || 0, -1, 1);
    const sr = (tgt === 0 ? 10 : 7.5) * dt;
    this.steerPos += clamp(tgt - this.steerPos, -sr, sr);
    this.beta = Math.atan2(this.v, Math.abs(this.u) + 1.0);
    // На скорости руль "короче" (чтобы не дёргать машину), НО в заносе доступен полный выворот —
    // иначе нечем контррулить, и машина неизбежно уходит в волчок.
    const lock = c.steerMax * (t.lock || 1);      // максимальный выворот колёс
    const au = Math.abs(this.u) + 1.0;
    // занос определяем по задней оси: в обычном повороте зад едет почти по колее
    const rearAng = Math.atan2(this.v - this.r * c.b, au);
    const frontAng = Math.atan2(this.v + this.r * c.a, au);   // куда едет передняя ось
    const sliding = smooth(Math.abs(rearAng), 0.1, 0.3) * smooth(this.u, 3, 8);
    const lim = lerp(c.steerMax / (1 + Math.pow(speed / 30, 1.5)), lock, sliding);
    // Авто-контрруление: в заносе передние колёса направляются туда, куда реально едет передняя
    // ось (так делает руками опытный водитель). Игрок рулём добавляет/убавляет угол поверх этого.
    const aK = clamp(t.assist / 0.6, 0, 1.3);
    // Если игрок сам крутит руль В СТОРОНУ вращения (хочет докрутить занос, развернуться на 360
    // или затянуться в поворот) — помощник отступает и отдаёт весь выворот игроку (как в GTA).
    const into = clamp(this.steerPos * Math.sign(this.r) * 1.6, 0, 1) * sliding;
    this.into = into;
    const cs = clamp(aK, 0, 1) * frontAng * sliding * (1 - into);
    const userK = 1 - 0.45 * sliding * clamp(aK, 0, 1) * (1 - into);
    const delta = clamp(cs + this.steerPos * lim * userK, -lock, lock);
    this.steer = delta;
    const cd = Math.cos(delta), sd = Math.sin(delta);

    // ---------- водитель: газ/тормоз/реверс ----------
    // газ и тормоз — независимые каналы (можно жать вместе, как левой ногой в дрифте)
    // педаль газа нажимается плавно (~0.3 с до упора), отпускается быстро — на кнопках телефона
    // газ иначе всегда 0 или 100%, и задние колёса срываются в пробуксовку рывком
    const gasT = clamp(inp.gas !== undefined ? inp.gas : Math.max(0, inp.throttle || 0), 0, 1);
    this.gasS += clamp(gasT - this.gasS, -dt * 8, dt * 3.2);
    const gas = this.gasS;
    const brakeIn = clamp(inp.brake !== undefined ? inp.brake : Math.max(0, -(inp.throttle || 0)), 0, 1);
    const hb = clamp(inp.handbrake || 0, 0, 1);
    const drive = t.drive || c.drive;
    const frontShare = drive === 'FWD' ? 1 : drive === 'AWD' ? 0.5 : 0;
    let Fe = 0, brk = 0;
    if (gas > 0) {
      if (this.u < -0.8) brk = gas;               // едем назад, жмём газ → сначала тормозим
      else {
        const fade = clamp((c.vmax - this.u) / (c.vmax * 0.08), 0, 1);
        if (inp.gearCap) {
          // механика: на передаче мотор крутит колёса до своей красной зоны (дальше — отсечка),
          // мощность зависит от оборотов (высокая передача на малой скорости — вяло),
          // на 1–3 передачах больше тяги — колёса легко срываются в занос
          const lim = clamp((inp.gearCap * 1.01 - this.u) / (inp.gearCap * 0.03), 0, 1);
          Fe = inp.gearBlock ? 0 : gas * Math.min(c.peakForce * inp.gearMul, (c.power * t.power * inp.gearPf) / Math.max(this.u, 3)) * fade * lim;
        } else Fe = gas * Math.min(c.peakForce, (c.power * t.power) / Math.max(this.u, 3)) * fade;
      }
    }
    // помощник: при очень большом угле заноса срезает газ (как водитель, который "ловит" машину)
    if (Fe > 0 && aK > 0) Fe *= 1 - 0.7 * clamp(aK, 0, 1) * smooth(Math.abs(rearAng), 0.85, 1.25) * (1 - into);
    if (Fe > 0 && hb === 0 && Math.abs(this.beta) < 0.3) Fe *= 1 - 0.5 * smooth(Math.abs(rearAng), 0.06, 0.2) * (t.gripAssist !== undefined ? t.gripAssist : 1);
    if (brakeIn > 0) {
      if (this.u > 0.8 || gas > 0) brk = Math.max(brk, brakeIn);   // тормоз
      else Fe = -brakeIn * c.peakForce * 0.45 * (1 - clamp(-this.u / 9, 0, 1)); // с места — задний ход
    }

    // ---------- подвеска: параметры ----------
    const kF = c.kF * t.springF, kR = c.kR * t.springR;
    const dF = c.cF * t.damper, dR = c.cR * t.damper;
    const aF = c.arbF * t.arb, aR = c.arbR * t.arb;
    // высота: общая + отдельно перед/зад (-1..1) + «танец» (смещение по каждому колесу, м)
    const rhF = clamp(t.rideHeight + (t.rideF || 0), -1.6, 1.6) * c.rideRange;
    const rhR = clamp(t.rideHeight + (t.rideR || 0), -1.6, 1.6) * c.rideRange;
    const dOff = this.danceOff;
    const stF = 0.5 * M * G * (c.b / L), stR = 0.5 * M * G * (c.a / L);

    // высота/скорость кузова над каждым колесом
    const z = [], zd = [];
    for (let i = 0; i < 4; i++) {
      z[i] = this.h + W[i].px * this.pitch + W[i].py * this.roll;
      zd[i] = this.hv + W[i].px * this.pitchV + W[i].py * this.rollV;
    }

    const fz0 = (M * G) / 4;
    let sFx = 0, sFy = 0, tau = 0, sFz = 0, tP = 0, tR = 0;
    let anyGround = false;

    for (let i = 0; i < 4; i++) {
      const w = W[i];
      const front = i < 2;

      // ----- вертикальная сила в подвеске -----
      const k = front ? kF : kR, d = front ? dF : dR, arb = front ? aF : aR;
      const c0 = (front ? stF : stR) / k;
      const rh = (front ? rhF : rhR) + (dOff ? dOff[i] : 0);
      let F = k * (c0 + rh - z[i]) + d * -zd[i];
      F += -arb * (z[i] - z[i ^ 1]);
      if (z[i] < -c.bump) F += 300000 * (-c.bump - z[i]) + 3000 * Math.max(0, -zd[i]);
      const fz = Math.max(0, F);
      w.fz = fz;
      w.load = fz / fz0;
      if (fz > 50) anyGround = true;
      sFz += fz; tP += fz * w.px; tR += fz * w.py;

      // ----- шина -----
      const dd = front ? delta : 0;
      const cdw = front ? cd : 1, sdw = front ? sd : 0;
      const vwx = this.u - this.r * w.py;
      const vwy = this.v + this.r * w.px;
      const vl = vwx * cdw + vwy * sdw;          // вдоль колеса
      const vt = -vwx * sdw + vwy * cdw;         // поперёк колеса

      const loadSens = clamp(1 - 0.12 * (fz / fz0 - 1), 0.7, 1.15);
      let mu = c.mu * (front ? t.gripF : t.gripR) * loadSens * (this.gripMul || 1);   // gripMul < 1 — мокрый асфальт
      const maxF = mu * fz;

      // продольная сила: тяга - тормоз
      const axleDrive = front ? frontShare : 1 - frontShare;
      let FxD = (Fe * axleDrive) / 2;
      if (brk > 0) FxD -= (brk * c.brake * (front ? c.brakeBias : 1 - c.brakeBias) / 2) * Math.tanh(vl / 0.8);
      const demand = Math.abs(FxD) / Math.max(maxF, 1);

      // сцепление: кривая от угла увода, в пределах круга трения
      const alpha = Math.atan2(vt, Math.abs(vl) + 1.2);
      let Fx = clamp(FxD, -0.97 * maxF, 0.97 * maxF);
      let Fy = -Math.sqrt(Math.max(0, maxF * maxF - Fx * Fx)) * Math.sin(c.tireC * Math.atan(c.tireB * alpha));

      // Колесо буксует или заблокировано: шина СКОЛЬЗИТ, и сила трения направлена против
      // вектора скольжения (продольное проскальзывание + боковое). Поэтому буксующий зад
      // в заносе всё равно держит боковую силу — газом регулируется угол, а не "срыв в волчок".
      const wSlip = smooth(demand, 0.9, 1.2);
      if (wSlip > 0) {
        // насколько обод колеса быстрее/медленнее дороги: при пробуксовке растёт до отсечки
        // (~на 45% быстрее машины), при блокировке колесо стоит
        const sxLim = FxD > 0 ? 3 + 0.45 * Math.abs(vl) : Math.abs(vl) + 0.3;
        const sx = Math.sign(FxD) * Math.min(sxLim, 0.8 + 10 * Math.max(0, demand - 0.9));
        const sm = Math.hypot(sx, vt) + 1e-6;
        const muS = 0.92 * maxF;                                                // трение скольжения чуть ниже пика
        Fx = lerp(Fx, (muS * sx) / sm, wSlip);
        Fy = lerp(Fy, (-muS * vt) / sm, wSlip);
      }

      // ручник: блокировка заднего колеса (трение скольжения против скорости)
      let lock = 0;
      if (!front && hb > 0) {
        const vm = Math.hypot(vl, vt);
        const kk = (t.hbMu * mu * fz) / (vm + 0.3);
        Fx = lerp(Fx, -kk * vl, hb);
        Fy = lerp(Fy, -kk * vt, hb);
        lock = hb;
      }

      // в оси корпуса
      const Fxb = Fx * cdw - Fy * sdw;
      const Fyb = Fx * sdw + Fy * cdw;
      sFx += Fxb; sFy += Fyb;
      tau += w.px * Fyb - w.py * Fxb;

      // телеметрия колеса (для дыма, следов, звука)
      // дым/следы только при настоящем скольжении (угол увода > ~11°), а не в обычном повороте
      const latSlide = clamp((Math.abs(alpha) - 0.2) / 0.2, 0, 1) * clamp(speed / 4, 0, 1);
      const spinSlide = clamp((demand - 1.0) * 3, 0, 1);
      const lockSlide = lock * clamp(Math.abs(vl) / 3, 0, 1);
      w.slide = fz > 200 ? Math.max(latSlide, spinSlide, lockSlide) : 0;
      w.omega = (vl / c.wheelR) * (1 - lock) + (spinSlide > 0 ? Math.sign(Fe || 1) * spinSlide * 18 : 0);
      void dd;
    }
    this.grounded = anyGround;

    // ---------- сопротивление ----------
    const Fdx = -c.dragK * speed * this.u - c.crr * M * G * Math.tanh(this.u / 0.5);
    const Fdy = -c.dragK * 2 * speed * this.v;

    // ---------- интеграция плоского движения ----------
    const ax = (sFx + Fdx) / M + this.v * this.r;
    const ay = (sFy + Fdy) / M - this.u * this.r;
    this.u += ax * dt;
    this.v += ay * dt;
    this.r += (tau / Iz) * dt;

    // Помощник заноса (ползунок "Помощь в заносе"; 0 = чистая физика).
    // Если угол заноса растёт и становится большим — мягко гасит лишнее вращение,
    // как опытный водитель газом и рулём. Удерживать дрифт всё равно нужно самому.
    if (t.assist > 0 && this.u > 4) {
      const ab = Math.abs(this.beta), sb = Math.sign(this.beta);
      const grow = sb * (this.beta - this.prevBeta) / dt;           // >0: угол растёт
      const aKs = clamp(t.assist / 0.6, 0, 1.5);
      const w = smooth(ab, 0.35, 0.85) * aKs * (1 - (this.into || 0));
      const fix = (Math.max(0, grow) * 3.5 + Math.max(0, ab - 0.8) * 14) * w;
      this.r += sb * fix * dt;
    }
    this.prevBeta = this.beta;
    // Аркадное управление заносом: в скольжении (или на ручнике) руль напрямую докручивает/гасит
    // вращение кузова — можно развернуться на 360, затянуться в поворот или поймать машину.
    {
      const slideK = Math.max(smooth(Math.abs(rearAng), 0.1, 0.3) * smooth(speed, 3, 8), hb * smooth(speed, 3, 7));
      if (slideK > 0.05 && speed > 3) {
        const st = this.steerPos, sameDir = Math.sign(st) === Math.sign(this.r) || Math.abs(this.r) < 0.05;
        const maxR = 2.2 * (t.arcade !== undefined ? t.arcade : 1) + 0.2;
        let acc = st * 2.8 * slideK * (t.arcade !== undefined ? t.arcade : 1);
        if (!sameDir) acc *= 1.4;                                           // контрруль ловит машину быстрее
        if (!sameDir || Math.abs(this.r) < maxR) this.r += acc * dt;
      }
    }
    this.accel = lerp(this.accel, (sFx + Fdx) / M, 0.05);

    // «Цепкий» поворот (как в GTA): без ручника машина идёт по дуге, куда смотрят колёса, —
    // в пределах сцепления шин (~1g, на мокром/снегу меньше). Занос начинается только с ручника
    // или когда машину уже сорвало (угол заноса большой) — дальше работает обычная физика дрифта.
    {
      const ga = (t.gripAssist !== undefined ? t.gripAssist : 1) * (1 - hb) * (1 - smooth(Math.abs(this.beta), 0.22, 0.45));
      if (ga > 0 && this.u > 2) {
        const aLat = 9.81 * c.mu * Math.min(t.gripF, t.gripR) * (this.gripMul || 1) * 1.25;
        const rMax = aLat / Math.max(this.u, 1);
        const rT = clamp((this.u * Math.tan(delta)) / L, -rMax, rMax);
        const k = Math.min(1, dt * 7) * ga;
        this.r += (rT - this.r) * k;
        this.v += (rT * c.b - this.v) * k * 0.85;   // зад едет по колее, не выносит
      }
    }
    // Кинематический руль на малой скорости: машина поворачивает вокруг ЗАДНЕЙ оси,
    // ведут передние колёса (как у настоящей машины на парковке). На скорости > ~50 км/ч
    // эффект выключается и работает только динамика шин (заносы, дрифт).
    {
      const au = Math.abs(this.u);
      const kin = 1 - smooth(au, 6, 14);
      if (kin > 0 && au > 0.4) {
        const notSliding = 1 - clamp(Math.abs(this.beta) / 0.3, 0, 1);
        const kk = Math.min(1, dt * 16) * kin * notSliding * (1 - 0.85 * hb);
        const rK = (this.u * Math.tan(delta)) / L;
        this.r += (rK - this.r) * kk;
        this.v += (rK * c.b - this.v) * kk;
      }
    }

    const sinH = Math.sin(this.heading), cosH = Math.cos(this.heading);
    this.x += (this.u * sinH + this.v * cosH) * dt;
    this.z += (this.u * cosH - this.v * sinH) * dt;
    this.heading += this.r * dt;
    this.speed = Math.hypot(this.u, this.v);
    this.kmh = this.speed * 3.6;

    // ---------- интеграция подвески ----------
    const hdd = (sFz - M * G) / M;
    const pdd = (tP + c.hcg * this.fxF) / Ip;
    // Сила шины нарастает не мгновенно (длина релаксации шины): в заносе, когда колёса то цепляются,
    // то срываются, боковая сила скачет — кузов должен наклоняться плавно, а не перещёлкиваться с борта на борт.
    this.fyF += (sFy - this.fyF) * Math.min(1, dt / 0.07);
    this.fxF += (sFx - this.fxF) * Math.min(1, dt / 0.05);
    // демпфер крена (амортизаторы при наклоне работают и «на сжатие», и «на отбой» — гасим остаточную раскачку)
    const rollDamp = 0.25 * (dF + dR) * c.track * c.track * this.rollV;
    const rdd = (tR + c.hcg * this.fyF - rollDamp) / Ir;
    this.hv += hdd * dt; this.h += this.hv * dt;
    this.pitchV += pdd * dt; this.pitch += this.pitchV * dt;
    this.rollV += rdd * dt; this.roll += this.rollV * dt;
    this.h = clamp(this.h, -0.4, 0.8);
    this.pitch = clamp(this.pitch, -0.4, 0.4);
    this.roll = clamp(this.roll, -0.5, 0.5);

    // ---------- позиции колёс в мире (для эффектов) ----------
    for (const w of W) {
      w.worldX = this.x + w.px * sinH + w.py * cosH;
      w.worldZ = this.z + w.px * cosH - w.py * sinH;
    }

    // ---------- очки за дрифт ----------
    const D = this.drift;
    const bAbs = Math.abs(this.beta);
    if (this.speed > 6 && bAbs > 0.28 && this.u > 0 && this.grounded) {
      D.time += dt;
      D.current += dt * this.speed * bAbs * (1 + D.time * 0.3) * 5;
      D.active = true; D.hold = 0;
    } else if (D.active) {
      D.hold += dt;
      if (D.hold > 0.8) {
        D.last = Math.round(D.current);
        D.total += D.last;
        D.current = 0; D.time = 0; D.active = false;
      }
    }
  }
}

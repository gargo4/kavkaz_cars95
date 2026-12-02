// Telegram-бот предложки (юзернейм без @). Пусто — строки и кнопки про бота скрыты.
const TG_BOT = 'kavkazcars_bot';
// Конфиги машин и настройки тюнинга.
// Все числа в СИ: кг, м, Н, Вт, рад. Игровые "ощущения" правятся здесь, а не в физике.

const car = (o) => ({
  name: 'Машина',
  // масса и геометрия
  mass: 1500, a: 1.35, b: 1.45, track: 1.58, hcg: 0.55, wheelR: 0.34,
  izFactor: 1.0,
  // трансмиссия
  drive: 'FWD', power: 120000, peakForce: 8000, vmax: 55,
  brake: 15000, brakeBias: 0.62,
  // шины
  mu: 1.05, tireB: 15, tireC: 1.35,
  steerMax: 0.62,
  // сопротивление
  dragK: 0.42, crr: 0.015,
  // подвеска (на одно колесо)
  kF: 25000, kR: 24000, cF: 2600, cR: 2500, arbF: 17000, arbR: 13000,
  bump: 0.13,        // ход до отбойника (м) — "лежит на брюхе"
  rideRange: 0.12,   // на сколько можно опустить/поднять кузов (м)
  hopSpeed: 2.3,     // сила прыжка (м/с)
  // визуал процедурной модели
  length: 4.85, width: 1.84, height: 1.45, color: 0x1a1d24,
  ...o,
});

export const CARS = {
  camry: car({
    defaultPaint: 'Чёрный',
    engine: { type: 'i4', idle: 750, red: 6200, rough: 0.2, res: 160, lp: 1250, vol: 0.9 },
    name: 'Камри', drive: 'FWD', mass: 1550, a: 1.40, b: 1.45, power: 135000,
    vmax: 58, color: 0x15181f, length: 4.9, width: 1.84, height: 1.45,
  }),
  gelik: car({
    dance: true,   // «танцы» на подвеске (как у Майбаха/G-класса)
    plates: { front: [0, 0.625, 2.284], rear: [0, 0.589, -2.136] },
    defaultPaint: 'Чёрный',
    engine: { type: 'v8', idle: 650, red: 6200, rough: 0.55, res: 105, lp: 950, vol: 1.25, pops: true, turbo: true },
    exhaust: [[0.96, 0.335, -0.77, 1, 0, -0.25], [0.96, 0.335, -0.65, 1, 0, -0.25], [-0.96, 0.335, -0.77, -1, 0, -0.25], [-0.96, 0.335, -0.65, -1, 0, -0.25]],   // боковой выхлоп перед задними колёсами, как у G63
    name: 'Гелик', drive: 'AWD', mass: 2500, a: 1.393, b: 1.393, track: 1.55, hcg: 0.85,
    wheelR: 0.415, power: 210000, peakForce: 12000, vmax: 55, brake: 22000, mu: 1.0,
    kF: 40000, kR: 40000, cF: 4300, cR: 4300, arbF: 40000, arbR: 32000,
    length: 4.72, width: 1.98, height: 1.93, color: 0x0d0d0f, hopSpeed: 2.8,
    model: 'assets/cars/gelik.glb',
    strobes: [[0.22, 0.93, 2.127, 0, 0, 1], [-0.22, 0.93, 2.118, 0, 0, 1], [0.36, 0.55, 2.249, 0, 0, 1], [-0.36, 0.55, 2.249, 0, 0, 1]],
    credit: '«Mersedes-Benz G63 AMG» — Black Snow, CC BY 4.0 (упрощена)',
  }),
  rangerover: car({
    dance: true,   // пневма как у настоящего L460
    plates: { front: [0, 0.6, 2.25], rear: [0, 0.78, -2.565] },
    defaultPaint: 'Чёрный',
    engine: { type: 'v8', idle: 650, red: 6200, rough: 0.35, res: 110, lp: 1000, vol: 1.15, pops: true, turbo: true },
    exhaust: [[0.55, 0.3, -2.45, 0, 0, -1], [-0.55, 0.3, -2.45, 0, 0, -1]],
    name: 'Рендж Ровер', drive: 'AWD', mass: 2500, a: 1.478, b: 1.478, track: 1.666, hcg: 0.8,
    wheelR: 0.402, power: 215000, peakForce: 12000, vmax: 58, brake: 22000, mu: 1.0,
    kF: 38000, kR: 38000, cF: 4100, cR: 4100, arbF: 36000, arbR: 30000,
    length: 5.0, width: 2.05, height: 1.87, color: 0x0d0d0f, hopSpeed: 2.8,
    model: 'assets/cars/rangerover.glb',
    strobes: [[0.26, 0.97, 2.17, 0, 0, 1], [-0.26, 0.97, 2.17, 0, 0, 1], [0.42, 0.5, 2.25, 0, 0, 1], [-0.42, 0.5, 2.25, 0, 0, 1]],
    credit: '«2022 Land Rover Range Rover» — tonielpro520, CC BY 4.0 (sketchfab.com/tonielpro520; значки убраны)',
  }),
  priora: car({
    plates: { front: [0, 0.397, 2.12], rear: [0, 0.709, -2.149] },
    defaultPaint: 'Белый',
    engine: { type: 'i4', idle: 820, red: 6600, rough: 0.35, res: 190, lp: 1500, vol: 0.9 },
    name: 'Приора', drive: 'FWD', mass: 1200, a: 1.25, b: 1.25, track: 1.35, hcg: 0.52,
    wheelR: 0.295, power: 78000, peakForce: 6200, vmax: 48, brake: 11000, mu: 1.0,
    kF: 20000, kR: 18000, cF: 2100, cR: 1900, arbF: 14500, arbR: 10500,   // колея уже (1.35) — стабилизаторы жёстче
    length: 4.34, width: 1.72, height: 1.37, color: 0xb9bdc4, hopSpeed: 2.5,
    model: 'assets/cars/priora.glb',
    strobes: [[0.2, 0.6, 2.018, 0, 0, 1], [-0.2, 0.6, 2.017, 0, 0, 1], [0.32, 0.36, 2.089, 0, 0, 1], [-0.32, 0.36, 2.089, 0, 0, 1]],
    credit: '«Lada Priora concept» — LanosBeamng, CC BY 4.0 (упрощена)',
  }),
  vaz2107: car({
    plates: { front: [0, 0.413, 1.837], rear: [0, 0.68, -2.243] },
    engine: { type: 'i4', idle: 850, red: 5800, rough: 0.6, res: 150, lp: 1100, vol: 1 },
    // размеры сняты с 3D-модели (колёсная база 2.42 м — как у настоящей 2107)
    name: 'Семёрка', drive: 'RWD', mass: 1050, a: 1.21, b: 1.21, track: 1.44, hcg: 0.5,
    wheelR: 0.31, power: 55000, peakForce: 5200, vmax: 40, brake: 9500, mu: 0.95,
    kF: 17000, kR: 16000, cF: 1700, cR: 1600, arbF: 8000, arbR: 6000,
    length: 4.16, width: 1.70, height: 1.48, color: 0x6d1220, hopSpeed: 2.6,
    model: 'assets/cars/vaz2107.glb',
    strobes: [[0.2, 0.73, 1.766, 0.0, 0.0, 1.0], [-0.2, 0.73, 1.766, 0.0, 0.0, 1.0], [0.2, 0.62, 1.742, 0.0, 0.0, 1.0], [-0.2, 0.62, 1.742, 0.0, 0.0, 1.0]],
    paint: [0.5, 0.28, 0.235],
    credit: '«Old Car - VAZ 2107» — Arkady Gribachev, CC BY 4.0',
  }),
  volga: car({
    plates: { front: [0, 0.386, 2.422], rear: [0, 0.725, -2.367] },
    defaultPaint: 'Чёрный',
    engine: { type: 'i4', idle: 780, red: 5600, rough: 0.4, res: 135, lp: 1000, vol: 1 },
    name: 'Волга 3110', drive: 'RWD', mass: 1400, a: 1.504, b: 1.252, track: 1.539, hcg: 0.55,
    wheelR: 0.327, power: 75000, peakForce: 6000, vmax: 46, brake: 12000, mu: 0.95,
    kF: 21000, kR: 20000, cF: 2000, cR: 1900, arbF: 11000, arbR: 8000,
    length: 4.84, width: 1.82, height: 1.47, color: 0x08090b, hopSpeed: 2.4,
    model: 'assets/cars/volga.glb',
    strobes: [[0.22, 0.71, 2.315, 0.0, 0.0, 1.0], [-0.22, 0.71, 2.315, 0.0, 0.0, 1.0], [0.22, 0.6, 2.338, 0.0, 0.0, 1.0], [-0.22, 0.6, 2.338, 0.0, 0.0, 1.0]],
    credit: '«Volga Gaz 3110 LOW POLY» — Royd45, CC BY 4.0',
  }),
  s63: car({
    plates: { front: [0, 0.444, 2.463], rear: [0, 0.644, -2.581] },
    defaultPaint: 'Чёрный',
    engine: { type: 'v8', idle: 650, red: 6500, rough: 0.5, res: 115, lp: 1050, vol: 1.3, pops: true, turbo: true },
    exhaust: [[0.62, 0.37, -2.44, 0, 0, -1], [0.49, 0.37, -2.47, 0, 0, -1], [-0.49, 0.37, -2.47, 0, 0, -1], [-0.62, 0.37, -2.44, 0, 0, -1]],
    name: 'S63 AMG', drive: 'RWD', mass: 2000, a: 1.496, b: 1.447, track: 1.60, hcg: 0.52,
    wheelR: 0.372, power: 300000, peakForce: 13000, vmax: 70, brake: 22000, mu: 1.12,
    kF: 34000, kR: 33000, cF: 3300, cR: 3200, arbF: 30000, arbR: 24000,
    length: 5.04, width: 1.92, height: 1.42, color: 0x08090b, hopSpeed: 2.1,
    model: 'assets/cars/s63.glb',
    strobes: [[0.22, 0.63, 2.392, 0.0, 0.0, 1.0], [-0.22, 0.63, 2.392, 0.0, 0.0, 1.0], [0.45, 0.38, 2.302, 0.0, 0.0, 1.0], [-0.45, 0.38, 2.302, 0.0, 0.0, 1.0]],
    credit: '«2014 Mercedes-Benz S63 AMG» — ActsOfDoge, лицензия Sketchfab Standard',
  }),
  camry70: car({
    plates: { front: [0, 0.52, 2.396], rear: [0, 0.785, -2.405] },
    defaultPaint: 'Чёрный',
    engine: { type: 'v6', idle: 650, red: 6600, rough: 0.15, res: 165, lp: 1400, vol: 0.9 },
    name: 'Камри 70', drive: 'FWD', mass: 1550, a: 1.415, b: 1.415, track: 1.56, hcg: 0.55,
    wheelR: 0.331, power: 180000, peakForce: 9500, vmax: 62, brake: 16000, mu: 1.05,
    length: 4.88, width: 1.84, height: 1.44, color: 0x08090b,
    model: 'assets/cars/camry70.glb',
    strobes: [[0.25,0.668,2.287,0.1,0,0.995],[-0.25,0.668,2.287,-0.1,0,0.995],[0.41,0.703,2.213,0.42,0,0.91],[-0.41,0.703,2.211,-0.42,0,0.91],[0.34,0.345,2.339,0,0,1],[-0.34,0.345,2.335,0,0,1]],
    credit: '«2022 Toyota Camry (XV70) Hybrid» — Ddiaz Design, CC BY-NC-SA 4.0 (только некоммерческое использование)',
    nonCommercial: true,   // в платной сборке машина скрывается
  }),
  niva: car({
    plates: { front: [0, 0.493, 1.848], rear: [0, 0.875, -1.877] },
    defaultPaint: 'Белый',
    engine: { type: 'i4', idle: 850, red: 5400, rough: 0.55, res: 145, lp: 1000, vol: 1 },
    name: 'Нива', drive: 'AWD', mass: 1210, a: 1.151, b: 1.151, track: 1.425, hcg: 0.65,
    wheelR: 0.347, power: 59000, peakForce: 5600, vmax: 38, brake: 10500, mu: 0.95,
    kF: 22000, kR: 21000, cF: 2200, cR: 2100, arbF: 12000, arbR: 9000,
    length: 3.80, width: 1.68, height: 1.70, color: 0x2a3a1a, hopSpeed: 2.5,
    model: 'assets/cars/niva.glb',
    strobes: [[0.2, 0.74, 1.665, 0.0, 0.0, 1.0], [-0.2, 0.74, 1.695, 0.0, 0.0, 1.0], [0.2, 0.64, 1.692, 0.0, 0.0, 1.0], [-0.2, 0.64, 1.692, 0.0, 0.0, 1.0]],
    credit: '«Lada Niva» — Nieve5677, CC BY 4.0 (упрощена)',
  }),
  prado: car({
    plates: { front: [0, 0.682, 2.353], rear: [0, 1.0, -2.355] },
    defaultPaint: 'Чёрный',
    engine: { type: 'v6', idle: 650, red: 5800, rough: 0.25, res: 125, lp: 1000, vol: 1.05 },
    name: 'Прадо', drive: 'AWD', mass: 2400, a: 1.39, b: 1.39, track: 1.58, hcg: 0.8,
    wheelR: 0.389, power: 200000, peakForce: 12000, vmax: 52, brake: 22000, mu: 1.0,
    kF: 40000, kR: 40000, cF: 4300, cR: 4300, arbF: 40000, arbR: 32000,
    length: 4.85, width: 1.90, height: 1.89, color: 0x08090b, hopSpeed: 2.0,
    model: 'assets/cars/prado.glb',
    strobes: [[0.26, 0.86, 2.298, 0.0, 0.0, 1.0], [-0.26, 0.86, 2.295, 0.0, 0.0, 1.0], [0.33, 0.52, 2.311, 0.0, 0.0, 1.0], [-0.33, 0.52, 2.311, 0.0, 0.0, 1.0]],
    credit: '«Toyota Land Cruiser» — Nieve5677, CC BY 4.0 (упрощена)',
  }),
  bumer: car({
    plates: { front: [0, 0.375, 2.393], rear: [0, 0.663, -2.372] },
    defaultPaint: 'Чёрный',
    engine: { type: 'v8', idle: 700, red: 6800, rough: 0.45, res: 125, lp: 1200, vol: 1.2, pops: true },
    name: 'Бумер', drive: 'RWD', mass: 1500, a: 1.496, b: 1.351, power: 190000,
    peakForce: 10500, vmax: 65, brake: 16500, mu: 1.12,
    kF: 28000, kR: 28000, arbF: 21000, arbR: 17000,
    length: 4.85, width: 1.86, height: 1.4, color: 0x0b0c10,
    track: 1.548, wheelR: 0.342,
    model: 'assets/cars/bumer.glb',
    strobes: [[0.2, 0.5, 2.299, 0, 0, 1], [-0.2, 0.5, 2.299, 0, 0, 1], [0.3, 0.3, 2.324, 0, 0, 1], [-0.3, 0.3, 2.324, 0, 0, 1]],
    exhaust: [[0.55, 0.21, -2.38, 0, 0, -1], [-0.55, 0.21, -2.38, 0, 0, -1]],
    credit: '«Bmw E38» — Ruletă (romanian_guy_0069), CC BY 4.0 (упрощена)',
  }),
  changan: car({
    dance: true,   // «танцы» на подвеске (как у Майбаха/G-класса)
    plates: { front: [0, 0.58, 2.428], rear: [0, 0.95, -2.349] },
    defaultPaint: 'Белый',
    engine: { type: 'i4', idle: 750, red: 6300, rough: 0.18, res: 150, lp: 1250, vol: 1, turbo: true },
    name: 'Changan UNI-K', drive: 'FWD', mass: 1750, a: 1.442, b: 1.442, track: 1.63, hcg: 0.62,
    wheelR: 0.386, power: 171000, peakForce: 10000, vmax: 57, brake: 17000, mu: 1.03,
    kF: 28000, kR: 26000, cF: 3000, cR: 2800, arbF: 21000, arbR: 16000,
    length: 4.85, width: 1.89, height: 1.71, color: 0xe8e8e8, hopSpeed: 2.8,
    model: 'assets/cars/changan.glb',
    strobes: [[0.28, 0.7, 2.379, 0, 0, 1], [-0.28, 0.7, 2.379, 0, 0, 1], [0.3, 0.47, 2.394, 0, 0, 1], [-0.3, 0.47, 2.383, 0, 0, 1]],
    credit: '«Changan UNI-K (2021)» — geyges, лицензия Sketchfab Standard (упрощена)',
  }),
  skoda_dps: car({
    plates: { front: [0, 0.45, 2.215], rear: [0, 0.8, -2.372] },
    dps: true,             // ливрея ДПС + мигалка на крыше (мигает вместе с аварийкой / СГУ)
    nonCommercial: true,   // CC BY-NC — в платной сборке скрывается
    defaultPaint: 'Белый',
    engine: { type: 'i4', idle: 760, red: 6300, rough: 0.16, res: 150, lp: 1300, vol: 1, turbo: true },
    name: 'Шкода Октавия ДПС', drive: 'FWD', mass: 1350, a: 1.338, b: 1.338, track: 1.512, hcg: 0.52,
    wheelR: 0.312, power: 132000, peakForce: 8500, vmax: 63, brake: 15000, mu: 1.02,
    kF: 26000, kR: 24000, cF: 2700, cR: 2500, arbF: 19000, arbR: 14000,
    length: 4.66, width: 1.82, height: 1.47, color: 0xf2f2f0, hopSpeed: 2.6,
    model: 'assets/cars/skoda_dps.glb',
    strobes: [[0.52, 0.68, 2.045, 0, 0, 1], [-0.52, 0.68, 2.045, 0, 0, 1], [0.58, 0.34, 2.055, 0, 0, 1], [-0.58, 0.34, 2.055, 0, 0, 1]],
    credit: '«2014 Skoda Octavia» — BloxBloger, CC BY-NC 4.0 (упрощена); мигалка «Police siren» — Epicplayz, CC BY 4.0',
  }),
};

export const CAR_ORDER = ['vaz2107', 'niva', 'camry70', 's63', 'prado', 'priora', 'gelik', 'rangerover', 'bumer', 'changan', 'skoda_dps'];

// Цвета кузова (множитель к серой текстуре краски; для машин-заготовок — сам цвет)
export const PAINTS = [
  ['Родной', null], ['Вишня', [0.55, 0.05, 0.06]], ['Белый', [0.95, 0.95, 0.93]], ['Чёрный', [0.035, 0.035, 0.04]],
  ['Мокрый асфальт', [0.2, 0.22, 0.24]], ['Баклажан', [0.22, 0.06, 0.2]], ['Серебро', [0.62, 0.64, 0.67]],
  ['Синий', [0.1, 0.25, 0.7]], ['Зелёный', [0.12, 0.32, 0.14]], ['Золото', [0.75, 0.55, 0.22]],
];

// Параметры, которые игрок меняет в тюнинге.
export const DEFAULT_TUNE = {
  rideHeight: 0,   // -1 (лежит) .. +1 (поднят)
  rideF: 0, rideR: 0,   // отдельно перед / зад, -1..1 (добавляется к общей высоте)
  springF: 1, springR: 1,
  damper: 1,
  arb: 1,          // стабилизаторы
  gripF: 1, gripR: 1,
  assist: 0.6,     // авто-контрруление
  gripAssist: 1,   // «цепкий» поворот без ручника (0 = чистая физика, занос от любого резкого руля)
  power: 1,
  hbMu: 0.7,       // сила блокировки задних колёс ручником
  lock: 1,         // выворот колёс (1 = заводской ~36°)
  drive: null,     // null = как у машины, иначе 'FWD' | 'RWD' | 'AWD'
};

export const PRESETS = {
  'Сток': {},
  'Дрифт': { rideHeight: -0.3, springF: 1.15, springR: 1.0, damper: 1.1, arb: 1.2, gripF: 1.05, gripR: 0.92, assist: 0.7, gripAssist: 0.4, power: 1.25, lock: 1.5, drive: 'RWD' },
  'Лоурайдер': { rideHeight: -1, springF: 0.75, springR: 0.7, damper: 0.8, arb: 0.7, gripF: 0.95, gripR: 0.9, assist: 0.5 },
  'Поднят': { rideHeight: 1, springF: 0.8, springR: 0.8, arb: 0.8, gripF: 0.95, gripR: 0.95 },
};

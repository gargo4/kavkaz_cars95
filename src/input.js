// Ввод: клавиатура + экранные кнопки (data-act="...").
// Удержание: left right gas brake hb rideUp rideDown
// Разовые нажатия: hazard hop reset panel (приходят как 'act:<имя>')

const HOLD = new Set(['left', 'right', 'gas', 'brake', 'hb', 'rideUp', 'rideDown']);
const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

export class Input {
  constructor() {
    this.down = new Set();
    this.once = new Set();
    this.act = new Set();

    addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT') return;
      if (BLOCK.has(e.code)) e.preventDefault();
      if (!e.repeat) this.once.add(e.code);
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => { this.down.clear(); this.act.clear(); });

    document.querySelectorAll('[data-act]').forEach((el) => {
      const name = el.dataset.act;
      const press = (e) => {
        e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch (_) { /* не критично */ }
        if (HOLD.has(name)) this.act.add(name); else this.once.add('act:' + name);
        el.classList.add('on');
      };
      const release = () => { this.act.delete(name); el.classList.remove('on'); };
      el.addEventListener('pointerdown', press);
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  // разовое событие: вернёт true один раз
  take(code) { return this.once.delete(code); }

  get() {
    const k = this.down, a = this.act;
    const up = k.has('KeyW') || k.has('ArrowUp') || a.has('gas');
    const dn = k.has('KeyS') || k.has('ArrowDown') || a.has('brake');
    const l = k.has('KeyA') || k.has('ArrowLeft') || a.has('left');
    const r = k.has('KeyD') || k.has('ArrowRight') || a.has('right');
    return {
      throttle: (up ? 1 : 0) - (dn ? 1 : 0),
      steer: (l ? 1 : 0) - (r ? 1 : 0),   // + = влево
      handbrake: k.has('Space') || a.has('hb') ? 1 : 0,
      rideUp: k.has('KeyE') || a.has('rideUp'),
      rideDown: k.has('KeyQ') || a.has('rideDown'),
    };
  }
}

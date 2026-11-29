// ===================================================== Музыка
// Фоновый трек в лобби: идёт через тот же звуковой движок (WebAudio), поэтому громкость работает и на iPhone
// (у обычного <audio> на iOS громкость из кода не меняется). В заезде плавно уходит, в гараже возвращается.
// Трек сторонний (без лицензии на продажу) — в платной сборке (--paid) не подключается.
const MUSIC_LICENSED = false;
const IS_ARTIFACT = false;   // в копии на claude.ai — true (там чужую музыку не выкладываем)
const LOBBY_MUSIC = (PAID_BUILD && !MUSIC_LICENSED) ? null : 'assets/music/lobby.mp4';
// трек кортежа по умолчанию (Макка Межиева — без лицензии: только в бесплатной сборке, «для своих»)
const CORTEGE_DEFAULT = (PAID_BUILD && !MUSIC_LICENSED) ? null : 'assets/music/cortege.mp3';
// гудки кортежа — запись «множество сигналов» (Bruni AFX, bruniafx.ru), там же: только бесплатная сборка
const CORTEGE_HORNS = (PAID_BUILD && !MUSIC_LICENSED) ? null : 'assets/music/cortege_horns.mp3';

class Music {
  constructor(url) { this.url = url; this.vol = 0.5; this.on = false; this.el = null; this.g = null; this.want = 0; }
  // вызывать из жеста пользователя (нажатие) — иначе телефон не даст включить
  start(ctx) {
    if (!this.url || !ctx) return;
    if (!this.el) {
      const el = this.el = new Audio(); el.src = this.url; el.loop = true; el.preload = 'auto'; el.crossOrigin = 'anonymous';
      el.setAttribute('playsinline', ''); el.volume = 1;
      try {
        const src = ctx.createMediaElementSource(el); this.g = ctx.createGain(); this.g.gain.value = 0;
        src.connect(this.g); this.g.connect(ctx.destination);
      } catch (_) { this.g = null; }
      this.ctx = ctx; this.cur = 0;
      this.apply(1.5);                                        // плавное появление
    }
    if (this.want > 0 && this.el.paused) { const p = this.el.play(); if (p && p.catch) p.catch(() => { /* повторим на следующем нажатии */ }); }
  }
  // 0..1 — насколько музыка должна звучать сейчас (лобби 1, заезд 0)
  setLevel(level) {
    this.want = level;
    if (!this.el) return;
    if (level > 0 && this.el.paused) { const p = this.el.play(); if (p && p.catch) p.catch(() => {}); }
    this.apply(level > this.cur ? 1.2 : 0.6);
  }
  apply(tc = 0.3) {
    if (!this.el) return;
    const v = this.want * this.vol * 0.55;
    this.cur = this.want;
    if (this.g) this.g.gain.setTargetAtTime(v, this.ctx.currentTime, tc);
    else this.el.volume = Math.min(1, v);
    clearTimeout(this._pt);
    if (this.want === 0) this._pt = setTimeout(() => { if (this.want === 0 && this.el) this.el.pause(); }, 3000);
  }
}

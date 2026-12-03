// ===================================================== ДВИЖОК: загрузка по шагам, прогрев, замер фризов, авто-плавность
// Сборщики карт — генераторы (function*): после каждого куска работы они делают `yield`, и мы можем
// строить карту кусочками по ~8 мс между кадрами, не замораживая телефон. Синхронно — runSync.
const ENGINE = (() => {
  const now = () => performance.now();
  const nextTick = () => new Promise((r) => { if (document.hidden || typeof requestAnimationFrame !== 'function') setTimeout(r, 0); else requestAnimationFrame(() => r()); });
  // синхронно до конца (старые места вызова, тесты)
  const runSync = (g) => { if (!g || typeof g.next !== 'function') return g; let r; do r = g.next(); while (!r.done); return r.value; };
  // по кусочкам: budget мс на кадр, onStep(шаги) — для полосы загрузки
  async function runSliced(g, budget = 8, onStep) {
    if (!g || typeof g.next !== 'function') return g;
    let r, steps = 0;
    for (;;) {
      const t0 = now(); let k = 0;
      do { r = g.next(); steps++; } while (!r.done && ((++k & 15) !== 0 || now() - t0 < budget));
      if (r.done) return r.value;
      if (onStep) onStep(steps);
      await nextTick();
    }
  }
  // сколько шагов было в прошлый раз (для честных процентов)
  const stepsKey = (id) => 'eng_steps_' + id;
  const lastSteps = (id, def) => { try { return +localStorage.getItem(stepsKey(id)) || def; } catch (_) { return def; } };
  const saveSteps = (id, n) => { try { localStorage.setItem(stepsKey(id), String(n)); } catch (_) { /* ок */ } };

  // ---------- прогрев: шейдеры и текстуры заранее, чтобы первый взгляд не рвал ----------
  const TEX_KEYS = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'aoMap', 'bumpMap', 'envMap', 'lightMap'];
  function uploadTextures(renderer, root) {
    if (typeof renderer.initTexture !== 'function') return 0;
    const seen = new Set(); let n = 0;
    root.traverse((o) => { if (!o.material) return; for (const m of [].concat(o.material)) for (const k of TEX_KEYS) { const t = m[k]; if (t && t.isTexture && !seen.has(t)) { seen.add(t); try { renderer.initTexture(t); n++; } catch (_) { /* ок */ } } } });
    return n;
  }
  // рендер по сторонам света (тени, буферы геометрии, текстуры, что не поймал compile)
  async function warm(renderer, scene, camera, at, opts = {}) {
    const t0 = now();
    try { renderer.compile(scene, camera); } catch (_) { /* ок */ }
    await nextTick();
    uploadTextures(renderer, scene);
    await nextTick();
    if (at) {
      const p = camera.position.clone(), q = camera.quaternion.clone();
      const dirs = opts.dirs || 4;
      for (let i = 0; i < dirs; i++) {
        const a = (at[2] || 0) + i / dirs * Math.PI * 2;
        camera.position.set(at[0] - Math.sin(a) * 8, 3, at[1] - Math.cos(a) * 8); camera.lookAt(at[0] + Math.sin(a) * 20, 1.5, at[1] + Math.cos(a) * 20); camera.updateMatrixWorld();
        if (opts.before) opts.before(camera);
        try { renderer.render(scene, camera); } catch (_) { /* ок */ }
        if (opts.onStep) opts.onStep(i + 1, dirs);
        await nextTick();
      }
      camera.position.copy(p); camera.quaternion.copy(q);
    }
    PERF.note('прогрев ' + Math.round(now() - t0) + ' мс');
  }

  // ---------- замер фризов ----------
  const PERF = {
    on: false, el: null, spikes: [], marks: [], fps: 0, worst: 0, _f: 0, _t: 0, _info: null, log: [],
    mark(label) { this.marks.push(label); },       // «в этом кадре было: …»
    note(s) { this.log.push(s); if (this.log.length > 6) this.log.shift(); },
    setOn(v) {
      this.on = v;
      if (v && !this.el) {
        const d = document.createElement('div'); d.id = 'perfHud';
        d.style.cssText = 'position:fixed;left:6px;top:env(safe-area-inset-top,6px);margin-top:4px;z-index:9999;font:11px/1.3 monospace;color:#fff;background:rgba(0,0,0,.62);padding:5px 7px;border-radius:8px;pointer-events:none;white-space:pre;max-width:62vw';
        document.body.appendChild(d); this.el = d;
      }
      if (this.el) this.el.style.display = v ? '' : 'none';
    },
    // вызывать в начале и в конце кадра
    begin(renderer) { if (!this.on) return; const i = renderer.info; this._info = [i.programs ? i.programs.length : 0, i.memory.textures, i.memory.geometries]; this._fs = now(); },
    end(renderer, dtMs) {
      this._f++; const t = now();
      if (t - this._t > 1000) { this.fps = Math.round(this._f * 1000 / (t - this._t)); this._f = 0; this._t = t; this.render(renderer); this.worst = 0; }
      if (!this.on || !this._info) { this.marks.length = 0; return; }
      const i = renderer.info, work = t - this._fs;
      const why = this.marks.slice();
      const dp = (i.programs ? i.programs.length : 0) - this._info[0], dtx = i.memory.textures - this._info[1], dg = i.memory.geometries - this._info[2];
      if (dp > 0) why.push('шейдер ×' + dp); if (dtx > 0) why.push('текстура ×' + dtx); if (dg > 20) why.push('геометрия ×' + dg);
      if (dtMs > this.worst) this.worst = dtMs;
      if (dtMs > 50) {
        if (!why.length) why.push(work > 40 ? 'код/рендер ' + Math.round(work) + ' мс' : 'сборка мусора/система');
        this.spikes.unshift(Math.round(dtMs) + ' мс — ' + why.join(', ')); if (this.spikes.length > 7) this.spikes.pop();
      }
      this.marks.length = 0;
    },
    render(renderer) {
      if (!this.on || !this.el) return;
      const i = renderer.info;
      this.el.textContent = 'FPS ' + this.fps + '   худший кадр ' + Math.round(this.worst) + ' мс\n' +
        'вызовов ' + i.render.calls + '  треуг. ' + Math.round(i.render.triangles / 1000) + 'k  шейдеров ' + (i.programs ? i.programs.length : '?') + '  текстур ' + i.memory.textures +
        (AUTO.k < 1 ? '\nавто-плавность: резкость ' + Math.round(AUTO.k * 100) + '%' : '') +
        (this.spikes.length ? '\n— фризы (>50 мс):\n' + this.spikes.join('\n') : '\nфризов нет') +
        (this.log.length ? '\n— ' + this.log.join('\n— ') : '');
    },
  };

  // ---------- авто-плавность: при просадках временно снижаем резкость (pixel ratio), потом возвращаем ----------
  const AUTO = {
    on: true, k: 1, min: 0.6, ema: 16.7, t: 0, target: 16.7,
    // dtMs — длительность кадра, apply(k) — применить множитель резкости
    tick(dtMs, apply) {
      if (!this.on) { if (this.k !== 1) { this.k = 1; apply(1); } return; }
      if (dtMs > 200) return;                          // разовый фриз — не повод мылить картинку
      this.ema += (dtMs - this.ema) * 0.05; this.t += dtMs;
      if (this.t < 2000) return; this.t = 0;
      if (this.ema > this.target * 1.3 && this.k > this.min) { this.k = Math.max(this.min, +(this.k - 0.1).toFixed(2)); apply(this.k); }
      else if (this.ema < this.target * 1.08 && this.k < 1) { this.k = Math.min(1, +(this.k + 0.05).toFixed(2)); apply(this.k); }
    },
  };
  return { runSync, runSliced, lastSteps, saveSteps, warm, uploadTextures, PERF, AUTO, nextTick };
})();

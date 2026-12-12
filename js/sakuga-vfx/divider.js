// Procedural Dry-Brush Ink Divider (<manga-divider>), ported from TAZAQ/manga-ui (MIT).
// Generates a deterministic seeded ink brush stroke SVG and sweeps it out on scroll via IntersectionObserver.
(() => {
  'use strict';
  if (customElements.get('manga-divider')) return;

  const LEN = 400;
  const LEAD = 44;
  const THICK = 9;
  const ROUGH = 1.2;
  const DRY = 0.15;

  function rng(seed) {
    let s = seed >>> 0;
    return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  }

  function noise(seed, n) {
    const r = rng(seed);
    const v = Array.from({ length: n + 2 }, () => r() * 2 - 1);
    return (x) => {
      const f = Math.min(Math.max(x, 0), 1) * n;
      const i = Math.floor(f);
      const t = f - i;
      const s = t * t * (3 - 2 * t);
      return (v[i] ?? 0) * (1 - s) + (v[i + 1] ?? 0) * s;
    };
  }

  const smooth = (a, b, x) => {
    const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
    return t * t * (3 - 2 * t);
  };

  function seedOf(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
    return h >>> 0;
  }

  function stroke(seed, len = LEN, flat = false) {
    const k = (n) => Math.max(2, Math.round((n * len) / LEN));
    const h = Math.ceil(THICK + 10);
    const [n1, n2, n3, n4] = [
      noise(seed, k(18)),
      noise(seed + 3, k(150)),
      noise(seed + 1, k(18)),
      noise(seed + 4, k(150)),
    ];
    const wob = noise(seed + 2, k(3));
    const amp = ROUGH * (THICK * 0.1 + 0.5);
    const head = Math.min(0.08, (THICK * 0.9) / len);
    const edge = [];
    for (let x = 0; x <= len; x += 2) {
      const t = x / len;
      const cap = flat || t >= head ? 1 : Math.sqrt(1 - (1 - t / head) ** 2);
      const taper = (0.33 + 0.67 * (1 - t) ** 2.5) * (1 - smooth(0.97, 1, t));
      const w = flat
        ? THICK * 0.55 * smooth(0, 0.015, t) * (1 - smooth(0.985, 1, t))
        : THICK * cap * taper;
      const mid = h / 2 + wob(t) * 1.2;
      const grain = amp * (flat ? 1 : taper);
      edge.push({
        x,
        t,
        y0: mid - w / 2 + (n1(t) * 0.6 + n2(t) * 0.5) * grain,
        y1: mid + w / 2 + (n3(t) * 0.6 + n4(t) * 0.5) * grain,
      });
    }

    const f = (n) => n.toFixed(1);
    const bands = Math.max(3, Math.round(THICK / 1.3));
    let d = '';
    for (let j = 0; j < bands; j++) {
      const gap = noise(seed + 10 + j, k(55));
      const outer = j === 0 || j === bands - 1 ? 1.3 : 0.75 + 0.4 * rng(seed + 50 + j)();
      const y = (e, q) => e.y0 + (e.y1 - e.y0) * q;
      let run = [];
      const flush = () => {
        const x0 = run[0]?.x ?? 0;
        const x1 = run[run.length - 1]?.x ?? 0;
        if (run.length > 2) {
          const s = (x) => Math.min(1, x0 === 0 ? 1 : (x - x0) / 7, (x1 - x) / 9 + (x1 >= len ? 1 : 0));
          const half = (e) => ((y(e, (j + 1) / bands) - y(e, j / bands)) / 2 + 0.2) * s(e.x);
          const mid = (e) => y(e, (j + 0.5) / bands);
          const up = run.map((e) => `${f(e.x)} ${f(mid(e) - half(e))}`);
          const down = run.slice().reverse().map((e) => `${f(e.x)} ${f(mid(e) + half(e))}`);
          d += `M${up.join(' L')} L${down.join(' L')}Z`;
        }
        run = [];
      };
      for (const e of edge) {
        const dryness = DRY * outer * (0.12 + 0.88 * smooth(0.2, 1, e.t));
        if (e.t < head * 2 || gap(e.t) > dryness * 2 - 1) run.push(e);
        else flush();
      }
      flush();
    }
    return { h, d };
  }

  let uidCounter = 0;
  const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const easeOut = (t) => 1 - (1 - t) ** 3;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  class MangaDivider extends HTMLElement {
    static observedAttributes = ['label', 'align', 'seed'];

    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._uid = ++uidCounter;
      this._raf = 0;
      this._obs = null;
      this._played = false;
    }

    connectedCallback() {
      this._render();
      if (reduceMotion() || typeof IntersectionObserver === 'undefined') {
        this._setState(1, 1, true);
        return;
      }
      this._setState(0, 1.35, false);
      this._obs = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting) || this._played) return;
          this._played = true;
          this._obs?.disconnect();
          this.play();
        },
        { threshold: 0.08 }
      );
      this._obs.observe(this);
    }

    disconnectedCallback() {
      this._obs?.disconnect();
      if (this._raf) cancelAnimationFrame(this._raf);
    }

    attributeChangedCallback() {
      if (this.isConnected) {
        this._played = false;
        this._render();
        this._setState(1, 1, true);
      }
    }

    _setState(draw, stamp, inked) {
      const wrap = this.shadowRoot.querySelector('.m-divider');
      const lbl = this.shadowRoot.querySelector('.label');
      if (wrap) {
        wrap.style.setProperty('--draw', String(draw));
        wrap.style.setProperty('--stamp', String(stamp));
      }
      if (lbl) lbl.classList.toggle('inked', !!inked);
    }

    play() {
      if (this._raf) cancelAnimationFrame(this._raf);
      const hasLabel = !!(this.getAttribute('label') || '').trim();
      let age = 0;
      let x = 1.35;
      let v = 0;
      const k = 520;
      const d = 15;
      let last = performance.now();
      this._setState(0, x, true);

      const step = (now) => {
        const dt = Math.min(0.034, Math.max(0.001, (now - last) / 1000));
        last = now;
        age += dt;
        // Spring step for stamp
        for (let n = Math.ceil(dt / 0.008), h = dt / n; n--;) {
          v += (-k * (x - 1) - d * v) * h;
          x += v * h;
        }
        const t = clamp((age - (hasLabel ? 0.14 : 0)) / 0.45);
        const draw = easeOut(t);
        this._setState(draw, x, true);
        const settled = Math.abs(x - 1) < 0.002 && Math.abs(v) < 0.02;
        if (!settled || t < 1) {
          this._raf = requestAnimationFrame(step);
        } else {
          this._setState(1, 1, true);
          this._raf = 0;
        }
      };
      this._raf = requestAnimationFrame(step);
    }

    _render() {
      const label = (this.getAttribute('label') || '').trim();
      const align = this.getAttribute('align') || 'center';
      const seedStr = this.getAttribute('seed') || `${location.pathname}:${this._uid}:${label}`;
      const seed = seedOf(seedStr);

      let before = null;
      let after = null;
      if (!label) {
        after = { mirror: false, lead: false, ...stroke(seed, LEN, true) };
      } else {
        before = { mirror: true, lead: align === 'start', ...stroke(seed + 7919, align === 'start' ? LEAD : LEN, false) };
        after = { mirror: false, lead: align === 'end', ...stroke(seed + 15838, align === 'end' ? LEAD : LEN, false) };
      }

      const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; width: 100%; }
          .m-divider {
            display: flex;
            align-items: center;
            gap: 10px;
            width: 100%;
            min-height: 26px;
            margin-block: 10px;
            color: var(--sk-ink, #1d1a4a);
            --m-divider-ink: var(--sk-divider-ink, var(--sk-ink, #1d1a4a));
          }
          .stroke {
            flex: 1 1 0;
            min-width: 24px;
            overflow: visible;
            fill: var(--m-divider-ink);
            clip-path: inset(-50% calc((1 - var(--draw, 1)) * 100%) -50% 0);
          }
          .mirror { transform: scaleX(-1); }
          .lead { flex: 0 0 44px; }
          .label {
            flex: 0 1 auto;
            min-width: 0;
            padding: 0 4px;
            font: italic 800 16px/1.1 "M Udar", "Avenir Next", "Nunito", -apple-system, "Segoe UI", system-ui, sans-serif;
            letter-spacing: 0.04em;
            text-transform: uppercase;
            text-align: center;
            color: var(--sk-acc, #ff5252);
            opacity: 0;
            transform: scale(var(--stamp, 1));
            white-space: nowrap;
          }
          .label.inked { opacity: 1; }
        </style>
        <div class="m-divider" part="divider" role="separator" aria-orientation="horizontal"${label ? ` aria-label="${esc(label)}"` : ''}>
          ${before ? `<svg class="stroke mirror${before.lead ? ' lead' : ''}" viewBox="0 0 ${before.lead ? LEAD : LEN} ${before.h}" height="${before.h}" preserveAspectRatio="none" aria-hidden="true"><path d="${before.d}"/></svg>` : ''}
          ${label ? `<span class="label" part="label">${esc(label)}</span>` : ''}
          <svg class="stroke${after.lead ? ' lead' : ''}" viewBox="0 0 ${after.lead ? LEAD : LEN} ${after.h}" height="${after.h}" preserveAspectRatio="none" aria-hidden="true"><path d="${after.d}"/></svg>
        </div>
      `;
    }
  }

  customElements.define('manga-divider', MangaDivider);
})();

/* COUNTERSHIFT — board view: a sunny little harbour town in warm evening light, seen at an angle.
 * Each block is a boat (its bow is the direction; its flag carries its colour and symbol), groups are
 * boats tied with rope, targets are glowing dashed berths. Walls are crates on stone, G is a wooden lock
 * barrier, K a brass pressure plate that opens it, R a purple turning tile, S a rope-cutting tile.
 * The town (houses, canal, quay, lighthouse) is painted on a canvas from a seed (the level id); lamps,
 * windows and gulls are DOM so they can react when the puzzle is solved.
 * Owns the DOM of one board and animates it; knows nothing about saving, sounds or menus. */
(function () {
  'use strict';
  const E = window.CS;

  const BOATS = [
    { col: '#E2553B', shape: 'circle' },
    { col: '#2E6FD0', shape: 'square' },
    { col: '#3FA34D', shape: 'diamond' },
    { col: '#F0A92C', shape: 'star' },
    { col: '#9A55C6', shape: 'cross' },
    { col: '#1FA6A0', shape: 'hex' },
  ];
  const SHAPES = {
    circle: '<circle cx="50" cy="50" r="22"/>',
    square: '<rect x="29" y="29" width="42" height="42" rx="5"/>',
    diamond: '<path d="M50 23L77 50 50 77 23 50z"/>',
    star: '<path d="M50 22l8.3 17 18.7 2.6-13.6 13 3.3 18.5L50 64.3 33.3 73.1l3.3-18.5-13.6-13 18.7-2.6z"/>',
    cross: '<path d="M42 24h16v18h18v16H58v18H42V58H24V42h18z"/>',
    hex: '<path d="M50 24l22.5 13v26L50 76 27.5 63V37z"/>',
  };
  // Chapter moods: canal water, basin floor, stone, land, roofs, walls, warm light.
  const PALETTES = [
    { water: '#2a93c4', deep: '#196b9c', slab: '#58a9cf', stone: '#d9d1c4', land: '#dcc39c', roofs: ['#d9643a', '#e07a45', '#c85532', '#e48a4c'], walls: ['#f6e7cf', '#f3d9b4', '#f7e1d2', '#efe3c8', '#e9d7bd'], shutters: ['#3f7fb0', '#4f9a6a', '#2f6f86', '#a05a3c'], light: 'rgba(255,190,110,.20)' },
    { water: '#2f9ba5', deep: '#1c7180', slab: '#5fb6b8', stone: '#dcd5c8', land: '#d6c7a2', roofs: ['#c96a43', '#7d8f9c', '#d9814d', '#b8573a'], walls: ['#f4ead6', '#e9dcc0', '#f2e2c9', '#e6e0cf', '#efd9c0'], shutters: ['#4a8c5c', '#3c7aa8', '#7a5a9a', '#b06a3a'], light: 'rgba(255,205,140,.18)' },
    { water: '#2a7fc4', deep: '#1a5796', slab: '#5a9ad0', stone: '#d6d0c8', land: '#d2bf9e', roofs: ['#cf5f3e', '#b44c34', '#d97a4a', '#9a5a4a'], walls: ['#f3e6d6', '#eed5b8', '#f4dccf', '#e3dccd', '#f2e0c2'], shutters: ['#2f6fa0', '#3f8f6a', '#8a4f7a', '#a86030'], light: 'rgba(255,170,120,.22)' },
    { water: '#3a95b8', deep: '#246c8c', slab: '#68aecb', stone: '#e0d9cc', land: '#e0caa4', roofs: ['#e06e3e', '#d05a38', '#e88f55', '#c4683e'], walls: ['#fbefd9', '#f6dcb8', '#fae6d6', '#f1e6cd', '#f5dcc0'], shutters: ['#3a86b8', '#52a070', '#c0603a', '#5a6fb0'], light: 'rgba(255,200,120,.24)' },
  ];

  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const svg = (inner, cls) => `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true">${inner}</svg>`;
  const easeInOut = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  function shade(hex, t) {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
    const f = v => Math.round(t >= 0 ? v + (255 - v) * t : v * (1 + t));
    return `rgb(${f(c[0])},${f(c[1])},${f(c[2])})`;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function rr(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  const HULL = 'M50 4C70 16 81 36 81 58V77C81 90 68 96 50 96S19 90 19 77V58C19 36 30 16 50 4Z';
  function hullTop(i) {
    return svg(`
      <defs><linearGradient id="hg${i}" x1="0" x2="1"><stop offset="0" class="s-hi"/><stop offset=".5" class="s-col"/><stop offset="1" class="s-lo"/></linearGradient>
        <radialGradient id="dg${i}" cx=".5" cy=".55" r=".6"><stop offset=".55" stop-color="#e6b577"/><stop offset="1" stop-color="#a86f3a"/></radialGradient></defs>
      <g class="oar l"><path class="o-shaft" d="M27 50L4 67"/><ellipse class="o-blade" cx="5" cy="66" rx="7.5" ry="3.4" transform="rotate(-36 5 66)"/></g>
      <g class="oar r"><path class="o-shaft" d="M73 50L96 67"/><ellipse class="o-blade" cx="95" cy="66" rx="7.5" ry="3.4" transform="rotate(36 95 66)"/></g>
      <path class="h-out" fill="url(#hg${i})" d="${HULL}"/>
      <path class="h-stripe" d="M50 11C66 22 74 38 74 58V76C74 86 64 90 50 90S26 86 26 76V58C26 38 34 22 50 11Z"/>
      <path class="h-deck" fill="url(#dg${i})" d="M50 18C62 27 68 41 68 58V75C68 82 61 85 50 85S32 82 32 75V58C32 41 38 27 50 18Z"/>
      <path class="h-plank" d="M44 24V84M56 24V84M33 46H67M32 66H68"/>
      <circle class="h-lock" cx="27" cy="50" r="2.6"/><circle class="h-lock" cx="73" cy="50" r="2.6"/>
      <path class="h-shine" d="M38 22Q50 12 60 20"/>`, 'hull-top');
  }
  const HULL_SIDE = svg(`<path d="${HULL}"/>`, 'hull-side');
  const HULL_SHADOW = svg(`<path d="${HULL}"/>`, 'hull-shadow');
  const ICON_ROT = '<g fill="none" stroke-width="9" stroke-linecap="round"><path d="M27 40A25 25 0 0 1 70 32"/><path d="M73 60A25 25 0 0 1 30 68"/></g><path d="M62 22L82 34 63 46z"/><path d="M38 78L18 66 37 54z"/>';
  const ICON_CUT = '<g fill="none" stroke-width="7" stroke-linecap="round"><circle cx="31" cy="70" r="11"/><circle cx="69" cy="70" r="11"/><path d="M38 61L72 20M62 61L28 20"/></g>';
  const ICON_ANCHOR = '<g fill="none" stroke-width="8" stroke-linecap="round"><circle cx="50" cy="22" r="8"/><path d="M50 30V82M34 42H66M22 58a28 26 0 0 0 56 0"/></g>';
  const GULL = svg(`<ellipse class="g-body" cx="50" cy="60" rx="24" ry="15"/><path class="g-wing" d="M34 56Q52 44 72 58Q56 66 34 56z"/>
      <circle class="g-body" cx="30" cy="44" r="11"/><path class="g-beak" d="M19 44l-11 3 11 3z"/><circle cx="27" cy="42" r="2.4"/>
      <path class="g-tail" d="M72 58l18-4-6 10z"/><path class="g-leg" d="M46 74v12M56 74v12"/>`, 'gull');

  class Board {
    constructor(root, opts) {
      this.opts = opts || {};
      this.root = root;
      root.classList.add('basin');
      root.innerHTML = '';
      this.inner = el('div', 'basin-inner');
      root.appendChild(this.inner);
      this.scene = this.opts.scene || null;
      this.water = this.opts.water && window.CSWater ? new window.CSWater(this.opts.water) : null;
      if (this.scene) { this.lights = el('div', 'town-lights'); this.scene.after(this.lights); }
      this.cell = 48;
      this.uid = (Board.count = (Board.count || 0) + 1);
      this.pal = PALETTES[0];
      this.reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.raf = 0;
      if (this.opts.onTap) {
        let start = null;
        this.inner.addEventListener('pointerdown', e => { const p = e.target.closest('.boat'); start = { x: e.clientX, y: e.clientY, i: p ? +p.dataset.i : -1 }; });
        this.inner.addEventListener('pointerup', e => {
          if (!start || start.i < 0) { start = null; return; }
          const dx = e.clientX - start.x, dy = e.clientY - start.y, i = start.i; start = null;
          if (Math.hypot(dx, dy) < 24 || !this.opts.onSwipe) { this.opts.onTap(i); return; }
          const d = this.s[this.L.n + i], dot = (dx * E.DX[d] + dy * E.DY[d]) / Math.hypot(dx, dy);
          if (Math.abs(dot) < .35) this.opts.onTap(i); else this.opts.onSwipe(i, dot > 0 ? 1 : -1);
        });
      }
    }

    static boatStyle(i) {
      const b = BOATS[i % BOATS.length];
      return `--col:${b.col};--hi:${shade(b.col, 0.32)};--lo:${shade(b.col, -0.38)}`;
    }
    static symbol(i) { return svg(SHAPES[BOATS[i % BOATS.length].shape], 'sym'); }
    static palette(k) { return PALETTES[k % PALETTES.length]; }
    setPalette(k) { this.pal = PALETTES[k % PALETTES.length]; }

    setLevel(lv, L, s) {
      this.lv = lv; this.L = L; this.s = s;
      const n = L.n, w = L.w;
      this.inner.innerHTML = '';
      this.root.classList.remove('solved');
      if (this.lights) this.lights.classList.remove('lit');
      this.layers = {};
      for (const k of ['fittings', 'berths', 'fx', 'ropes', 'boats']) this.inner.appendChild(this.layers[k] = el('div', 'layer ' + k));
      this.gates = []; this.locks = []; this.silts = []; this.switches = []; this.berths = []; this.boats = []; this.vis = []; this.ropes = new Map(); this.treeCache = new Map(); this.dbridges = [];
      lv.grid.forEach((row, y) => [...row].forEach((c, x) => {
        if (c === '.' || c === '#' || c === 'x') return;
        const t = el('div', 'tile');
        t.style.left = `calc(var(--c) * ${x})`; t.style.top = `calc(var(--c) * ${y})`;
        if (c === 'O') { t.classList.add('buoy'); t.innerHTML = '<i class="magnet"></i>'; }
        else if (c === '*') { t.classList.add('mine'); t.innerHTML = '<i class="ball"></i>'; }
        else if (c === 'R') { t.classList.add('whirl'); t.innerHTML = `<i class="pad">${svg(ICON_ROT, 'ico')}</i>`; }
        else if (c === 'S') { t.classList.add('cut'); t.innerHTML = `<i class="pad">${svg(ICON_CUT, 'ico')}</i>`; }
        else if (c === '1' || c === 'Q') { t.classList.add('hi'); if (c === 'Q') { t.classList.add('pump'); t.innerHTML = '<i class="knob">⇅</i>'; } }
        else if (c === 'L' || c === 'H') { t.classList.add('lock'); t.dataset.q = y * w + x; this.locks.push(t); }
        else if (c === 'P') { t.classList.add('pump'); t.innerHTML = '<i class="knob">⇅</i>'; }
        else if (c === 'C') { t.classList.add('silt'); t.dataset.q = y * w + x; t.innerHTML = '<i class="bar"></i>'; this.silts.push(t); }
        else if (c === 'G') { t.classList.add('gate'); t.innerHTML = '<i class="pit"></i><i class="barrier"></i><i class="sig"></i>'; this.gates.push(t); }
        else if (c === 'K') {
          t.classList.add('switch'); t.innerHTML = `<i class="pad"><i class="plate">${svg(ICON_ANCHOR, 'ico')}</i></i>`;
          t.dataset.p = y * w + x; this.switches.push(t);
        }
        this.layers.fittings.appendChild(t);
      }));
      lv.blocks.forEach((b, i) => {
        if (b.f || b.sh) { this.berths.push(null); return; }
        const be = el('div', 'berth', `<i class="frame">${Board.symbol(i)}</i>`);
        be.style.cssText = Board.boatStyle(i) + `;left:calc(var(--c) * ${b.tx});top:calc(var(--c) * ${b.ty})`;
        if (b.l === 2) { // two squares, back from the bow's berth
          const d = E.DIRS.indexOf(b.d), bx = Math.min(b.tx, b.tx - E.DX[d]), by = Math.min(b.ty, b.ty - E.DY[d]);
          be.style.left = `calc(var(--c) * ${bx})`; be.style.top = `calc(var(--c) * ${by})`;
          be.style.width = `calc(var(--c) * ${1 + Math.abs(E.DX[d])})`; be.style.height = `calc(var(--c) * ${1 + Math.abs(E.DY[d])})`;
        }
        this.layers.berths.appendChild(be); this.berths.push(be);
      });
      for (let i = 0; i < n; i++) {
        const p = el('div', 'boat' + (lv.blocks[i].sh ? ' ferry shark' : lv.blocks[i].f ? ' ferry' : ''));
        p.dataset.i = i;
        p.style.cssText = Board.boatStyle(i) + `;--bob:${(-i * 0.71).toFixed(2)}s`;
        p.innerHTML = `<i class="glow"></i><div class="float">
          <div class="hw shadow"><div class="rot">${HULL_SHADOW}</div></div>
          <div class="hw halo"><div class="rot"><i></i></div></div>
          <div class="hw side"><div class="rot">${HULL_SIDE}</div></div>
          <div class="hw top"><div class="rot">${hullTop(this.uid + '-' + i)}</div></div>
          <i class="cargo"></i>
          <div class="mast"><i class="pole"></i><i class="flag">${Board.symbol(i)}</i><i class="lamp"></i></div></div>`;
        const ang = s[n + i] * 90, rots = [...p.querySelectorAll('.rot')];
        const stretch = L.long[i] ? ' scale(1.15, 1.9)' : '';
        for (const r of rots) r.style.transform = `rotate(${ang}deg)${stretch}`;
        this.layers.boats.appendChild(p);
        this.boats.push({ el: p, rots, ang });
        const d0 = s[n + i], x = s[i] % w - (L.long[i] ? E.DX[d0] / 2 : 0), y = ((s[i] / w) | 0) - (L.long[i] ? E.DY[d0] / 2 : 0);
        this.vis.push({ x, y, fx: x, fy: y, tx: x, ty: y, bx: 0, by: 0 });
      }
      this.refresh(false);
      this.place();
    }

    dropIn() {
      if (this.reduce) return;
      this.boats.forEach((p, i) => {
        p.el.style.setProperty('--dd', (i * 90) + 'ms');
        p.el.classList.remove('drop'); void p.el.offsetWidth; p.el.classList.add('drop');
      });
      setTimeout(() => this.boats && this.boats.forEach(p => p.el.classList.remove('drop')), 1100);
    }

    layout(availW, availH) {
      if (!this.L) return;
      const { w, h } = this.L;
      const c = Math.max(22, Math.floor(Math.min(availW / (w + 0.95), availH / (h + 1.3), 100)));
      this.cell = c;
      this.root.style.setProperty('--c', c + 'px');
      this.inner.style.width = w * c + 'px';
      this.inner.style.height = h * c + 'px';
      this.place();
      this.paint();
    }

    // ---------- the painted town ----------
    paint() {
      const cv = this.scene;
      if (!cv || !this.L) return;
      const cr = cv.getBoundingClientRect();
      if (!cr.width || !cr.height) return;
      const br = this.inner.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = cr.width, H = cr.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const c = this.cell, ox = br.left - cr.left, oy = br.top - cr.top;
      const { w, h } = this.L, grid = this.lv.grid, bw = w * c, bh = h * c;
      const P = this.pal, rnd = rng(this.lv.id * 9973 + 17);
      const pick = a => a[Math.floor(rnd() * a.length)];
      const qd = c * 0.46, d = c * 0.17, ch = c * 0.55;           // quay width, block height, outer canal width
      const Q = { x0: ox - qd, y0: oy - qd, x1: ox + bw + qd, y1: oy + bh + qd };
      const R = { x0: Q.x0 - ch, y0: Q.y0 - ch, x1: Q.x1 + ch, y1: Q.y1 + ch * 1.2 };
      const wins = [], lamps = [], perches = [];

      // the canal all around: live water (water.js) shows through, or a painted one without WebGL
      const live = !!(this.water && this.water.ok);
      g.clearRect(0, 0, W, H);
      if (!live) {
        const wg = g.createLinearGradient(0, 0, 0, H);
        wg.addColorStop(0, shade(P.water, 0.05)); wg.addColorStop(1, P.deep);
        g.fillStyle = wg; g.fillRect(0, 0, W, H);
        this.sparkles(g, 0, 0, W, H, (W * H) / (c * c) * 3, rnd);
        for (let i = 0; i < 5; i++) this.fish(g, rnd() * W, Q.y1 + rnd() * (H - Q.y1), c, rnd);
      }

      // land: a raised cobbled bank beyond the canal on every side
      const landTop = P.land, landFace = shade(P.land, -0.3);
      const bank = (x, y, ww, hh, faceDown) => {
        if (ww <= 0 || hh <= 0) return;
        if (faceDown) { g.fillStyle = landFace; g.fillRect(x, y + hh, ww, d * 1.2); g.fillStyle = 'rgba(0,30,50,.25)'; g.fillRect(x, y + hh + d * 1.2, ww, d * .6); }
        g.fillStyle = landTop; g.fillRect(x, y, ww, hh);
        this.cobbles(g, x, y, ww, hh, c, rnd, landTop);
      };
      bank(-c, -c, W + 2 * c, R.y0 + c - d, true);                      // north
      bank(-c, R.y0 - d, R.x0 + c, R.y1 - R.y0 + d, false);            // west
      bank(R.x1, R.y0 - d, W - R.x1 + c, R.y1 - R.y0 + d, false);      // east
      g.fillStyle = landFace; g.fillRect(R.x0 - 2, R.y0 - d, 2, R.y1 - R.y0); g.fillRect(R.x1, R.y0 - d, 2, R.y1 - R.y0);
      bank(-c, R.y1, W + 2 * c, H - R.y1 + c, false);                  // south
      // stone curb along the water
      g.fillStyle = shade(P.stone, -0.05);
      g.fillRect(-c, R.y0 - d - c * .08, W + 2 * c, c * .08);
      g.fillRect(R.x0 - c * .08, R.y0 - d, c * .08, R.y1 - R.y0 + d); g.fillRect(R.x1, R.y0 - d, c * .08, R.y1 - R.y0 + d);
      g.fillRect(-c, R.y1, R.x0 + c, c * .08); g.fillRect(R.x1, R.y1, W - R.x1 + c, c * .08);
      g.fillRect(R.x0, R.y1, R.x1 - R.x0, c * .08);

      // houses: a row along the north bank, rows along the south bank, stacks on the sides
      const houses = [];
      { let x = -rnd() * c; const hh = Math.min(R.y0 - d + c * .2, c * 2.2), y = R.y0 - d - c * .1 - hh;
        if (hh > c * .9) while (x < W) { const hw = c * (1.1 + rnd() * .7); houses.push({ x, y, w: hw - c * .06, h: hh, face: Math.min(hh * .55, c * 1.05) }); x += hw + (rnd() < .25 ? c * .35 : 0); } }
      const side = (x0, x1) => {
        const ww = x1 - x0; if (ww < c * .35) return;
        let y = R.y0 + c * .1;
        while (y < R.y1 - c * .4) { const hh = c * (1.2 + rnd() * .6); houses.push({ x: x0 + c * .06, y, w: ww - c * .12, h: Math.min(hh, R.y1 - y), face: c * .7 }); y += hh + c * .15; }
      };
      side(-c * .2, R.x0 - c * .18); side(R.x1 + c * .18, W + c * .2);
      { let y = R.y1 + c * .3; while (y < H + c) { let x = -rnd() * c; const hh = c * (1.5 + rnd() * .4); while (x < W) { const hw = c * (1.1 + rnd() * .7); if (!(x + hw > R.x1 - c * 1.2 && y < R.y1 + c * 2.6)) houses.push({ x, y, w: hw - c * .06, h: hh, face: c * .8 }); x += hw; } y += hh + c * .45; } }
      for (const hs of houses) { g.fillStyle = 'rgba(40,20,0,.25)'; g.fillRect(hs.x + c * .14, hs.y + c * .16, hs.w, hs.h); }
      for (const hs of houses) this.house(g, hs, c, P, rnd, pick, wins);
      // flowers and pots along the banks
      for (let x = c * .3; x < W; x += c * (0.8 + rnd() * .9)) this.flowers(g, x, R.y0 - d - c * .25, c * .5, rnd);
      for (let y = R.y0 + c * .4; y < R.y1; y += c * (1 + rnd())) { this.flowers(g, R.x0 - c * .3, y, c * .45, rnd); this.flowers(g, R.x1 + c * .3, y + c * .5, c * .45, rnd); }

      // the lighthouse on a rock off the south-east corner
      const lh = { x: Q.x1 + ch * .55, y: Q.y1 + c * .2 };
      if (lh.x < W + c * .2) this.lighthouse(g, lh.x, lh.y, c);

      // quay: chunky stone blocks framing the basin, standing out of the water
      g.fillStyle = 'rgba(0,30,50,.3)'; rr(g, Q.x0 + c * .1, Q.y0 + c * .14, Q.x1 - Q.x0, Q.y1 - Q.y0 + d, c * .2); g.fill();
      g.fillStyle = shade(P.stone, -0.32); rr(g, Q.x0, Q.y0, Q.x1 - Q.x0, Q.y1 - Q.y0 + d, c * .16); g.fill();
      const block = (x, y, bw2, bh2) => {
        g.fillStyle = shade(P.stone, -0.2); rr(g, x, y + d * .55, bw2, bh2, c * .09); g.fill();
        const gr = g.createLinearGradient(0, y, 0, y + bh2); gr.addColorStop(0, shade(P.stone, 0.15)); gr.addColorStop(1, shade(P.stone, -0.04));
        g.fillStyle = gr; rr(g, x, y, bw2, bh2, c * .09); g.fill();
        g.fillStyle = 'rgba(120,100,80,.25)';
        for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + rnd() * bw2, y + rnd() * bh2, c * (.015 + rnd() * .02), 0, 7); g.fill(); }
      };
      const run = (x0, x1, y, bh2) => { let x = x0; while (x < x1 - 1) { const bw2 = Math.min(x1 - x, c * (0.5 + rnd() * .3)); block(x + 1, y, bw2 - 2, bh2); x += bw2; } };
      const col = (x, y0, y1, bw2) => { let y = y0; while (y < y1 - 1) { const bh2 = Math.min(y1 - y, c * (0.5 + rnd() * .3)); block(x, y + 1, bw2, bh2 - 2); y += bh2; } };
      col(Q.x0, Q.y0 + qd - d, Q.y1 - qd, qd - c * .04);
      col(ox + bw + c * .04, Q.y0 + qd - d, Q.y1 - qd, qd - c * .04);
      run(Q.x0, Q.x1, Q.y0 - d, qd - c * .02);
      run(Q.x0, Q.x1, oy + bh + c * .02, qd - c * .04);

      // the basin: slabs under clear shallow water
      g.save(); g.beginPath(); g.rect(ox, oy, bw, bh); g.clip();
      g.clearRect(ox, oy, bw, bh);
      if (!live) g.fillStyle = P.deep, g.fillRect(ox, oy, bw, bh);
      if (!live) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const px = ox + x * c, py = oy + y * c, v = ((x + y) % 2 ? -0.04 : 0.03) + (rnd() - .5) * .05;
        g.fillStyle = shade(P.slab, v - 0.18); rr(g, px + c * .05, py + c * .07, c * .9, c * .9, c * .16); g.fill();
        g.fillStyle = shade(P.slab, v); rr(g, px + c * .05, py + c * .05, c * .9, c * .86, c * .16); g.fill();
        g.fillStyle = 'rgba(255,255,255,.18)'; rr(g, px + c * .1, py + c * .08, c * .8, c * .07, c * .04); g.fill();
      }
      const sh = g.createLinearGradient(0, oy, 0, oy + c * .5);
      sh.addColorStop(0, 'rgba(0,40,70,.45)'); sh.addColorStop(1, 'rgba(0,40,70,0)');
      g.fillStyle = sh; g.fillRect(ox, oy, bw, c * .5);
      if (!live) this.sparkles(g, ox, oy, bw, bh, w * h * 1.5, rnd);
      g.restore();
      // the north quay's face dropping into the basin
      g.fillStyle = shade(P.stone, -0.3); g.fillRect(ox - 1, oy - d, bw + 2, d);
      g.fillStyle = 'rgba(0,0,0,.12)'; for (let x = ox; x < ox + bw; x += c * .6) g.fillRect(x, oy - d, 1.5, d);

      // shore reaching into the basin (a basin that is not a plain rectangle)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (grid[y][x] !== 'x') continue;
        g.fillStyle = shade(P.stone, -0.3); g.fillRect(ox + x * c, oy + y * c, c + .5, c + .5);
        g.fillStyle = shade(P.stone, -0.06); g.fillRect(ox + x * c, oy + y * c - d * .5, c + .5, c + .5);
      }

      // piers: crates and barrels on stone blocks
      const isWall = (x, y) => y >= 0 && y < h && x >= 0 && x < w && grid[y][x] === '#';
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!isWall(x, y)) continue;
        const px = ox + x * c, py = oy + y * c;
        g.fillStyle = 'rgba(0,30,50,.35)'; rr(g, px + c * .14, py + c * .12, c * .9, c * .9, c * .14); g.fill();
        g.fillStyle = shade(P.stone, -0.3); rr(g, px + c * .03, py + c * .1, c * .94, c * .88, c * .14); g.fill();
        g.fillStyle = shade(P.stone, 0.08); rr(g, px + c * .03, py - c * .02, c * .94, c * .86, c * .14); g.fill();
        const r = rnd();
        if (r < 0.6) this.crate(g, px + c * .16, py - c * .1, c * .68, c);
        else if (r < 0.8) { this.barrel(g, px + c * .34, py + c * .3, c); this.barrel(g, px + c * .66, py + c * .36, c); this.barrel(g, px + c * .5, py + c * .1, c); }
        else this.flowers(g, px + c * .5, py + c * .35, c * .7, rnd, true);
      }

      // bollards with rope coils at the corners and along the quay; gulls perch on some
      const posts = [[Q.x0 + qd * .5, Q.y0 - d + qd * .45], [Q.x1 - qd * .5, Q.y0 - d + qd * .45], [Q.x0 + qd * .5, Q.y1 - qd * .5], [Q.x1 - qd * .5, Q.y1 - qd * .5]];
      for (let x = ox + c * 1.5; x < ox + bw - c; x += c * 2) { posts.push([x, Q.y0 - d + qd * .45]); posts.push([x + c, Q.y1 - qd * .5]); }
      for (const [x, y] of posts) this.bollard(g, x, y, c);
      perches.push(posts[1], posts[2 + Math.floor(rnd() * 2)]);
      // lamp posts on the quay sides
      for (let y = oy + c * .8; y < oy + bh - c * .3; y += c * 2) { lamps.push({ x: Q.x0 + qd * .5, y }); lamps.push({ x: Q.x1 - qd * .5, y: y + c }); }
      for (const lp of lamps) this.lampPost(g, lp.x, lp.y, c);

      // warm evening light from the upper left, soft vignette
      const lg = g.createRadialGradient(W * .15, -H * .05, 0, W * .15, -H * .05, Math.max(W, H) * 1.1);
      lg.addColorStop(0, P.light); lg.addColorStop(1, 'rgba(255,190,110,0)');
      g.fillStyle = lg; g.fillRect(0, 0, W, H);
      const vg = g.createRadialGradient(ox + bw / 2, oy + bh / 2, Math.max(bw, bh) * .6, ox + bw / 2, oy + bh / 2, Math.max(W, H) * .85);
      vg.addColorStop(0, 'rgba(40,20,10,0)'); vg.addColorStop(1, 'rgba(40,20,10,.38)');
      g.fillStyle = vg; g.fillRect(0, 0, W, H);

      this.ox = ox; this.oy = oy;
      if (live) this.water.setScene({ cell: c, basin: [ox, oy, bw, bh], quay: [Q.x0, Q.y0 - d, Q.x1 - Q.x0, Q.y1 - Q.y0 + d * 2], pal: P });
      this.place();

      // lamps, windows, the lighthouse beam and gulls react when the level is solved
      if (this.lights) {
        const cx = ox + bw / 2, cy = oy + bh / 2, maxD = Math.hypot(W, H) / 2;
        let html = '';
        for (const lp of lamps) {
          const a = (Math.atan2(lp.y - cy, lp.x - cx) + Math.PI * 1.5) % (Math.PI * 2);
          html += `<i class="lamp" style="left:${lp.x}px;top:${lp.y - c * .42}px;--d:${(a / (Math.PI * 2) * .8).toFixed(3)}s"></i>`;
        }
        for (const wn of wins) {
          const dl = (0.4 + Math.hypot(wn.x - cx, wn.y - cy) / maxD * 0.9 + rnd() * 0.15).toFixed(3);
          html += `<i class="win" style="left:${wn.x}px;top:${wn.y}px;width:${wn.w}px;height:${wn.h}px;--d:${dl}s"></i>`;
        }
        if (lh.x < W + c * .2) html += `<i class="beam" style="left:${lh.x}px;top:${lh.y - c * 1.95}px"></i>`;
        perches.forEach(([x, y], k) => {
          html += `<i class="gullw${k ? ' flip' : ''}" style="left:${x}px;top:${y - c * .36}px;--gd:${(k * .25).toFixed(2)}s">${GULL}</i>`;
        });
        this.lights.style.setProperty('--c', c + 'px');
        this.lights.innerHTML = html;
      }
    }

    sparkles(g, x, y, w, h, n, rnd) {
      for (let i = 0; i < n; i++) {
        const sx = x + rnd() * w, sy = y + rnd() * h, l = this.cell * (0.08 + rnd() * 0.16);
        g.fillStyle = `rgba(255,255,255,${0.18 + rnd() * 0.35})`;
        g.beginPath(); g.ellipse(sx, sy, l, l * 0.16, 0, 0, 7); g.fill();
      }
    }
    fish(g, x, y, c, rnd) {
      g.save(); g.translate(x, y); g.rotate((rnd() - .5) * .8); g.fillStyle = 'rgba(10,50,70,.28)';
      g.beginPath(); g.ellipse(0, 0, c * .16, c * .06, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(c * .14, 0); g.lineTo(c * .26, -c * .06); g.lineTo(c * .26, c * .06); g.fill(); g.restore();
    }
    cobbles(g, x, y, w, h, c, rnd, base) {
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      const s = c * .22;
      for (let yy = y; yy < y + h; yy += s * .8) for (let xx = x - ((yy / s) % 2) * s * .5; xx < x + w; xx += s) {
        g.fillStyle = shade(base, (rnd() - .5) * .14 - .03);
        rr(g, xx + 1.5, yy + 1.5, s - 3, s * .8 - 3, s * .3); g.fill();
      }
      g.restore();
    }
    house(g, hs, c, P, rnd, pick, wins) {
      const { x, y, w, h } = hs, fh = Math.min(hs.face, h * .62), rh = h - fh, wall = pick(P.walls), roof = pick(P.roofs), shut = pick(P.shutters);
      // facade
      g.fillStyle = wall; g.fillRect(x, y + rh, w, fh);
      g.fillStyle = 'rgba(120,80,40,.12)'; g.fillRect(x, y + rh + fh * .82, w, fh * .18);
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y + rh, w, c * .05);
      const n = Math.max(1, Math.floor(w / (c * .45))), door = fh > c * .6 ? Math.floor(rnd() * n) : -1;
      for (let k = 0; k < n; k++) {
        const cx = x + (k + .5) * w / n;
        if (k === door) {
          const dw = c * .2, dh = fh * .55, dy = y + rh + fh - dh;
          g.fillStyle = '#7a4a28'; rr(g, cx - dw / 2, dy, dw, dh + 2, dw * .5); g.fill();
          g.fillStyle = '#5a3418'; g.fillRect(cx - 1, dy + dh * .2, 2, dh * .8);
          if (rnd() < .5) { // striped awning
            const aw = dw * 2, ay = dy - c * .14;
            for (let s = 0; s < 6; s++) { g.fillStyle = s % 2 ? '#f5efe6' : '#d6453a'; g.fillRect(cx - aw / 2 + s * aw / 6, ay, aw / 6 + .5, c * .13); }
            g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(cx - aw / 2, ay + c * .13, aw, 2);
          }
          continue;
        }
        const ww = c * .17, wh = Math.min(fh * .36, c * .24), wx = cx - ww / 2, wy = y + rh + fh * .24;
        g.fillStyle = shut; g.fillRect(wx - ww * .45, wy, ww * .4, wh); g.fillRect(wx + ww * 1.05, wy, ww * .4, wh);
        g.fillStyle = '#6b4424'; rr(g, wx - 2, wy - 2, ww + 4, wh + 4, ww * .22); g.fill();
        const gl = g.createLinearGradient(0, wy, 0, wy + wh); gl.addColorStop(0, '#ffe3a1'); gl.addColorStop(1, '#f2a34a');
        g.fillStyle = gl; rr(g, wx, wy, ww, wh, ww * .18); g.fill();
        g.fillStyle = '#6b4424'; g.fillRect(wx + ww / 2 - .75, wy, 1.5, wh); g.fillRect(wx, wy + wh * .45, ww, 1.5);
        g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(wx + 2, wy + 2, ww * .18, wh * .3);
        wins.push({ x: wx, y: wy, w: ww, h: wh });
        if (rnd() < .6) { // flower box
          g.fillStyle = '#7a4a28'; g.fillRect(wx - 3, wy + wh + 1, ww + 6, c * .05);
          for (let f = 0; f < 5; f++) {
            g.fillStyle = f % 2 ? '#4f8a3a' : pick(['#b46ad8', '#e86a9a', '#f2c94c', '#ef7b5a']);
            g.beginPath(); g.arc(wx - 2 + f * (ww + 4) / 4, wy + wh - 1 - rnd() * 3, c * .035, 0, 7); g.fill();
          }
        }
      }
      // roof with rows of round tiles
      g.fillStyle = shade(roof, -0.3); g.fillRect(x - c * .04, y + rh - c * .02, w + c * .08, c * .07);
      const rg = g.createLinearGradient(0, y, 0, y + rh); rg.addColorStop(0, shade(roof, 0.12)); rg.addColorStop(1, shade(roof, -0.08));
      g.fillStyle = rg; g.fillRect(x - c * .04, y, w + c * .08, rh);
      const ts = c * .13;
      for (let yy = y + ts * .5; yy < y + rh; yy += ts * .75) {
        g.strokeStyle = 'rgba(90,30,10,.35)'; g.lineWidth = 1.2;
        for (let xx = x - c * .04 + ((yy - y) / ts % 2 ? ts / 2 : 0); xx < x + w + c * .04; xx += ts) {
          g.beginPath(); g.arc(xx + ts / 2, yy, ts / 2, 0, Math.PI); g.stroke();
        }
      }
      g.fillStyle = 'rgba(255,235,200,.35)'; g.fillRect(x - c * .04, y, w + c * .08, c * .05);
      if (rnd() < .45) { // chimney
        const cx = x + w * (.2 + rnd() * .6), cy = y + rh * .1;
        g.fillStyle = shade(wall, -0.2); g.fillRect(cx, cy, c * .14, c * .22);
        g.fillStyle = shade(wall, -0.05); g.fillRect(cx - 2, cy - 3, c * .14 + 4, c * .06);
      }
    }
    flowers(g, x, y, s, rnd, potted) {
      if (potted) { g.fillStyle = '#b5603a'; rr(g, x - s * .25, y, s * .5, s * .35, s * .08); g.fill(); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x - s * .25, y + s * .28, s * .5, s * .07); }
      for (let i = 0; i < 6; i++) { g.fillStyle = ['#3f7d34', '#4f9440', '#5aa64a'][i % 3]; g.beginPath(); g.arc(x + (rnd() - .5) * s * .6, y - rnd() * s * .25, s * .14, 0, 7); g.fill(); }
      const col = ['#b46ad8', '#e86a9a', '#f2c94c', '#ef7b5a', '#f4f0f8'][Math.floor(rnd() * 5)];
      for (let i = 0; i < 7; i++) { g.fillStyle = col; g.beginPath(); g.arc(x + (rnd() - .5) * s * .7, y - s * .05 - rnd() * s * .3, s * .07, 0, 7); g.fill(); }
    }
    crate(g, x, y, s) {
      g.fillStyle = '#6d4224'; rr(g, x, y + s * .2, s, s * .8, s * .06); g.fill();
      g.fillStyle = '#c58a4f'; rr(g, x, y, s, s * .8, s * .06); g.fill();
      g.strokeStyle = '#7a4a26'; g.lineWidth = Math.max(1.5, s * .07);
      g.strokeRect(x + s * .07, y + s * .07, s * .86, s * .66);
      g.beginPath(); g.moveTo(x + s * .1, y + s * .1); g.lineTo(x + s * .9, y + s * .7); g.moveTo(x + s * .9, y + s * .1); g.lineTo(x + s * .1, y + s * .7); g.stroke();
      g.fillStyle = 'rgba(255,230,180,.3)'; g.fillRect(x + s * .05, y + s * .02, s * .9, s * .04);
      g.fillStyle = '#8d5a33'; for (let k = 1; k < 4; k++) g.fillRect(x + s * .07, y + s * .8 + k * s * .045, s * .86, 1);
    }
    barrel(g, x, y, c) {
      const r = c * .15;
      g.fillStyle = '#5a3418'; g.fillRect(x - r, y, r * 2, r * 1.2);
      g.fillStyle = '#a0683a'; g.beginPath(); g.ellipse(x, y, r, r * .8, 0, 0, 7); g.fill();
      g.strokeStyle = '#3a2412'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, r * .75, r * .58, 0, 0, 7); g.stroke();
    }
    bollard(g, x, y, c) {
      const r = c * .1;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x + 3, y + r * 1.3, r * 1.5, r * .7, 0, 0, 7); g.fill();
      g.strokeStyle = '#d9c08c'; g.lineWidth = r * .45;
      for (let k = 0; k < 2; k++) { g.beginPath(); g.ellipse(x, y + r * .9 - k * r * .35, r * 1.35, r * .55, 0, 0, 7); g.stroke(); }
      g.fillStyle = '#6a4326'; g.fillRect(x - r, y - r * 1.4, r * 2, r * 2.2);
      g.fillStyle = '#8a5a34'; g.fillRect(x - r * .6, y - r * 1.4, r * .5, r * 2.2);
      g.fillStyle = '#a77445'; g.beginPath(); g.ellipse(x, y - r * 1.4, r, r * .5, 0, 0, 7); g.fill();
    }
    lampPost(g, x, y, c) {
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x + 3, y + 2, c * .08, c * .04, 0, 0, 7); g.fill();
      g.fillStyle = '#2d2a28'; g.fillRect(x - c * .02, y - c * .4, c * .04, c * .42);
      g.fillStyle = '#2d2a28'; rr(g, x - c * .07, y - c * .52, c * .14, c * .14, c * .03); g.fill();
      g.fillStyle = '#ffd98a'; rr(g, x - c * .045, y - c * .495, c * .09, c * .09, c * .02); g.fill();
    }
    lighthouse(g, x, y, c) {
      g.fillStyle = 'rgba(0,30,50,.3)'; g.beginPath(); g.ellipse(x + c * .1, y + c * .25, c * .6, c * .22, 0, 0, 7); g.fill();
      for (const [dx, dy, r] of [[-.35, .1, .22], [.3, .12, .2], [0, .18, .26], [-.1, -.02, .24], [.22, -.04, .2]]) {
        g.fillStyle = '#8f8a84'; g.beginPath(); g.arc(x + dx * c, y + dy * c + 3, r * c, 0, 7); g.fill();
        g.fillStyle = '#b8b2aa'; g.beginPath(); g.arc(x + dx * c, y + dy * c, r * c, 0, 7); g.fill();
      }
      const top = y - c * 1.6, bw0 = c * .5, bw1 = c * .34;
      for (let k = 0; k < 5; k++) {
        const t0 = k / 5, t1 = (k + 1) / 5, y0 = y - (y - top) * t1, y1 = y - (y - top) * t0, w0 = bw0 + (bw1 - bw0) * t1, w1 = bw0 + (bw1 - bw0) * t0;
        g.fillStyle = k % 2 ? '#f3ece2' : '#d2453a';
        g.beginPath(); g.moveTo(x - w1 / 2, y1); g.lineTo(x + w1 / 2, y1); g.lineTo(x + w0 / 2, y0); g.lineTo(x - w0 / 2, y0); g.fill();
      }
      g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.moveTo(x + c * .05, y); g.lineTo(x + bw0 / 2, y); g.lineTo(x + bw1 / 2, top); g.lineTo(x + c * .03, top); g.fill();
      g.fillStyle = '#2d2a28'; g.fillRect(x - c * .26, top - c * .04, c * .52, c * .06);
      g.fillStyle = '#ffe08a'; g.fillRect(x - c * .15, top - c * .3, c * .3, c * .26);
      g.fillStyle = '#2d2a28'; for (let k = 0; k < 3; k++) g.fillRect(x - c * .15 + k * c * .15 - 1, top - c * .3, 2, c * .26);
      g.fillStyle = '#c03a30'; g.beginPath(); g.moveTo(x - c * .22, top - c * .3); g.lineTo(x + c * .22, top - c * .3); g.lineTo(x, top - c * .55); g.fill();
    }

    // ---------- motion ----------
    // Animate to a new state. info: { kind: 'move'|'undo'|'restart', rep, sign }
    update(ns, info) {
      info = info || {};
      const L = this.L, n = L.n, w = L.w, prev = this.s;
      for (let i = 0; i < n; i++) {
        const v = this.vis[i];
        const half = L.long[i] ? .5 : 0, dn = ns[n + i];
        v.fx = v.x; v.fy = v.y; v.tx = ns[i] % w - E.DX[dn] * half; v.ty = ((ns[i] / w) | 0) - E.DY[dn] * half; v.bx = 0; v.by = 0;
        if (info.kind === 'move') {
          if (prev[2 * n + i] === prev[2 * n + info.rep] && prev[i] === ns[i]) {
            const dd = prev[n + i];
            v.bx = E.DX[dd] * info.sign; v.by = E.DY[dd] * info.sign;
            this.ripple(v.tx + v.bx * .3, v.ty + v.by * .3, 'splash');
          } else if (prev[i] !== ns[i]) {
            this.ripple(v.fx, v.fy, 'wake');
            setTimeout(() => this.ripple(v.tx, v.ty, 'wake'), 200);
            const b = this.boats[i].el;
            b.classList.remove('row'); void b.offsetWidth; b.classList.add('row');
          }
        }
        const od = prev[n + i], nd = ns[n + i];
        if (od !== nd) {
          const dd = (nd - od + 4) % 4, p = this.boats[i];
          p.ang += dd === 3 ? -90 : dd * 90;
          for (const r of p.rots) r.style.transform = `rotate(${p.ang}deg)`;
        }
      }
      this.s = ns;
      this.animate(info.kind === 'restart' ? 320 : info.kind === 'undo' ? 170 : 230);
      this.refresh(true);
    }

    ripple(x, y, kind) {
      if (this.water && this.water.ok) { this.water.ripple(this.ox + (x + .5) * this.cell, this.oy + (y + .5) * this.cell); return; }
      if (this.reduce) return;
      const r = el('i', 'ripple ' + kind);
      r.style.left = `calc(var(--c) * ${x + .5})`; r.style.top = `calc(var(--c) * ${y + .55})`;
      this.layers.fx.appendChild(r);
      setTimeout(() => r.remove(), 900);
    }

    // Nothing could move: the selected group nudges toward its direction and back.
    bump(rep, sign) {
      const L = this.L, n = L.n, s = this.s;
      for (let i = 0; i < n; i++) {
        const v = this.vis[i];
        const hf = L.long[i] ? .5 : 0, dc = s[n + i]; v.fx = v.x; v.fy = v.y; v.tx = s[i] % L.w - E.DX[dc] * hf; v.ty = ((s[i] / L.w) | 0) - E.DY[dc] * hf; v.bx = 0; v.by = 0;
        if (s[2 * n + i] === s[2 * n + rep]) {
          const dd = s[n + i]; v.bx = E.DX[dd] * sign; v.by = E.DY[dd] * sign;
          this.ripple(v.tx + v.bx * .3, v.ty + v.by * .3, 'splash');
        }
      }
      this.animate(220);
    }

    animate(dur) {
      this.t0 = performance.now();
      this.dur = this.reduce ? 0 : dur;
      if (!this.raf) this.raf = requestAnimationFrame(t => this.frame(t));
    }

    frame(t) {
      const k = this.dur ? Math.min(1, (t - this.t0) / this.dur) : 1;
      const e = easeInOut(k), b = Math.sin(Math.PI * k) * 0.12;
      for (const v of this.vis) {
        v.x = v.fx + (v.tx - v.fx) * e + v.bx * b;
        v.y = v.fy + (v.ty - v.fy) * e + v.by * b;
      }
      this.place();
      if (k < 1) this.raf = requestAnimationFrame(tt => this.frame(tt));
      else { this.raf = 0; for (const v of this.vis) { v.bx = v.by = 0; v.x = v.tx; v.y = v.ty; } this.place(); }
    }

    place() {
      const c = this.cell;
      this.vis.forEach((v, i) => {
        const st = this.boats[i].el.style;
        st.transform = `translate3d(${v.x * c}px, ${v.y * c}px, 0)`;
        st.zIndex = 10 + Math.round(v.y * 4);
      });
      const half = c / 2;
      if (this.water && this.water.ok && this.ox != null) this.water.setBoats(this.vis.map(v => [this.ox + v.x * c + half, this.oy + v.y * c + half]));
      for (const [key, r] of this.ropes) {
        const [i, j] = key.split('-').map(Number), a = this.vis[i], b = this.vis[j];
        const ax = a.x * c + half, ay = a.y * c + half, dx = (b.x - a.x) * c, dy = (b.y - a.y) * c;
        r.style.width = Math.hypot(dx, dy) + 'px';
        r.style.transform = `translate(${ax}px, ${ay}px) rotate(${Math.atan2(dy, dx)}rad)`;
      }
    }

    // Gates, the plate, moored boats and ropes follow the logical state.
    refresh(animated) {
      const L = this.L, n = L.n, s = this.s;
      const open = E.gateOpen(L, s);
      for (const g of this.gates) g.classList.toggle('open', open);
      if (L.hasLevels) {
        for (const t of this.locks) t.classList.toggle('up', E.levelOf(L, s, +t.dataset.q) === 1);
        for (let i = 0; i < n; i++) this.boats[i].el.classList.toggle('hi', E.levelOf(L, s, s[i]) === 1);
      }
      for (const t of this.silts) t.classList.toggle('closed', E.silted(L, s, +t.dataset.q));
      for (const b of this.dbridges) b.classList.toggle('up', E.bridgeUp(L, s));
      const occ = new Set();
      for (let i = 0; i < n; i++) { if (!L.shark[i]) occ.add(s[i]); if (L.long[i]) occ.add(E.rear(L, s, i)); }
      for (const sw of this.switches) sw.classList.toggle('on', occ.has(+sw.dataset.p));
      for (let i = 0; i < n; i++) {
        const seated = s[i] === L.tgt[i];
        this.boats[i].el.classList.toggle('seated', seated);
        if (this.berths[i]) this.berths[i].classList.toggle('filled', seated);
      }
      // Ropes: the shortest tree joining each group, worked out once per membership so the ropes
      // do not jump around as boats move; it changes only when a cutter splits a group.
      const want = new Set();
      if (!this.treeCache) this.treeCache = new Map();
      for (const r of E.reps(L, s)) {
        const mem = [];
        for (let i = 0; i < n; i++) if (s[2 * n + i] === r) mem.push(i);
        if (mem.length < 2) continue;
        const key = mem.join(',');
        if (!this.treeCache.has(key)) {
          const pos = i => [s[i] % L.w, (s[i] / L.w) | 0], edges = [], inT = new Set([mem[0]]);
          while (inT.size < mem.length) {
            let best = null, bd = Infinity;
            for (const a of inT) for (const b of mem) {
              if (inT.has(b)) continue;
              const [ax, ay] = pos(a), [bx, by] = pos(b), dd = Math.hypot(ax - bx, ay - by);
              if (dd < bd) { bd = dd; best = [a, b]; }
            }
            inT.add(best[1]); edges.push(Math.min(...best) + '-' + Math.max(...best));
          }
          this.treeCache.set(key, edges);
        }
        for (const e of this.treeCache.get(key)) want.add(e);
      }
      for (const [key, rope] of this.ropes) {
        if (want.has(key)) continue;
        this.ropes.delete(key);
        if (animated && !this.reduce) { rope.classList.add('snap'); setTimeout(() => rope.remove(), 500); } else rope.remove();
      }
      for (const key of want) {
        if (this.ropes.has(key)) continue;
        const rope = el('div', 'rope');
        this.layers.ropes.appendChild(rope);
        this.ropes.set(key, rope);
      }
    }

    setSelected(label) {
      const n = this.L.n;
      for (let i = 0; i < n; i++) this.boats[i].el.classList.toggle('sel', label >= 0 && this.s[2 * n + i] === label);
    }
    setHint(i) { this.boats.forEach((p, k) => p.el.classList.toggle('hint', k === i)); }

    // The solved moment: each boat's lantern flares in turn with a bell, then lamps and windows
    // light up in a sweep, the lighthouse turns its beam, the gulls take off and the water sparkles.
    celebrate(onPiece, onTown) {
      return new Promise(resolve => {
        const L = this.L, order = [];
        for (let i = 0; i < L.n; i++) order.push(i);
        order.sort((a, b) => (this.vis[a].x + this.vis[a].y) - (this.vis[b].x + this.vis[b].y));
        this.setSelected(-1); this.setHint(-1);
        const gap = this.reduce ? 0 : 170;
        order.forEach((i, k) => setTimeout(() => {
          this.boats[i].el.classList.add('cheer');
          if (onPiece) onPiece(k, i);
        }, 100 + k * gap));
        const end = 100 + order.length * gap;
        setTimeout(() => {
          this.root.classList.add('solved');
          if (this.lights) this.lights.classList.add('lit');
          if (!this.reduce) for (let k = 0; k < 16; k++) {
            const sp = el('i', 'twinkle');
            sp.style.left = (Math.random() * 100) + '%'; sp.style.top = (Math.random() * 100) + '%';
            sp.style.animationDelay = (Math.random() * .8).toFixed(2) + 's';
            this.layers.fx.appendChild(sp); setTimeout(() => sp.remove(), 2200);
          }
          if (onTown) onTown();
        }, end + 120);
        setTimeout(resolve, end + (this.reduce ? 150 : 1250));
      });
    }

    clearCheer() {
      this.root.classList.remove('solved');
      if (this.lights) this.lights.classList.remove('lit');
      (this.boats || []).forEach(p => p.el.classList.remove('cheer'));
    }
  }

  window.CSBoard = Board;
})();

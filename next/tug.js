/* COUNTERSHIFT — tug trial: the rules, shared by the trial page and its level finder.
 *
 * - Grid: '.' water, 'x' shore, '#' crate. Shore and crates are solid.
 * - The player steers a tug one cell up, right, down or left. It cannot enter solid cells.
 * - Driving into a barge pushes it (the tug cannot pull). Barges tied by a rope move as one: every barge
 *   of the group tries to step the same way; one that is held (shore, crate, another barge) stays while
 *   the others go on. The barge the tug touches must itself be able to move, or nothing happens.
 * - Win: every barge on its own berth. The tug may be anywhere.
 * - Silt channels 'C' (water): when the last barge leaves one it silts up for good and becomes solid for everyone;
 *   the tug may stay in it and sail out (it cannot come back). Only barges close it; the tug's own walking never does.
 * - Water levels: '1' is raised water (level 1), everything else level 0; tug and barges only cross between cells of the
 *   same level. 'L'/'H' are lock chambers (touching cells form one chamber, low/high at the start); 'P' and 'Q' are
 *   pumps (on low/high water): when a BARGE arrives on one, the chamber it touches changes level, with whatever floats
 *   in it. The tug's walking never works a pump.
 * The state is [tug, barge 0, barge 1, ..., silt words, lock word]; the last words exist only on levels that use them.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TUG = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

  function parse(level) {
    const h = level.grid.length, w = level.grid[0].length;
    const solid = new Uint8Array(w * h), n = level.barges.length;
    for (const row of level.grid) if (row.length !== w) throw new Error('grid is not rectangular');
    level.grid.forEach((row, y) => [...row].forEach((c, x) => { if (!'.C1LHPQ'.includes(c)) solid[y * w + x] = 1; }));
    // silt channels, raised water, lock chambers and their pumps
    const siltIdx = new Int16Array(w * h).fill(-1), siltCells = [], lvl = new Uint8Array(w * h), comp = new Int8Array(w * h).fill(-1), pump = new Map();
    const ch = (x, y) => level.grid[y][x];
    for (let q = 0; q < w * h; q++) { const c = ch(q % w, (q / w) | 0); if (c === 'C') { siltIdx[q] = siltCells.length; siltCells.push(q); } if (c === '1' || c === 'Q') lvl[q] = 1; }
    let nComp = 0, lockStart = 0;
    for (let q = 0; q < w * h; q++) {
      const c = ch(q % w, (q / w) | 0);
      if ((c !== 'L' && c !== 'H') || comp[q] >= 0) continue;
      if (nComp >= 15) throw new Error('more than 15 lock chambers');
      const high = c === 'H', stack = [q]; comp[q] = nComp;
      while (stack.length) {
        const p = stack.pop(), x = p % w, y = (p / w) | 0;
        for (let d = 0; d < 4; d++) {
          const nx = x + DX[d], ny = y + DY[d];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const r = ny * w + nx, cc = ch(nx, ny);
          if ((cc !== 'L' && cc !== 'H') || comp[r] >= 0) continue;
          if ((cc === 'H') !== high) throw new Error('a lock chamber starts both low and high');
          comp[r] = nComp; stack.push(r);
        }
      }
      if (high) lockStart |= 1 << nComp;
      nComp++;
    }
    for (let q = 0; q < w * h; q++) {
      const c = ch(q % w, (q / w) | 0);
      if (c !== 'P' && c !== 'Q') continue;
      const x = q % w, y = (q / w) | 0; let mask = 0;
      for (let d = 0; d < 4; d++) { const nx = x + DX[d], ny = y + DY[d]; if (nx >= 0 && ny >= 0 && nx < w && ny < h && comp[ny * w + nx] >= 0) mask |= 1 << comp[ny * w + nx]; }
      if (!mask) throw new Error('a pump touches no lock chamber');
      pump.set(q, mask);
    }
    const hasSilt = siltCells.length > 0, hasLocks = nComp > 0, hasLevels = hasLocks || lvl.includes(1);
    const siltWords = Math.ceil(siltCells.length / 15), siltAt = 1 + n, lockAt = siltAt + siltWords, extras = siltWords + (hasLocks ? 1 : 0);
    return { w, h, solid, n, group: level.barges.map(b => b.g), tgt: level.barges.map(b => b.ty * w + b.tx),
      hasSilt, hasLocks, hasLevels, siltIdx, siltCells, lvl, comp, pump, siltAt, lockAt, lockStart, extras, level };
  }
  // state: [tug, barge 0, barge 1, ...] as cell numbers, then the silt words and the lock word if the level has them
  const init = level => {
    const w = level.grid[0].length, L = parse(level), s = [level.tug.y * w + level.tug.x].concat(level.barges.map(b => b.y * w + b.x));
    for (let k = 0; k < L.extras; k++) s.push(0);
    if (L.hasLocks) s[L.lockAt] = L.lockStart;
    return s;
  };
  const silted = (L, s, q) => { const k = L.siltIdx[q]; return k >= 0 && (s[L.siltAt + ((k / 15) | 0)] >> (k % 15) & 1) === 1; };
  const levelOf = (L, s, q) => (L.comp[q] >= 0 ? (s[L.lockAt] >> L.comp[q]) & 1 : L.lvl[q]);

  function ahead(L, p, d) {
    const x = p % L.w + DX[d], y = ((p / L.w) | 0) + DY[d];
    if (x < 0 || y < 0 || x >= L.w || y >= L.h || L.solid[y * L.w + x]) return -1;
    return y * L.w + x;
  }

  // the cell one step from p the way d as things stand in state s: not solid, not silted up, at the same water level
  function open(L, s, p, d) {
    const q = ahead(L, p, d);
    if (q < 0) return -1;
    if (L.hasSilt && silted(L, s, q)) return -1;
    if (L.hasLevels && levelOf(L, s, p) !== levelOf(L, s, q)) return -1;
    return q;
  }

  // null if the tug cannot go that way; else { s, pushed: barge or -1, moved: [...], held: [...] }
  function step(L, s, d) {
    const q = open(L, s, s[0], d);
    if (q < 0) return null;
    const at = c => { for (let i = 0; i < L.n; i++) if (s[i + 1] === c) return i; return -1; };
    const b = at(q);
    if (b < 0) { const ns = s.slice(); ns[0] = q; return { s: ns, pushed: -1, moved: [], held: [] }; }
    const mates = [];
    for (let i = 0; i < L.n; i++) if (L.group[i] === L.group[b]) mates.push(i);
    const go = new Map(mates.map(i => [i, open(L, s, s[i + 1], d)]));
    for (let again = true; again;) {
      again = false;
      for (const [i, to] of go) {
        if (to < 0) continue;
        const j = at(to);
        if (j >= 0 && !(go.has(j) && go.get(j) >= 0)) { go.set(i, -1); again = true; }
      }
    }
    if (go.get(b) < 0) return null;
    const ns = s.slice(), moved = [], held = [];
    ns[0] = q;
    let flip = 0;
    for (const [i, to] of go) { if (to >= 0) { ns[i + 1] = to; moved.push(i); if (L.hasLocks) flip ^= L.pump.get(to) || 0; } else held.push(i); }
    // the pumps a barge arrived on turn their chambers; the silt closes behind the barges that left it
    let silt = null;
    if (L.hasSilt) {
      const before = new Set(), after = new Set();
      for (let i = 0; i < L.n; i++) { before.add(s[i + 1]); after.add(ns[i + 1]); }
      L.siltCells.forEach((cell, k) => {
        const wd = L.siltAt + ((k / 15) | 0);
        if (!(ns[wd] >> (k % 15) & 1) && before.has(cell) && !after.has(cell)) { ns[wd] |= 1 << (k % 15); (silt = silt || []).push(cell); }
      });
    }
    if (flip) ns[L.lockAt] ^= flip;
    return { s: ns, pushed: b, moved, held, lock: flip !== 0, silt };
  }

  const isWin = (L, s) => L.tgt.every((t, i) => s[i + 1] === t);

  // The cell the tug's water reaches that has the lowest number: two states with the same barges and the
  // same number differ only in where the tug is waiting, which costs nothing to change.
  function region(L, s) {
    if (L.hasSilt && silted(L, s, s[0])) return s[0]; // the tug sits in a silted cell: it can sail out but never back in
    const busy = new Set(s.slice(1, L.n + 1)), seen = new Set([s[0]]), q = [s[0]];
    let low = s[0];
    for (let k = 0; k < q.length; k++) for (let d = 0; d < 4; d++) {
      const c = open(L, s, q[k], d);
      if (c >= 0 && !busy.has(c) && !seen.has(c)) { seen.add(c); q.push(c); if (c < low) low = c; }
    }
    return low;
  }

  // Fewest pushes from state s to the goal; walking is free. For the hint (in a worker): returns
  // { status: 'solved' | 'unsolvable' | 'cap', path: [[barge, way], ...] }.
  function solve(L, s0, cap) {
    cap = cap || 3000000;
    if (isWin(L, s0)) return { status: 'solved', path: [] };
    if (L.extras || L.hasLevels) return solveGeneric(L, s0, cap); // silt or water levels: the state has more than the barges
    const n = L.n, C = L.w * L.h, W = n + 1, mates = {};
    L.group.forEach((g, i) => { (mates[g] = mates[g] || []).push(i); });
    let size = 1 << 14, pos = new Uint8Array(size * W), par = new Int32Array(size), how = new Uint8Array(size), N = 0;
    let hsize = 1 << 15, hkey = new Int32Array(hsize).fill(-1), hval = new Int32Array(hsize);
    const keyOf = (b, t) => { let k = 0; for (let i = n - 1; i >= 0; i--) k = k * C + b[i]; return k * C + t; };
    const slot = key => { let h = (Math.imul(key, 0x9E3779B1) >>> 0) & (hsize - 1); while (hkey[h] !== -1 && hkey[h] !== key) h = (h + 1) & (hsize - 1); return h; };
    const add = (b, t, from, hw) => {
      const key = keyOf(b, t);
      if (hkey[slot(key)] !== -1) return -1;
      if (N + 1 >= size) { size *= 2; const a = new Uint8Array(size * W); a.set(pos); pos = a; const p2 = new Int32Array(size); p2.set(par); par = p2; const h2 = new Uint8Array(size); h2.set(how); how = h2; }
      if (N * 2 >= hsize) {
        const ok = hkey, ov = hval; hsize *= 2; hkey = new Int32Array(hsize).fill(-1); hval = new Int32Array(hsize);
        for (let i = 0; i < ok.length; i++) if (ok[i] !== -1) { const k2 = slot(ok[i]); hkey[k2] = ok[i]; hval[k2] = ov[i]; }
      }
      const k2 = slot(key); hkey[k2] = key; hval[k2] = N;
      pos[N * W] = t; for (let i = 0; i < n; i++) pos[N * W + 1 + i] = b[i];
      par[N] = from; how[N] = hw;
      return N++;
    };
    add(s0.slice(1), s0[0], -1, 0);
    const occ = new Int8Array(C).fill(-1), reach = new Int32Array(C), q = new Int16Array(C);
    const bp = new Uint8Array(n), to = new Int16Array(n), nb = new Uint8Array(n);
    for (let i = 0; i < N; i++) {
      if (N > cap) return { status: 'cap', path: null };
      const t = pos[i * W];
      for (let k = 0; k < n; k++) { bp[k] = pos[i * W + 1 + k]; occ[bp[k]] = k; }
      let qh = 0, qt = 0; q[qt++] = t; reach[t] = i + 1;
      while (qh < qt) { const c = q[qh++]; for (let d = 0; d < 4; d++) { const x = ahead(L, c, d); if (x >= 0 && reach[x] !== i + 1 && occ[x] < 0) { reach[x] = i + 1; q[qt++] = x; } } }
      for (let b = 0; b < n; b++) for (let d = 0; d < 4; d++) {
        const c = ahead(L, bp[b], (d + 2) & 3);
        if (c < 0 || reach[c] !== i + 1) continue;
        const ms = mates[L.group[b]];
        for (const m of ms) to[m] = ahead(L, bp[m], d);
        for (let again = true; again;) {
          again = false;
          for (const m of ms) { if (to[m] < 0) continue; const j = occ[to[m]]; if (j >= 0 && !(L.group[j] === L.group[b] && to[j] >= 0)) { to[m] = -1; again = true; } }
        }
        if (to[b] < 0) continue;
        for (let k = 0; k < n; k++) nb[k] = bp[k];
        for (const m of ms) if (to[m] >= 0) nb[m] = to[m];
        const j = add(nb, bp[b], i, b * 4 + d);
        if (j < 0) continue;
        let home = true;
        for (let k = 0; k < n; k++) if (nb[k] !== L.tgt[k]) { home = false; break; }
        if (home) {
          const path = [];
          for (let v = j; par[v] >= 0; v = par[v]) path.push([how[v] >> 2, how[v] & 3]);
          return { status: 'solved', path: path.reverse() };
        }
      }
      for (let k = 0; k < n; k++) occ[bp[k]] = -1;
    }
    return { status: 'unsolvable', path: null };
  }

  // Breadth first over pushes for levels with silt or water levels (slower than the typed search above, same answer)
  function solveGeneric(L, s0, cap) {
    const key = st => st.join(','), norm = st => { const t = region(L, st); if (t === st[0]) return st; const r = st.slice(); r[0] = t; return r; };
    const start = norm(s0), states = [start], par = [-1], how = [null], seen = new Map([[key(start), 0]]);
    for (let i = 0; i < states.length; i++) {
      const s = states[i], busy = new Set(s.slice(1, L.n + 1)), R = new Set([s[0]]), q = [s[0]];
      for (let k = 0; k < q.length; k++) for (let d = 0; d < 4; d++) { const c = open(L, s, q[k], d); if (c >= 0 && !busy.has(c) && !R.has(c)) { R.add(c); q.push(c); } }
      for (let b = 0; b < L.n; b++) for (let d = 0; d < 4; d++) {
        const behind = ahead(L, s[b + 1], (d + 2) & 3);
        if (behind < 0 || !R.has(behind)) continue;
        const withTug = s.slice(); withTug[0] = behind;
        const r = step(L, withTug, d);
        if (!r || r.pushed !== b) continue;
        const ns = norm(r.s), k = key(ns);
        if (seen.has(k)) continue;
        if (states.length >= cap) return { status: 'cap', path: null };
        const j = states.length; seen.set(k, j); states.push(ns); par.push(i); how.push([b, d]);
        if (isWin(L, ns)) { const path = []; for (let v = j; par[v] >= 0; v = par[v]) path.push(how[v]); return { status: 'solved', path: path.reverse() }; }
      }
    }
    return { status: 'unsolvable', path: null };
  }

  return { DX, DY, parse, init, ahead, open, silted, levelOf, step, isWin, region, solve };
}));

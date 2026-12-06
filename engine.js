/* COUNTERSHIFT — rules engine.
 * Single source of truth: the game (browser), the generator and the validator (Node) all use this file.
 *
 * RULES
 * - Grid cells: '.' floor, '#' wall, 'R' rotate (clockwise), 'S' split, 'G' gate, 'K' switch.
 * - Every block has a position, a direction (U/R/D/L), a group and its own target cell.
 * - A move = (group, +1 forward | -1 backward). Every block of the group tries to step one cell
 *   along +dir (forward) or -dir (backward). Other groups stay still.
 * - A block cannot step outside the grid, into a wall, or into a gate while the gate is closed.
 * - Gates are open while any block stands on any switch (evaluated before the move).
 * - Moves are simultaneous: a block may enter a cell its group-mate leaves in the same move, but not a
 *   cell held by a block that stays, not a cell another mover also enters, and two movers cannot swap.
 *   Blocked blocks stay; the rest of the group still moves ("slip"). Resolved to a fixed point, so the
 *   result never depends on block order.
 * - A move where nothing moves is not a move (no-op; not counted).
 * - After moving, a block that arrived on 'R' turns 90° clockwise (permanent); a block that arrived on
 *   'S' leaves its group and becomes its own group (if its group had 2+ blocks).
 * - Win: every block is on its own target.
 *
 * STATE: Int16Array [pos 0..n-1, dir 0..n-1, group 0..n-1]; group label = smallest block index in it.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CS = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const DIRS = 'URDL';
  const FLOOR = 0, WALL = 1, ROT = 2, SPLIT = 3, GATE = 4, SWITCH = 5;
  const TILE = { '.': FLOOR, '#': WALL, 'R': ROT, 'S': SPLIT, 'G': GATE, 'K': SWITCH };
  const EV = { SLIP: 1, BLOCK: 2, GATE: 4, ROT: 8, SPLIT: 16 };

  function parse(level) {
    const grid = level.grid, h = grid.length, w = grid[0].length;
    const cells = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      if (grid[y].length !== w) throw new Error('grid is not rectangular');
      for (let x = 0; x < w; x++) {
        const t = TILE[grid[y][x]];
        if (t === undefined) throw new Error('unknown tile ' + grid[y][x]);
        cells[y * w + x] = t;
      }
    }
    const n = level.blocks.length, tgt = new Int16Array(n);
    level.blocks.forEach((b, i) => { tgt[i] = b.ty * w + b.tx; });
    return { w, h, n, cells, tgt, occ: new Int16Array(w * h).fill(-1), level };
  }

  function canon(n, s) {
    const o = 2 * n, lab = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      lab[i] = i;
      for (let j = 0; j < i; j++) if (s[o + j] === s[o + i]) { lab[i] = lab[j]; break; }
    }
    for (let i = 0; i < n; i++) s[o + i] = lab[i];
  }

  function initState(L) {
    const n = L.n, s = new Int16Array(3 * n);
    L.level.blocks.forEach((b, i) => {
      s[i] = b.y * L.w + b.x; s[n + i] = DIRS.indexOf(b.d); s[2 * n + i] = b.g;
    });
    canon(n, s);
    return s;
  }

  // Group representatives: one block index per group (the smallest).
  function reps(L, s) {
    const o = 2 * L.n, r = [];
    for (let i = 0; i < L.n; i++) if (s[o + i] === i) r.push(i);
    return r;
  }

  function gateOpen(L, s) {
    for (let i = 0; i < L.n; i++) if (L.cells[s[i]] === SWITCH) return true;
    return false;
  }

  // Returns { s: newState, ev: event bits } or null when nothing can move.
  function step(L, s, rep, sign) {
    const n = L.n, w = L.w, h = L.h, c = L.cells, occ = L.occ, o = 2 * n;
    const grp = s[o + rep];
    let open = false, size = 0;
    for (let i = 0; i < n; i++) {
      occ[s[i]] = i;
      if (c[s[i]] === SWITCH) open = true;
      if (s[o + i] === grp) size++;
    }
    const mv = new Uint8Array(n), dst = new Int16Array(n).fill(-1);
    let ev = 0, stuck = 0;
    for (let i = 0; i < n; i++) {
      if (s[o + i] !== grp) continue;
      const d = s[n + i], x = s[i] % w + DX[d] * sign, y = ((s[i] / w) | 0) + DY[d] * sign;
      if (x < 0 || y < 0 || x >= w || y >= h) { stuck++; continue; }
      const p = y * w + x, t = c[p];
      if (t === WALL || (t === GATE && !open)) { stuck++; continue; }
      mv[i] = 1; dst[i] = p;
    }
    for (;;) {
      const drop = [];
      for (let i = 0; i < n; i++) {
        if (!mv[i]) continue;
        const q = occ[dst[i]];
        let bad = false;
        if (q >= 0 && !mv[q]) { bad = true; if (s[o + q] !== grp) ev |= EV.BLOCK; }
        else if (q >= 0 && dst[q] === s[i]) bad = true;
        else for (let j = 0; j < n; j++) if (j !== i && mv[j] && dst[j] === dst[i]) { bad = true; break; }
        if (bad) drop.push(i);
      }
      if (!drop.length) break;
      for (const i of drop) mv[i] = 0;
      stuck += drop.length;
    }
    for (let i = 0; i < n; i++) occ[s[i]] = -1;
    let moved = 0;
    for (let i = 0; i < n; i++) moved += mv[i];
    if (!moved) return null;
    if (stuck && size > 1) ev |= EV.SLIP;
    const ns = s.slice();
    let split = false;
    for (let i = 0; i < n; i++) {
      if (!mv[i]) continue;
      ns[i] = dst[i];
      const t = c[dst[i]];
      if (t === ROT) { ns[n + i] = (ns[n + i] + 1) & 3; ev |= EV.ROT; }
      else if (t === SPLIT && size > 1) { ns[o + i] = 64 + i; split = true; ev |= EV.SPLIT; }
      else if (t === GATE) ev |= EV.GATE;
    }
    if (split) canon(n, ns);
    return { s: ns, ev };
  }

  function isWin(L, s) {
    for (let i = 0; i < L.n; i++) if (s[i] !== L.tgt[i]) return false;
    return true;
  }

  function key(s) { return String.fromCharCode.apply(null, s); }

  // Breadth-first search: shortest solution from s0. status: 'solved' | 'unsolvable' (space exhausted) | 'cap'.
  function solve(L, s0, cap) {
    cap = cap || 200000;
    if (isWin(L, s0)) return { status: 'solved', path: [] };
    const states = [s0], par = [-1], act = [null], seen = new Map([[key(s0), 0]]);
    for (let i = 0; i < states.length; i++) {
      const s = states[i];
      for (const r of reps(L, s)) for (const sg of [1, -1]) {
        const res = step(L, s, r, sg);
        if (!res) continue;
        const k = key(res.s);
        if (seen.has(k)) continue;
        const j = states.length;
        seen.set(k, j); states.push(res.s); par.push(i); act.push([r, sg]);
        if (isWin(L, res.s)) {
          const path = [];
          for (let p = j; p > 0; p = par[p]) path.push(act[p]);
          return { status: 'solved', path: path.reverse() };
        }
        if (states.length >= cap) return { status: 'cap', path: null };
      }
    }
    return { status: 'unsolvable', path: null };
  }

  // Solution moves are stored as "<rep><+|->", e.g. "0+" = group of block 0, forward.
  function parseMove(m) { return [parseInt(m, 10), m[m.length - 1] === '-' ? -1 : 1]; }

  return { DX, DY, DIRS, FLOOR, WALL, ROT, SPLIT, GATE, SWITCH, EV,
    parse, initState, canon, reps, gateOpen, step, isWin, key, solve, parseMove };
}));

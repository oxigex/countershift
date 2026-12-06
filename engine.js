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
 * - Currents '^' '>' 'v' '<': a block that arrives on one by its own move is then carried one more
 *   cell in the current's direction (same blocking rules, all carried blocks move together; a block
 *   carried onto 'R' or 'S' gets that tile's effect; a carried block is not carried again).
 * - Bridges 'B': a drawbridge that is up (passable) and down (closed to boats) by turns: up at the
 *   start, and every move flips it. A boat already under a lowered bridge may stay and may leave.
 * - Ferries (blocks with f: 1): not the player's; they have no target and no group. After every move
 *   each ferry steps one cell along its bow; if the way is shut (edge, wall, closed gate or bridge, a
 *   boat, or another ferry that does not move) it turns around (180°) and stays this turn.
 *   Ferries ignore R, S and currents but do press switches.
 * - Order of a move: the group moves, tile effects, currents carry, bridges flip, ferries step.
 * - Win: every block (ferries excepted) is on its own target.
 *
 * STATE: Int16Array [pos 0..n-1, dir 0..n-1, group 0..n-1, (bridge phase, only if the level has
 * bridges)]; group label = smallest block index in it; a ferry is its own group.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CS = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const DIRS = 'URDL';
  const FLOOR = 0, WALL = 1, ROT = 2, SPLIT = 3, GATE = 4, SWITCH = 5, CUR = 6, BRIDGE = 10; // CUR..CUR+3 = currents U R D L
  const TILE = { '.': FLOOR, '#': WALL, 'R': ROT, 'S': SPLIT, 'G': GATE, 'K': SWITCH, '^': CUR, '>': CUR + 1, 'v': CUR + 2, '<': CUR + 3, 'B': BRIDGE };
  const EV = { SLIP: 1, BLOCK: 2, GATE: 4, ROT: 8, SPLIT: 16, CURRENT: 32, BRIDGE: 64, FERRY: 128 };
  const isCur = t => t >= CUR && t < CUR + 4;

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
    const n = level.blocks.length, tgt = new Int16Array(n), ferry = new Uint8Array(n);
    level.blocks.forEach((b, i) => { if (b.f) { ferry[i] = 1; tgt[i] = -1; } else tgt[i] = b.ty * w + b.tx; });
    const hasBridge = cells.includes(BRIDGE), hasFerry = ferry.includes(1), hasCur = cells.some(t => t >= CUR && t < CUR + 4);
    return { w, h, n, cells, tgt, ferry, hasBridge, hasFerry, hasCur, len: 3 * n + (hasBridge ? 1 : 0), occ: new Int16Array(w * h).fill(-1), level };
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
    const n = L.n, s = new Int16Array(L.len);
    L.level.blocks.forEach((b, i) => {
      s[i] = b.y * L.w + b.x; s[n + i] = DIRS.indexOf(b.d); s[2 * n + i] = b.g;
    });
    canon(n, s);
    return s;
  }

  // Group representatives: one block index per group (the smallest).
  function reps(L, s) {
    const o = 2 * L.n, r = [];
    for (let i = 0; i < L.n; i++) if (s[o + i] === i && !L.ferry[i]) r.push(i);
    return r;
  }

  // Bridges are up (passable) when the phase is 0.
  function bridgeUp(L, s) { return !L.hasBridge || s[3 * L.n] === 0; }

  function gateOpen(L, s) {
    for (let i = 0; i < L.n; i++) if (L.cells[s[i]] === SWITCH) return true;
    return false;
  }

  // Returns { s: newState, ev: event bits } or null when nothing can move.
  function step(L, s, rep, sign) {
    const n = L.n, w = L.w, h = L.h, c = L.cells, occ = L.occ, o = 2 * n;
    const grp = s[o + rep], up = bridgeUp(L, s);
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
      if (t === WALL || (t === GATE && !open) || (t === BRIDGE && !up)) { stuck++; continue; }
      mv[i] = 1; dst[i] = p;
    }
    for (;;) {
      const drop = [];
      for (let i = 0; i < n; i++) {
        if (!mv[i]) continue;
        const q = occ[dst[i]];
        let bad = false;
        if (q >= 0 && !mv[q]) { bad = true; if (s[o + q] !== grp) ev |= L.ferry[q] ? EV.BLOCK | EV.FERRY : EV.BLOCK; }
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
    const arrive = (i, p) => {
      ns[i] = p;
      const t = c[p];
      if (t === ROT) { ns[n + i] = (ns[n + i] + 1) & 3; ev |= EV.ROT; }
      else if (t === SPLIT) {
        let sz = 0; for (let j = 0; j < n; j++) if (ns[o + j] === ns[o + i]) sz++;
        if (sz > 1) { ns[o + i] = 64 + i; split = true; ev |= EV.SPLIT; }
      } else if (t === GATE) ev |= EV.GATE;
      else if (t === BRIDGE) ev |= EV.BRIDGE;
    };
    for (let i = 0; i < n; i++) if (mv[i]) arrive(i, dst[i]);
    // currents carry the blocks that just arrived on them, one more cell, all together
    if (L.hasCur) {
      let any = false;
      const cm = new Uint8Array(n), cd = new Int16Array(n).fill(-1);
      for (let i = 0; i < n; i++) {
        if (!mv[i] || !isCur(c[ns[i]])) continue;
        const d = c[ns[i]] - CUR, x = ns[i] % w + DX[d], y = ((ns[i] / w) | 0) + DY[d];
        any = true;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const p = y * w + x, t = c[p];
        if (t === WALL || (t === GATE && !gateOpen(L, ns)) || (t === BRIDGE && !up)) continue;
        cm[i] = 1; cd[i] = p;
      }
      if (any) {
        ev |= EV.CURRENT;
        for (let i = 0; i < n; i++) occ[ns[i]] = i;
        for (;;) {
          const drop = [];
          for (let i = 0; i < n; i++) {
            if (!cm[i]) continue;
            const q = occ[cd[i]];
            let bad = false;
            if (q >= 0 && !cm[q]) bad = true;
            else if (q >= 0 && cd[q] === ns[i]) bad = true;
            else for (let j = 0; j < n; j++) if (j !== i && cm[j] && cd[j] === cd[i]) { bad = true; break; }
            if (bad) drop.push(i);
          }
          if (!drop.length) break;
          for (const i of drop) cm[i] = 0;
        }
        for (let i = 0; i < n; i++) occ[ns[i]] = -1;
        for (let i = 0; i < n; i++) if (cm[i]) arrive(i, cd[i]);
      }
    }
    if (split) canon(n, ns);
    // the world turns: bridges flip, then ferries step (or turn around)
    let up2 = up;
    if (L.hasBridge) { ns[3 * n] ^= 1; up2 = ns[3 * n] === 0; }
    if (L.hasFerry) {
      const open2 = gateOpen(L, ns);
      const fm = new Uint8Array(n), fd = new Int16Array(n).fill(-1);
      for (let i = 0; i < n; i++) {
        if (!L.ferry[i]) continue;
        const d = ns[n + i], x = ns[i] % w + DX[d], y = ((ns[i] / w) | 0) + DY[d];
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const p = y * w + x, t = c[p];
        if (t === WALL || (t === GATE && !open2) || (t === BRIDGE && !up2)) continue;
        fm[i] = 1; fd[i] = p;
      }
      for (let i = 0; i < n; i++) occ[ns[i]] = i;
      for (;;) {
        const drop = [];
        for (let i = 0; i < n; i++) {
          if (!fm[i]) continue;
          const q = occ[fd[i]];
          let bad = false;
          if (q >= 0 && !fm[q]) { bad = true; if (!L.ferry[q]) ev |= EV.FERRY; }
          else if (q >= 0 && fd[q] === ns[i]) bad = true;
          else for (let j = 0; j < n; j++) if (j !== i && fm[j] && fd[j] === fd[i]) { bad = true; break; }
          if (bad) drop.push(i);
        }
        if (!drop.length) break;
        for (const i of drop) fm[i] = 0;
      }
      for (let i = 0; i < n; i++) occ[ns[i]] = -1;
      for (let i = 0; i < n; i++) {
        if (!L.ferry[i]) continue;
        if (fm[i]) ns[i] = fd[i]; else ns[n + i] = (ns[n + i] + 2) & 3;
      }
    }
    return { s: ns, ev };
  }

  function isWin(L, s) {
    for (let i = 0; i < L.n; i++) if (!L.ferry[i] && s[i] !== L.tgt[i]) return false;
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

  return { DX, DY, DIRS, FLOOR, WALL, ROT, SPLIT, GATE, SWITCH, CUR, BRIDGE, EV, isCur,
    parse, initState, canon, reps, gateOpen, bridgeUp, step, isWin, key, solve, parseMove };
}));

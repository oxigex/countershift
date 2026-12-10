/* COUNTERSHIFT — rules engine.
 * Single source of truth: the game (browser), the generator and the validator (Node) all use this file.
 *
 * RULES
 * - Grid cells: '.' floor, '#' wall, 'R' rotate (clockwise), 'S' split, 'G' gate, 'K' switch.
 *   'x' is shore: it gives the basin its shape; the rules treat it as a wall, the picture as quay.
 * - Every block has a position, a direction (U/R/D/L), a group and its own target cell.
 * - A move = (group, +1 forward | -1 backward | 0 magnet, only on levels with a buoy). Every block of the group tries to step one cell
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
 * - Long boats (blocks with l: 2): cover two cells, the bow (x, y) and the stern behind it. They never
 *   turn, so a move enters one new cell at the leading end and leaves one at the other end; both rules
 *   of blocking apply to the cell entered. Their target (tx, ty) is where the bow must come to rest.
 *   Either half presses a switch and either half is hit by a ferry. A whirlpool does not turn them.
 *   Entering a cutter with the leading end frees them. A current takes hold when the leading end enters
 *   it and shifts the whole boat one cell (sideways too, if both new cells are free). A bridge lowered
 *   over one end never cuts it: only entering a lowered bridge is blocked, so the rest follows through.
 * - Mines '*': a move that would take any boat (or a current that would carry one) onto a mine blows up:
 *   the move does not happen (L.boom says where and which boat). In the game that boat is wrecked and the
 *   level starts over; the solver simply never makes such a move. A mine cannot be used to slip against.
 *   Ferries and sharks turn away from mines.
 * - Sharks (blocks with sh: 1): swim like ferries, one cell after every move, turning at obstacles, but
 *   they do not press switches. A boat driven into a shark, or a shark swimming into a boat, is a bite,
 *   treated like a mine (L.boom).
 * - Magnet buoys 'O' (solid, nothing enters their cell) give a third move, "magnet" (sign 0): every boat
 *   of the group that has a buoy in its row or column steps one cell towards the nearest one, whatever way
 *   its bow points (it does not turn). The pull passes over boats but not through walls, closed gates or
 *   lowered bridges; two buoys equally near cancel out. A long boat feels it with either half and moves
 *   whole. Mines and sharks in the way wreck it as usual.
 * - Silt channels 'C': open water that silts up behind the boats. A boat may sail onto a 'C' cell like onto any
 *   water; when a move leaves such a cell with nobody on it (a boat that follows into it in the same move keeps it
 *   open), it silts up for good and is a wall from then on. The silted cells are bits in the state. A silt
 *   channel is never a start or a berth (a boat on it would hide it).
 * - Water levels (the great canal): every water cell lies at level 0 or 1. '.' and everything else is level 0, '1'
 *   is raised water (level 1). A boat can only sail from a cell into a neighbour of the same level, so a raised
 *   basin is a wall to the low canal. 'L' and 'H' are lock chambers: all the chamber cells that touch form one
 *   chamber, which stands low ('L', level 0) or high ('H', level 1) at the start and carries its boats up or down.
 *   'P' (a pump, at level 0) and 'Q' (a pump at level 1) turn the chamber they touch: when a boat arrives on one,
 *   that chamber changes level after the move (two arrivals at once cancel). A chamber's level is one bit of
 *   the state. Levels are read at the start of a move, so no boat crosses with a chamber while it changes.
 * - Order of a move: the group moves, tile effects, currents carry, bridges flip, ferries and sharks step, then
 *   the pumps turn their chambers and the silt closes behind whoever left it.
 * - Win: every block (ferries excepted) is on its own target.
 *
 * STATE: Int16Array [pos 0..n-1, dir 0..n-1, group 0..n-1, (bridge phase, only if the level has
 * bridges), (silt words: bit k = the k-th 'C' cell in reading order has silted up), (one word: bit c = lock chamber c is high)]; pos of a long boat is its bow; group label = smallest block index in it; a ferry is its
 * own group.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CS = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const DIRS = 'URDL';
  const FLOOR = 0, WALL = 1, ROT = 2, SPLIT = 3, GATE = 4, SWITCH = 5, CUR = 6, BRIDGE = 10, MINE = 11, BUOY = 12, SILT = 13, LOCK = 14, PUMP = 15; // CUR..CUR+3 = currents U R D L
  const TILE = { '.': FLOOR, '#': WALL, 'R': ROT, 'S': SPLIT, 'G': GATE, 'K': SWITCH, '^': CUR, '>': CUR + 1, 'v': CUR + 2, '<': CUR + 3, 'B': BRIDGE, '*': MINE, 'O': BUOY, 'x': WALL, 'C': SILT, '1': FLOOR, 'L': LOCK, 'H': LOCK, 'P': PUMP, 'Q': PUMP };
  const EV = { SLIP: 1, BLOCK: 2, GATE: 4, ROT: 8, SPLIT: 16, CURRENT: 32, BRIDGE: 64, FERRY: 128, LONG: 256, MAGNET: 512, SILT: 1024, LOCK: 2048 };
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
    const n = level.blocks.length, tgt = new Int16Array(n), ferry = new Uint8Array(n), long = new Uint8Array(n), shark = new Uint8Array(n);
    // a shark is a ferry as far as the player is concerned (not steered, no berth), with teeth
    level.blocks.forEach((b, i) => { if (b.f || b.sh) { ferry[i] = 1; tgt[i] = -1; } else tgt[i] = b.ty * w + b.tx; if (b.sh) shark[i] = 1; if (b.l === 2) long[i] = 1; });
    const hasBridge = cells.includes(BRIDGE), hasFerry = ferry.includes(1), hasCur = cells.some(t => t >= CUR && t < CUR + 4);
    const hasBuoy = cells.includes(BUOY);
    const siltIdx = new Int16Array(w * h).fill(-1), siltCells = [];
    for (let q = 0; q < w * h; q++) if (cells[q] === SILT) { siltIdx[q] = siltCells.length; siltCells.push(q); }
    const nC = siltCells.length, siltAt = 3 * n + (hasBridge ? 1 : 0), words = Math.ceil(nC / 15);
    // water levels: fixed level of every cell, lock chambers (touching 'L'/'H' cells) and the chambers each pump turns
    const lvl = new Uint8Array(w * h), comp = new Int8Array(w * h).fill(-1), pumpComps = new Map();
    let lockStart = 0, nComp = 0;
    for (let q = 0; q < w * h; q++) { const ch = grid[(q / w) | 0][q % w]; if (ch === '1' || ch === 'Q') lvl[q] = 1; }
    for (let q = 0; q < w * h; q++) {
      if (cells[q] !== LOCK || comp[q] >= 0) continue;
      if (nComp >= 15) throw new Error('more than 15 lock chambers');
      const high = grid[(q / w) | 0][q % w] === 'H', stack = [q]; comp[q] = nComp;
      while (stack.length) {
        const p = stack.pop(), x = p % w, y = (p / w) | 0;
        for (let d = 0; d < 4; d++) {
          const nx = x + DX[d], ny = y + DY[d];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const r = ny * w + nx;
          if (cells[r] !== LOCK || comp[r] >= 0) continue;
          if ((grid[ny][nx] === 'H') !== high) throw new Error('a lock chamber starts both low and high');
          comp[r] = nComp; stack.push(r);
        }
      }
      if (high) lockStart |= 1 << nComp;
      nComp++;
    }
    for (let q = 0; q < w * h; q++) {
      if (cells[q] !== PUMP) continue;
      const x = q % w, y = (q / w) | 0, set = new Set();
      for (let d = 0; d < 4; d++) { const nx = x + DX[d], ny = y + DY[d]; if (nx >= 0 && ny >= 0 && nx < w && ny < h && comp[ny * w + nx] >= 0) set.add(comp[ny * w + nx]); }
      if (!set.size) throw new Error('a pump touches no lock chamber');
      pumpComps.set(q, [...set].reduce((m, c) => m | (1 << c), 0));
    }
    const hasLocks = nComp > 0, lockAt = siltAt + words, hasLevels = hasLocks || lvl.includes(1);
    return { w, h, n, hasLocks, hasLevels, lvl, comp, pumpComps, lockAt, lockStart, hasSilt: nC > 0, siltIdx, siltCells, siltAt, cells, tgt, ferry, shark, hasBuoy, moves: hasBuoy ? [1, -1, 0] : [1, -1], boom: null, hasShark: shark.includes(1), long, hasLong: long.includes(1), hasBridge, hasFerry, hasCur, len: 3 * n + (hasBridge ? 1 : 0) + words + (hasLocks ? 1 : 0), occ: new Int16Array(w * h).fill(-1), level };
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
    if (L.hasLocks) s[L.lockAt] = L.lockStart;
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

  // Has the silt channel at cell q closed? (the state keeps 15 cells per word)
  function silted(L, s, q) { const k = L.siltIdx[q]; return k >= 0 && (s[L.siltAt + ((k / 15) | 0)] >> (k % 15) & 1) === 1; }

  // The water level of cell q (0 or 1): fixed, or that of its lock chamber
  function levelOf(L, s, q) { const c = L.comp[q]; return c >= 0 ? (s[L.lockAt] >> c) & 1 : L.lvl[q]; }

  // The cell under the stern of block i (-1 for a short boat). A long boat never turns.
  function rear(L, s, i) {
    if (!L.long[i]) return -1;
    const d = s[L.n + i];
    return s[i] - DX[d] - DY[d] * L.w;
  }

  function gateOpen(L, s) {
    for (let i = 0; i < L.n; i++) if (!L.shark[i] && (L.cells[s[i]] === SWITCH || (L.long[i] && L.cells[rear(L, s, i)] === SWITCH))) return true;
    return false;
  }

  // The way the magnet pulls block i (0..3), or -1: the nearest buoy straight up, right, down or left.
  function pullDir(L, s, i, open, up) {
    const w = L.w, h = L.h, c = L.cells, back = rear(L, s, i);
    let best = -1, dist = 1e9, tie = false;
    for (const p of back < 0 ? [s[i]] : [s[i], back]) {
      for (let d = 0; d < 4; d++) {
        let x = p % w + DX[d], y = ((p / w) | 0) + DY[d];
        for (let k = 1; x >= 0 && y >= 0 && x < w && y < h; k++, x += DX[d], y += DY[d]) {
          const t = c[y * w + x];
          if (t === BUOY) {
            if (k < dist) { dist = k; best = d; tie = false; } else if (k === dist && d !== best) tie = true;
            break;
          }
          if (t === WALL || (t === GATE && !open) || (t === BRIDGE && !up) || (L.hasSilt && silted(L, s, y * w + x))) break;
        }
      }
    }
    return tie ? -1 : best;
  }
  const pull = (L, s, i) => (L.hasBuoy && !L.ferry[i] ? pullDir(L, s, i, gateOpen(L, s), bridgeUp(L, s)) : -1);

  // Which movers really move: a mover is held back if a cell it wants to enter (a1, a2) is taken by a
  // boat that stays or does not leave that cell, is wanted by another mover, or if two boats would swap.
  // v1, v2 are the cells a mover leaves. Repeated until nothing changes, so block order never matters.
  function settle(n, mv, a1, a2, v1, v2, occ, held) {
    for (;;) {
      const drop = [];
      for (let i = 0; i < n; i++) {
        if (!mv[i]) continue;
        let bad = false;
        for (let k = 0; k < 2 && !bad; k++) {
          const e = k ? a2[i] : a1[i];
          if (e < 0) continue;
          const q = occ[e];
          if (q >= 0 && q !== i) {
            if (!mv[q]) { bad = true; if (held) held(i, q); }
            else if (v1[q] !== e && v2[q] !== e) bad = true;
            else if (a1[q] === v1[i] || (v2[i] >= 0 && a1[q] === v2[i]) || (a2[q] >= 0 && (a2[q] === v1[i] || a2[q] === v2[i]))) bad = true;
          }
          if (!bad) for (let j = 0; j < n; j++) if (j !== i && mv[j] && (a1[j] === e || a2[j] === e)) { bad = true; break; }
        }
        if (bad) drop.push(i);
      }
      if (!drop.length) return;
      for (const i of drop) mv[i] = 0;
    }
  }

  // Returns { s: newState, ev: event bits }, or null when nothing can move or the move would end in a
  // mine or a shark (then L.boom = { kind: 'mine' | 'shark', cell }).
  function step(L, s, rep, sign) {
    const n = L.n, w = L.w, h = L.h, c = L.cells, occ = L.occ, o = 2 * n, long = L.long, shark = L.shark;
    L.boom = null;
    const grp = s[o + rep], up = bridgeUp(L, s);
    let open = false, size = 0;
    for (let i = 0; i < n; i++) {
      occ[s[i]] = i;
      if (c[s[i]] === SWITCH && !shark[i]) open = true;
      if (long[i]) { const r = rear(L, s, i); occ[r] = i; if (c[r] === SWITCH) open = true; }
      if (s[o + i] === grp) size++;
    }
    const clearOcc = st => { for (let i = 0; i < n; i++) { occ[st[i]] = -1; if (long[i]) occ[rear(L, st, i)] = -1; } };
    const blow = (kind, cell, st, who) => { clearOcc(st); L.boom = { kind, cell, who }; return null; };
    // the cell one step from p, or -1 if the grid ends there or the tile is shut
    const into = (p, dx, dy, isOpen, isUp) => {
      const x = p % w + dx, y = ((p / w) | 0) + dy;
      if (x < 0 || y < 0 || x >= w || y >= h) return -1;
      const q = y * w + x, t = c[q];
      return t === WALL || t === BUOY || (t === GATE && !isOpen) || (t === BRIDGE && !isUp) || (t === SILT && silted(L, s, q)) || (L.hasLevels && levelOf(L, s, p) !== levelOf(L, s, q)) ? -1 : q;
    };
    const mv = new Uint8Array(n), dst = new Int16Array(n).fill(-1);
    const a1 = new Int16Array(n).fill(-1), a2 = new Int16Array(n).fill(-1), v1 = new Int16Array(n).fill(-1), v2 = new Int16Array(n).fill(-1);
    let ev = 0, stuck = 0;
    for (let i = 0; i < n; i++) {
      if (s[o + i] !== grp) continue;
      // which way this boat is moving: along its bow (or against it), or towards the buoy
      const bow = s[n + i], d = sign ? (sign > 0 ? bow : (bow + 2) & 3) : pullDir(L, s, i, open, up);
      if (d < 0) { stuck++; continue; }
      const dx = DX[d], dy = DY[d], back = long[i] ? rear(L, s, i) : -1;
      if (long[i] && (d & 1) !== (bow & 1)) { // a barge drawn sideways: both halves need the way
        const e = into(s[i], dx, dy, open, up), e2 = into(back, dx, dy, open, up);
        if (e < 0 || e2 < 0) { stuck++; continue; }
        for (const q of [e, e2]) { if (c[q] === MINE) return blow('mine', q, s, i); if (occ[q] >= 0 && shark[occ[q]]) return blow('shark', q, s, i); }
        mv[i] = 1; a1[i] = e; a2[i] = e2; v1[i] = s[i]; v2[i] = back; dst[i] = e;
        continue;
      }
      // the leading end enters, the other end leaves
      const lead = long[i] && d !== bow ? back : s[i];
      const e = into(lead, dx, dy, open, up);
      if (e < 0) { stuck++; continue; }
      if (c[e] === MINE) return blow('mine', e, s, i);
      if (occ[e] >= 0 && shark[occ[e]]) return blow('shark', e, s, i);
      mv[i] = 1; a1[i] = e;
      v1[i] = long[i] ? (d === bow ? back : s[i]) : s[i];
      dst[i] = long[i] ? s[i] + dx + dy * w : e; // the new bow
    }
    settle(n, mv, a1, a2, v1, v2, occ, (i, q) => { if (s[o + q] !== grp) ev |= L.ferry[q] ? EV.BLOCK | EV.FERRY : EV.BLOCK; });
    clearOcc(s);
    let moved = 0, wanted = 0;
    for (let i = 0; i < n; i++) { moved += mv[i]; if (s[o + i] === grp) wanted++; }
    stuck = wanted - moved;
    if (!moved) return null;
    if (stuck && size > 1) ev |= EV.SLIP;
    if (sign === 0) ev |= EV.MAGNET;
    const ns = s.slice();
    let split = false, lockFlip = 0;
    // block i's bow is now at p; e (and e2) are the cells it has just entered
    const arrive = (i, p, e, e2) => {
      ns[i] = p;
      if (long[i]) ev |= EV.LONG;
      for (let k = 0; k < 2; k++) {
        const q = k ? e2 : e;
        if (q < 0) continue;
        const t = c[q];
        if (t === ROT) { if (!long[i]) { ns[n + i] = (ns[n + i] + 1) & 3; ev |= EV.ROT; } }
        else if (t === SPLIT) {
          let sz = 0; for (let j = 0; j < n; j++) if (ns[o + j] === ns[o + i]) sz++;
          if (sz > 1) { ns[o + i] = 64 + i; split = true; ev |= EV.SPLIT; }
        } else if (t === PUMP) lockFlip ^= L.pumpComps.get(q) || 0;
        else if (t === GATE) ev |= EV.GATE;
        else if (t === BRIDGE) ev |= EV.BRIDGE;
      }
    };
    for (let i = 0; i < n; i++) if (mv[i]) arrive(i, dst[i], a1[i], a2[i]);
    // currents carry the blocks whose leading end just arrived on them, one more cell, all together
    if (L.hasCur) {
      let any = false;
      const cm = new Uint8Array(n), cd = new Int16Array(n).fill(-1), led = a1.slice();
      for (let i = 0; i < n; i++) if (a2[i] >= 0 && !isCur(c[a1[i]])) led[i] = a2[i];
      a1.fill(-1); a2.fill(-1); v1.fill(-1); v2.fill(-1);
      const openNow = gateOpen(L, ns);
      for (let i = 0; i < n; i++) {
        if (!mv[i] || !isCur(c[led[i]])) continue;
        const d = c[led[i]] - CUR, dx = DX[d], dy = DY[d];
        any = true;
        const front = ns[i], back = long[i] ? rear(L, ns, i) : -1;
        const nfp = front + dx + dy * w;
        if (!long[i]) {
          if (into(front, dx, dy, openNow, up) < 0) continue;
          cm[i] = 1; cd[i] = nfp; a1[i] = nfp; v1[i] = front;
          continue;
        }
        const bx = back % w + dx, by = ((back / w) | 0) + dy, fx = front % w + dx, fy = ((front / w) | 0) + dy;
        if (bx < 0 || by < 0 || bx >= w || by >= h || fx < 0 || fy < 0 || fx >= w || fy >= h) continue;
        const nbp = back + dx + dy * w;
        const shut = q => { const t = c[q]; return t === WALL || t === BUOY || (t === GATE && !openNow) || (t === BRIDGE && !up) || (t === SILT && silted(L, s, q)) || (L.hasLevels && levelOf(L, s, q) !== levelOf(L, s, front)); };
        let blockedByTile = false;
        const enter = [];
        for (const q of [nfp, nbp]) if (q !== front && q !== back) { if (shut(q)) blockedByTile = true; enter.push(q); }
        if (blockedByTile) continue;
        cm[i] = 1; cd[i] = nfp;
        a1[i] = enter[0]; a2[i] = enter.length > 1 ? enter[1] : -1;
        const leave = [front, back].filter(q => q !== nfp && q !== nbp);
        v1[i] = leave[0]; v2[i] = leave.length > 1 ? leave[1] : -1;
      }
      if (any) {
        ev |= EV.CURRENT;
        for (let i = 0; i < n; i++) { occ[ns[i]] = i; if (long[i]) occ[rear(L, ns, i)] = i; }
        for (let i = 0; i < n; i++) {
          if (!cm[i]) continue;
          for (const q of [a1[i], a2[i]]) {
            if (q < 0) continue;
            if (c[q] === MINE) return blow('mine', q, ns, i);
            if (occ[q] >= 0 && shark[occ[q]]) return blow('shark', q, ns, i);
          }
        }
        settle(n, cm, a1, a2, v1, v2, occ, null);
        clearOcc(ns);
        for (let i = 0; i < n; i++) if (cm[i]) arrive(i, cd[i], a1[i], a2[i]);
      }
    }
    if (split) canon(n, ns);
    // the world turns: bridges flip, then ferries step (or turn around)
    let up2 = up;
    if (L.hasBridge) { ns[3 * n] ^= 1; up2 = ns[3 * n] === 0; }
    if (L.hasFerry) {
      const open2 = gateOpen(L, ns);
      const fm = new Uint8Array(n), fd = new Int16Array(n).fill(-1), fv = new Int16Array(n).fill(-1), none = new Int16Array(n).fill(-1);
      for (let i = 0; i < n; i++) {
        if (!L.ferry[i]) continue;
        const d = ns[n + i], q = into(ns[i], DX[d], DY[d], open2, up2);
        if (q < 0 || c[q] === MINE) continue;
        fm[i] = 1; fd[i] = q; fv[i] = ns[i];
      }
      for (let i = 0; i < n; i++) { occ[ns[i]] = i; if (long[i]) occ[rear(L, ns, i)] = i; }
      // a shark whose way leads into a boat bites
      for (let i = 0; i < n; i++) if (fm[i] && shark[i] && occ[fd[i]] >= 0 && !L.ferry[occ[fd[i]]]) return blow('shark', fd[i], ns, occ[fd[i]]);
      settle(n, fm, fd, none, fv, none, occ, (i, q) => { if (!L.ferry[q]) ev |= EV.FERRY; });
      clearOcc(ns);
      for (let i = 0; i < n; i++) {
        if (!L.ferry[i]) continue;
        if (fm[i]) ns[i] = fd[i]; else ns[n + i] = (ns[n + i] + 2) & 3;
      }
    }
    if (lockFlip) { ns[L.lockAt] ^= lockFlip; ev |= EV.LOCK; }
    // the silt closes behind whoever left it
    let closed = null;
    if (L.hasSilt) {
      const before = new Set(), after = new Set();
      for (let i = 0; i < n; i++) {
        before.add(s[i]); after.add(ns[i]);
        if (long[i]) { before.add(rear(L, s, i)); after.add(rear(L, ns, i)); }
      }
      for (let k = 0; k < L.siltCells.length; k++) {
        const q = L.siltCells[k], wd = L.siltAt + ((k / 15) | 0);
        if (!(ns[wd] >> (k % 15) & 1) && before.has(q) && !after.has(q)) { ns[wd] |= 1 << (k % 15); (closed = closed || []).push(q); }
      }
      if (closed) ev |= EV.SILT;
    }
    return { s: ns, ev, silt: closed };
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
      for (const r of reps(L, s)) for (const sg of L.moves) {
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

  // Solution moves are stored as "<rep><+|-|o>", e.g. "0+" = group of block 0, forward; "o" = magnet.
  function parseMove(m) { const c = m[m.length - 1]; return [parseInt(m, 10), c === '-' ? -1 : c === 'o' ? 0 : 1]; }

  return { DX, DY, DIRS, FLOOR, WALL, ROT, SPLIT, GATE, SWITCH, CUR, BRIDGE, MINE, BUOY, EV, isCur, pull,
    parse, initState, canon, reps, rear, gateOpen, bridgeUp, silted, levelOf, SILT, LOCK, PUMP, step, isWin, key, solve, parseMove };
}));

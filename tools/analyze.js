'use strict';
// Solver-based puzzle analysis shared by generate.js and validate.js.
const E = require('../engine.js');

// Full reachable state graph from s0 (BFS). Returns null if it exceeds cap states.
// edges[i] is a flat array: [to, rep, sign, ev, to, rep, sign, ev, ...]
function explore(L, s0, cap) {
  const states = [s0], dist = [0], edges = [], idx = new Map([[E.key(s0), 0]]);
  for (let i = 0; i < states.length; i++) {
    const s = states[i], out = [];
    for (const r of E.reps(L, s)) for (const sg of L.moves) {
      const res = E.step(L, s, r, sg);
      if (!res) continue;
      const k = E.key(res.s);
      let j = idx.get(k);
      if (j === undefined) {
        if (states.length >= cap) return null;
        j = states.length; idx.set(k, j); states.push(res.s); dist.push(dist[i] + 1);
      }
      out.push(j, r, sg, res.ev);
    }
    edges.push(out);
  }
  return { states, dist, edges };
}

function posKey(s, n) { return String.fromCharCode.apply(null, s.subarray(0, n)); }

// Sum of Manhattan distances of blocks to their targets (what a player "sees" as progress).
function heur(L, s) {
  let t = 0;
  for (let i = 0; i < L.n; i++) {
    if (L.ferry[i]) continue;
    const p = s[i], q = L.tgt[i];
    t += Math.abs(p % L.w - q % L.w) + Math.abs(((p / L.w) | 0) - ((q / L.w) | 0));
  }
  return t;
}

function goalDistances(L, G) {
  const N = G.states.length, rev = new Array(N);
  for (let i = 0; i < N; i++) rev[i] = [];
  for (let i = 0; i < N; i++) { const o = G.edges[i]; for (let k = 0; k < o.length; k += 4) rev[o[k]].push(i); }
  const dg = new Int32Array(N).fill(-1), q = [];
  for (let i = 0; i < N; i++) if (E.isWin(L, G.states[i])) { dg[i] = 0; q.push(i); }
  for (let hd = 0; hd < q.length; hd++) {
    const j = q[hd];
    for (const i of rev[j]) if (dg[i] < 0) { dg[i] = dg[j] + 1; q.push(i); }
  }
  return dg;
}

function reachesGoal(L, G, allow) {
  const N = G.states.length, seen = new Uint8Array(N), q = [0];
  seen[0] = 1;
  for (let hd = 0; hd < q.length; hd++) {
    const i = q[hd];
    if (E.isWin(L, G.states[i])) return true;
    const o = G.edges[i];
    for (let k = 0; k < o.length; k += 4) {
      const j = o[k];
      if (!seen[j] && allow(i, j)) { seen[j] = 1; q.push(j); }
    }
  }
  return false;
}

// Probability that uniformly random play (no-op moves excluded) solves the level within K moves.
// High value = the level falls to trial and error.
function randomWin(L, G, K) {
  const N = G.states.length, win = new Uint8Array(N);
  let p = new Float64Array(N), q = new Float64Array(N);
  for (let i = 0; i < N; i++) if (E.isWin(L, G.states[i])) { win[i] = 1; p[i] = 1; }
  for (let k = 0; k < K; k++) {
    for (let i = 0; i < N; i++) {
      if (win[i]) { q[i] = 1; continue; }
      const o = G.edges[i], m = o.length / 4;
      let sum = 0;
      for (let e = 0; e < o.length; e += 4) sum += p[o[e]];
      q[i] = m ? sum / m : 0;
    }
    [p, q] = [q, p];
  }
  return p[0];
}

// A naive player: always takes the unvisited next state closest to the targets (sum of distances).
// True if that alone solves the level within 2 × optimal moves.
function greedyWins(L, G, H, len) {
  const seen = new Uint8Array(G.states.length);
  let cur = 0;
  seen[0] = 1;
  for (let k = 0; k < 2 * len; k++) {
    const o = G.edges[cur];
    let best = -1, bh = Infinity;
    for (let e = 0; e < o.length; e += 4) { const j = o[e]; if (!seen[j] && H[j] < bh) { bh = H[j]; best = j; } }
    if (best < 0) return false;
    cur = best; seen[cur] = 1;
    if (E.isWin(L, G.states[cur])) return true;
  }
  return false;
}

// A thoughtful player: best-first search that always looks next at the most promising position seen
// so far (smallest total distance to the targets), never twice. effort = positions looked at before the
// solution turns up. A high count means the obvious direction keeps failing and real planning is needed.
function searchEffort(L, G, H) {
  const N = G.states.length, seen = new Uint8Array(N), heap = [];
  const push = (i, k) => { heap.push([H[i], k, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] < heap[c][0] || (heap[p][0] === heap[c][0] && heap[p][1] <= heap[c][1])) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; const lt = (a, b) => heap[a][0] < heap[b][0] || (heap[a][0] === heap[b][0] && heap[a][1] < heap[b][1]); if (l < heap.length && lt(l, m)) m = l; if (r < heap.length && lt(r, m)) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  let k = 0, looked = 0;
  push(0, k++); seen[0] = 1;
  while (heap.length) {
    const [, , i] = pop(); looked++;
    if (E.isWin(L, G.states[i])) return looked;
    const o = G.edges[i];
    for (let e = 0; e < o.length; e += 4) { const j = o[e]; if (!seen[j]) { seen[j] = 1; push(j, k++); } }
  }
  return looked;
}
// How far every solution has to move away from the goal: the smallest possible peak of the total distance
// to the targets over all solutions, minus the starting distance (bottleneck shortest path).
function requiredRise(L, G, H) {
  const N = G.states.length, best = new Int32Array(N).fill(1 << 30), done = new Uint8Array(N);
  best[0] = H[0];
  const buckets = []; const add = (v, i) => { (buckets[v] = buckets[v] || []).push(i); };
  add(H[0], 0);
  for (let v = 0; v < buckets.length; v++) {
    const b = buckets[v]; if (!b) continue;
    for (let q = 0; q < b.length; q++) {
      const i = b[q]; if (done[i] || best[i] !== v) continue; done[i] = 1;
      if (E.isWin(L, G.states[i])) return v - H[0];
      const o = G.edges[i];
      for (let e = 0; e < o.length; e += 4) { const j = o[e], nv = Math.max(v, H[j]); if (nv < best[j]) { best[j] = nv; add(nv, j); } }
    }
  }
  return 0;
}

// The fewest times ANY shortest solution has to change which group it moves. This is what a player feels
// as juggling: a solution that presses one button over and over is easy however long it is.
function minSwitches(L, G, dg) {
  const memo = new Map();
  const go = (i, last) => {
    if (dg[i] === 0) return 0;
    const k = i * 16 + last + 1;
    let v = memo.get(k);
    if (v !== undefined) return v;
    v = 1e9;
    const o = G.edges[i];
    for (let e = 0; e < o.length; e += 4) {
      const j = o[e];
      if (dg[j] !== dg[i] - 1) continue;
      v = Math.min(v, (last >= 0 && o[e + 1] !== last ? 1 : 0) + go(j, o[e + 1]));
    }
    memo.set(k, v);
    return v;
  };
  return go(0, -1);
}

// For every state: the fewest group changes among the shortest paths from the start to it (BFS order, so
// one forward pass). Lets the generator pick the targets that need the most juggling on a board.
function switchesTo(L, G) {
  const N = G.states.length, K = L.n, f = new Uint8Array(N * K).fill(255), best = new Uint8Array(N).fill(255);
  best[0] = 0;
  for (let i = 0; i < N; i++) {
    const o = G.edges[i], base = i * K;
    for (let e = 0; e < o.length; e += 4) {
      const j = o[e], r = o[e + 1];
      if (G.dist[j] !== G.dist[i] + 1) continue;
      let v = 255;
      if (i === 0) v = 0;
      else for (let k = 0; k < K; k++) { const c = f[base + k]; if (c !== 255) v = Math.min(v, c + (k === r ? 0 : 1)); }
      if (v < f[j * K + r]) f[j * K + r] = v;
      if (v < best[j]) best[j] = v;
    }
  }
  return best;
}

const MECH = [['slip', E.EV.SLIP], ['blocker', E.EV.BLOCK], ['gate', E.EV.GATE], ['rotate', E.EV.ROT], ['split', E.EV.SPLIT],
  ['current', E.EV.CURRENT], ['bridge', E.EV.BRIDGE], ['ferry', E.EV.FERRY], ['long', E.EV.LONG], ['magnet', E.EV.MAGNET]];
const clamp = v => Math.max(0, Math.min(1, v));

/* Difficulty features (all derived from the complete state graph):
 * len          optimal solution length (proven: full graph)
 * decisionBits sum over the witness of log2(available moves / optimal moves) — how much choosing it takes
 * deceptive    tempting wrong moves on the witness: non-optimal moves that look like progress
 *              (reduce total distance) or lead to a dead state
 * forcedSteps  steps where exactly one of several moves is optimal (order matters)
 * mechanics    distinct mechanic events in the witness (slip, blocker, gate, rotate, split)
 * detour       1 = a block must leave its target (proven), 0.8 = total distance must rise at some point
 *              (proven), 0.3 = witness rises but it is avoidable, 0 = none
 * states       reachable state count
 * families     strategy families present (balancing, sequence, sacrifice, system)
 * Weights are engineering assumptions, not human measurements. */
function analyze(L, G) {
  const N = G.states.length, n = L.n, S = G.states, tgt = L.tgt;
  const dg = goalDistances(L, G);
  if (dg[0] <= 0) return null;
  const H = new Int32Array(N);
  for (let i = 0; i < N; i++) H[i] = heur(L, S[i]);
  let cur = 0, bits = 0, forced = 0, decept = 0, evAll = 0, detourOnPath = false;
  const moved = new Uint8Array(n), solution = [];
  while (dg[cur] > 0) {
    const o = G.edges[cur];
    let avail = 0, opt = 0, nxt = -1, rep = 0, sg = 0, ev = 0;
    for (let k = 0; k < o.length; k += 4) {
      const j = o[k];
      avail++;
      if (dg[j] === dg[cur] - 1) {
        opt++;
        if (nxt < 0) { nxt = j; rep = o[k + 1]; sg = o[k + 2]; ev = o[k + 3]; }
      } else if (dg[j] < 0 || H[j] < H[cur]) decept++;
    }
    bits += Math.log2(avail / opt);
    if (opt === 1 && avail > 1) forced++;
    evAll |= ev;
    if (H[nxt] > H[cur]) detourOnPath = true;
    for (let i = 0; i < n; i++) if (S[cur][i] !== S[nxt][i]) moved[i] = 1;
    solution.push(rep + (sg > 0 ? '+' : sg < 0 ? '-' : 'o'));
    cur = nxt;
  }
  const len = dg[0];
  const detourNeeded = !reachesGoal(L, G, (i, j) => H[j] <= H[i]);
  const sacrificeNeeded = !reachesGoal(L, G, (i, j) => {
    const a = S[i], b = S[j];
    for (let k = 0; k < n; k++) if (!L.ferry[k] && a[k] === tgt[k] && b[k] !== tgt[k]) return false;
    return true;
  });
  const s0 = S[0];
  const groups = E.reps(L, s0).length;
  const mechanics = [];
  for (let i = 0; i < n; i++) if (s0[2 * n + i] !== i) { mechanics.push('link'); break; }
  let mechCount = 0;
  for (const [name, b] of MECH) if (evAll & b) { mechanics.push(name); mechCount++; }
  const fam = {
    balancing: !!(evAll & E.EV.SLIP),
    sequence: !!(evAll & (E.EV.GATE | E.EV.BLOCK)) || (groups > 1 && forced / len >= 0.5),
    sacrifice: sacrificeNeeded || detourNeeded,
    system: !!(evAll & (E.EV.ROT | E.EV.SPLIT | E.EV.CURRENT | E.EV.BRIDGE | E.EV.FERRY)),
  };
  const family = fam.system ? 'system'
    : sacrificeNeeded ? 'sacrifice'
    : (evAll & (E.EV.GATE | E.EV.BLOCK)) ? 'sequence'
    : (evAll & E.EV.SLIP) ? 'balancing'
    : fam.sequence ? 'sequence'
    : detourNeeded ? 'sacrifice' : 'balancing';
  const nFam = Object.values(fam).filter(Boolean).length;
  const detour = sacrificeNeeded ? 1 : detourNeeded ? 0.8 : detourOnPath ? 0.3 : 0;
  const raw = 100 * (
    0.20 * clamp(len / 22) +
    0.20 * clamp(bits / 30) +
    0.15 * clamp(decept / 15) +
    0.15 * clamp(forced / 20) +
    0.10 * clamp(mechCount / 5) +
    0.10 * detour +
    0.05 * clamp(Math.log10(N) / 6) +
    0.05 * nFam / 4);
  const greedy = greedyWins(L, G, H, len);
  const random40 = randomWin(L, G, 40);
  const effort = searchEffort(L, G, H), rise = requiredRise(L, G, H);
  // witness regress: the largest step back from the best progress reached so far along the solution
  let regress = 0; { let c = 0, lo = H[0]; for (const _ of solution) { void _; let nx = -1; const o = G.edges[c]; for (let k = 0; k < o.length; k += 4) if (dg[o[k]] === dg[c] - 1) { nx = o[k]; break; } c = nx; regress = Math.max(regress, H[c] - lo); lo = Math.min(lo, H[c]); } }
  const switches = minSwitches(L, G, dg);
  // dead ends, as in Sokoban: positions from which the level can no longer be solved (restart needed)
  let dead = 0; for (let i = 0; i < N; i++) if (dg[i] < 0) dead++;
  // the "mind" score (0-100): how much thinking a level asks for. v5: what a player feels first is how
  // many groups there are to choose from and how often the solution has to change between them; search
  // effort, backtracking, wrong-looking moves and length come after.
  const mind = 100 * (
    0.24 * clamp(switches / 14) +
    0.14 * clamp((groups - 1) / 4) +
    0.22 * clamp(Math.log10(Math.max(1, effort)) / 4) +
    0.10 * clamp(Math.max(rise, regress * 0.7) / 8) +
    0.10 * clamp(len / 28) +
    0.08 * clamp(bits / 40) +
    0.06 * clamp(decept / 20) +
    0.03 * detour +
    0.03 * clamp(mechCount / 5));
  return {
    len, solution, raw: Math.round(raw * 10) / 10, family, families: fam, mechanics, greedy, random40,
    features: { len, decisionBits: +bits.toFixed(2), deceptive: decept, forcedSteps: forced,
      mechanics: mechCount, detour, states: N, families: nFam, groups,
      greedySolves: greedy, randomSolve40: +random40.toFixed(3), effort, rise, regress, switches, dead: +(dead / N).toFixed(3), mind: Math.round(mind * 10) / 10 },
    mind: Math.round(mind * 10) / 10,
    movedAll: moved.every((v, i) => v === 1 || L.ferry[i]), sacrificeNeeded, detourNeeded,
  };
}

function solveLen(level, cap) {
  const L = E.parse(level);
  const r = E.solve(L, E.initState(L), cap);
  return r.status === 'solved' ? r.path.length : r.status === 'cap' ? -2 : -1;
}

function withGrid(level, fn) {
  return { ...level, grid: level.grid.map((row, y) => [...row].map((c, x) => fn(c, x, y)).join('')) };
}

// Every special tile must change the puzzle: removing it must change the optimal length or solvability.
// Returns a list of problems (empty = every tile matters).
function tileProblems(level, len, cap = 80000) {
  const bad = [];
  level.grid.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== 'R' && c !== 'S') return;
    const r = solveLen(withGrid(level, (cc, xx, yy) => (xx === x && yy === y ? '.' : cc)), cap);
    if (r === len || r === -2) bad.push(`${c}@${x},${y} decorative`);
  }));
  if (level.grid.some(r => /[1LHPQ]/.test(r))) { // water levels must change the puzzle: on one flat level it is easier or different
    const flat = solveLen(withGrid(level, c => ('1LHPQ'.includes(c) ? '.' : c)), cap);
    if (flat === len || flat === -2) bad.push('levels: on flat water it changes nothing');
  }
  if (level.grid.some(r => r.includes('C'))) { // a silt channel must change the puzzle: as plain water it is easier or different
    const plain = solveLen(withGrid(level, c => (c === 'C' ? '.' : c)), cap);
    if (plain === len || plain === -2) bad.push('silt: as open water it changes nothing');
  }
  if (level.grid.some(r => r.includes('G'))) {
    const open = solveLen(withGrid(level, c => (c === 'G' ? '.' : c)), cap);
    const shut = solveLen(withGrid(level, c => (c === 'G' ? '#' : c)), cap);
    if (open === len || open === -2) bad.push('gate: closing it changes nothing');
    if (shut === len || shut === -2) bad.push('gate: passing it is not needed');
  }
  level.grid.forEach((row, y) => [...row].forEach((c, x) => {
    if (!'^>v<'.includes(c)) return;
    const r = solveLen(withGrid(level, (cc, xx, yy) => (xx === x && yy === y ? '.' : cc)), cap);
    if (r === len || r === -2) bad.push(`current ${c}@${x},${y} decorative`);
  }));
  if (level.grid.some(r => r.includes('B'))) {
    const up = solveLen(withGrid(level, c => (c === 'B' ? '.' : c)), cap);
    const down = solveLen(withGrid(level, c => (c === 'B' ? '#' : c)), cap);
    if (up === len || up === -2) bad.push('bridge: a bridge that never lowers changes nothing');
    if (down === len || down === -2) bad.push('bridge: passing under it is not needed');
  }
  level.blocks.forEach((b, i) => {
    if (!b.f) return;
    const blocks = level.blocks.filter((_, j) => j !== i).map(bb => ({ ...bb }));
    // group labels are block indices: shift those after the removed ferry
    blocks.forEach(bb => { if (bb.g > i) bb.g--; });
    const r = solveLen({ ...level, blocks }, cap);
    if (r === len || r === -2) bad.push(`ferry ${i} decorative`);
  });
  // every mine, magnet buoy and shark has to matter
  level.grid.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== '*' && c !== 'O') return;
    const r = solveLen(withGrid(level, (cc, xx, yy) => (xx === x && yy === y ? '.' : cc)), cap);
    if (r === len || r === -2) bad.push(`${c === 'O' ? 'buoy' : 'mine'}@${x},${y} decorative`);
  }));
  level.blocks.forEach((b, i) => {
    if (!b.sh) return;
    const blocks = level.blocks.filter((_, j) => j !== i).map(bb => ({ ...bb }));
    blocks.forEach(bb => { if (bb.g > i) bb.g--; });
    const r = solveLen({ ...level, blocks }, cap);
    if (r === len || r === -2) bad.push(`shark ${i} decorative`);
  });
  // a long boat must matter as a long boat: with only its bow half the puzzle has to change
  level.blocks.forEach((b, i) => {
    if (b.l !== 2) return;
    const blocks = level.blocks.map((bb, j) => { if (j !== i) return bb; const { l, ...short } = bb; return short; });
    const r = solveLen({ ...level, blocks }, cap);
    if (r === len || r === -2) bad.push(`long boat ${i} might as well be short`);
  });
  if (level.grid.some(r => r.includes('K')) !== level.grid.some(r => r.includes('G'))) bad.push('switch/gate mismatch');
  return bad;
}

// Canonical signature, identical for rotated (and, without rotate tiles, mirrored) copies.
function transform(lv, t) {
  let w = lv.grid[0].length, h = lv.grid.length;
  let cells = lv.grid.map(r => r.split(''));
  const bl = lv.blocks.map(b => ({ x: b.x, y: b.y, d: E.DIRS.indexOf(b.d), tx: b.f || b.sh ? -9 : b.tx, ty: b.f || b.sh ? -9 : b.ty, g: b.g, f: b.f ? 1 : b.sh ? 2 : 0, l: b.l === 2 ? 'L' : '' }));
  const ARR = '^>v<';
  if (t >= 4) {
    cells = cells.map(r => r.slice().reverse().map(c => (c === '>' ? '<' : c === '<' ? '>' : c)));
    bl.forEach(b => { b.x = w - 1 - b.x; b.tx = w - 1 - b.tx; if (b.d & 1) b.d ^= 2; });
  }
  for (let k = 0; k < (t & 3); k++) {
    const nc = [];
    for (let y2 = 0; y2 < w; y2++) { const row = []; for (let x2 = 0; x2 < h; x2++) { const c = cells[h - 1 - x2][y2], a = ARR.indexOf(c); row.push(a >= 0 ? ARR[(a + 1) & 3] : c); } nc.push(row); }
    cells = nc;
    bl.forEach(b => { [b.x, b.y] = [h - 1 - b.y, b.x]; [b.tx, b.ty] = [h - 1 - b.ty, b.tx]; b.d = (b.d + 1) & 3; });
    [w, h] = [h, w];
  }
  const groups = {};
  bl.forEach(b => { (groups[b.g] = groups[b.g] || []).push(b.f ? `F${b.f},${b.x},${b.y},${b.d}` : `${b.l}${b.x},${b.y},${b.d}>${b.tx},${b.ty}`); });
  const gs = Object.values(groups).map(g => g.sort().join(';')).sort();
  return cells.map(r => r.join('')).join('/') + '|' + gs.join('|');
}

function signature(level) {
  const hasRot = level.grid.some(r => r.includes('R'));
  let best = null;
  for (let t = 0; t < (hasRot ? 4 : 8); t++) {
    const v = transform(level, t);
    if (best === null || v < best) best = v;
  }
  return best;
}

module.exports = { switchesTo, explore, posKey, heur, analyze, solveLen, tileProblems, signature };

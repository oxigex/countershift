#!/usr/bin/env node
'use strict';
// Tugboat levels, made the way hard Sokoban puzzles are found. A board and a start are searched to the
// end (every position reachable by pushes; walking is free), the berths are put where they are farthest
// to reach, and the board is then changed a little at a time, keeping a change only if the puzzle does
// not get easier. Every puzzle kept on the way is measured:
//   pushes   fewest pushes
//   changes  fewest times the pushed barge changes, over all shortest solutions (juggling)
//   effort   positions a player who always tries what looks closest to home looks at before solving
//   traps    share of the pushes on the way that would make the level unsolvable (no way back)
//   rise     how far every solution has to move barges away from their berths first
// and a level is kept only if the rope matters: forbidding every push in which a tied barge is held
// back makes it unsolvable.
//   node tools/tug-gen.js [--jobs 9] [--minutes 12]     search, then pick (tug-levels.js)
//   node tools/tug-gen.js --pick                        only pick again from the pools
const fs = require('fs'), path = require('path');
const T = require('../tug.js');
const ROOT = path.join(__dirname, '..'), POOLS = path.join(__dirname, 'pools');
const ARGS = process.argv.slice(2);
const flag = (n, d) => { const i = ARGS.indexOf(n); return i >= 0 ? +ARGS[i + 1] : d; };
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- a board, numbered by its water cells ----------
function prepare(grid, groups) {
  const h = grid.length, w = grid[0].length, cells = [], nth = new Int16Array(w * h).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (grid[y][x] === '.') { nth[y * w + x] = cells.length; cells.push(y * w + x); }
  const F = cells.length, next = new Int16Array(F * 4).fill(-1);
  for (let k = 0; k < F; k++) for (let d = 0; d < 4; d++) {
    const x = cells[k] % w + DX[d], y = ((cells[k] / w) | 0) + DY[d];
    if (x >= 0 && y >= 0 && x < w && y < h) next[k * 4 + d] = nth[y * w + x];
  }
  const n = groups.length, mates = [];
  groups.forEach((g, i) => { (mates[g] = mates[g] || []).push(i); });
  const tx = new Int16Array(F), ty = new Int16Array(F);
  for (let k = 0; k < F; k++) { tx[k] = cells[k] % w; ty[k] = (cells[k] / w) | 0; }
  return { grid, w, h, cells, nth, F, next, n, groups, mates, tx, ty };
}

// ---------- every position reachable from a start ----------
// start: [tug, barge 0, barge 1, ...] as water-cell numbers. A state is the barges and the tug's cell
// (always next to a barge after a push). Breadth-first, so states come in order of pushes.
function explore(P, start, cap, noSlip) {
  const { F, n, next, groups, mates } = P, W = n + 1;
  let size = 1 << 15, pos = new Uint8Array(size * W), dist = new Uint8Array(size), par = new Int32Array(size);
  let hsize = 1 << 16, hkey = new Int32Array(hsize).fill(-1), hval = new Int32Array(hsize);
  let ecap = 1 << 18, eTo = new Int32Array(ecap), eInfo = new Uint8Array(ecap); // info: barge*8 + dir*2 + slip
  const eOff = [];
  let N = 0, E = 0;
  const keyOf = (b, t) => { let k = 0; for (let i = n - 1; i >= 0; i--) k = k * F + b[i]; return k * F + t; };
  const slot = key => { let h = (Math.imul(key, 0x9E3779B1) >>> 0) & (hsize - 1); while (hkey[h] !== -1 && hkey[h] !== key) h = (h + 1) & (hsize - 1); return h; };
  const grow = () => {
    if (N + 1 >= size) {
      size *= 2;
      const p2 = new Uint8Array(size * W); p2.set(pos); pos = p2;
      const d2 = new Uint8Array(size); d2.set(dist); dist = d2;
      const q2 = new Int32Array(size); q2.set(par); par = q2;
    }
    if (N * 2 >= hsize) {
      const ok = hkey, ov = hval;
      hsize *= 2; hkey = new Int32Array(hsize).fill(-1); hval = new Int32Array(hsize);
      for (let i = 0; i < ok.length; i++) if (ok[i] !== -1) { const s = slot(ok[i]); hkey[s] = ok[i]; hval[s] = ov[i]; }
    }
  };
  const add = (b, t, d, p) => {
    const key = keyOf(b, t), s = slot(key);
    if (hkey[s] !== -1) return hval[s];
    grow();
    const s2 = slot(key);
    hkey[s2] = key; hval[s2] = N;
    pos[N * W] = t; for (let i = 0; i < n; i++) pos[N * W + 1 + i] = b[i];
    dist[N] = d; par[N] = p;
    return N++;
  };
  add(start.slice(1), start[0], 0, -1);
  const occ = new Int8Array(F).fill(-1), reach = new Int32Array(F), q = new Int16Array(F);
  const bp = new Uint8Array(n), to = new Int16Array(n), nb = new Uint8Array(n);
  let stamp = 0;
  for (let i = 0; i < N; i++) {
    if (N > cap) return null;
    const base = i * W, t = pos[base];
    for (let k = 0; k < n; k++) { bp[k] = pos[base + 1 + k]; occ[bp[k]] = k; }
    stamp++;
    let qh = 0, qt = 0; q[qt++] = t; reach[t] = stamp;
    while (qh < qt) { const c = q[qh++]; for (let d = 0; d < 4; d++) { const x = next[c * 4 + d]; if (x >= 0 && reach[x] !== stamp && occ[x] < 0) { reach[x] = stamp; q[qt++] = x; } } }
    eOff.push(E);
    for (let b = 0; b < n; b++) for (let d = 0; d < 4; d++) {
      const c = next[bp[b] * 4 + ((d + 2) & 3)];
      if (c < 0 || reach[c] !== stamp) continue;
      const ms = mates[groups[b]];
      for (const m of ms) to[m] = next[bp[m] * 4 + d];
      for (let again = true; again;) {
        again = false;
        for (const m of ms) { if (to[m] < 0) continue; const j = occ[to[m]]; if (j >= 0 && !(groups[j] === groups[b] && to[j] >= 0)) { to[m] = -1; again = true; } }
      }
      if (to[b] < 0) continue;
      let slip = 0;
      for (let k = 0; k < n; k++) nb[k] = bp[k];
      for (const m of ms) { if (to[m] >= 0) nb[m] = to[m]; else slip = 1; }
      if (noSlip && slip) continue;
      const j = add(nb, bp[b], dist[i] + 1, i);
      if (E >= ecap) { ecap *= 2; const a = new Int32Array(ecap); a.set(eTo); eTo = a; const b2 = new Uint8Array(ecap); b2.set(eInfo); eInfo = b2; }
      eTo[E] = j; eInfo[E] = b * 8 + d * 2 + slip; E++;
    }
    for (let k = 0; k < n; k++) occ[bp[k]] = -1;
  }
  eOff.push(E);
  return { P, N, W, pos, dist, par, eTo, eInfo, eOff: Int32Array.from(eOff), E };
}

// the barges of state i as one number
function config(G, i) { const { n, F } = G.P, W = G.W; let k = 0; for (let b = n - 1; b >= 0; b--) k = k * F + G.pos[i * W + 1 + b]; return k; }

// pushes from every state to the goal (the barges in place, the tug anywhere); -1 where there is none
function toGoal(G, goalConfig) {
  const { N, eTo, eOff } = G, cnt = new Int32Array(N + 1);
  for (let e = 0; e < G.E; e++) cnt[eTo[e] + 1]++;
  for (let i = 0; i < N; i++) cnt[i + 1] += cnt[i];
  const rev = new Int32Array(G.E), fill = cnt.slice(0, N);
  for (let i = 0; i < N; i++) for (let e = eOff[i]; e < eOff[i + 1]; e++) rev[fill[eTo[e]]++] = i;
  const dg = new Int32Array(N).fill(-1), q = new Int32Array(N);
  let qt = 0;
  for (let i = 0; i < N; i++) if (config(G, i) === goalConfig) { dg[i] = 0; q[qt++] = i; }
  for (let qh = 0; qh < qt; qh++) { const v = q[qh]; for (let k = cnt[v]; k < cnt[v + 1]; k++) { const u = rev[k]; if (dg[u] < 0) { dg[u] = dg[v] + 1; q[qt++] = u; } } }
  return dg;
}

// ---------- measuring one puzzle ----------
function measure(G, goal, goalConfig) {
  const { P, N, W, pos, eTo, eInfo, eOff } = G, { n, tx, ty } = P;
  const dg = toGoal(G, goalConfig);
  const p = dg[0];
  if (p <= 0) return null;
  const gx = [], gy = [];
  for (let b = 0; b < n; b++) { gx.push(tx[goal[b]]); gy.push(ty[goal[b]]); }
  const H = new Int32Array(N);
  for (let i = 0; i < N; i++) { let s = 0; for (let b = 0; b < n; b++) { const c = pos[i * W + 1 + b]; s += Math.abs(tx[c] - gx[b]) + Math.abs(ty[c] - gy[b]); } H[i] = s; }
  let dead = 0; for (let i = 0; i < N; i++) if (dg[i] < 0) dead++;
  // fewest changes of the pushed barge over all shortest solutions (states in breadth-first order)
  const best = new Uint8Array(N * (n + 1)).fill(255), from = new Int32Array(N * (n + 1)).fill(-1);
  best[0 * (n + 1) + n] = 0; // slot n: nothing pushed yet
  let end = -1, endSlot = -1;
  for (let u = 0; u < N; u++) {
    if (dg[u] < 0 || G.dist[u] + dg[u] !== p) continue;
    if (dg[u] === 0) { for (let s = 0; s <= n; s++) if (best[u * (n + 1) + s] !== 255 && (end < 0 || best[u * (n + 1) + s] < best[end * (n + 1) + endSlot])) { end = u; endSlot = s; } continue; }
    for (let s = 0; s <= n; s++) {
      const c = best[u * (n + 1) + s];
      if (c === 255) continue;
      for (let e = eOff[u]; e < eOff[u + 1]; e++) {
        const v = eTo[e];
        if (dg[v] !== dg[u] - 1 || G.dist[v] !== G.dist[u] + 1) continue;
        const b = eInfo[e] >> 3, nc = c + (s !== n && s !== b ? 1 : 0);
        if (nc < best[v * (n + 1) + b]) { best[v * (n + 1) + b] = nc; from[v * (n + 1) + b] = u * (n + 1) + s; }
      }
    }
  }
  if (end < 0) return null;
  const changes = best[end * (n + 1) + endSlot];
  const path = [];
  for (let k = end * (n + 1) + endSlot; k >= 0; k = from[k]) path.push((k / (n + 1)) | 0);
  path.reverse();
  // traps: pushes along the way that leave no way home, and those of them that look like progress
  let opts = 0, traps = 0, lures = 0, slips = 0;
  for (let k = 0; k + 1 < path.length; k++) {
    const u = path[k];
    for (let e = eOff[u]; e < eOff[u + 1]; e++) {
      opts++;
      const v = eTo[e];
      if (dg[v] < 0) { traps++; if (H[v] < H[u]) lures++; }
      if (v === path[k + 1] && (eInfo[e] & 1)) slips = 1;
    }
  }
  // a player who always looks next at the position that seems closest to home
  const heap = [], seen = new Uint8Array(N);
  const push = (i, o) => { heap.push([H[i], o, i]); let c = heap.length - 1; while (c > 0) { const pp = (c - 1) >> 1; if (heap[pp][0] < heap[c][0] || (heap[pp][0] === heap[c][0] && heap[pp][1] <= heap[c][1])) break; [heap[pp], heap[c]] = [heap[c], heap[pp]]; c = pp; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; const lt = (a, b) => heap[a][0] < heap[b][0] || (heap[a][0] === heap[b][0] && heap[a][1] < heap[b][1]); if (l < heap.length && lt(l, m)) m = l; if (r < heap.length && lt(r, m)) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  let order = 0, effort = 0;
  push(0, order++); seen[0] = 1;
  while (heap.length) {
    const [, , i] = pop(); effort++;
    if (dg[i] === 0) break;
    for (let e = eOff[i]; e < eOff[i + 1]; e++) { const v = eTo[e]; if (!seen[v]) { seen[v] = 1; push(v, order++); } }
  }
  // how far every solution must first move barges away from home (smallest possible peak, minus the start)
  const peak = new Int32Array(N).fill(1 << 30), done = new Uint8Array(N), buckets = [];
  peak[0] = H[0]; (buckets[H[0]] = buckets[H[0]] || []).push(0);
  let rise = 0;
  out: for (let v = 0; v < buckets.length; v++) {
    const bk = buckets[v]; if (!bk) continue;
    for (let k = 0; k < bk.length; k++) {
      const i = bk[k]; if (done[i] || peak[i] !== v) continue; done[i] = 1;
      if (dg[i] === 0) { rise = v - H[0]; break out; }
      for (let e = eOff[i]; e < eOff[i + 1]; e++) { const j = eTo[e], nv = Math.max(v, H[j]); if (nv < peak[j]) { peak[j] = nv; (buckets[nv] = buckets[nv] || []).push(j); } }
    }
  }
  const trapShare = opts ? traps / opts : 0;
  // difficulty: what to plan (juggling, wrong-looking pushes, traps, search) counts far more than length
  const D = 1.6 * Math.log2(p) + 2.2 * Math.log2(1 + changes) + 0.75 * Math.log2(effort + 1) + 5 * trapShare + 4 * (opts ? lures / opts : 0) + 0.35 * Math.min(rise, 10);
  return { p, changes, effort, trapShare: +trapShare.toFixed(3), lures, rise, dead: +(dead / N).toFixed(3), states: N, slips, D: +D.toFixed(2), path };
}

// the moves of a solution: the tug's walk to each push, then the push; checked against the game's rules
function movesOf(G, path) {
  const { P, W, pos } = G, { n, F, next, cells, w } = P;
  let out = '';
  for (let k = 0; k + 1 < path.length; k++) {
    const u = path[k], v = path[k + 1], t = pos[u * W];
    let b = -1, d = -1;
    for (let i = 0; i < n; i++) if (pos[u * W + 1 + i] === pos[v * W] ) b = i; // the tug ends where the pushed barge was
    const was = pos[u * W + 1 + b], now = pos[v * W + 1 + b];
    for (let dd = 0; dd < 4; dd++) if (next[was * 4 + dd] === now) d = dd;
    const spot = next[was * 4 + ((d + 2) & 3)];
    // walk from t to the spot without touching a barge
    const busy = new Set(); for (let i = 0; i < n; i++) busy.add(pos[u * W + 1 + i]);
    const back = new Int16Array(F).fill(-2), q = [t]; back[t] = -1;
    for (let h = 0; h < q.length && back[spot] === -2; h++) for (let dd = 0; dd < 4; dd++) { const x = next[q[h] * 4 + dd]; if (x >= 0 && back[x] === -2 && !busy.has(x)) { back[x] = q[h] * 4 + dd; q.push(x); } }
    if (back[spot] === -2) throw new Error('no walk to the push');
    let walk = '';
    for (let c = spot; c !== t; c = (back[c] / 4) | 0) walk = 'URDL'[back[c] & 3] + walk;
    out += walk + 'URDL'[d];
  }
  return out;
}

function levelOf(P, start, goal) {
  const xy = k => [P.cells[k] % P.w, (P.cells[k] / P.w) | 0];
  return { grid: P.grid, tug: { x: xy(start[0])[0], y: xy(start[0])[1] },
    barges: P.groups.map((g, i) => ({ x: xy(start[i + 1])[0], y: xy(start[i + 1])[1], g, tx: xy(goal[i])[0], ty: xy(goal[i])[1] })) };
}
function check(level, moves) {
  const L = T.parse(level);
  let s = T.init(level), pushes = 0;
  for (const c of moves) { const r = T.step(L, s, 'URDL'.indexOf(c)); if (!r) return -1; if (r.pushed >= 0) pushes++; s = r.s; }
  return T.isWin(L, s) ? pushes : -1;
}

// ---------- the best puzzle of a board and start ----------
function bestOf(P, start, cap, full) {
  const G = explore(P, start, cap, false);
  if (!G || G.N < 6) return null;
  const free = explore(P, start, cap, true);
  const easy = new Set();
  if (free) for (let i = 0; i < free.N; i++) easy.add(config(free, i));
  // farthest arrangements in which every barge has moved and that cannot be reached without the rope
  const { n, F } = P, W = G.W, first = new Map();
  for (let i = 0; i < G.N; i++) { const c = config(G, i); if (!first.has(c)) first.set(c, i); }
  const cands = [];
  for (const [c, i] of first) {
    let moved = true;
    for (let b = 0; b < n; b++) if (G.pos[i * W + 1 + b] === start[b + 1]) { moved = false; break; }
    if (!moved || easy.has(c)) continue;
    cands.push([G.dist[i], c, i]);
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b[0] - a[0]);
  let best = null;
  for (const [d, c, i] of cands.slice(0, full ? 4 : 1)) {
    const goal = []; for (let b = 0; b < n; b++) goal.push(G.pos[i * W + 1 + b]);
    if (!full) return { p: d, goal, G };
    const m = measure(G, goal, c);
    if (m && (!best || m.D > best.m.D)) best = { m, goal, G, p: d };
  }
  return best;
}

// puzzles of every size from one board and start: berths put at many different distances
function spreadOf(P, start, cap, R, big) {
  const G = explore(P, start, cap, false);
  if (!G || G.N < 6) return [];
  const free = explore(P, start, cap, true), easy = new Set();
  if (free) for (let i = 0; i < free.N; i++) easy.add(config(free, i));
  const { n } = P, W = G.W, seen = new Set(), byDist = [];
  for (let i = 0; i < G.N; i++) {
    const c = config(G, i);
    if (seen.has(c)) continue;
    seen.add(c);
    let moved = true;
    for (let b = 0; b < n; b++) if (G.pos[i * W + 1 + b] === start[b + 1]) { moved = false; break; }
    if (!moved || easy.has(c)) continue;
    (byDist[G.dist[i]] = byDist[G.dist[i]] || []).push([c, i]);
  }
  const want = (big ? [14, 18, 22, 27, 33, 40, 48, 56] : [3, 4, 5, 6, 7, 8, 10, 12, 14, 17, 20, 24, 28, 33, 39]).filter(d => byDist[d]);
  if (byDist.length - 1 > (want[want.length - 1] || 0)) want.push(byDist.length - 1);
  const out = [];
  for (const d of want) {
    const list = byDist[d];
    for (let k = 0; k < (big ? 1 : 2) && list.length; k++) {
      const [c, i] = list.splice(Math.floor(R() * list.length), 1)[0];
      const goal = []; for (let b = 0; b < n; b++) goal.push(G.pos[i * W + 1 + b]);
      const m = measure(G, goal, c);
      if (m && m.slips && m.p <= 64) out.push({ m, goal, G });
    }
  }
  return out;
}

// ---------- boards ----------
const SHAPES = [
  { n: 2, groups: [[0, 0]], w: [4, 6], h: [4, 6], walls: [1, 6], water: [10, 24] },
  { n: 3, groups: [[0, 0, 2], [0, 0, 0], [0, 1, 1]], w: [5, 7], h: [5, 7], walls: [3, 9], water: [16, 34] },
  { n: 4, groups: [[0, 0, 2, 2], [0, 0, 0, 3], [0, 0, 2, 3]], w: [5, 7], h: [5, 7], walls: [6, 12], water: [20, 31] },
];
// what a long solution costs: beyond 56 pushes a level is a chore, not a harder puzzle
const climbScore = m => m.D - 0.25 * Math.max(0, m.p - 56);
function maker(R, shape) {
  const ri = k => Math.floor(R() * k), pick = a => a[ri(a.length)];
  const connected = grid => {
    const h = grid.length, w = grid[0].length, cells = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (grid[y][x] === '.') cells.push(y * w + x);
    if (!cells.length) return false;
    const seen = new Set([cells[0]]), q = [cells[0]];
    for (let k = 0; k < q.length; k++) for (let d = 0; d < 4; d++) { const x = q[k] % w + DX[d], y = ((q[k] / w) | 0) + DY[d]; if (x >= 0 && y >= 0 && x < w && y < h && grid[y][x] === '.' && !seen.has(y * w + x)) { seen.add(y * w + x); q.push(y * w + x); } }
    return seen.size === cells.length;
  };
  function random() {
    for (let tries = 0; tries < 100; tries++) {
      const w = shape.w[0] + ri(shape.w[1] - shape.w[0] + 1), h = shape.h[0] + ri(shape.h[1] - shape.h[0] + 1);
      const grid = Array.from({ length: h }, () => Array(w).fill('.'));
      // the quay bites into the basin here and there, crates stand in it
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1, corner = (x === 0 || x === w - 1) && (y === 0 || y === h - 1);
        if (R() < (corner ? .45 : edge ? .16 : 0)) grid[y][x] = 'x';
      }
      const walls = shape.walls[0] + ri(shape.walls[1] - shape.walls[0] + 1);
      for (let k = 0; k < walls; k++) { const x = ri(w), y = ri(h); grid[y][x] = R() < .6 ? '#' : 'x'; }
      if (!connected(grid)) continue;
      const water = []; grid.forEach((r, y) => r.forEach((c, x) => { if (c === '.') water.push([x, y]); }));
      if (water.length < shape.water[0] || water.length > shape.water[1]) continue;
      const B = { grid: grid.map(r => r.join('')), groups: pick(shape.groups), place: [] };
      const used = new Set();
      while (B.place.length < shape.n + 1) { const c = pick(water), k = c[1] * w + c[0]; if (!used.has(k)) { used.add(k); B.place.push(c); } }
      return B;
    }
    return null;
  }
  function mutate(B) {
    for (let tries = 0; tries < 30; tries++) {
      const grid = B.grid.map(r => r.split('')), h = grid.length, w = grid[0].length, place = B.place.map(c => c.slice());
      const times = R() < .7 ? 1 : 2;
      for (let m = 0; m < times; m++) {
        const op = ri(3);
        if (op === 0) { // a cell of quay or a crate comes or goes
          const x = ri(w), y = ri(h);
          if (place.some(c => c[0] === x && c[1] === y)) continue;
          grid[y][x] = grid[y][x] === '.' ? (R() < .55 ? '#' : 'x') : '.';
        } else { // the tug or a barge starts somewhere else
          const k = ri(place.length), x = ri(w), y = ri(h);
          if (grid[y][x] === '.' && !place.some(c => c[0] === x && c[1] === y)) place[k] = [x, y];
        }
      }
      if (place.some(c => grid[c[1]][c[0]] !== '.') || !connected(grid)) continue;
      const water = grid.reduce((k, r) => k + r.filter(c => c === '.').length, 0);
      if (water < shape.water[0] || water > shape.water[1]) continue;
      return { grid: grid.map(r => r.join('')), groups: B.groups, place };
    }
    return null;
  }
  return { random, mutate };
}
const startOf = (P, B) => B.place.map(([x, y]) => P.nth[y * P.w + x]);

// ---------- one worker: climbs from fresh boards, keeps the puzzles met on the way ----------
function worker(seed, minutes) {
  const R = rng(seed * 104729 + 17), t0 = Date.now(), file = path.join(POOLS, `tug2-${seed}.json`);
  fs.mkdirSync(POOLS, { recursive: true });
  const left = () => Date.now() - t0 < minutes * 60000, out = [];
  let lines = 0, saved = Date.now();
  const save = () => fs.writeFileSync(file, JSON.stringify({ lines, out }));
  const keep = (B, r, kind) => {
    const P = r.G.P, start = startOf(P, B), level = levelOf(P, start, r.goal), moves = movesOf(r.G, r.m.path);
    if (check(level, moves) !== r.m.p) throw new Error('a solution does not hold');
    const { path: _, ...m } = r.m;
    out.push({ line: `${seed}.${lines}`, kind, n: B.groups.length, groups: B.groups.join(''), water: P.F, ...m, level: { ...level, solution: moves } });
  };
  // kinds of search, in turn: many boards with berths at every distance (gentle to hard), and climbs
  // that change one board a little at a time towards the hardest (very hard)
  const PLAN = [['spread', 0], ['spread', 1], ['climb', 1], ['spread', 1], ['climb', 2], ['spread', 2], ['spread', 0], ['climb', 2]];
  while (left()) {
    lines++;
    const [kind, si] = PLAN[(lines + seed) % PLAN.length], shape = SHAPES[si], M = maker(R, shape);
    const cap = shape.n === 4 ? 1500000 : 400000;
    if (kind === 'spread') {
      for (let k = 0; k < (shape.n === 4 ? 2 : 12) && left(); k++) {
        const B = M.random(); if (!B) continue;
        const P = prepare(B.grid, B.groups);
        for (const r of spreadOf(P, startOf(P, B), cap, R, shape.n === 4)) keep(B, r, kind);
      }
      save(); continue;
    }
    let B = null, cur = null;
    for (let k = 0; k < 30 && !cur && left(); k++) {
      const c = M.random(); if (!c) continue;
      const P = prepare(c.grid, c.groups), r = bestOf(P, startOf(P, c), cap, true);
      if (r && r.m.p <= 64) { B = c; cur = r; }
    }
    if (!cur) continue;
    let since = 0, lastKept = cur.m.D;
    keep(B, cur, kind);
    while (since < (shape.n === 4 ? 40 : 80) && left()) {
      const C = M.mutate(B); if (!C) { since++; continue; }
      const P = prepare(C.grid, C.groups), r = bestOf(P, startOf(P, C), cap, true);
      if (r && climbScore(r.m) >= climbScore(cur.m)) {
        since = climbScore(r.m) > climbScore(cur.m) + .05 ? 0 : since + 1;
        B = C; cur = r;
        if (cur.m.D >= lastKept + .7 && cur.m.p <= 64) { keep(B, cur, kind); lastKept = cur.m.D; }
      } else since++;
      if (Date.now() - saved > 20000) { save(); saved = Date.now(); }
    }
    save();
  }
  save();
}

module.exports = { prepare, explore, config, toGoal, measure, movesOf, levelOf, check, bestOf, rng };

async function main() {
  const wi = ARGS.indexOf('--worker');
  if (wi >= 0) return worker(+ARGS[wi + 1], +ARGS[wi + 2]);
  if (!ARGS.includes('--pick')) {
    const { spawn } = require('child_process');
    for (const f of fs.existsSync(POOLS) ? fs.readdirSync(POOLS) : []) if (/^tug2-\d+\.json$/.test(f)) fs.rmSync(path.join(POOLS, f));
    await Promise.all(Array.from({ length: flag('--jobs', 9) }, (_, i) => new Promise((res, rej) => {
      const p = spawn(process.execPath, ['--max-old-space-size=3000', __filename, '--worker', String(i + 1), String(flag('--minutes', 12))], { stdio: ['ignore', 'ignore', 'inherit'] });
      p.on('exit', code => (code ? rej(new Error('worker failed')) : res()));
    })));
  }
  if (ARGS.includes('--legacy')) require('./tug-pick.js').pick();
  else require('child_process').execFileSync(process.execPath,[path.join(__dirname,'tug-trim.js')],{stdio:'inherit'});
}
if (require.main === module) main().catch(e => { process.stderr.write(e.stack + '\n'); process.exit(1); });

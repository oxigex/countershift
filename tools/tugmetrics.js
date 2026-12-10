#!/usr/bin/env node
'use strict';
// The measures of tools/metrics.js for tugboat levels (macro states of tools/tug2.js; one move = one push).
//   len        fewest pushes (proved: complete graph)       bound   tug2's lower bound from the start
//   conflict   len - bound: pushes the barges cost each other that none of them sees alone
//   dead       share of positions from which the berths can no longer be reached
//   trap       mean pushes between falling into such a position and the first moment a simple test (a barge on a cell
//              from which it can never reach its berth alone) notices: the delayed mistake
//   solutions  log10 of the number of shortest solutions     forcedPct  steps with only one optimal push
//   interleave how many other rope groups are pushed between a group's first and last push on the shortest solution
//   rise       pushes along it that make the bound grow (against the greedy player)
//   greedy / look  players who do not think: always lower the bound / four pushes of look-ahead; random: share of random games won
const T = require('../tug.js'), U = require('./tug2.js');

function measure(level, cap, keep) {
  cap = cap || 400000;
  const L = T.parse(level), s0 = U.norm(L, T.init(level)), G = U.explore(L, s0, cap);
  if (!G) return null;
  const N = G.states.length, h = U.bound(L), H = new Int32Array(N);
  for (let i = 0; i < N; i++) H[i] = h(G.states[i]);
  const rev = Array.from({ length: N }, () => []);
  for (let i = 0; i < N; i++) { const o = G.edges[i]; for (let k = 0; k < o.length; k += 3) rev[o[k]].push(i); }
  const dg = new Int32Array(N).fill(-1), q = [];
  for (let i = 0; i < N; i++) if (T.isWin(L, G.states[i])) { dg[i] = 0; q.push(i); }
  for (let a = 0; a < q.length; a++) for (const i of rev[q[a]]) if (dg[i] < 0) { dg[i] = dg[q[a]] + 1; q.push(i); }
  if (dg[0] <= 0) return null;
  const len = dg[0];
  // counting the shortest solutions, and walking one of them
  const ways = new Float64Array(N);
  for (const i of q) { if (dg[i] === 0) { ways[i] = 1; continue; } const o = G.edges[i]; let w = 0; for (let k = 0; k < o.length; k += 3) if (dg[o[k]] === dg[i] - 1) w += ways[o[k]]; ways[i] = w; }
  const path = [], seq = []; let cur = 0, forced = 0, rise = 0; const moved = new Set(); const first = new Map(), last = new Map();
  while (dg[cur] > 0) {
    const o = G.edges[cur]; let opt = 0, pick = -1;
    for (let k = 0; k < o.length; k += 3) if (dg[o[k]] === dg[cur] - 1) { opt++; if (pick < 0) pick = k; }
    if (opt === 1) forced++;
    const j = o[pick], b = o[pick + 1];
    if (H[j] > H[cur]) rise++;
    path.push([b, o[pick + 2]]); moved.add(b);
    const g = L.group[b]; if (!first.has(g)) first.set(g, path.length - 1); last.set(g, path.length - 1);
    cur = j;
  }
  let inter = 0;
  for (const [g, a] of first) { const e = last.get(g), others = new Set(); for (let t = a; t <= e; t++) { const g2 = L.group[path[t][0]]; if (g2 !== g) others.add(g2); } inter += others.size; }
  inter = first.size ? inter / first.size : 0;
  // dead positions and how long a mistake stays unnoticed
  let dead = 0, entries = 0, depthSum = 0, depthMax = 0;
  for (let i = 0; i < N; i++) if (dg[i] < 0) dead++;
  const noticed = i => H[i] >= U.INF || G.edges[i].length === 0, entered = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (dg[i] < 0) continue;
    const o = G.edges[i];
    for (let k = 0; k < o.length; k += 3) {
      const j = o[k]; if (dg[j] >= 0 || entered[j]) continue;
      entered[j] = 1; entries++;
      let frontier = [j], seen = new Set([j]), d = 0, found = noticed(j) ? 0 : -1;
      while (found < 0 && frontier.length && d < 60) {
        d++; const nxt = [];
        for (const x of frontier) { const ox = G.edges[x]; for (let e = 0; e < ox.length; e += 3) { const y = ox[e]; if (seen.has(y)) continue; seen.add(y); if (noticed(y)) { found = d; break; } nxt.push(y); } if (found >= 0) break; }
        frontier = nxt;
      }
      if (found < 0) found = d;
      depthSum += found; depthMax = Math.max(depthMax, found);
    }
  }
  // the players who do not think
  const limit = len + Math.max(2, Math.ceil(len * .2));
  const play = (pickNext) => { let c = 0; const seen = new Set([0]); for (let t = 0; t < 2 * limit; t++) { if (dg[c] === 0) return true; const n2 = pickNext(c, seen); if (n2 < 0) return false; seen.add(n2); c = n2; } return dg[c] === 0; };
  const greedy = play((c, seen) => { let best = -1; const o = G.edges[c]; for (let k = 0; k < o.length; k += 3) { const j = o[k]; if (seen.has(j) || H[j] >= H[c]) continue; if (best < 0 || H[j] < H[best]) best = j; } return best; });
  const look = play((c, seen) => { // best bound within four pushes (a win counts as lowest); step along the way
    let frontier = [[c, -1]], bestJ = -1, bestH = H[c], visited = new Set([c]);
    for (let d = 1; d <= 4; d++) { const nxt = []; for (const [x, first0] of frontier) { const o = G.edges[x]; for (let k = 0; k < o.length; k += 3) { const j = o[k]; if (visited.has(j) || seen.has(j) && d === 1) continue; visited.add(j); const f = first0 < 0 ? j : first0; if (H[j] < bestH || (dg[j] === 0 && bestH > -1)) { bestH = dg[j] === 0 ? -1 : H[j]; bestJ = f; } nxt.push([j, f]); } } frontier = nxt; }
    return bestJ; });
  let wins = 0; const R = (() => { let a = 99; return () => { a = (Math.imul(a, 1103515245) + 12345) >>> 0; return a / 4294967296; }; })();
  for (let g = 0; g < 300; g++) { // random pushes within the limit
    let c = 0;
    for (let t = 0; t <= limit && dg[c] !== 0; t++) { const o = G.edges[c]; if (!o.length) break; c = o[3 * Math.floor(R() * (o.length / 3))]; }
    if (dg[c] === 0) wins++;
  }
  const bound = Math.min(len, H[0]), conflict = Math.max(0, len - bound);
  const m = { len, bound, conflict, conflictPct: +(conflict / len).toFixed(2), interleave: +inter.toFixed(2), solutions: +Math.log10(Math.max(1, ways[0])).toFixed(2), forcedPct: +(forced / len).toFixed(2), rise,
    dead: +(dead / N).toFixed(3), trap: entries ? +(depthSum / entries).toFixed(2) : 0, trapMax: depthMax, trapEntries: entries, states: N, greedy, look, random: +(wins / 300).toFixed(3), barges: L.n, cells: L.w * L.h,
    movedAll: moved.size === L.n, limit };
  m.index = +(1.4 * Math.log2(1 + len) + 1.6 * Math.log2(1 + conflict) + 0.9 * Math.log2(1 + N / 20) + 1.2 * m.interleave + 6 * m.dead + 1.5 * Math.min(m.trap, 6) + 0.4 * Math.min(rise, 8) - 1.2 * Math.min(m.solutions, 3)).toFixed(1);
  if (keep) Object.defineProperty(m, '_', { value: { L, G, path, s0 }, enumerable: false });
  return m;
}

// For boards too large for the complete graph: the exact distance is known from the backward search (knownLen), the
// solver is given a budget (positions) and whether it gets through is itself the measure (Bento et al. judge a
// generated state by whether a strong solver solves it within a time and memory limit), the players who do not
// think are played on the fly, and traps are counted by random games that run into a position that cannot be won.
function measureLite(level, knownLen, budget, keep) {
  budget = budget || 1500000;
  const L = T.parse(level), s0 = U.norm(L, T.init(level)), tabs = U.pushTables(L), hb = U.bound(L, tabs);
  const h = s => { const v = hb(s); return v >= U.INF || U.freezeDead(L, s, tabs) ? U.INF : v; };
  if (h(s0) >= U.INF) return null;
  let limit = knownLen + Math.max(2, Math.ceil(knownLen * .2));
  const t0 = Date.now(), sol = T.solve(L, T.init(level), budget), ms = Date.now() - t0;
  const solved = sol.status === 'solved';
  if (solved) { knownLen = sol.path.length; limit = knownLen + Math.max(2, Math.ceil(knownLen * .2)); } // the backward search's distance may be an upper bound; the solver's is exact
  const play = pick => { let s = s0; const seen = new Set([U.key(s)]); for (let t = 0; t < 2 * limit; t++) { if (T.isWin(L, s)) return true; const nx = pick(s, seen); if (!nx) return false; seen.add(U.key(nx)); s = nx; } return T.isWin(L, s); };
  const greedy = play((s, seen) => { let best = null, bh = h(s); for (const x of U.succ(L, s)) { const v = h(x.s); if (v < bh && !seen.has(U.key(x.s))) { bh = v; best = x.s; } } return best; });
  const look = play((s, seen) => { // best bound within three pushes (a win is lowest), stepping the way to it
    let best = null, bh = h(s), frontier = U.succ(L, s).map(x => [x.s, x.s]), depth = 1;
    const vis = new Set([U.key(s)]);
    for (; depth <= 3 && frontier.length; depth++) {
      const nxt = [];
      for (const [x, first] of frontier) {
        const k = U.key(x); if (vis.has(k)) continue; vis.add(k);
        const v = T.isWin(L, x) ? -1 : h(x);
        if (v >= U.INF) continue;
        if (v < bh && !(depth === 1 && seen.has(k))) { bh = v; best = first; }
        if (depth < 3) for (const y of U.succ(L, x)) nxt.push([y.s, first]);
      }
      frontier = nxt;
    }
    return best; });
  let wins = 0, traps = 0, R = 99; const rnd = () => { R = (Math.imul(R, 1103515245) + 12345) >>> 0; return R / 4294967296; };
  for (let g = 0; g < 200; g++) {
    let s = s0, lost = false;
    for (let t = 0; t <= limit && !T.isWin(L, s); t++) { const o = U.succ(L, s); if (!o.length) break; s = o[Math.floor(rnd() * o.length)].s; if (h(s) >= U.INF) { lost = true; break; } }
    if (T.isWin(L, s)) wins++; else if (lost) traps++;
  }
  const bound = Math.min(knownLen, h(s0)), conflict = Math.max(0, knownLen - bound);
  const m = { lite: true, len: knownLen, bound, conflict, conflictPct: +(conflict / knownLen).toFixed(2), solvedInBudget: solved, solveMs: ms, budget, greedy, look, random: +(wins / 200).toFixed(3), trapRate: +(traps / 200).toFixed(2),
    barges: L.n, cells: L.w * L.h, limit, movedAll: solved ? new Set(sol.path.map(p => p[0])).size === L.n : true };
  m.index = +(1.4 * Math.log2(1 + knownLen) + 1.6 * Math.log2(1 + conflict) + (solved ? 0 : 8) + 6 * m.trapRate).toFixed(1);
  Object.defineProperty(m, '_', { value: { L, path: solved ? sol.path : null, s0 }, enumerable: false }); // (always kept: the generator needs the way)
  return m;
}
module.exports = { measure, measureLite };

#!/usr/bin/env node
'use strict';
// The measuring layer: what makes a board hard, measured on its complete state graph and with the solver of
// tools/solver2.js. Ideas from Bento, Pereira, Lelis (2019, hardness by pattern-database conflicts and a
// solver's budget) and Jarusek, Pelanek (2010, human solving times against solution length, counter-intuitive
// moves and problem decomposition), plus one of our own for traps.
//
//   len          shortest solution (proved: complete graph)
//   bound        solver2's admissible lower bound from the start (relaxed boats, rope-group databases)
//   conflict     len - bound: moves the groups cost one another that no single boat or group sees
//   conflictPct  conflict / len
//   interleave   decomposition: how many other groups act, on average, between a group's first and last move
//                on the shortest solution (0 = the groups are solved one after another)
//   solutions    log10 of the number of shortest solutions (0 = one single way)
//   forcedPct    share of the steps of the solution where only one of the available moves is optimal
//   rise         steps on which the best-looking position gets worse on the way (anti-greedy)
//   dead         share of reachable positions from which the berths can no longer be reached
//   trap         mean number of moves between falling into such a position and the first moment a simple test
//                (a boat that can no longer reach its berth even alone) notices: the delayed mistake
//   trapEntries  how many different positions are such a first step into a dead end
//   bfsStates    positions an uninformed search has seen when it reaches the solution depth
//   astar        positions A* expands (solver2, lower bound from the start)
//   effort       search effort of a look-ahead player (tools/analyze.js)
//   greedy       1 if the player who always steps towards the berths wins
//   index        one number for ordering: log-scale mix of the above (to be calibrated on players' times)
//   node tools/metrics.js [levels.json]    writes tools/metrics-report.txt
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js'), S = require('./solver2.js');

function measure(level, cap, keep) {
  cap = cap || 600000;
  const L = E.parse(level), s0 = E.initState(L), G = A.explore(L, s0, cap);
  if (!G) return null;
  const an = A.analyze(L, G);
  if (!an) return null;
  const N = G.states.length, f = an.features, len = an.len;
  // goal distances (again; the dead share and the shortest-solution counts need them)
  const rev = Array.from({ length: N }, () => []);
  for (let i = 0; i < N; i++) { const o = G.edges[i]; for (let k = 0; k < o.length; k += 4) rev[o[k]].push(i); }
  const dg = new Int32Array(N).fill(-1), q = [];
  for (let i = 0; i < N; i++) if (E.isWin(L, G.states[i])) { dg[i] = 0; q.push(i); }
  for (let a = 0; a < q.length; a++) for (const i of rev[q[a]]) if (dg[i] < 0) { dg[i] = dg[q[a]] + 1; q.push(i); }
  const h = S.makeH(L, s0, 0), bound = Math.min(len, h(s0));
  // how many shortest solutions: dynamic programme over the graph of optimal steps
  const order = [...q]; // by growing goal distance
  const ways = new Float64Array(N);
  for (const i of order) {
    if (dg[i] === 0) { ways[i] = 1; continue; }
    const o = G.edges[i]; let w = 0;
    for (let k = 0; k < o.length; k += 4) if (dg[o[k]] === dg[i] - 1) w += ways[o[k]];
    ways[i] = w;
  }
  // the groups on the shortest solution and how their moves interleave
  const sol = an.solution, first = new Map(), last = new Map();
  sol.forEach((m, t) => { const g = parseInt(m, 10); if (!first.has(g)) first.set(g, t); last.set(g, t); });
  let inter = 0;
  for (const [g, a] of first) { const b = last.get(g), others = new Set(); for (let t = a; t <= b; t++) { const g2 = parseInt(sol[t], 10); if (g2 !== g) others.add(g2); } inter += others.size; }
  inter = first.size ? inter / first.size : 0;
  // traps: first steps from a live position into a dead one, and how long until the dead end is noticed
  let entries = 0, depthSum = 0, depthMax = 0;
  const noticed = new Int8Array(N).fill(-1), terminal = i => G.edges[i].length === 0;
  const seen = (i) => (noticed[i] >= 0 ? noticed[i] === 1 : (noticed[i] = (h(G.states[i]) >= S.INF || terminal(i)) ? 1 : 0) === 1);
  const entered = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (dg[i] < 0) continue;
    const o = G.edges[i];
    for (let k = 0; k < o.length; k += 4) {
      const j = o[k];
      if (dg[j] >= 0 || entered[j]) continue;
      entered[j] = 1; entries++;
      // fewest moves from j to a position where the mistake can be seen (forward, all stays dead)
      let frontier = [j], visited = new Set([j]), d = 0, found = seen(j) ? 0 : -1;
      while (found < 0 && frontier.length && d < 60) {
        const nxt = [];
        d++;
        for (const x of frontier) { const ox = G.edges[x]; for (let e = 0; e < ox.length; e += 4) { const y = ox[e]; if (visited.has(y)) continue; visited.add(y); if (seen(y)) { found = d; break; } nxt.push(y); } if (found >= 0) break; }
        frontier = nxt;
      }
      if (found < 0) found = d;
      depthSum += found; depthMax = Math.max(depthMax, found);
    }
  }
  let bfsStates = 0; for (let i = 0; i < N; i++) if (G.dist[i] < len) bfsStates++;
  const t = S.astar(L, s0, 3000000);
  const conflict = Math.max(0, len - bound);
  const forcedPct = len ? f.forcedSteps / len : 0;
  const m = {
    len, bound, conflict, conflictPct: len ? conflict / len : 0, interleave: +inter.toFixed(2), solutions: +Math.log10(Math.max(1, ways[0])).toFixed(2),
    forcedPct: +forcedPct.toFixed(2), rise: f.rise, dead: f.dead, trap: entries ? +(depthSum / entries).toFixed(2) : 0, trapMax: depthMax, trapEntries: entries,
    bfsStates, astar: t.expanded, states: N, effort: f.effort, greedy: an.greedy, switches: f.switches, groups: f.groups, boats: L.n,
    cells: L.w * L.h, random40: f.randomSolve40,
  };
  if (keep) { Object.defineProperty(m, '_', { value: { L, G, an }, enumerable: false }); } // for callers that look further (not written to disk)
  // one ordering number: the log of the work a searching player faces, plus what makes it deceptive
  m.index = +(1.4 * Math.log2(1 + len) + 1.6 * Math.log2(1 + conflict) + 0.9 * Math.log2(1 + m.effort) + 0.5 * Math.log2(1 + bfsStates)
    + 1.2 * m.interleave + 6 * m.dead + 1.5 * Math.min(m.trap, 6) + 0.4 * Math.min(m.rise, 8) - 1.2 * Math.min(m.solutions, 3)).toFixed(1);
  return m;
}

function spearman(a, b) {
  const rank = v => { const ix = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]), r = []; ix.forEach(([, i], k) => { r[i] = k; }); return r; };
  const ra = rank(a), rb = rank(b), n = a.length; let d2 = 0;
  for (let i = 0; i < n; i++) d2 += (ra[i] - rb[i]) ** 2;
  return 1 - 6 * d2 / (n * (n * n - 1));
}

module.exports = { measure, spearman };

if (require.main === module) {
  const file = process.argv[2] || path.join(__dirname, '..', 'levels.json');
  const levels = JSON.parse(fs.readFileSync(file, 'utf8'));
  const rows = [];
  for (const l of levels) {
    const m = measure({ grid: l.grid, blocks: l.blocks });
    if (!m) { console.log(`level ${l.id}: too large to measure`); continue; }
    rows.push({ id: l.id, m });
  }
  const pad = (v, n) => String(v).padStart(n);
  const head = 'id  size  len bound conf% inter sol  forced rise dead  trap  states   bfs    astar  effort  index';
  const lines = rows.map(({ id, m }) => `${pad(id, 3)} ${pad(m.cells, 5)} ${pad(m.len, 4)} ${pad(m.bound, 5)} ${pad((100 * m.conflictPct).toFixed(0), 4)} ${pad(m.interleave, 5)} ${pad(m.solutions, 4)} ${pad(m.forcedPct, 6)} ${pad(m.rise, 4)} ${pad(m.dead, 5)} ${pad(m.trap, 5)} ${pad(m.states, 7)} ${pad(m.bfsStates, 6)} ${pad(m.astar, 7)} ${pad(m.effort, 7)} ${pad(m.index, 6)}`);
  fs.writeFileSync(path.join(__dirname, 'metrics-report.txt'), head + '\n' + lines.join('\n') + '\n');
  console.log(head + '\n' + lines.join('\n'));
  const ids = rows.map(r => r.id);
  console.log('\nSpearman with the level number:');
  for (const k of ['len', 'conflict', 'conflictPct', 'interleave', 'forcedPct', 'dead', 'trap', 'bfsStates', 'astar', 'effort', 'index']) console.log(`  ${k.padEnd(12)} ${spearman(ids, rows.map(r => +r.m[k])).toFixed(2)}`);
}

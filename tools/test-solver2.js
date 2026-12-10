#!/usr/bin/env node
'use strict';
// Checks of tools/solver2.js against the plain breadth-first solver and the full forward graph:
//   1. A* finds a solution of exactly the BFS length (the heuristic never overestimates);
//   2. A* expands fewer states than BFS (reported);
//   3. pred is complete on real boards: every forward edge into a state is among its predecessors.
//   node tools/test-solver2.js [pool-sample-size]
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js'), S = require('./solver2.js');
const ROOT = path.join(__dirname, '..'), POOLS = path.join(__dirname, 'pools');
const SAMPLE = +process.argv[2] || 60;

const boards = JSON.parse(fs.readFileSync(path.join(ROOT, 'levels.json'), 'utf8')).map(l => ({ name: 'level ' + l.id, level: { grid: l.grid, blocks: l.blocks } }));
let pool = [];
for (const f of fs.readdirSync(POOLS)) if (/^c(2|3|5|6|16|17|18|19|20)-\d+\.json$/.test(f)) pool = pool.concat(JSON.parse(fs.readFileSync(path.join(POOLS, f), 'utf8')).out);
let r = 12345; const rnd = () => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return r / 4294967296; };
pool.filter(c => c.states >= 300 && c.states <= 60000 && c.len >= 12).sort(() => rnd() - .5).slice(0, SAMPLE).forEach((c, i) => boards.push({ name: 'pool ' + i, level: c.level }));

let bad = 0, sumB = 0, sumA = 0, runs = 0, predChecked = 0, predMissing = 0, predExtra = 0, predBoards = 0;
for (const b of boards) {
  const L = E.parse(b.level), s0 = E.initState(L);
  if (!S.supportsH(L)) continue;
  const bfs = E.solve(L, s0, 400000);
  if (bfs.status !== 'solved') continue;
  const G = A.explore(L, s0, 400000);
  const t = S.astar(L, s0, 800000);
  runs++;
  if (t.status !== 'solved' || t.path.length !== bfs.path.length) { bad++; console.log(`MISMATCH ${b.name}: bfs ${bfs.path.length}, astar ${t.status} ${t.path && t.path.length}`); continue; }
  // the path really wins
  let s = s0; for (const [rp, sg] of t.path) s = E.step(L, s, rp, sg).s;
  if (!E.isWin(L, s)) { bad++; console.log(`BAD PATH ${b.name}`); continue; }
  sumB += G ? G.states.length : 0; sumA += t.expanded;
  if (S.supportsPred(L) && G && G.states.length <= 6000) {
    predBoards++;
    const fwd = new Map();
    G.states.forEach((st, i) => { for (let k = 0; k < G.edges[i].length; k += 4) { const j = G.edges[i][k]; if (!fwd.has(j)) fwd.set(j, new Set()); fwd.get(j).add(E.key(st) + '|' + G.edges[i][k + 1] + '|' + G.edges[i][k + 2]); } });
    for (let j = 0; j < G.states.length; j += Math.max(1, (G.states.length / 150) | 0)) {
      const got = new Set(S.pred(L, G.states[j]).map(p => E.key(p.s) + '|' + p.rep + '|' + p.sign));
      predChecked++;
      for (const k of fwd.get(j) || []) if (!got.has(k)) { predMissing++; if (predMissing <= 3) console.log(`pred misses an edge on ${b.name}, state ${j}`); }
      predExtra += got.size - [...(fwd.get(j) || [])].filter(k => got.has(k)).length;
    }
  }
}
console.log(`${runs} boards: A* matches BFS on ${runs - bad}, ${bad} mismatches`);
console.log(`explored by BFS (full graph) ${sumB} vs expanded by A* ${sumA}  (${(sumB / Math.max(1, sumA)).toFixed(1)}x fewer)`);
console.log(`pred on ${predBoards} boards, ${predChecked} states: missing ${predMissing} forward edges; ${predExtra} extra predecessors (unreachable from the start, fine)`);
process.exit(bad || predMissing ? 1 : 0);

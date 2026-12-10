#!/usr/bin/env node
'use strict';
// Checks of tools/tug2.js on random tugboat boards:
//   1. breadth first search over succ finds the push count of tug.js solve (same moves, macro states)
//   2. bound never exceeds the true number of pushes, and a state with an infinite bound cannot be solved
//   3. pred is complete: every forward edge into a state is among its predecessors (and each pred is a real push)
//   4. walk turns a push list into a tug string that really wins when played with tug.js
const assert = require('assert');
const T = require('../tug.js'), U = require('./tug2.js');
let seed = 2024; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
let boards = 0, solved = 0, checked = 0, bad = 0, frozenSeen = 0, deadSeen = 0, astarExp = 0, graphStates = 0;
for (let t = 0; t < 400; t++) {
  const w = 4 + (rnd() * 3 | 0), h = 4 + (rnd() * 2 | 0), g = Array.from({ length: h }, () => Array(w).fill('.'));
  for (let k = 0; k < 2 + (rnd() * 4 | 0); k++) g[rnd() * h | 0][rnd() * w | 0] = rnd() < .5 ? 'x' : '#';
  const free = []; g.forEach((r, y) => r.forEach((c, x) => { if (c === '.') free.push([x, y]); }));
  const n = 2 + (rnd() < .4 ? 1 : 0);
  if (free.length < n * 2 + 2) continue;
  free.sort(() => rnd() - .5);
  const barges = []; for (let i = 0; i < n; i++) barges.push({ x: free[i][0], y: free[i][1], g: i, tx: free[n + i][0], ty: free[n + i][1] });
  if (rnd() < .5) barges[1].g = barges[0].g;
  const level = { grid: g.map(r => r.join('')), tug: { x: free[2 * n][0], y: free[2 * n][1] }, barges };
  const L = T.parse(level), s0 = T.init(level);
  if (T.isWin(L, s0)) continue;
  const G = U.explore(L, s0, 40000);
  if (!G) continue;
  boards++;
  // 1. same fewest pushes as tug.js
  const ref = T.solve(L, s0, 400000);
  const dist = new Int32Array(G.states.length).fill(-1); dist[0] = 0;
  const win = []; for (let i = 0; i < G.states.length; i++) { if (T.isWin(L, G.states[i])) win.push(i); }
  let best = -1; const q = [0];
  for (let a = 0; a < q.length; a++) { const i = q[a]; if (T.isWin(L, G.states[i])) { best = dist[i]; break; } for (let k = 0; k < G.edges[i].length; k += 3) { const j = G.edges[i][k]; if (dist[j] < 0) { dist[j] = dist[i] + 1; q.push(j); } } }
  if (ref.status === 'solved') { solved++; assert.strictEqual(best, ref.path.length, `board ${t}: macro BFS ${best}, tug.solve ${ref.path.length}`); } else assert.strictEqual(best, -1, `board ${t}: tug.solve finds none, macro BFS ${best}`);
  // 2. the bound and the dead cells
  const hf = U.bound(L);
  if (ref.status === 'solved') assert.ok(hf(U.norm(L, s0)) <= ref.path.length, `board ${t}: bound ${hf(U.norm(L, s0))} > ${ref.path.length}`);
  const rev = Array.from({ length: G.states.length }, () => []);
  G.states.forEach((st, i) => { for (let k = 0; k < G.edges[i].length; k += 3) rev[G.edges[i][k]].push(i); });
  const live = new Uint8Array(G.states.length), lq = [];
  win.forEach(i => { live[i] = 1; lq.push(i); });
  for (let a = 0; a < lq.length; a++) for (const i of rev[lq[a]]) if (!live[i]) { live[i] = 1; lq.push(i); }
  G.states.forEach((st, i) => { if (!live[i]) return; assert.ok(hf(st) < U.INF, `board ${t}: a solvable state has an infinite bound`); });
  const tabs = U.pushTables(L);
  G.states.forEach((st, i) => { if (live[i]) assert.ok(!U.freezeDead(L, st, tabs), `board ${t}: a solvable state is called frozen`); else frozenSeen += U.freezeDead(L, st, tabs) ? 1 : 0; deadSeen += live[i] ? 0 : 1; });
  const a = U.astar(L, s0, 400000);
  if (ref.status === 'solved') assert.ok(a.status === 'solved' && a.path.length === ref.path.length, `board ${t}: astar ${a.status} ${a.path && a.path.length}, tug.solve ${ref.path.length}`); else assert.strictEqual(a.status, 'unsolvable', `board ${t}: astar says ${a.status} where there is no solution`);
  astarExp += a.expanded; graphStates += G.states.length;
  // 3. pred
  const fwd = new Map();
  G.states.forEach((st, i) => { for (let k = 0; k < G.edges[i].length; k += 3) { const j = G.edges[i][k]; if (!fwd.has(j)) fwd.set(j, new Set()); fwd.get(j).add(U.key(st) + '|' + G.edges[i][k + 1] + '|' + G.edges[i][k + 2]); } });
  for (let j = 0; j < G.states.length; j += Math.max(1, (G.states.length / 80) | 0)) {
    const got = new Set(U.pred(L, G.states[j]).map(p => U.key(p.s) + '|' + p.b + '|' + p.d));
    checked++;
    for (const k of fwd.get(j) || []) assert.ok(got.has(k), `board ${t}: pred misses an edge into state ${j}`);
    for (const p of U.pred(L, G.states[j])) { // every predecessor really pushes into j
      const hit = U.succ(L, p.s).some(x => U.key(x.s) === U.key(G.states[j]) && x.b === p.b && x.d === p.d);
      assert.ok(hit, `board ${t}: a predecessor does not push into the state`);
    }
  }
  // 4. walk
  if (ref.status === 'solved' && ref.path.length) {
    const str = U.walk(L, T.init(level), ref.path);
    assert.ok(str, `board ${t}: walk failed`);
    let st = T.init(level);
    for (const c of str) { const r = T.step(L, st, 'URDL'.indexOf(c)); assert.ok(r, `board ${t}: walk makes an illegal move`); st = r.s; }
    assert.ok(T.isWin(L, st), `board ${t}: walk does not win`);
  }
}
assert.ok(boards > 80 && solved > 30, `boards ${boards}, solved ${solved}`);
console.log(`    freeze test names ${frozenSeen} of ${deadSeen} dead positions; A* expanded ${astarExp} against ${graphStates} positions in the full graphs`);
console.log(`ok  ${boards} random tugboat boards (${solved} solvable): macro search = tug.solve, bound admissible, pred complete on ${checked} states, walk wins`);

// ---------- silt channels and water levels in the tugboat game ----------
{
  const lvl = (grid, tug, barges) => ({ grid, tug: { x: tug[0], y: tug[1] }, barges: barges.map(([x, y, tx, ty, g], i) => ({ x, y, tx, ty, g: g === undefined ? i : g })) });
  // 1. silt: the cell silts when the barge is pushed off it; the tug in it may sail out but never back in
  {
    const level = lvl(['..C..'], [0, 0], [[1, 0, 4, 0]]), L = T.parse(level);
    let s = T.step(L, T.init(level), 1).s; // barge onto the silt cell (2,0), tug at (1,0)
    assert.ok(!T.silted(L, s, 2));
    const r = T.step(L, s, 1); // barge off it: the cell silts and the tug stands in it
    assert.ok(r.silt && r.silt[0] === 2 && T.silted(L, r.s, 2) && r.s[0] === 2);
    assert.strictEqual(T.region(L, r.s), 2); // sitting in the silt, its place is that cell itself
    const out = T.step(L, r.s, 3);
    assert.ok(out && out.s[0] === 1);
    assert.strictEqual(T.step(L, out.s, 1), null); // never back in
  }
  // 2. water levels: raised water is a wall to a low barge and to the low tug
  {
    const a = lvl(['..1'], [0, 0], [[1, 0, 1, 0]]);
    assert.strictEqual(T.step(T.parse(a), T.init(a), 1), null);
    const b = lvl(['.1.'], [0, 0], [[2, 0, 2, 0]]);
    assert.strictEqual(T.step(T.parse(b), T.init(b), 1), null);
  }
  // 3. pump: a barge pushed onto it turns the chamber; the tug walking over it does not
  {
    assert.throws(() => T.parse(lvl(['x.1x', '.P..'], [0, 1], [[2, 1, 2, 1]])), /touches no lock chamber/);
    const level = lvl(['xL1x', '.P..'], [3, 1], [[2, 1, 1, 1]]), L = T.parse(level);
    const s0 = T.init(level);
    assert.strictEqual(T.levelOf(L, s0, 1), 0);
    const r = T.step(L, s0, 3); // push the barge left from (2,1) onto the pump (1,1)
    assert.ok(r && r.pushed === 0 && r.lock && T.levelOf(L, r.s, 1) === 1, 'the barge on the pump turns the chamber up');
    const walkOnly = lvl(['xL1x', '.P..'], [0, 1], [[3, 1, 3, 1]]), Lw = T.parse(walkOnly);
    const w = T.step(Lw, T.init(walkOnly), 1); // the tug steps onto the pump
    assert.ok(w && !w.lock && T.levelOf(Lw, w.s, 1) === 0, 'the tug alone turns nothing');
    assert.notStrictEqual(T.init(level).join(','), r.s.join(',')); // the chamber level is in the state
  }
  // 4. random boards with silt, raised water and chambers: the generic solver, the macro search and A* agree,
  //    pred is complete, walk wins
  {
    let seed2 = 777; const rnd2 = () => { seed2 = (Math.imul(seed2, 1103515245) + 12345) >>> 0; return seed2 / 4294967296; };
    let boards2 = 0, solved2 = 0, preds2 = 0, unsolved2 = 0;
    for (let t = 0; t < 600; t++) {
      const w = 5 + (rnd2() * 2 | 0), h = 4 + (rnd2() * 2 | 0), g = Array.from({ length: h }, () => Array(w).fill('.'));
      for (let k = 0; k < 1 + (rnd2() * 3 | 0); k++) g[rnd2() * h | 0][rnd2() * w | 0] = ['x', '#', 'C', 'C', '1'][rnd2() * 5 | 0];
      if (rnd2() < .6) { const cx = 1 + (rnd2() * (w - 2) | 0), cy = rnd2() * h | 0, py = cy + (cy + 1 < h ? 1 : -1); if (g[cy][cx] === '.' && g[py][cx] === '.') { g[cy][cx] = rnd2() < .5 ? 'L' : 'H'; g[py][cx] = 'P'; } }
      const free = []; g.forEach((r, y) => r.forEach((c, x) => { if ('.1'.includes(c)) free.push([x, y]); }));
      if (free.length < 8) continue;
      free.sort(() => rnd2() - .5);
      const n = 2, barges = [0, 1].map(i => ({ x: free[i][0], y: free[i][1], g: i, tx: free[2 + i][0], ty: free[2 + i][1] }));
      if (rnd2() < .4) barges[1].g = 0;
      const level = { grid: g.map(r => r.join('')), tug: { x: free[4][0], y: free[4][1] }, barges };
      let L; try { L = T.parse(level); } catch (e) { continue; }
      const s0 = T.init(level); if (T.isWin(L, s0)) continue;
      const G = U.explore(L, s0, 30000); if (!G) continue;
      boards2++;
      const ref = T.solve(L, s0, 200000); // the generic search (the level has silt or levels) or the typed one
      const dist = new Int32Array(G.states.length).fill(-1); dist[0] = 0; let best2 = -1; const q2 = [0];
      for (let a = 0; a < q2.length; a++) { const i = q2[a]; if (T.isWin(L, G.states[i])) { best2 = dist[i]; break; } for (let k = 0; k < G.edges[i].length; k += 3) { const j = G.edges[i][k]; if (dist[j] < 0) { dist[j] = dist[i] + 1; q2.push(j); } } }
      if (process.env.DEBUG_PRED && ref.status === 'solved' && best2 !== ref.path.length) console.log('MISMATCH', JSON.stringify(level), JSON.stringify(ref.path));
      if (ref.status === 'solved') { solved2++; assert.strictEqual(best2, ref.path.length, `silt board ${t}: explore ${best2}, solve ${ref.path.length}`); } else { unsolved2++; assert.strictEqual(best2, -1, `silt board ${t}: solve finds none, explore ${best2}`); }
      const a = U.astar(L, s0, 200000);
      if (ref.status === 'solved') assert.ok(a.status === 'solved' && a.path.length === ref.path.length, `silt board ${t}: astar ${a.status}`); else assert.strictEqual(a.status, 'unsolvable', `silt board ${t}: astar ${a.status}`);
      const fwd = new Map();
      G.states.forEach((st, i) => { for (let k = 0; k < G.edges[i].length; k += 3) { const j = G.edges[i][k]; if (!fwd.has(j)) fwd.set(j, new Set()); fwd.get(j).add(U.key(st) + '|' + G.edges[i][k + 1] + '|' + G.edges[i][k + 2]); } });
      for (let j = 0; j < G.states.length; j += Math.max(1, (G.states.length / 60) | 0)) {
        const got = new Set(U.pred(L, G.states[j]).map(p => U.key(p.s) + '|' + p.b + '|' + p.d));
        preds2++;
        for (const k of fwd.get(j) || []) { if (!got.has(k) && process.env.DEBUG_PRED) { const [ks, b0, d0] = k.split('|'); console.log(JSON.stringify(level), 'state', JSON.stringify(G.states[j]), 'missing from', JSON.stringify([...ks].map(c => c.charCodeAt(0))), 'push', b0, d0); } assert.ok(got.has(k), `silt board ${t}: pred misses an edge into state ${j}`); }
      }
      if (ref.status === 'solved' && ref.path.length) {
        const str = U.walk(L, T.init(level), ref.path); assert.ok(str, `silt board ${t}: walk failed`);
        let st = T.init(level); for (const c of str) { const r = T.step(L, st, 'URDL'.indexOf(c)); assert.ok(r, `silt board ${t}: walk illegal`); st = r.s; }
        assert.ok(T.isWin(L, st), `silt board ${t}: walk does not win`);
      }
    }
    assert.ok(boards2 > 60 && solved2 > 15 && unsolved2 > 5, `silt boards ${boards2}, solved ${solved2}, unsolved ${unsolved2}`);
    console.log(`ok  silt, raised water and lock chambers: rules; ${boards2} random boards (${solved2} solvable): generic solver = macro search = A*, pred complete on ${preds2} states, walk wins`);
  }
}

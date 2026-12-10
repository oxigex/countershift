#!/usr/bin/env node
'use strict';
// The generator for tugboat levels, after Bento, Pereira, Lelis (2019): the basin is drawn by hand
// (tools/tug-templates.js); the barges are put on their berths and the search runs BACKWARDS (tug2.pred, the
// pulls of Sokoban generators), so every position found can be solved by construction and its distance is exact.
// The farthest positions are measured (tools/tugmetrics.js) and judged: the three players who do not think must
// fail, every barge has to be pushed at least once. What passes is written to tools/pools/tbeta-<template>-<seed>.json.
//   node tools/tug-beta.js [--template id|all] [--seed 1] [--minutes 2] [--cap 60000]
const fs = require('fs'), path = require('path');
const T = require('../tug.js'), U = require('./tug2.js'), M = require('./tugmetrics.js'), J = require('./tug-judge.js'), C = require('./campaign.js'), TPL = require('./tug-templates.js'), A = require('./analyze.js');
const ARGS = process.argv.slice(2), flag = (n, d) => { const i = ARGS.indexOf(n); return i >= 0 ? ARGS[i + 1] : d; };
const POOLS = path.join(__dirname, 'pools');
const MCAP = +flag('--mcap', 900000); // the largest graph a candidate is measured on
const KEEP = +flag('--keep', 1200), DIVE = +flag('--dive', 30), PICKS = +flag('--picks', 10), LITE = +flag('--budget', 1500000);

function newGoal(tpl, R) {
  const ri = n => Math.floor(R() * n), free = [];
  tpl.grid.forEach((row, y) => [...row].forEach((c, x) => { if (c === '.' || c === '1') free.push([x, y]); }));
  const n = tpl.barges[0] + ri(tpl.barges[1] - tpl.barges[0] + 1);
  free.sort(() => R() - .5);
  const berths = free.slice(0, n), g = Array.from({ length: n }, (_, i) => i);
  for (let r = 0; r < tpl.ropes; r++) {
    const size = 2 + (R() < .3 ? 1 : 0), pick = [];
    for (let i = 0; i < n && pick.length < size; i++) if (g[i] === i && R() < .7) pick.push(i);
    if (pick.length >= 2) pick.forEach(i => { g[i] = pick[0]; });
  }
  if (n >= 2 && g.every(v => v === g[0])) g[n - 1] = n - 1; // never a single rope group: the judge would turn it away
  return { n, berths, g, spare: free.slice(n) };
}

function backward(tpl, goal, R, cap) {
  const w = tpl.grid[0].length;
  const level0 = { grid: tpl.grid, tug: { x: goal.spare[0][0], y: goal.spare[0][1] }, barges: goal.berths.map(([x, y], i) => ({ x, y, g: goal.g[i], tx: x, ty: y })) };
  const L = T.parse(level0), seeds = [], dist = new Map(), states = [], dd = [], par = [], mv = [];
  // the barges are home; the tug may wait anywhere, the chambers stand at either level, and some silt may have closed
  const nComp = L.hasLocks ? Math.max(...L.comp) + 1 : 0, wsz = L.siltCells.length;
  for (const [x, y] of goal.spare.slice(0, 4)) for (let wd = 0; wd < (L.hasLocks ? 1 << nComp : 1); wd++) for (let sm = 0; sm < (L.hasSilt ? 3 : 1); sm++) {
    const s = [y * w + x].concat(goal.berths.map(([bx, by]) => by * w + bx));
    for (let k = 0; k < L.extras; k++) s.push(0);
    if (L.hasLocks) s[L.lockAt] = wd;
    for (let q = 0; q < wsz; q++) if (sm === 2 || (sm === 1 && R() < .5)) s[L.siltAt + ((q / 15) | 0)] |= 1 << (q % 15);
    const ns = U.norm(L, s), k = U.key(ns);
    if (!dist.has(k)) { dist.set(k, 0); states.push(ns); dd.push(0); par.push(-1); mv.push(null); }
  }
  for (let i = 0; i < states.length && states.length < cap; i++) {
    for (const p of U.pred(L, states[i])) {
      const k = U.key(p.s); if (dist.has(k)) continue;
      dist.set(k, dd[i] + 1); states.push(p.s); dd.push(dd[i] + 1); par.push(i); mv.push([p.b, p.d]);
      if (states.length >= cap) break;
    }
  }
  // a dive: from the deepest layers only, a beam of positions goes on backwards, so that longer ways are found than the
  // breadth first cap allows (their distances are then upper bounds; the solver measures the exact length)
  let top = Math.max(...dd), front = states.map((_, i) => i).filter(i => dd[i] >= top - 1);
  for (let layer = 0; layer < DIVE && front.length; layer++) {
    front.sort(() => R() - .5); front = front.slice(0, 2500);
    const next = [];
    for (const i of front) for (const p of U.pred(L, states[i])) {
      const k = U.key(p.s); if (dist.has(k)) continue;
      dist.set(k, dd[i] + 1); states.push(p.s); dd.push(dd[i] + 1); par.push(i); mv.push([p.b, p.d]); next.push(states.length - 1);
    }
    front = next;
  }
  return { L, states, dd, par, mv };
}

function asLevel(tpl, B, i, goal, R) {
  const L = B.L, s = B.states[i], w = L.w;
  for (let b = 0; b < L.n; b++) { if (s[b + 1] === L.tgt[b]) return null; if ('CPQ'.includes(tpl.grid[(s[b + 1] / w) | 0][s[b + 1] % w])) return null; } // every barge has a way to go; none starts on silt or a pump
  for (let k = 0; k < Math.ceil(L.siltCells.length / 15); k++) if (s[L.siltAt + k]) return null; // no silt closed yet
  if (L.hasSilt && T.silted(L, s, s[0])) return null;
  const cells = [...U.reach(L, s)].filter(c => !'CPQ'.includes(tpl.grid[(c / w) | 0][c % w])), tugCell = cells[Math.floor(R() * cells.length)];
  if (tugCell === undefined) return null;
  const grid = tpl.grid.map(r => r.split(''));
  if (L.hasLocks) for (let q = 0; q < w * L.h; q++) if (L.comp[q] >= 0) grid[(q / w) | 0][q % w] = (s[L.lockAt] >> L.comp[q]) & 1 ? 'H' : 'L';
  const first = new Map();
  const barges = goal.berths.map(([tx, ty], b) => { if (!first.has(goal.g[b])) first.set(goal.g[b], b); return { x: s[b + 1] % w, y: (s[b + 1] / w) | 0, g: first.get(goal.g[b]), tx, ty }; });
  return { grid: grid.map(r => r.join('')), tug: { x: tugCell % w, y: (tugCell / w) | 0 }, barges };
}

const sig = level => level.grid.join('/') + '|' + level.tug.x + ',' + level.tug.y + '|' + level.barges.map(b => [b.x, b.y, b.g, b.tx, b.ty]).join(';');

function run(tpl, seed, minutes, cap, out) {
  const R = C.rng(seed * 7919 + tpl.id.length * 104729 + tpl.id.charCodeAt(0)), t0 = Date.now(), kept = [], seen = new Set();
  const stats = { lite: 0, goals: 0, states: 0, cand: 0, measured: 0, easy: 0, big: 0, kept: 0 };
  const left = () => Date.now() - t0 < minutes * 60000, write = () => { fs.writeFileSync(out + '.tmp', JSON.stringify({ template: tpl.id, seed, stats, out: kept })); fs.renameSync(out + '.tmp', out); }; // whole or not at all, even if the process dies
  while (left()) {
    const goal = newGoal(tpl, R);
    let B; try { B = backward(tpl, goal, R, cap); } catch (e) { continue; }
    stats.goals++; stats.states += B.states.length;
    const noSilt = st => { for (let k = 0; k < Math.ceil(B.L.siltCells.length / 15); k++) if (st[B.L.siltAt + k]) return false; return true; };
    const idx = B.states.map((_, i) => i).filter(i => noSilt(B.states[i])).sort((a, b) => B.dd[b] - B.dd[a]), picks = []; // only positions where no silt has closed yet can start a level
    for (const i of idx) { if (picks.length >= PICKS) break; if (B.dd[i] >= 6) picks.push(i); }
    for (let k = 0; k < 6; k++) { const i = idx[Math.floor(R() * Math.min(idx.length, 300))]; if (B.dd[i] >= 6) picks.push(i); }
    for (const i of picks) {
      if (!left()) break;
      const level = asLevel(tpl, B, i, goal, R);
      if (!level) continue;
      stats.cand++;
      const k = sig(level); if (seen.has(k)) continue; seen.add(k);
      let m; try { m = M.measure(level, MCAP, true); } catch (e) { m = null; }
      if (!m) { // too large for the whole graph: the graph-free measure, with the exact distance from the backward search
        try { m = M.measureLite(level, B.dd[i], LITE, false); } catch (e) { m = null; }
        if (!m) { stats.big++; continue; }
        stats.lite++;
      }
      stats.measured++;
      if (m.greedy || m.look || m.random > 0.01 || !m.movedAll) { stats.easy++; continue; }
      let path = m._ && m._.path; // the shortest way: from the complete graph, or the solver, or else the search's own chain
      if (!path) { path = []; for (let j = i; B.par[j] >= 0; j = B.par[j]) path.push(B.mv[j]); }
      // the judge: decomposition, one busy group, one group after another, pieces that change nothing
      let v; try { v = J.judge(level, m, path, { allowSingle: tpl.chapter <= 1 }); } catch (e) { v = { ok: false, why: 'judge failed' }; }
      if (!v.ok) { stats.judged = stats.judged || {}; stats.judged[v.why] = (stats.judged[v.why] || 0) + 1; continue; }
      const sol = U.walk(B.L, T.init(level), path);
      if (!sol) continue;
      stats.kept++;
      kept.push({ template: tpl.id, chapter: tpl.chapter, level, solution: sol, m: { ...m }, j: v.j, score: v.score });
      if (kept.length > KEEP * 1.2) { kept.sort((a, b) => b.score - a.score); kept.length = KEEP; } // the best only, so the night does not fill the disk
    }
    write();
  }
  write();
  return stats;
}

function main() {
  const want = flag('--template', 'all'), seed = +flag('--seed', 1), minutes = +flag('--minutes', 2), cap = +flag('--cap', 60000);
  fs.mkdirSync(POOLS, { recursive: true });
  for (const tpl of TPL.filter(t => want === 'all' || t.id === want)) {
    const st = run(tpl, seed, minutes, cap, path.join(POOLS, `tbeta-${tpl.id}-${seed}.json`));
    console.log(`${tpl.id.padEnd(13)} goals ${st.goals} states ${st.states} candidates ${st.cand} measured ${st.measured} (graph-free ${st.lite}) | easy players ${st.easy} too big ${st.big} | judged out ${JSON.stringify(st.judged || {})} | kept ${st.kept}`);
  }
}
if (require.main === module) main();

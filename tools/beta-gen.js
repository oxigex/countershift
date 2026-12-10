#!/usr/bin/env node
'use strict';
// The generator of the redesign, after Bento, Pereira and Lelis (2019, "Procedural Generation of Initial States of
// Sokoban"): the basin is drawn by hand (tools/templates.js), the generator only chooses the starting state of its
// boats. Boats are put on their berths first, and the search runs BACKWARDS from there with solver2's pred, so every
// state it finds can be solved by construction and its distance from the berths is exact (breadth first, so
// the first time a state is found is the shortest way). Of the states that can be a start (no silt closed yet, nobody
// on a pump, a bar or a gate) the farthest ones are measured (tools/metrics.js) and judged:
//   - the three players who do not think fail (always towards the berths; four moves of look-ahead; random presses),
//   - every boat has to move, every special piece has to matter (tools/analyze.js tileProblems),
// and whatever passes is written with its measures to tools/pools/beta-<template>-<seed>.json for the picker.
//   node tools/beta-gen.js [--template id|all] [--seed 1] [--minutes 5] [--cap 30000] [--out dir]
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js'), S = require('./solver2.js'), M = require('./metrics.js');
const TH = require('./think.js'), CP = require('./classic-pick.js'), C = require('./campaign.js'), TPL = require('./templates.js');

const ARGS = process.argv.slice(2);
const flag = (n, d) => { const i = ARGS.indexOf(n); return i >= 0 ? ARGS[i + 1] : d; };
const POOLS = flag('--out', path.join(__dirname, 'pools'));

function newGoal(tpl, R) {
  const ri = n => Math.floor(R() * n);
  const free = [];
  tpl.grid.forEach((row, y) => [...row].forEach((c, x) => { if (c === '.' || c === '1') free.push([x, y]); }));
  const n = tpl.boats[0] + ri(tpl.boats[1] - tpl.boats[0] + 1);
  free.sort(() => R() - .5);
  const berths = free.slice(0, n);
  const g = Array.from({ length: n }, (_, i) => i);
  for (let r = 0; r < tpl.ropes; r++) { // a rope joins two or three boats
    const size = 2 + (R() < .3 ? 1 : 0), pick = [];
    for (let i = 0; i < n && pick.length < size; i++) if (g[i] === i && R() < .7) pick.push(i);
    if (pick.length >= 2) pick.forEach(i => { g[i] = pick[0]; });
  }
  const blocks = berths.map(([x, y], i) => ({ x, y, d: 'URDL'[ri(4)], g: g[i], tx: x, ty: y }));
  return { blocks, n };
}

// breadth first search backwards from every way the boats can sit on their berths
function backward(tpl, goal, R, cap) {
  const level0 = { grid: tpl.grid, blocks: goal.blocks };
  const L = E.parse(level0), n = L.n, s0 = E.initState(L);
  const seeds = [], words = Math.ceil(L.siltCells.length / 15), nComp = L.hasLocks ? L.lvl && Math.max(...L.comp) + 1 : 0;
  for (let k = 0; k < 6; k++) {
    for (let w = 0; w < (L.hasLocks ? 1 << nComp : 1); w++) {
      for (let sm = 0; sm < (L.hasSilt ? 3 : 1); sm++) {
        const s = s0.slice();
        if (k) for (let i = 0; i < n; i++) s[n + i] = Math.floor(R() * 4);
        if (L.hasLocks) s[L.lockAt] = w;
        if (L.hasSilt) for (let q = 0; q < L.siltCells.length; q++) if (sm === 2 || (sm === 1 && R() < .5)) s[L.siltAt + ((q / 15) | 0)] |= 1 << (q % 15);
        seeds.push(s);
      }
    }
  }
  const dist = new Map(), states = [], dd = [];
  for (const s of seeds) { const k = E.key(s); if (dist.has(k)) continue; dist.set(k, 0); states.push(s); dd.push(0); }
  for (let i = 0; i < states.length && states.length < cap; i++) {
    for (const p of S.pred(L, states[i])) {
      const k = E.key(p.s);
      if (dist.has(k)) continue;
      dist.set(k, dd[i] + 1); states.push(p.s); dd.push(dd[i] + 1);
      if (states.length >= cap) break;
    }
  }
  return { L, states, dd };
}

// can this state be the start of a level? returns the level or null
function asLevel(tpl, L, s, goal) {
  const n = L.n, w = L.w;
  for (let i = 0; i < n; i++) { const ch = tpl.grid[(s[i] / w) | 0][s[i] % w]; if ('#xC*OPQG'.includes(ch)) return null; if (s[i] === L.tgt[i]) return null; }
  for (let q = 0; q < L.siltCells.length; q++) if (s[L.siltAt + ((q / 15) | 0)] >> (q % 15) & 1) return null;
  const grid = tpl.grid.map(r => r.split(''));
  if (L.hasLocks) for (let q = 0; q < w * L.h; q++) if (L.comp[q] >= 0) grid[(q / w) | 0][q % w] = (s[L.lockAt] >> L.comp[q]) & 1 ? 'H' : 'L';
  const first = new Map();
  const blocks = goal.blocks.map((b, i) => {
    if (!first.has(s[2 * n + i])) first.set(s[2 * n + i], i);
    return { x: s[i] % w, y: (s[i] / w) | 0, d: E.DIRS[s[n + i]], g: first.get(s[2 * n + i]), tx: b.tx, ty: b.ty };
  });
  return { grid: grid.map(r => r.join('')), blocks };
}

// the three players who do not think, and the pieces that must matter
function judge(level, m) {
  const { L, G, an } = m._;
  if (an.greedy || !an.movedAll || m.random40 > 0.01) return 'easy-player';
  const H = new Int32Array(G.states.length);
  for (let i = 0; i < H.length; i++) H[i] = TH.looks(L, G.states[i]);
  if (TH.lookaheadWins(L, G, H, 4, 2 * CP.limitOf(m.len))) return 'lookahead';
  if (A.tileProblems(level, m.len, 300000).length) return 'decorative';
  return null;
}

function run(tpl, seed, minutes, cap, out) {
  const R = C.rng(seed * 7919 + tpl.id.length * 104729 + tpl.id.charCodeAt(0)), t0 = Date.now(), kept = [], seen = new Set();
  const stats = { goals: 0, states: 0, cand: 0, measured: 0, easy: 0, lookahead: 0, decorative: 0, kept: 0, big: 0 };
  const left = () => Date.now() - t0 < minutes * 60000;
  const write = () => fs.writeFileSync(out, JSON.stringify({ template: tpl.id, seed, stats, out: kept }));
  while (left()) {
    const goal = newGoal(tpl, R);
    let B; try { B = backward(tpl, goal, R, cap); } catch (e) { continue; }
    stats.goals++; stats.states += B.states.length;
    // the farthest starts, and a few nearer ones for variety
    const idx = B.states.map((_, i) => i).sort((a, b) => B.dd[b] - B.dd[a]);
    const picks = [];
    for (const i of idx) { if (picks.length >= 18) break; if (B.dd[i] >= 8) picks.push(i); }
    for (let k = 0; k < 6; k++) { const i = idx[Math.floor(R() * Math.min(idx.length, 400))]; if (B.dd[i] >= 8) picks.push(i); }
    for (const i of picks) {
      if (!left()) break;
      const level = asLevel(tpl, B.L, B.states[i], goal);
      if (!level) continue;
      stats.cand++;
      const sig = A.signature(level); if (seen.has(sig)) continue; seen.add(sig);
      let m; try { m = M.measure(level, 400000, true); } catch (e) { m = null; }
      if (!m) { stats.big++; continue; }
      stats.measured++;
      const why = judge(level, m);
      if (why) { stats[why === 'easy-player' ? 'easy' : why]++; continue; }
      stats.kept++;
      kept.push({ template: tpl.id, chapter: tpl.chapter, level, solution: null, m: { ...m } });
    }
    write();
  }
  write();
  return stats;
}

function main() {
  const want = flag('--template', 'all'), seed = +flag('--seed', 1), minutes = +flag('--minutes', 2), cap = +flag('--cap', 30000);
  fs.mkdirSync(POOLS, { recursive: true });
  for (const tpl of TPL.filter(t => want === 'all' || t.id === want)) {
    const st = run(tpl, seed, minutes, cap, path.join(POOLS, `beta-${tpl.id}-${seed}.json`));
    console.log(`${tpl.id.padEnd(12)} goals ${st.goals} states ${st.states} candidates ${st.cand} measured ${st.measured} | easy ${st.easy} lookahead ${st.lookahead} decorative ${st.decorative} too big ${st.big} | kept ${st.kept}`);
  }
}
if (require.main === module) main();
module.exports = { newGoal, backward, asLevel, judge };

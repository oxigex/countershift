#!/usr/bin/env node
'use strict';
// Evolutionary search for hard puzzles: node tools/evolve.js <seed> <minutes> <out.json> [style]
// Start from a random board, keep applying small changes (a wall, a boat, a rope, a tile) and keep a
// change only when the puzzle does not get easier. Random sampling picks the best of what chance
// offers; this climbs far beyond it.
const fs = require('fs');
const E = require('../engine.js'), A = require('./analyze.js');

const SEED = +process.argv[2] || 1, MINUTES = +process.argv[3] || 5, OUT = process.argv[4] || `/tmp/evolve-${SEED}.json`;
const STYLE = process.argv[5] || 'ropes';
// the shape wanted: fewest groups, and the solution length beyond which more moves no longer count
const MIN_GROUPS = +process.argv[6] || 2, LEN_CAP = +process.argv[7] || 40;
let a = SEED * 7919 + 17;
const R = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ri = n => Math.floor(R() * n);
const pick = l => l[ri(l.length)];

// what each style may place besides walls
const STYLES = {
  small: { w: 5, h: 6, boats: [3, 5], tiles: ['G', 'K'], long: 1, walls: 5 },
  ropes: { w: 6, h: 6, boats: [4, 5], tiles: [], long: 0, walls: 7 },
  barges: { w: 6, h: 7, boats: [4, 5], tiles: [], long: 3, walls: 6 },
  gates: { w: 6, h: 7, boats: [4, 5], tiles: ['G', 'K'], long: 1, walls: 8 },
  tides: { w: 6, h: 7, boats: [4, 5], tiles: ['^', '>', 'v', '<', 'R'], long: 1, walls: 6 },
  all: { w: 7, h: 7, boats: [4, 6], tiles: ['G', 'K', 'R', 'S', '^', '>', 'v', '<'], long: 2, walls: 9 },
};
const ST = STYLES[STYLE];

function cellsOf(b) {
  if (b.l !== 2) return [[b.x, b.y]];
  const d = E.DIRS.indexOf(b.d);
  return [[b.x, b.y], [b.x - E.DX[d], b.y - E.DY[d]]];
}
function valid(B) {
  const used = new Set();
  for (const b of B.blocks) for (const [x, y] of cellsOf(b)) {
    if (x < 0 || y < 0 || x >= ST.w || y >= ST.h || B.grid[y][x] === '#' || used.has(y * ST.w + x)) return false;
    used.add(y * ST.w + x);
  }
  const g = B.grid.map(r => r.join('')).join('');
  return g.includes('G') === g.includes('K');
}
// group labels must be the smallest block index of the group
function canon(blocks) {
  const first = new Map();
  blocks.forEach((b, i) => { if (!first.has(b.g)) first.set(b.g, i); });
  return blocks.map(b => ({ ...b, g: first.get(b.g) }));
}
function freeCell(B) {
  for (let k = 0; k < 60; k++) { const x = ri(ST.w), y = ri(ST.h); if (B.grid[y][x] === '.' && !B.blocks.some(b => cellsOf(b).some(([p, q]) => p === x && q === y))) return [x, y]; }
  return null;
}
function randomBoard() {
  for (;;) {
    const B = { grid: Array.from({ length: ST.h }, () => Array(ST.w).fill('.')), blocks: [] };
    for (let k = 0; k < ST.walls; k++) B.grid[ri(ST.h)][ri(ST.w)] = '#';
    const n = ST.boats[0] + ri(ST.boats[1] - ST.boats[0] + 1);
    let longs = ST.long;
    for (let i = 0; i < n; i++) {
      const c = freeCell(B); if (!c) break;
      const blk = { x: c[0], y: c[1], d: pick(['U', 'R', 'D', 'L']), g: i > 0 && R() < 0.3 ? ri(i) : i };
      if (longs > 0 && R() < 0.5) { blk.l = 2; longs--; }
      B.blocks.push(blk);
    }
    if (ST.tiles.includes('G') && R() < 0.8) { const g = freeCell(B); if (g) B.grid[g[1]][g[0]] = 'G'; const k = freeCell(B); if (k) B.grid[k[1]][k[0]] = 'K'; }
    for (const t of ST.tiles) if (t !== 'G' && t !== 'K' && R() < 0.25) { const c = freeCell(B); if (c) B.grid[c[1]][c[0]] = t; }
    B.blocks = canon(B.blocks);
    if (B.blocks.length >= ST.boats[0] && valid(B)) return B;
  }
}
function mutate(B) {
  for (let tries = 0; tries < 40; tries++) {
    const C = { grid: B.grid.map(r => r.slice()), blocks: B.blocks.map(b => ({ ...b })) };
    const times = R() < 0.65 ? 1 : R() < 0.8 ? 2 : 3;
    for (let m = 0; m < times; m++) {
      const op = ri(8), b = pick(C.blocks), x = ri(ST.w), y = ri(ST.h);
      if (op === 0) C.grid[y][x] = C.grid[y][x] === '#' ? '.' : '#';
      else if (op === 1) { // move a wall
        const walls = []; C.grid.forEach((r, j) => r.forEach((c, i) => { if (c === '#') walls.push([i, j]); }));
        if (walls.length && C.grid[y][x] === '.') { const [i, j] = pick(walls); C.grid[j][i] = '.'; C.grid[y][x] = '#'; }
      } else if (op === 2) { const c = freeCell(C); if (c) { b.x = c[0]; b.y = c[1]; } }
      else if (op === 3) b.d = pick(['U', 'R', 'D', 'L']);
      else if (op === 4) b.g = R() < 0.5 ? C.blocks.indexOf(b) + 100 : pick(C.blocks).g; // untie or tie
      else if (op === 5) { if (b.l === 2) delete b.l; else if (C.blocks.filter(k => k.l === 2).length < ST.long) b.l = 2; }
      else if (op === 6 && ST.tiles.length) {
        const t = pick(ST.tiles);
        if (C.grid[y][x] !== '.' && C.grid[y][x] !== '#') C.grid[y][x] = '.';
        else if (t === 'G' || t === 'K') { C.grid.forEach(r => r.forEach((c, i) => { if (c === t) r[i] = '.'; })); C.grid[y][x] = t; }
        else C.grid[y][x] = t;
      } else if (op === 7) { // add or drop a boat
        if (C.blocks.length < ST.boats[1] && R() < 0.5) { const c = freeCell(C); if (c) C.blocks.push({ x: c[0], y: c[1], d: pick(['U', 'R', 'D', 'L']), g: C.blocks.length + 100 }); }
        else if (C.blocks.length > ST.boats[0]) C.blocks.splice(ri(C.blocks.length), 1);
      }
    }
    C.blocks = canon(C.blocks);
    if (valid(C)) return C;
  }
  return null;
}

// How hard a puzzle plays: its length, how often the solution must change groups, how much a thoughtful
// player has to search, and the number of groups to choose from. Puzzles that fall to "get closer"
// play or to random tries are worth little.
const scoreOf = an => Math.min(an.len, LEN_CAP) - 1.5 * Math.max(0, an.len - LEN_CAP * 1.2)
  + 2 * Math.min(an.features.switches, LEN_CAP * 0.6) + 16 * Math.log10(an.features.effort + 1) + 5 * Math.log10(an.features.states)
  + 4 * an.features.groups - 40 * Math.max(0, MIN_GROUPS - an.features.groups)
  - (an.greedy ? 25 : 0) - Math.min(25, an.random40 * 500);

function evaluate(B) {
  const base = { grid: B.grid.map(r => r.join('')), blocks: B.blocks.map(b => ({ ...b, tx: b.x, ty: b.y })) };
  const L = E.parse(base), G = A.explore(L, E.initState(L), 120000);
  if (!G || G.states.length < 200) return null;
  const sw = A.switchesTo(L, G), first = new Map(), least = new Map();
  for (let i = 0; i < G.states.length; i++) {
    const k = A.posKey(G.states[i], L.n);
    if (!first.has(k)) first.set(k, i);
    if (G.dist[i] === G.dist[first.get(k)]) least.set(k, Math.min(least.has(k) ? least.get(k) : 255, sw[i]));
  }
  const opts = [];
  for (const [k, i] of first) if (base.blocks.every((b, j) => G.states[i][j] !== G.states[0][j])) opts.push([G.dist[i] + 2 * least.get(k), i]);
  opts.sort((p, q) => q[0] - p[0]);
  let best = null;
  for (const [, i] of opts.slice(0, 3)) {
    const st = G.states[i];
    const level = { grid: base.grid, blocks: base.blocks.map((b, j) => ({ ...b, tx: st[j] % L.w, ty: (st[j] / L.w) | 0 })) };
    const an = A.analyze(E.parse(level), G);
    if (!an) continue;
    const score = scoreOf(an);
    if (!best || score > best.score) best = { score, level, an };
  }
  return best;
}

const t0 = Date.now(), hall = [];
let evals = 0;
while (Date.now() - t0 < MINUTES * 60000) {
  // a new line of descent: the best of a few random boards, then climb until it stops improving
  let B = null, cur = null;
  for (let k = 0; k < 40; k++) { const c = randomBoard(), e = evaluate(c); evals++; if (e && (!cur || e.score > cur.score)) { B = c; cur = e; } }
  if (!cur) continue;
  let since = 0;
  while (since < 700 && Date.now() - t0 < MINUTES * 60000) {
    const C = mutate(B); if (!C) { since++; continue; }
    const e = evaluate(C); evals++;
    if (e && e.score >= cur.score) { since = e.score > cur.score ? 0 : since + 1; B = C; cur = e; } else since++;
  }
  hall.push({ style: STYLE, score: +cur.score.toFixed(1), level: cur.level, len: cur.an.len, solution: cur.an.solution, mind: cur.an.mind, features: cur.an.features, problems: A.tileProblems(cur.level, cur.an.len, 200000) });
  hall.sort((p, q) => q.score - p.score);
  fs.writeFileSync(OUT, JSON.stringify({ evals, hall: hall.slice(0, 12) }));
}

#!/usr/bin/env node
'use strict';
// The 300-level campaign (v6). Levels are found by evolution, not by random sampling: a board is changed
// a little at a time and a change is kept only if the puzzle does not get easier. Every step of such a
// climb is itself a puzzle, so each line of descent yields a ladder from gentle to very hard.
//   node tools/campaign.js [--jobs 9] [--minutes 14]   harvest every district, then build the campaign
//   node tools/campaign.js --build                      rebuild levels.json/levels.js from the harvest
//   node tools/campaign.js --harvest <district> <seed> <minutes>   one worker
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js');

const ROOT = path.join(__dirname, '..'), POOLS = path.join(__dirname, 'pools');
const ARGS = process.argv.slice(2);
const flag = (name, def) => { const i = ARGS.indexOf(name); return i >= 0 ? +ARGS[i + 1] : def; };
const TOTAL = 300, CH_LEN = 20, KEEP = 30; // levels 1..KEEP are the playtested lessons and stay as they are
const ONLY = (() => { const i = ARGS.indexOf('--districts'); return i >= 0 ? ARGS[i + 1].split(',').map(Number) : null; })();
const TIPS = { 1: 'l1', 2: 'l2', 3: 'slip', 11: 'groups', 21: 'gate', 41: 'rot', 61: 'long', 81: 'split', 101: 'current', 121: 'bridge', 141: 'ferry', 161: 'buoy', 201: 'mine', 241: 'shark' };
const CUR = ['^', '>', 'v', '<'];

// Districts (1-based; district 1 is the kept lessons). tiles: what may be placed; need: what every level
// of the district must use; long / ferry / shark: how many such boats at most.
const D = (name, o) => ({ name, tiles: [], need: [], long: 0, ferry: 0, shark: 0, w: [5, 6], h: [6, 7], boats: [3, 5], walls: 6, ...o });
const DISTRICTS = {
  2: D('locks', { tiles: ['G', 'K'], need: ['gate'], boats: [3, 4] }),
  3: D('whirlpools', { tiles: ['R', 'G', 'K'], need: ['R'] }),
  4: D('barges', { tiles: ['G', 'K'], long: 2, need: ['long'] }),
  5: D('cutters', { tiles: ['S', 'G', 'K'], need: ['S'] }),
  6: D('currents', { tiles: CUR, need: ['cur'], long: 1 }),
  7: D('drawbridges', { tiles: ['B', 'G', 'K'], need: ['B'], long: 1 }),
  8: D('ferries', { tiles: ['G', 'K'], ferry: 1, need: ['ferry'], long: 1 }),
  9: D('magnets', { tiles: ['O', 'G', 'K'], need: ['O'], long: 1 }),
  10: D('deep water', { tiles: ['S', 'B', 'O', ...CUR], long: 2 }),
  11: D('mines', { tiles: ['*'], need: ['mine'], long: 1 }),
  12: D('minefields', { tiles: ['*', 'G', 'K'], need: ['mine'], long: 2 }),
  13: D('sharks', { tiles: ['G', 'K'], shark: 1, need: ['shark'], long: 1 }),
  14: D('shark waters', { tiles: ['*', ...CUR], shark: 1, need: ['shark'], long: 1 }),
  15: D('the last light', { tiles: ['G', 'K', '*', 'R', 'S', 'O', ...CUR], shark: 1, long: 2, boats: [3, 6], w: [6, 7], walls: 8 }),
  // for the 100-level classic set (tools/classic-pick.js): plain ropes, and a harbour of every steady piece
  16: D('ropes', { tiles: [], boats: [2, 4], walls: 5, w: [5, 6], h: [5, 7] }),
  // wider basins for the 100-level classic set: the board grows with the journey (tools/classic-pick.js)
  18: D('open ropes', { tiles: [], boats: [3, 5], walls: 9, w: [7, 8], h: [7, 8] }),
  19: D('wide locks', { tiles: ['G', 'K', 'R'], boats: [3, 5], walls: 10, w: [7, 8], h: [7, 9] }),
  20: D('grand harbour', { tiles: ['G', 'K', 'R', 'S', ...CUR], long: 2, boats: [3, 5], w: [7, 9], h: [8, 9], walls: 13 }),
  21: D('wide cutters', { tiles: ['S', 'G', 'K'], need: ['S'], boats: [3, 5], walls: 10, w: [7, 8], h: [7, 9] }),
  22: D('wide currents', { tiles: CUR, need: ['cur'], long: 1, boats: [3, 5], walls: 10, w: [7, 8], h: [7, 9] }),
  23: D('wide barges', { tiles: ['G', 'K'], long: 2, need: ['long'], boats: [3, 5], walls: 10, w: [7, 8], h: [7, 9] }),
  // deep boards for the 50-level classic set (tools/elite-pick.js): wide, many boats, every piece, searched
  // far beyond what the lighter districts reach (deep: bigger caps in the score and in the search)
  30: D('deep locks', { tiles: ['G', 'K', 'R', 'S'], boats: [4, 6], long: 2, walls: 14, w: [8, 10], h: [8, 10], deep: 1 }),
  31: D('deep currents', { tiles: ['G', 'K', 'R', 'S', ...CUR], boats: [4, 6], long: 2, walls: 13, w: [8, 10], h: [8, 10], deep: 1 }),
  32: D('deep minefield', { tiles: ['*', 'G', 'K', 'R', 'S', ...CUR], boats: [4, 6], long: 2, need: ['mine'], walls: 12, w: [8, 9], h: [8, 9], deep: 1 }),
  33: D('deep sharks', { tiles: ['*', 'G', 'K', ...CUR], boats: [4, 5], long: 1, shark: 1, need: ['shark'], walls: 12, w: [8, 9], h: [8, 9], deep: 1 }),
  34: D('deep bridges', { tiles: ['B', 'O', 'G', 'K', 'R'], boats: [4, 5], long: 1, ferry: 1, need: ['B'], walls: 12, w: [8, 9], h: [8, 9], deep: 1 }),
  17: D('harbour', { tiles: ['G', 'K', 'R', 'S', ...CUR], long: 2, boats: [3, 5], w: [6, 7], h: [6, 7], walls: 7 }),
};

// What level n asks for: solution length and the fewest group changes any shortest solution needs.
const CURVE = [[31, 12, 5], [60, 17, 7], [100, 21, 9], [140, 25, 11], [180, 29, 13], [220, 33, 15], [260, 37, 18], [285, 42, 21], [300, 52, 28]];
// How far the solution must first move boats AWAY from their berths (Sokoban's insight): grows with the campaign.
const riseWish = n => (n <= 45 ? 1 : n <= 100 ? 2 : n <= 180 ? 3 : 4);
const WAVE = [-3, -2, -1, 0, 1, -2, 0, 1, 2, 4];
function target(n) {
  if (TIPS[n] && n > KEEP) return { len: 7, sw: 2, intro: true };
  let a = CURVE[0], b = CURVE[CURVE.length - 1];
  for (let i = 1; i < CURVE.length; i++) if (n <= CURVE[i][0]) { a = CURVE[i - 1]; b = CURVE[i]; break; }
  const k = Math.max(0, Math.min(1, (n - a[0]) / (b[0] - a[0] || 1)));
  const wave = WAVE[(n - 1) % 10] + (n % CH_LEN === 0 ? 3 : 0);
  return { len: Math.round(a[1] + (b[1] - a[1]) * k + wave), sw: Math.round(a[2] + (b[2] - a[2]) * k + wave / 2), rise: riseWish(n) };
}

// ---------- boards ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const cellsOf = b => { if (b.l !== 2) return [[b.x, b.y]]; const d = E.DIRS.indexOf(b.d); return [[b.x, b.y], [b.x - E.DX[d], b.y - E.DY[d]]]; };
const text = B => B.grid.map(r => r.join('')).join('');
function has(B, need) {
  const g = text(B);
  return need.every(n => (n === 'gate' ? g.includes('G') : n === 'cur' ? /[\^>v<]/.test(g) : n === 'mine' ? g.includes('*')
    : n === 'long' ? B.blocks.some(b => b.l === 2) : n === 'ferry' ? B.blocks.some(b => b.f) : n === 'shark' ? B.blocks.some(b => b.sh) : g.includes(n)));
}
function valid(B, S) {
  const used = new Set();
  for (const b of B.blocks) for (const [x, y] of cellsOf(b)) {
    if (x < 0 || y < 0 || x >= B.w || y >= B.h || B.grid[y][x] !== '.' || used.has(y * B.w + x)) return false;
    used.add(y * B.w + x);
  }
  const g = text(B);
  if (g.includes('G') !== g.includes('K')) return false;
  const mine = B.blocks.filter(b => !b.f && !b.sh).length;
  return mine >= 2 && mine <= S.boats[1] && has(B, S.need);
}
// group labels are the smallest block index of the group; ferries and sharks are always alone
function canon(blocks) {
  const first = new Map();
  blocks.forEach((b, i) => { if (b.f || b.sh) b.g = 1000 + i; if (!first.has(b.g)) first.set(b.g, i); });
  return blocks.map(b => ({ ...b, g: first.get(b.g) }));
}
function maker(S, R) {
  const ri = n => Math.floor(R() * n), pick = l => l[ri(l.length)], DIR = () => pick(['U', 'R', 'D', 'L']);
  const freeCell = B => {
    for (let k = 0; k < 60; k++) { const x = ri(B.w), y = ri(B.h); if (B.grid[y][x] === '.' && !B.blocks.some(b => cellsOf(b).some(([p, q]) => p === x && q === y))) return [x, y]; }
    return null;
  };
  const place = (B, t) => { const c = freeCell(B); if (c) B.grid[c[1]][c[0]] = t; };
  const lock = B => { B.grid.forEach(r => r.forEach((c, i) => { if (c === 'G' || c === 'K') r[i] = '.'; })); place(B, 'G'); place(B, 'K'); };
  const addBlock = (B, extra) => { const c = freeCell(B); if (c) B.blocks.push({ x: c[0], y: c[1], d: DIR(), g: B.blocks.length + 100, ...extra }); };
  function random() {
    for (let tries = 0; tries < 200; tries++) {
      const w = S.w[0] + ri(S.w[1] - S.w[0] + 1), h = S.h[0] + ri(S.h[1] - S.h[0] + 1);
      const B = { w, h, grid: Array.from({ length: h }, () => Array(w).fill('.')), blocks: [] };
      for (let k = 0; k < S.walls; k++) B.grid[ri(h)][ri(w)] = '#';
      const n = S.boats[0] + ri(S.boats[1] - S.boats[0] + 1);
      let longs = S.long;
      for (let i = 0; i < n; i++) {
        addBlock(B, i > 0 && R() < 0.3 ? { g: B.blocks[ri(B.blocks.length)] ? B.blocks[ri(B.blocks.length)].g : 100 } : {});
        const b = B.blocks[B.blocks.length - 1];
        if (b && longs > 0 && R() < 0.5) { b.l = 2; longs--; }
      }
      if (S.tiles.includes('G') && (S.need.includes('gate') || R() < 0.5)) lock(B);
      for (const t of S.tiles) if (t !== 'G' && t !== 'K' && (S.need.includes(t) || (S.need.includes('mine') && t === '*') || R() < 0.2)) place(B, t);
      if (S.need.includes('cur')) { place(B, pick(CUR)); if (R() < 0.5) place(B, pick(CUR)); }
      if (S.ferry) addBlock(B, { f: 1 });
      if (S.shark && (S.need.includes('shark') || R() < 0.6)) addBlock(B, { sh: 1 });
      B.blocks = canon(B.blocks);
      if (valid(B, S)) return B;
    }
    return null;
  }
  function mutate(B) {
    for (let tries = 0; tries < 40; tries++) {
      const C = { w: B.w, h: B.h, grid: B.grid.map(r => r.slice()), blocks: B.blocks.map(b => ({ ...b })) };
      const times = R() < 0.65 ? 1 : R() < 0.8 ? 2 : 3;
      for (let m = 0; m < times; m++) {
        const op = ri(8), b = pick(C.blocks), x = ri(C.w), y = ri(C.h), own = !b.f && !b.sh;
        if (op === 0) C.grid[y][x] = C.grid[y][x] === '#' ? '.' : '#';
        else if (op === 1) { // move a wall or a tile
          const from = []; C.grid.forEach((r, j) => r.forEach((c, i) => { if (c !== '.') from.push([i, j]); }));
          if (from.length && C.grid[y][x] === '.') { const [i, j] = pick(from); C.grid[y][x] = C.grid[j][i]; C.grid[j][i] = '.'; }
        } else if (op === 2) { const c = freeCell(C); if (c) { b.x = c[0]; b.y = c[1]; } }
        else if (op === 3) b.d = DIR();
        else if (op === 4 && own) { const o = pick(C.blocks); b.g = R() < 0.5 || o.f || o.sh ? C.blocks.indexOf(b) + 100 : o.g; }
        else if (op === 5 && own) { if (b.l === 2) delete b.l; else if (C.blocks.filter(k => k.l === 2).length < S.long) b.l = 2; }
        else if (op === 6 && S.tiles.length) {
          const t = pick(S.tiles);
          if (C.grid[y][x] !== '.' && C.grid[y][x] !== '#') C.grid[y][x] = '.';
          else if (t === 'G' || t === 'K') { C.grid.forEach(r => r.forEach((c, i) => { if (c === t) r[i] = '.'; })); C.grid[y][x] = t; }
          else if (C.grid.flat().filter(c => c === t).length < (t === '*' ? 4 : 2)) C.grid[y][x] = t;
        } else if (op === 7) { // add or drop a boat
          const mine = C.blocks.filter(k => !k.f && !k.sh);
          if (mine.length < S.boats[1] && R() < 0.5) addBlock(C, {});
          else if (mine.length > S.boats[0]) C.blocks.splice(C.blocks.indexOf(pick(mine)), 1);
        }
      }
      C.blocks = canon(C.blocks);
      if (valid(C, S)) return C;
    }
    return null;
  }
  return { random, mutate };
}

const levelOf = B => ({ grid: B.grid.map(r => r.join('')), blocks: B.blocks.map(b => (b.f || b.sh ? { ...b } : { ...b, tx: b.x, ty: b.y })) });
let DEEP = false; // set by harvest() for the deep districts: the score keeps rewarding length and group changes much further
const scoreOf = (an, specials) => Math.min(an.len, DEEP ? 130 : 55) - 1.5 * Math.max(0, an.len - (DEEP ? 150 : 65)) + 2 * Math.min(an.features.switches, DEEP ? 60 : 30)
  + 16 * Math.log10(an.features.effort + 1) + 5 * Math.log10(an.features.states) + 4 * Math.min(4, an.features.groups)
  - specials - (an.greedy ? 25 : 0) - Math.min(25, an.random40 * 500)
  + 9 * Math.min(an.features.rise, DEEP ? 9 : 6) + 2 * Math.min(an.features.regress, 8);

// the best target arrangement of a board, with its analysis
let TRY = 3; // target arrangements tried per board
function evaluate(B, cap) {
  const base = levelOf(B), L = E.parse(base), G = A.explore(L, E.initState(L), cap || 36000);
  if (!G || G.states.length < 40) return null;
  const sw = A.switchesTo(L, G), first = new Map(), least = new Map();
  for (let i = 0; i < G.states.length; i++) {
    const k = A.posKey(G.states[i], L.n);
    if (!first.has(k)) first.set(k, i);
    if (G.dist[i] === G.dist[first.get(k)]) least.set(k, Math.min(least.has(k) ? least.get(k) : 255, sw[i]));
  }
  const opts = [];
  // every boat must leave its start, and every berth lies on open water: on a gate, plate, current or bridge
  // the fitting drawn over it hides it
  const hidden = p => base.grid[(p / L.w) | 0][p % L.w] !== '.';
  for (const [k, i] of first) if (base.blocks.every((b, j) => b.f || b.sh || (G.states[i][j] !== G.states[0][j] && !hidden(G.states[i][j]) && !(L.long[j] && hidden(E.rear(L, G.states[i], j))))))
    opts.push([G.dist[i] + 2 * least.get(k), i]);
  opts.sort((p, q) => q[0] - p[0]);
  const specials = (base.grid.join('').match(/[^.#]/g) || []).length;
  let best = null;
  for (const [, i] of opts.slice(0, TRY)) {
    const st = G.states[i];
    const level = { grid: base.grid, blocks: base.blocks.map((b, j) => (b.f || b.sh ? b : { ...b, tx: st[j] % L.w, ty: (st[j] / L.w) | 0 })) };
    const an = A.analyze(E.parse(level), G);
    if (!an || an.features.groups < 2) continue;
    const score = scoreOf(an, specials);
    if (!best || score > best.score) best = { score, level, an };
  }
  return best;
}
// a berth that is not on open water (pools made before this rule may hold some)
function berthHidden(lv) {
  return lv.blocks.some(b => {
    if (b.f || b.sh) return false;
    if (lv.grid[b.ty][b.tx] !== '.') return true;
    if (b.l !== 2) return false;
    const d = E.DIRS.indexOf(b.d), x = b.tx - E.DX[d], y = b.ty - E.DY[d];
    return lv.grid[y][x] !== '.';
  });
}
const rec = (lin, e) => ({ lin, level: e.level, len: e.an.len, sw: e.an.features.switches, effort: e.an.features.effort,
  states: e.an.features.states, groups: e.an.features.groups, rise: e.an.features.rise, regress: e.an.features.regress, greedy: e.an.greedy, random40: +e.an.random40.toFixed(4) });

function harvest(ch, seed, minutes) {
  const S = DISTRICTS[ch], R = rng(seed * 7919 + ch * 104729), M = maker(S, R), t0 = Date.now(), out = [], cap = S.deep ? 600000 : ch >= 18 ? 80000 : ch >= 14 ? 60000 : 36000;
  const file = path.join(POOLS, `c${ch}-${seed}.json`), left = () => Date.now() - t0 < minutes * 60000;
  fs.mkdirSync(POOLS, { recursive: true });
  DEEP = !!S.deep;
  let lin = 0;
  while (left()) {
    lin++;
    let B = null, cur = null;
    for (let k = 0; k < 25 && left(); k++) {
      const c = M.random(); if (!c) continue;
      const e = evaluate(c, cap); if (!e) continue;
      if (e.an.len >= 5 && e.an.len <= 10 && out.filter(o => o.easy).length < 60) out.push({ ...rec(`${seed}.${lin}e${k}`, e), easy: 1 });
      if (!cur || e.score > cur.score) { B = c; cur = e; }
    }
    if (!cur) continue;
    let since = 0, lastKept = 0;
    while (since < (DEEP ? 260 : 160) && left()) {
      const C = M.mutate(B); if (!C) { since++; continue; }
      const e = evaluate(C, cap);
      if (e && e.score >= cur.score) {
        since = e.score > cur.score ? 0 : since + 1; B = C; cur = e;
        const hard = e.an.len + 2 * e.an.features.switches;
        if (hard >= lastKept + 3 && e.an.len >= 8) { out.push(rec(`${seed}.${lin}`, e)); lastKept = hard; }
      } else since++;
    }
    fs.writeFileSync(file, JSON.stringify({ ch, lines: lin, out }));
  }
}

// ---------- building the campaign ----------
// Drop whatever changes nothing (a tile, a boat's length, a ferry, a shark), then check what is left matters.
function clean(c, S) {
  let lv = JSON.parse(JSON.stringify(c.level));
  const solveLen = x => { const L = E.parse(x), r = E.solve(L, E.initState(L), 600000); return r.status === 'solved' ? r.path.length : -1; };
  const same = x => solveLen(x) === c.len;
  const setCh = (g, x, y, ch) => g.map((row, j) => (j === y ? row.slice(0, x) + ch + row.slice(x + 1) : row));
  const grid0 = lv.grid;
  grid0.forEach((row, y) => [...row].forEach((ch, x) => {
    if (!'RS^>v<*BO'.includes(ch)) return;
    const t = { ...lv, grid: setCh(lv.grid, x, y, '.') };
    if (same(t)) lv = t;
  }));
  if (lv.grid.join('').includes('G')) { const t = { ...lv, grid: lv.grid.map(r => r.replace(/[GK]/g, '.')) }; if (same(t)) lv = t; }
  for (let i = lv.blocks.length - 1; i >= 0; i--) {
    const b = lv.blocks[i];
    if (b.f || b.sh) {
      const blocks = lv.blocks.filter((_, j) => j !== i).map(bb => ({ ...bb, g: bb.g > i ? bb.g - 1 : bb.g }));
      const t = { ...lv, blocks };
      if (same(t)) lv = t;
    } else if (b.l === 2) {
      const t = { ...lv, blocks: lv.blocks.map((bb, j) => { if (j !== i) return bb; const { l, ...s } = bb; return s; }) };
      if (same(t)) lv = t;
    }
  }
  const B = { grid: lv.grid.map(r => r.split('')), blocks: lv.blocks };
  if (!has(B, S.need)) return null;
  if (A.tileProblems(lv, c.len, 600000).length) return null;
  const L = E.parse(lv), G = A.explore(L, E.initState(L), 600000);
  if (!G) return null;
  const an = A.analyze(L, G);
  if (!an || an.len !== c.len || !an.movedAll) return null;
  return { level: lv, an };
}

// An introduction level searched for directly: a small, open board where the new piece clearly matters.
function introduce(ch, S, used) {
  const gentle = { ...S, walls: 3, boats: [2, 3], long: S.need.includes('long') ? 1 : 0, w: [5, 5], h: [5, 6] };
  const R = rng(99991 * ch), M = maker(gentle, R), t0 = Date.now();
  let best = null;
  for (let k = 0; k < 40000 && Date.now() - t0 < 120000; k++) {
    const B = M.random(); if (!B) continue;
    const e = evaluate(B, 20000); if (!e || e.an.len < 5 || e.an.len > 10) continue;
    const got = clean(rec('intro', e), gentle);
    if (!got || berthHidden(got.level) || used.has(A.signature(got.level))) continue;
    const cost = Math.abs(got.an.len - 7) + (got.level.grid.join('').match(/[^.#]/g) || []).length * 0.5;
    if (!best || cost < best.cost) best = { cost, got };
    if (cost <= 1.5) break;
  }
  if (best) used.add(A.signature(best.got.level));
  return best && best.got;
}

// The harvest has no level close to what was asked: climb from fresh boards and stop on the way up, as
// soon as the solution is the asked length.
function find(ch, S, used, T, seconds) {
  const R = rng(7777 * ch + 31 * T.len + T.sw), M = maker(S, R), t0 = Date.now(), cap = ch >= 18 ? 80000 : ch >= 14 ? 60000 : 36000;
  let best = null;
  const cost = (len, sw, rise) => Math.abs(len - T.len) / 4 + Math.abs(sw - T.sw) / 2 + 1.5 * Math.max(0, T.rise - rise);
  while (Date.now() - t0 < seconds * 1000 && !(best && best.cost <= 0.8)) {
    let B = M.random(); if (!B) continue;
    let cur = evaluate(B, cap); if (!cur) continue;
    for (let since = 0; since < 80 && Date.now() - t0 < seconds * 1000; since++) {
      const c = cost(cur.an.len, cur.an.features.switches, cur.an.features.rise);
      if (c < (best ? best.cost : 1.8) && !cur.an.greedy) {
        const got = clean(rec('find', cur), S);
        if (got && !berthHidden(got.level) && !used.has(A.signature(got.level))) { best = { cost: c, got }; if (c <= 0.8) break; }
      }
      if (cur.an.len > T.len + 3) break; // climbed past it
      const C = M.mutate(B); if (!C) continue;
      const e = evaluate(C, cap);
      if (e && e.score >= cur.score) { if (e.score > cur.score) since = 0; B = C; cur = e; }
    }
  }
  if (best) used.add(A.signature(best.got.level));
  return best && best.got;
}

function build() {
  const old = JSON.parse(fs.readFileSync(path.join(__dirname, 'lessons.json'), 'utf8'));
  // --districts 9,10: only those are chosen anew, the others stay exactly as they are in levels.json
  const now = ONLY ? JSON.parse(fs.readFileSync(path.join(ROOT, 'levels.json'), 'utf8')) : null;
  const out = old.slice(0, KEEP), used = new Set(out.map(l => A.signature(l)));
  const notes = [];
  for (let ch = 2; ch <= TOTAL / CH_LEN; ch++) {
    const S = DISTRICTS[ch];
    if (ONLY && !ONLY.includes(ch)) {
      for (let n = Math.max(KEEP + 1, (ch - 1) * CH_LEN + 1); n <= ch * CH_LEN; n++) { out.push(now[n - 1]); used.add(A.signature(now[n - 1])); }
      continue;
    }
    let pool = [];
    for (const f of fs.readdirSync(POOLS)) if (new RegExp(`^c${ch}-\\d+\\.json$`).test(f)) pool = pool.concat(JSON.parse(fs.readFileSync(path.join(POOLS, f), 'utf8')).out);
    const from = Math.max(KEEP + 1, (ch - 1) * CH_LEN + 1), to = ch * CH_LEN;
    const takenLin = new Map(), taken = new Set(), chosen = new Map();
    // hardest first: they are the rarest, and the gentle ones are plentiful
    const order = []; for (let n = from; n <= to; n++) order.push(n);
    order.sort((a, b) => (target(b).intro ? 1e6 : target(b).len) - (target(a).intro ? 1e6 : target(a).len));
    for (const n of order) {
      const T = target(n);
      const cost = c => {
        let v = Math.abs(c.len - T.len) / 4 + Math.abs(c.sw - T.sw) / 2;
        if (!T.intro) v += (c.greedy ? 6 : 0) + Math.min(6, c.random40 * 120) - 0.4 * Math.log10(c.effort + 1) + (n > 150 && c.groups < 3 ? 1.5 : 0) + 1.5 * Math.max(0, T.rise - (c.rise || 0));
        v += 2.5 * (takenLin.get(c.lin) || 0);
        return v;
      };
      const ranked = pool.filter(c => !taken.has(c)).map(c => [cost(c), c]).sort((p, q) => p[0] - q[0]);
      let got = null;
      for (const [, c] of ranked.slice(0, got === null && T.intro ? 150 : 400)) {
        taken.add(c);
        if ((takenLin.get(c.lin) || 0) >= 3) continue;
        const k = clean(c, S);
        if (!k || berthHidden(k.level)) continue;
        const sig = A.signature(k.level);
        if (used.has(sig)) continue;
        used.add(sig); got = k; takenLin.set(c.lin, (takenLin.get(c.lin) || 0) + 1);
        break;
      }
      if (!got && T.intro) got = introduce(ch, S, used);
      if (!got) throw new Error(`level ${n} (district ${ch} ${S.name}): no candidate; pool ${pool.length}`);
      if (!T.intro && Math.abs(got.an.len - T.len) > 5) {
        const better = find(ch, S, used, T, 45);
        if (better && Math.abs(better.an.len - T.len) < Math.abs(got.an.len - T.len)) got = better;
      }
      chosen.set(n, got);
      if (!T.intro && Math.abs(got.an.len - T.len) > 6) notes.push(`level ${n}: wanted ${T.len} moves, got ${got.an.len}`);
    }
    // inside the district the order follows what was asked, so the climb has no accidental dips
    const rest = [...chosen.keys()].filter(n => !target(n).intro);
    const bySize = rest.map(n => chosen.get(n)).sort((a, b) => (a.an.len + 2 * a.an.features.switches) - (b.an.len + 2 * b.an.features.switches));
    const byAsk = rest.slice().sort((a, b) => (target(a).len + 2 * target(a).sw) - (target(b).len + 2 * target(b).sw) || a - b);
    byAsk.forEach((n, i) => chosen.set(n, bySize[i]));
    for (let n = from; n <= to; n++) {
      const { level, an } = chosen.get(n);
      const r = { id: n, grid: level.grid, blocks: level.blocks, solution: an.solution, len: an.len, optimal: true, district: S.name,
        difficulty: an.raw, family: an.family, mechanics: an.mechanics, features: an.features };
      if (TIPS[n]) r.tip = TIPS[n];
      out.push(r);
    }
    process.stdout.write(`district ${ch} ${S.name}: pool ${pool.length}, moves ${rest.length ? Math.min(...bySize.map(c => c.an.len)) + '-' + Math.max(...bySize.map(c => c.an.len)) : '-'}\n`);
  }
  out.forEach((l, i) => { if (TIPS[i + 1]) l.tip = TIPS[i + 1]; });
  fs.writeFileSync(path.join(ROOT, 'levels.json'), '[\n' + out.map(l => JSON.stringify(l)).join(',\n') + '\n]\n');
  writeGameLevels(out);
  if (notes.length) process.stdout.write(notes.join('\n') + '\n');
  process.stdout.write(`${out.length} levels\n`);
}

// The game only needs the puzzle itself. Storms mark the two hardest of a district (not its finale).
function writeGameLevels(levels) {
  const hard = new Set(), weight = l => l.len + 2 * (l.features.switches || 0);
  for (let c = 1; c * CH_LEN < levels.length; c++) levels.slice(c * CH_LEN, c * CH_LEN + CH_LEN - 1).filter(l => !l.tip).sort((a, b) => weight(b) - weight(a)).slice(0, 2).forEach(l => hard.add(l.id));
  const slim = levels.map(l => { const o = { id: l.id, grid: l.grid, blocks: l.blocks, solution: l.solution, len: l.len }; if (l.tip) o.tip = l.tip; if (hard.has(l.id)) o.hard = 1; return o; });
  fs.writeFileSync(path.join(ROOT, 'levels.js'), '// Generated by tools/campaign.js from levels.json — do not edit.\nwindow.LEVELS = [\n' + slim.map(l => JSON.stringify(l)).join(',\n') + '\n];\n');
}

function harvestAll(jobs, minutes) {
  const { spawn } = require('child_process');
  const queue = [];
  for (const seed of ONLY ? [1, 2, 3] : [1, 2]) for (const ch of ONLY || Object.keys(DISTRICTS).map(Number)) queue.push([ch, seed]);
  let active = 0, done = 0;
  const total = queue.length;
  return new Promise((resolve, reject) => {
    const next = () => {
      if (!queue.length && !active) return resolve();
      while (active < jobs && queue.length) {
        const [ch, seed] = queue.shift(); active++;
        // the late districts are the rarest finds: give them more time
        const m = ch >= 13 ? minutes * 1.5 : minutes;
        const p = spawn(process.execPath, [__filename, '--harvest', String(ch), String(seed), String(m)], { stdio: ['ignore', 'ignore', 'inherit'] });
        p.on('exit', code => { active--; done++; if (code) return reject(new Error(`district ${ch} failed`)); process.stdout.write(`[${done}/${total}] district ${ch} part ${seed} harvested\n`); next(); });
      }
    };
    next();
  });
}

async function main() {
  const hi = ARGS.indexOf('--harvest');
  if (hi >= 0) return harvest(+ARGS[hi + 1], +ARGS[hi + 2], +ARGS[hi + 3]);
  if (!ARGS.includes('--build')) {
    // a fresh harvest replaces the old files of the districts it covers
    for (const f of fs.existsSync(POOLS) ? fs.readdirSync(POOLS) : []) if (/^c\d+-\d+\.json$/.test(f) && (!ONLY || ONLY.includes(+(f.match(/^c(\d+)-/) || [])[1]))) fs.rmSync(path.join(POOLS, f), { force: true });
    await harvestAll(flag('--jobs', 9), flag('--minutes', 9));
  }
  if (ARGS.includes('--legacy')) build();
  else require('child_process').execFileSync(process.execPath,[path.join(__dirname,'elite-pick.js')],{stdio:'inherit'});
}
module.exports = { DISTRICTS, target, writeGameLevels, berthHidden, clean, maker, evaluate, rng };
if (require.main === module) main().catch(e => { process.stderr.write(e.stack + '\n'); process.exit(1); });

#!/usr/bin/env node
'use strict';
// Level generator: node tools/generate.js [count] [--keep N] [--jobs J]   (SEED env var overrides the seed)
//   --keep N   keep levels 1..N of the current levels.json unchanged (players' saves refer to level ids)
//   --jobs J   build candidate pools of the phases in J parallel worker processes
// Forward generation: random board + start → full state graph → pick a reachable target layout at the
// wanted distance → proven-optimal witness, difficulty features, quality filters → per-phase selection
// that follows the target difficulty wave.
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js'), C = require('./curve.js');

const SEED = +(process.env.SEED || 20261206);
const ARGS = process.argv.slice(2);
const flag = (name, def) => { const i = ARGS.indexOf(name); return i >= 0 ? +ARGS[i + 1] : def; };
const COUNT = +(ARGS.find(a => /^\d+$/.test(a) && ARGS[ARGS.indexOf(a) - 1] !== '--keep' && ARGS[ARGS.indexOf(a) - 1] !== '--jobs') || 100);
const KEEP = flag('--keep', 0), JOBS = flag('--jobs', 1);
const ROOT = path.join(__dirname, '..');
const POOLS = path.join(__dirname, 'pools');

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const rint = (R, [a, b]) => a + Math.floor(R() * (b - a + 1));
const pick = (R, list) => list[Math.floor(R() * list.length)];

const HAND = [
  { id: 1, grid: ['.....', '.....', '.....'],
    blocks: [{ x: 1, y: 1, d: 'R', g: 0, tx: 2, ty: 1 }] },
  { id: 2, grid: ['.....', '.....', '.....', '.....', '.....'],
    blocks: [{ x: 3, y: 2, d: 'R', g: 0, tx: 1, ty: 2 }, { x: 2, y: 4, d: 'D', g: 0, tx: 2, ty: 2 }] },
];

const TIPS = { 1: 'l1', 2: 'l2', 3: 'slip', 11: 'groups', 21: 'gate', 41: 'rot', 61: 'split' };

// Phases: board size, group sizes, wall density, mechanic probabilities, required mechanics,
// optimal length range, quantile band of the candidate pool used for selection.
// Anti-triviality filters (v2, after the first playtest felt too easy):
//   noGreedy   reject levels a "always get closer" player solves
//   maxRandom  reject levels random play solves within 40 moves more often than this
const PHASES = [
  { from: 3, to: 5, w: [4, 5], h: [4, 5], groups: [[2], [3]], walls: [0.1, 0.25], len: [4, 6], require: ['slip'], maxRandom: 0.5, q: [0.2, 0.8] },
  { from: 6, to: 10, w: [5, 6], h: [4, 6], groups: [[3], [2, 1]], walls: [0.1, 0.25], len: [5, 7], require: ['slip'], noGreedy: true, maxRandom: 0.3 },
  { from: 11, to: 15, w: [5, 6], h: [5, 6], groups: [[2, 1], [3, 1], [2, 2]], walls: [0.08, 0.22], len: [6, 9], noGreedy: true, maxRandom: 0.15 },
  { from: 16, to: 20, w: [5, 7], h: [5, 7], groups: [[2, 2], [3, 1], [2, 1, 1]], walls: [0.08, 0.22], len: [6, 10], prefer: 'detour', noGreedy: true, maxRandom: 0.12 },
  { from: 21, to: 21, w: [5, 6], h: [5, 6], groups: [[1, 1], [2, 1]], walls: [0.05, 0.2], gate: 1, require: ['gate'], len: [5, 7], noGreedy: true, maxRandom: 0.25, q: [0, 0.4] },
  { from: 22, to: 25, w: [5, 6], h: [5, 6], groups: [[2, 1], [2, 2], [3, 1]], walls: [0.08, 0.2], gate: 1, require: ['gate'], len: [7, 10], noGreedy: true, maxRandom: 0.1 },
  { from: 26, to: 30, w: [5, 7], h: [5, 7], groups: [[2, 2], [3, 1], [2, 1, 1]], walls: [0.08, 0.22], gate: 0.5, len: [7, 11], noGreedy: true, maxRandom: 0.08 },
  { from: 31, to: 40, w: [6, 7], h: [6, 7], groups: [[3, 1], [2, 2], [2, 1, 1], [3, 2]], walls: [0.08, 0.22], gate: 0.5, len: [8, 13], noGreedy: true, maxRandom: 0.06 },
  { from: 41, to: 41, w: [5, 6], h: [5, 6], groups: [[2], [2, 1]], walls: [0.05, 0.2], rot: 1, require: ['rotate'], len: [5, 8], noGreedy: true, maxRandom: 0.2, q: [0, 0.4] },
  { from: 42, to: 50, w: [6, 7], h: [6, 7], groups: [[2, 1], [3, 1], [2, 2]], walls: [0.08, 0.2], rot: 1, gate: 0.3, require: ['rotate'], len: [8, 13], noGreedy: true, maxRandom: 0.06 },
  { from: 51, to: 60, w: [6, 7], h: [6, 7], groups: [[2, 1], [3, 1], [2, 2], [2, 1, 1]], walls: [0.08, 0.22], rot: 0.5, gate: 1, require: ['gate'], len: [9, 14], noGreedy: true, maxRandom: 0.05 },
  { from: 61, to: 61, w: [5, 6], h: [5, 6], groups: [[3], [2, 1]], walls: [0.05, 0.2], split: 1, require: ['split'], len: [5, 8], noGreedy: true, maxRandom: 0.2, q: [0, 0.4] },
  { from: 62, to: 70, w: [6, 7], h: [6, 7], groups: [[3], [2, 1], [3, 1], [2, 2]], walls: [0.08, 0.2], split: 1, rot: 0.3, require: ['split'], len: [9, 14], noGreedy: true, maxRandom: 0.05 },
  { from: 71, to: 100, w: [6, 7], h: [6, 7], groups: [[3, 1], [2, 2], [2, 1, 1], [3, 2], [2, 2, 1]], walls: [0.08, 0.22], split: 0.4, rot: 0.5, gate: 0.5, len: [9, 15], noGreedy: true, maxRandom: 0.04 },
  ...latePhases(),
];

// Levels 101-1000: one phase per 50-level chapter (a district of the town). Each chapter has a focus so
// the campaign keeps changing character; boards, groups and solution lengths grow with the chapter, and
// the anti-triviality filters tighten. The wave inside a chapter comes from the quantile selection.
function latePhases() {
  const FOCUS = [
    { name: 'mixed', gate: 0.45, rot: 0.5, split: 0.4 },
    { name: 'locks', gate: 1, gates2: 0.5, rot: 0.3, split: 0.2, require: ['gate'] },
    { name: 'currents', rot: 1, rotN: [1, 2], gate: 0.3, split: 0.2, require: ['rotate'] },
    { name: 'cutters', split: 1, splitN: [1, 2], rot: 0.4, gate: 0.3, require: ['split'] },
    { name: 'ropes', gate: 0.25, rot: 0.25, split: 0.15, bigGroups: true },
    { name: 'machinery', gate: 1, gates2: 0.15, rot: 1, rotN: [1, 1], split: 0.3, require: ['gate'] },
  ];
  const out = [];
  for (let ch = 2; ch < 20; ch++) {
    const from = ch * 50 + 1, to = ch === 19 ? 999 : ch * 50 + 50, t = (ch - 2) / 17, F = FOCUS[(ch - 2) % FOCUS.length];
    const lo = C.lenRange(from)[0], hi = C.lenRange(to)[1];
    const small = [[3, 1], [2, 2], [3, 2], [2, 2, 1], [4, 1], [2, 1, 1]];
    const large = [[3, 3], [4, 2], [2, 2, 2], [3, 2, 1], [4, 1, 1], [3, 1, 1]];
    const groups = F.bigGroups ? [[4], [5], [3, 3], [4, 2], [5, 1]] : t < 0.3 ? small : t < 0.6 ? small.concat(large.slice(0, 3)) : small.slice(2).concat(large);
    out.push({
      from, to, focus: F.name,
      w: t < 0.35 ? [6, 7] : [6, 8], h: t < 0.35 ? [6, 8] : [7, 9],
      groups, walls: [0.08, 0.24],
      gate: F.gate, gates2: F.gates2 || 0.25, rot: F.rot, rotN: F.rotN, split: F.split, splitN: F.splitN,
      require: F.require, len: [lo, hi], noGreedy: true,
      maxRandom: +(0.03 - 0.025 * t).toFixed(4), cap: 150000, perLevel: 9, tries: 6,
    });
  }
  // the finale: the longest, hardest puzzle of the campaign
  out.push({ from: 1000, to: 1000, focus: 'finale', w: [7, 8], h: [7, 9], groups: [[3, 2, 1], [2, 2, 2], [3, 3], [4, 2]], walls: [0.1, 0.24],
    gate: 1, rot: 1, split: 0.6, require: ['gate', 'rotate'], len: C.lenRange(1000), noGreedy: true, maxRandom: 0.005, cap: 200000, q: [0.92, 0.92], need: 40, tries: 8, ms: 20 * 60000 });
  return out;
}

function makeBoard(P, R) {
  const w = rint(R, P.w), h = rint(R, P.h);
  const g = Array.from({ length: h }, () => Array(w).fill('.'));
  const dens = P.walls[0] + R() * (P.walls[1] - P.walls[0]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (R() < dens) g[y][x] = '#';
  const free = () => { const f = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y][x] === '.') f.push([x, y]); return f; };
  const solid = (x, y) => x < 0 || y < 0 || x >= w || y >= h || g[y][x] === '#';
  const put = (list, ch) => { if (!list.length) return false; const [x, y] = pick(R, list); g[y][x] = ch; return true; };
  if (P.gate && R() < P.gate) {
    const ng = R() < (P.gates2 != null ? P.gates2 : 0.3) ? 2 : 1;
    for (let k = 0; k < ng; k++) {
      const fr = free();
      const corr = fr.filter(([x, y]) => (solid(x - 1, y) && solid(x + 1, y)) || (solid(x, y - 1) && solid(x, y + 1)));
      put(corr.length ? corr : fr, 'G');
    }
    put(free(), 'K');
  }
  if (P.rot && R() < P.rot) { const nr = P.rotN ? rint(R, P.rotN) : R() < 0.35 ? 2 : 1; for (let k = 0; k < nr; k++) put(free(), 'R'); }
  if (P.split && R() < P.split) { const ns = P.splitN ? rint(R, P.splitN) : 1; for (let k = 0; k < ns; k++) put(free(), 'S'); }
  const sizes = pick(R, P.groups);
  const n = sizes.reduce((a, b) => a + b, 0);
  const fr = free();
  if (fr.length < n + 3) return null;
  const blocks = [];
  for (const size of sizes) {
    const label = blocks.length;
    for (let k = 0; k < size; k++) {
      const [x, y] = fr.splice(Math.floor(R() * fr.length), 1)[0];
      blocks.push({ x, y, d: E.DIRS[Math.floor(R() * 4)], g: label });
    }
  }
  return { grid: g.map(r => r.join('')), blocks };
}

function quality(an, level, P) {
  if (!an.movedAll) return false;
  const onTarget = level.blocks.filter(b => b.x === b.tx && b.y === b.ty).length;
  if (onTarget > 1 || (onTarget && !an.sacrificeNeeded)) return false;
  for (const m of P.require || []) if (!an.mechanics.includes(m)) return false;
  if (P.from <= 30 && an.features.states > 20000) return false;
  if (P.noGreedy && an.greedy) return false;
  if (P.maxRandom != null && an.random40 > P.maxRandom) return false;
  return true;
}

function candidates(board, P, R) {
  const base = { grid: board.grid, blocks: board.blocks.map(b => ({ ...b, tx: b.x, ty: b.y })) };
  const L = E.parse(base), s0 = E.initState(L);
  const G = A.explore(L, s0, P.cap || 60000);
  if (!G) return [];
  const first = new Map();
  for (let i = 0; i < G.states.length; i++) {
    const k = A.posKey(G.states[i], L.n);
    if (!first.has(k)) first.set(k, i);
  }
  const opts = [...first.values()].filter(i => G.dist[i] >= P.len[0] && G.dist[i] <= P.len[1]);
  const out = [];
  for (let tries = 0; tries < (P.tries || 3) && opts.length; tries++) {
    const st = G.states[opts.splice(Math.floor(R() * opts.length), 1)[0]];
    const level = { grid: base.grid, blocks: base.blocks.map((b, k) => ({ ...b, tx: st[k] % L.w, ty: (st[k] / L.w) | 0 })) };
    const an = A.analyze(E.parse(level), G);
    if (!an || an.len < P.len[0] || an.len > P.len[1] || !quality(an, level, P)) continue;
    if (A.tileProblems(level, an.len, Math.max(80000, P.cap || 0)).length) continue;
    out.push({ level, an, sig: A.signature(level) });
  }
  return out;
}

function gather(P, R, need, ms) {
  const pool = [], seen = new Set(), t0 = Date.now();
  let boards = 0;
  while (pool.length < need && Date.now() - t0 < ms) {
    boards++;
    const b = makeBoard(P, R);
    if (!b) continue;
    for (const c of candidates(b, P, R)) if (!seen.has(c.sig)) { seen.add(c.sig); pool.push(c); }
  }
  return { pool, boards, ms: Date.now() - t0 };
}

function record(id, level, an) {
  const rec = {
    id, grid: level.grid, blocks: level.blocks, solution: an.solution, len: an.len, optimal: true,
    target: C.target(id), difficulty: an.raw, family: an.family, mechanics: an.mechanics, features: an.features,
  };
  if (id <= 30) rec.onboardingTarget = C.ONB[id - 1];
  if (TIPS[id]) rec.tip = TIPS[id];
  return rec;
}

// The game only needs the puzzle itself; analysis stays in levels.json for the tools.
function writeGameLevels(levels) {
  const slim = levels.map(l => { const o = { id: l.id, grid: l.grid, blocks: l.blocks, solution: l.solution, len: l.len }; if (l.tip) o.tip = l.tip; return o; });
  fs.writeFileSync(path.join(ROOT, 'levels.js'), '// Generated by tools/generate.js from levels.json — do not edit.\nwindow.LEVELS = [\n' + slim.map(l => JSON.stringify(l)).join(',\n') + '\n];\n');
}

function phaseRange(P) { return [P.from, Math.min(P.to, COUNT)]; }

// Worker: gather the candidate pool of one phase and write it to tools/pools/.
function buildPool(idx) {
  const P = PHASES[idx], [from, to] = phaseRange(P), n = to - from + 1;
  const R = mulberry32(SEED + P.from * 7919);
  const need = P.need || Math.max(120, n * (P.perLevel || 40));
  const g = gather(P, R, need, +process.env.POOL_MS || P.ms || (P.from > 100 ? 25 * 60000 : 40000));
  fs.mkdirSync(POOLS, { recursive: true });
  fs.writeFileSync(path.join(POOLS, `p${P.from}.json`), JSON.stringify({ from, to, boards: g.boards, ms: g.ms, need, timedOut: g.pool.length < need, pool: g.pool }));
  return g;
}

function runPools(list) {
  if (JOBS <= 1) { for (const i of list) { const g = buildPool(i); process.stdout.write(`pool ${PHASES[i].from}: ${g.pool.length} in ${g.ms} ms\n`); } return Promise.resolve(); }
  const { spawn } = require('child_process');
  const queue = list.slice().sort((a, b) => PHASES[b].from - PHASES[a].from); // big ones first
  let active = 0, done = 0;
  return new Promise((resolve, reject) => {
    const next = () => {
      if (!queue.length && !active) return resolve();
      while (active < JOBS && queue.length) {
        const i = queue.shift(); active++;
        const t0 = Date.now();
        const ch = spawn(process.execPath, [__filename, String(COUNT), '--pool', String(i)], { stdio: ['ignore', 'ignore', 'inherit'], env: process.env });
        ch.on('exit', code => {
          active--; done++;
          if (code) return reject(new Error(`pool worker for phase ${PHASES[i].from} failed`));
          const info = JSON.parse(fs.readFileSync(path.join(POOLS, `p${PHASES[i].from}.json`), 'utf8'));
          process.stdout.write(`[${done}/${list.length}] pool ${PHASES[i].from}-${info.to}: ${info.pool.length}/${info.need} candidates, ${info.boards} boards, ${((Date.now() - t0) / 1000).toFixed(0)} s${info.timedOut ? ' (time limit)' : ''}\n`);
          next();
        });
      }
    };
    next();
  });
}

async function main() {
  const pi = ARGS.indexOf('--pool');
  if (pi >= 0) { buildPool(+ARGS[pi + 1]); return; }
  if (ARGS.includes('--game-file')) { writeGameLevels(JSON.parse(fs.readFileSync(path.join(ROOT, 'levels.json'), 'utf8'))); return; }
  const t0 = Date.now(), out = [], used = new Set(), fams = [], log = [];
  if (KEEP) {
    const old = JSON.parse(fs.readFileSync(path.join(ROOT, 'levels.json'), 'utf8')).slice(0, KEEP);
    if (old.length !== KEEP) throw new Error(`--keep ${KEEP}: levels.json has only ${old.length}`);
    for (const l of old) { out.push(l); used.add(A.signature(l)); fams.push(l.family); }
  } else {
    for (const h of HAND) {
      if (h.id > COUNT) break;
      const L = E.parse(h), G = A.explore(L, E.initState(L), 100000), an = A.analyze(L, G);
      out.push(record(h.id, h, an)); used.add(A.signature(h)); fams.push(an.family);
    }
  }
  const todo = [];
  PHASES.forEach((P, i) => {
    if (P.from > COUNT || P.to <= KEEP) return;
    if (P.from <= KEEP) throw new Error(`--keep ${KEEP} must end on a phase boundary (phase ${P.from}-${P.to})`);
    todo.push(i);
  });
  await runPools(todo);
  for (const i of todo) {
    const P = PHASES[i], info = JSON.parse(fs.readFileSync(path.join(POOLS, `p${P.from}.json`), 'utf8'));
    const [from, to] = phaseRange(P), ids = [];
    for (let id = from; id <= to; id++) ids.push(id);
    let pool = info.pool.filter(c => !used.has(c.sig)).sort((a, b) => a.an.raw - b.an.raw);
    if (pool.length < ids.length) throw new Error(`phase ${from}-${to}: only ${pool.length} candidates`);
    const ts = ids.map(C.target), tmin = Math.min(...ts), tmax = Math.max(...ts);
    const [q0, q1] = P.q || [0.35, 0.97];
    const taken = new Set();
    for (const id of ids) {
      const t = C.target(id);
      const q = q0 + (tmax > tmin ? (t - tmin) / (tmax - tmin) : 0.5) * (q1 - q0);
      const want = pool[Math.round(q * (pool.length - 1))].an.raw;
      const p1 = fams[fams.length - 1], p2 = fams[fams.length - 2];
      let best = -1, bestCost = Infinity;
      pool.forEach((c, k) => {
        if (taken.has(k) || used.has(c.sig)) return;
        let cost = Math.abs(c.an.raw - want);
        if (c.an.family === p1) cost += 4;
        if (c.an.family === p1 && c.an.family === p2) cost += 8;
        if (P.prefer === 'detour' && (c.an.sacrificeNeeded || c.an.detourNeeded)) cost -= 5;
        if (cost < bestCost) { bestCost = cost; best = k; }
      });
      const c = pool[best];
      taken.add(best); used.add(c.sig); fams.push(c.an.family);
      out.push(record(id, c.level, c.an));
    }
    log.push({ phase: `${from}-${to}`, focus: P.focus, boards: info.boards, candidates: info.pool.length, ms: info.ms, timedOut: info.timedOut });
  }
  const lines = '[\n' + out.map(l => JSON.stringify(l)).join(',\n') + '\n]\n';
  fs.writeFileSync(path.join(ROOT, 'levels.json'), lines);
  writeGameLevels(out);
  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(path.join(__dirname, 'generation_log.json'), 'utf8')); } catch (e) { /* first run */ }
  const phases = (KEEP && prev.phases ? prev.phases.filter(p => +p.phase.split('-')[1] <= KEEP) : []).concat(log);
  fs.writeFileSync(path.join(__dirname, 'generation_log.json'),
    JSON.stringify({ seed: SEED, count: out.length, kept: KEEP, seconds: (Date.now() - t0) / 1000, phases }, null, 1));
  process.stdout.write(`${out.length} levels in ${((Date.now() - t0) / 1000).toFixed(1)} s\n`);
}

main().catch(e => { process.stderr.write(e.stack + '\n'); process.exit(1); });


#!/usr/bin/env node
'use strict';
// "Think first" puzzles: small boards, few pieces, one idea to discover, and a move limit.
// A level is kept only if simple players fail on it: always moving closer, looking a few moves ahead,
// or pressing buttons at random within the limit.
//   node tools/think.js --worker <seed> <minutes>      writes tools/pools/think-<seed>.json
//   node tools/think.js [--jobs 9] [--minutes 5]       search, then write deneme-levels.js
//   node tools/think.js --pick                         only rewrite deneme-levels.js from the pools
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js');
const ROOT = path.join(__dirname, '..'), POOLS = path.join(__dirname, 'pools');
const ARGS = process.argv.slice(2);
const flag = (n, d) => { const i = ARGS.indexOf(n); return i >= 0 ? +ARGS[i + 1] : d; };

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- boards ----------
const SHAPES = [[2, 1], [3, 1], [2, 2], [2, 1, 1], [3]]; // sizes of the tied groups
function maker(R) {
  const ri = n => Math.floor(R() * n), pick = l => l[ri(l.length)];
  const free = B => {
    for (let k = 0; k < 40; k++) { const x = ri(B.w), y = ri(B.h); if (B.grid[y][x] === '.' && !B.blocks.some(b => b.x === x && b.y === y)) return [x, y]; }
    return null;
  };
  const label = B => { const first = new Map(); B.blocks.forEach((b, i) => { if (!first.has(b.g)) first.set(b.g, i); }); B.blocks.forEach(b => { b.g = first.get(b.g); }); return B; };
  function random() {
    const shape = pick(SHAPES.slice(0, 4)), w = 4 + ri(2), h = 4 + ri(2);
    const B = { w, h, grid: Array.from({ length: h }, () => Array(w).fill('.')), blocks: [] };
    for (let k = 1 + ri(4); k > 0; k--) B.grid[ri(h)][ri(w)] = '#';
    shape.forEach((n, g) => { for (let i = 0; i < n; i++) { const c = free(B); if (c) B.blocks.push({ x: c[0], y: c[1], d: pick(['U', 'R', 'D', 'L']), g }); } });
    return label(B);
  }
  function mutate(B) {
    const C = { w: B.w, h: B.h, grid: B.grid.map(r => r.slice()), blocks: B.blocks.map(b => ({ ...b })) };
    for (let m = R() < 0.7 ? 1 : 2; m > 0; m--) {
      const op = ri(4), b = pick(C.blocks);
      if (op === 0) { const x = ri(C.w), y = ri(C.h); if (C.grid[y][x] === '#') C.grid[y][x] = '.'; else if (!C.blocks.some(k => k.x === x && k.y === y) && C.grid.flat().filter(c => c === '#').length < 5) C.grid[y][x] = '#'; }
      else if (op === 1) { const c = free(C); if (c) { b.x = c[0]; b.y = c[1]; } }
      else if (op === 2) b.d = pick(['U', 'R', 'D', 'L']);
      else { // move a wall
        const walls = []; C.grid.forEach((r, y) => r.forEach((c, x) => { if (c === '#') walls.push([x, y]); }));
        const c = free(C); if (walls.length && c) { const [x, y] = pick(walls); C.grid[y][x] = '.'; C.grid[c[1]][c[0]] = '#'; }
      }
    }
    return label(C);
  }
  return { random, mutate };
}

// ---------- players that do not think ----------
function distToGoal(L, G) {
  const N = G.states.length, rev = Array.from({ length: N }, () => []);
  for (let i = 0; i < N; i++) for (let k = 0; k < G.edges[i].length; k += 4) rev[G.edges[i][k]].push(i);
  const dg = new Int32Array(N).fill(-1), q = [];
  for (let i = 0; i < N; i++) if (E.isWin(L, G.states[i])) { dg[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) for (const i of rev[q[h]]) if (dg[i] < 0) { dg[i] = dg[q[h]] + 1; q.push(i); }
  return dg;
}
// what a player sees: how far the boats are from their berths, and how many are home
function looks(L, s) {
  let t = 0;
  for (let i = 0; i < L.n; i++) {
    const p = s[i], q = L.tgt[i];
    t += Math.abs(p % L.w - q % L.w) + Math.abs(((p / L.w) | 0) - ((q / L.w) | 0)) + (p === q ? 0 : 1);
  }
  return t;
}
// looks `depth` moves ahead, goes for the best-looking position it can see, never returns to one
function lookaheadWins(L, G, H, depth, budget) {
  const seen = new Set([0]);
  let cur = 0, used = 0;
  while (used < budget) {
    let best = null;
    const q = [[cur, []]], local = new Set([cur]);
    for (let h = 0; h < q.length; h++) {
      const [i, p] = q[h];
      if (p.length >= depth) continue;
      for (let k = 0; k < G.edges[i].length; k += 4) {
        const j = G.edges[i][k];
        if (local.has(j)) continue;
        local.add(j);
        const np = p.concat(j);
        q.push([j, np]);
        if (E.isWin(L, G.states[j])) return used + np.length <= budget;
        if (!seen.has(j) && (!best || H[j] < best.h || (H[j] === best.h && np.length < best.p.length))) best = { h: H[j], p: np };
      }
    }
    if (!best) return false;
    for (const j of best.p) { seen.add(j); cur = j; used++; }
  }
  return false;
}
// chance of winning within the limit by pressing at random (but never straight back)
function randomWin(L, G, budget, R) {
  let wins = 0;
  const tries = 1500;
  for (let t = 0; t < tries; t++) {
    let cur = 0, last = -1;
    for (let k = 0; k < budget; k++) {
      const o = G.edges[cur], opts = [];
      for (let e = 0; e < o.length; e += 4) if (o[e] !== last) opts.push(o[e]);
      if (!opts.length) break;
      last = cur; cur = opts[Math.floor(R() * opts.length)];
      if (E.isWin(L, G.states[cur])) { wins++; break; }
    }
  }
  return wins / tries;
}
// how many different shortest solutions there are
function shortestCount(G, dg) {
  const memo = new Map();
  const go = i => {
    if (dg[i] === 0) return 1;
    if (memo.has(i)) return memo.get(i);
    const next = new Set();
    for (let k = 0; k < G.edges[i].length; k += 4) if (dg[G.edges[i][k]] === dg[i] - 1) next.add(G.edges[i][k]);
    let n = 0; for (const j of next) n += go(j);
    memo.set(i, n);
    return n;
  };
  return go(0);
}

// ---------- judging ----------
function judge(level, G, R) {
  const L = E.parse(level), dg = distToGoal(L, G), len = dg[0];
  if (len < 6 || len > 24) return null;
  const an = A.analyze(L, G);
  if (!an || !an.movedAll || an.features.groups < 2) return null;
  const H = new Int32Array(G.states.length);
  for (let i = 0; i < H.length; i++) H[i] = looks(L, G.states[i]);
  // along the shortest solution that looks best: how many moves seem to go the wrong way
  let counter = 0, cur = 0;
  while (dg[cur] > 0) {
    let nx = -1;
    for (let k = 0; k < G.edges[cur].length; k += 4) { const j = G.edges[cur][k]; if (dg[j] === dg[cur] - 1 && (nx < 0 || H[j] < H[nx])) nx = j; }
    if (H[nx] >= H[cur]) counter++;
    cur = nx;
  }
  const limit = len + 2, paths = shortestCount(G, dg);
  const look = lookaheadWins(L, G, H, 4, limit * 2);
  const random = look ? 1 : randomWin(L, G, limit, R);
  const rise = an.features.rise, walls = level.grid.join('').split('#').length - 1;
  const score = 3 * Math.min(rise, 7) + 2.2 * Math.min(counter, 10) + 10 * Math.min(1, an.features.effort / G.states.length)
    + 0.7 * Math.min(len, 20) + (an.sacrificeNeeded ? 4 : 0) - 2.5 * Math.log2(paths) - 1.5 * walls - 2 * (level.blocks.length - 3)
    - (an.greedy ? 20 : 0) - (look ? 14 : 0) - Math.min(14, random * 300);
  const good = !an.greedy && !look && random < 0.03 && paths <= 8 && counter >= 3 && rise >= 1;
  return { score, good, len, paths, counter, rise, random, sacrifice: an.sacrificeNeeded, solution: an.solution, states: G.states.length, walls };
}

// the best berths for a board
function evaluate(B, R) {
  const base = { grid: B.grid.map(r => r.join('')), blocks: B.blocks.map(b => ({ ...b, tx: b.x, ty: b.y })) };
  const L = E.parse(base), G = A.explore(L, E.initState(L), 8000);
  if (!G || G.states.length < 40) return null;
  const seen = new Set(), opts = [];
  for (let i = G.states.length - 1; i >= 0 && opts.length < 60; i--) {
    const k = A.posKey(G.states[i], L.n);
    if (seen.has(k) || G.dist[i] < 6) continue;
    seen.add(k);
    // at most one boat may already be home at the start (it has to leave and come back)
    if (base.blocks.filter((b, j) => G.states[i][j] === G.states[0][j]).length > 1) continue;
    opts.push(i);
  }
  let best = null;
  const tries = opts.slice(0, 3).concat([0, 1, 2].map(() => opts[Math.floor(R() * opts.length)])).filter(i => i !== undefined);
  for (const i of new Set(tries)) {
    const st = G.states[i];
    const level = { grid: base.grid, blocks: base.blocks.map((b, j) => ({ ...b, tx: st[j] % L.w, ty: (st[j] / L.w) | 0 })) };
    const got = judge(level, G, R);
    if (got && (!best || got.score > best.score)) best = { ...got, level };
  }
  return best;
}

// every wall must matter: an idle piece only blurs the idea
function tidy(c) {
  let lv = c.level;
  const solveLen = x => { const L = E.parse(x), r = E.solve(L, E.initState(L), 100000); return r.status === 'solved' ? r.path.length : -1; };
  for (let y = 0; y < lv.grid.length; y++) for (let x = 0; x < lv.grid[0].length; x++) {
    if (lv.grid[y][x] !== '#') continue;
    const t = { ...lv, grid: lv.grid.map((row, j) => (j === y ? row.slice(0, x) + '.' + row.slice(x + 1) : row)) };
    if (solveLen(t) === c.len) lv = t;
  }
  return lv;
}

function worker(seed, minutes) {
  const R = rng(seed * 7919 + 13), M = maker(R), t0 = Date.now(), out = [], seen = new Set();
  const file = path.join(POOLS, `think-${seed}.json`);
  fs.mkdirSync(POOLS, { recursive: true });
  let line = 0;
  while (Date.now() - t0 < minutes * 60000) {
    line++;
    let B = null, cur = null;
    for (let k = 0; k < 40; k++) { const c = M.random(), e = evaluate(c, R); if (e && (!cur || e.score > cur.score)) { B = c; cur = e; } }
    if (!cur) continue;
    let top = null;
    for (let since = 0; since < 250 && Date.now() - t0 < minutes * 60000; since++) {
      const C = M.mutate(B), e = evaluate(C, R);
      if (e && e.score >= cur.score) {
        if (e.score > cur.score) since = 0;
        B = C; cur = e;
        if (e.good) {
          top = e;
          // keep the first good puzzle of each length on the way up
          const k = `${line}:${e.len}`;
          if (!seen.has(k)) { seen.add(k); out.push({ ...e, line: `${seed}.${line}` }); }
        }
      }
    }
    if (top) out.push({ ...top, line: `${seed}.${line}` });
    fs.writeFileSync(file, JSON.stringify(out));
  }
  fs.writeFileSync(file, JSON.stringify(out));
}

// 12 sample levels from gentle to hard, never two from the same line of descent or the same board
function pick() {
  let pool = [];
  for (const f of fs.readdirSync(POOLS)) if (/^think-\d+\.json$/.test(f)) pool = pool.concat(JSON.parse(fs.readFileSync(path.join(POOLS, f), 'utf8')));
  // [moves wanted, tied-group shape, walls wanted]: each level differs from its neighbours
  const wanted = [[7, '2+1', 1], [8, '2+1', 0], [10, '2+1', 1], [10, '2+2', 1], [11, '3+1', 1], [12, '2+1+1', 1],
    [13, '2+2', 0], [14, '3+1', 1], [15, '2+2', 1], [16, '3+1', 0], [18, '2+2', 1], [20, '3+1', 1]];
  const shapeOf = lv => { const g = {}; lv.blocks.forEach(b => { g[b.g] = (g[b.g] || 0) + 1; }); return Object.values(g).sort((p, q) => q - p).join('+'); };
  const runs = sol => sol.filter((m, i) => m !== sol[i - 1]).length; // real decisions: "slide to the wall" is one
  const lines = new Set(), sigs = new Set(), out = [];
  for (const [want, shape, walls] of wanted) {
    const worth = c => c.score + 2 * runs(c.solution);
    const ranked = pool.filter(c => !lines.has(c.line) && shapeOf(c.level) === shape && (c.walls > 0) === (walls > 0))
      .sort((a, b) => Math.abs(a.len - want) - Math.abs(b.len - want) || worth(b) - worth(a));
    for (const c of ranked) {
      const level = tidy(c), L = E.parse(level), G = A.explore(L, E.initState(L), 100000);
      const again = G && judge(level, G, rng(want));
      const sig = A.signature(level);
      if (!again || !again.good || again.len !== c.len || sigs.has(sig) || (again.walls > 0) !== (walls > 0)) continue;
      lines.add(c.line); sigs.add(sig);
      out.push({ ...level, len: again.len, solution: again.solution, info: { ...again, shape, runs: runs(again.solution) } });
      break;
    }
  }
  const text = out.map((l, i) => {
    const o = { id: i + 1, tier: i < 4 ? 'Isınma' : i < 8 ? 'Düşün' : 'Usta', grid: l.grid, blocks: l.blocks, solution: l.solution, len: l.len,
      limit: l.len + (i < 4 ? 3 : 2) };
    return JSON.stringify(o);
  });
  fs.writeFileSync(path.join(ROOT, 'deneme-levels.js'), '// Sample "think first" levels from tools/think.js, to judge by playing them (deneme.html).\nwindow.LEVELS = [\n' + text.join(',\n') + '\n];\n');
  out.forEach((l, i) => process.stdout.write(`${i + 1}: ${l.grid[0].length}x${l.grid.length} groups ${l.info.shape} decisions ${l.info.runs} walls ${l.info.walls} moves ${l.len} shortest-solutions ${l.info.paths} looks-wrong ${l.info.counter} rise ${l.info.rise} random ${(100 * l.info.random).toFixed(1)}% states ${l.info.states}\n`));
  process.stdout.write(`pool ${pool.length}, picked ${out.length}\n`);
}

async function main() {
  const wi = ARGS.indexOf('--worker');
  if (wi >= 0) return worker(+ARGS[wi + 1], +ARGS[wi + 2]);
  if (!ARGS.includes('--pick')) {
    const { spawn } = require('child_process');
    for (const f of fs.existsSync(POOLS) ? fs.readdirSync(POOLS) : []) if (/^think-\d+\.json$/.test(f)) fs.rmSync(path.join(POOLS, f));
    await Promise.all(Array.from({ length: flag('--jobs', 9) }, (_, i) => new Promise((res, rej) => {
      const p = spawn(process.execPath, [__filename, '--worker', String(i + 1), String(flag('--minutes', 5))], { stdio: ['ignore', 'ignore', 'inherit'] });
      p.on('exit', code => (code ? rej(new Error('worker failed')) : res()));
    })));
  }
  pick();
}
module.exports = { judge, looks, lookaheadWins, randomWin };
if (require.main === module) main().catch(e => { process.stderr.write(e.stack + '\n'); process.exit(1); });

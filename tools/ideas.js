#!/usr/bin/env node
'use strict';
// Levels built around ideas, with proof.
// An "idea" is a technique of the game. A puzzle REQUIRES an idea when forbidding every move that uses
// it makes the puzzle unsolvable — checked exhaustively, not estimated. Instead of sampling random start
// positions, a whole small board (walls, bows, ropes) is taken and its complete move table is searched
// backwards from many berth layouts, so every start position of that board is judged at once.
//   node tools/ideas.js [--jobs 9] [--minutes 8]   search, then write deneme-levels.js
//   node tools/ideas.js --pick                     only rewrite deneme-levels.js from the pools
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js'), T2 = require('./think.js');
const ROOT = path.join(__dirname, '..'), POOLS = path.join(__dirname, 'pools');
const ARGS = process.argv.slice(2);
const flag = (n, d) => { const i = ARGS.indexOf(n); return i >= 0 ? +ARGS[i + 1] : d; };

const IDEA = { EDGE: 1, WALL: 2, PROP: 4, SAC: 8, AWAY: 16, GATE: 32 };
const NAMES = {
  EDGE: 'Kıyıya dayayıp arayı değiştir', WALL: 'Sandığı fren yap', PROP: 'Başka tekneyi destek diye park et',
  SAC: 'Yerine oturmuş tekneyi geri çıkar', AWAY: 'Önce yerlerden uzaklaş', GATE: 'Kapıyı açık tutup geç',
};
const KEYS = Object.keys(IDEA);

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// which techniques does this move use?
function movedFlags(L, s, ns, rep, sign) {
  const n = L.n, w = L.w, h = L.h, grp = s[2 * n + rep];
  let f = 0;
  for (let i = 0; i < n; i++) {
    if (s[2 * n + i] !== grp) continue;
    if (ns[i] !== s[i]) { if (L.cells[ns[i]] === E.GATE) f |= IDEA.GATE; continue; }
    const d = sign > 0 ? s[n + i] : (s[n + i] + 2) & 3;
    const x = s[i] % w + E.DX[d], y = ((s[i] / w) | 0) + E.DY[d];
    if (x < 0 || y < 0 || x >= w || y >= h) { f |= IDEA.EDGE; continue; }
    const q = y * w + x;
    if (L.cells[q] === E.WALL) { f |= L.level.grid[(q / w) | 0][q % w] === 'x' ? IDEA.EDGE : IDEA.WALL; continue; }
    for (let j = 0; j < n; j++) if (j !== i && s[j] === q && s[2 * n + j] !== grp) f |= IDEA.PROP;
  }
  return f;
}

// ---------- one board: its complete move table ----------
function table(board) {
  const level = { grid: board.grid, blocks: board.blocks.map(b => ({ x: 0, y: 0, d: b.d, g: b.g, tx: 0, ty: 0 })) };
  const L = E.parse(level), n = L.n, C = L.w * L.h;
  const free = []; for (let c = 0; c < C; c++) if (L.cells[c] !== E.WALL) free.push(c);
  const F = free.length, nth = new Int16Array(C);
  free.forEach((c, k) => { nth[c] = k; });
  let size = 1; for (let i = 0; i < n; i++) size *= F;
  const valid = [], s = new Int16Array(L.len);
  for (let i = 0; i < n; i++) { s[n + i] = E.DIRS.indexOf(board.blocks[i].d); s[2 * n + i] = board.blocks[i].g; }
  const reps = E.reps(L, s), M = reps.length * 2;
  const enc = st => { let v = 0; for (let i = n - 1; i >= 0; i--) v = v * F + nth[st[i]]; return v; };
  const place = (i) => {
    if (i === n) { valid.push(enc(s)); return; }
    for (const c of free) { let used = false; for (let j = 0; j < i; j++) if (s[j] === c) used = true; if (!used) { s[i] = c; place(i + 1); } }
  };
  place(0);
  const id = new Int32Array(size).fill(-1);
  valid.forEach((v, k) => { id[v] = k; });
  const N = valid.length, pos = new Uint8Array(N * n);
  for (let k = 0; k < N; k++) { let v = valid[k]; for (let i = 0; i < n; i++) { pos[k * n + i] = free[v % F]; v = (v / F) | 0; } }
  const next = new Int32Array(N * M).fill(-1), flags = new Uint8Array(N * M), count = new Int32Array(N + 1);
  for (let k = 0; k < N; k++) {
    for (let i = 0; i < n; i++) s[i] = pos[k * n + i];
    let m = 0;
    for (const r of reps) for (const sg of [1, -1]) {
      const res = E.step(L, s, r, sg);
      if (res) {
        const j = id[enc(res.s)];
        next[k * M + m] = j; flags[k * M + m] = movedFlags(L, s, res.s, r, sg); count[j]++;
      }
      m++;
    }
  }
  const head = new Int32Array(N + 1);
  for (let k = 0; k < N; k++) head[k + 1] = head[k] + count[k];
  const fill = head.slice(), from = new Int32Array(head[N]), fl = new Uint8Array(head[N]);
  for (let k = 0; k < N; k++) for (let m = 0; m < M; m++) { const j = next[k * M + m]; if (j >= 0) { from[fill[j]] = k; fl[fill[j]++] = flags[k * M + m]; } }
  const away = new Uint8Array(C * C);
  for (let a = 0; a < C; a++) for (let b = 0; b < C; b++) away[a * C + b] = Math.abs(a % L.w - b % L.w) + Math.abs(((a / L.w) | 0) - ((b / L.w) | 0));
  return { L, n, C, N, M, pos, next, flags, head, from, fl, away, reps };
}

// distances to the goal position g, using only moves that do not use the forbidden idea
function distances(T, g, forbid, dist, queue) {
  const { n, C, pos, head, from, fl, away } = T;
  dist.fill(-1);
  dist[g] = 0; queue[0] = g;
  let len = 1;
  const goal = g * n;
  for (let q = 0; q < len; q++) {
    const v = queue[q];
    for (let e = head[v]; e < head[v + 1]; e++) {
      const u = from[e];
      if (dist[u] >= 0) continue;
      if (fl[e] & forbid) continue;
      if (forbid === IDEA.SAC) {
        let left = false;
        for (let i = 0; i < n; i++) if (pos[u * n + i] === pos[goal + i] && pos[v * n + i] !== pos[goal + i]) left = true;
        if (left) continue;
      } else if (forbid === IDEA.AWAY) {
        let a = 0, b = 0;
        for (let i = 0; i < n; i++) { const t = pos[goal + i]; a += away[pos[u * n + i] * C + t]; b += away[pos[v * n + i] * C + t]; }
        if (b > a) continue;
      }
      dist[u] = dist[v] + 1; queue[len++] = u;
    }
  }
  return len;
}

function pathCount(T, d, s) {
  const memo = new Map();
  const go = u => {
    if (d[u] === 0) return 1;
    let v = memo.get(u);
    if (v !== undefined) return v;
    v = 0;
    const seen = [];
    for (let m = 0; m < T.M; m++) { const j = T.next[u * T.M + m]; if (j >= 0 && d[j] === d[u] - 1 && !seen.includes(j)) { seen.push(j); v += go(j); } }
    memo.set(u, v);
    return v;
  };
  return go(s);
}

// ---------- the basins ----------
// Shapes drawn by hand: arms, straits and niches are where a boat can be held back, so they make the ideas.
// '.' water, 'x' shore.
const SHAPES = {
  ell: ['...xx', '...xx', '.....', '.....'],
  tee: ['.....', '.....', 'x...x', 'x...x'],
  cross: ['x...x', '.....', '.....', '.....', 'x...x'],
  horseshoe: ['..x..', '..x..', '.....', '.....'],
  island: ['.....', '.....', '..x..', '.....'],
  zigzag: ['xx...', '.....', '.....', '...xx'],
  strait: ['..x..', '.....', '.....', '..x..'],
  niche: ['x.xxx', '.....', '.....', '.....'],
  stairs: ['..xxx', '...xx', '....x', '.....'],
  bays: ['x.xx.x', '......', '......', 'xx.xxx'],
  aitch: ['..xx..', '......', '......', '..xx..'],
  diamond: ['xx.xx', 'x...x', '.....', 'x...x', 'xx.xx'],
  channel: ['....xx', '....xx', 'x.xxxx', 'x.....', 'x.....'],
  reef: ['x...xx', '......', '..x...', '.....x', 'xx...x'],
};
const GROUPS3 = [[0, 0, 2], [0, 0, 0]], GROUPS2 = [[0, 0]], GROUPS4 = [[0, 0, 2, 2], [0, 0, 0, 3]];
const SETS = [];
for (const [name, rows] of Object.entries(SHAPES)) {
  const water = rows.join('').split('.').length - 1;
  SETS.push({ name, rows, groups: GROUPS3 }, { name, rows, groups: GROUPS3 }, { name, rows, groups: GROUPS2 }, { name, rows, groups: [[0, 0, 2], [0, 0]], gate: true });
  if (water <= 16) SETS.push({ name, rows, groups: GROUPS4 });
}
function randomBoard(set, R) {
  const ri = k => Math.floor(R() * k);
  const grid = set.rows.map(r => r.split('')), h = grid.length, w = grid[0].length;
  const put = t => { for (let k = 0; k < 60; k++) { const x = ri(w), y = ri(h); if (grid[y][x] === '.') { grid[y][x] = t; return; } } };
  if (R() < 0.25) put('#'); // now and then one crate
  if (set.gate) { put('G'); put('K'); }
  const groups = set.groups[ri(set.groups.length)];
  return { grid: grid.map(r => r.join('')), blocks: groups.map(g => ({ d: 'URDL'[ri(4)], g })) };
}

function worker(seed, minutes) {
  const R = rng(seed * 104729 + 7), t0 = Date.now(), buckets = new Map(), file = path.join(POOLS, `idea-${seed}.json`);
  fs.mkdirSync(POOLS, { recursive: true });
  const KEEP = 5;
  let boards = 0, judged = 0, saved = Date.now();
  const save = () => fs.writeFileSync(file, JSON.stringify({ boards, judged, out: [...buckets.values()].flatMap(b => b.list) }));
  while (Date.now() - t0 < minutes * 60000) {
    const set = SETS[(boards + seed * 7) % SETS.length];
    const board = randomBoard(set, R), T = table(board);
    boards++;
    const { n, N } = T;
    const full = new Int32Array(N), cut = new Int32Array(N), queue = new Int32Array(N);
    const goals = n === 4 ? 25 : N > 4000 ? 70 : 150;
    for (let k = 0; k < goals; k++) {
      const g = Math.floor(R() * N);
      distances(T, g, 0, full, queue);
      // a few start positions of this goal, deeper ones preferred
      const starts = [];
      for (let t = 0; t < 40 && starts.length < 5; t++) {
        const s = Math.floor(R() * N);
        if (full[s] < 4 || full[s] > 26) continue;
        let home = 0; for (let i = 0; i < n; i++) if (T.pos[s * n + i] === T.pos[g * n + i]) home++;
        if (home <= 1 && !starts.includes(s)) starts.push(s);
      }
      if (!starts.length) continue;
      const mask = starts.map(() => 0);
      for (const key of KEYS) {
        if ((key === 'GATE' && !set.gate) || (key === 'WALL' && !board.grid.join('').includes('#'))) continue;
        distances(T, g, IDEA[key], cut, queue);
        starts.forEach((s, i) => { if (cut[s] < 0) mask[i] |= IDEA[key]; });
      }
      starts.forEach((s, i) => {
        judged++;
        if (!mask[i]) return;
        const key = `${set.name}:${mask[i]}:${full[s]}`;
        let b = buckets.get(key);
        if (!b) buckets.set(key, b = { seen: 0, list: [] });
        b.seen++;
        const slot = b.list.length < KEEP ? b.list.length : Math.floor(R() * b.seen);
        if (slot >= KEEP) return;
        const paths = pathCount(T, full, s);
        if (paths > 6) return;
        const level = { grid: board.grid, blocks: board.blocks.map((bl, j) => {
          const p = T.pos[s * n + j], q = T.pos[g * n + j], w = T.L.w;
          return { x: p % w, y: (p / w) | 0, d: bl.d, g: bl.g, tx: q % w, ty: (q / w) | 0 };
        }) };
        b.list[Math.min(slot, b.list.length)] = { set: set.name, mask: mask[i], len: full[s], paths, level };
      });
    }
    if (Date.now() - saved > 15000) { save(); saved = Date.now(); }
  }
  save();
}

// ---------- choosing ten ----------
const runs = sol => sol.filter((m, i) => m !== sol[i - 1]).length;
function solveLen(level) { const L = E.parse(level), r = E.solve(L, E.initState(L), 200000); return r.status === 'solved' ? r.path.length : -1; }

// is every crate needed, and how does the puzzle look to someone who only follows their nose?
function measure(c) {
  let level = c.level;
  // nothing may hide: every boat and every berth starts on open water (not under a gate or on its plate)
  if (level.blocks.some(b => level.grid[b.y][b.x] !== '.' || level.grid[b.ty][b.tx] !== '.')) return null;
  for (let y = 0; y < level.grid.length; y++) for (let x = 0; x < level.grid[0].length; x++) {
    if (level.grid[y][x] !== '#') continue;
    const t = { ...level, grid: level.grid.map((row, j) => (j === y ? row.slice(0, x) + '.' + row.slice(x + 1) : row)) };
    if (solveLen(t) === c.len) return null; // an idle crate only blurs the idea
  }
  const plain = { ...level, grid: level.grid.map(r => r.replace(/x/g, '.')) };
  if (solveLen(plain) === c.len) return null; // the basin's shape must be part of the puzzle
  if (level.grid.join('').includes('G')) {
    const open = { ...level, grid: level.grid.map(r => r.replace(/[GK]/g, '.')) };
    if (solveLen(open) === c.len) return null;
  }
  const L = E.parse(level), G = A.explore(L, E.initState(L), 100000);
  const an = G && A.analyze(L, G);
  if (!an || an.len !== c.len || !an.movedAll) return null;
  // players who do not think: pressing anything but straight back within the limit, or looking 4 moves ahead
  const H = new Int32Array(G.states.length);
  for (let i = 0; i < H.length; i++) H[i] = T2.looks(L, G.states[i]);
  const random = T2.randomWin(L, G, c.len + 2, rng(c.len * 31 + G.states.length));
  const look = T2.lookaheadWins(L, G, H, 4, 2 * (c.len + 2));
  return { level, random, look, solution: an.solution, greedy: an.greedy, rise: an.features.rise, states: G.states.length, effort: an.features.effort,
    runs: runs(an.solution), walls: level.grid.join('').split('#').length - 1 };
}

// [ideas that must be required, ideas that should not be, moves wanted]; every level gets its own basin
const SLICE = [
  { need: ['EDGE'], not: ['PROP', 'SAC', 'GATE', 'WALL'], len: 6, lesson: true },
  { need: ['EDGE', 'AWAY'], not: ['PROP', 'GATE', 'WALL'], len: 8, lesson: true },
  { need: ['PROP'], not: ['SAC', 'GATE'], len: 8, lesson: true },
  { need: ['SAC', 'EDGE'], not: ['GATE'], len: 10 },
  { need: ['PROP', 'SAC'], not: ['GATE'], len: 11 },
  { need: ['GATE', 'EDGE'], not: [], len: 12 },
  { need: ['PROP', 'SAC', 'AWAY'], not: ['GATE'], len: 13 },
  { need: ['PROP', 'SAC', 'EDGE'], not: ['GATE'], len: 15 },
  { need: ['GATE', 'PROP', 'SAC'], not: [], len: 16 },
  { need: ['PROP', 'SAC', 'EDGE', 'AWAY'], not: [], len: 19 },
];
const bits = names => names.reduce((m, k) => m | IDEA[k], 0);

function pick() {
  let pool = [], boards = 0, judged = 0;
  for (const f of fs.readdirSync(POOLS)) if (/^idea-\d+\.json$/.test(f)) {
    const d = JSON.parse(fs.readFileSync(path.join(POOLS, f), 'utf8'));
    pool = pool.concat(d.out.filter(Boolean)); boards += d.boards; judged += d.judged;
  }
  const used = new Set(), basins = new Set(), out = [];
  // the hardest are the rarest: they choose their basin first
  SLICE.map((want, n) => [want, n]).reverse().forEach(([want, n]) => {
    const need = bits(want.need), not = bits(want.not);
    const fits = pool.filter(c => !basins.has(c.set) && (c.mask & need) === need && !(c.mask & not))
      .sort((a, b) => Math.abs(a.len - want.len) - Math.abs(b.len - want.len) || a.paths - b.paths);
    let best = null, tried = 0;
    for (const c of fits) {
      if (tried > 600 || (best && Math.abs(c.len - want.len) > Math.abs(best.len - want.len) + 1)) break;
      const sig = A.signature(c.level), look = c.level.grid.join('/') + c.level.blocks.map(b => b.d + b.g).join('');
      if (used.has(sig) || used.has(look)) continue;
      tried++;
      const m = measure(c);
      // no corridors: past the lessons, blind pressing and short sight must both fail
      if (!m || (!want.lesson && (m.greedy || m.look || m.random > 0.04))) continue;
      // clear beats busy: few pieces, one way through, many real decisions
      const score = 3 * m.runs - 4 * Math.log2(c.paths) - 2 * c.level.blocks.length - m.walls - 3 * Math.abs(c.len - want.len)
        + 2 * Math.min(m.rise, 6) + (m.greedy ? 0 : 6) + 4 * Math.min(1, m.effort / m.states)
        + 3 * Math.log2(m.states) - 150 * m.random - (m.look ? 6 : 0);
      if (!best || score > best.score) best = { score, set: c.set, len: c.len, paths: c.paths, mask: c.mask, sig, look, ...m };
    }
    if (!best) { process.stdout.write(`${n + 1}: NO CANDIDATE for ${want.need.join('+')} (${fits.length} fits)\n`); return; }
    used.add(best.sig); used.add(best.look); basins.add(best.set);
    out.push({ want, n, ...best });
  });
  out.sort((a, b) => a.n - b.n);
  const text = out.map((l, i) => JSON.stringify({ id: i + 1, tier: `Fikir ${i + 1}`, grid: l.level.grid, blocks: l.level.blocks, solution: l.solution, len: l.len,
    limit: l.len + (i < 4 ? 3 : 2), ideas: KEYS.filter(k => l.mask & IDEA[k]) }));
  fs.writeFileSync(path.join(ROOT, 'deneme-levels.js'), '// Ten idea levels from tools/ideas.js (deneme.html). "ideas": what the level provably requires.\nwindow.LEVELS = [\n' + text.join(',\n') + '\n];\n');
  out.forEach((l, i) => process.stdout.write(`${i + 1}: ${l.set} ${l.level.grid[0].length}x${l.level.grid.length} boats ${l.level.blocks.length} walls ${l.walls} moves ${l.len} decisions ${l.runs} shortest ${l.paths} random ${(100 * l.random).toFixed(1)}% lookahead ${l.look ? 'wins' : 'fails'} states ${l.states} requires ${KEYS.filter(k => l.mask & IDEA[k]).map(k => NAMES[k]).join(' + ')}\n`));
  process.stdout.write(`boards ${boards}, puzzles judged ${judged}, pool ${pool.length}, picked ${out.length}\n`);
}

async function main() {
  const wi = ARGS.indexOf('--worker');
  if (wi >= 0) return worker(+ARGS[wi + 1], +ARGS[wi + 2]);
  if (!ARGS.includes('--pick')) {
    const { spawn } = require('child_process');
    for (const f of fs.existsSync(POOLS) ? fs.readdirSync(POOLS) : []) if (/^idea-\d+\.json$/.test(f)) fs.rmSync(path.join(POOLS, f));
    await Promise.all(Array.from({ length: flag('--jobs', 9) }, (_, i) => new Promise((res, rej) => {
      const p = spawn(process.execPath, [__filename, '--worker', String(i + 1), String(flag('--minutes', 8))], { stdio: ['ignore', 'ignore', 'inherit'] });
      p.on('exit', code => (code ? rej(new Error('worker failed')) : res()));
    })));
  }
  pick();
}
module.exports = { IDEA, table, distances, movedFlags };
if (require.main === module) main().catch(e => { process.stderr.write(e.stack + '\n'); process.exit(1); });

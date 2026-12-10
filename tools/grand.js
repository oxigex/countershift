#!/usr/bin/env node
'use strict';
// Grand harbours: from level 41 the basin is a chain of chambers (the great canal's locks) walled off from
// each other, each chamber a puzzle that passed tools/classic-pick.js. Two chambers at 41-60, three at
// 61-80, four from 81. Boats of one chamber never meet another's, so the witness is the chambers' witnesses
// one after the other and the least number of moves is their sum (tools/validate.js proves each chamber).
//   node tools/classic-pick.js && node tools/treasure-pick.js && node tools/grand.js     rewrites levels.js and levels.json
// A chamber is turned by 0/90/180/270 degrees so that neighbours do not look alike (the rules are the same
// turned; mirroring would reverse the whirlpool, so it is not used).
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js'), C = require('./campaign.js'), CP = require('./classic-pick.js');
const ROOT = path.join(__dirname, '..'), POOLS = path.join(__dirname, 'pools');

const CHAMBERS = n => (n > 100 ? [1, 1, 2, 3, 3][n - 101] : n <= 40 ? 1 : n <= 60 ? 2 : n <= 80 ? 3 : 4); // 101-105: Treasure Island
let MAXW = 13, MAXH = 14; // the treasure levels may be a little larger
const rotCur = { '^': '>', '>': 'v', 'v': '<', '<': '^' };
const nextDir = { U: 'R', R: 'D', D: 'L', L: 'U' };

// turn a level a quarter clockwise: (x, y) -> (h - 1 - y, x). The witness is unchanged (groups and signs).
function quarter(lv) {
  const h = lv.grid.length, w = lv.grid[0].length;
  const grid = Array.from({ length: w }, () => Array(h).fill('.'));
  lv.grid.forEach((row, y) => [...row].forEach((c, x) => { grid[x][h - 1 - y] = rotCur[c] || c; }));
  const mv = (x, y) => [h - 1 - y, x];
  const blocks = lv.blocks.map(b => {
    const [x, y] = mv(b.x, b.y), o = { ...b, x, y, d: nextDir[b.d] };
    if (b.tx !== undefined) { const [tx, ty] = mv(b.tx, b.ty); o.tx = tx; o.ty = ty; }
    return o;
  });
  return { grid: grid.map(r => r.join('')), blocks };
}
function turned(lv, k) { let o = lv; for (let i = 0; i < k; i++) o = quarter(o); return o; }
const dims = lv => [lv.grid[0].length, lv.grid.length];

// rows of chambers → one board; returns null when it does not fit
function layout(mods, plan) {
  const rows = plan.map(r => r.map(i => mods[i]));
  const W = Math.max(...rows.map(r => r.reduce((s, m) => s + dims(m.level)[0], 0) + r.length - 1));
  const rh = rows.map(r => Math.max(...r.map(m => dims(m.level)[1])));
  const H = rh.reduce((s, v) => s + v, 0) + rows.length - 1;
  if (W > MAXW || H > MAXH) return null;
  return { rows, W, H, rh };
}
function build(mods, plan) {
  const L = layout(mods, plan); if (!L) return null;
  const grid = Array.from({ length: L.H }, () => Array(L.W).fill('#')), blocks = [], witness = [], parts = [];
  let y0 = 0;
  L.rows.forEach((row, ri) => {
    let x0 = 0;
    row.forEach(m => {
      const [w, h] = dims(m.level), off = blocks.length;
      m.level.grid.forEach((r, y) => [...r].forEach((c, x) => { grid[y0 + y][x0 + x] = c; }));
      m.level.blocks.forEach(b => {
        const o = { ...b, x: b.x + x0, y: b.y + y0, g: b.g + off };
        if (b.tx !== undefined) { o.tx = b.tx + x0; o.ty = b.ty + y0; }
        blocks.push(o);
      });
      for (const mv of m.solution) { const [, g, sg] = /^(\d+)(.)$/.exec(mv); witness.push((+g + off) + sg); }
      parts.push({ x: x0, y: y0, w, h, n: m.level.blocks.length, len: m.solution.length });
      x0 += w + 1;
    });
    y0 += L.rh[ri] + 1;
  });
  return { level: { grid: grid.map(r => r.join('')), blocks }, solution: witness, parts };
}
// the real engine plays the witness
function replay(lv, solution) {
  const Lp = E.parse(lv); let s = E.initState(Lp);
  for (const m of solution) { const [r, sg] = E.parseMove(m); const res = s[2 * Lp.n + r] === r ? E.step(Lp, s, r, sg) : null; if (!res) return false; s = res.s; }
  return E.isWin(Lp, s);
}

function main() {
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'levels.json'), 'utf8'));
  const pool = name => {
    let p = [];
    for (const f of fs.readdirSync(POOLS)) if (new RegExp(`^${name}-\\d+\\.json$`).test(f)) p = p.concat(JSON.parse(fs.readFileSync(path.join(POOLS, f), 'utf8')).out);
    return p;
  };
  // extra chambers: small, gentle-to-middling puzzles that still need thinking (judge applies the three
  // non-thinking players); gate chambers are limited to one per board because every switch opens every gate
  const seg = { from: 0, to: 0, allow: 'GKRS^>v<', long: true, need: null };
  const extras = [];
  const seen = new Set(base.map(l => A.signature(l)));
  const cands = ['c16', 'c2', 'c3', 'c5', 'c6', 'c4', 'c17'].flatMap(pool)
    .filter(c => c.len >= 8 && c.len <= 24 && c.level.grid.length * c.level.grid[0].length <= 42);
  let r = 12345; const rnd = () => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return r / 4294967296; };
  cands.sort(() => rnd() - .5);
  for (const c of cands) {
    if (extras.length >= 360) break;
    const g = CP.judge(c, seg, false);
    if (!g) continue;
    const sig = A.signature(g.level); if (seen.has(sig)) continue; seen.add(sig);
    extras.push({ level: g.level, solution: g.solution, len: g.len, gate: g.level.grid.join('').includes('G'), D: g.D });
  }
  process.stdout.write(`${extras.length} extra chambers\n`);
  const used = new Set(), out = [];
  for (const lv of base) {
    const n = lv.id, k = CHAMBERS(n);
    MAXW = n > 100 ? 16 : 13; MAXH = n > 100 ? 16 : 14;
    if (k === 1 || lv.tip) { out.push(lv); continue; }
    const mine = { level: { grid: lv.grid, blocks: lv.blocks }, solution: lv.solution, gate: lv.grid.join('').includes('G') };
    // the level itself is the heart of the board; the others are easier, in an order that grows with n
    const want = 8 + (Math.min(n, 100) - 41) * 0.1; // moves of an extra chamber
    let best = null;
    for (let attempt = 0; attempt < 400 && !best; attempt++) {
      const pickedIdx = [];
      let gate = mine.gate;
      const pickable = extras.map((e, i) => [Math.abs(e.len - want) + rnd() * 8, i]).sort((a, b) => a[0] - b[0]).filter(([, i]) => !used.has(i));
      for (const [, i] of pickable) {
        if (pickedIdx.length >= k - 1) break;
        if (extras[i].gate && gate) continue;
        if (attempt < 200 && pickedIdx.some(j => extras[j].gate)) { /* ok */ }
        pickedIdx.push(i); if (extras[i].gate) gate = true;
      }
      if (pickedIdx.length < k - 1) break;
      const mods = [mine, ...pickedIdx.map(i => ({ ...extras[i], level: turned(extras[i].level, Math.floor(rnd() * 4)) }))];
      // the heart is turned too, so the long side lies the way the screen is long
      const plans = k === 2 ? [[[0, 1]], [[0], [1]]] : k === 3 ? [[[0, 1], [2]], [[0], [1, 2]], [[0, 1, 2]], [[0], [1], [2]]] : [[[0, 1], [2, 3]], [[0, 1, 2], [3]], [[0], [1], [2], [3]]];
      let fit = null;
      for (const q of [0, 1, 2, 3]) {
        mods[0] = { ...mine, level: turned(mine.level, q) };
        for (const plan of plans) {
          const bd = build(mods, plan);
          if (!bd) continue;
          const [W, H] = [bd.level.grid[0].length, bd.level.grid.length];
          // a board a phone can show: not too long on one side
          const score = Math.abs(W - H) * 0.4 + (W * H) * 0.01;
          if (!fit || score < fit.score) fit = { score, bd };
        }
      }
      if (fit && replay(fit.bd.level, fit.bd.solution)) { best = fit.bd; pickedIdx.forEach(i => used.add(i)); }
    }
    if (!best) throw new Error(`level ${n}: no board`);
    const len = best.solution.length, limit = CP.limitOf(len);
    const o = { id: n, grid: best.level.grid, blocks: best.level.blocks, solution: best.solution, len, limit, parts: best.parts };
    if (lv.hard) o.hard = 1;
    o.features = lv.features; // the heart's: the difficulty curve of tools/treasure-pick.js follows it
    out.push(o);
    process.stdout.write(`level ${n}: ${best.level.grid[0].length}x${best.level.grid.length}, ${best.parts.length} chambers, ${len} moves\n`);
  }
  fs.writeFileSync(path.join(ROOT, 'levels.js'), '// Generated by tools/classic-pick.js, tools/grand.js and tools/treasure-pick.js — do not edit.\nwindow.LEVELS = [\n' + out.map(o => JSON.stringify({ id: o.id, grid: o.grid, blocks: o.blocks, solution: o.solution, len: o.len, limit: o.limit, ...(o.tip ? { tip: o.tip } : {}), ...(o.hard ? { hard: 1 } : {}), ...(o.parts ? { parts: o.parts } : {}) })).join(',\n') + '\n];\n');
  fs.writeFileSync(path.join(ROOT, 'levels.json'), '[\n' + out.map(o => JSON.stringify(o)).join(',\n') + '\n]\n');
}
if (require.main === module) main();

'use strict';
// Choosing the 100 tugboat levels from the pools of tools/tug-gen.js: four hand-made lessons, then
// puzzles in order of measured difficulty, from a gentle pair of barges to four barges that need dozens of
// planned pushes. Every level is searched again from its start before it is written.
const fs = require('fs'), path = require('path');
const G2 = require('./tug-gen.js'), T = require('../tug.js');
const ROOT = path.join(__dirname, '..'), POOLS = path.join(__dirname, 'pools');

// lessons: [grid, tug [x, y], barges [x, y, group, berth x, berth y], tip]
const LESSONS = [
  [['......', '......', '......', '......'], [0, 1], [[1, 1, 0, 4, 1]], 'tug1'],
  [['......', '......', '......', '......', '......'], [0, 1], [[1, 1, 0, 4, 3]], 'tug2'],
  [['......', '......', '......', '......', '......'], [0, 1], [[1, 1, 0, 4, 1], [1, 3, 0, 4, 3]], 'tug3'],
  [['......', '......', '......', '...x..', '......'], [0, 1], [[1, 1, 0, 4, 1], [1, 3, 0, 2, 3]], 'tug4'],
];
function lesson([grid, tug, barges, tip]) {
  const level = { grid, tug: { x: tug[0], y: tug[1] }, barges: barges.map(([x, y, g, tx, ty]) => ({ x, y, g, tx, ty })) };
  return { level, tip };
}

// search a level again from its start: fewest pushes, a solution, and whether the rope is needed
function verify(level) {
  const P = G2.prepare(level.grid, level.barges.map(b => b.g));
  const start = [P.nth[level.tug.y * P.w + level.tug.x]].concat(level.barges.map(b => P.nth[b.y * P.w + b.x]));
  const goal = level.barges.map(b => P.nth[b.ty * P.w + b.tx]);
  const G = G2.explore(P, start, 4e6, false);
  const gc = goal.reduceRight((k, c) => k * P.F + c, 0);
  const m = G && G2.measure(G, goal, gc);
  if (!m) return null;
  const moves = G2.movesOf(G, m.path);
  if (G2.check(level, moves) !== m.p) return null;
  let rope = false;
  if (new Set(level.barges.map(b => b.g)).size < level.barges.length) {
    const free = G2.explore(P, start, 4e6, true);
    rope = !!free;
    if (free) for (let i = 0; i < free.N; i++) if (G2.config(free, i) === gc) { rope = false; break; }
  }
  const { path: _, ...rest } = m;
  return { ...rest, moves, rope };
}

// how many pushes a level allows: the fewest, plus room for a sensible detour
const limitOf = (p, i) => p + Math.max(i < 12 ? 3 : 2, Math.ceil(p * (i < 40 ? .25 : .2)));

function pick() {
  let pool = [];
  for (const f of fs.readdirSync(POOLS)) if (/^tug2-\d+\.json$/.test(f)) pool = pool.concat(JSON.parse(fs.readFileSync(path.join(POOLS, f), 'utf8')).out);
  pool = pool.filter(c => c.slips && c.p >= 4);
  const out = [];
  for (const l of LESSONS) {
    const { level, tip } = lesson(l), v = verify(level);
    if (!v) throw new Error('a lesson does not solve');
    out.push({ ...level, solution: v.moves, pushes: v.p, tip, m: v });
  }
  // the curve: from the gentlest puzzle to near the hardest found, a little wave so it breathes
  const Ds = pool.map(c => c.D).sort((a, b) => a - b), q = k => Ds[Math.min(Ds.length - 1, Math.floor(k * Ds.length))];
  const lo = Math.max(7.5, q(0.02)), hi = q(0.995);
  const WAVE = [0, .3, -.2, .4, .1, -.3, .5, .2, -.1, .6];
  const bargesFor = i => (i < 12 ? [2] : i < 46 ? [3] : i < 66 ? [3, 4] : [4, 3]); // i: level number
  const used = new Set(), lines = new Map(), grids = new Set();
  for (let i = 5; i <= 100; i++) {
    const k = (i - 5) / 95, finale = i % 20 === 0;
    const want = lo + (hi - lo) * Math.pow(k, 1.15) + WAVE[i % 10] * .6 + (finale ? .8 : 0);
    const allow = bargesFor(i);
    let best = null, bestCost = Infinity;
    for (const c of pool) {
      if (used.has(c) || !allow.includes(c.n) || grids.has(c.level.grid.join('/'))) continue;
      const fromLine = lines.get(c.line) || 0;
      if (fromLine >= 2) continue;
      // close to the curve; then elegant: much juggling for its length, no long dull pushing
      const cost = Math.abs(c.D - want) + 1.5 * fromLine + (allow[0] !== c.n ? .6 : 0) - .8 * Math.min(1, c.changes / c.p) + .015 * c.p;
      if (cost < bestCost) { bestCost = cost; best = c; }
    }
    if (!best) throw new Error(`no candidate for level ${i}`);
    used.add(best); lines.set(best.line, (lines.get(best.line) || 0) + 1); grids.add(best.level.grid.join('/'));
    out.push({ ...best.level, pushes: best.p, m: best });
  }
  // the puzzles in order of difficulty inside every district (lessons stay first), checked again
  const body = out.slice(4).sort((a, b) => a.m.D - b.m.D);
  for (let c = 0; c < 5; c++) {
    const from = c === 0 ? 0 : c * 20 - 4, to = c * 20 + 16;
    const part = body.slice(from, to);
    // the finale is the hardest of its district
    part.sort((a, b) => a.m.D - b.m.D);
    body.splice(from, part.length, ...part);
  }
  const final = out.slice(0, 4).concat(body);
  const rows = final.map((l, i) => {
    const v = verify(l);
    if (!v || v.p !== l.pushes) throw new Error(`level ${i + 1}: search disagrees (${v && v.p} vs ${l.pushes})`);
    if (i >= 4 && !v.rope) throw new Error(`level ${i + 1}: the rope is not needed`);
    const o = { id: i + 1, grid: l.grid, tug: l.tug, barges: l.barges, solution: v.moves, pushes: v.p, limit: limitOf(v.p, i + 1) };
    if (l.tip) o.tip = l.tip;
    return { o, v };
  });
  fs.writeFileSync(path.join(ROOT, 'tug-levels.js'), '// Generated by tools/tug-gen.js + tools/tug-pick.js — do not edit.\nwindow.TUG_LEVELS = [\n' + rows.map(r => JSON.stringify(r.o)).join(',\n') + '\n];\n');
  const report = rows.map(({ o, v }) => `${String(o.id).padStart(3)}  ${o.barges.length} barges  ${o.grid[0].length}x${o.grid.length}  pushes ${String(v.p).padStart(2)} (limit ${o.limit})  changes ${String(v.changes).padStart(2)}  effort ${String(v.effort).padStart(6)}  traps ${v.trapShare}  rise ${v.rise}  D ${v.D}`);
  fs.writeFileSync(path.join(__dirname, 'tug-report.txt'), report.join('\n') + '\n');
  process.stdout.write(report.filter((_, i) => i < 6 || i % 10 === 9 || i > 95).join('\n') + `\npool ${pool.length}, curve ${lo.toFixed(1)} → ${hi.toFixed(1)}\n`);
}
module.exports = { pick, verify, LESSONS };
if (require.main === module) pick();

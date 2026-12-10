#!/usr/bin/env node
'use strict';
// The 100 classic levels: four lessons, then puzzles picked from the harvested pools (tools/campaign.js)
// in order of measured difficulty, each new piece introduced by a gentle level with its card.
// A level is kept only if thinking is needed: a player who always moves towards the berths, one who
// looks four moves ahead, and one who presses at random within the move limit all fail.
//   node tools/classic-pick.js     writes levels.js and levels.json
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js'), C = require('./campaign.js'), TH = require('./think.js');
const ROOT = path.join(__dirname, '..'), POOLS = path.join(__dirname, 'pools');

// [first, last level, pools, pieces allowed, piece needed, tip of the first level]
const SEGMENTS = [
  { from: 5, to: 20, pools: ['c16', 'c18'], allow: '', need: null },
  { from: 21, to: 40, pools: ['c2', 'c19'], allow: 'GK', need: 'gate', tip: 'gate' },
  { from: 41, to: 50, pools: ['c3', 'c19'], allow: 'GKR', need: 'rot', tip: 'rot' },
  { from: 51, to: 60, pools: ['c5', 'c20', 'c21'], allow: 'GKS', need: 'split', tip: 'split' },
  { from: 61, to: 70, pools: ['c6', 'c20', 'c22'], allow: 'GK^>v<', need: 'current', tip: 'current' },
  { from: 71, to: 80, pools: ['c4', 'c20', 'c23'], allow: 'GK^>v<', long: true, need: 'long', tip: 'long' },
  { from: 81, to: 100, pools: ['c17', 'c15', 'c10', 'c20', 'c19', 'c18', 'c21', 'c22', 'c23'], allow: 'GKRS^>v<', long: true, need: 'two' },
];
const LESSONS = [[0, 'l1'], [1, 'l2'], [2, 'slip'], [10, 'groups']]; // tools/lessons.json index, card

const pieces = lv => {
  const g = lv.grid.join(''), got = new Set();
  if (g.includes('G')) got.add('gate');
  if (g.includes('R')) got.add('rot');
  if (g.includes('S')) got.add('split');
  if (/[\^>v<]/.test(g)) got.add('current');
  if (g.includes('*')) got.add('mine');
  if (g.includes('B')) got.add('bridge');
  if (g.includes('O')) got.add('buoy');
  if (lv.blocks.some(b => b.sh)) got.add('shark');
  if (lv.blocks.some(b => b.f)) got.add('ferry');
  if (lv.blocks.some(b => b.l === 2)) got.add('long');
  return got;
};
const fits = (lv, seg) => {
  if (lv.blocks.some(b => (b.f && !seg.ferry) || (b.sh && !seg.shark))) return false;
  if (!seg.long && lv.blocks.some(b => b.l === 2)) return false;
  const ok = new Set(('.#' + seg.allow).split(''));
  return lv.grid.every(r => [...r].every(c => ok.has(c)));
};
const needMet = (lv, seg) => {
  const got = pieces(lv);
  if (!seg.need) return true;
  if (seg.need === 'two') return got.size >= 2;
  return got.has(seg.need);
};
// The basin grows with the journey: level 5 may be small, level 100 asks for a wide one (7x8 and more).
const areaOf = lv => lv.grid.length * lv.grid[0].length;
// From level 41 the basin is built of several chambers (tools/grand.js), so the single boards stay modest.
const minAreaOf = n => (n < 5 ? 0 : n <= 40 ? Math.round(30 + (n - 5) * 0.25) : 0);
const maxAreaOf = n => (n > 40 ? 49 : 99);
const limitOf = len => len + Math.max(2, Math.ceil(len * 0.15));
const Dof = (len, sw, effort, rise) => 1.6 * Math.log2(len) + 2.2 * Math.log2(1 + sw) + 0.75 * Math.log2(1 + effort) + 0.35 * Math.min(rise || 0, 10);

// the full check of one candidate: cleaned, analysed, and tried by the three players who do not think
function judge(c, seg, gentle) {
  const spec = { ...C.DISTRICTS[2], need: [] };
  const got = C.clean({ level: c.level, len: c.len }, spec);
  if (!got || C.berthHidden(got.level) || !fits(got.level, seg) || !needMet(got.level, seg)) return null;
  if (got.level.blocks.some(b => !b.f && !b.sh && got.level.grid[b.ty][b.tx] !== '.')) return null;
  const L = E.parse(got.level), G = A.explore(L, E.initState(L), 600000);
  if (!G) return null;
  const an = A.analyze(L, G);
  if (!an || an.len !== got.an.len) return null;
  const len = an.len, limit = limitOf(len);
  const H = new Int32Array(G.states.length);
  for (let i = 0; i < H.length; i++) H[i] = TH.looks(L, G.states[i]);
  const look = TH.lookaheadWins(L, G, H, 4, 2 * limit);
  const random = len < 16 ? TH.randomWin(L, G, limit, C.rng(len * 7919 + G.states.length)) : 0;
  if (!gentle && (an.greedy || look || random > (len < 10 ? 0.03 : 0.01))) return null;
  const f = an.features;
  return { level: got.level, solution: an.solution, len, limit, D: Dof(len, f.switches, f.effort, f.rise), sw: f.switches, effort: f.effort, rise: f.rise, states: f.states, random, look, greedy: an.greedy };
}

function main() {
  const lessons = JSON.parse(fs.readFileSync(path.join(__dirname, 'lessons.json'), 'utf8'));
  const out = new Array(101).fill(null), used = new Set(), lines = new Map();
  LESSONS.forEach(([k, tip], i) => {
    const l = lessons[k], len = l.solution.length;
    out[i + 1] = { level: { grid: l.grid, blocks: l.blocks }, solution: l.solution, len, limit: len + 3, tip, D: 0 };
    used.add(A.signature(l));
  });
  const pool = name => {
    let p = [];
    for (const f of fs.readdirSync(POOLS)) if (new RegExp(`^${name}-\\d+\\.json$`).test(f)) p = p.concat(JSON.parse(fs.readFileSync(path.join(POOLS, f), 'utf8')).out);
    return p;
  };
  // the difficulty curve over the whole set, from what the hardest pool holds
  const all = SEGMENTS.map(seg => seg.pools.flatMap(pool).filter(c => fits(c.level, seg)).map(c => ({ ...c, D0: Dof(c.len, c.sw, c.effort, c.rise) })));
  const top = all[all.length - 1].filter(c => areaOf(c.level) <= 49).map(c => c.D0).sort((a, b) => a - b);
  const lo = 9.5, hi = top[Math.floor(top.length * 0.97)];
  const WAVE = [0, .3, -.2, .4, .1, -.3, .5, .2, -.1, .6];
  const want = n => lo + (hi - lo) * Math.pow((n - 5) / 95, 1.1) + WAVE[n % 10] * .5 + (n % 20 === 0 ? .8 : 0);
  process.stdout.write(`curve ${lo.toFixed(1)} → ${hi.toFixed(1)}\n`);
  SEGMENTS.forEach((seg, si) => {
    const cands = all[si];
    const take = (c, g) => { used.add(A.signature(g.level)); lines.set(c.lin, (lines.get(c.lin) || 0) + 1); };
    // the first level of a new piece: a gentle one where the piece clearly matters
    let start = seg.from;
    if (seg.tip) {
      const gentle = cands.filter(c => c.len >= 5 && c.len <= 10).sort((a, b) => Math.abs(a.len - 7) - Math.abs(b.len - 7) || a.D0 - b.D0);
      let got = null;
      for (const c of gentle.slice(0, 300)) {
        const g = judge(c, { ...seg, need: seg.need === 'two' ? null : seg.need }, true);
        if (g && !used.has(A.signature(g.level)) && pieces(g.level).size === 1) { got = g; take(c, g); break; }
      }
      if (!got) throw new Error(`no first level for ${seg.tip}`);
      out[seg.from] = { ...got, tip: seg.tip };
      start = seg.from + 1;
    }
    // the rest, hardest first (they are the rarest)
    const ids = []; for (let n = start; n <= seg.to; n++) ids.push(n);
    ids.sort((a, b) => want(b) - want(a));
    const chosen = [];
    for (const n of ids) {
      const T = want(n);
      const ranked = cands.filter(c => !(lines.get(c.lin) >= 2) && areaOf(c.level) >= minAreaOf(n) && areaOf(c.level) <= maxAreaOf(n)).map(c => [Math.abs(c.D0 - T), c]).sort((a, b) => a[0] - b[0]);
      let best = null, tries = 0;
      for (const [, c] of ranked) {
        if (++tries > 60 && best) break;
        if (tries > 400) break;
        const g = judge(c, seg, false);
        if (!g || used.has(A.signature(g.level))) continue;
        const cost = Math.abs(g.D - T);
        if (!best || cost < best.cost) best = { cost, g, c };
        if (cost < .6) break;
      }
      if (!best) throw new Error(`level ${n}: no candidate`);
      take(best.c, best.g);
      chosen.push(best.g);
    }
    // inside the segment: in order of difficulty, so the climb has no accidental dips
    chosen.sort((a, b) => a.D - b.D);
    chosen.forEach((g, k) => { out[start + k] = g; });
    process.stdout.write(`levels ${seg.from}-${seg.to}: D ${chosen[0].D.toFixed(1)} → ${chosen[chosen.length - 1].D.toFixed(1)}, moves ${Math.min(...chosen.map(g => g.len))}-${Math.max(...chosen.map(g => g.len))}\n`);
  });
  // written for the game, with a full record for checking
  const levels = out.slice(1).map((g, i) => {
    const o = { id: i + 1, grid: g.level.grid, blocks: g.level.blocks, solution: g.solution, len: g.len, limit: g.limit };
    if (g.tip) o.tip = g.tip;
    return { o, g };
  });
  // storms: the two hardest of each district that are not its finale
  for (let c = 0; c < 5; c++) {
    levels.slice(c * 20, c * 20 + 19).filter(x => !x.o.tip).sort((a, b) => b.g.D - a.g.D).slice(0, 2).forEach(x => { x.o.hard = 1; });
  }
  fs.writeFileSync(path.join(ROOT, 'levels.js'), '// Generated by tools/classic-pick.js — do not edit.\nwindow.LEVELS = [\n' + levels.map(x => JSON.stringify(x.o)).join(',\n') + '\n];\n');
  fs.writeFileSync(path.join(ROOT, 'levels.json'), '[\n' + levels.map(({ o, g }) => JSON.stringify({ ...o, optimal: true, features: { len: g.len, switches: g.sw, effort: g.effort, rise: g.rise, states: g.states, random: g.random, D: +(g.D || 0).toFixed(2) } })).join(',\n') + '\n]\n');
  const report = levels.map(({ o, g }) => `${String(o.id).padStart(3)}  moves ${String(g.len).padStart(2)} (limit ${o.limit})  groups changes ${g.sw ?? '-'}  effort ${String(g.effort ?? '-').padStart(6)}  rise ${g.rise ?? '-'}  states ${g.states ?? '-'}  random ${g.random != null ? (100 * g.random).toFixed(1) + '%' : '-'}  D ${(g.D || 0).toFixed(1)}  ${[...pieces(g.level)].join(' ')}${o.tip ? '  [' + o.tip + ']' : ''}`);
  fs.writeFileSync(path.join(__dirname, 'classic-report.txt'), report.join('\n') + '\n');
  process.stdout.write(report.filter((_, i) => i < 5 || i % 10 === 9).join('\n') + '\n');
}
module.exports = { judge, SEGMENTS, Dof, pieces, fits, limitOf };
if (require.main === module) main();

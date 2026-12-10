#!/usr/bin/env node
'use strict';
// The tugboat campaign: 50 levels in five districts of ten, and five treasure levels, from the judged pools of
// tools/tug-beta.js (only entries with a judge's score are used). Every candidate is played again before it is taken.
//   1-4    the hand-made lessons (kept from the current tug-levels.js)
//   5-20   rope groups in open and narrow water
//   21-30  silt channels arrive (21 teaches them: the gentlest silt level, with its help card)
//   31-40  the great canal: lock chambers and pumps (31 teaches them)
//   41-50  everything together, the big basins
//   51-55  treasure: one harder than the finale for each district
// Inside a district the levels climb in score; the districts follow one curve from the 20th to the 99th percentile of
// what the night found, with a small breather at each district start and a peak at its finale. A slot nothing fits is
// filled by the level the current set has there, and the report says so.
//   node tools/tug-campaign.js [--out tug-levels.js] [--report path]
const fs = require('fs'), path = require('path'), vm = require('vm');
const T = require('../tug.js'), E = require('../engine.js');
const ROOT = path.join(__dirname, '..'), POOLS = path.join(__dirname, 'pools');
const ARGS = process.argv.slice(2), flag = (n, d) => { const i = ARGS.indexOf(n); return i >= 0 ? ARGS[i + 1] : d; };
const OUT = flag('--out', path.join(ROOT, 'tug-levels.js')), REPORT = flag('--report', null);

const DISTRICTS = [
  { from: 5, to: 10, templates: ['slip', 'quay', 'tow', 'knot'] },
  { from: 11, to: 20, templates: ['tow', 'knot', 'willows', 'channel', 'quay'] },
  { from: 21, to: 30, templates: ['shoals-tug', 'willows', 'channel', 'knot', 'dock', 'harbourmouth'], need: 'silt', min: 4, intro: 'silt' },
  { from: 31, to: 40, templates: ['panama-tug', 'shoals-tug', 'channel', 'harbourmouth', 'dock', 'basin'], need: 'lock', min: 4, intro: 'lock' },
  { from: 41, to: 50, templates: ['locks-silt-tug', 'panama-tug', 'basin', 'gulf', 'harbourmouth', 'dock', 'shoals-tug', 'channel', 'knot'], need: 'any', min: 6 },
];
const has = (lv, what) => { const g = lv.grid.join(''); return what === 'silt' ? g.includes('C') : what === 'lock' ? /[LHPQ]/.test(g) : what === 'any' ? /[CLHPQ]/.test(g) : true; };
const limitOf = len => len + Math.max(2, Math.ceil(len * .2));

// the current set: its lessons and the fallbacks
const load = f => { const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(f, 'utf8'), ctx); return ctx.window.TUG_LEVELS; };
const current = load(path.join(ROOT, 'tug-levels.js'));
const lessons = current.filter(l => /^tug\d$/.test(l.tip || '')).slice(0, 4);

// a candidate is taken only if it really plays: a rectangular board both engines accept, a solution that wins, the push count it claims
function playable(c) {
  try {
    const lv = c.level, w = lv.grid[0].length;
    if (lv.grid.some(r => r.length !== w)) return false;
    E.parse({ grid: lv.grid, blocks: [] });
    const L = T.parse(lv); let s = T.init(lv), pushes = 0;
    for (const ch of c.solution) { const r = T.step(L, s, 'URDL'.indexOf(ch)); if (!r) return false; if (r.pushed >= 0) pushes++; s = r.s; }
    return T.isWin(L, s) && pushes === c.m.len && lv.barges.every((b, i) => b.x !== b.tx || b.y !== b.ty);
  } catch (e) { return false; }
}
const sig = lv => lv.grid.join('/') + '|' + lv.barges.map(b => [b.x, b.y, b.g, b.tx, b.ty].join(',')).join(';');
const berthSig = c => c.template + '|' + c.level.barges.map(b => b.tx + ',' + b.ty).sort().join(';');

function main() {
  const all = [], seen = new Set();
  let files = 0, read = 0;
  for (const f of fs.readdirSync(POOLS)) {
    if (!/^tbeta-.*\.json$/.test(f)) continue;
    let d; try { d = JSON.parse(fs.readFileSync(path.join(POOLS, f), 'utf8')); } catch (e) { continue; } // a file being written when the night ended
    files++;
    for (const c of d.out || []) {
      read++;
      if (typeof c.score !== 'number' || !c.solution) continue; // only judged levels
      const k = sig(c.level); if (seen.has(k)) continue; seen.add(k);
      all.push(c);
    }
  }
  const log = [];
  log.push(`pools: ${files} files, ${read} entries, ${all.length} distinct judged candidates`);
  const scores = all.map(c => c.score).sort((a, b) => a - b), pct = p => scores.length ? scores[Math.min(scores.length - 1, Math.floor(p * scores.length))] : 0;
  const lo = pct(.2), hi = pct(.99);
  const WAVE = [-1.2, -.6, -.3, 0, .2, .4, .2, .5, .8, 1.4]; // breather at the district start, peak at the finale
  const target = n => lo + (hi - lo) * Math.pow((n - 5) / 45, .85) + WAVE[(n - 1) % 10];
  log.push(`score curve ${lo} -> ${hi} (20th and 99th percentile)`);
  const used = new Set(), usedBerths = new Set(), out = new Array(56).fill(null), notes = [];
  lessons.forEach((l, i) => { out[i + 1] = { lesson: true, l }; });
  const ok = c => !used.has(sig(c.level)) && !usedBerths.has(berthSig(c));
  const take = c => { used.add(sig(c.level)); usedBerths.add(berthSig(c)); };
  const checked = new Map(); const isPlayable = c => { const k = sig(c.level); if (!checked.has(k)) checked.set(k, playable(c)); return checked.get(k); };
  for (const D of DISTRICTS) {
    const pool = all.filter(c => D.templates.includes(c.template));
    const chosen = [];
    const perTemplate = new Map(), count = t => perTemplate.get(t) || 0;
    const pick = (cands, T0) => {
      const ranked = cands.filter(ok).map(c => [Math.abs(c.score - T0), c]).sort((a, b) => a[0] - b[0]);
      for (const [, c] of ranked) { if (count(c.template) >= 3) continue; if (!isPlayable(c)) continue; take(c); perTemplate.set(c.template, count(c.template) + 1); return c; }
      for (const [, c] of ranked) { if (!isPlayable(c)) continue; take(c); perTemplate.set(c.template, count(c.template) + 1); return c; } // the quota gives way before the slot is lost
      return null;
    };
    let start = D.from;
    if (D.intro) { // the gentlest level with the new piece, with its card
      const intro = pool.filter(c => has(c.level, D.intro)).sort((a, b) => a.score - b.score).find(c => ok(c) && isPlayable(c));
      if (intro) { take(intro); perTemplate.set(intro.template, 1); out[D.from] = { c: intro, tip: D.intro }; start++; }
      else notes.push(`level ${D.from}: no ${D.intro} level for the introduction`);
    }
    const slots = []; for (let n = start; n <= D.to; n++) slots.push(n);
    // first the levels that carry the district's piece, then the rest, each at its place on the curve
    const needSlots = D.need ? slots.filter((_, i) => i % Math.max(1, Math.floor(slots.length / (D.min || 1))) === 0).slice(0, D.min) : [];
    for (const n of slots) {
      const wantPiece = needSlots.includes(n);
      let c = pick(wantPiece ? pool.filter(x => has(x.level, D.need)) : pool, target(n));
      if (!c && wantPiece) c = pick(pool, target(n));
      if (!c) c = pick(all.filter(x => !DISTRICTS.slice(DISTRICTS.indexOf(D) + 1).some(L => L.templates.includes(x.template) && !D.templates.includes(x.template))), target(n));
      if (c) chosen.push(c); else notes.push(`level ${n}: nothing judged fits, the current level stays`);
    }
    chosen.sort((a, b) => a.score - b.score); // the district climbs
    let k = 0; for (const n of slots) if (k < chosen.length) out[n] = { c: chosen[k++] };
  }
  // treasure: one beyond each district's finale
  DISTRICTS.forEach((D, d) => {
    const fin = out[D.to] && out[D.to].c ? out[D.to].c.score : 0;
    const cands = all.filter(c => D.templates.includes(c.template) && ok(c) && c.score >= fin).sort((a, b) => a.score - b.score);
    const c = cands.find(isPlayable) || all.filter(ok).sort((a, b) => b.score - a.score).find(isPlayable);
    if (c) { take(c); out[51 + d] = { c, treasure: true }; } else notes.push(`treasure ${d + 1}: nothing left`);
  });
  // the levels, in the game's format
  const levels = [];
  for (let n = 1; n <= 55; n++) {
    const e = out[n];
    let o;
    if (e && e.lesson) o = { ...e.l };
    else if (e && e.c) {
      const c = e.c, lv = c.level;
      o = { grid: lv.grid, tug: lv.tug, barges: lv.barges, solution: c.solution, pushes: c.m.len, limit: limitOf(c.m.len) };
      if (e.tip) o.tip = e.tip;
      o.meta = { template: c.template, score: c.score, interaction: c.j.blocked ? 'needs each other' : +(1 - c.j.aloneShare).toFixed(2), dominance: c.j.dominance, runs: c.j.runs };
    } else { o = { ...(current[n - 1] || current[current.length - 1]) }; o.meta = { fallback: true }; }
    delete o.id; delete o.treasure; delete o.hard;
    o.id = n; if (n > 50) o.treasure = 1;
    levels.push(o);
  }
  for (let d = 0; d < 5; d++) { const block = levels.slice(d * 10 + 4 * (d === 0), d * 10 + 9).filter(l => l.meta && !l.meta.fallback && !l.tip).sort((a, b) => b.meta.score - a.meta.score); if (block[0]) block[0].hard = 1; }
  // the game reads tug-levels.js; the measures stay in the report, not in the file the players load
  const game = levels.map(l => { const { meta, ...rest } = l; return rest; });
  for (const l of game) { // last check of every level that goes into the game
    const L = T.parse(l); let s = T.init(l);
    for (const ch of l.solution) { const r = T.step(L, s, 'URDL'.indexOf(ch)); if (!r) throw new Error(`level ${l.id}: its solution does not play`); s = r.s; }
    if (!T.isWin(L, s)) throw new Error(`level ${l.id}: its solution does not win`);
    if (!(l.limit >= l.pushes)) throw new Error(`level ${l.id}: limit below the pushes`);
  }
  fs.writeFileSync(OUT, '// Generated by tools/tug-campaign.js from the judged pools of tools/tug-beta.js — do not edit.\nwindow.TUG_LEVELS = [\n' + game.map(o => JSON.stringify(o)).join(',\n') + '\n];\n');
  const rows = levels.map(l => `| ${l.id} | ${l.meta ? (l.meta.fallback ? 'kept from the old set' : l.meta.template) : 'lesson'} | ${l.grid[0].length}x${l.grid.length} | ${l.barges.length} | ${l.pushes} | ${l.meta && l.meta.score !== undefined ? l.meta.score : '-'} | ${l.meta && l.meta.interaction !== undefined ? l.meta.interaction : '-'} | ${l.meta && l.meta.dominance !== undefined ? l.meta.dominance : '-'} | ${l.tip || (l.hard ? 'storm' : l.treasure ? 'treasure' : '')} |`);
  const report = [...log, ...(notes.length ? ['', 'Notes:', ...notes.map(n => '- ' + n)] : []), '',
    '| level | template | board | barges | pushes | score | interaction | busiest group | |', '|---|---|---|---|---|---|---|---|---|', ...rows].join('\n');
  if (REPORT) fs.writeFileSync(REPORT, report + '\n');
  console.log(report);
  return { levels, notes, log };
}
if (require.main === module) main();
module.exports = { main };

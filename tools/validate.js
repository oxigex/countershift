#!/usr/bin/env node
'use strict';
// Independent validation of levels.json against the real engine. Writes validation_report.json + report.js.
// Exit code 1 if any level has an error.
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js'), P = require('./progression.js'), CP = require('./classic-pick.js');
const CH = 10; // levels per district
const asked = id => id < 5 ? id * 3 : 13 + (id - 5) * .39;

const ROOT = path.join(__dirname, '..');
const levels = JSON.parse(fs.readFileSync(path.join(ROOT, 'levels.json'), 'utf8'));
const seed = 'tools/elite-pick.js';

function structural(lv) {
  const errs = [];
  const h = lv.grid.length, w = lv.grid[0].length;
  if (lv.grid.some(r => r.length !== w)) errs.push('grid not rectangular');
  if (lv.grid.some(r => /[^.#RSGK^>v<B*OC1LHPQ]/.test(r))) errs.push('unknown tile');
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? lv.grid[y][x] : null);
  const starts = new Set(), targets = new Set();
  lv.blocks.forEach((b, i) => {
    if (!'URDL'.includes(b.d) || b.d.length !== 1) errs.push(`block ${i}: bad direction`);
    const c = at(b.x, b.y);
    if (c === null || c === '#' || c === '*' || c === 'O' || c === 'C' || c === 'P' || c === 'Q') errs.push(`block ${i}: start not on floor`);
    if (starts.has(b.y * w + b.x)) errs.push(`block ${i}: overlapping start`);
    starts.add(b.y * w + b.x);
    const D = 'URDL'.indexOf(b.d), bx = [0, 1, 0, -1][D], by = [-1, 0, 1, 0][D];
    if (b.l === 2) {
      const sx = b.x - bx, sy = b.y - by, sc = at(sx, sy);
      if (sc === null || sc === '#') errs.push(`block ${i}: stern not on floor`);
      if (starts.has(sy * w + sx)) errs.push(`block ${i}: overlapping stern`);
      starts.add(sy * w + sx);
    }
    if (b.f || b.sh) { if (b.g !== i) errs.push(`ferry ${i}: must be its own group`); return; }
    const t = at(b.tx, b.ty);
    if (t === null || t === '#' || t === 'C' || t === 'P' || t === 'Q') errs.push(`block ${i}: target not on floor`);
    if (targets.has(b.ty * w + b.tx)) errs.push(`block ${i}: shared target`);
    targets.add(b.ty * w + b.tx);
    if (b.l === 2) {
      const sx = b.tx - bx, sy = b.ty - by, sc = at(sx, sy);
      if (sc === null || sc === '#') errs.push(`block ${i}: berth of the stern not on floor`);
      if (targets.has(sy * w + sx)) errs.push(`block ${i}: shared berth`);
      targets.add(sy * w + sx);
    }
    if (b.g > i || lv.blocks[b.g].g !== b.g) errs.push(`block ${i}: group label not canonical`);
  });
  return errs;
}

// A grand harbour (tools/grand.js) is chambers walled off from each other: each is cut out, solved and
// proved on its own, and the board's least number of moves is their sum.
function partLevel(lv, p) {
  const idx = []; const blocks = lv.blocks.filter((b, i) => { const inside = b.x >= p.x && b.x < p.x + p.w && b.y >= p.y && b.y < p.y + p.h; if (inside) idx.push(i); return inside; });
  const first = new Map();
  const sub = blocks.map((b, j) => { if (!first.has(b.g)) first.set(b.g, j); return { ...b, x: b.x - p.x, y: b.y - p.y, g: first.get(b.g), ...(b.tx !== undefined ? { tx: b.tx - p.x, ty: b.ty - p.y } : {}) }; });
  return { grid: lv.grid.slice(p.y, p.y + p.h).map(r => r.slice(p.x, p.x + p.w)), blocks: sub };
}
function partsCheck(lv, errs) {
  let sum = 0;
  const cover = lv.grid.map(r => [...r].map(() => false));
  for (const p of lv.parts) {
    for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) cover[y][x] = true;
    const sub = partLevel(lv, p);
    if (sub.blocks.length !== p.n) errs.push('chamber has the wrong number of boats');
    const L = E.parse(sub), r = E.solve(L, E.initState(L), 3000000);
    if (r.status !== 'solved') { errs.push('chamber not solvable / solver cap'); continue; }
    if (r.path.length !== p.len) errs.push(`chamber optimal ${r.path.length}, stored ${p.len}`);
    sum += r.path.length;
  }
  lv.grid.forEach((row, y) => [...row].forEach((c, x) => { if (!cover[y][x] && c !== '#') errs.push('open water between chambers'); }));
  if (sum !== lv.len) errs.push(`chambers add up to ${sum}, stored ${lv.len}`);
  return sum === lv.len;
}

function spearman(a, b) {
  const rank = v => { const idx = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]); const r = []; idx.forEach(([, i], k) => { r[i] = k; }); return r; };
  const ra = rank(a), rb = rank(b), n = a.length;
  let d2 = 0;
  for (let i = 0; i < n; i++) d2 += (ra[i] - rb[i]) ** 2;
  return 1 - 6 * d2 / (n * (n * n - 1));
}

const t0 = Date.now();
const rows = [], errors = [], warnings = [], sigs = new Map(), mech = {}, fams = {};
let solvable = 0, optimal = 0, timeouts = 0, dups = 0;

levels.forEach((lv, k) => {
  const id = lv.id, errs = [];
  if (id !== k + 1) errs.push('ids not sequential');
  errs.push(...structural(lv));
  let row = { id, target: asked(id), len: lv.len };
  if (!errs.length) {
    const L = E.parse(lv), s0 = E.initState(L);
    if (E.isWin(L, s0)) errs.push('instant win');
    // 1. replay the stored witness with the real rules
    let s = s0, ok = true;
    for (const m of lv.solution) {
      const [r, sg] = E.parseMove(m);
      const res = s[2 * L.n + r] === r ? E.step(L, s, r, sg) : null;
      if (!res) { ok = false; errs.push(`witness move ${m} invalid`); break; }
      s = res.s;
    }
    if (ok && !E.isWin(L, s)) { ok = false; errs.push('witness does not win'); }
    if (ok) solvable++;
    if (lv.solution.length !== lv.len) errs.push('stored len differs from witness');
    // 2. independent BFS: prove optimal length
    const res = lv.parts ? (partsCheck(lv, errs) ? { status: 'solved', path: lv.solution } : { status: 'cap' }) : E.solve(L, s0, 3000000);
    if (res.status === 'cap') { timeouts++; row.optimal = 'unknown (solver cap)'; }
    else if (res.status === 'unsolvable') errs.push('BFS says unsolvable');
    else if (res.path.length !== lv.len) errs.push(`optimal is ${res.path.length}, stored ${lv.len}`);
    else { optimal++; row.optimal = true; }
    // 3. difficulty features from the full graph
    const G = lv.parts ? null : A.explore(L, s0, 500000);
    if (!G) { if (!lv.parts) timeouts++; row.actual = null; }
    else {
      const an = A.analyze(L, G);
      row.difficulty = CP.Dof(an.len, an.features.switches, an.features.effort, an.features.rise);
      const prev = rows[k-1];
      try {
        P.checkStep(prev && {...levels[k-1], difficulty:prev.difficulty}, {...lv, difficulty:row.difficulty});
      } catch (err) { errs.push(err.message); }
      row.actual = an.raw; row.mind = an.mind; row.family = an.family; row.mechanics = an.mechanics; row.features = an.features;
      an.mechanics.forEach(m => { mech[m] = (mech[m] || 0) + 1; });
      fams[an.family] = (fams[an.family] || 0) + 1;
      if (id > 2 && !an.movedAll) errs.push('a block never needs to move');
    }
    // 4. every special tile must matter
    const tp = lv.parts ? [] : A.tileProblems(lv, lv.len, 300000);
    if (tp.length) errs.push(...tp);
    // 5. duplicates (incl. rotations / mirrors)
    const sig = A.signature(lv);
    if (sigs.has(sig)) { dups++; errs.push(`duplicate of level ${sigs.get(sig)}`); } else sigs.set(sig, id);

  }
  if (errs.length) errors.push({ id, errors: errs });
  rows.push(row);
});

// Difficulty agreement. Raw scores use fixed caps sized for the full 1000-level campaign, so their
// absolute values are not on the target scale; "calibrated" maps actual ranks onto the target distribution.
const valid = rows.filter(r => r.actual != null);
const sortedT = valid.map(r => r.target).sort((a, b) => a - b);
const order = valid.map((r, i) => [r.actual, i]).sort((a, b) => a[0] - b[0]);
order.forEach(([, i], k) => { valid[i].calibrated = sortedT[k]; valid[i].diff = +(sortedT[k] - valid[i].target).toFixed(1); });
const absDiff = valid.map(r => Math.abs(r.diff));

// Wave check: mean residual (actual minus centred 10-level mean) by position within 10-level cycles, levels 31+.
const cyc = Array.from({ length: 10 }, () => []);
for (let i = 30; i + 10 <= rows.length; i += 10) {
  const blk = rows.slice(i, i + 10);
  if (blk.some(r => r.actual == null)) continue;
  const m = blk.reduce((s, r) => s + r.actual, 0) / 10;
  blk.forEach((r, k) => cyc[k].push(r.actual - m));
}
const cycleMeasured = cyc.map(v => (v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : null));

const chapters = [];
for (let c = 0; c * CH < rows.length; c++) {
  const blk = rows.slice(c * CH, c * CH + CH);
  chapters.push({ chapter: c + 1, levels: `${c * CH + 1}-${c * CH + blk.length}`,
    avgSwitches: +(blk.reduce((s, r) => s + (r.features ? r.features.switches : 0), 0) / blk.length).toFixed(1),
    avgOptimalLength: +(blk.reduce((s, r) => s + r.len, 0) / blk.length).toFixed(2),
    avgActualDifficulty: +(blk.reduce((s, r) => s + (r.actual || 0), 0) / blk.length).toFixed(1),
    avgMind: +(blk.reduce((s, r) => s + (r.mind || 0), 0) / blk.length).toFixed(1),
    medianEffort: (a => a[a.length >> 1])(blk.map(r => (r.features ? r.features.effort : 0)).sort((x, y) => x - y)),
    greedySolvable: blk.filter(r => r.features && r.features.greedySolves).length,
    avgRandomSolve40: +(blk.reduce((s, r) => s + (r.features ? r.features.randomSolve40 : 0), 0) / blk.length).toFixed(3) });
}

const spikes = [];
for (let i = 1; i < Math.min(30, rows.length); i++) {
  const d = rows[i].actual - rows[i - 1].actual;
  if (d > 15) spikes.push({ id: rows[i].id, jump: +d.toFixed(1) });
}

const report = {
  generatedAt: new Date().toISOString(), generationSeed: seed, validationSeconds: (Date.now() - t0) / 1000,
  totalLevels: levels.length, campaignTarget: levels.length,
  verifiedSolvable: solvable, provenOptimal: optimal, duplicates: dups, solverTimeouts: timeouts,
  levelsWithErrors: errors.length, errors, warnings,
  difficulty: {
    note: 'actual = solver-derived proxy (0-100, weights are assumptions). Not human-measured.',
    spearmanTargetVsActual: +spearman(valid.map(r => r.target), valid.map(r => r.actual)).toFixed(3),
    meanAbsCalibratedDiff: +(absDiff.reduce((a, b) => a + b, 0) / absDiff.length).toFixed(2),
    cycleTargetShape: 'nondecreasing',
    cycleMeasuredResidual: cycleMeasured,
    onboardingSpikesOver15: spikes,
    mindNote: 'mind = how much thinking a level asks for (search effort of a thoughtful player, forced steps back, tempting wrong moves, length); see tools/analyze.js',
    spearmanTargetVsMind: +spearman(valid.map(r => r.target), valid.map(r => r.mind)).toFixed(3),
    chapterDips: chapters.slice(1).filter((c, i) => c.avgMind < chapters[i].avgMind - 2).map(c => c.levels),
  },
  chapters, mechanicsDistribution: mech, familyDistribution: fams,
  playtesting: 'not performed', completionRates: 'design targets only, no player data',
  levels: rows,
};
fs.writeFileSync(path.join(ROOT, 'validation_report.json'), JSON.stringify(report, null, 1));
fs.writeFileSync(path.join(ROOT, 'report.js'), '// Generated by tools/validate.js\nwindow.REPORT = ' + JSON.stringify(report) + ';\n');
console.log(`levels ${levels.length} | solvable ${solvable} | proven optimal ${optimal} | duplicates ${dups} | timeouts ${timeouts} | errors ${errors.length} | warnings ${warnings.length}`);
console.log(`spearman ${report.difficulty.spearmanTargetVsActual} | mean |calibrated diff| ${report.difficulty.meanAbsCalibratedDiff}`);
console.log('cycle residual', JSON.stringify(cycleMeasured));
console.log(`spearman target vs mind ${report.difficulty.spearmanTargetVsMind} | chapter dips ${JSON.stringify(report.difficulty.chapterDips)}`);
console.log('district moves/group changes', chapters.map(c => `${c.levels}:${c.avgOptimalLength}/${c.avgSwitches}`).join('  '));
for (let i = 0; i < rows.length; i += 10) {
  const b = rows.slice(i, i + 10).filter(r => r.features);
  console.log(`levels ${i + 1}-${i + b.length}: len ${(b.reduce((s, r) => s + r.len, 0) / b.length).toFixed(1)} | greedy solves ${b.filter(r => r.features.greedySolves).length}/${b.length} | random-in-40 ${(100 * b.reduce((s, r) => s + r.features.randomSolve40, 0) / b.length).toFixed(0)}%`);
}
if (errors.length || timeouts) { console.log(JSON.stringify(errors.slice(0, 10), null, 1)); process.exit(1); }

// Validate the actual browser payloads as well as the classic analysis file.
const browser = {window:{}};
for (const file of ['levels.js','tug-levels.js'])
  require('vm').runInNewContext(fs.readFileSync(path.join(ROOT,file),'utf8'),browser);
const classic = levels.map(({optimal,features,...board}) => board);
if(JSON.stringify(browser.window.LEVELS)!==JSON.stringify(classic)) throw Error('Classic payload mismatch');
const tug = browser.window.TUG_LEVELS;
if(tug.length!==55 || classic.length!==55) throw Error('Expected two campaigns of 55 levels');
// Tugboat levels: every solution is played with tug.js and must win with the pushes it claims; those pushes must be the
// fewest (breadth first; a level too big for the search is reported, not failed); the limit is never below them.
const TG = require('../tug.js');
let tugUnproved = 0;
tug.forEach((l, i) => {
  if (l.id !== i + 1) throw Error('Invalid tug level ' + l.id + ': ids not in order');
  const L = TG.parse(l); let st = TG.init(l), pushes = 0;
  for (const c of l.solution) { const r = TG.step(L, st, 'URDL'.indexOf(c)); if (!r) throw Error('Invalid tug level ' + l.id + ': its solution makes an illegal move'); if (r.pushed >= 0) pushes++; st = r.s; }
  if (!TG.isWin(L, st)) throw Error('Invalid tug level ' + l.id + ': its solution does not win');
  if (pushes !== l.pushes) throw Error('Invalid tug level ' + l.id + ': ' + pushes + ' pushes played, ' + l.pushes + ' stored');
  if (l.limit < l.pushes) throw Error('Invalid tug level ' + l.id + ': limit below the pushes');
  const best = TG.solve(L, TG.init(l), 3000000);
  if (best.status === 'solved' && best.path.length !== l.pushes) throw Error('Invalid tug level ' + l.id + ': ' + best.path.length + ' pushes are enough, ' + l.pushes + ' stored');
  if (best.status !== 'solved') tugUnproved++;
});
console.log(`Verified both shipped campaigns: every tug solution wins${tugUnproved ? `, ${tugUnproved} too big to prove optimal` : ', all tug push counts proved optimal'}.`);

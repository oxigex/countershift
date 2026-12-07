#!/usr/bin/env node
'use strict';
// Independent validation of levels.json against the real engine. Writes validation_report.json + report.js.
// Exit code 1 if any level has an error.
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js'), K = require('./campaign.js');
const CH = 20; // levels per district
const asked = id => (id <= 30 ? 3 * id / 2 : K.target(id).len + 2 * K.target(id).sw); // length + 2 × group changes

const ROOT = path.join(__dirname, '..');
const levels = JSON.parse(fs.readFileSync(path.join(ROOT, 'levels.json'), 'utf8'));
let seed = null;
seed = 'evolution (tools/campaign.js)';

function structural(lv) {
  const errs = [];
  const h = lv.grid.length, w = lv.grid[0].length;
  if (lv.grid.some(r => r.length !== w)) errs.push('grid not rectangular');
  if (lv.grid.some(r => /[^.#RSGK^>v<B*O]/.test(r))) errs.push('unknown tile');
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? lv.grid[y][x] : null);
  const starts = new Set(), targets = new Set();
  lv.blocks.forEach((b, i) => {
    if (!'URDL'.includes(b.d) || b.d.length !== 1) errs.push(`block ${i}: bad direction`);
    const c = at(b.x, b.y);
    if (c === null || c === '#' || c === '*' || c === 'O') errs.push(`block ${i}: start not on floor`);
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
    if (t === null || t === '#') errs.push(`block ${i}: target not on floor`);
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
    const res = E.solve(L, s0, 3000000);
    if (res.status === 'cap') { timeouts++; row.optimal = 'unknown (solver cap)'; }
    else if (res.status === 'unsolvable') errs.push('BFS says unsolvable');
    else if (res.path.length !== lv.len) errs.push(`optimal is ${res.path.length}, stored ${lv.len}`);
    else { optimal++; row.optimal = true; }
    // 3. difficulty features from the full graph
    const G = A.explore(L, s0, 500000);
    if (!G) { timeouts++; row.actual = null; }
    else {
      const an = A.analyze(L, G);
      row.actual = an.raw; row.mind = an.mind; row.family = an.family; row.mechanics = an.mechanics; row.features = an.features;
      an.mechanics.forEach(m => { mech[m] = (mech[m] || 0) + 1; });
      fams[an.family] = (fams[an.family] || 0) + 1;
      if (id > 2 && !an.movedAll) errs.push('a block never needs to move');
    }
    // 4. every special tile must matter
    const tp = A.tileProblems(lv, lv.len, 300000);
    if (tp.length) errs.push(...tp);
    // 5. duplicates (incl. rotations / mirrors)
    const sig = A.signature(lv);
    if (sigs.has(sig)) { dups++; errs.push(`duplicate of level ${sigs.get(sig)}`); } else sigs.set(sig, id);
    if (id > 30 && !lv.tip && Math.abs(lv.len - K.target(id).len) > 8) warnings.push(`level ${id}: ${lv.len} moves, ${K.target(id).len} were asked`);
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
  totalLevels: levels.length, campaignTarget: 1000,
  verifiedSolvable: solvable, provenOptimal: optimal, duplicates: dups, solverTimeouts: timeouts,
  levelsWithErrors: errors.length, errors, warnings,
  difficulty: {
    note: 'actual = solver-derived proxy (0-100, weights are assumptions). Not human-measured.',
    spearmanTargetVsActual: +spearman(valid.map(r => r.target), valid.map(r => r.actual)).toFixed(3),
    meanAbsCalibratedDiff: +(absDiff.reduce((a, b) => a + b, 0) / absDiff.length).toFixed(2),
    cycleTargetShape: [-3, -1, 1, 4, 6, -4, -2, 3, 6, 10],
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
if (errors.length) { console.log(JSON.stringify(errors.slice(0, 10), null, 1)); process.exit(1); }

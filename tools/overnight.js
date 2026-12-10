#!/usr/bin/env node
'use strict';
// The night shift: hours of tugboat level generation with no one watching, then the campaign, the checks, the
// commit, the push, a report, and (if asked) the computer is shut down. Everything that can go wrong is planned for:
//   - a worker that crashes or hangs is killed and replaced; no job runs past the end of the night
//   - the pools are capped (best levels only per file) and the whole pool folder is watched against the disk
//   - the game's files are only replaced after the new set has been played through and every test passes;
//     otherwise the old tug-levels.js stays, and the report says why
//   - the live game (main, oxigex.github.io/countershift/) is not touched: the work goes to its own branch, and a
//     playable copy goes to /next/ on the site (a new folder; nothing that exists is changed)
//   - every step writes to tools/pools/overnight.log; the morning report is OVERNIGHT-REPORT.md
//   node tools/overnight.js [--hours 5] [--workers 8] [--slice 25] [--push] [--preview] [--shutdown] [--dry]
const fs = require('fs'), path = require('path'), os = require('os'), { spawn, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), POOLS = path.join(__dirname, 'pools'), TPL = require('./tug-templates.js');
const ARGS = process.argv.slice(2), flag = (n, d) => { const i = ARGS.indexOf(n); return i >= 0 ? ARGS[i + 1] : d; }, on = n => ARGS.includes(n);
const HOURS = +flag('--hours', 5), WORKERS = +flag('--workers', 7), SLICE = +flag('--slice', 25), DRY = on('--dry');
const PUSH = on('--push') && !DRY, PREVIEW = on('--preview') && !DRY, SHUTDOWN = on('--shutdown') && !DRY;
const DISK_CAP = +flag('--disk-gb', 1.5) * 1024 ** 3;
const LOG = path.join(POOLS, 'overnight.log'), REPORT = path.join(ROOT, 'OVERNIGHT-REPORT.md');
const BRANCH = flag('--branch', 'sokoban-' + (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date())); // local date
const REPO = 'https://github.com/oxigex/countershift';
fs.mkdirSync(POOLS, { recursive: true });
const t0 = Date.now(), stamp = () => { const d = new Date(), z = v => String(v).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; }; // local time
const log = (...a) => { const line = `[${stamp()}] ${a.join(' ')}`; fs.appendFileSync(LOG, line + '\n'); console.log(line); };
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, ...opts }); // git never waits for a password
const trySh = (cmd, args, opts) => { try { return { ok: true, out: sh(cmd, args, opts) }; } catch (e) { return { ok: false, out: String(e.stdout || '') + String(e.stderr || '') + e.message }; } };
const poolBytes = () => fs.readdirSync(POOLS).reduce((s, f) => { try { return s + fs.statSync(path.join(POOLS, f)).size; } catch (e) { return s; } }, 0);

// how much of the night each basin gets: the pieces and the big basins make the later districts and are slow
const WEIGHT = { slip: .3, quay: .6, tow: 1, knot: 1, willows: 1, channel: 1, 'shoals-tug': 2, 'panama-tug': 1.5, 'locks-silt-tug': 3, harbourmouth: 1.5, dock: 1.5, basin: 2, gulf: 2 };
const JOB = { cap: 60000, mcap: 600000, picks: 8, dive: 40, keep: 1500 };

function generate() {
  return new Promise(resolve => {
    const end = t0 + HOURS * 3600e3, used = new Map(), running = new Set();
    let finished = false; const finish = v => { if (!finished) { finished = true; resolve(v); } };
    setTimeout(() => { if (finished) return; log('the night ran over; stopping the workers that are left'); stopped = true; for (const p of procs) p.kill('SIGKILL'); finish({ jobs, crashed }); }, (end - Date.now()) + 20 * 60000); // a last guard
    const procs = new Set();
    let seed = 1000 + Math.floor(Math.random() * 1000), jobs = 0, crashed = 0, stopped = false;
    const nextTemplate = () => { // the basin furthest behind its share of the night
      let best = null, bestV = Infinity;
      for (const t of TPL) { if (running.has(t.id) && TPL.length > WORKERS) continue; const v = (used.get(t.id) || 0) / (WEIGHT[t.id] || 1); if (v < bestV) { bestV = v; best = t.id; } }
      return best;
    };
    const launch = () => {
      if (stopped) return;
      const left = (end - Date.now()) / 60000;
      if (left < 2) return; // no job starts that could not finish
      if (poolBytes() > DISK_CAP) { if (!stopped) log('pool folder reached the disk cap; no new jobs'); stopped = true; return; }
      const id = nextTemplate(); if (!id) return;
      const minutes = Math.max(1.5, Math.min(SLICE, left - .5)), mySeed = seed++;
      used.set(id, (used.get(id) || 0) + minutes); running.add(id); jobs++;
      const args = [path.join(__dirname, 'tug-beta.js'), '--template', id, '--seed', String(mySeed), '--minutes', String(minutes),
        '--cap', String(JOB.cap), '--mcap', String(JOB.mcap), '--picks', String(JOB.picks), '--dive', String(JOB.dive), '--keep', String(JOB.keep)];
      const p = spawn(process.execPath, ['--max-old-space-size=1400', ...args], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
      procs.add(p);
      let out = '';
      p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
      const guard = setTimeout(() => { log(`job ${id} seed ${mySeed} ran over its time; killed`); p.kill('SIGKILL'); }, (minutes + 12) * 60000);
      p.on('exit', code => {
        clearTimeout(guard); running.delete(id); procs.delete(p);
        if (code) { crashed++; log(`job ${id} seed ${mySeed} ended with code ${code}: ${out.trim().split('\n').slice(-2).join(' | ')}`); }
        else log(`job ${id} seed ${mySeed}: ${out.trim().split('\n').pop()}`);
        launch();
        if (!running.size && (Date.now() > end - 2 * 60000 || stopped)) { log(`generation done: ${jobs} jobs, ${crashed} crashed, pools ${(poolBytes() / 1048576).toFixed(0)} MB`); finish({ jobs, crashed }); }
      });
    };
    log(`night starts: ${HOURS} h of generation, ${WORKERS} workers, ${SLICE}-minute jobs, until ${new Date(end).toLocaleTimeString()}`);
    for (let k = 0; k < WORKERS; k++) launch();
    if (!running.size) finish({ jobs: 0, crashed: 0 });
  });
}

function poolStats() {
  const by = new Map();
  for (const f of fs.readdirSync(POOLS)) {
    if (!/^tbeta-.*\.json$/.test(f)) continue;
    let d; try { d = JSON.parse(fs.readFileSync(path.join(POOLS, f), 'utf8')); } catch (e) { continue; }
    if (!(d.out || []).some(c => typeof c.score === 'number')) continue; // files from before the judge
    const s = by.get(d.template) || { files: 0, goals: 0, measured: 0, kept: 0, judged: {}, best: 0, longest: 0 };
    s.files++; s.goals += d.stats.goals || 0; s.measured += d.stats.measured || 0; s.kept += (d.out || []).length;
    for (const [k, v] of Object.entries(d.stats.judged || {})) s.judged[k] = (s.judged[k] || 0) + v;
    for (const c of d.out || []) { s.best = Math.max(s.best, c.score || 0); s.longest = Math.max(s.longest, c.m.len); }
    by.set(d.template, s);
  }
  return by;
}

function runtimeFiles() { // what the game needs, read from index.html, plus the worker, the offline copy and three.js
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), files = new Set(['index.html', 'hintworker.js', 'sw.js', 'privacy.html', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png', 'vendor/three/three.module.js', 'vendor/three/three.core.js', 'vendor/three/LICENSE', '.nojekyll']);
  for (const m of html.matchAll(/(?:src|href)="([^"?#:]+)[^"]*"/g)) files.add(m[1]);
  return [...files].filter(f => fs.existsSync(path.join(ROOT, f)));
}

async function main() {
  const report = [], ok = { build: false, tests: false, branch: false, preview: false };
  report.push('# Overnight report', '', `Started ${new Date(t0).toLocaleString()}.`, '');
  // 1. the night of generation
  const gen = await generate();
  // 2. the campaign, into a side file first
  const before = path.join(__dirname, 'tug-levels.before-overnight.js'), fresh = path.join(POOLS, 'tug-levels.new.js'), camp = path.join(POOLS, 'campaign.md');
  if (!fs.existsSync(before)) fs.copyFileSync(path.join(ROOT, 'tug-levels.js'), before);
  const b = trySh(process.execPath, [path.join(__dirname, 'tug-campaign.js'), '--out', fresh, '--report', camp], { timeout: 3 * 3600e3 });
  log('campaign build', b.ok ? 'ok' : 'FAILED: ' + b.out.slice(-600));
  ok.build = b.ok && fs.existsSync(fresh);
  // 3. the tests, with the new set in place; the old one comes back if anything fails
  if (ok.build) {
    if (!DRY) fs.copyFileSync(fresh, path.join(ROOT, 'tug-levels.js'));
    const html = path.join(ROOT, 'index.html'); // a new address for the new set, so phones fetch it
    if (!DRY) fs.writeFileSync(html, fs.readFileSync(html, 'utf8').replace(/tug-levels\.js\?v=\d+/, 'tug-levels.js?v=' + (Date.now() % 1e6)));
    const tests = [['tools/test.js'], ['tools/test-tug2.js'], ['tools/validate.js']].map(a => [a[0], trySh(process.execPath, a, { timeout: 2 * 3600e3 })]);
    ok.tests = tests.every(([, r]) => r.ok);
    for (const [n, r] of tests) log('test', n, r.ok ? 'passed' : 'FAILED: ' + r.out.slice(-400));
    if (!ok.tests && !DRY) { fs.copyFileSync(before, path.join(ROOT, 'tug-levels.js')); log('tests failed: the old tug-levels.js is back'); }
  }
  // 4. the report
  const stats = poolStats();
  report.push(`Generation: ${gen.jobs} jobs (${gen.crashed} ended badly), pools ${(poolBytes() / 1048576).toFixed(0)} MB.`, '',
    '| basin | jobs | goals tried | measured | kept (judged) | best score | longest | why the others were turned away |', '|---|---|---|---|---|---|---|---|');
  for (const [t, s] of [...stats].sort()) report.push(`| ${t} | ${s.files} | ${s.goals} | ${s.measured} | ${s.kept} | ${s.best} | ${s.longest} | ${Object.entries(s.judged).map(([k, v]) => `${k}: ${v}`).join(', ')} |`);
  report.push('', `Campaign: ${ok.build ? 'built' : 'NOT built'}; tests: ${ok.tests ? 'all passed' : 'FAILED (the old levels stay)'}.`, '');
  if (fs.existsSync(camp)) report.push(fs.readFileSync(camp, 'utf8'));
  report.push('', '## How the levels were judged', '', 'A level is kept only if: the greedy player, the three-push look-ahead player and random pushing all fail; every barge must move;',
    'it has at least two rope groups; no group does more than 75% of the pushes; the groups solved alone add up to at most 80% of the',
    'pushes (or one of them cannot be done alone at all); bringing the groups home one after another, in any order, does not win within the',
    'push limit; and silt and water levels, where present, change the solution. The score (provisional, to be calibrated on real play) weighs',
    'interaction most, then length, conflicts, how often the pushes change group, pushes against the bound, traps, and few solutions.');
  // 5. git: the work on its own branch, a playable copy under /next/
  const links = { branch: `${REPO}/tree/${BRANCH}`, preview: 'https://oxigex.github.io/countershift/next/' };
  report.push('', '## Links', '', `- Branch: ${links.branch}`, `- Playable preview: ${links.preview} (the live game at /countershift/ is unchanged)`);
  fs.writeFileSync(DRY ? path.join(POOLS, 'OVERNIGHT-REPORT.dry.md') : REPORT, report.join('\n') + '\n');
  if (!DRY && ok.build && ok.tests) {
    const msg = 'Sokoban redesign: tugboat campaign from the night generator\n\nBackward generation (Bento, Pereira, Lelis 2019), a judge against decomposition and one-group levels, silt and water levels for the tug, a new tugboat campaign of 55 levels.\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n';
    const steps = [
      ['git', ['checkout', '-B', BRANCH]],
      ['git', ['add', '-A', '--', '.', ':(exclude).claude', ':(exclude)playtest.html', ':(exclude)playtest-levels.js', ':(exclude)playtest-tug-levels.js', ':(exclude)tools/tug-levels.before-overnight.js']],
      ['git', ['commit', '-m', msg]],
    ];
    let good = true;
    for (const [c, a] of steps) { const r = trySh(c, a); log(c, a.slice(0, 2).join(' '), r.ok ? 'ok' : 'FAILED: ' + r.out.slice(-300)); if (!r.ok) { good = false; break; } }
    if (good && PUSH) { const r = trySh('git', ['push', '-u', 'origin', BRANCH], { timeout: 600e3 }); ok.branch = r.ok; log('push branch', r.ok ? 'ok' : 'FAILED: ' + r.out.slice(-300)); }
    if (good && PREVIEW) { // a worktree of main beside the work, so the working folder is not switched
      const wt = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-main-'));
      fs.rmdirSync(wt);
      let r = trySh('git', ['worktree', 'add', wt, 'main']);
      if (r.ok) {
        const dst = path.join(wt, 'next'); fs.rmSync(dst, { recursive: true, force: true });
        for (const f of runtimeFiles()) { const to = path.join(dst, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), to); }
        r = trySh('git', ['add', 'next'], { cwd: wt });
        if (r.ok) r = trySh('git', ['commit', '-m', `A playable preview of the Sokoban redesign at /next/ (branch ${BRANCH}); the live game is unchanged\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n`], { cwd: wt });
        if (r.ok && PUSH) r = trySh('git', ['push', 'origin', 'main'], { cwd: wt, timeout: 600e3 });
        ok.preview = r.ok;
        log('preview', r.ok ? 'ok' : 'FAILED: ' + r.out.slice(-300));
        trySh('git', ['worktree', 'remove', '--force', wt]);
      } else log('preview worktree FAILED: ' + r.out.slice(-300));
    }
  }
  log(`night ends: build ${ok.build}, tests ${ok.tests}, branch pushed ${ok.branch}, preview pushed ${ok.preview}; ${Math.round((Date.now() - t0) / 60000)} minutes`);
  if (!DRY) fs.appendFileSync(REPORT, `\nPushed: branch ${ok.branch ? 'yes' : 'no'}, preview ${ok.preview ? 'yes' : 'no'} (see tools/pools/overnight.log).\n`);
  // 6. the computer goes to sleep for good
  if (SHUTDOWN) {
    log('shutting the computer down in one minute');
    await new Promise(r => setTimeout(r, 60000));
    const r = trySh('osascript', ['-e', 'tell application "System Events" to shut down']);
    if (!r.ok) { log('shut down refused (' + r.out.slice(-200) + '); going to sleep instead'); trySh('pmset', ['sleepnow']); }
  }
}
main().catch(e => { log('the night failed: ' + (e.stack || e)); process.exit(1); });

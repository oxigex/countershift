#!/usr/bin/env node
'use strict';
// Runs tools/beta-gen.js for every template at once (one process each) and prints what each found.
//   node tools/beta-run.js [--minutes 3] [--seed 1] [--cap 60000] [--only id,id]
const { spawn } = require('child_process'), path = require('path');
const TPL = require('./templates.js');
const ARGS = process.argv.slice(2), flag = (n, d) => { const i = ARGS.indexOf(n); return i >= 0 ? ARGS[i + 1] : d; };
const minutes = flag('--minutes', 3), seed = flag('--seed', 1), cap = flag('--cap', 60000), only = flag('--only', '');
const list = TPL.filter(t => !only || only.split(',').includes(t.id));
let running = 0;
for (const t of list) {
  running++;
  const p = spawn(process.execPath, [path.join(__dirname, 'beta-gen.js'), '--template', t.id, '--seed', seed, '--minutes', minutes, '--cap', cap], { stdio: ['ignore', 'pipe', 'inherit'] });
  p.stdout.on('data', d => process.stdout.write(d));
  p.on('exit', () => { if (!--running) console.log('all done'); });
}

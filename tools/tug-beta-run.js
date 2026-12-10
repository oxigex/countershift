#!/usr/bin/env node
'use strict';
// All tugboat templates at once: node tools/tug-beta-run.js [--minutes 3] [--seed 1] [--cap 60000]
const { spawn } = require('child_process'), path = require('path'), TPL = require('./tug-templates.js');
const A = process.argv.slice(2), f = (n, d) => { const i = A.indexOf(n); return i >= 0 ? A[i + 1] : d; };
let running = 0;
for (const t of TPL) {
  running++;
  const p = spawn(process.execPath, [path.join(__dirname, 'tug-beta.js'), '--template', t.id, '--seed', f('--seed', 1), '--minutes', f('--minutes', 3), '--cap', f('--cap', 60000), '--mcap', f('--mcap', 900000), '--picks', f('--picks', 10)], { stdio: ['ignore', 'pipe', 'inherit'] });
  p.stdout.on('data', d => process.stdout.write(d));
  p.on('exit', () => { if (!--running) console.log('all done'); });
}

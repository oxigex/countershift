#!/usr/bin/env node
'use strict';
// Builds the package to upload to CrazyGames: node tools/build-portal.js
// → dist/crazygames/ (index.html at its root) and dist/countershift-crazygames.zip.
// Only what the game needs goes in: no test pages, tools or level analysis, no service worker; the page
// loads the CrazyGames SDK and is marked as a portal build (see platform.js).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist'), OUT = path.join(DIST, 'crazygames');
const SDK = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const must = (re, to) => { if (!re.test(html)) throw new Error('index.html: expected ' + re); html = html.replace(re, to); };
must(/<link rel="manifest"[^>]*>\n/, '');
must(/<link rel="apple-touch-icon"[^>]*>\n/, '');
must(/<script src="platform\.js/, `<script src="${SDK}"></script>\n<script>window.CS_PORTAL = true;</script>\n<script src="platform.js`);
fs.writeFileSync(path.join(OUT, 'index.html'), html);

// every local file the page (and the scripts it loads) refers to
const files = new Set(['hintworker.js', 'icon.svg', 'vendor/three/three.module.js', 'vendor/three/three.core.js', 'vendor/three/LICENSE']);
for (const m of html.matchAll(/(?:src|href)="(?!https?:|data:|#)([^"?]+)(?:\?[^"]*)?"/g)) files.add(m[1]);
for (const f of files) {
  if (f.startsWith('/')) throw new Error('absolute path: ' + f);
  const to = path.join(OUT, f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), to);
}
execFileSync('zip', ['-qr', '-X', path.join(DIST, 'countershift-crazygames.zip'), '.'], { cwd: OUT });

let total = 0, count = 0;
const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { total += fs.statSync(p).size; count++; } } };
walk(OUT);
console.log(`dist/crazygames: ${count} files, ${(total / 1048576).toFixed(2)} MB; zip ${(fs.statSync(path.join(DIST, 'countershift-crazygames.zip')).size / 1048576).toFixed(2)} MB`);

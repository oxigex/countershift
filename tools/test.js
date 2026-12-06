#!/usr/bin/env node
'use strict';
// Engine rule tests: node tools/test.js
const assert = require('assert');
const E = require('../engine.js');

function lv(grid, blocks) { return { grid, blocks: blocks.map(b => ({ tx: 0, ty: 0, ...b })) }; }
function setup(grid, blocks) { const L = E.parse(lv(grid, blocks)); return [L, E.initState(L)]; }
const pos = (L, s, i) => [s[i] % L.w, (s[i] / L.w) | 0];
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }

test('train: a block may enter the cell its group-mate leaves', () => {
  const [L, s] = setup(['....'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 1, y: 0, d: 'R', g: 0 }]);
  const r = E.step(L, s, 0, 1);
  assert.deepStrictEqual([pos(L, r.s, 0), pos(L, r.s, 1)], [[1, 0], [2, 0]]);
});
test('swap is blocked', () => {
  const [L, s] = setup(['....'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 1, y: 0, d: 'L', g: 0 }]);
  assert.strictEqual(E.step(L, s, 0, 1), null);
});
test('two movers into one cell are both blocked', () => {
  const [L, s] = setup(['...'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 2, y: 0, d: 'L', g: 0 }]);
  assert.strictEqual(E.step(L, s, 0, 1), null);
});
test('slip: blocked member stays, others move', () => {
  const [L, s] = setup(['...', '...'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 0, y: 1, d: 'L', g: 0 }]);
  const r = E.step(L, s, 0, 1);
  assert.deepStrictEqual([pos(L, r.s, 0), pos(L, r.s, 1)], [[1, 0], [0, 1]]);
  assert.ok(r.ev & E.EV.SLIP);
});
test('wall blocks; backward moves against the arrow', () => {
  const [L, s] = setup(['.#.'], [{ x: 0, y: 0, d: 'L', g: 0 }]);
  assert.strictEqual(E.step(L, s, 0, 1), null);
  assert.strictEqual(E.step(L, s, 0, -1), null);
});
test('chain blocked by another group propagates', () => {
  const [L, s] = setup(['....'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 1, y: 0, d: 'R', g: 0 }, { x: 2, y: 0, d: 'U', g: 2 }]);
  const r = E.step(L, s, 0, 1);
  assert.strictEqual(r, null);
  assert.deepStrictEqual(E.reps(L, s), [0, 2]);
});
test('gate opens only while a block is on a switch', () => {
  const [L, s] = setup(['.G.', 'K..'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 1, y: 1, d: 'L', g: 1 }]);
  assert.strictEqual(E.step(L, s, 0, 1), null);
  const r1 = E.step(L, s, 1, 1);
  assert.deepStrictEqual(pos(L, r1.s, 1), [0, 1]);
  const r2 = E.step(L, r1.s, 0, 1);
  assert.deepStrictEqual(pos(L, r2.s, 0), [1, 0]);
  assert.ok(r2.ev & E.EV.GATE);
});
test('rotate tile turns the arriving block clockwise, permanently', () => {
  const [L, s] = setup(['.R.', '...'], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  const r = E.step(L, s, 0, 1);
  assert.strictEqual(r.s[1], 2);
  const r2 = E.step(L, r.s, 0, 1);
  assert.deepStrictEqual(pos(L, r2.s, 0), [1, 1]);
  assert.strictEqual(r2.s[1], 2);
});
test('split tile detaches the arriving block; labels stay canonical', () => {
  const [L, s] = setup(['S...', '....', '....'], [{ x: 0, y: 1, d: 'U', g: 0 }, { x: 1, y: 1, d: 'U', g: 0 }, { x: 2, y: 1, d: 'U', g: 0 }]);
  const r = E.step(L, s, 0, 1);
  assert.deepStrictEqual(Array.from(r.s.slice(6)), [0, 1, 1]);
  assert.deepStrictEqual(E.reps(L, r.s), [0, 1]);
  const r2 = E.step(L, r.s, 1, -1);
  assert.deepStrictEqual([pos(L, r2.s, 0), pos(L, r2.s, 1)], [[0, 0], [1, 1]]);
});
test('step is pure and deterministic', () => {
  const [L, s] = setup(['.R..', '.#..', 'K.G.'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 3, y: 2, d: 'L', g: 0 }, { x: 0, y: 1, d: 'D', g: 2 }]);
  const before = E.key(s);
  for (const [r, sg] of [[0, 1], [0, -1], [2, 1], [2, -1]]) {
    const a = E.step(L, s, r, sg), b = E.step(L, s, r, sg);
    assert.strictEqual(a && E.key(a.s), b && E.key(b.s));
  }
  assert.strictEqual(E.key(s), before);
});
test('solver finds the shortest path', () => {
  const L = E.parse({ grid: ['.....'], blocks: [{ x: 0, y: 0, d: 'R', g: 0, tx: 3, ty: 0 }] });
  const r = E.solve(L, E.initState(L));
  assert.strictEqual(r.status, 'solved');
  assert.strictEqual(r.path.length, 3);
});
console.log(`${passed} tests passed`);

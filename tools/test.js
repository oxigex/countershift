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
test('current carries a block one more cell', () => {
  const [L, s] = setup(['.>..'], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  const r = E.step(L, s, 0, 1);
  assert.deepStrictEqual(pos(L, r.s, 0), [2, 0]);
  assert.ok(r.ev & E.EV.CURRENT);
});
test('current: a carried block is not carried again, and stops at a wall', () => {
  const [L, s] = setup(['.>>.'], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  assert.deepStrictEqual(pos(L, E.step(L, s, 0, 1).s, 0), [2, 0]);
  const [L2, s2] = setup(['.>#'], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  assert.deepStrictEqual(pos(L2, E.step(L2, s2, 0, 1).s, 0), [1, 0]);
});
test('current carries onto a rotate tile and the block turns', () => {
  const [L, s] = setup(['.vR', '..R', '.R.'], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  const r = E.step(L, s, 0, 1);
  assert.deepStrictEqual(pos(L, r.s, 0), [1, 1]);
  const [L2, s2] = setup(['.v.', '.R.'], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  const r2 = E.step(L2, s2, 0, 1);
  assert.deepStrictEqual(pos(L2, r2.s, 0), [1, 1]);
  assert.strictEqual(r2.s[L2.n], 2); // R -> D after the turn
});
test('bridge: up at the start, down after one move, up again after two', () => {
  const [L, s] = setup(['..B.'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 3, y: 0, d: 'U', g: 1 }]);
  assert.ok(E.bridgeUp(L, s));
  const a = E.step(L, s, 0, 1);              // 0 -> 1, bridge goes down
  assert.ok(!E.bridgeUp(L, a.s));
  assert.strictEqual(E.step(L, a.s, 0, 1), null); // cannot enter a lowered bridge
  const b = E.step(L, a.s, 0, -1);           // back to 0, bridge goes up
  assert.ok(E.bridgeUp(L, b.s));
  const c = E.step(L, b.s, 0, 1), d = E.step(L, c.s, 0, 1);
  assert.strictEqual(d, null);               // at (1,0) the bridge is down again
});
test('ferry steps after every move and turns around when blocked', () => {
  const [L, s] = setup(['....', '....'], [{ x: 0, y: 1, d: 'R', g: 0 }, { x: 2, y: 0, d: 'R', f: 1, g: 1 }]);
  assert.deepStrictEqual(E.reps(L, s), [0]);
  const a = E.step(L, s, 0, 1);
  assert.deepStrictEqual(pos(L, a.s, 1), [3, 0]);
  const b = E.step(L, a.s, 0, 1);             // edge ahead: turns, stays
  assert.deepStrictEqual(pos(L, b.s, 1), [3, 0]);
  assert.strictEqual(b.s[L.n + 1], 3);
  const c = E.step(L, b.s, 0, -1);
  assert.deepStrictEqual(pos(L, c.s, 1), [2, 0]);
  assert.ok(E.isWin({ ...L, tgt: Int16Array.from([c.s[0], -1]) }, c.s));
});
test('a boat blocks a ferry, a ferry blocks a boat', () => {
  const [L, s] = setup(['...'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 2, y: 0, d: 'L', f: 1, g: 1 }]);
  const a = E.step(L, s, 0, 1);               // boat to (1,0); ferry wants (1,0): blocked, turns
  assert.deepStrictEqual([pos(L, a.s, 0), pos(L, a.s, 1)], [[1, 0], [2, 0]]);
  assert.strictEqual(a.s[L.n + 1], 1);
  assert.ok(a.ev & E.EV.FERRY);
  assert.strictEqual(E.step(L, a.s, 0, 1), null); // ferry in the way, nothing moves
});
console.log(`${passed} tests passed`);

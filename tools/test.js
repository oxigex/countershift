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
// long boats: x, y is the bow; the stern is the cell behind it
const long = (x, y, d, g = 0) => ({ x, y, d, g, l: 2 });
const cellsOf = (L, s, i) => [pos(L, s, i), [E.rear(L, s, i) % L.w, (E.rear(L, s, i) / L.w) | 0]];
test('long boat covers two cells and moves one at a time, both ways', () => {
  const [L, s] = setup(['....'], [long(1, 0, 'R')]);
  assert.deepStrictEqual(cellsOf(L, s, 0), [[1, 0], [0, 0]]);
  const f = E.step(L, s, 0, 1);
  assert.deepStrictEqual(cellsOf(L, f.s, 0), [[2, 0], [1, 0]]);
  assert.ok(f.ev & E.EV.LONG);
  assert.strictEqual(E.step(L, s, 0, -1), null);               // the stern is at the edge
  assert.deepStrictEqual(cellsOf(L, E.step(L, f.s, 0, -1).s, 0), [[1, 0], [0, 0]]);
});
test('long boat: its stern blocks others, and a mate may follow into the cell it leaves', () => {
  const [L, s] = setup(['....'], [long(2, 0, 'R'), { x: 0, y: 0, d: 'R', g: 0 }]);
  const r = E.step(L, s, 0, 1);                                 // train: both move
  assert.deepStrictEqual([pos(L, r.s, 0), pos(L, r.s, 1)], [[3, 0], [1, 0]]);
  const [L2, s2] = setup(['....'], [long(2, 0, 'R', 0), { x: 0, y: 0, d: 'R', g: 1 }]);
  assert.strictEqual(E.step(L2, s2, 1, 1), null);               // the stern is in the way
});
test('long boat: either half presses a switch', () => {
  const [L, s] = setup(['K...', '.G..'], [long(1, 0, 'R'), { x: 0, y: 1, d: 'R', g: 1 }]);
  assert.ok(E.gateOpen(L, s));                                  // the stern sits on the switch
  const r = E.step(L, s, 1, 1);
  assert.deepStrictEqual(pos(L, r.s, 1), [1, 1]);
});
test('long boat is not turned by a whirlpool', () => {
  const [L, s] = setup(['..R.', '....'], [long(1, 0, 'R')]);
  const r = E.step(L, s, 0, 1);
  assert.strictEqual(r.s[L.n], 1);
  assert.ok(!(r.ev & E.EV.ROT));
});
test('long boat is freed by a cutter when its leading end enters, also backwards', () => {
  const [L, s] = setup(['S...', '....'], [long(2, 0, 'R'), { x: 1, y: 1, d: 'R', g: 0 }]);
  const r = E.step(L, s, 0, -1);
  assert.deepStrictEqual(cellsOf(L, r.s, 0), [[1, 0], [0, 0]]);
  assert.deepStrictEqual(E.reps(L, r.s), [0, 1]);
});
test('long boat: a current takes hold of the leading end and shifts the whole boat', () => {
  const [L, s] = setup(['..>..'], [long(1, 0, 'R')]);
  assert.deepStrictEqual(cellsOf(L, E.step(L, s, 0, 1).s, 0), [[3, 0], [2, 0]]);
  const [L2, s2] = setup(['..v.', '....'], [long(1, 0, 'R')]);   // sideways: both halves drift down
  assert.deepStrictEqual(cellsOf(L2, E.step(L2, s2, 0, 1).s, 0), [[2, 1], [1, 1]]);
  const [L3, s3] = setup(['..v.', '.#..'], [long(1, 0, 'R')]);   // one half cannot: the boat stays
  assert.deepStrictEqual(cellsOf(L3, E.step(L3, s3, 0, 1).s, 0), [[2, 0], [1, 0]]);
});
test('long boat: a lowered bridge stops its bow but never cuts it in half', () => {
  const [L2, s2] = setup(['..B...'], [long(1, 0, 'R')]);
  const a = E.step(L2, s2, 0, 1);                               // bow goes under the raised bridge; it lowers
  assert.ok(!E.bridgeUp(L2, a.s));
  const b = E.step(L2, a.s, 0, 1);                              // the rest follows through
  assert.deepStrictEqual(cellsOf(L2, b.s, 0), [[3, 0], [2, 0]]);
  const [L3, s3] = setup(['...B.'], [long(1, 0, 'R'), { x: 4, y: 0, d: 'U', g: 1 }]);
  const c = E.step(L3, s3, 0, 1);                               // bridge now down, bow in front of it
  assert.strictEqual(E.step(L3, c.s, 0, 1), null);
});
test('long boat: a ferry turns away from either half; win needs the bow on its berth', () => {
  const [L, s] = setup(['....', '....'], [long(1, 1, 'R'), { x: 0, y: 0, d: 'D', f: 1, g: 1 }]);
  const r = E.step(L, s, 0, 1);                                 // bow 2, stern 1: the ferry's way down is free
  assert.deepStrictEqual(pos(L, r.s, 1), [0, 1]);
  const [L2, s2] = setup(['.....', '.....'], [long(1, 1, 'R'), { x: 1, y: 0, d: 'D', f: 1, g: 1 }]);
  const r2 = E.step(L2, s2, 0, 1);                              // stern moves to 1: still under the ferry
  assert.deepStrictEqual(pos(L2, r2.s, 1), [1, 0]);
  const G = E.parse({ grid: ['....'], blocks: [{ x: 1, y: 0, d: 'R', g: 0, l: 2, tx: 2, ty: 0 }] });
  assert.strictEqual(E.solve(G, E.initState(G)).path.length, 1);
});
test('mine: a move that would run a boat onto it does not happen, even for the rest of the group', () => {
  const [L, s] = setup(['.*.', '...'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 0, y: 1, d: 'R', g: 0 }]);
  assert.strictEqual(E.step(L, s, 0, 1), null);
  assert.deepStrictEqual(L.boom, { kind: 'mine', cell: 1, who: 0 });
  const [L2, s2] = setup(['.#.', '...'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 0, y: 1, d: 'R', g: 0 }]);
  assert.ok(E.step(L2, s2, 0, 1));                              // against a wall the mate still slips on
  assert.strictEqual(L2.boom, null);
});
test('mine: a current that would carry a boat onto it blows up too', () => {
  const [L, s] = setup(['.>*'], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  assert.strictEqual(E.step(L, s, 0, 1), null);
  assert.strictEqual(L.boom.kind, 'mine');
});
test('shark: swims after every move, turns at the edge, presses no switch', () => {
  const [L, s] = setup(['....', '..K.'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 2, y: 1, d: 'R', sh: 1, g: 1 }]);
  assert.deepStrictEqual(E.reps(L, s), [0]);
  assert.ok(!E.gateOpen(L, s));
  const a = E.step(L, s, 0, 1);
  assert.deepStrictEqual(pos(L, a.s, 1), [3, 1]);
  const b = E.step(L, a.s, 0, 1);
  assert.strictEqual(b.s[L.n + 1], 3);
});
test('shark: driving into it, or it swimming into a boat, is a bite and the move is not made', () => {
  const [L, s] = setup(['...'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 1, y: 0, d: 'R', sh: 1, g: 1 }]);
  assert.strictEqual(E.step(L, s, 0, 1), null);
  assert.strictEqual(L.boom.kind, 'shark');
  const [L2, s2] = setup(['....', '....'], [{ x: 0, y: 1, d: 'U', g: 0 }, { x: 1, y: 0, d: 'L', sh: 1, g: 1 }]);
  assert.strictEqual(E.step(L2, s2, 0, 1), null);              // the boat goes up to (0,0), where the shark is heading
  assert.deepStrictEqual(L2.boom, { kind: 'shark', cell: 0, who: 0 });
});
test('magnet: pulls a boat one cell towards the buoy in its row, whatever its bow says; nothing enters the buoy', () => {
  const [L, s] = setup(['...O', '....'], [{ x: 0, y: 0, d: 'U', g: 0 }]);
  assert.deepStrictEqual(L.moves, [1, -1, 0]);
  assert.strictEqual(E.pull(L, s, 0), 1);
  const a = E.step(L, s, 0, 0);
  assert.deepStrictEqual(pos(L, a.s, 0), [1, 0]);
  assert.strictEqual(a.s[L.n], 0);                              // still facing up
  assert.ok(a.ev & E.EV.MAGNET);
  const b = E.step(L, a.s, 0, 0);
  assert.strictEqual(E.step(L, b.s, 0, 0), null);               // beside the buoy: it stays
});
test('magnet: walls cut the pull, boats do not; two buoys equally near cancel; the rest of a group still goes', () => {
  const [L, s] = setup(['.#.O'], [{ x: 0, y: 0, d: 'U', g: 0 }]);
  assert.strictEqual(E.pull(L, s, 0), -1);
  const [L2, s2] = setup(['...O'], [{ x: 0, y: 0, d: 'U', g: 0 }, { x: 1, y: 0, d: 'U', g: 0 }]);
  const r = E.step(L2, s2, 0, 0);                               // a train towards the buoy
  assert.deepStrictEqual([pos(L2, r.s, 0), pos(L2, r.s, 1)], [[1, 0], [2, 0]]);
  const [L3, s3] = setup(['O...O'], [{ x: 2, y: 0, d: 'U', g: 0 }]);
  assert.strictEqual(E.pull(L3, s3, 0), -1);
  const [L4, s4] = setup(['..O', '...'], [{ x: 0, y: 0, d: 'U', g: 0 }, { x: 0, y: 1, d: 'R', g: 0 }]);
  const r4 = E.step(L4, s4, 0, 0);                              // the second boat sees no buoy
  assert.deepStrictEqual([pos(L4, r4.s, 0), pos(L4, r4.s, 1)], [[1, 0], [0, 1]]);
});
test('magnet: draws a barge sideways whole, and a mine in the way wrecks it', () => {
  const [L, s] = setup(['....', '....', '.O..'], [long(1, 0, 'R')]);
  const r = E.step(L, s, 0, 0);
  assert.deepStrictEqual(cellsOf(L, r.s, 0), [[1, 1], [0, 1]]);
  const [L2, s2] = setup(['.*.O'], [{ x: 0, y: 0, d: 'U', g: 0 }]);
  assert.strictEqual(E.step(L2, s2, 0, 0), null);
  assert.deepStrictEqual(L2.boom, { kind: 'mine', cell: 1, who: 0 }); // the pull passes over the mine and drags the boat onto it
});
console.log(`${passed} tests passed`);

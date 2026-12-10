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
// ---------- silt channels ----------
test('silt: a boat sails over it, and it closes behind the boat for good', () => {
  const [L, s] = setup(['.C..'], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  const a = E.step(L, s, 0, 1);
  assert.deepStrictEqual(pos(L, a.s, 0), [1, 0]);
  assert.ok(!(a.ev & E.EV.SILT) && !E.silted(L, a.s, 1)); // still on it: open
  const b = E.step(L, a.s, 0, 1);
  assert.deepStrictEqual(pos(L, b.s, 0), [2, 0]);
  assert.ok(b.ev & E.EV.SILT && E.silted(L, b.s, 1) && b.silt.length === 1);
  assert.strictEqual(E.step(L, b.s, 0, -1), null); // the way back is a wall now
});
test('silt: a boat that follows into the cell in the same move keeps it open', () => {
  const [L, s] = setup(['..C..'], [{ x: 1, y: 0, d: 'R', g: 0 }, { x: 0, y: 0, d: 'R', g: 0 }]);
  const a = E.step(L, s, 0, 1); // front boat onto C
  const b = E.step(L, a.s, 0, 1); // front leaves, the second boat enters in the same move
  assert.deepStrictEqual([pos(L, b.s, 0), pos(L, b.s, 1)], [[3, 0], [2, 0]]);
  assert.ok(!(b.ev & E.EV.SILT) && !E.silted(L, b.s, 2));
  const c = E.step(L, b.s, 0, 1); // the second one leaves: now it closes
  assert.ok(c.ev & E.EV.SILT && E.silted(L, c.s, 2));
});
test('silt: the closed cells are part of the state, and are shut for every boat', () => {
  const [L, s] = setup(['.C.', '...'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 1, y: 1, d: 'U', g: 1 }]);
  const a = E.step(L, E.step(L, s, 0, 1).s, 0, 1);
  assert.strictEqual(E.step(L, a.s, 1, 1), null); // the other boat cannot sail up into the closed cell
  const [L2, t] = setup(['.C.', '...'], [{ x: 2, y: 0, d: 'R', g: 0 }, { x: 1, y: 1, d: 'U', g: 1 }]);
  assert.notStrictEqual(E.key(a.s), E.key(t)); // same places, other water
  assert.strictEqual(a.s.length, L.len);
});
test('silt: many silt cells fit the state (more than one word)', () => {
  const row = '.' + 'C'.repeat(20) + '.';
  const [L, s] = setup([row], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  let st = s;
  for (let k = 0; k < 21; k++) st = E.step(L, st, 0, 1).s;
  for (let q = 1; q <= 20; q++) assert.ok(E.silted(L, st, q), 'cell ' + q);
  assert.strictEqual(L.len, 3 + 2);
});
// random boards: solver2's A* must find the breadth-first length (or agree there is no solution)
function agreeOnRandom(seed0, makeGrid, count) {
  const S = require('./solver2.js');
  let seed = seed0; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
  let solved = 0, unsolved = 0;
  for (let t = 0; t < count; t++) {
    const g = makeGrid(rnd), h = g.length, w = g[0].length, free = [];
    g.forEach((r, y) => r.forEach((c, x) => { if (c === '.') free.push([x, y]); }));
    if (free.length < 6) continue;
    free.sort(() => rnd() - .5);
    const boats = [0, 1, 2].slice(0, 2 + (rnd() < .4 ? 1 : 0)).map(i => ({ x: free[i][0], y: free[i][1], d: 'URDL'[rnd() * 4 | 0], g: i < 2 && rnd() < .4 ? 0 : i, tx: free[3 + i][0], ty: free[3 + i][1] }));
    const lab = new Map(); boats.forEach((b, i) => { if (!lab.has(b.g)) lab.set(b.g, i); b.g = lab.get(b.g); });
    const level = { grid: g.map(r => r.join('')), blocks: boats };
    let L = E.parse(level), s0 = E.initState(L);
    // targets: where a random walk of the real engine ends (so most boards can be solved), and sometimes one
    // berth is moved elsewhere (then a trap may have closed the only way)
    let st = s0;
    for (let k = 0; k < 4 + (rnd() * 10 | 0); k++) { const rs = E.reps(L, st), r = rs[rnd() * rs.length | 0], res = E.step(L, st, r, rnd() < .5 ? 1 : -1); if (res) st = res.s; }
    const taken = new Set();
    boats.forEach((bt, i) => { bt.tx = st[i] % L.w; bt.ty = (st[i] / L.w) | 0; taken.add(st[i]); });
    if (rnd() < .5) { const f2 = free.filter(([x, y]) => !taken.has(y * L.w + x)); if (f2.length) { const bt = boats[rnd() * boats.length | 0], [x, y] = f2[rnd() * f2.length | 0]; bt.tx = x; bt.ty = y; } }
    L = E.parse(level); s0 = E.initState(L);
    if (E.isWin(L, s0)) continue;
    const b = E.solve(L, s0, 200000), a = S.astar(L, s0, 400000);
    if (b.status === 'cap') continue;
    if (b.status === 'solved') { solved++; assert.ok(a.status === 'solved' && a.path.length === b.path.length, `board ${t}: bfs ${b.path.length}, astar ${a.status} ${a.path && a.path.length}`); }
    else { unsolved++; assert.strictEqual(a.status, 'unsolvable', `board ${t}: bfs unsolvable, astar ${a.status}`); }
  }
  return [solved, unsolved];
}
test('silt: solver2 agrees with breadth-first search on random boards with silt', () => {
  const [solved, unsolved] = agreeOnRandom(99, rnd => {
    const w = 4 + (rnd() * 3 | 0), h = 3 + (rnd() * 3 | 0), g = Array.from({ length: h }, () => Array(w).fill('.'));
    for (let k = 0; k < 3 + (rnd() * 4 | 0); k++) g[rnd() * h | 0][rnd() * w | 0] = rnd() < .6 ? 'C' : '#';
    return g;
  }, 300);
  assert.ok(solved > 20 && unsolved > 5, `solved ${solved}, unsolved ${unsolved}`); // the boards do contain traps
});

// ---------- water levels ----------
test('levels: raised water is a wall to the low canal, both ways', () => {
  const [L, s] = setup(['.1'], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  assert.strictEqual(E.step(L, s, 0, 1), null);
  const [L2, s2] = setup(['.1'], [{ x: 1, y: 0, d: 'L', g: 0 }]);
  assert.strictEqual(E.step(L2, s2, 0, 1), null);
});
test('levels: a pump turns the chamber and the boat in it rises', () => {
  const [L, s] = setup(['.L1', '.P.'], [{ x: 0, y: 0, d: 'R', g: 0 }, { x: 0, y: 1, d: 'R', g: 1 }]);
  const a = E.step(L, s, 0, 1); // into the chamber (low, like the canal)
  assert.deepStrictEqual(pos(L, a.s, 0), [1, 0]);
  assert.strictEqual(E.step(L, a.s, 0, 1), null); // the raised basin is shut to a low chamber
  const b = E.step(L, a.s, 1, 1); // the other boat arrives on the pump
  assert.deepStrictEqual(pos(L, b.s, 1), [1, 1]);
  assert.ok(b.ev & E.EV.LOCK && E.levelOf(L, b.s, 1) === 1);
  const c = E.step(L, b.s, 0, 1); // the chamber is high now
  assert.deepStrictEqual(pos(L, c.s, 0), [2, 0]);
  assert.strictEqual(E.step(L, b.s, 0, -1), null); // ...and the low canal is out of reach
  const back = E.step(L, E.step(L, b.s, 1, -1).s, 1, 1); // off the pump and on again: down
  assert.strictEqual(E.levelOf(L, back.s, 1), 0);
});
test('levels: a chamber that starts high, and two pumps arriving at once cancel', () => {
  const [L, s] = setup(['.H1'], [{ x: 1, y: 0, d: 'R', g: 0 }]);
  assert.strictEqual(E.step(L, s, 0, -1), null); // high chamber, low canal
  assert.ok(E.step(L, s, 0, 1));
  const [L2, s2] = setup(['LL', 'PP', '..'], [{ x: 0, y: 2, d: 'U', g: 0 }, { x: 1, y: 2, d: 'U', g: 0 }]);
  const r = E.step(L2, s2, 0, 1);
  assert.deepStrictEqual([pos(L2, r.s, 0), pos(L2, r.s, 1)], [[0, 1], [1, 1]]);
  assert.ok(!(r.ev & E.EV.LOCK) && E.levelOf(L2, r.s, 0) === 0); // two arrivals: no change
});
test('levels: a pump with no chamber, or a chamber that starts both ways, is refused', () => {
  assert.throws(() => setup(['.P.'], [{ x: 0, y: 0, d: 'R', g: 0 }]), /touches no lock chamber/);
  assert.throws(() => setup(['LH', '..'], [{ x: 0, y: 1, d: 'R', g: 0 }]), /both low and high/);
});
test('levels: the chamber level is part of the state', () => {
  const [La, a] = setup(['.L1', '.P.'], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  const [Lb, b] = setup(['.H1', '.P.'], [{ x: 0, y: 0, d: 'R', g: 0 }]);
  assert.notStrictEqual(E.key(a), E.key(b));
  assert.strictEqual(a.length, La.len);
});
test('levels: solver2 agrees with breadth-first search on random boards with locks', () => {
  const [solved, unsolved] = agreeOnRandom(7, rnd => {
    const w = 5 + (rnd() * 2 | 0), h = 3 + (rnd() * 2 | 0), g = Array.from({ length: h }, () => Array(w).fill('.'));
    for (let k = 0; k < 2 + (rnd() * 3 | 0); k++) g[rnd() * h | 0][rnd() * w | 0] = rnd() < .7 ? '1' : '#';
    const cx = 1 + (rnd() * (w - 2) | 0), cy = rnd() * h | 0;
    g[cy][cx] = rnd() < .8 ? 'L' : 'H';
    const mark = g[cy][cx], px = cx, py = cy + (cy + 1 < h ? 1 : -1);
    g[py][px] = rnd() < .8 ? 'P' : 'Q';
    if (rnd() < .5 && g[cy][cx + 1] === '.') g[cy][cx + 1] = mark;
    return g;
  }, 400);
  assert.ok(solved > 20 && unsolved > 5, `solved ${solved}, unsolved ${unsolved}`);
});
test('pred: complete on random boards with silt, locks, gates, whirlpools and currents (every forward edge is found)', () => {
  const S = require('./solver2.js'), A = require('./analyze.js');
  let seed = 4242; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
  let checked = 0, boards = 0;
  for (let t = 0; t < 80; t++) {
    const w = 5 + (rnd() * 2 | 0), h = 4 + (rnd() * 2 | 0), g = Array.from({ length: h }, () => Array(w).fill('.'));
    for (let k = 0; k < 2 + (rnd() * 3 | 0); k++) g[rnd() * h | 0][rnd() * w | 0] = ['#', 'C', 'C', '1', 'R', '>', 'K', 'G'][rnd() * 8 | 0];
    const cx = rnd() * w | 0, cy = rnd() * h | 0;
    if (rnd() < .6 && g[cy][cx] === '.') { g[cy][cx] = rnd() < .5 ? 'L' : 'H'; const py = cy + (cy + 1 < h ? 1 : -1); if (g[py][cx] === '.') g[py][cx] = 'P'; else g[cy][cx] = '.'; }
    const free = []; g.forEach((r, y) => r.forEach((c, x) => { if (c === '.') free.push([x, y]); }));
    if (free.length < 6) continue;
    free.sort(() => rnd() - .5);
    const boats = [0, 1, 2].map(i => ({ x: free[i][0], y: free[i][1], d: 'URDL'[rnd() * 4 | 0], g: i, tx: free[3 + i][0], ty: free[3 + i][1] }));
    if (rnd() < .5) boats[1].g = 0;
    let L; try { L = E.parse({ grid: g.map(r => r.join('')), blocks: boats }); } catch (e) { continue; }
    const s0 = E.initState(L), G = A.explore(L, s0, 20000);
    if (!G) continue;
    boards++;
    const fwd = new Map();
    G.states.forEach((st, i) => { for (let k = 0; k < G.edges[i].length; k += 4) { const j = G.edges[i][k]; if (!fwd.has(j)) fwd.set(j, new Set()); fwd.get(j).add(E.key(st) + '|' + G.edges[i][k + 1] + '|' + G.edges[i][k + 2]); } });
    for (let j = 0; j < G.states.length; j += Math.max(1, (G.states.length / 60) | 0)) {
      const got = new Set(S.pred(L, G.states[j]).map(p => E.key(p.s) + '|' + p.rep + '|' + p.sign));
      checked++;
      for (const k of fwd.get(j) || []) assert.ok(got.has(k), `board ${t}: pred misses an edge into state ${j}`);
    }
  }
  assert.ok(boards > 30 && checked > 500, `boards ${boards}, states ${checked}`);
});
console.log(`${passed} tests passed`);

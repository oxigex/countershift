'use strict';
// Tugboat basins, drawn by hand: '.' water, 'x' shore, '#' crate (both solid). Barges and their berths are chosen
// by tools/tug-beta.js; the tug starts anywhere its water reaches.
//   chapter  the earliest chapter (1..8)      barges [fewest, most]      ropes  how many ropes (a rope ties 2 or 3 barges)
const T = (id, chapter, grid, o = {}) => ({ id, chapter, grid, barges: [2, 3], ropes: 0, ...o });

const LIST = [
  // ---- chapter 1: a tug and a few loose barges ----
  T('slip', 1, ['......', '......', '..xx..', '......', '......'], { barges: [2, 2] }),
  T('quay', 1, ['x.....', '......', '..#...', '.....#', '......', '.....x'], { barges: [2, 3] }),
  // ---- chapter 3: ropes tie the barges ----
  T('tow', 3, ['.......', '.#...#.', '.......', '...x...', '.......', '.#...#.', '.......'], { barges: [3, 3], ropes: 1 }),
  T('knot', 3, ['x......x', '........', '..#..#..', '........', '..#..#..', '........', 'x......x'], { barges: [3, 3], ropes: 1 }),
  // ---- chapter 4: narrow water ----
  T('willows', 4, ['x.....x', '..#.#..', '.......', '.#...#.', '.......', '..#.#..', 'x.....x'], { barges: [3, 3], ropes: 1 }),
  T('channel', 4, ['xxx...xxx', 'x.......x', '..xx.xx..', '.........', '..xx.xx..', 'x.......x', 'xxx...xxx'], { barges: [3, 3], ropes: 1 }),
  // ---- chapter 5: two ropes ----
  T('harbourmouth', 5, ['x.......x', '.........', '..#...#..', '....x....', '..#...#..', '.........', 'x.......x'], { barges: [3, 4], ropes: 2 }),
  T('dock', 5, ['..........', '.##..##..#', '..........', '..x....x..', '..........', '.#..##..#.', '..........'], { barges: [3, 4], ropes: 2 }),
  // ---- silt and the great canal, for the tug ----
  T('shoals-tug', 5, ['xx...xx', 'x.#C#.x', '...C...', '.#...#.', '...C...', 'x.#.#.x', 'xx...xx'], { barges: [2, 3], ropes: 1 }),
  T('panama-tug', 6, ['xxxxxxxxx', 'x..Q1111x', 'x..L1111x', 'x..L1111x', 'x..P..#.x', 'x.......x', 'xxxxxxxxx'], { barges: [2, 3], ropes: 0 }),
  T('locks-silt-tug', 7, ['xxxxxxxxxx', 'x..Q11111x', 'x..L11111x', 'x..L11111x', 'x.CP.....x', 'x........x', 'xxxxxxxxxx'], { barges: [3, 3], ropes: 1 }),
  // ---- chapter 7 and 8: the big basins ----
  T('basin', 7, ['xx.....xx', 'x...#...x', '...x.x...', '.#.....#.', '...x.x...', 'x...#...x', 'xx.....xx'], { barges: [3, 4], ropes: 2 }),
  T('gulf', 8, ['xx........xx', 'x..#....#..x', '............', '.#..xxxx..#.', '............', 'x..#....#..x', 'xx........xx'], { barges: [3, 4], ropes: 2 }),
];
for (const t of LIST) if (new Set(t.grid.map(r => r.length)).size !== 1) throw new Error('template ' + t.id + ' is not rectangular');
module.exports = LIST;

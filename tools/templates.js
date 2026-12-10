'use strict';
// Basin templates: the maze of a level, drawn by hand (walls, shore, gates, pumps, chambers, silt ...), without
// boats. tools/beta-gen.js puts the boats in. '.' and '1' (and 'L'/'H', chambers) are where a boat may start;
// berths go on '.' and '1'. chamber letters only name the start level, the generator tries both.
//   chapter   the earliest chapter (1..8) a template belongs to
//   pieces    what must matter in every level made of it (checked by tools/analyze.js tileProblems)
//   boats     [fewest, most] boats of the player; groups: how many ropes at most (a group of two or three boats)
const T = (id, chapter, grid, o = {}) => ({ id, chapter, grid, pieces: [], boats: [3, 4], ropes: 1, ...o });

const LIST = [
  // ---- chapter 1: ropes ----
  T('yard', 1, ['......', '.#..#.', '......', '..##..', '......', '#....#'], { boats: [3, 4], ropes: 1 }),
  T('pier', 1, ['.......', '.#...#.', '.......', '...#...', '.......', '.#...#.', '.......'], { boats: [3, 5], ropes: 2 }),
  T('bay', 1, ['xx.....', 'x......', '...#...', '.......', '..#..#.', '.......', '.....xx'], { boats: [3, 5], ropes: 2 }),
  // ---- chapter 2: gates ----
  T('gatehouse', 2, ['.......', '.#####.', '...G...', '.K.....', '.#...#.', '.......'], { pieces: ['G'], boats: [3, 4] }),
  T('sluice', 2, ['#......#', '..#..#..', '.K.G...K', '..#..#..', '#......#', '........'], { pieces: ['G'], boats: [4, 5], ropes: 2 }),
  // ---- chapter 3: whirlpools and cutters ----
  T('eddy', 3, ['.......', '..R....', '.#...#.', '.......', '...R...', '.#...#.', '.......'], { pieces: ['R'], boats: [3, 4] }),
  T('shears', 3, ['.......', '.#..#..', '...S...', '.......', '..#...#', '.S.....', '.......'], { pieces: ['S'], boats: [3, 5], ropes: 2 }),
  // ---- chapter 4: currents ----
  T('rapids', 4, ['.......', '.>>>...', '.....#.', '..#....', '...<<<.', '.......', '.#...#.'], { pieces: ['>'], boats: [3, 4], ropes: 1 }),
  // ---- chapter 5: silt channels (the way back closes) ----
  T('shoals', 5, ['........', '.#.CC.#.', '........', '..#..#..', '.C....C.', '........', '.#....#.'], { pieces: ['C'], boats: [3, 4], ropes: 1 }),
  T('narrows', 5, ['#########', '#...C...#', '#.#.#.#.#', '#...C...#', '#.#.#.#.#', '#...C...#', '#########'], { pieces: ['C'], boats: [3, 4], ropes: 1 }),
  // ---- chapter 6: the great canal ----
  T('panama', 6, ['#########', '#..Q1111#', '#..L1111#', '#..L1111#', '#..P..#.#', '#.......#', '#########'], { pieces: ['L'], boats: [3, 4], ropes: 1 }),
  T('panama-gate', 6, ['##########', '#..Q11111#', '#..L11111#', '#..L11111#', '#..P.K...#', '#....G...#', '##########'], { pieces: ['L', 'G'], boats: [3, 4], ropes: 1 }),
  T('locks-silt', 6, ['##########', '#..Q11111#', '#..L11111#', '#..L11111#', '#.CP.....#', '#........#', '##########'], { pieces: ['L', 'C'], boats: [3, 4], ropes: 1 }),
  // ---- chapter 7: traps ----
  T('minefield', 7, ['........', '.*..#...', '...*....', '.#....*.', '....>...', '.*...#..', '........'], { pieces: ['*'], boats: [3, 4], ropes: 1 }),
  // ---- chapter 8: the grand harbour ----
  T('grand', 8, ['###########', '#...C.....#', '#.#.R.#.#.#', '#..Q11....#', '#..L11111.#', '#..L11111.#', '#..P...S..#', '#.....>...#', '###########'], { pieces: ['L'], boats: [4, 5], ropes: 2 }),
];
for (const t of LIST) if (new Set(t.grid.map(r => r.length)).size !== 1) throw new Error('template ' + t.id + ' is not rectangular');
module.exports = LIST;

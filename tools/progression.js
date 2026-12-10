'use strict';

// Treat shores, walls, mines and buoys as impassable. Gates may open during play.
function connected(grid) {
  const open = grid.map(row => [...row].map(ch => !'#x*O'.includes(ch)));
  const w = grid[0].length;
  const cells = open.flat(), start = cells.indexOf(true);
  if (start < 0) return false;
  const stack = [start];
  cells[start] = false;
  while (stack.length) {
    const p = stack.pop(), x = p % w, y = Math.floor(p / w);
    for (const [a,b] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
      if (a < 0 || a >= w || b < 0 || b >= grid.length) continue;
      const q = b*w+a;
      if (cells[q]) { cells[q] = false; stack.push(q); }
    }
  }
  return !cells.includes(true);
}

function obstacles(grid) {
  return grid.join('').replace(/\./g, '').length;
}

function checkStep(last, next) {
  if (!connected(next.grid)) throw Error('Disconnected level ' + next.id);
  if (!last) return;
  const metrics = l => [l.grid.length, l.grid[0].length, obstacles(l.grid), (l.grid.join('').match(/[#x]/g) || []).length, l.len ?? l.pushes, l.difficulty];
  const prev = metrics(last);
  if (next.difficulty <= last.difficulty || !metrics(next).every((v,i) => Number.isFinite(v) && v >= prev[i]))
    throw Error('Progression drops at level ' + next.id);
}
// Replay the optimal tug route and check that an interior bank actually holds a tied barge.
function holdsAtBank(level, moves) {
  const T = require('../tug'), L = T.parse(level);
  let state = T.init(level);
  for (const move of moves) {
    const dir = 'URDL'.indexOf(move), result = T.step(L,state,dir);
    if (!result) return false;
    for (const i of result.held) {
      const pos = state[i+1];
      const x = pos % L.w + T.DX[dir], y = Math.floor(pos/L.w) + T.DY[dir];
      if (x>=0 && x<L.w && y>=0 && y<L.h && L.solid[y*L.w+x]) return true;
    }
    state = result.s;
  }
  return false;
}
module.exports = {connected, obstacles, checkStep, holdsAtBank};

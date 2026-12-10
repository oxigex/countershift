'use strict';
// The judge of tugboat levels: what tells a puzzle that needs thinking from one that only takes time.
// It answers the faults found in the first generated sets (see the morning report of tools/overnight.js):
//   decomposition  each rope group solved ALONE (the others taken off the board). When the pushes of the parts add
//                  up to nearly the whole, the barges do not meet and a player solves the level one barge at a time.
//                  Jarusek & Pelanek found decomposition the best predictor of human solving time (rho .82, as quoted by
//                  Bento, Pereira & Lelis 2019).
//   dominance      the share of the pushes that go to one group on the shortest solution: a level that is one long trip
//                  of one barge is a maze, not a Sokoban puzzle.
//   sequential     a naive planner: groups one after another in every order, each brought home with the others standing
//                  still as obstacles. If any order wins within the push limit, a player can too without insight.
//   pieces         silt must matter (as plain water the puzzle changes) and so must the water levels (flattened).
//   score          a provisional human difficulty: interaction first, then length, conflicts, alternation, rise, traps.
const T = require('../tug.js'), U = require('./tug2.js');

const groupsOf = L => { const m = new Map(); L.group.forEach((g, i) => { if (!m.has(g)) m.set(g, []); m.get(g).push(i); }); return [...m.values()]; };

// each rope group alone: { sum, blocked } (blocked: some group cannot be brought home without the others)
function alone(level, cap) {
  const L = T.parse(level); let sum = 0;
  for (const idx of groupsOf(L)) {
    const sub = { grid: level.grid, tug: level.tug, barges: idx.map(i => ({ ...level.barges[i], g: 0 })) };
    let r; try { r = T.solve(T.parse(sub), T.init(sub), cap); } catch (e) { return { sum: null, blocked: true }; }
    if (r.status !== 'solved') return { sum: null, blocked: true }; // (unsolvable or too big alone: they need each other)
    sum += r.path.length;
  }
  return { sum, blocked: false };
}

// breadth first over pushes of the barges in `moving` only; done(state) ends it. Returns { s, pushes } or null.
function partial(L, s0, moving, done, cap) {
  const key = s => s.join(','), norm = s => { const t = T.region(L, s); if (t === s[0]) return s; const r = s.slice(); r[0] = t; return r; };
  const start = norm(s0);
  if (done(start)) return { s: start, pushes: 0 };
  const states = [start], dist = [0], seen = new Set([key(start)]);
  for (let i = 0; i < states.length; i++) {
    const s = states[i], busy = new Set(s.slice(1, L.n + 1)), R = new Set([s[0]]), q = [s[0]];
    for (let k = 0; k < q.length; k++) for (let d = 0; d < 4; d++) { const c = T.open(L, s, q[k], d); if (c >= 0 && !busy.has(c) && !R.has(c)) { R.add(c); q.push(c); } }
    for (const b of moving) for (let d = 0; d < 4; d++) {
      const behind = T.ahead(L, s[b + 1], (d + 2) & 3);
      if (behind < 0 || !R.has(behind)) continue;
      const at = s.slice(); at[0] = behind;
      const r = T.step(L, at, d);
      if (!r || r.pushed !== b) continue;
      const ns = norm(r.s), k = key(ns);
      if (seen.has(k)) continue;
      if (states.length >= cap) return null;
      seen.add(k); states.push(ns); dist.push(dist[i] + 1);
      if (done(ns)) return { s: ns, pushes: dist[i] + 1 };
    }
  }
  return null;
}

// the naive planner: does some order of "one group home, then the next" win within the limit?
function sequential(level, limit, cap) {
  const L = T.parse(level), G = groupsOf(L), orders = [];
  const perm = (a, k) => { if (k === a.length) { orders.push(a.slice()); return; } for (let i = k; i < a.length; i++) { [a[k], a[i]] = [a[i], a[k]]; perm(a, k + 1); [a[k], a[i]] = [a[i], a[k]]; } };
  perm(G.map((_, i) => i), 0);
  for (const order of orders.slice(0, 24)) {
    let s = T.init(level), total = 0, ok = true;
    for (const gi of order) {
      const idx = G[gi];
      const r = partial(L, s, idx, st => idx.every(i => st[i + 1] === L.tgt[i]), cap);
      if (!r) { ok = false; break; }
      total += r.pushes; s = r.s;
      if (total > limit) { ok = false; break; }
    }
    if (ok && T.isWin(L, s) && total <= limit) return { wins: true, order, total };
  }
  return { wins: false };
}

// the share of the pushes of the busiest group, and how often the pushes change group, on a solution
function shape(L, path) {
  const count = new Map(); let runs = 0, last = -1;
  for (const [b] of path) { const g = L.group[b]; count.set(g, (count.get(g) || 0) + 1); if (g !== last) { runs++; last = g; } }
  return { dominance: path.length ? Math.max(...count.values()) / path.length : 1, runs };
}

// silt and water levels must matter
function piecesMatter(level, len, cap) {
  const g = level.grid.join('');
  const solveLen = grid => { try { const lv = { ...level, grid }; const r = T.solve(T.parse(lv), T.init(lv), cap); return r.status === 'solved' ? r.path.length : r.status === 'cap' ? -2 : -1; } catch (e) { return -1; } };
  if (g.includes('C')) { const r = solveLen(level.grid.map(row => row.replace(/C/g, '.'))); if (r === len) return 'silt changes nothing'; }
  if (/[1LHPQ]/.test(g)) { const r = solveLen(level.grid.map(row => row.replace(/[1LHPQ]/g, '.'))); if (r === len) return 'water levels change nothing'; }
  return null;
}

function score(m, j) {
  const interaction = j.blocked ? 1 : Math.max(0, 1 - j.aloneShare);
  return +(1.6 * Math.log2(1 + m.len) + 6 * interaction + 1.4 * Math.log2(1 + (m.conflict || 0)) + 0.5 * Math.min(j.runs, 12)
    + 0.4 * Math.min(m.rise || 0, 8) + 3 * Math.min(1, m.dead !== undefined ? m.dead : (m.trapRate || 0)) - 1.5 * Math.min(m.solutions || 0, 3)
    + (j.sequentialWins ? 0 : 2)).toFixed(2);
}

// the whole verdict: { ok, why, j, score }
function judge(level, m, path, opts = {}) {
  const cap = opts.cap || 300000, L = T.parse(level), G = groupsOf(L);
  const j = { groups: G.length };
  if (G.length < 2 && !opts.allowSingle) return { ok: false, why: 'one rope group', j };
  const sh = shape(L, path); j.dominance = +sh.dominance.toFixed(2); j.runs = sh.runs;
  if (sh.dominance > (opts.maxDominance || .75)) return { ok: false, why: 'one group does most pushes', j };
  const a = alone(level, cap); j.blocked = a.blocked; j.aloneShare = a.blocked ? 0 : +(a.sum / m.len).toFixed(2);
  if (!a.blocked && a.sum / m.len > (opts.maxAlone || .8)) return { ok: false, why: 'decomposes', j };
  const sq = sequential(level, m.limit, Math.min(cap, 150000)); j.sequentialWins = sq.wins;
  if (sq.wins) return { ok: false, why: 'one group after another wins', j };
  const p = piecesMatter(level, m.len, Math.max(cap, 600000));
  if (p) return { ok: false, why: p, j };
  return { ok: true, why: null, j, score: +score(m, j) };
}

module.exports = { alone, sequential, shape, piecesMatter, score, judge, partial };

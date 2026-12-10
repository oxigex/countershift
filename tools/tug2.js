'use strict';
// The tugboat game seen as the Sokoban it is. State of a position of the search (a "macro state", walking is
// free): Int16Array [tug, barge 0, barge 1, ...] where the tug is the lowest-numbered cell its water reaches
// (tug.js region), so positions that differ only in where the tug waits are one.
//   succ(L, s)   every push: { s: next state, b: the barge pushed, d: the way }
//   pred(L, s)   every earlier state and push that leads to s (backward search, as in Sokoban generators that
//                pull boxes from the goal): sound by construction (each is checked with tug.js) and complete
//                (tools/test-tug2.js compares it with the forward graph)
//   explore(L, s0, cap)  the whole graph of positions: { states, edges: [j, barge, way, ...] }
//   dead(L)      cells from which a barge can never reach its berth even alone (simple deadlocks)
//   bound(L)     lower bound of the pushes left: per rope group the largest push distance of its barges, summed
//   walk(L, s, pushes)   the tug's moves as a string, walking included, for a list of [barge, way] pushes
const T = require('../tug.js');
const INF = 1e9;
const key = s => String.fromCharCode.apply(null, s);

function norm(L, s) { const t = T.region(L, s); if (t === s[0]) return s; const r = s.slice(); r[0] = t; return r; }
function reach(L, s) { // the cells the tug's water reaches (barges are solid to it)
  const busy = new Set(s.slice(1, L.n + 1)), seen = new Set([s[0]]), q = [s[0]];
  for (let k = 0; k < q.length; k++) for (let d = 0; d < 4; d++) { const c = T.open(L, s, q[k], d); if (c >= 0 && !busy.has(c) && !seen.has(c)) { seen.add(c); q.push(c); } }
  return seen;
}

function succ(L, s) {
  const R = reach(L, s), out = [], n = L.n;
  for (let b = 0; b < n; b++) for (let d = 0; d < 4; d++) {
    const behind = T.ahead(L, s[b + 1], (d + 2) & 3);
    if (behind < 0 || !R.has(behind)) continue;
    const r = T.step(L, [behind].concat(s.slice(1)), d);
    if (!r || r.pushed !== b) continue;
    out.push({ s: norm(L, r.s), b, d });
  }
  return out;
}

function pred(L, s) {
  const n = L.n, R = reach(L, s), out = [], seen = new Set();
  for (let b = 0; b < n; b++) for (let d = 0; d < 4; d++) {
    const q = T.ahead(L, s[b + 1], (d + 2) & 3); // where the tug stands after pushing barge b the way d
    if (q < 0 || !R.has(q)) continue;
    const mates = []; for (let i = 0; i < n; i++) if (L.group[i] === L.group[b]) mates.push(i);
    for (let m = 1; m < 1 << mates.length; m++) {
      const moved = mates.filter((_, k) => m >> k & 1);
      if (!moved.includes(b)) continue;
      const pre = s.slice(1); let ok = true;
      for (const i of moved) { const p = T.ahead(L, s[i + 1], (d + 2) & 3); if (p < 0) { ok = false; break; } pre[i] = p; }
      if (!ok) continue;
      const tugCell = T.ahead(L, pre[b], (d + 2) & 3);
      if (tugCell < 0 || pre.slice(0, n).includes(tugCell)) continue;
      if (new Set(pre.slice(0, n)).size !== n) continue; // two barges in one cell
      // the silt and the chambers before the push: a cell a barge has just left cannot have been silted, and the pumps
      // the moved barges stand on had turned their chambers
      if (L.hasSilt) {
        const bef = new Set(pre.slice(0, n)), aft = new Set(s.slice(1, n + 1)), words = Math.ceil(L.siltCells.length / 15);
        for (let k = 0; k < words; k++) pre[n + k] = 0;
        L.siltCells.forEach((cell, k) => { if (T.silted(L, s, cell) && !(bef.has(cell) && !aft.has(cell))) pre[n + ((k / 15) | 0)] |= 1 << (k % 15); });
        if (pre.slice(0, n).some(c => L.siltIdx[c] >= 0 && (pre[n + ((L.siltIdx[c] / 15) | 0)] >> (L.siltIdx[c] % 15) & 1))) continue; // a barge in a silted cell
      }
      if (L.hasLocks) { let flip = 0; for (const i of moved) flip ^= L.pump.get(s[i + 1]) || 0; pre[L.lockAt - 1] = s[L.lockAt] ^ flip; }
      const state = [tugCell].concat(pre), r = T.step(L, state, d);
      if (!r || r.pushed !== b || r.s[0] !== q) continue;
      let same = true; for (let i = 1; i < s.length; i++) if (r.s[i] !== s[i]) same = false;
      if (!same) continue;
      const ns = norm(L, state), k = key(ns) + '|' + b + '|' + d;
      if (!seen.has(k)) { seen.add(k); out.push({ s: ns, b, d }); }
      // a tug that sits in a silted cell keeps that cell as its place (it can sail out, never back): such a position is
      // its own, and it too leads to this push when the cell touches the water the pushing place is in
      if (L.hasSilt) {
        for (const c of L.siltCells) {
          if (!T.silted(L, state, c) || pre.slice(0, n).includes(c) || c === ns[0]) continue;
          const variant = state.slice(); variant[0] = c;
          const kv = key(variant) + '|' + b + '|' + d;
          if (seen.has(kv)) continue;
          if (!succ(L, variant).some(x => x.b === b && x.d === d && key(x.s) === key(s))) continue; // really leads to s
          seen.add(kv); out.push({ s: variant, b, d });
        }
      }
    }
  }
  return out;
}

function explore(L, s0, cap) {
  cap = cap || 600000;
  const start = norm(L, s0), states = [start], idx = new Map([[key(start), 0]]), edges = [];
  for (let i = 0; i < states.length; i++) {
    const out = [];
    for (const x of succ(L, states[i])) {
      const k = key(x.s); let j = idx.get(k);
      if (j === undefined) { if (states.length >= cap) return null; j = states.length; idx.set(k, j); states.push(x.s); }
      out.push(j, x.b, x.d);
    }
    edges.push(out);
  }
  return { states, edges };
}

// push distance table of every barge to its berth, barge alone: pulling backwards from the berth. INF = dead cell
function pushTables(L) {
  const tabs = [], size = new Map();
  for (const g of L.group) size.set(g, (size.get(g) || 0) + 1);
  for (let b = 0; b < L.n; b++) {
    // a barge tied to others can also be carried by a push on a mate, so it needs no tug of its own behind it
    const own = size.get(L.group[b]) === 1;
    const dist = new Int32Array(L.w * L.h).fill(INF), q = [L.tgt[b]]; dist[L.tgt[b]] = 0;
    for (let k = 0; k < q.length; k++) for (let d = 0; d < 4; d++) {
      const p = T.ahead(L, q[k], (d + 2) & 3); // the barge was one cell back, the tug two cells back
      if (p < 0 || dist[p] !== INF) continue;
      if (own && T.ahead(L, p, (d + 2) & 3) < 0) continue;
      dist[p] = dist[q[k]] + 1; q.push(p);
    }
    tabs.push(dist);
  }
  return tabs;
}
function dead(L) { return pushTables(L); }
function bound(L, tabs) {
  tabs = tabs || pushTables(L);
  return s => {
    const best = new Map();
    for (let i = 0; i < L.n; i++) {
      const d = tabs[i][s[i + 1]];
      if (d >= INF) return INF;
      if (!(best.get(L.group[i]) >= d)) best.set(L.group[i], d);
    }
    let h = 0; for (const v of best.values()) h += v;
    return h;
  };
}

// Freeze deadlock, the classic Sokoban one: a barge that can never be pushed again and does not stand on its berth.
// A barge is blocked on an axis when a side of it is solid, or both its sides lie on dead cells (pushing it there
// ruins it), or one side holds another barge that is blocked on the other axis. A barge blocked on both axes is
// frozen. Tied barges can be carried by a push on a mate without a tug of their own, so a barge of a rope group is
// never counted as blocked (and never as a blocker): the test only sees what is certain.
function freezeDead(L, s, tabs) {
  const n = L.n, w = L.w;
  if (!L.single) { L.single = new Uint8Array(n); const size = new Map(); for (const g of L.group) size.set(g, (size.get(g) || 0) + 1); for (let i = 0; i < n; i++) L.single[i] = size.get(L.group[i]) === 1 ? 1 : 0; }
  const at = new Map(); for (let i = 0; i < n; i++) at.set(s[i + 1], i);
  const nb = (p, ax, sgn) => { const x = p % w + (ax === 0 ? sgn : 0), y = ((p / w) | 0) + (ax === 1 ? sgn : 0); return x < 0 || y < 0 || x >= w || y >= L.h ? -1 : (L.solid[y * w + x] ? -1 : y * w + x); };
  const blockedMemo = new Map();
  const blocked = (i, ax, trail) => {
    const k = i * 2 + ax; if (blockedMemo.has(k)) return blockedMemo.get(k);
    if (!L.single[i]) { blockedMemo.set(k, false); return false; }
    if (trail.has(k)) return true; // a ring of barges holding each other: blocked
    trail.add(k);
    const p = s[i + 1], a = nb(p, ax, -1), b = nb(p, ax, 1);
    let res = a < 0 || b < 0;
    if (!res && tabs[i][a] >= INF && tabs[i][b] >= INF) res = true;
    if (!res) for (const c of [a, b]) { const j = at.get(c); if (j !== undefined && j !== i && blocked(j, 1 - ax, trail)) { res = true; break; } }
    trail.delete(k);
    if (!trail.size) blockedMemo.set(k, res);
    return res;
  };
  for (let i = 0; i < n; i++) if (L.single[i] && s[i + 1] !== L.tgt[i] && blocked(i, 0, new Set()) && blocked(i, 1, new Set())) return true;
  return false;
}

// A*: fewest pushes, with the lower bound and the two deadlock tests. status solved | unsolvable | cap
function astar(L, s0, cap) {
  cap = cap || 3000000;
  const tabs = pushTables(L), h0 = bound(L, tabs);
  const h = s => { const v = h0(s); return v >= INF || freezeDead(L, s, tabs) ? INF : v; };
  const start = norm(L, s0);
  if (T.isWin(L, start)) return { status: 'solved', path: [], expanded: 0 };
  if (h(start) >= INF) return { status: 'unsolvable', path: null, expanded: 0 };
  const states = [start], gs = [0], par = [-1], how = [null], idx = new Map([[key(start), 0]]), closed = [];
  const heap = []; // [f, g, id]
  const less = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] > b[1]);
  const push = x => { heap.push(x); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (less(heap[i], heap[p])) { [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } else break; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && less(heap[l], heap[m])) m = l; if (r < heap.length && less(heap[r], heap[m])) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  push([h(start), 0, 0]);
  let expanded = 0;
  while (heap.length) {
    const [, g, id] = pop();
    if (g > gs[id] || closed[id] === g) continue;
    closed[id] = g;
    const st = states[id];
    if (T.isWin(L, st)) { const path = []; for (let p = id; par[p] >= 0; p = par[p]) path.push(how[p]); return { status: 'solved', path: path.reverse(), expanded, generated: states.length }; }
    expanded++;
    for (const x of succ(L, st)) {
      const k = key(x.s); let j = idx.get(k);
      if (j === undefined) {
        const hv = h(x.s);
        if (hv >= INF) { idx.set(k, -1); continue; }
        if (states.length >= cap) return { status: 'cap', path: null, expanded, generated: states.length };
        j = states.length; idx.set(k, j); states.push(x.s); gs.push(g + 1); par.push(id); how.push([x.b, x.d]);
        push([g + 1 + hv, g + 1, j]);
      } else if (j >= 0 && g + 1 < gs[j]) { gs[j] = g + 1; par[j] = id; how[j] = [x.b, x.d]; push([g + 1 + h(states[j]), g + 1, j]); }
    }
  }
  return { status: 'unsolvable', path: null, expanded, generated: states.length };
}

// the tug's moves, walking included, for a list of [barge, way] pushes from the (actual) state s
function walk(L, s, pushes) {
  const L4 = 'URDL'; let cur = s.slice(), out = '';
  for (const [b, d] of pushes) {
    const goal = T.ahead(L, cur[b + 1], (d + 2) & 3), busy = new Set(cur.slice(1, L.n + 1)), prev = new Map([[cur[0], null]]), q = [cur[0]];
    if (goal < 0) return null;
    for (let k = 0; k < q.length && !prev.has(goal); k++) for (let e = 0; e < 4; e++) {
      const c = T.open(L, cur, q[k], e);
      if (c >= 0 && !busy.has(c) && !prev.has(c)) { prev.set(c, [q[k], e]); q.push(c); }
    }
    if (!prev.has(goal)) return null;
    const path = []; for (let c = goal; prev.get(c); c = prev.get(c)[0]) path.push(L4[prev.get(c)[1]]);
    out += path.reverse().join('') + L4[d];
    const at = cur.slice(); at[0] = goal;
    const r = T.step(L, at, d);
    if (!r) return null;
    cur = r.s;
  }
  return out;
}

module.exports = { key, norm, reach, succ, pred, explore, pushTables, dead, bound, freezeDead, astar, walk, INF };

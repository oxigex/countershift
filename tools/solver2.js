'use strict';
// Solver v2 and the predecessor function.
//
// pred(L, s): every state s' and move (rep, sign) with step(L, s', rep, sign) = s. The backward search of
// the generator (Bento, Pereira, Lelis 2019, "Procedural Generation of Initial States of Sokoban") needs it:
// our moves do not undo each other (a blocked boat slips, a cutter splits a group for good), so the inverse
// is not just "the other move". Every candidate is checked by running the real engine forward, so pred is
// sound; tools/test-solver2.js checks that it is complete against the full forward graph of real levels.
//
// astar(L, s0): shortest solution with A*. The heuristic relaxes each boat alone on the board (other boats
// ignored, gates open, mines and walls shut) and takes, for each rope group, the largest distance of its
// boats; groups are summed. A move acts on one group only and advances each of its boats by at most one
// step of the relaxed graph, so this is a lower bound even when cutters split a group later. A boat that
// cannot reach its berth even alone makes the state dead (no search below it).
// Supported: walls, gates/switches, whirlpools, cutters, currents, mines, silt channels and water levels (read as one flat open
// water: a relaxation), long boats (without currents). pred knows silt and water levels (the silted bits and the chamber levels of the earlier state follow from who moved where).
// Bridges, ferries, sharks and magnets fall back to h = 0.
const E = require('../engine.js');
const { DX, DY, WALL, ROT, SPLIT, CUR, MINE, BRIDGE, BUOY } = E;
const INF = 1e9;
let PAIRS = 0; // pair databases of single boats (superseded by the rope-group databases; kept for experiments)

const supportsPred = L => !L.hasLong && !L.hasBridge && !L.hasFerry && !L.hasBuoy && !L.hasShark;
const supportsH = L => !L.hasBridge && !L.hasFerry && !L.hasBuoy && !L.hasShark;

// ---------- the relaxed distance of one boat ----------
function relaxed(L) {
  const { w, h, n, cells } = L, N = w * h;
  const shut = q => cells[q] === WALL || cells[q] === MINE || cells[q] === BUOY;
  const table = [];
  for (let i = 0; i < n; i++) {
    if (L.ferry[i]) { table.push(null); continue; }
    const tgt = L.tgt[i];
    if (L.long[i]) {
      // a barge never turns; without currents it slides along its bow line, both ends on water
      const dist = new Int32Array(N * 4).fill(INF), d = 'URDL'.indexOf(L.level.blocks[i].d);
      if (!L.hasCur) {
        // bow-line graph per direction: node (bow cell, dir); the stern is one cell behind
        const ok = p => { const x = p % w, y = (p / w) | 0, sx = x - DX[d], sy = y - DY[d]; return !shut(p) && sx >= 0 && sy >= 0 && sx < w && sy < h && !shut(sy * w + sx); };
        const q = [];
        if (ok(tgt)) { dist[tgt * 4 + d] = 0; q.push(tgt); }
        for (let a = 0; a < q.length; a++) {
          const p = q[a], x = p % w, y = (p / w) | 0, dd = dist[p * 4 + d];
          for (const e of [d, (d + 2) & 3]) {
            const nx = x + DX[e], ny = y + DY[e];
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const np = ny * w + nx;
            if (!ok(np) || dist[np * 4 + d] !== INF) continue;
            dist[np * 4 + d] = dd + 1; q.push(np);
          }
        }
        table.push({ dist, long: true, d });
      } else table.push({ dist, long: true, d, zero: true });
      continue;
    }
    // short boat: nodes (cell, bow); one relaxed step = one real move of the boat, with its tile effects
    const rev = Array.from({ length: N * 4 }, () => []);
    for (let p = 0; p < N; p++) {
      if (shut(p)) continue;
      const x = p % w, y = (p / w) | 0;
      for (let d = 0; d < 4; d++) {
        for (const e of [d, (d + 2) & 3]) {
          const nx = x + DX[e], ny = y + DY[e];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (shut(q)) continue;
          const ends = [q];
          if (cells[q] >= CUR && cells[q] < CUR + 4) { // carried one more cell, or held where it is
            const c = cells[q] - CUR, cx = nx + DX[c], cy = ny + DY[c];
            if (cx >= 0 && cy >= 0 && cx < w && cy < h && !shut(cy * w + cx)) ends.push(cy * w + cx);
          }
          for (const f of ends) {
            const nd = cells[f] === ROT ? (d + 1) & 3 : d;
            rev[f * 4 + nd].push(p * 4 + d);
          }
        }
      }
    }
    const dist = new Int32Array(N * 4).fill(INF), q = [];
    for (let d = 0; d < 4; d++) if (!shut(tgt)) { dist[tgt * 4 + d] = 0; q.push(tgt * 4 + d); }
    for (let a = 0; a < q.length; a++) for (const m of rev[q[a]]) if (dist[m] === INF) { dist[m] = dist[q[a]] + 1; q.push(m); }
    table.push({ dist, long: false });
  }
  return table;
}

// Pattern database over a pair of single-boat groups: both boats alone on the board, gates open, every
// real transition of the pair is also one of this abstraction (the others only remove blockers), and each
// move acts on one boat, so it is admissible and, over the sum of the two relaxed distances, it adds the
// time the two boats lose in each other's way (the "conflicts" of Bento et al.).
function pairTable(L, s0, i, j, cap) {
  const n = L.n, o = 2 * n;
  const sub = {
    grid: L.level.grid.map(r => r.replace(/[GKC1LHPQ]/g, '.')),
    blocks: [i, j].map((b, k) => {
      const bl = L.level.blocks[b], d = E.DIRS[s0[n + b]], p = s0[b];
      return { x: p % L.w, y: (p / L.w) | 0, d, g: k, tx: L.tgt[b] % L.w, ty: (L.tgt[b] / L.w) | 0, ...(bl.l === 2 ? { l: 2 } : {}) };
    }),
  };
  const M = E.parse(sub), st0 = E.initState(M);
  const states = [st0], idx = new Map([[E.key(st0), 0]]), from = [], to = [];
  for (let a = 0; a < states.length; a++) {
    for (const r of E.reps(M, states[a])) for (const sg of M.moves) {
      const res = E.step(M, states[a], r, sg);
      if (!res) continue;
      const k = E.key(res.s);
      let b = idx.get(k);
      if (b === undefined) { if (states.length >= cap) return null; b = states.length; idx.set(k, b); states.push(res.s); }
      from.push(a); to.push(b);
    }
  }
  const N = states.length, deg = new Int32Array(N + 1);
  for (const t of to) deg[t + 1]++;
  for (let a = 0; a < N; a++) deg[a + 1] += deg[a];
  const fill = deg.slice(0, N), rev = new Int32Array(to.length);
  for (let e = 0; e < to.length; e++) rev[fill[to[e]]++] = from[e];
  const dist = new Int32Array(N).fill(INF), q = [];
  for (let a = 0; a < N; a++) if (E.isWin(M, states[a])) { dist[a] = 0; q.push(a); }
  for (let a = 0; a < q.length; a++) for (let e = deg[q[a]]; e < deg[q[a] + 1]; e++) { const m = rev[e]; if (dist[m] === INF) { dist[m] = dist[q[a]] + 1; q.push(m); } }
  return { M, idx, dist, i, j };
}

// Pattern database of one rope group, with the slips left free: in the abstraction each boat of the group
// may stay or move on every move (blocked by a wall, a mine, or by a boat that is not in the group),
// boats of the group do not hinder each other, gates are open. Every real transition of the group is one of
// these, so the distance is a lower bound; it is much larger than the largest distance of a single boat
// because all the boats must agree on a forward/back sequence. Not used when a cutter can split the group.
function groupTable(L, s0, boats, cap) {
  const n = L.n, w = L.w, h = L.h, c = L.cells, k = boats.length;
  const shut = q => c[q] === WALL || c[q] === MINE || c[q] === BUOY;
  // the ways one boat can come out of one move: stay, step, or step and be carried
  const outs = (p, d, sign) => {
    const e = sign > 0 ? d : (d + 2) & 3, x = p % w + DX[e], y = ((p / w) | 0) + DY[e], res = [[p, d]];
    if (x < 0 || y < 0 || x >= w || y >= h) return res;
    const q = y * w + x;
    if (shut(q)) return res;
    res.push([q, c[q] === ROT ? (d + 1) & 3 : d]);
    if (c[q] >= CUR && c[q] < CUR + 4) {
      const cd = c[q] - CUR, cx = x + DX[cd], cy = y + DY[cd];
      if (cx >= 0 && cy >= 0 && cx < w && cy < h && !shut(cy * w + cx)) res.push([cy * w + cx, c[cy * w + cx] === ROT ? (d + 1) & 3 : d]);
    }
    return res;
  };
  const enc = (ps, ds) => String.fromCharCode(...ps, ...ds);
  const p0 = boats.map(b => s0[b]), d0 = boats.map(b => s0[n + b]);
  const states = [[p0, d0]], idx = new Map([[enc(p0, d0), 0]]), from = [], to = [];
  for (let a = 0; a < states.length; a++) {
    const [ps, ds] = states[a];
    for (const sign of [1, -1]) {
      const per = ps.map((p, i) => outs(p, ds[i], sign));
      const pick = new Array(k).fill(0);
      for (;;) {
        const np = per.map((o, i) => o[pick[i]][0]), nd = per.map((o, i) => o[pick[i]][1]);
        if (np.some((v, i) => v !== ps[i] || nd[i] !== ds[i])) {
          const key = enc(np, nd);
          let b = idx.get(key);
          if (b === undefined) { if (states.length >= cap) return null; b = states.length; idx.set(key, b); states.push([np, nd]); }
          from.push(a); to.push(b);
        }
        let i = 0;
        for (; i < k; i++) { if (++pick[i] < per[i].length) break; pick[i] = 0; }
        if (i === k) break;
      }
    }
  }
  const N = states.length, deg = new Int32Array(N + 1);
  for (const t of to) deg[t + 1]++;
  for (let a = 0; a < N; a++) deg[a + 1] += deg[a];
  const fill = deg.slice(0, N), rev = new Int32Array(to.length);
  for (let e = 0; e < to.length; e++) rev[fill[to[e]]++] = from[e];
  const dist = new Int32Array(N).fill(INF), q = [];
  for (let a = 0; a < N; a++) if (states[a][0].every((p, i) => p === L.tgt[boats[i]])) { dist[a] = 0; q.push(a); }
  for (let a = 0; a < q.length; a++) for (let e = deg[q[a]]; e < deg[q[a] + 1]; e++) { const m = rev[e]; if (dist[m] === INF) { dist[m] = dist[q[a]] + 1; q.push(m); } }
  return { boats, idx, dist, enc };
}

// lower bound of the moves left from states reachable from s0; INF if some boat can never reach its berth.
// pairs: how many pair databases to try (0 = only the relaxed distances of single boats).
function makeH(L, s0, pairs, cap) {
  if (!supportsH(L)) return () => 0;
  const T = relaxed(L), n = L.n, o = 2 * n;
  const size = new Map();
  for (let i = 0; i < n; i++) size.set(s0[o + i], (size.get(s0[o + i]) || 0) + 1);
  const singles = []; for (let i = 0; i < n; i++) if (!L.ferry[i] && size.get(s0[o + i]) === 1 && !L.long[i]) singles.push(i);
  // rope-group databases (not when a cutter can split a group, nor for barges)
  const gtabs = [], inTab = new Uint8Array(n);
  if (s0 && !L.cells.includes(SPLIT)) {
    const byGroup = new Map();
    for (let i = 0; i < n; i++) if (!L.ferry[i]) { const g = s0[o + i]; if (!byGroup.has(g)) byGroup.set(g, []); byGroup.get(g).push(i); }
    for (const boats of byGroup.values()) {
      if (boats.some(b => L.long[b]) || (L.hasCur && boats.length === 1)) continue; // (a lone boat: the relaxed distance is the same)
      const t = boats.length > 5 ? null : groupTable(L, s0, boats, cap || 250000);
      if (t) { gtabs.push(t); boats.forEach(b => { inTab[b] = 1; }); }
    }
  }
  // pairings of the single boats: nearest neighbours first, then a second pairing shifted by one
  const parts = [];
  // (with currents a boat can be held where it arrived by a boat that is not in the pair, a transition the pair
  // alone would not have: no pair database then)
  if (pairs && s0 && singles.length >= 2 && !L.hasCur && !gtabs.length) {
    const dist = (a, b) => Math.abs(s0[a] % L.w - s0[b] % L.w) + Math.abs(((s0[a] / L.w) | 0) - ((s0[b] / L.w) | 0));
    for (let variant = 0; variant < pairs; variant++) {
      const left = singles.slice(), chosen = [];
      if (variant) left.push(left.shift()); // a different order gives a different pairing
      while (left.length >= 2) {
        const a = left.shift(); let best = 0;
        for (let k = 1; k < left.length; k++) if (dist(a, left[k]) < dist(a, left[best])) best = k;
        chosen.push([a, left.splice(best, 1)[0]]);
      }
      const tabs = chosen.map(([a, b]) => pairTable(L, s0, Math.min(a, b), Math.max(a, b), cap || 150000)).filter(Boolean);
      if (tabs.length) parts.push(tabs);
    }
  }
  return s => {
    // relaxed distance of every boat, and the sum over groups of the largest
    const dd = new Int32Array(n), best = new Map();
    for (let i = 0; i < n; i++) {
      const t = T[i]; if (!t) continue;
      const d = t.zero ? 0 : t.dist[s[i] * 4 + (t.long ? t.d : s[n + i])];
      if (d >= INF) return INF;
      dd[i] = d;
      const g = s[o + i];
      if (!(best.get(g) >= d)) best.set(g, d);
    }
    let base = 0, rest = 0;
    for (const [g, v] of best) rest += v; // (every group counts the largest distance of its boats)
    base = rest;
    if (gtabs.length) {
      base = 0;
      const per = new Map();
      for (let i = 0; i < n; i++) if (!inTab[i] && !L.ferry[i]) { const g = s[o + i]; if (!(per.get(g) >= dd[i])) per.set(g, dd[i]); }
      for (const v of per.values()) base += v;
      for (const t of gtabs) {
        const ps = t.boats.map(b => s[b]), ds = t.boats.map(b => s[n + b]);
        const id = t.idx.get(t.enc(ps, ds));
        if (id === undefined) { let m = 0; for (const b of t.boats) if (dd[b] > m) m = dd[b]; base += m; continue; } // (outside what was explored: the weaker bound)
        const v = t.dist[id];
        if (v >= INF) return INF;
        base += v;
      }
    }
    let h = base;
    for (const tabs of parts) {
      let gain = 0;
      for (const t of tabs) {
        const k = String.fromCharCode(s[t.i], s[t.j], s[n + t.i], s[n + t.j], 0, 1);
        const id = t.idx.get(k);
        if (id === undefined) continue;
        const v = t.dist[id];
        if (v >= INF) return INF;
        gain += v - dd[t.i] - dd[t.j];
      }
      if (base + gain > h) h = base + gain; // a pair database never gives less than the two relaxed distances
    }
    return h;
  };
}

// ---------- A* ----------
class Heap {
  constructor() { this.a = []; }
  push(f, g, id) { const a = this.a; a.push([f, g, id]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (this.less(a[i], a[p])) { [a[i], a[p]] = [a[p], a[i]]; i = p; } else break; } }
  less(x, y) { return x[0] < y[0] || (x[0] === y[0] && x[1] > y[1]); }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < a.length && this.less(a[l], a[m])) m = l; if (r < a.length && this.less(a[r], a[m])) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } } return top; }
  get size() { return this.a.length; }
}
function astar(L, s0, cap, hf) {
  cap = cap || 2000000;
  const h = hf || makeH(L, s0, PAIRS);
  if (E.isWin(L, s0)) return { status: 'solved', path: [], expanded: 0 };
  const states = [s0], gs = [0], par = [-1], act = [null], seen = new Map([[E.key(s0), 0]]), closedG = [], open = new Heap();
  const h0 = h(s0);
  if (h0 >= INF) return { status: 'unsolvable', path: null, expanded: 0 };
  open.push(h0, 0, 0);
  let expanded = 0;
  while (open.size) {
    const [, g, id] = open.pop();
    if (g > gs[id] || closedG[id] === g) continue; // an outdated entry
    closedG[id] = g;
    const s = states[id];
    if (E.isWin(L, s)) {
      const path = [];
      for (let p = id; p > 0; p = par[p]) path.push(act[p]);
      return { status: 'solved', path: path.reverse(), expanded, generated: states.length };
    }
    expanded++;
    for (const r of E.reps(L, s)) for (const sg of L.moves) {
      const res = E.step(L, s, r, sg);
      if (!res) continue;
      const k = E.key(res.s), g2 = g + 1;
      let j = seen.get(k);
      if (j === undefined) {
        const hv = h(res.s);
        if (hv >= INF) { seen.set(k, -1); continue; }
        if (states.length >= cap) return { status: 'cap', path: null, expanded, generated: states.length };
        j = states.length; seen.set(k, j); states.push(res.s); gs.push(g2); par.push(id); act.push([r, sg]);
        open.push(g2 + hv, g2, j);
      } else if (j >= 0 && g2 < gs[j]) { // a shorter way to a known state: reopen it
        gs[j] = g2; par[j] = id; act[j] = [r, sg];
        open.push(g2 + h(states[j]), g2, j);
      }
    }
  }
  return { status: 'unsolvable', path: null, expanded, generated: states.length };
}

// ---------- predecessors ----------
function pred(L, s) {
  if (!supportsPred(L)) throw new Error('pred: level uses long boats, bridges, ferries, sharks or magnets');
  const n = L.n, w = L.w, h = L.h, c = L.cells, o = 2 * n, out = [], seen = new Set();
  const groups = new Map();
  for (let i = 0; i < n; i++) { const g = s[o + i]; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(i); }
  const inb = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  for (const [, A0] of groups) {
    // boats that may have just been cut loose from A0 by a cutter: single boats sitting on a cutter
    const loose = [];
    for (const [g2, mem] of groups) if (g2 !== s[o + A0[0]] && mem.length === 1 && c[s[mem[0]]] === SPLIT) loose.push(mem[0]);
    for (let xm = 0; xm < (1 << loose.length); xm++) {
      const X = loose.filter((_, k) => xm >> k & 1), G = A0.concat(X);
      for (const sign of [1, -1]) {
        for (let mm = 1; mm < (1 << G.length); mm++) {
          const M = G.filter((_, k) => mm >> k & 1);
          if (X.some(i => !M.includes(i))) continue; // a boat cut loose has just arrived
          // for each mover: where it may have come from
          const opts = M.map(i => {
            const p = s[i], x = p % w, y = (p / w) | 0, da = s[n + i], res = [];
            const db = c[p] === ROT ? (da + 3) & 3 : da; // a whirlpool has just turned it
            const e = sign > 0 ? db : (db + 2) & 3;
            const bx = x - DX[e], by = y - DY[e];
            if (inb(bx, by)) res.push([by * w + bx, db]);
            for (let d = 0; d < 4; d++) { // or it arrived on a current one cell back and was carried here
              const qx = x - DX[d], qy = y - DY[d];
              if (!inb(qx, qy) || c[qy * w + qx] !== CUR + d) continue;
              const rx = qx - DX[e], ry = qy - DY[e];
              if (inb(rx, ry)) res.push([ry * w + rx, db]);
            }
            return res;
          });
          if (opts.some(r => !r.length)) continue;
          const idx = new Array(M.length).fill(0);
          const advance = () => { let k = 0; for (; k < M.length; k++) { if (++idx[k] < opts[k].length) break; idx[k] = 0; } return k === M.length; };
          for (;;) {
            const pre = s.slice();
            for (let k = 0; k < M.length; k++) { pre[M[k]] = opts[k][idx[k]][0]; pre[n + M[k]] = opts[k][idx[k]][1]; }
            for (const i of G) pre[o + i] = 200;
            // silt and chambers before the move: the cells that were occupied and are empty now cannot have been silted
            // yet; the pumps the movers arrived on had turned their chambers
            if (L.hasSilt) {
              const bef = new Set(), aft = new Set();
              for (let i = 0; i < n; i++) { bef.add(pre[i]); aft.add(s[i]); }
              const words = Math.ceil(L.siltCells.length / 15);
              for (let k = 0; k < words; k++) pre[L.siltAt + k] = 0;
              L.siltCells.forEach((q, k) => { if (E.silted(L, s, q) && !(bef.has(q) && !aft.has(q))) pre[L.siltAt + ((k / 15) | 0)] |= 1 << (k % 15); });
              let bad = false;
              for (let i = 0; i < n && !bad; i++) if (E.silted(L, pre, pre[i])) bad = true;
              if (bad) { if (advance()) break; continue; }
            }
            if (L.hasLocks) {
              let flip = 0;
              for (const i of M) if (c[s[i]] === E.PUMP) flip ^= L.pumpComps.get(s[i]) || 0;
              pre[L.lockAt] = s[L.lockAt] ^ flip;
            }
            E.canon(n, pre);
            const rep = pre[o + G[0]]; // after canon, the label of a group is its smallest block
            const res = E.step(L, pre, rep, sign);
            if (res && res.s.length === s.length && res.s.every((v, k) => v === s[k])) {
              const key = E.key(pre) + '|' + rep + '|' + sign;
              if (!seen.has(key)) { seen.add(key); out.push({ s: pre, rep, sign }); }
            }
            if (advance()) break;
          }
        }
      }
    }
  }
  return out;
}

module.exports = { relaxed, makeH, astar, pred, supportsPred, supportsH, INF, setPairs: v => { PAIRS = v; } };

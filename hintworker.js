/* COUNTERSHIFT — the hint solver, off the main thread so a big late level never freezes the screen.
 * Gets { id, lv, s, cap }, answers { id, r } with r from CS.solve (shortest solution from state s). */
importScripts('engine.js?v=3000');
self.onmessage = e => {
  const { id, lv, s, cap } = e.data;
  const L = self.CS.parse(lv);
  const r = self.CS.solve(L, Int16Array.from(s), cap);
  self.postMessage({ id, r });
};

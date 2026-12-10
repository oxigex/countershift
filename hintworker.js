/* COUNTERSHIFT — the hint solver, off the main thread so a big late level never freezes the screen.
 * Gets { id, lv, s, cap, tug }, answers { id, r }: r from CS.solve (shortest solution from state s), or
 * for a tugboat level from TUG.solve (fewest pushes). */
importScripts('engine.js?v=9400', 'tug.js?v=8700');
self.onmessage = e => {
  const { id, lv, s, cap, tug } = e.data;
  if (tug) { self.postMessage({ id, r: self.TUG.solve(self.TUG.parse(lv), s, cap) }); return; }
  const L = self.CS.parse(lv);
  const r = self.CS.solve(L, Int16Array.from(s), cap);
  self.postMessage({ id, r });
};

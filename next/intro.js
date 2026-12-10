/* COUNTERSHIFT — the opening: a boat sails in, the harbour sign drops on its ropes, then the game.
 * The animation itself is in style.css; this decides when to leave it. A tap skips it. It is cut short
 * on CrazyGames (a new player must reach the game at once) and for people who ask for less motion. */
(function () {
  'use strict';
  const splash = document.getElementById('splash');
  if (!splash) return;
  const quick = !!window.CrazyGames || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  splash.classList.add('live');
  if (quick) splash.classList.add('quick');
  const shortest = quick ? 0 : 2400;
  let from = 0, starting = false, skipped = false, left = false, timer = 0;
  function start() {
    if (from) return;
    from = performance.now();
    splash.classList.add('play');
  }
  function leave() {
    // never before the game behind is ready
    if (left || !document.body.classList.contains('ready')) return;
    if (!skipped && (!from || performance.now() - from < shortest)) return;
    left = true;
    clearInterval(timer);
    splash.classList.add('leave');
    window.dispatchEvent(new Event('cs-intro-done'));
    setTimeout(() => splash.remove(), 900);
  }
  splash.addEventListener('click', () => { skipped = true; leave(); });
  timer = setInterval(() => {
    // the show starts once the game is loaded and the screen is drawing again, or a slow phone would
    // freeze through its first half
    if (!starting && document.body.classList.contains('ready')) {
      starting = true;
      requestAnimationFrame(() => requestAnimationFrame(start));
      setTimeout(start, 500);
    }
    leave();
  }, 60);
})();

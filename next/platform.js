/* COUNTERSHIFT — the platform layer. On CrazyGames (their SDK script is on the page) it handles saves,
 * the player's language, ads, gameplay events and the platform's mute switch. Anywhere else it is a thin
 * wrapper around localStorage and everything else does nothing. */
(function () {
  'use strict';
  let sdk = null;
  const P = {
    portal: !!window.CS_PORTAL, // the build made for a game portal: no test switches, no service worker
    locale: '',
    muted: false,
    onMute: null, // set by the game
    get(key) {
      try { return sdk ? sdk.data.getItem(key) : localStorage.getItem(key); } catch (e) { return null; }
    },
    set(key, value) {
      try { if (sdk) sdk.data.setItem(key, value); else localStorage.setItem(key, value); } catch (e) { /* private mode, full */ }
    },
  };
  const call = fn => { if (!sdk) return; try { fn(); } catch (e) { /* the platform's side: never break the game */ } };

  let playing = false;
  P.gameplay = on => { if (on === playing) return; playing = on; call(() => (on ? sdk.game.gameplayStart() : sdk.game.gameplayStop())); };
  P.loaded = () => call(() => sdk.game.loadingStop());
  P.happy = () => call(() => sdk.game.happytime());
  P.completed = percent => call(() => sdk.game.reportGameCompletedPercentage(Math.max(0, Math.min(100, Math.round(percent)))));

  // An advert between two levels. hooks.start / hooks.end silence and resume the game around a running ad;
  // done() is always called exactly once, with or without an ad (no ad, blocked, cooling down, disabled).
  P.ad = (type, hooks, done) => {
    if (!sdk) { done(false); return; }
    let over = false, started = false, guard = 0;
    const finish = shown => {
      if (over) return;
      over = true; clearTimeout(guard);
      if (started) hooks.end();
      done(shown);
    };
    // should neither callback ever come, play must not freeze
    guard = setTimeout(() => { if (!started) finish(false); }, 6000);
    try {
      sdk.ad.requestAd(type, {
        adStarted: () => { if (over) return; started = true; clearTimeout(guard); hooks.start(); },
        adFinished: () => finish(true),
        adError: () => finish(false),
      });
    } catch (e) { finish(false); }
  };

  P.ready = (async () => {
    const S = window.CrazyGames && window.CrazyGames.SDK;
    if (!S) return P;
    try {
      // never keep the player waiting on the platform
      await Promise.race([S.init(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 5000))]);
      if (S.environment !== 'crazygames' && S.environment !== 'local') return P;
      sdk = S;
      call(() => sdk.game.loadingStart());
      call(() => { P.locale = (sdk.user.systemInfo && sdk.user.systemInfo.locale) || ''; });
      const read = settings => { const m = !!(settings && settings.muteAudio); if (m !== P.muted) { P.muted = m; if (P.onMute) P.onMute(m); } };
      call(() => read(sdk.game.settings));
      call(() => sdk.game.addSettingsChangeListener(read));
    } catch (e) { sdk = null; }
    return P;
  })();

  window.CSPlatform = P;
})();

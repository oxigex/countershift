/* COUNTERSHIFT — inside the iOS / Mac app: saves go to the app's own storage, vibration to the phone. */
(function () {
  'use strict';
  const N = window.CS_NATIVE, P = window.CSPlatform;
  if (!N || !P) return;
  const send = m => window.webkit.messageHandlers.cs.postMessage(m);
  P.get = key => (Object.prototype.hasOwnProperty.call(N.store, key) ? N.store[key] : null);
  P.set = (key, value) => { N.store[key] = String(value); send({ key, value: String(value) }); };
  if (N.haptics) navigator.vibrate = pattern => { send({ vibe: [].concat(pattern) }); return true; };
})();

/* COUNTERSHIFT — sound and haptics. All sounds are synthesised with Web Audio (no sound files):
 * oar strokes and water for moves, hull thuds against stone, creaking lock gates, a rope snapping,
 * small harbour bells for mooring and solving, and a quiet lapping of water underneath. */
(function () {
  'use strict';
  const A = { sound: true, haptics: true, music: true };
  let ctx = null, out = null, wet = null, noise = null;

  function init() {
    if (!A.sound) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
      comp.connect(ctx.destination);
      out = ctx.createGain(); out.gain.value = 0.85; out.connect(comp);
      // small wooden room: a short generated impulse response
      const len = Math.floor(ctx.sampleRate * 0.5), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.5);
      }
      const rev = ctx.createConvolver(); rev.buffer = ir;
      wet = ctx.createGain(); wet.gain.value = 0.22;
      wet.connect(rev); rev.connect(comp);
      noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const nd = noise.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    }
    // phones suspend or interrupt audio (calls, screen lock, background); wake it on every use
    if (ctx.state !== 'running') { try { ctx.resume(); } catch (e) { /* not allowed yet */ } }
    return ctx;
  }

  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function route(node, dry, wetAmt) {
    const g = ctx.createGain(); g.gain.value = dry; node.connect(g); g.connect(out);
    if (wetAmt) { const w = ctx.createGain(); w.gain.value = wetAmt; node.connect(w); w.connect(wet); }
  }
  function tone(f, t, peak, d, type, fStart, wetAmt) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(fStart || f, t);
    if (fStart) o.frequency.exponentialRampToValueAtTime(f, t + 0.035);
    env(g, t, 0.003, peak, d);
    o.connect(g); route(g, 1, wetAmt == null ? 0.6 : wetAmt);
    o.start(t); o.stop(t + d + 0.06);
  }
  function burst(t, freq, q, peak, d, type, wetAmt) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    env(g, t, 0.002, peak, d);
    s.connect(f); f.connect(g); route(g, 1, wetAmt == null ? 0.5 : wetAmt);
    s.start(t, Math.random() * 0.8); s.stop(t + d + 0.06);
  }
  // a filtered noise swell: water pushed by an oar or a hull
  function swell(t, f0, f1, f2, peak, d, q) {
    const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; fl.type = 'lowpass'; fl.Q.value = q || 1.2;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(f1, t + d * 0.35);
    fl.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + d * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(fl); fl.connect(g); route(g, 1, 0.5);
    src.start(t, Math.random() * 0.5); src.stop(t + d + 0.05);
  }
  function knock(t, p, peak) { // wooden oarlock / hull
    tone(190 * p, t, 0.45 * peak, 0.07, 'sine', 300 * p, 0.4);
    tone(520 * p, t, 0.1 * peak, 0.03, 'triangle', null, 0.3);
  }
  function drop(t, f, peak) { // a water droplet
    tone(f * 2.1, t, 0.22 * peak, 0.07, 'sine', f, 0.7);
  }
  function bell(f, t, peak, long) { // small harbour bell: inharmonic partials, long ring
    const d = long ? 2.4 : 1.5;
    tone(f, t, 0.24 * peak, d, 'sine', null, 0.9);
    tone(f * 2.0, t, 0.1 * peak, d * 0.6, 'sine', null, 0.9);
    tone(f * 2.76, t, 0.07 * peak, d * 0.4, 'sine', null, 0.8);
    tone(f * 5.4, t, 0.03 * peak, 0.25, 'sine', null, 0.5);
    tone(f * 0.5, t, 0.08 * peak, d * 0.8, 'sine', null, 0.6);
  }
  function creak(t, f, d, peak) { // wood and rope under strain
    const o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 0.82, t + d);
    lfo.frequency.value = 34; lg.gain.value = f * 0.06; lfo.connect(lg); lg.connect(o.frequency);
    bp.type = 'bandpass'; bp.frequency.value = f * 3; bp.Q.value = 6;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + d * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(bp); bp.connect(g); route(g, 1, 0.4);
    o.start(t); lfo.start(t); o.stop(t + d + 0.05); lfo.stop(t + d + 0.05);
  }

  const GROUP_PITCH = [1, 1.122, 1.26, 1.335, 1.498, 1.682];
  const BELLS = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];

  // a band of noise whose centre glides: water pushed aside by a hull
  function swish(t, f0, f1, f2, peak, d, q) {
    const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; bp.type = 'bandpass'; bp.Q.value = q || 0.9;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + d * 0.4); bp.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + d * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(bp); bp.connect(g); route(g, 1, 0.45);
    src.start(t, Math.random() * 2); src.stop(t + d + 0.05);
  }
  // an oar blade dipping in: a wooden tock from the oarlock, a short splash, a few bubbles
  function oar(t, p, peak) {
    tone(560 * p, t, 0.16 * peak, 0.045, 'triangle', 760 * p, 0.3);
    swish(t + 0.03, 2400, 1100, 700, 0.42 * peak, 0.16, 1.4);
    for (let i = 0; i < 4; i++) drop(t + 0.08 + i * 0.045 + Math.random() * 0.03, (650 + Math.random() * 700) * p, 0.55 * peak);
  }

  const SOUNDS = {
    move(t, rep) {
      const p = GROUP_PITCH[(rep | 0) % 6] * (0.97 + Math.random() * 0.06);
      oar(t, p, 1);
      swish(t + 0.06, 450, 1500, 650, 0.38, 0.42, 0.8);
    },
    undo(t) { swish(t, 1300, 600, 450, 0.3, 0.3, 0.8); tone(480, t, 0.12, 0.04, 'triangle', 620, 0.3); },
    restart(t) { for (let i = 0; i < 3; i++) swish(t + i * 0.08, 500, 1400 - i * 200, 600, 0.26, 0.32, 0.8); },
    bump(t) {
      tone(330, t, 0.42, 0.11, 'triangle', 470, 0.35);          // hull knocking on stone, phone-speaker friendly
      tone(165, t, 0.3, 0.14, 'sine', 230, 0.3);
      burst(t, 900, 1.4, 0.22, 0.05, 'bandpass', 0.4);
      swish(t + 0.03, 1600, 900, 600, 0.2, 0.2, 1.2);
    },
    stuck(t) { SOUNDS.bump(t); SOUNDS.bump(t + 0.11); },
    select(t) { drop(t, 820, 0.8); tone(900, t, 0.08, 0.03, 'triangle', null, 0.2); },
    tap(t) { burst(t, 2600, 2, 0.08, 0.014, 'bandpass', 0.2); tone(820, t, 0.05, 0.025, 'triangle', null, 0.1); },
    seat(t, k) { creak(t, 260, 0.14, 0.05); burst(t + 0.08, 1800, 1.4, 0.1, 0.02); bell(BELLS[(k | 0) % BELLS.length] / 2, t + 0.12, 0.6); },
    unseat(t) { drop(t, 520, 0.7); },
    gateOpen(t) { creak(t, 150, 0.5, 0.1); swish(t + 0.1, 500, 1500, 600, 0.36, 0.8, 0.7); tone(1567, t + 0.05, 0.05, 0.3, 'sine', null, 0.8); },
    gateClose(t) { creak(t, 160, 0.3, 0.09); tone(260, t + 0.22, 0.4, 0.14, 'triangle', 380, 0.5); burst(t + 0.22, 800, 1.2, 0.22, 0.06, 'bandpass', 0.5); swish(t + 0.24, 1400, 800, 500, 0.2, 0.3, 1); },
    rotate(t) {
      const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise; bp.type = 'bandpass'; bp.Q.value = 5;
      bp.frequency.setValueAtTime(350, t); bp.frequency.exponentialRampToValueAtTime(1500, t + 0.25); bp.frequency.exponentialRampToValueAtTime(420, t + 0.55);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      src.connect(bp); bp.connect(g); route(g, 1, 0.6); src.start(t); src.stop(t + 0.65);
    },
    split(t) { burst(t, 3200, 0.7, 0.5, 0.03, 'highpass'); tone(240, t + 0.01, 0.14, 0.28, 'triangle', 330, 0.5); drop(t + 0.2, 600, 0.5); },
    hint(t) { bell(1318.5, t, 0.35); },
    page(t) { burst(t, 1500, 0.6, 0.09, 0.14, 'bandpass', 0.2); },
    cheer(t, k) { bell(BELLS[(k | 0) % BELLS.length], t, 0.75); },
    win(t) {
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(f, t + i * 0.12, 0.6, true));
      swell(t, 200, 600, 200, 0.2, 1.6, 0.7);
    },
  };

  // Quiet water lapping under everything while sound is on: a steady band of noise (no pumping),
  // with an occasional lap against the quay and a droplet now and then.
  let amb = null;
  function ambient(on) {
    if (on && !amb && ctx) {
      const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise; src.loop = true; bp.type = 'bandpass'; bp.frequency.value = 650; bp.Q.value = 0.45;
      g.gain.value = 0.03;
      src.connect(bp); bp.connect(g); g.connect(out);
      src.start();
      amb = { src };
      const lap = () => {
        if (!amb) return;
        if (A.sound && ctx.state === 'running') {
          const t = ctx.currentTime + 0.02;
          if (Math.random() < 0.6) swish(t, 400, 900, 380, 0.06, 0.9, 0.7); else drop(t, 400 + Math.random() * 400, 0.18);
        }
        amb.timer = setTimeout(lap, 1600 + Math.random() * 2600);
      };
      lap();
    } else if (!on && amb) {
      clearTimeout(amb.timer); try { amb.src.stop(); } catch (e) { /* stopped */ }
      amb = null;
    }
  }

  // ---------- music: "Harbour Waltz", an original tune in G major, 3/4 at 96 bpm ----------
  // Accordion melody over an oom-pah-pah of plucked bass and ukulele chords; every second time
  // round the melody moves to a music box. 32 bars, about a minute, then it loops.
  const MBPM = 96, BEAT = 60 / MBPM;
  const CH = { G: [43, [59, 62, 67]], C: [48, [60, 64, 67]], D: [50, [57, 62, 66]], D7: [50, [60, 62, 66]], Em: [52, [59, 64, 67]], Am: [45, [57, 60, 64]] };
  const CHORDS = ['G', 'G', 'C', 'G', 'D', 'D7', 'G', 'G', 'G', 'Em', 'C', 'G', 'Am', 'D', 'G', 'G',
    'C', 'C', 'G', 'G', 'Am', 'D', 'G', 'D', 'C', 'C', 'G', 'Em', 'Am', 'D', 'G', 'G'];
  const MEL = [
    [[74, 2], [71, 1]], [[67, 1], [69, 1], [71, 1]], [[72, 2], [76, 1]], [[74, 3]],
    [[69, 2], [66, 1]], [[69, 1], [71, 1], [72, 1]], [[71, 2], [69, 1]], [[67, 3]],
    [[74, 2], [71, 1]], [[76, 1], [74, 1], [71, 1]], [[72, 2], [76, 1]], [[74, 1], [71, 1], [67, 1]],
    [[69, 1], [72, 1], [76, 1]], [[74, 1], [72, 1], [69, 1]], [[71, 1.5], [69, .5], [71, 1]], [[67, 3]],
    [[76, 2], [79, 1]], [[76, 1], [74, 1], [72, 1]], [[74, 2], [71, 1]], [[67, 2], [71, 1]],
    [[72, 2], [76, 1]], [[74, 1], [72, 1], [69, 1]], [[71, 2], [74, 1]], [[69, 3]],
    [[76, 2], [79, 1]], [[79, 1], [76, 1], [72, 1]], [[74, 2], [71, 1]], [[76, 1], [74, 1], [71, 1]],
    [[72, 1], [71, 1], [69, 1]], [[66, 1], [69, 1], [74, 1]], [[71, 2], [69, 1]], [[67, 3]],
  ];
  const SONG = (() => {
    const ev = [];
    CHORDS.forEach((c, bar) => {
      const [root, tri] = CH[c], b0 = bar * 3;
      ev.push({ b: b0, k: 'bass', n: bar % 2 ? root + 7 - (root + 7 > 52 ? 12 : 0) : root });
      ev.push({ b: b0 + 1, k: 'chord', n: tri }); ev.push({ b: b0 + 2, k: 'chord', n: tri });
      if (bar % 4 === 3) ev.push({ b: b0 + 2.5, k: 'chord', n: tri, soft: true });
      let t = b0;
      for (const [n, d] of MEL[bar]) { ev.push({ b: t, k: 'mel', n, d }); t += d; }
    });
    return ev.sort((a, b) => a.b - b.b);
  })();
  const LOOP = CHORDS.length * 3;
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  let mbus = null;
  function mroute(node, wetAmt) { node.connect(mbus); if (wetAmt) { const w = ctx.createGain(); w.gain.value = wetAmt; node.connect(w); w.connect(wet); } }
  function accordion(n, t, d) {
    const f = hz(n), g = ctx.createGain(), lp = ctx.createBiquadFilter(), vib = ctx.createOscillator(), vg = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 2300; lp.Q.value = 0.6;
    vib.frequency.value = 5.4; vg.gain.value = f * 0.004; vib.connect(vg);
    const end = t + d * BEAT;
    for (const [type, mul, det, amp] of [['sawtooth', 1, -7, 0.5], ['sawtooth', 1, 7, 0.5], ['square', 0.5, 0, 0.22]]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type; o.frequency.value = f * mul; o.detune.value = det; vg.connect(o.frequency);
      og.gain.value = amp; o.connect(og); og.connect(lp);
      o.start(t); o.stop(end + 0.12);
    }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.085, t + 0.05);
    g.gain.setValueAtTime(0.075, Math.max(t + 0.06, end - 0.06)); g.gain.exponentialRampToValueAtTime(0.0001, end + 0.1);
    lp.connect(g); mroute(g, 0.35);
    vib.start(t); vib.stop(end + 0.12);
  }
  function musicBox(n, t) {
    const f = hz(n + 12);
    for (const [m, a, dd] of [[1, 0.07, 1.4], [3, 0.018, 0.5], [5.2, 0.006, 0.2]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * m; env(g, t, 0.004, a, dd); o.connect(g); mroute(g, 0.6); o.start(t); o.stop(t + dd + 0.1);
    }
  }
  function pluckNote(n, t, a, d) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o2.type = 'sawtooth'; o.frequency.value = o2.frequency.value = hz(n); o2.detune.value = 4;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(700, t + d);
    const g2 = ctx.createGain(); g2.gain.value = 0.35;
    o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g);
    env(g, t, 0.004, a, d); mroute(g, 0.25);
    o.start(t); o2.start(t); o.stop(t + d + 0.05); o2.stop(t + d + 0.05);
  }
  function playEvent(e, t, round) {
    if (e.k === 'bass') { pluckNote(e.n, t, 0.16, 0.5); pluckNote(e.n + 12, t, 0.04, 0.3); }
    else if (e.k === 'chord') e.n.forEach((n, i) => pluckNote(n, t + i * 0.012, e.soft ? 0.025 : 0.045, 0.28));
    else if (e.k === 'mel') { if (round % 2) musicBox(e.n, t); else accordion(e.n, t, e.d * 0.92); }
  }
  let mus = null;
  function musicStart() {
    if (mus || !ctx || !A.sound || !A.music || document.hidden) return;
    if (!mbus) { mbus = ctx.createGain(); mbus.connect(out); }
    mbus.gain.cancelScheduledValues(ctx.currentTime);
    mbus.gain.setValueAtTime(0.0001, ctx.currentTime); mbus.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 3);
    mus = { start: ctx.currentTime + 0.3, i: 0, round: 0 };
    const tick = () => {
      if (!mus) return;
      if (ctx.state === 'running') {
        const horizon = ctx.currentTime + 0.3;
        for (;;) {
          const e = SONG[mus.i], t = mus.start + (mus.round * LOOP + e.b) * BEAT;
          if (t > horizon) break;
          if (t > ctx.currentTime - 0.05) playEvent(e, t, mus.round);
          if (++mus.i >= SONG.length) { mus.i = 0; mus.round++; }
        }
      } else mus.start += 0.1; // context paused: hold the song in place
      mus.timer = setTimeout(tick, 90);
    };
    tick();
  }
  function musicStop() {
    if (!mus) return;
    clearTimeout(mus.timer); mus = null;
    if (mbus) { const t = ctx.currentTime; mbus.gain.cancelScheduledValues(t); mbus.gain.setValueAtTime(mbus.gain.value, t); mbus.gain.linearRampToValueAtTime(0, t + 0.4); }
  }
  A.musicPlaying = () => !!mus;
  A.setMusic = on => { A.music = on; if (on && A.sound) { init(); musicStart(); } else musicStop(); };
  A.ambient = on => { if (on && !A.sound) return; if (on) init(); ambient(on); if (on) musicStart(); else musicStop(); };

  A.play = function (name, arg, delay) {
    if (!A.sound || !SOUNDS[name]) return;
    if (!init()) return;
    try { SOUNDS[name](ctx.currentTime + 0.005 + (delay || 0), arg); } catch (e) { /* audio is best effort */ }
  };
  A.unlock = function () { if (A.sound) { init(); ambient(true); musicStart(); } };

  // Haptics. Android: the Vibration API (pulses under ~15 ms are too short to feel, so they are
  // lengthened). iPhone (iOS 18+ Safari): toggling a native switch inside a tap gives a light tick;
  // older iPhones have no web haptics at all, the packaged app will use the native haptics instead.
  const feel = v => Math.max(18, Math.round(v * 2.2));
  A.vibe = function (pattern) {
    if (!A.haptics) return;
    if (navigator.vibrate) {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // needs a real tap first
      try { navigator.vibrate(Array.isArray(pattern) ? pattern.map((v, i) => (i % 2 ? v : feel(v))) : feel(pattern)); } catch (e) { /* ignore */ }
      return;
    }
    try {
      const lab = document.createElement('label'), inp = document.createElement('input');
      lab.setAttribute('aria-hidden', 'true'); lab.style.display = 'none';
      inp.type = 'checkbox'; inp.setAttribute('switch', ''); lab.appendChild(inp);
      document.head.appendChild(lab); lab.click(); lab.remove();
    } catch (e) { /* no haptics here */ }
  };
  // no music from a pocket: stop in the background, start again when the game is back
  document.addEventListener('visibilitychange', () => { if (document.hidden) musicStop(); else if (ctx && A.sound) { init(); musicStart(); } });

  window.CSAudio = A;
})();

/* COUNTERSHIFT — sound and haptics. All sounds are synthesised with Web Audio (no sound files):
 * oar strokes and water for moves, hull thuds against stone, creaking lock gates, a rope snapping,
 * small harbour bells for mooring and solving, and a quiet lapping of water underneath. */
(function () {
  'use strict';
  const A = { sound: true, haptics: true, music: true };
  let ctx = null, out = null, wet = null, noise = null;

  // iPhone: the ring/silent switch mutes web audio unless the page plays as media. Safari 17+ lets
  // us say so (audioSession 'playback'); older versions take the hint from a silent looping <audio>.
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let keeper = null;
  function mediaSession() {
    if (navigator.audioSession) { try { navigator.audioSession.type = 'playback'; } catch (e) { /* older API */ } return; }
    if (!IOS) return;
    if (!keeper) {
      const n = 4000, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
      const str = (o, t) => [...t].forEach((c, i) => { b[o + i] = c.charCodeAt(0); });
      str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true);
      b.fill(128, 44);
      let bin = ''; b.forEach(x => { bin += String.fromCharCode(x); });
      keeper = document.createElement('audio');
      keeper.src = 'data:audio/wav;base64,' + btoa(bin); keeper.loop = true; keeper.setAttribute('playsinline', ''); keeper.volume = 0.01;
    }
    if (keeper.paused && !document.hidden) keeper.play().catch(() => { /* needs a tap */ });
  }

  let away = false; // the page is in the background: nothing may sound, nothing may wake the audio
  const hushes = new Set(); // reasons the game must be silent (the platform's mute switch, a running ad)
  function init() {
    if (away || document.hidden || hushes.size) return null;
    if (!A.sound && !A.music) return null; // effects and music are switched on and off separately
    mediaSession();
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

  // a bright brass voice for the victory fanfare: detuned saws through a filter that opens on the attack
  function brass(f, t, len, peak) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.exponentialRampToValueAtTime(f * 7, t + 0.06); lp.frequency.exponentialRampToValueAtTime(f * 3.5, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.03);
    g.gain.setValueAtTime(peak * 0.8, t + Math.max(0.05, len - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.25);
    for (const dt of [-6, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; o.connect(lp); o.start(t); o.stop(t + len + 0.3); }
    lp.connect(g); route(g, 1, 0.5);
  }
  function timpani(t, f, peak) { tone(f, t, peak, 0.9, 'sine', f * 1.6, 0.5); burst(t, 180, 0.8, peak * 0.5, 0.25, 'lowpass', 0.4); }
  function cymbal(t, peak, d) { burst(t, 7000, 0.5, peak, d, 'highpass', 0.7); }
  // the music steps aside while the fanfare plays
  function duck(t, sec) {
    if (!mbus) return;
    mbus.gain.cancelScheduledValues(t); mbus.gain.setValueAtTime(mbus.gain.value, t);
    mbus.gain.linearRampToValueAtTime(0.08, t + 0.15); mbus.gain.setValueAtTime(0.08, t + sec); mbus.gain.linearRampToValueAtTime(0.55, t + sec + 1.2);
  }

  const SOUNDS = {
    // the victory: a rising call, a full chord with drum and cymbal; three stars add a sparkling run
    fanfare(t, stars) {
      duck(t, 2.6);
      const call = [392, 523.25, 659.25], chord = [523.25, 659.25, 783.99, 1046.5];
      call.forEach((f, i) => brass(f, t + i * 0.11, 0.1, 0.075));
      brass(783.99, t + 0.33, 0.16, 0.08);
      chord.forEach(f => brass(f, t + 0.55, 1.1, 0.06));
      brass(261.63, t + 0.55, 1.1, 0.07);
      timpani(t + 0.55, 98, 0.5); timpani(t + 0.33, 130.8, 0.3);
      cymbal(t + 0.55, 0.16, 1.4);
      if (stars >= 3) [1318.5, 1568, 2093, 2637].forEach((f, i) => bell(f, t + 1.0 + i * 0.07, 0.35));
    },
    // each star of the card lands with a chime a step higher
    star(t, k) { const f = [1046.5, 1318.5, 1568][k | 0] || 1568; bell(f, t, 0.55); tone(f * 2, t, 0.05, 0.3, 'sine', null, 0.9); burst(t, 6000, 1, 0.05, 0.12, 'highpass', 0.6); },
    // a firework: a thin whistle going up, then the crack and a crackle
    rocket(t) { tone(2200, t, 0.025, 0.5, 'sine', 700, 0.4); swish(t, 1200, 3000, 4000, 0.06, 0.5, 2); },
    pop(t) {
      burst(t, 220, 0.6, 0.45, 0.35, 'lowpass', 0.6); tone(70, t, 0.35, 0.4, 'sine', 140, 0.4);
      for (let i = 0; i < 9; i++) burst(t + 0.12 + Math.random() * 0.7, 3500 + Math.random() * 3000, 4, 0.05 + Math.random() * 0.04, 0.03, 'bandpass', 0.6);
    },
    // the magnet: a humming surge that rises and ends in a soft clunk, over a little water
    magnet(t) {
      tone(330, t, 0.16, 0.3, 'sawtooth', 130, 0.3); tone(660, t + 0.02, 0.07, 0.26, 'triangle', 260, 0.4);
      swish(t + 0.04, 500, 1500, 700, 0.22, 0.28, 2); knock(t + 0.24, 1.4, 0.5);
    },
    // a mine: a deep blast, a burst of spray and falling drops
    boom(t) {
      burst(t, 160, 0.5, 0.8, 0.6, 'lowpass', 0.5); tone(52, t, 0.6, 0.7, 'sine', 130, 0.3);
      swish(t + 0.05, 2600, 900, 400, 0.4, 0.8, 0.6);
      for (let i = 0; i < 10; i++) drop(t + 0.35 + Math.random() * 0.6, 500 + Math.random() * 900, 0.3);
    },
    // a shark: a rush of water, then the snap of jaws
    chomp(t) {
      swish(t, 300, 1500, 500, 0.4, 0.3, 1.5);
      burst(t + 0.22, 900, 2, 0.5, 0.08, 'bandpass', 0.3); tone(150, t + 0.22, 0.4, 0.12, 'square', 260, 0.3); burst(t + 0.3, 2400, 3, 0.25, 0.05, 'bandpass', 0.3);
    },
    record(t) { [1046.5, 1568, 2093].forEach((f, i) => tone(f, t + i * 0.06, 0.06, 0.25, 'triangle', null, 0.6)); },
    unlock(t) { tone(900, t, 0.08, 0.06, 'square', 1400, 0.3); burst(t, 2500, 3, 0.15, 0.05, 'bandpass', 0.3); bell(1568, t + 0.08, 0.35); },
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
    current(t) { swish(t, 500, 2200, 900, 0.32, 0.5, 2.5); drop(t + 0.3, 900, 0.4); },
    bridge(t, up) { for (let i = 0; i < 5; i++) burst(t + i * 0.035, 2600 + i * 120, 4, 0.06, 0.02, 'bandpass', 0.3); tone(up ? 300 : 220, t + 0.2, 0.22, 0.1, 'triangle', up ? 220 : 300, 0.4); },
    // a lock chamber filling or emptying: water rushing and gurgling, a low hum rising or falling
    pump(t, up) {
      swish(t, up ? 320 : 1100, up ? 1100 : 320, 600, 0.34, 1.3, 1);
      tone(up ? 96 : 150, t, 1.1, 0.05, 'sine', up ? 150 : 96, 0.4);
      for (let i = 0; i < 6; i++) drop(t + 0.15 + i * 0.17, 520 + Math.random() * 500, 0.22);
    },
    // sand settling over the channel
    silt(t) { swish(t, 2600, 700, 500, 0.2, 0.55, 1); burst(t + 0.05, 1500, 1.2, 0.3, 0.05, 'bandpass', 0.3); tone(110, t + 0.12, 0.3, 0.07, 'sine', 80, 0.3); },
    ferry(t) { for (let i = 0; i < 3; i++) tone(240, t + i * 0.09, 0.05, 0.06, 'triangle', 300, 0.2); },
    ferryTurn(t) { const o = [[220, 0], [277, 0]]; for (const [f] of o) tone(f, t, 0.07, 0.35, 'sawtooth', null, 0.5); SOUNDS.ferry(t + 0.05); },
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

  // ---------- music ----------
  // Two original tunes, played live: "Bosun's Hornpipe" (D major, 4/4, 132 bpm: tuba oom-pah, accordion,
  // a tin whistle the second time round, woodblock on the off-beats, a ship's horn toot at the end) is
  // the main tune; "Harbour Waltz" (G major, 3/4, 96 bpm) comes in between as a breather.
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  function compose(def) {
    const ev = [];
    def.chords.forEach((c, bar) => {
      const [root, tri] = def.ch[c], b0 = bar * def.meter;
      def.accomp(ev, b0, root, tri, bar);
      let t = b0;
      for (const [n, d] of def.mel[bar]) { if (n) ev.push({ b: t, k: 'mel', n, d }); t += d; }
    });
    if (def.extra) def.extra(ev);
    return { ...def, ev: ev.sort((x, y) => x.b - y.b), len: def.chords.length * def.meter, beat: 60 / def.bpm };
  }
  const HORNPIPE = compose({
    name: 'hornpipe', bpm: 132, meter: 4,
    ch: { D: [50, [62, 66, 69]], G: [43, [62, 67, 71]], A: [45, [61, 64, 69]], Bm: [47, [62, 66, 71]], Em: [40, [64, 67, 71]] },
    chords: ['D', 'D', 'G', 'D', 'D', 'D', 'A', 'A', 'D', 'D', 'G', 'D', 'G', 'A', 'D', 'D',
      'G', 'G', 'D', 'D', 'G', 'G', 'A', 'A', 'G', 'G', 'D', 'Bm', 'Em', 'A', 'D', 'D'],
    mel: [
      [[69, .5], [74, .5], [78, .5], [74, .5], [69, .5], [74, .5], [78, .5], [81, .5]],
      [[79, .5], [78, .5], [76, .5], [74, .5], [76, 1], [78, 1]],
      [[71, .5], [74, .5], [79, .5], [74, .5], [71, .5], [74, .5], [79, 1]],
      [[78, 1], [74, .5], [69, .5], [66, 1], [62, 1]],
      [[69, .5], [74, .5], [78, .5], [74, .5], [69, .5], [74, .5], [78, .5], [81, .5]],
      [[83, .5], [81, .5], [79, .5], [78, .5], [76, .5], [78, .5], [79, 1]],
      [[76, .5], [73, .5], [69, .5], [73, .5], [76, .5], [81, .5], [79, .5], [76, .5]],
      [[73, 1], [69, 1], [76, 1], [0, 1]],
      [[69, .5], [74, .5], [78, .5], [74, .5], [69, .5], [74, .5], [78, .5], [81, .5]],
      [[79, .5], [78, .5], [76, .5], [74, .5], [76, 1], [78, 1]],
      [[83, .5], [81, .5], [79, .5], [78, .5], [79, .5], [74, .5], [71, 1]],
      [[69, .5], [66, .5], [69, .5], [74, .5], [78, 1], [0, 1]],
      [[79, .5], [78, .5], [76, .5], [74, .5], [71, .5], [74, .5], [79, 1]],
      [[76, .5], [78, .5], [79, .5], [76, .5], [73, .5], [69, .5], [73, .5], [76, .5]],
      [[74, 1], [69, .5], [66, .5], [69, .5], [74, .5], [78, 1]],
      [[74, 1], [0, 1], [74, .5], [0, .5], [74, .5], [0, .5]],
      [[74, .5], [79, .5], [83, .5], [79, .5], [74, .5], [79, .5], [83, 1]],
      [[81, .5], [79, .5], [78, .5], [79, .5], [76, 1], [74, 1]],
      [[78, .5], [81, .5], [78, .5], [74, .5], [78, .5], [81, .5], [74, 1]],
      [[76, .5], [78, .5], [76, .5], [74, .5], [69, 2]],
      [[71, .5], [74, .5], [79, .5], [83, .5], [81, .5], [79, .5], [78, .5], [79, .5]],
      [[76, 1], [79, 1], [83, 1], [0, 1]],
      [[81, .5], [79, .5], [78, .5], [76, .5], [73, .5], [76, .5], [81, 1]],
      [[79, .5], [78, .5], [76, .5], [73, .5], [69, 2]],
      [[74, .5], [79, .5], [83, .5], [79, .5], [74, .5], [79, .5], [83, 1]],
      [[81, .5], [79, .5], [78, .5], [79, .5], [76, 1], [74, 1]],
      [[78, .5], [81, .5], [78, .5], [74, .5], [78, .5], [81, .5], [74, 1]],
      [[74, .5], [78, .5], [83, .5], [78, .5], [74, 1], [71, 1]],
      [[76, .5], [79, .5], [83, .5], [79, .5], [76, 1], [79, 1]],
      [[81, .5], [79, .5], [78, .5], [76, .5], [74, .5], [73, .5], [71, .5], [73, .5]],
      [[74, 1], [78, .5], [81, .5], [78, .5], [74, .5], [69, 1]],
      [[74, .5], [69, .25], [69, .25], [71, .5], [69, .5], [0, .5], [73, .5], [74, 1]],
    ],
    accomp(ev, b0, root, tri) {
      ev.push({ b: b0, k: 'tuba', n: root }); ev.push({ b: b0 + 2, k: 'tuba', n: root + 7 > 52 ? root - 5 : root + 7 });
      ev.push({ b: b0 + 1, k: 'stab', n: tri }); ev.push({ b: b0 + 3, k: 'stab', n: tri });
      ev.push({ b: b0 + 1, k: 'tick' }); ev.push({ b: b0 + 3, k: 'tick' }); ev.push({ b: b0 + 3.5, k: 'tick', soft: true });
    },
    extra(ev) { ev.push({ b: 31 * 4 + 3, k: 'horn' }); ev.push({ b: 15 * 4 + 3, k: 'slide' }); },
  });
  const WALTZ = compose({
    name: 'waltz', bpm: 96, meter: 3,
    ch: { G: [43, [59, 62, 67]], C: [48, [60, 64, 67]], D: [50, [57, 62, 66]], D7: [50, [60, 62, 66]], Em: [52, [59, 64, 67]], Am: [45, [57, 60, 64]] },
    chords: ['G', 'G', 'C', 'G', 'D', 'D7', 'G', 'G', 'G', 'Em', 'C', 'G', 'Am', 'D', 'G', 'G',
      'C', 'C', 'G', 'G', 'Am', 'D', 'G', 'D', 'C', 'C', 'G', 'Em', 'Am', 'D', 'G', 'G'],
    mel: [
      [[74, 2], [71, 1]], [[67, 1], [69, 1], [71, 1]], [[72, 2], [76, 1]], [[74, 3]],
      [[69, 2], [66, 1]], [[69, 1], [71, 1], [72, 1]], [[71, 2], [69, 1]], [[67, 3]],
      [[74, 2], [71, 1]], [[76, 1], [74, 1], [71, 1]], [[72, 2], [76, 1]], [[74, 1], [71, 1], [67, 1]],
      [[69, 1], [72, 1], [76, 1]], [[74, 1], [72, 1], [69, 1]], [[71, 1.5], [69, .5], [71, 1]], [[67, 3]],
      [[76, 2], [79, 1]], [[76, 1], [74, 1], [72, 1]], [[74, 2], [71, 1]], [[67, 2], [71, 1]],
      [[72, 2], [76, 1]], [[74, 1], [72, 1], [69, 1]], [[71, 2], [74, 1]], [[69, 3]],
      [[76, 2], [79, 1]], [[79, 1], [76, 1], [72, 1]], [[74, 2], [71, 1]], [[76, 1], [74, 1], [71, 1]],
      [[72, 1], [71, 1], [69, 1]], [[66, 1], [69, 1], [74, 1]], [[71, 2], [69, 1]], [[67, 3]],
    ],
    accomp(ev, b0, root, tri, bar) {
      ev.push({ b: b0, k: 'bass', n: bar % 2 ? root + 7 - (root + 7 > 52 ? 12 : 0) : root });
      ev.push({ b: b0 + 1, k: 'chord', n: tri }); ev.push({ b: b0 + 2, k: 'chord', n: tri });
      if (bar % 4 === 3) ev.push({ b: b0 + 2.5, k: 'chord', n: tri, soft: true });
    },
  });
  const PLAYLIST = [HORNPIPE, HORNPIPE, WALTZ];

  let mbus = null;
  function mroute(node, wetAmt) { node.connect(mbus); if (wetAmt) { const w = ctx.createGain(); w.gain.value = wetAmt; node.connect(w); w.connect(wet); } }
  function reed(n, t, len, peak, bright, staccato) { // accordion: two detuned reeds and a low one, with bellows vibrato
    const f = hz(n), g = ctx.createGain(), lp = ctx.createBiquadFilter(), vib = ctx.createOscillator(), vg = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = bright; lp.Q.value = 0.6;
    vib.frequency.value = 5.6; vg.gain.value = f * 0.004; vib.connect(vg);
    const end = t + len * (staccato ? 0.7 : 0.94);
    for (const [type, mul, det, amp] of [['sawtooth', 1, -8, 0.5], ['sawtooth', 1, 8, 0.5], ['square', 0.5, 0, 0.2]]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type; o.frequency.value = f * mul; o.detune.value = det; vg.connect(o.frequency);
      og.gain.value = amp; o.connect(og); og.connect(lp); o.start(t); o.stop(end + 0.1);
    }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.025);
    g.gain.setValueAtTime(peak * 0.85, Math.max(t + 0.03, end - 0.03)); g.gain.exponentialRampToValueAtTime(0.0001, end + 0.06);
    lp.connect(g); mroute(g, 0.3); vib.start(t); vib.stop(end + 0.1);
  }
  function whistle(n, t, len) { // tin whistle: a pure tone with a breathy edge
    const f = hz(n + 12), o = ctx.createOscillator(), g = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
    o.frequency.value = f; vib.frequency.value = 6; vg.gain.value = f * 0.006; vib.connect(vg); vg.connect(o.frequency);
    const end = t + len * 0.8;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.02); g.gain.setValueAtTime(0.045, Math.max(t + 0.03, end - 0.03)); g.gain.exponentialRampToValueAtTime(0.0001, end + 0.05);
    o.connect(g); mroute(g, 0.4); o.start(t); vib.start(t); o.stop(end + 0.08); vib.stop(end + 0.08);
    const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
    src.buffer = noise; bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 3; env(ng, t, 0.01, 0.012, len * 0.6);
    src.connect(bp); bp.connect(ng); mroute(ng, 0.2); src.start(t, Math.random() * 2); src.stop(t + len);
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
  function tuba(n, t) { // round brass bass with a little "puh" at the start, an octave up so phones can play it
    const f = hz(n + 12), o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f / 2;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(1600, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.25); lp.Q.value = 2;
    const g2 = ctx.createGain(); g2.gain.value = 0.6;
    o.connect(lp); o2.connect(g2); g2.connect(g); lp.connect(g);
    env(g, t, 0.012, 0.12, 0.26); mroute(g, 0.15);
    o.start(t); o2.start(t); o.stop(t + 0.35); o2.stop(t + 0.35);
  }
  function tick(t, soft) { burst(t, 1900, 6, soft ? 0.05 : 0.11, 0.025, 'bandpass', 0.15); }
  function horn(t) { // two-tone ship's horn
    for (const [n, dt] of [[50, 0], [57, 0]]) {
      const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = hz(n + 12); lp.type = 'lowpass'; lp.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t + dt); g.gain.exponentialRampToValueAtTime(0.06, t + dt + 0.05); g.gain.setValueAtTime(0.06, t + 0.32); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(lp); lp.connect(g); mroute(g, 0.5); o.start(t); o.stop(t + 0.5);
    }
  }
  function slide(t) { // a slide whistle going up
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(1900, t + 0.35);
    env(g, t, 0.03, 0.04, 0.34); o.connect(g); mroute(g, 0.4); o.start(t); o.stop(t + 0.42);
  }
  function playEvent(song, e, t, round) {
    const len = (e.d || 1) * song.beat;
    switch (e.k) {
      case 'mel':
        if (song.name === 'waltz') { if (Math.floor(round / PLAYLIST.length) % 2) musicBox(e.n, t); else reed(e.n, t, len * 0.98, 0.08, 2300, false); }
        else { reed(e.n, t, len, 0.07, 3400, true); if (round % PLAYLIST.length === 1) whistle(e.n, t, len); }
        break;
      case 'tuba': tuba(e.n, t); break;
      case 'stab': e.n.forEach(n => reed(n - 12, t, song.beat * 0.45, 0.028, 2000, true)); break;
      case 'tick': tick(t, e.soft); break;
      case 'horn': horn(t); break;
      case 'slide': slide(t); break;
      case 'bass': pluckNote(e.n, t, 0.16, 0.5); pluckNote(e.n + 12, t, 0.04, 0.3); break;
      case 'chord': e.n.forEach((n, i) => pluckNote(n, t + i * 0.012, e.soft ? 0.025 : 0.045, 0.28)); break;
    }
  }
  let mus = null, played = 0;
  function musicStart() {
    if (mus || !ctx || !A.music || document.hidden || hushes.size) return;
    if (!mbus) { mbus = ctx.createGain(); mbus.connect(out); }
    mbus.gain.cancelScheduledValues(ctx.currentTime);
    mbus.gain.setValueAtTime(0.0001, ctx.currentTime); mbus.gain.exponentialRampToValueAtTime(0.55, ctx.currentTime + 2);
    mus = { song: PLAYLIST[played % PLAYLIST.length], start: ctx.currentTime + 0.3, i: 0 };
    const step = () => {
      if (!mus) return;
      if (ctx.state === 'running') {
        const horizon = ctx.currentTime + 0.3;
        for (;;) {
          const sg = mus.song, e = sg.ev[mus.i], t = mus.start + e.b * sg.beat;
          if (t > horizon) break;
          if (t > ctx.currentTime - 0.05) playEvent(sg, e, t, played);
          if (++mus.i >= sg.ev.length) { // next tune in the playlist, one bar's breath later
            mus.start += (sg.len + sg.meter) * sg.beat; played++;
            mus.song = PLAYLIST[played % PLAYLIST.length]; mus.i = 0;
          }
        }
      } else mus.start += 0.1;
      mus.timer = setTimeout(step, 90);
    };
    step();
  }
  function musicStop() {
    if (!mus) return;
    clearTimeout(mus.timer); mus = null;
    if (mbus) { const t = ctx.currentTime; mbus.gain.cancelScheduledValues(t); mbus.gain.setValueAtTime(mbus.gain.value, t); mbus.gain.linearRampToValueAtTime(0, t + 0.4); }
  }
  A.musicPlaying = () => !!mus;
  A.setMusic = on => { A.music = on; if (on) { init(); musicStart(); } else { musicStop(); if (!A.sound && keeper) keeper.pause(); } };
  A.ambient = on => { if (on && !A.sound) return; if (on) init(); ambient(on); if (!on && !A.music && keeper) keeper.pause(); };

  A.play = function (name, arg, delay) {
    if (!A.sound || !SOUNDS[name]) return;
    if (!init()) return;
    try { SOUNDS[name](ctx.currentTime + 0.005 + (delay || 0), arg); } catch (e) { /* audio is best effort */ }
  };
  A.unlock = function () { if (A.sound || A.music) { init(); if (A.sound) ambient(true); musicStart(); } };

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
  // Nothing sounds from a pocket. In the background the whole audio engine is suspended (stopping the
  // music alone is not enough: the water keeps lapping, and on iPhone the 'playback' session lets it be
  // heard behind other apps). Back in front it wakes again.
  function rest() { away = true; musicStop(); if (keeper) keeper.pause(); if (ctx && ctx.state === 'running') ctx.suspend().catch(() => { /* already stopped */ }); }
  function wake() { if (document.hidden) return; away = false; if (ctx && (A.sound || A.music)) { init(); musicStart(); } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); else wake(); });
  window.addEventListener('pagehide', rest);
  window.addEventListener('pageshow', wake);
  document.addEventListener('freeze', rest);
  A.state = () => (ctx ? ctx.state : 'none');
  // Silence that the in-game switches cannot override. Everything resumes when the last reason is gone.
  A.hush = (why, on) => {
    if (on) { hushes.add(why); musicStop(); if (keeper) keeper.pause(); if (ctx && ctx.state === 'running') ctx.suspend().catch(() => { /* stopped */ }); }
    else if (hushes.delete(why) && !hushes.size) { if (ctx && (A.sound || A.music) && init()) { if (A.sound) ambient(true); musicStart(); } }
  };
  // iPhones may leave the audio 'interrupted' after another app: any touch brings it back
  const touchWake = () => { if (ctx && ctx.state !== 'running' && !away && !document.hidden && !hushes.size && (A.sound || A.music)) ctx.resume().catch(() => { /* later */ }); };
  document.addEventListener('touchend', touchWake, { passive: true });
  document.addEventListener('click', touchWake);

  window.CSAudio = A;
})();

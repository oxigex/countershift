/* COUNTERSHIFT — screens and game flow. Rules: engine.js · view: board.js · sound: audio.js */
window.CSPlatform.ready.then(function () {
  'use strict';
  const PF = window.CSPlatform, I18N = window.CSI18N;
  const E = window.CS, AU = window.CSAudio, TG = window.TUG;
  // two kinds of puzzle: the classic boats moved with Forward / Back, and the tugboat that pushes barges
  const SETS = { classic: window.LEVELS || [], tug: window.TUG_LEVELS || [] };
  for (const l of SETS.tug) l.len = l.pushes;
  let mode = 'classic', LEVELS = SETS.classic;
  // the 3D harbour when the browser can draw it (scene3d.js), the painted 2D one otherwise (board.js)
  const B3 = window.CSBoard3D && window.CSBoard3D.supported() ? window.CSBoard3D : null;
  const Board = B3 || window.CSBoard;
  if (B3) document.body.classList.add('three');
  const $ = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const qs = new URLSearchParams(location.search);
  if (!PF.portal) { // test switches, never in the portal build
    if (qs.has('dev')) localStorage.setItem('cs.dev', qs.get('dev') === '1' ? '1' : '0');
    // ?hepsi unlocks every level for looking around (remembered on this device); ?hepsi=0 locks them again
    if (qs.has('hepsi')) localStorage.setItem('cs.all', qs.get('hepsi') === '0' ? '0' : '1');
  }
  const DEV = !PF.portal && localStorage.getItem('cs.dev') === '1';
  // deneme.html: a handful of sample levels, all open, with its own save, to judge difficulty by playing
  const TEST = !!window.CS_TEST;
  const ALL = true; // every level is open: the player chooses freely

  // ---------- language: English unless the player picked another, or CrazyGames reports theirs ----------
  const codeOf = tag => { const c = String(tag || '').toLowerCase().split(/[-_]/)[0]; const k = c === 'tl' ? 'fil' : c === 'in' ? 'id' : c; return I18N.s[k] ? k : null; };
  const lang = codeOf(qs.get('lang')) || codeOf(PF.get('cs.lang')) || codeOf(PF.locale) || 'en';
  document.documentElement.lang = lang;
  document.documentElement.dir = I18N.rtl.includes(lang) ? 'rtl' : 'ltr';
  const index = new Map(I18N.keys.map((k, i) => [k, i]));
  const t = (k, ...a) => { const i = index.get(k); const v = i == null ? k : (I18N.s[lang][i] || I18N.s.en[i]); return v.replace(/\{(\d)\}/g, (_, n) => a[n]); };

  // a sentence about n things: some languages word it differently for exactly one
  const tn = (k, one, n) => (n === 1 ? t(one) : t(k, n));

  // One neighbourhood of the canal town per 20-level district; each has its own light and colours.
  const CH_LEN = 10; // levels per district: five districts of ten; fewer, and every one of them hard
  const chapterOf = id => Math.floor((id - 1) / CH_LEN);
  const districts = t('chapters').split('|');
  // the tugboat's five districts are other quarters of the town, with their own names and colours
  const CO = () => (mode === 'tug' ? 5 : 0);
  const chapName = c => (c >= 5 ? t('treasureIsle') : districts[(c + CO()) % districts.length]);

  // ---------- save ----------
  const SAVE = TEST ? 'countershift.deneme.v4' : 'countershift.save.v1';
  let save = null;
  try { save = JSON.parse(PF.get(SAVE)); } catch (e) { save = null; }
  save = save || {};
  // v10: two kinds of puzzle with fifty levels each (the hardest of the former hundred, and new ones). The
  // old results do not fit them; the settings stay.
  if (save.v !== 10) save = { sound: save.sound !== false, music: save.music !== false, haptics: save.haptics !== false, tips: {}, v: 10, mode: 'classic', m: {} };
  const persist = () => PF.set(SAVE, JSON.stringify(save));
  persist();
  const prog = k => save.m[k] || (save.m[k] = { current: 1, best: {}, hints: {}, stats: {} });
  const PG = () => prog(mode); // the progress of the kind being played
  const stat = id => PG().stats[id] || (PG().stats[id] = { plays: 0, restarts: 0, undos: 0, hints: 0, solves: 0, firstSolveMs: null });
  const resume = () => Math.max(1, Math.min(PG().current || 1, LEVELS.length)); // where "continue" goes
  function setMode(k) {
    if (!SETS[k] || !SETS[k].length || (k === 'tug' && !B3)) return false;
    mode = k; LEVELS = SETS[k]; save.mode = k; persist();
    return true;
  }
  setMode(save.mode || 'classic');
  save.seenCh = save.seenCh || {};

  // ---------- the journey ----------
  // 100 levels of each kind in five districts; beyond them, a treasure level for every district of the
  // other kind that is finished. A district is finished when its finale is solved, and lights one of the
  // town's ten festival lanterns: the goal of the story (not its end).
  const MAIN = 5 * CH_LEN;
  const other = k => (k === 'tug' ? 'classic' : 'tug');
  const districtDone = (k, c) => !!prog(k).best[c * CH_LEN + CH_LEN];
  const lanternsLit = () => ['classic', 'tug'].reduce((n, k) => n + [0, 1, 2, 3, 4].filter(c => districtDone(k, c)).length, 0);
  const canPlayIn = (k, id) => id <= MAIN || districtDone(other(k), id - MAIN - 1);
  const canPlay = id => canPlayIn(mode, id);
  // the light of each district: morning, noon, sunset, rain, night; mist, clear, dusk, snow, storm
  const WEATHERS = ['morning', 'clear', 'golden', 'rain', 'night', 'mist', 'clear', 'dusk', 'snow', 'storm'];
  // what lies around the basin: the world changes with the journey (scene3d.js THEMES)
  const THEME_BY_DISTRICT = {
    classic: ['harbour', 'canal', 'reef', 'pirate', 'fortress'],
    tug: ['dock', 'harbour', 'pirate', 'reef', 'fortress'],
  };
  const themeOf = id => (id > MAIN ? 'pirate' : THEME_BY_DISTRICT[mode === 'tug' ? 'tug' : 'classic'][chapterOf(id)]);
  const weatherOf = id => (id > MAIN ? 'golden' : WEATHERS[chapterOf(id) + (mode === 'tug' ? 5 : 0)]);
  // the next level to suggest: the other kind than the last one played, a treasure first if one waits
  function nextUp() {
    const last = save.lastMode || 'tug';
    for (const k of [other(last), last]) {
      if (!SETS[k].length || (k === 'tug' && !B3)) continue;
      for (let id = MAIN + 1; id <= SETS[k].length; id++) if (canPlayIn(k, id) && !prog(k).best[id]) return [k, id];
      for (let id = 1; id <= Math.min(MAIN, SETS[k].length); id++) if (!prog(k).best[id]) return [k, id];
    }
    return null;
  }
  const lanternRow = () => { const n = lanternsLit(); return `<div class="lanterns" aria-label="${t('lanterns', n)}">${Array.from({ length: 10 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}<b>${t('lanterns', n)}</b></div>`; };
  AU.sound = save.sound; AU.music = save.music; AU.haptics = save.haptics;
  PF.onMute = m => AU.hush('platform', m);
  if (PF.muted) AU.hush('platform', true);

  // ---------- screens ----------
  function show(id) {
    for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
    window.scrollTo(0, 0);
    if (id === 'menu') startDemo(); else stopDemo();
    if (id !== 'game') PF.gameplay(false);
    guard();
  }
  // The phone's back button (and the browser's) steps back inside the game: card → level → map → menu.
  // One guard entry sits on the history while there is somewhere to go back to; at the menu it is let go.
  function guard() {
    const need = $('menu').hidden || !$('sheet').hidden;
    if (need && !(history.state && history.state.cs)) history.pushState({ cs: 1 }, '');
  }
  window.addEventListener('popstate', () => {
    if (!$('sheet').hidden) { const card = $('sheet').classList.contains('card'); closeSheet(); if (card && won) showMap(); }
    else if (!$('game').hidden) showMap();
    else if (!$('map').hidden) show('menu');
    guard();
  });

  function openSheet(html, cls) {
    $('sheetBody').innerHTML = html;
    $('sheet').className = cls || '';
    $('sheet').hidden = false;
    requestAnimationFrame(() => $('sheet').classList.add('in'));
    AU.play('page');
    if (!$('game').hidden) PF.gameplay(false);
    guard();
  }
  function closeSheet() {
    $('sheet').hidden = true; $('sheet').classList.remove('in');
    if (!$('game').hidden && lv && !won) PF.gameplay(true);
  }

  // ---------- menu ----------
  let demo = null, demoTimer = 0, demoRun = 0;
  function renderMenu() {
    $('mTag').textContent = t('tagline');
    const nu = nextUp();
    $('mNext').hidden = !nu;
    if (nu) { $('mNext').querySelector('b').textContent = t('nextUp'); $('mNext').querySelector('span').textContent = `${t('mode_' + nu[0])} · ${nu[1] > MAIN ? t('treasureIsle') : t('level', nu[1])}`; $('mNext').classList.toggle('tugbtn', nu[0] === 'tug'); }
    $('mLanterns').innerHTML = lanternRow() + (lanternsLit() >= 10 ? `<p>${t('festival')}</p>` : '');
    const line = k => t('modeLine', Math.min(prog(k).current || 1, SETS[k].length), starsOf(k), SETS[k].length * 3);
    $('mPlay').querySelector('b').textContent = t('mode_classic');
    $('mPlay').querySelector('span').textContent = line('classic');
    $('mTug').querySelector('b').textContent = t('mode_tug');
    $('mTug').querySelector('span').textContent = line('tug');
    $('mTug').hidden = !B3 || !SETS.tug.length;
    $('mRules').textContent = t('rules');
    $('mSettings').textContent = t('settings');
    const solved = Object.keys(prog('classic').best).length + (B3 ? Object.keys(prog('tug').best).length : 0);
    $('mFoot').textContent = t('foot', solved, SETS.classic.length + (B3 ? SETS.tug.length : 0));
  }

  // A small tray on the title screen plays level 2 by itself.
  function startDemo() {
    renderMenu();
    const DEMO = SETS.classic;
    if (!DEMO[1]) return;
    const lv = DEMO[1], L = E.parse(lv), s0 = E.initState(L);
    if (!demo) demo = new Board($('demo'), B3 ? { canvas: $('menu3d') } : { scene: $('menuScene'), water: $('menuWater') });
    demo.setPalette(chapterOf(prog('classic').current || 1));
    demo.setLevel(lv, L, s0);
    const fit = () => { const st = document.querySelector('.demo-stage'); demo.layout(st.clientWidth - 8, st.clientHeight - 8); };
    fit(); demo.dropIn();
    const run = ++demoRun;
    const loop = async () => {
      let s = s0;
      demo.clearCheer(); demo.update(s0, { kind: 'restart' }); demo.setSelected(0);
      await wait(1300);
      for (const m of lv.solution) {
        if (run !== demoRun) return;
        const [r, sg] = E.parseMove(m), res = E.step(L, s, r, sg);
        s = res.s; demo.update(s, { kind: 'move', rep: r, sign: sg });
        await wait(800);
      }
      if (run !== demoRun) return;
      await demo.celebrate();
      await wait(1600);
      if (run === demoRun) demoTimer = setTimeout(loop, 0);
    };
    loop();
    startDemo.fit = fit;
  }
  function stopDemo() { demoRun++; clearTimeout(demoTimer); }

  // ---------- the map: a walk winding up through the town, one stop per level ----------
  // Level 1 is at the bottom. The map shows the neighbourhoods reached so far and the next one
  // under fog; the fog lifts when its first level opens. Only bands near the view are drawn.
  const STEP = 96, PAD_TOP = 250, PAD_BOT = 250, MA = window.CSMapArt;
  const NCH = () => Math.ceil(LEVELS.length / CH_LEN);
  // stars: the fewest moves (or pushes) for three, half the spare room for two, within the limit for one
  const starsIn = (k, id) => {
    const b = prog(k).best[id], l = SETS[k][id - 1];
    if (!b || !l) return 0;
    const lim = l.limit || Math.ceil(l.len * 1.5);
    return b <= l.len ? 3 : b <= l.len + Math.ceil((lim - l.len) / 2) ? 2 : 1;
  };
  const starsFor = id => starsIn(mode, id);
  function starsOf(k) { let n = 0; for (const id in prog(k).best) n += starsIn(k, +id); return n; }
  const chapRange = c => [c * CH_LEN + 1, Math.min(LEVELS.length, c * CH_LEN + CH_LEN)];
  const reachedChap = () => NCH() - 1;
  const frontier = () => NCH() - 1;
  const fogged = c => !ALL && c > reachedChap();
  let mapLast = LEVELS.length;
  const mapH = () => PAD_TOP + PAD_BOT + (mapLast - 1) * STEP;
  function nodeXY(i, W) { // i: level id
    const amp = Math.min(W * .2, 130), t = i * .55;
    return [W / 2 + amp * Math.sin(t) + amp * .25 * Math.sin(t * 2.3 + 1), mapH() - PAD_BOT - (i - 1) * STEP];
  }
  function mrng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
  function smooth(pts) { // Catmull-Rom through the points as cubic Béziers
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d;
  }
  // how far the land reaches into the map at height y (map coordinates) on side 0 (left) or 1 (right)
  const coastW = (y, side, W) => Math.min(W * .2, W * (.125 + .035 * Math.sin(y / 173 + side * 2.1) + .022 * Math.sin(y / 71 + side * 4.3)));
  const mix = (a, b) => { const p = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)), x = p(a), y = p(b); return '#' + x.map((v, k) => Math.round((v + y[k]) / 2).toString(16).padStart(2, '0')).join(''); };
  function chapStars(c) { const [a, b] = chapRange(c); let n = 0; for (let i = a; i <= b; i++) n += starsFor(i); return n; }
  const SVG_STORM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.6 1.5A3.5 3.5 0 0 1 17.5 15z" fill="#4a3a6a"/><path d="M13 12l-4 6h3l-2 5 6-8h-3l2-3z" fill="#ffd84a"/></svg>';
  const SVG_CROWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18l2-11 5 5 2-8 2 8 5-5 2 11z" fill="#ffd84a" stroke="#a5720f" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const SVG_LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2" fill="#8a5a2a"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="#8a5a2a" stroke-width="2.6"/></svg>';
  const SAILER = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4v24" stroke="#4a2f1c" stroke-width="2"/><path d="M21 5l12 20H21z" fill="#fbf4e6"/><path d="M19 9L9 25h10z" fill="#f0e2c8"/><path d="M6 28h28l-5 6H11z" fill="#b0603a"/></svg>';
  let revealChap = -1, freshId = 0, seenUnlock = null;
  function bandHTML(c, W) {
    const cc = c >= 5 ? 14 : c + CO(), th = MA.theme(cc), prev = MA.theme(Math.max(0, cc - 1)), next = MA.theme(cc + 1), r = mrng(cc * 977 + 13);
    const fog = fogged(c), [first, last0] = chapRange(c), last = fog ? Math.min(last0, mapLast) : last0, isTop = c === frontier();
    const top = nodeXY(last, W)[1] - STEP / 2 - (isTop ? PAD_TOP : 0), bottom = nodeXY(first, W)[1] + STEP / 2 + (c === 0 ? PAD_BOT : 0);
    const H = bottom - top, glowy = MA.glowy(th);
    let svg = `<svg class="band-art" width="${W}" height="${H}" viewBox="0 ${top} ${W} ${H}" aria-hidden="true">${MA.DEFS}`;
    svg += `<rect x="0" y="${top}" width="${W}" height="${H}" fill="url(#mwave)" opacity="${glowy ? .35 : .6}"/>`;
    for (let k = 0; k < H / 90; k++) { const x = r() * W, y = top + r() * H; svg += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}q7 -5 14 0t14 0" class="wv"/>`; }
    if (glowy) for (let k = 0; k < H / 60; k++) svg += `<circle cx="${(r() * W).toFixed(0)}" cy="${(top + r() * H).toFixed(0)}" r="${(1 + r() * 1.4).toFixed(1)}" fill="#fff6d0"><animate attributeName="opacity" values=".2;1;.2" dur="${(2 + r() * 3).toFixed(1)}s" repeatCount="indefinite"/></circle>`;
    // the landmark stands where the walk swings furthest to one side, on the shore of the other side
    let li = first + 10, lx = 0;
    for (let i = first + 5; i <= last - 5; i++) { const dx = Math.abs(nodeXY(i, W)[0] - W / 2); if (dx > lx) { lx = dx; li = i; } }
    const [px, py] = nodeXY(li, W), ls = Math.min(1.2, Math.max(.9, W / 400)), lmSide = px < W / 2 ? 1 : 0;
    const lmX = lmSide ? W - 74 * ls : 74 * ls, lmY = py + 46;
    // the banks of the canal: their width wanders, and one side swells out to carry the landmark
    const land = (y, side) => coastW(y, side, W) + (fog || side !== lmSide ? 0 : Math.max(0, 150 * ls + 6 - coastW(lmY - 50, side, W)) * Math.exp(-Math.pow((y - lmY + 50) / 150, 2)));
    const pathX = y => nodeXY((mapH() - PAD_BOT - y) / STEP + 1, W)[0];
    for (const side of [0, 1]) {
      const pts = []; for (let y = top - 30; y <= bottom + 30; y += 14) pts.push([y, land(y, side)]);
      svg += MA.shore(side, pts, W, th);
    }
    // little islets in the wider stretches of water
    for (let y = top + 80; y < bottom - 60; y += 200 + r() * 160) {
      const side = r() < .5 ? 0 : 1, pxx = pathX(y), sw = land(y, side), x = side ? (pxx + W - sw) / 2 : (sw + pxx) / 2;
      if (Math.abs(x - pxx) > 46 && (side ? W - sw - x : x - sw) > 30) svg += MA.island(r, x, y, 13 + r() * 8, cc);
    }
    // the banks' houses, trees and piers
    for (const side of [0, 1]) {
      for (let y = top + 10 + r() * 30; y < bottom; y += 34 + r() * 22) {
        const w = land(y, side); if (w < 26) continue;
        if (!fog && side === lmSide && Math.abs(y - lmY + 50) < 190) continue;
        const x = side ? W - w + 12 + r() * 4 : w - 12 - r() * 4;
        if (Math.abs(x - pathX(y)) < 40) continue;
        const kind = r(); svg += MA.prop(kind < .62 ? 'house' : kind < .85 ? 'tree' : th.props[Math.floor(r() * th.props.length)], x, y, 52 + r() * 10, r, th);
        if (w > 50 && r() < .5) svg += MA.prop(r() < .6 ? 'tree' : 'house', side ? x + 24 : x - 24, y - 14, 44, r, th);
      }
      for (let y = top + 120 + r() * 160; y < bottom - 60; y += 300 + r() * 220) {
        const w = land(y, side), ex = side ? W - w : w, len = 30 + r() * 10, dir = side ? -1 : 1;
        if (!fog && side === lmSide && Math.abs(y - lmY + 50) < 220) continue;
        if (Math.abs(ex + dir * (len + 14) - pathX(y)) < 44 || Math.abs(ex + dir * (len + 14) - pathX(y + 14)) < 44) continue;
        svg += MA.pier(ex - dir * 2, y, dir, len, th, r);
      }
    }
    if (!fog) svg += MA.landmark(cc, lmX, lmY, ls, starsFor(last) > 0 && last % CH_LEN === 0);
    const pts = []; for (let i = Math.max(1, first - 1); i <= Math.min(mapLast, last + 1); i++) pts.push(nodeXY(i, W));
    svg += MA.walk(smooth(pts), th);
    if (c > 0) { const a = nodeXY(first - 1, W), b = nodeXY(first, W); svg += MA.gate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 10, cc, !fog); }
    svg += '</svg>';
    const edgeB = mix(prev.sea, th.sea), edgeT = mix(th.sea, next.sea);
    let html = `<div class="band mood-${th.mood}" data-c="${c}" style="top:${top}px;height:${H}px;background:linear-gradient(180deg, ${c === NCH() - 1 ? th.sea : edgeT}, ${th.sea} 14%, ${th.deep} 50%, ${th.sea} 86%, ${c === 0 ? th.sea : edgeB})">${svg}`;
    if (th.mood === 'fog') for (let k = 0; k < 4; k++) html += `<div class="mist" style="top:${(H * (.12 + k * .22)).toFixed(0)}px;animation-delay:${(-k * 6).toFixed(0)}s"></div>`;
    for (let k = 0; k < 2; k++) html += `<div class="cshadow" style="top:${(H * (.15 + k * .45 + r() * .2)).toFixed(0)}px;animation-duration:${(70 + r() * 40).toFixed(0)}s;animation-delay:${(-r() * 90).toFixed(0)}s"></div>`;
    html += `<div class="mgull" style="top:${(H * (.1 + r() * .8)).toFixed(0)}px;animation-duration:${(26 + r() * 16).toFixed(0)}s;animation-delay:${(-r() * 40).toFixed(0)}s"><svg viewBox="0 0 30 14" aria-hidden="true"><path d="M1 8Q8 0 15 8Q22 0 29 8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg></div>`;
    html += `<div class="sailer" style="top:${(H * (.2 + r() * .6)).toFixed(0)}px;animation-duration:${(50 + r() * 30).toFixed(0)}s;animation-delay:${(-r() * 60).toFixed(0)}s">${SAILER}</div>`;
    const [sx, sy] = nodeXY(first, W), signX = sx < W / 2 ? sx + 74 : sx - 74;
    if (fog) {
      // the next neighbourhood: its name and what is waiting, the rest hidden in cloud
      const hasNew = LEVELS.slice(first - 1, last).some(l => MA.icon(l.tip || ''));
      html += `<div class="fogcover">${Array.from({ length: Math.ceil(H / 70) }, () => `<i class="puff" style="left:${(r() * 100 - 20).toFixed(0)}%;top:${(r() * (H - 60) + 40).toFixed(0)}px;width:${(160 + r() * 200).toFixed(0)}px;height:${(110 + r() * 110).toFixed(0)}px;--dx:${((r() - .5) * 300).toFixed(0)}px;animation-delay:${(-r() * 9).toFixed(1)}s"></i>`).join('')}</div>`;
      html += `<div class="sign fog-sign" style="top:${(sy - top - 300).toFixed(0)}px"><i class="lock">${SVG_LOCK}</i><b>${t('chapter', c + 1)}</b><span>${chapName(c)}</span><em>${t('fogHint', first - 1)}</em>${hasNew ? `<em class="new">${t('fogNew')}</em>` : ''}</div>`;
      if (c < NCH() - 1) html += `<div class="fog-more" style="top:${(PAD_TOP * .5).toFixed(0)}px">${tn('fogMore', 'fogMoreOne', NCH() - c - 1)}</div>`;
      return html + '</div>';
    }
    const done = chapStars(c), all = (last - first + 1) * 3;
    html += `<div class="sign chap-sign${done === all ? ' full' : ''}" style="left:${signX}px;top:${sy - top + 8}px"><b>${c >= 5 ? t('mode_' + mode) : t('chapter', c + 1)}</b><span>${chapName(c)}</span><em>★ ${done} / ${all}</em></div>`;
    for (let i = first; i <= last; i++) {
      const [x, y] = nodeXY(i, W), ok = canPlay(i), st = starsFor(i), l = LEVELS[i - 1];
      const boss = i % CH_LEN === 0, ic = MA.icon(l.tip || '');
      const cls = ['node', st ? 'done' : '', i === PG().current ? 'cur' : '', ok ? '' : 'locked', boss ? 'boss' : '', i > MAIN ? 'treasure' : '', l.hard ? 'hard' : '', ic ? 'nw' : '', i === freshId ? 'fresh' : ''].join(' ').replace(/\s+/g, ' ');
      html += `<button class="${cls}" data-level="${i}" style="left:${x}px;top:${y - top}px" ${ok ? '' : 'data-locked="1"'} aria-label="${i > MAIN ? t('treasureIsle') : t('level', i)}"><b>${i > MAIN ? '' : i}</b>`;
      if (st) html += `<span class="nstars">${[1, 2, 3].map(k => `<i class="${k <= st ? 'on' : ''}"></i>`).join('')}</span>`;
      if (ic) html += `<span class="nbadge">${t('newTag')}</span><span class="nicon ${x > W / 2 ? 'l' : 'r'}">${ic}</span>`;
      if (l.hard) html += `<span class="nstorm">${SVG_STORM}</span>`;
      if (boss && i <= MAIN) html += `<span class="ncrown">${SVG_CROWN}</span>`;
      html += '</button>';
    }
    if (c === revealChap) html += `<div class="fogcover lifting">${Array.from({ length: Math.ceil(H / 70) }, () => `<i class="puff" style="left:${(r() * 100 - 20).toFixed(0)}%;top:${(r() * (H - 60) + 40).toFixed(0)}px;width:${(160 + r() * 200).toFixed(0)}px;height:${(110 + r() * 110).toFixed(0)}px;--dx:${((r() - .5) * 400).toFixed(0)}px"></i>`).join('')}</div>`;
    return html + '</div>';
  }
  let mapW = 0, mapRaf = 0, lastMarker = 0, markerMode = '';
  function renderBands(force) {
    // a neighbourhood under fog shows only its first few stops' worth of cloud, then the map ends
    const sc = $('mapScroll'), inner = $('mapInner'), W = sc.clientWidth, fr = frontier(), ml = fogged(fr) ? chapRange(fr)[0] + 4 : chapRange(fr)[1];
    if (force || W !== mapW || ml !== mapLast) {
      mapLast = ml; mapW = W;
      inner.innerHTML = '<div class="marker" id="mapMarker"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8v48" stroke="#4a2f1c" stroke-width="5"/><path d="M52 10l30 12-30 12z" fill="#e2553b"/><path d="M12 60h76l-12 22H24z" fill="#2e6fd0" stroke="#183e7a" stroke-width="4"/><path d="M18 60h64" stroke="#fff" stroke-width="5"/></svg></div>';
      inner.style.height = mapH() + 'px';
    }
    const H = mapH(), y0 = sc.scrollTop, y1 = y0 + sc.clientHeight, want = new Set();
    for (let c = 0; c <= fr; c++) {
      const first = chapRange(c)[0], last = Math.min(chapRange(c)[1], mapLast);
      const top = nodeXY(last, W)[1] - STEP - (c === fr ? PAD_TOP : 0), bottom = nodeXY(first, W)[1] + STEP;
      if (bottom > y0 - 600 && top < y1 + 600) want.add(c);
    }
    for (const b of [...inner.querySelectorAll('.band')]) if (!want.has(+b.dataset.c)) b.remove();
    for (const c of want) if (!inner.querySelector(`.band[data-c="${c}"]`)) inner.insertAdjacentHTML('beforeend', bandHTML(c, W));
    // the chapter name in the header follows the view
    const mid = (y0 + y1) / 2, lv = Math.max(1, Math.min(mapLast, Math.round((H - PAD_BOT - mid) / STEP) + 1));
    $('mapChap').textContent = chapName(chapterOf(lv));
  }
  function placeMarker(id, animate) {
    const m = $('mapMarker'); if (!m) return;
    const [x, y] = nodeXY(id, mapW);
    m.classList.toggle('moving', !!animate);
    m.style.transform = `translate(${x}px, ${y - 58}px)`;
  }
  function mapToast(text) {
    const el = document.createElement('div'); el.className = 'map-toast'; el.textContent = text;
    $('map').appendChild(el); setTimeout(() => el.remove(), 3600);
  }
  function showMap() {
    show('map');
    const sc = $('mapScroll');
    revealChap = -1; freshId = 0; // every level is open: no fog to lift
    if (markerMode !== mode) { lastMarker = 0; markerMode = mode; mapW = 0; }
    $('mapTitle').textContent = t('mode_' + mode);
    for (const b of document.querySelectorAll('#mapTabs button')) { b.classList.toggle('on', b.dataset.mode === mode); b.textContent = t('mode_' + b.dataset.mode); }
    $('mapTabs').hidden = !B3 || !SETS.tug.length;
    renderBands(true);
    const cur = resume(), from = lastMarker && lastMarker !== cur ? lastMarker : cur;
    sc.scrollTop = nodeXY(from, mapW)[1] - sc.clientHeight * .55;
    renderBands();
    placeMarker(from, false);
    if (from !== cur) setTimeout(() => {
      placeMarker(cur, true);
      sc.scrollTo({ top: nodeXY(cur, mapW)[1] - sc.clientHeight * .55, behavior: 'smooth' });
      AU.play('seat', 2);
    }, 450);
    if (revealChap >= 0) {
      const rcName = chapName(revealChap);
      setTimeout(() => { mapToast(t('newDistrict', rcName)); AU.play('win'); }, 700);
      setTimeout(() => { revealChap = -1; }, 3400);
    }
    lastMarker = cur;
    const total = starsOf(mode);
    $('mapStars').textContent = total;
    $('mapPlay').textContent = t('cont', t('level', cur));
  }
  $('mapScroll').addEventListener('scroll', () => { cancelAnimationFrame(mapRaf); mapRaf = requestAnimationFrame(() => renderBands()); }, { passive: true });
  $('mapTabs').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.dataset.mode === mode) return;
    AU.unlock(); AU.play('tap');
    if (setMode(b.dataset.mode)) showMap();
  });
  $('mapInner').addEventListener('click', e => {
    const b = e.target.closest('.node'); if (!b) return;
    AU.unlock();
    if (b.dataset.locked) { AU.play('stuck'); mapToast(t('treasureLocked', +b.dataset.level - MAIN, t('mode_' + other(mode)))); return; }
    AU.play('tap'); load(+b.dataset.level);
  });

  function showSettings(resetArmed) {
    const tog = (k, v) => `<button class="toggle ${v ? 'on' : ''}" data-act="${k}"><span>${t(k)}</span><em>${t(v ? 'on' : 'off')}</em></button>`;
    openSheet(`<h2>${t('settings')}</h2>
      ${tog('sound', save.sound)}${tog('music', save.music)}${tog('haptics', save.haptics)}
      <button class="toggle" data-act="langs"><span>${t('language')}</span><em>${I18N.names.find(n => n[0] === lang)[1]}</em></button>
      <div class="sheet-actions"><button class="btn small ghost" data-act="${resetArmed ? 'resetGo' : 'reset'}">${t(resetArmed ? 'resetSure' : 'reset')}</button>
      <button class="btn small" data-act="close">${t('close')}</button></div>
      ${DEV ? '<p class="fine"><a href="debug.html">Debug</a></p>' : ''}`);
  }
  function showLanguages() {
    openSheet(`<h2>${t('language')}</h2><div class="langs">${I18N.names.map(([c, name]) => `<button class="lang ${c === lang ? 'on' : ''}" data-act="pick" data-lang="${c}" lang="${c}">${name}</button>`).join('')}</div>
      <div class="sheet-actions"><button class="btn small" data-act="close">${t('close')}</button></div>`, 'full');
  }

  // ---------- game ----------
  let lv, L, s0, s, hist, moves, sel, hint, startedAt, won, busy = false, loadNo = 0, undos = 3;
  // the board's own taps and swipes are for the classic boats; the tugboat reads the water itself (below)
  const onTap = i => { if (mode !== 'tug') tapPiece(i); };
  const onSwipe = (i, sign) => { if (mode === 'tug' || won || busy) return; tapPiece(i); move(sign); };
  const board = new Board($('board'), B3 ? { onTap, onSwipe, canvas: $('game3d') } : { onTap, onSwipe, scene: $('gameScene'), water: $('gameWater') });

  // undo steps per try: three on a short level, more on the grand harbours (the number on the button)
  const undoMax = () => { const n = lv ? (lv.len || lv.pushes || 0) : 0; return n >= 80 ? 8 : n >= 50 ? 6 : n >= 25 ? 4 : 3; };

  function load(id) {
    id = Math.max(1, Math.min(LEVELS.length, id | 0));
    if (!canPlay(id)) { showMap(); return; }
    loadNo++; save.lastMode = mode;
    lv = LEVELS[id - 1]; undos = undoMax();
    hist = []; moves = 0; sel = -1; hint = null; won = false; busy = false; startedAt = Date.now();
    PG().current = id; stat(id).plays++; persist();
    closeSheet(); show('game');
    PF.gameplay(true);
    board.setPalette(chapterOf(id) + CO());
    if (board.setWeather) board.setWeather(weatherOf(id));
    if (board.setTheme) board.setTheme(themeOf(id));
    const tug = mode === 'tug', dock = document.querySelector('.dock');
    dock.classList.toggle('tugmode', tug); $('tugPad').hidden = !tug;
    const keys = dock.querySelector('.keys');
    if (keys) keys.innerHTML = (tug ? '<kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd>' : '<kbd>←</kbd><kbd>→</kbd>') + ' <kbd>Z</kbd> <kbd>R</kbd> <kbd>H</kbd>';
    if (tug) { L = null; tugLoad(); dock.classList.remove('has-mag'); $('bMag').hidden = true; }
    else {
      tugStop(); if (board.setMarks) board.setMarks([]);
      L = E.parse(lv); s0 = E.initState(L); s = s0;
      $('bMag').hidden = !L.hasBuoy; dock.classList.toggle('has-mag', L.hasBuoy);
      board.setLevel(lv, L, s);
    }
    fitLabels(); fitBoard(); board.dropIn();
    msg('');
    // the card about a new piece: shown the first time, closed with a tap or the first move, and kept
    // behind the "?" button afterwards
    $('tipText').textContent = lv.tip ? t('tip_' + lv.tip) : '';
    showTip(!!lv.tip && !(save.tips && save.tips[lv.tip]));
    if (lv.limit) msg(tug ? (lv.id <= 8 ? t('tugAsk') : t('limitPushes', lv.limit)) : t('limitMoves', lv.limit), tug && lv.id <= 8 ? 15000 : 4200);
    hud();
    // the first time in a district: its page of the story
    const ck = mode + chapterOf(id);
    if (!save.seenCh[ck]) { save.seenCh[ck] = 1; persist(); chapterCard(chapterOf(id)); }
  }
  function chapterCard(c) {
    const story = c >= 5 ? t('story_x') : t('story_' + (mode === 'tug' ? 't' : 'c') + c);
    openSheet(`<div class="chapcard${mode === 'tug' ? ' tugc' : ''}"><span class="kicker">${c >= 5 ? t('mode_' + mode) : t('mode_' + mode) + ' · ' + t('chapter', c + 1)}</span>
      <h2>${chapName(c)}</h2><p class="story">${story}</p>${lanternRow()}<p class="fine">${t('goal')}</p></div>
      <div class="sheet-actions"><button class="btn primary" data-act="close">${t('startChapter')}</button></div>`);
  }

  function showTip(on) {
    $('tip').classList.toggle('show', on);
    $('tipOpen').hidden = on || !(lv && lv.tip);
  }
  function closeTip() {
    if (!$('tip').classList.contains('show')) return;
    if (lv.tip) { save.tips = save.tips || {}; save.tips[lv.tip] = 1; persist(); }
    showTip(false);
  }

  // words are longer in some languages: shrink a button's text until it fits
  function fitLabels() {
    for (const id of ['bBack', 'bFwd', 'bMag']) {
      const el = $(id); el.style.fontSize = '';
      let size = parseFloat(getComputedStyle(el).fontSize);
      while (el.clientWidth && el.scrollWidth > el.clientWidth + 1 && size > 10) el.style.fontSize = --size + 'px';
    }
  }

  function fitBoard() {
    if (!lv) return;
    const st = $('stage');
    board.layout(st.clientWidth + 14, st.clientHeight - 4);
  }

  const group = i => s[2 * L.n + i];
  function ensureSelection() {
    const r = E.reps(L, s);
    if (r.length === 1) sel = r[0];
  }

  function hud() {
    if (mode === 'tug') { tugHud(); return; }
    ensureSelection();
    board.setSelected(sel >= 0 ? group(sel) : -1);
    const hp = hint && hint.r && hint.r.path;
    board.setHint(hp && hint.tier >= 1 ? hint.r.path[0][0] : -1);
    const hs = hp && hint.tier >= 2 ? hint.r.path[0][1] : null;
    $('bFwd').classList.toggle('glow', hs === 1);
    $('bBack').classList.toggle('glow', hs === -1);
    $('bMag').classList.toggle('glow', hs === 0);
    $('bFwd').classList.toggle('nudge', lv.id === 1 && !lv.limit && moves === 0 && !won);
    $('gChap').textContent = lv.tier ? `Deneme · ${lv.tier}` : chapName(chapterOf(lv.id)) + (lv.id % CH_LEN === 0 ? ' · ' + t('boss') : lv.hard ? ' · ' + t('storm') : '');
    $('gLevel').textContent = t('level', lv.id);
    $('gMoves').textContent = moves;
    $('gMovesLbl').textContent = t(moves === 1 ? 'movesLblOne' : 'movesLbl');
    budgetHud();
    undoHud();
  }

  // A level with a move limit shows the moves (or pushes) left on a big board with one lamp for each,
  // instead of the small counter.
  let budget = null;
  function budgetHud() {
    $('gMoves').parentNode.style.visibility = lv.limit ? 'hidden' : '';
    if (!lv.limit) { if (budget) budget.hidden = true; return; }
    if (!budget) {
      budget = document.createElement('div');
      budget.id = 'budget';
      budget.setAttribute('role', 'status');
      document.querySelector('#game > header').appendChild(budget);
    }
    const left = Math.max(0, lv.limit - moves);
    budget.hidden = false;
    budget.className = left === 0 ? 'out' : left <= 3 ? 'low' : '';
    // a lamp for each move while they fit; a gauge for long levels
    const lamps = lv.limit <= 24 ? `<i>${'<u></u>'.repeat(left)}${'<s></s>'.repeat(lv.limit - left)}</i>` : `<i class="gauge"><em style="width:${(100 * left / lv.limit).toFixed(1)}%"></em></i>`;
    budget.innerHTML = `<span>${t(mode === 'tug' ? 'pushesLeft' : 'movesLeft')}</span><b>${left}</b>${lamps}`;
  }

  // undo: three per try, the number on the button
  function undoHud() {
    const b = $('bUndo');
    b.disabled = !hist.length || busy || won || undos <= 0;
    b.dataset.left = undos;
  }

  function tapPiece(i) {
    if (L && L.ferry[i]) { msg(t(L.shark[i] ? 'sharkTap' : 'ferryTap')); return; }
    if (won || busy) return;
    AU.unlock();
    const before = sel >= 0 ? group(sel) : -1;
    sel = i;
    if (group(i) !== before) { AU.play('select'); AU.vibe(6); }
    msg(''); hud();
  }

  function seatedSet(st) { const r = []; for (let i = 0; i < L.n; i++) if (st[i] === L.tgt[i]) r.push(i); return r; }

  function move(sign) {
    if (won || busy || !L) return;
    AU.unlock();
    if (lv.limit && moves >= lv.limit) { outOfMoves(); return; }
    ensureSelection();
    if (sel < 0) { msg(t('pick')); AU.play('stuck'); AU.vibe([10, 40, 10]); return; }
    closeTip();
    const rep = group(sel), r = E.step(L, s, rep, sign);
    if (!r && L.boom) { wreck(L.boom, rep, sign); return; }
    if (!r) { board.bump(rep, sign); AU.play('stuck'); AU.vibe([10, 40, 10]); msg(t('stuck')); return; }
    const prev = s;
    hist.push({ s, moves }); s = r.s; moves++; hint = null; msg('');
    board.update(s, { kind: 'move', rep, sign });
    AU.play(sign ? 'move' : 'magnet', rep);
    if (r.ev & (E.EV.SLIP | E.EV.BLOCK)) AU.play('bump', 0, 0.07);
    if (r.ev & E.EV.ROT) AU.play('rotate', 0, 0.2);
    if (r.ev & E.EV.SPLIT) AU.play('split', 0, 0.2);
    if (r.ev & E.EV.CURRENT) AU.play('current', 0, 0.14);
    if (L.hasBridge) AU.play('bridge', E.bridgeUp(L, r.s) ? 1 : 0, 0.24);
    if (L.ferry.some((f, i) => f && !L.shark[i])) { let turned = false; for (let i = 0; i < L.n; i++) if (L.ferry[i] && prev[L.n + i] !== r.s[L.n + i]) turned = true; AU.play(turned ? 'ferryTurn' : 'ferry', 0, 0.22); }
    if (r.ev & E.EV.LOCK) { // the gates close, the chamber fills or empties, the gates open again
      AU.play('gateClose', 0, 0.1); AU.play('pump', s[L.lockAt] & ~prev[L.lockAt] ? 1 : 0, 0.3); AU.play('gateOpen', 0, 1.5); AU.vibe([10, 60, 14]);
    }
    if (r.ev & E.EV.SILT) { AU.play('silt', 0, 0.25); AU.vibe(12); }
    const g0 = E.gateOpen(L, prev), g1 = E.gateOpen(L, s);
    if (g0 !== g1) AU.play(g1 ? 'gateOpen' : 'gateClose', 0, 0.2);
    const before = seatedSet(prev), after = seatedSet(s);
    const gained = after.filter(i => !before.includes(i)).length, lost = before.filter(i => !after.includes(i)).length;
    if (gained) AU.play('seat', after.length - 1, 0.23);
    else if (lost) AU.play('unseat', 0, 0.1);
    if (gained) setTimeout(() => AU.vibe(16), 220); else AU.vibe(8); // the landing is felt when the boat lands
    if (E.isWin(L, s)) win(); else { hud(); if (lv.limit && moves >= lv.limit) outOfMoves(); }
  }
  // The last move is used and the boats are not home: say so unmistakably, after the boats have landed.
  function outOfMoves() {
    const here = loadNo;
    AU.play('stuck'); AU.vibe([10, 40, 10]);
    setTimeout(() => {
      if (here !== loadNo || won || moves < lv.limit || !$('sheet').hidden || $('game').hidden) return;
      msg('');
      const tug = mode === 'tug';
      openSheet(`<h2>${t(tug ? 'outPushes' : 'outMoves')}</h2><p>${t(tug ? 'outPushesTxt' : 'outMovesTxt', lv.limit)}</p>
        <div class="sheet-actions"><button class="btn primary" data-act="retry">${t('restart')}</button></div>`);
    }, 550);
  }

  // A boat ran onto a mine or into a shark: it is wrecked and the whole level starts over. Nothing to undo.
  function wreck(info, rep, sign) {
    const here = ++loadNo;
    busy = true; moves++; hint = null; hist = [];
    msg(t(info.kind === 'mine' ? 'boomMine' : 'boomShark'));
    if (board.boom) board.boom(info); else board.bump(rep, sign);
    AU.play(info.kind === 'mine' ? 'boom' : 'chomp', 0, 0.18); AU.vibe([40, 60, 120]);
    stat(lv.id).restarts++; stat(lv.id).wrecks = (stat(lv.id).wrecks || 0) + 1; persist();
    hud();
    setTimeout(() => {
      if (here !== loadNo) return; // the player has left or loaded another level meanwhile
      s = s0; moves = 0; sel = -1; won = false; busy = false;
      board.clearCheer(); board.update(s, { kind: 'restart' });
      if (board.dropIn) board.dropIn();
      AU.play('restart'); hud();
    }, 1900);
  }

  function undo() {
    if (mode === 'tug') { tugUndo(); return; }
    if (!hist.length || busy) return;
    if (undos <= 0) { msg(t('noUndo')); AU.play('stuck'); return; }
    undos--;
    const h = hist.pop();
    // under a move limit an undone move stays spent, or the limit would mean nothing
    s = h.s; if (!lv.limit) moves = h.moves; won = false; hint = null;
    board.clearCheer(); board.update(s, { kind: 'undo' });
    AU.play('undo'); AU.vibe(6);
    stat(lv.id).undos++; persist(); closeSheet(); msg(lv.limit ? t('undoSpent') : ''); hud();
  }

  function restart() {
    if (mode === 'tug') { tugRestart(); return; }
    if (busy) return;
    s = s0; hist = []; moves = 0; won = false; hint = null; undos = undoMax();
    board.clearCheer(); board.update(s, { kind: 'restart' });
    AU.play('restart'); AU.vibe(8);
    stat(lv.id).restarts++; persist(); closeSheet(); msg(''); hud();
  }

  // The solved moment is staged, not instant: the last boat lands, every lantern flares with a bell,
  // the lamps and windows of the town light up, and only then the paper card slides up.
  // The solved moment is staged so it feels like a win: the boats ring in one by one, the town lights
  // up to a brass fanfare while fireworks burst over the basin and the camera leans in, then the card
  // comes up: praise, the stars landing one by one with chimes, a new record, the district filling up,
  // the next level unlocking, and confetti for the best results.
  async function win() {
    won = true; busy = true; PF.gameplay(false);
    const id = lv.id, st = stat(id);
    if (!st.solves) st.firstSolveMs = Date.now() - startedAt;
    st.solves++;
    const prevBest = PG().best[id], c = chapterOf(id), litBefore = lanternsLit();
    const chapBefore = chapStars(c);
    const lim = lv.limit || Math.ceil(lv.len * 1.5), perfect = moves <= lv.len;
    const stars = perfect ? 3 : moves <= lv.len + Math.ceil((lim - lv.len) / 2) ? 2 : 1;
    PG().best[id] = Math.min(prevBest || Infinity, moves);
    if (id < LEVELS.length) PG().current = id + 1;
    persist();
    hud();
    PF.completed(100 * (Object.keys(prog('classic').best).length + Object.keys(prog('tug').best).length) / (SETS.classic.length + SETS.tug.length));
    if (id % CH_LEN === 0) PF.happy();
    const finale = id % CH_LEN === 0, record = prevBest && moves < prevBest;
    const newOpen = false, tugged = mode === 'tug', lit = lanternsLit(), newLantern = lit > litBefore;
    if (!(DEV && window.__fast)) { // automated play-throughs skip the show
      await wait(230);
      await board.celebrate(k => { AU.play('cheer', k); AU.vibe(12); }, () => {
        AU.play('fanfare', stars); AU.vibe([20, 50, 20, 50, 40]);
        if (board.fireworks) board.fireworks(finale ? 8 : stars === 3 ? 5 : stars === 2 ? 3 : 2, () => AU.play('rocket'), () => { AU.play('pop'); AU.vibe(14); });
      });
    }
    busy = false; hud();
    const chapAfter = chapStars(c), all = (chapRange(c)[1] - chapRange(c)[0] + 1) * 3;
    const word = t('praise' + stars);
    const SVG_KEY = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="12" r="4.5" fill="none" stroke="#a5720f" stroke-width="2.6"/><path d="M12.5 12H21M18 12v3.5M21 12v2.5" stroke="#a5720f" stroke-width="2.6" stroke-linecap="round"/></svg>';
    openSheet(`
      ${perfect ? `<div class="seal"><span>${t('perfect')}</span></div>` : ''}
      <h2 class="praise">${word}</h2>
      <div class="stars lg">${[1, 2, 3].map(k => `<i class="${k <= stars ? 'on' : ''}"></i>`).join('')}</div>
      <p class="result">${tugged ? tn('solvedPush', 'solvedPushOne', moves) : tn('solvedIn', 'solvedInOne', moves)}${perfect ? '' : '<br>' + (tugged ? tn('fewestPush', 'fewestPushOne', lv.len) : tn('shortest', 'shortestOne', lv.len))}</p>
      ${record ? `<div class="record">${t('newRecord')}</div>` : ''}
      <div class="cprog"><span>${chapName(c)}</span><b class="bar"><i style="--a:${(100 * chapBefore / all).toFixed(1)}%;--b:${(100 * chapAfter / all).toFixed(1)}%"></i></b><em>★ ${chapAfter} / ${all}</em></div>
      ${newLantern ? `<div class="lantern-won">${lanternRow()}<b>${lit >= 10 ? t('festival') : t('lanternLit', lit)}</b><span>${t('treasureOpen', t('mode_' + other(mode)))}</span></div>` : ''}
      ${newOpen ? `<div class="unlock${finale ? ' big' : ''}">${SVG_KEY}<span>${finale ? t('newDistrict', chapName(c + 1)) : t('unlocked', id + 1)}</span></div>` : ''}
      ${id === MAIN ? `<p class="fine">${t('last')}</p>` : ''}
      <div class="sheet-actions">
        <button class="btn small ghost" data-act="retry">${t('retry')}</button>
        ${id < LEVELS.length && id !== MAIN && canPlay(id + 1) ? `<button class="btn small primary pulse" data-act="next">${t('next')}</button>` : `<button class="btn" data-act="menu">${t('menu')}</button>`}
      </div>`, 'card');
    for (let k = 0; k < stars; k++) setTimeout(() => { AU.play('star', k); AU.vibe(10 + k * 6); }, 520 + k * 230);
    if (record) setTimeout(() => AU.play('record'), 1250);
    if (newOpen) setTimeout(() => AU.play('unlock'), 1500);
    if (newLantern) setTimeout(() => { AU.play('unlock'); AU.vibe([20, 40, 60]); }, 1500);
    if (stars === 3 || record || finale) confetti(finale ? 200 : 120);
  }

  // paper confetti over everything, falling and fluttering for a few seconds
  function confetti(n) {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.className = 'confetti'; document.body.appendChild(cv);
    const W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr;
    const COL = ['#e04a3a', '#fbf7ee', '#f2c14a', '#33689a', '#5ab8a0', '#f08a2c'];
    const P = Array.from({ length: n }, (_, i) => ({ x: Math.random() * W, y: -Math.random() * H * .6 - 20, vx: (Math.random() - .5) * 2 * dpr, vy: (2 + Math.random() * 3) * dpr,
      r: Math.random() * 6, vr: (Math.random() - .5) * .3, w: (6 + Math.random() * 6) * dpr, h: (8 + Math.random() * 8) * dpr, c: COL[i % COL.length], ph: Math.random() * 6 }));
    const t0 = performance.now();
    const step = now => {
      const a = (now - t0) / 3200;
      g.clearRect(0, 0, W, H);
      for (const p of P) {
        p.ph += .12; p.x += p.vx + Math.sin(p.ph) * 1.2 * dpr; p.y += p.vy; p.r += p.vr;
        g.save(); g.globalAlpha = a > .75 ? (1 - a) / .25 : 1; g.translate(p.x, p.y); g.rotate(p.r); g.scale(Math.cos(p.ph), 1);
        g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
      }
      if (a < 1) requestAnimationFrame(step); else cv.remove();
    };
    requestAnimationFrame(step);
  }

  // Progressive hint, always from the current state. On the level's own shortest solution the next move
  // is known at once; off it, a worker searches so a big late level never freezes the screen.
  let witness = null, hintWorker = null, hintAsk = 0, hintBusy = false;
  function witnessHint() {
    if (!witness || witness.id !== lv.id) {
      const keys = new Map(); let st = s0; keys.set(E.key(st), 0);
      lv.solution.forEach((m, k) => { const [r, sg] = E.parseMove(m); st = E.step(L, st, r, sg).s; if (!keys.has(E.key(st))) keys.set(E.key(st), k + 1); });
      witness = { id: lv.id, keys };
    }
    const k = witness.keys.get(E.key(s));
    return k == null ? null : { status: 'solved', path: lv.solution.slice(k).map(E.parseMove) };
  }
  function solveAsync(cb) {
    const ask = ++hintAsk, k = E.key(s);
    const done = r => { if (ask === hintAsk && L && E.key(s) === k) cb(r); };
    try {
      if (hintBusy && hintWorker) { hintWorker.terminate(); hintWorker = null; } // a search for an old position: drop it
      if (!hintWorker) hintWorker = new Worker('hintworker.js?v=9400');
      hintBusy = true;
      hintWorker.onmessage = e => { hintBusy = false; if (e.data.id === ask) done(e.data.r); };
      hintWorker.onerror = () => { hintWorker = null; done(E.solve(L, s, 200000)); };
      hintWorker.postMessage({ id: ask, lv, s: Array.from(s), cap: 3000000 });
    } catch (e) { done(E.solve(L, s, 200000)); }
  }
  function doHint() {
    if (mode === 'tug') { tugHint(); return; }
    if (won || busy || !L) return;
    AU.unlock();
    const k = E.key(s);
    if (!hint || hint.key !== k) {
      const r = witnessHint();
      if (!r) {
        if (hint && hint.key === k && hint.pending) return;
        hint = { key: k, pending: true, tier: 0 };
        msg(t('thinking'));
        solveAsync(r2 => { hint = { key: k, r: r2, tier: 0 }; doHint(); });
        return;
      }
      hint = { key: k, r, tier: 0 };
    }
    if (hint.pending) return;
    if (hint.r.status !== 'solved') { msg(t('hintNone')); AU.play('stuck'); return; }
    hint.tier = Math.min(3, hint.tier + 1);
    stat(lv.id).hints++; PG().hints[lv.id] = (PG().hints[lv.id] || 0) + 1; persist();
    const [rep, sg] = hint.r.path[0], dir = t(sg > 0 ? 'dFwd' : sg < 0 ? 'dBack' : 'magnet');
    if (hint.tier === 1) msg(tn('hint1', 'hintLeftOne', hint.r.path.length));
    else if (hint.tier === 2) msg(t('hint2', dir));
    else { sel = rep; msg(t('hint3', dir)); }
    AU.play('hint'); AU.vibe(6);
    hud();
  }

  // ---------- the tugboat (rules: tug.js): steer the tug, push the roped barges home ----------
  let TL = null, TP = null, tS = null, tDir = 0, tDirs = [], tSel = -1, tWalk = 0, tWit = null;
  const READY = ['tugReadyU', 'tugReadyR', 'tugReadyD', 'tugReadyL'];
  // the picture: the barges are boats that turn the way they are pushed; the tug is a boat of its own
  const tugBlocks = l => l.barges.map(b => ({ x: b.x, y: b.y, d: 'U', g: b.g, tx: b.tx, ty: b.ty })).concat({ x: l.tug.x, y: l.tug.y, d: 'U', g: l.barges.length, f: 1, tug: true });
  function tugPicture() {
    const n = TL.n + 1, st = new Int16Array(TP.len);
    for (let i = 0; i < TL.n; i++) { st[i] = tS[i + 1]; st[n + i] = tDirs[i]; st[2 * n + i] = TL.group.indexOf(TL.group[i]); }
    st[TL.n] = tS[0]; st[n + TL.n] = tDir; st[2 * n + TL.n] = TL.n;
    // silt that has closed and the levels of the lock chambers go to the picture too
    for (let k = 0; k < Math.ceil(TL.siltCells.length / 15); k++) st[TP.siltAt + k] = tS[TL.siltAt + k];
    if (TL.hasLocks) st[TP.lockAt] = tS[TL.lockAt];
    return st;
  }
  function tugStop() { clearInterval(tWalk); tWalk = 0; }
  function tugLoad() {
    tugStop();
    TL = TG.parse(lv); tS = TG.init(lv); tDir = 0; tSel = -1; tDirs = lv.barges.map(() => 0);
    const pic = { id: lv.id, grid: lv.grid, blocks: tugBlocks(lv) };
    TP = E.parse(pic);
    board.setLevel(pic, TP, tugPicture());
    if (board.setMarks) board.setMarks([]);
  }
  const bargeAt = c => tS.slice(1, TL.n + 1).indexOf(c);
  const tugSeated = st => TL.tgt.filter((c, i) => st[i + 1] === c).length;
  // the way the tug pushes barge i from where it is now (touching it, and the push works), or -1
  function tugReady(i) {
    for (let d = 0; d < 4; d++) if (TG.ahead(TL, tS[0], d) === tS[i + 1]) { const r = TG.step(TL, tS, d); if (r && r.pushed === i) return d; }
    return -1;
  }
  // the shortest way for the tug to a cell without touching a barge, as directions; null if there is none
  function tugRoute(to) {
    const busy = new Set(tS.slice(1, TL.n + 1)), seen = new Map([[tS[0], []]]), q = [tS[0]];
    for (let k = 0; k < q.length; k++) {
      if (q[k] === to) return seen.get(to);
      for (let d = 0; d < 4; d++) { const c = TG.open(TL, tS, q[k], d); if (c >= 0 && !busy.has(c) && !seen.has(c)) { seen.set(c, seen.get(q[k]).concat(d)); q.push(c); } }
    }
    return null;
  }
  // every cell from which the tug could push barge i, and can sail to now
  function tugSpots(i) {
    const out = [];
    for (let d = 0; d < 4; d++) {
      const cell = TG.ahead(TL, tS[i + 1], (d + 2) & 3);
      if (cell < 0 || bargeAt(cell) >= 0) continue;
      const r = TG.step(TL, [cell].concat(tS.slice(1)), d);
      if (r && r.pushed === i && tugRoute(cell)) out.push({ cell, d });
    }
    return out;
  }
  // yellow arrows for the chosen barge: where to stand, or (big, on the barge) the way it goes if pushed now
  function tugMarks() {
    if (!board.setMarks) return;
    if (tSel < 0 || won || tWalk) { board.setMarks([]); return; }
    const hp = hint && hint.tier >= 2 && hint.r && hint.r.path && hint.r.path[0];
    const only = hp && hp[0] === tSel ? hp[1] : -1, now = tugReady(tSel);
    const list = tugSpots(tSel).filter(p => p.cell !== tS[0] && (only < 0 || p.d === only));
    if (now >= 0 && (only < 0 || now === only)) list.push({ cell: tS[tSel + 1], d: now, big: true });
    board.setMarks(list);
  }
  function tugGuide() {
    if (tSel < 0 || won) return;
    tugMarks();
    const now = tugReady(tSel);
    if (now >= 0) msg(t(READY[now]), 15000);
    else if (tugSpots(tSel).length) msg(t('tugArrows'), 15000);
    else msg(t('tugNoWay'), 6000);
  }
  // a tap on a barge chooses it (a second one, with the tug beside it, pushes); a tap on the water sails there
  function tugTap(cell) {
    if (won || busy || !TL || cell < 0 || !$('sheet').hidden) return;
    AU.unlock(); tugStop();
    const b = bargeAt(cell);
    if (b >= 0) {
      const d = tugReady(b);
      if (tSel === b && d >= 0) { tugGo(d); return; }
      tSel = b; AU.play('select'); AU.vibe(6);
      tugGuide(); hud();
      return;
    }
    if (!(tSel >= 0 && tugSpots(tSel).some(p => p.cell === cell))) { tSel = -1; msg(''); }
    const path = tugRoute(cell);
    if (!path || !path.length) { tugMarks(); hud(); return; }
    const step = () => { const d = path.shift(); if (!path.length) tugStop(); tugGo(d); };
    tWalk = setInterval(step, 130);
    step();
  }
  function tugGo(d) {
    if (won || busy || !TL || !$('sheet').hidden) return;
    AU.unlock();
    const r = TG.step(TL, tS, d);
    if (!r) { tugStop(); AU.play('stuck'); AU.vibe([10, 40, 10]); return; }
    if (r.pushed >= 0 && moves >= lv.limit) { tugStop(); outOfMoves(); return; }
    closeTip();
    const before = tugSeated(tS);
    if (r.pushed >= 0) { hist.push({ s: tS, dir: tDir, dirs: tDirs.slice() }); moves++; hint = null; for (const i of r.moved) tDirs[i] = d; }
    tS = r.s; tDir = d;
    board.update(tugPicture(), { kind: 'undo' }); // a quick glide
    if (r.pushed >= 0) {
      tugStop();
      AU.play('move', r.pushed); AU.vibe(8);
      if (r.lock) { AU.play('gateClose', 0, 0.1); AU.play('pump', tS[TL.lockAt] & ~hist[hist.length - 1].s[TL.lockAt] ? 1 : 0, 0.3); AU.play('gateOpen', 0, 1.5); AU.vibe([10, 60, 14]); }
      if (r.silt) { AU.play('silt', 0, 0.25); AU.vibe(12); }
      if (r.held.length) { AU.play('bump', 0, 0.07); for (const i of r.held) board.ripple(tS[i + 1] % TL.w + .5, ((tS[i + 1] / TL.w) | 0) + .5); }
      const after = tugSeated(tS);
      if (after > before) { AU.play('seat', after - 1, 0.2); setTimeout(() => AU.vibe(16), 220); } else if (after < before) AU.play('unseat', 0, 0.1);
    }
    hud();
    if (TG.isWin(TL, tS)) { tugStop(); if (board.setMarks) board.setMarks([]); msg(''); win(); }
    else if (r.pushed >= 0 && moves >= lv.limit) { if (board.setMarks) board.setMarks([]); outOfMoves(); }
    else if (!tWalk) tugGuide();
  }
  function tugUndo() {
    tugStop();
    if (!hist.length || busy || won) return;
    if (undos <= 0) { msg(t('noUndo')); AU.play('stuck'); return; }
    undos--;
    const h = hist.pop();
    // back to just before the last push; the push stays spent, or the limit would mean nothing
    tS = h.s; tDir = h.dir; tDirs = h.dirs; hint = null;
    board.clearCheer(); board.update(tugPicture(), { kind: 'undo' });
    AU.play('undo'); AU.vibe(6);
    stat(lv.id).undos++; persist(); closeSheet(); hud(); tugMarks();
    msg(t('undoSpentPush'));
  }
  function tugRestart() {
    if (busy) return;
    tugStop();
    tS = TG.init(lv); tDir = 0; tDirs = lv.barges.map(() => 0); tSel = -1; hist = []; moves = 0; won = false; hint = null; undos = undoMax();
    board.clearCheer(); board.update(tugPicture(), { kind: 'restart' }); if (board.setMarks) board.setMarks([]);
    AU.play('restart'); AU.vibe(8);
    stat(lv.id).restarts++; persist(); closeSheet(); msg(''); hud();
  }
  function tugHud() {
    board.setSelected(TL.n, won ? -1 : tSel); // the ring under the tug, and the chosen barge
    const hp = hint && hint.r && hint.r.path && hint.r.path.length && hint.tier >= 1 ? hint.r.path[0] : null;
    board.setHint(hp && !won ? hp[0] : -1);
    $('gChap').textContent = chapName(chapterOf(lv.id)) + (lv.id % CH_LEN === 0 ? ' · ' + t('boss') : '');
    $('gLevel').textContent = t('level', lv.id);
    $('gMoves').textContent = moves;
    budgetHud();
    undoHud();
  }
  // hints: on the level's own solution the next push is known at once (positions compared by the barges
  // and the water the tug can reach); elsewhere a worker searches
  const tugKey = st => st.slice(1).join(',') + '|' + TG.region(TL, st);
  function tugWitness() {
    if (!tWit || tWit.id !== lv.id) {
      const keys = new Map(), path = [];
      let st = TG.init(lv);
      keys.set(tugKey(st), 0);
      for (const ch of lv.solution) {
        const d = 'URDL'.indexOf(ch), r = TG.step(TL, st, d);
        if (!r) break;
        st = r.s;
        if (r.pushed >= 0) { path.push([r.pushed, d]); if (!keys.has(tugKey(st))) keys.set(tugKey(st), path.length); }
      }
      tWit = { id: lv.id, keys, path };
    }
    const k = tWit.keys.get(tugKey(tS));
    return k == null ? null : { status: 'solved', path: tWit.path.slice(k) };
  }
  function tugSolveAsync(cb) {
    const ask = ++hintAsk, k = tugKey(tS), from = tS.slice(), lvx = { grid: lv.grid, tug: lv.tug, barges: lv.barges };
    const done = r => { if (ask === hintAsk && TL && tugKey(tS) === k) cb(r); };
    try {
      if (hintBusy && hintWorker) { hintWorker.terminate(); hintWorker = null; }
      if (!hintWorker) hintWorker = new Worker('hintworker.js?v=9400');
      hintBusy = true;
      hintWorker.onmessage = e => { hintBusy = false; if (e.data.id === ask) done(e.data.r); };
      hintWorker.onerror = () => { hintWorker = null; done(TG.solve(TL, from, 300000)); };
      hintWorker.postMessage({ id: ask, lv: lvx, s: from, cap: 4000000, tug: true });
    } catch (e) { done(TG.solve(TL, from, 300000)); }
  }
  function tugHint() {
    if (won || busy || !TL) return;
    AU.unlock(); tugStop();
    const k = tugKey(tS);
    if (!hint || hint.key !== k) {
      const r = tugWitness();
      if (!r) {
        if (hint && hint.key === k && hint.pending) return;
        hint = { key: k, pending: true, tier: 0 };
        msg(t('thinking'));
        tugSolveAsync(r2 => { hint = { key: k, r: r2, tier: 0 }; tugHint(); });
        return;
      }
      hint = { key: k, r, tier: 0 };
    }
    if (hint.pending) return;
    if (hint.r.status !== 'solved' || !hint.r.path.length) { msg(t('hintNone')); AU.play('stuck'); return; }
    hint.tier = Math.min(3, hint.tier + 1);
    stat(lv.id).hints++; PG().hints[lv.id] = (PG().hints[lv.id] || 0) + 1; persist();
    const [b, d] = hint.r.path[0];
    AU.play('hint'); AU.vibe(6);
    if (hint.tier === 1) { msg(tn('hintTug1', 'hintTug1One', hint.r.path.length)); hud(); return; }
    tSel = b;
    if (hint.tier === 2) { tugMarks(); msg(t('hintTug2'), 15000); hud(); return; }
    // third tap: the tug sails to the right side of the barge by itself
    const spot = TG.ahead(TL, tS[b + 1], (d + 2) & 3), path = tS[0] === spot ? [] : tugRoute(spot);
    hud();
    if (path && path.length) {
      const step = () => { const dd = path.shift(); if (!path.length) tugStop(); tugGo(dd); };
      tWalk = setInterval(step, 130);
      step();
    } else tugGuide();
  }
  // the water: a tap chooses a barge or sends the tug; a swipe moves the tug one square
  (() => {
    let from = null;
    $('stage').addEventListener('pointerdown', e => { if (mode === 'tug') from = [e.clientX, e.clientY]; });
    $('stage').addEventListener('pointerup', e => {
      if (mode !== 'tug' || !from || !board.cellAt || $('game').hidden) return;
      const dx = e.clientX - from[0], dy = e.clientY - from[1];
      from = null;
      if (Math.hypot(dx, dy) < 22) { tugTap(board.cellAt(e.clientX, e.clientY)); return; }
      tugStop();
      tugGo(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
    });
    $('stage').addEventListener('pointercancel', () => { from = null; });
    $('tugPad').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { tugStop(); tugGo(+b.dataset.d); } });
  })();

  // short notes above the buttons: they leave by themselves, or at a tap
  let msgTimer = 0;
  function msg(text, ms) {
    const m = $('msg');
    clearTimeout(msgTimer);
    m.textContent = text;
    m.classList.toggle('show', !!text);
    if (text) msgTimer = setTimeout(() => msg(''), ms || 4200);
  }

  // ---------- events ----------
  $('sheet').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) { if (e.target.id === 'sheet' && !$('sheet').classList.contains('card')) closeSheet(); return; }
    AU.unlock(); AU.play('tap');
    const act = b.dataset.act;
    if (b.dataset.level) load(+b.dataset.level);
    else if (act === 'next') nextLevel();
    else if (act === 'retry') restart();
    else if (act === 'menu') { closeSheet(); show('menu'); }
    else if (act === 'close') closeSheet();
    else if (act === 'sound') { save.sound = AU.sound = !save.sound; AU.ambient(save.sound); persist(); showSettings(); }
    else if (act === 'music') { save.music = !save.music; AU.setMusic(save.music); persist(); showSettings(); }
    else if (act === 'haptics') { save.haptics = AU.haptics = !save.haptics; persist(); if (save.haptics) AU.vibe(20); showSettings(); }
    else if (act === 'langs') showLanguages();
    else if (act === 'pick') { PF.set('cs.lang', b.dataset.lang); persist(); location.reload(); }
    else if (act === 'reset') showSettings(true);
    else if (act === 'resetGo') {
      save.m = {}; save.tips = {}; save.seenCh = {}; delete save.lastMode; persist(); lastMarker = 0;
      closeSheet(); renderMenu(); startDemo();
    }
  });

  // between two levels the platform may show an advert; the game waits, silent and untouchable
  function nextLevel() {
    const id = lv.id + 1;
    if (id > LEVELS.length || !canPlay(id)) { closeSheet(); showMap(); return; }
    if (id <= 10) { load(id); return; } // never in the first levels
    const wall = $('adwall');
    wall.hidden = false; busy = true;
    PF.ad('midgame', { start: () => AU.hush('ad', true), end: () => AU.hush('ad', false) }, () => { wall.hidden = true; busy = false; load(id); });
  }

  const press = (id, fn) => $(id).addEventListener('click', () => { AU.unlock(); fn(); });
  press('mPlay', () => { AU.play('tap'); setMode('classic'); showMap(); });
  press('mTug', () => { AU.play('tap'); if (setMode('tug')) showMap(); });
  press('mapHome', () => { AU.play('tap'); show('menu'); });
  press('mapPlay', () => { AU.play('tap'); load(resume()); });
  const RULES = ['r_goal', 'r_move', 'r_group', 'tip_slip', 'tip_gate', 'tip_rot', 'tip_split', 'tip_current', 'tip_long', 'tip_silt', 'tip_lock', 'r_swipe', 'r_limit'];
  const RULES_TUG = ['r_tug_goal', 'r_tug_push', 'r_tug_tap', 'r_tug_rope', 'r_tug_free'];
  press('mRules', () => {
    AU.play('tap');
    const list = keys => `<ol class="rules">${keys.map(k => `<li>${t(k)}</li>`).join('')}</ol>`;
    openSheet(`<h2>${t('rules')}</h2><h3 class="rhead">${t('mode_classic')}</h3>${list(RULES)}${B3 && SETS.tug.length ? `<h3 class="rhead tugh">${t('mode_tug')}</h3>${list(RULES_TUG)}` : ''}
      <div class="sheet-actions"><button class="btn small" data-act="close">${t('close')}</button></div>`);
  });
  press('mSettings', () => { AU.play('tap'); showSettings(); });
  press('gHome', () => { AU.play('tap'); closeSheet(); showMap(); });
  press('bMenu', () => { AU.play('tap'); closeSheet(); tugStop(); show('menu'); });
  press('tipClose', () => { AU.play('tap'); closeTip(); });
  $('tip').addEventListener('click', closeTip);
  press('tipOpen', () => { AU.play('page'); showTip(true); });
  $('msg').addEventListener('click', () => msg(''));
  press('bFwd', () => move(1));
  press('bBack', () => move(-1));
  press('bMag', () => { if (L && L.hasBuoy) move(0); });
  press('bUndo', undo);
  press('bRestart', restart);
  press('bHint', doHint);
  press('bSkip', () => {
    if (lv.id < LEVELS.length && canPlay(lv.id + 1)) load(lv.id + 1);
  });
  press('mNext', () => { AU.play('tap'); const nu = nextUp(); if (nu && setMode(nu[0])) load(nu[1]); });

  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || $('game').hidden) return;
    const k = e.key, c = e.code; // codes name the physical key, so WASD works on any keyboard layout
    if (!$('adwall').hidden) { e.preventDefault(); return; }
    if (mode === 'tug') {
      const WAY = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
      if (c in WAY) { tugStop(); tugGo(WAY[c]); }
      else if (c === 'KeyZ' || c === 'Backspace') undo();
      else if (c === 'KeyR') restart();
      else if (c === 'KeyH') doHint();
      else if (k === 'Enter' && won && !busy && lv.id < LEVELS.length) nextLevel();
      else return;
      e.preventDefault();
      return;
    }
    if (c === 'ArrowRight' || c === 'ArrowUp' || c === 'KeyW' || c === 'KeyD') move(1);
    else if (c === 'ArrowLeft' || c === 'ArrowDown' || c === 'KeyS' || c === 'KeyA') move(-1);
    else if (c === 'KeyZ' || c === 'Backspace') undo();
    else if (c === 'KeyR') restart();
    else if (c === 'KeyH') doHint();
    else if ((c === 'KeyM' || c === 'Space') && L && L.hasBuoy) move(0);
    else if (k === 'Enter' && won && !busy && lv.id < LEVELS.length) nextLevel();
    else if (k === 'Tab') {
      const r = E.reps(L, s), cur = sel >= 0 ? r.indexOf(group(sel)) : -1;
      sel = r[(cur + (e.shiftKey ? r.length - 1 : 1)) % r.length]; hud();
    } else if (/^[1-6]$/.test(k) && +k <= L.n && !L.ferry[+k - 1]) { sel = +k - 1; hud(); }
    else return;
    e.preventDefault();
  });

  // Repaint whenever the play area changes size (rotation, browser bars, fonts), so the painted
  // squares and the boats never drift apart.
  const refit = () => { if (!$('game').hidden) { fitLabels(); fitBoard(); } if (!$('menu').hidden && startDemo.fit) startDemo.fit(); };
  window.addEventListener('resize', refit);
  if (window.ResizeObserver) { let rq = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(rq); rq = requestAnimationFrame(refit); }); ro.observe($('stage')); ro.observe(document.querySelector('.demo-stage')); }

  $('mapTitle').textContent = t('levels');
  $('bFwd').querySelector('span').textContent = t('fwd');
  $('bBack').querySelector('span').textContent = t('back');
  $('bMag').querySelector('span').textContent = t('magnet');
  $('bUndo').querySelector('span').textContent = t('undo');
  $('bMenu').querySelector('span').textContent = t('menu');
  $('bRestart').querySelector('span').textContent = t('restart');
  $('bHint').querySelector('span').textContent = t('hint');
  $('bSkip').querySelector('span').textContent = 'Skip';
  $('bSkip').hidden = !DEV;

  if (!LEVELS.length) { document.body.textContent = 'levels.js missing'; return; }
  show('menu');
  document.body.classList.add('ready');
  window.addEventListener('cs-intro-done', () => {
    if (!$('game').hidden) { if (board.dropIn) board.dropIn(); }
    else if (demo && !$('menu').hidden) demo.dropIn();
  });
  PF.loaded();
  // on a portal a new player is put straight into the first level
  if (PF.portal && !Object.keys(prog('classic').best).length && !Object.keys(prog('tug').best).length) { setMode('classic'); load(1); }
  // for automated play-throughs in developer mode: the same functions the buttons call
  if (DEV) window.__cs = { load, move, tap: tapPiece, undo, restart, hint: doHint, mode: k => setMode(k), go: d => { tugStop(); tugGo(d); }, cell: c => tugTap(c), cellAt: (x, y) => board.cellAt(x, y),
    get: () => ({ mode, id: lv && lv.id, moves, won, busy, sel, tsel: tSel, ts: tS && tS.slice(), best: PG().best[lv && lv.id], sheet: !$('sheet').hidden, msg: $('msg').textContent }) };
  // offline play and installing to the home screen
  if (!PF.portal && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* no offline copy then */ }));
  }
});

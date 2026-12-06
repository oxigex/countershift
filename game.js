/* COUNTERSHIFT — screens and game flow. Rules: engine.js · view: board.js · sound: audio.js */
(function () {
  'use strict';
  const E = window.CS, LEVELS = window.LEVELS || [], AU = window.CSAudio;
  // the 3D harbour when the browser can draw it (scene3d.js), the painted 2D one otherwise (board.js)
  const B3 = window.CSBoard3D && window.CSBoard3D.supported() ? window.CSBoard3D : null;
  const Board = B3 || window.CSBoard;
  if (B3) document.body.classList.add('three');
  const $ = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const qs = new URLSearchParams(location.search);
  if (qs.has('dev')) localStorage.setItem('cs.dev', qs.get('dev') === '1' ? '1' : '0');
  if (qs.has('lang')) localStorage.setItem('cs.lang', qs.get('lang'));
  const DEV = localStorage.getItem('cs.dev') === '1';
  const lang = (localStorage.getItem('cs.lang') || navigator.language || 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en';
  document.documentElement.lang = lang;

  // One neighbourhood of the canal town per 50-level chapter; each has its own light and colours.
  const CHAPTERS = [
    ['Değirmen Kanalı', 'Mill Canal'], ['Tuz İskelesi', 'Salt Quay'], ['Balıkçılar', 'Fishers’ Row'], ['Kayıkhane', 'The Boathouse'],
    ['Halatçılar', 'Ropewalk'], ['Fener Burnu', 'Lantern Point'], ['Kireç Rıhtımı', 'Lime Wharf'], ['Söğütlü Ark', 'Willow Cut'],
    ['Bakır Köprü', 'Copper Bridge'], ['Mavi Havuz', 'Blue Basin'], ['Sis Limanı', 'Fog Harbour'], ['Çan Kulesi', 'Bell Tower'],
    ['Kuru Havuz', 'Dry Dock'], ['Yel Değirmeni', 'Windmill Reach'], ['İncir Bahçesi', 'Fig Garden'], ['Taş Mahzen', 'Stone Cellars'],
    ['Martı Adası', 'Gull Isle'], ['Gümrük', 'Customs House'], ['Dokumacılar', 'Weavers’ Quay'], ['Son Fener', 'Last Light'],
  ];
  const chapterOf = id => Math.floor((id - 1) / 50);
  const chapName = c => CHAPTERS[c % CHAPTERS.length][lang === 'tr' ? 0 : 1];

  const STR = {
    tr: {
      tagline: 'kanal kasabasında bir bulmaca', play: 'Başla', cont: 'Devam et · {0}', levels: 'Bölümler', rules: 'Nasıl oynanır',
      settings: 'Ayarlar', foot: '{0} / {1} bölüm çözüldü', level: 'Bölüm {0}', movesLbl: 'hamle',
      fwd: 'İleri', back: 'Geri', undo: 'Geri al', restart: 'Baştan', hint: 'İpucu', skip: 'Atla',
      next: 'Sonraki bölüm', retry: 'Yeniden oyna', menu: 'Menü', close: 'Kapat', solved: 'Işıklar yandı',
      solvedIn: '{0} hamlede çözdün.', shortest: 'En kısa çözüm {0} hamle.', perfect: 'KUSURSUZ',
      last: 'Şimdilik son bölüm bu. Yenileri yolda.', debug: 'Zorluk grafiği',
      pick: 'Önce oynatmak istediğin tekneye dokun.', stuck: 'Bu yönde hiçbir tekne kıpırdamıyor.',
      hintNone: 'Bu durumdan çözüm yok. Geri al ya da baştan başla.',
      hintCap: 'Bu durumdan çözüm hesaplanamadı. Geri almayı dene.',
      hint1: 'En az {0} hamle kaldı. Işıldayan tekne sıradaki hamlede.',
      hint2: 'Sıradaki hamlenin yönü: {0}.', hint3: 'Sıradaki hamle: bu grup, {0}.',
      dFwd: 'ileri', dBack: 'geri', chapter: '{0}. Mahalle · {1}',
      sound: 'Ses', music: 'Müzik', haptics: 'Titreşim', language: 'Dil', on: 'Açık', off: 'Kapalı',
      reset: 'İlerlemeyi sıfırla', resetSure: 'Emin misin? Tekrar dokun', resetDone: 'İlerleme sıfırlandı.',
      hapticNote: 'Titreşim Android’de ve iOS 18+ Safari’de çalışır.',
      rulesBody: `<ol class="rules">
        <li><b>Hedef:</b> her tekneyi kendi renkli şamandırasına bağla. Hepsi aynı anda yerinde olunca kasabanın ışıkları yanar.</li>
        <li><b>İleri</b> seçili gruptaki her tekneyi burnunun gösterdiği yöne bir kare götürür. <b>Geri</b> tornistan çeker: kıç tarafına bir kare.</li>
        <li>Halatla birbirine bağlı tekneler bir gruptur ve birlikte hareket eder. Oynatacağın grubu bir teknesine dokunarak seç.</li>
        <li>Rıhtıma, kenara ya da kıpırdamayan bir tekneye takılan tekne durur; halat gevşer, grubun geri kalanı yine ilerler. Bulmacanın sırrı çoğu zaman buradadır.</li>
        <li><b>Kanal kapağı</b> yalnızca bir tekne <b>vinçli iskelenin</b> üstündeyken açıktır. Fenerler kırmızıysa kapalı, yeşilse açık.</li>
        <li><b>Girdaba</b> giren teknenin burnu saat yönünde döner ve öyle kalır.</li>
        <li>İki kazık arasındaki <b>halat kesiciye</b> giren tekne grubundan ayrılır, artık tek başına gider.</li>
        <li>Süre yok, ceza yok. Geri al ve Baştan sınırsız. Takılırsan İpucu’na bas.</li></ol>`,
      tip_l1: 'İleri’ye bas: tekne burnunun gösterdiği yöne gider. Onu kendi renkli şamandırasına götür.',
      tip_l2: 'Halatla bağlı tekneler birlikte, her biri kendi burnu yönünde gider. Geri, tornistan çeker.',
      tip_slip: 'Takılan tekne durur; halat gevşer, ötekiler yine ilerler.',
      tip_groups: 'Birden çok grup var. Oynatacağın grubu bir teknesine dokunarak seç.',
      tip_gate: 'Kanal kapağı yalnızca bir tekne vinçli iskelenin üstündeyken açılır.',
      tip_rot: 'Girdaba giren teknenin burnu saat yönünde döner ve öyle kalır.',
      tip_split: 'İki kazık arasındaki kesiciye giren tekne halatından kurtulur.',
    },
    en: {
      tagline: 'a puzzle in a canal town', play: 'Play', cont: 'Continue · {0}', levels: 'Levels', rules: 'How to play',
      settings: 'Settings', foot: '{0} / {1} levels solved', level: 'Level {0}', movesLbl: 'moves',
      fwd: 'Forward', back: 'Back', undo: 'Undo', restart: 'Restart', hint: 'Hint', skip: 'Skip',
      next: 'Next level', retry: 'Play again', menu: 'Menu', close: 'Close', solved: 'Lights on',
      solvedIn: 'Solved in {0} moves.', shortest: 'Shortest solution: {0} moves.', perfect: 'FLAWLESS',
      last: 'That is the last level for now. More are coming.', debug: 'Difficulty graph',
      pick: 'Tap the boat you want to move first.', stuck: 'No boat can move that way.',
      hintNone: 'No solution from here. Undo or restart.',
      hintCap: 'Could not compute a solution from here. Try undoing.',
      hint1: 'At least {0} moves left. The glowing boat is in the next move.',
      hint2: 'Direction of the next move: {0}.', hint3: 'Next move: this group, {0}.',
      dFwd: 'forward', dBack: 'back', chapter: 'District {0} · {1}',
      sound: 'Sound', music: 'Music', haptics: 'Vibration', language: 'Language', on: 'On', off: 'Off',
      reset: 'Reset progress', resetSure: 'Sure? Tap again', resetDone: 'Progress reset.',
      hapticNote: 'Vibration works on Android and on iOS 18+ Safari.',
      rulesBody: `<ol class="rules">
        <li><b>Goal:</b> moor every boat at the buoy of its own colour. When all are moored at once, the town lights up.</li>
        <li><b>Forward</b> takes each boat of the selected group one square the way its bow points. <b>Back</b> rows it astern, one square.</li>
        <li>Boats tied with rope form a group and move together. Tap a boat to choose its group.</li>
        <li>A boat stopped by the quay, the edge or a boat that stays put does not move; the rope slackens and the rest of the group still goes. That is usually the secret.</li>
        <li>A <b>lock gate</b> is open only while a boat sits on the <b>winch pontoon</b>. Red lamps: shut. Green: open.</li>
        <li>A boat entering a <b>whirlpool</b> turns clockwise and stays turned.</li>
        <li>A boat entering the <b>rope cutter</b> between two stakes leaves its group and moves on its own.</li>
        <li>No timer, no penalty. Undo and Restart are unlimited. Stuck? Press Hint.</li></ol>`,
      tip_l1: 'Press Forward: the boat goes the way its bow points. Take it to the buoy of its colour.',
      tip_l2: 'Boats tied with rope move together, each the way its own bow points. Back rows astern.',
      tip_slip: 'A stopped boat stays put; the rope slackens and the others still move.',
      tip_groups: 'There is more than one group. Tap a boat to choose which group moves.',
      tip_gate: 'The lock gate opens only while a boat sits on the winch pontoon.',
      tip_rot: 'A boat entering the whirlpool turns clockwise and stays turned.',
      tip_split: 'A boat entering the cutter between two stakes is freed from its rope.',
    },
  };
  const t = (k, ...a) => (STR[lang][k] || STR.en[k] || k).replace(/\{(\d)\}/g, (_, i) => a[i]);

  // ---------- save ----------
  const SAVE = 'countershift.save.v1';
  let save = null;
  try { save = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { save = null; }
  save = Object.assign({ unlocked: 1, current: 1, best: {}, hints: {}, stats: {}, sound: true, music: true, haptics: true }, save || {});
  const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) { /* private mode */ } };
  const stat = id => save.stats[id] || (save.stats[id] = { plays: 0, restarts: 0, undos: 0, hints: 0, solves: 0, firstSolveMs: null });
  const canPlay = id => DEV || id <= save.unlocked;
  AU.sound = save.sound; AU.music = save.music; AU.haptics = save.haptics;

  // ---------- screens ----------
  function show(id) {
    for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
    window.scrollTo(0, 0);
    if (id === 'menu') startDemo(); else stopDemo();
  }

  function openSheet(html, cls) {
    $('sheetBody').innerHTML = html;
    $('sheet').className = cls || '';
    $('sheet').hidden = false;
    requestAnimationFrame(() => $('sheet').classList.add('in'));
    AU.play('page');
  }
  function closeSheet() { $('sheet').hidden = true; $('sheet').classList.remove('in'); }

  // ---------- menu ----------
  let demo = null, demoTimer = 0, demoRun = 0;
  function renderMenu() {
    const solved = Object.keys(save.best).length;
    $('mTag').textContent = t('tagline');
    $('mPlay').textContent = solved || save.current > 1 ? t('cont', t('level', save.current)) : t('play');
    $('mLevels').textContent = t('levels');
    $('mRules').textContent = t('rules');
    $('mSettings').textContent = t('settings');
    $('mFoot').textContent = t('foot', solved, LEVELS.length);
  }

  // A small tray on the title screen plays level 2 by itself.
  function startDemo() {
    renderMenu();
    if (!LEVELS[1]) return;
    const lv = LEVELS[1], L = E.parse(lv), s0 = E.initState(L);
    if (!demo) demo = new Board($('demo'), B3 ? { canvas: $('menu3d') } : { scene: $('menuScene'), water: $('menuWater') });
    demo.setPalette(chapterOf(save.current || 1));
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

  function showLevels() {
    let html = `<h2>${t('levels')}</h2>`;
    for (let c = 0; c * 50 < LEVELS.length; c++) {
      const p = Board.palette(c);
      html += `<h3 class="chap"><i style="--water:${p.water};--deep:${p.deep};--stone:${p.stone}"></i>${t('chapter', c + 1, chapName(c))}</h3><div class="tokens">`;
      for (const l of LEVELS.slice(c * 50, c * 50 + 50)) {
        const ok = canPlay(l.id), best = save.best[l.id];
        const cls = ['token', best ? 'done' : '', best && best <= l.len ? 'perfect' : '', l.id === save.current ? 'cur' : '', ok ? '' : 'locked'].join(' ');
        html += `<button class="${cls}" data-level="${l.id}" ${ok ? '' : 'disabled'}><b>${l.id}</b></button>`;
      }
      html += '</div>';
    }
    html += `<div class="sheet-actions"><button class="btn small" data-act="close">${t('close')}</button></div>`;
    if (DEV) html += `<p class="fine"><a href="debug.html">${t('debug')}</a></p>`;
    openSheet(html, 'full');
    // scroll only inside the paper; scrollIntoView would also shift the whole page
    const pb = $('sheetBody'), cur = pb.querySelector('.cur');
    if (cur) pb.scrollTop = Math.max(0, cur.offsetTop - pb.clientHeight / 2);
  }

  function showSettings(resetArmed) {
    const tog = (k, v) => `<button class="toggle ${v ? 'on' : ''}" data-act="${k}"><span>${t(k)}</span><em>${t(v ? 'on' : 'off')}</em></button>`;
    openSheet(`<h2>${t('settings')}</h2>
      ${tog('sound', save.sound)}${tog('music', save.music)}${tog('haptics', save.haptics)}
      <button class="toggle" data-act="lang"><span>${t('language')}</span><em>${lang === 'tr' ? 'Türkçe' : 'English'}</em></button>
      <p class="fine">${t('hapticNote')}</p>
      <div class="sheet-actions"><button class="btn small ghost" data-act="${resetArmed ? 'resetGo' : 'reset'}">${t(resetArmed ? 'resetSure' : 'reset')}</button>
      <button class="btn small" data-act="close">${t('close')}</button></div>
      ${DEV ? `<p class="fine"><a href="debug.html">${t('debug')}</a></p>` : ''}`);
  }

  // ---------- game ----------
  let lv, L, s0, s, hist, moves, sel, hint, startedAt, won, busy = false;
  const board = new Board($('board'), B3 ? { onTap: tapPiece, canvas: $('game3d') } : { onTap: tapPiece, scene: $('gameScene'), water: $('gameWater') });

  function load(id) {
    id = Math.max(1, Math.min(LEVELS.length, id | 0));
    if (!canPlay(id)) id = Math.min(save.unlocked, LEVELS.length);
    lv = LEVELS[id - 1]; L = E.parse(lv); s0 = E.initState(L);
    s = s0; hist = []; moves = 0; sel = -1; hint = null; won = false; busy = false; startedAt = Date.now();
    save.current = id; stat(id).plays++; persist();
    closeSheet(); show('game');
    board.setPalette(chapterOf(id));
    board.setLevel(lv, L, s);
    fitBoard(); board.dropIn();
    msg('');
    const tip = $('tip');
    tip.textContent = lv.tip ? t('tip_' + lv.tip) : '';
    tip.classList.toggle('show', !!lv.tip);
    hud();
  }

  function fitBoard() {
    if (!L) return;
    const st = $('stage');
    board.layout(st.clientWidth + 14, st.clientHeight - 4);
  }

  const group = i => s[2 * L.n + i];
  function ensureSelection() {
    const r = E.reps(L, s);
    if (r.length === 1) sel = r[0];
  }

  function hud() {
    ensureSelection();
    board.setSelected(sel >= 0 ? group(sel) : -1);
    const hp = hint && hint.r.path;
    board.setHint(hp && hint.tier >= 1 ? hint.r.path[0][0] : -1);
    const hs = hp && hint.tier >= 2 ? hint.r.path[0][1] : 0;
    $('bFwd').classList.toggle('glow', hs > 0);
    $('bBack').classList.toggle('glow', hs < 0);
    $('bFwd').classList.toggle('nudge', lv.id === 1 && moves === 0 && !won);
    $('gChap').textContent = chapName(chapterOf(lv.id));
    $('gLevel').textContent = t('level', lv.id);
    $('gMoves').textContent = moves;
    $('gMovesLbl').textContent = t('movesLbl');
    $('bUndo').disabled = !hist.length || busy;
  }

  function tapPiece(i) {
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
    ensureSelection();
    if (sel < 0) { msg(t('pick')); AU.play('stuck'); AU.vibe([10, 40, 10]); return; }
    const rep = group(sel), r = E.step(L, s, rep, sign);
    if (!r) { board.bump(rep, sign); AU.play('stuck'); AU.vibe([10, 40, 10]); msg(t('stuck')); return; }
    const prev = s;
    hist.push({ s, moves }); s = r.s; moves++; hint = null; msg('');
    board.update(s, { kind: 'move', rep, sign });
    AU.play('move', rep);
    if (r.ev & (E.EV.SLIP | E.EV.BLOCK)) AU.play('bump', 0, 0.07);
    if (r.ev & E.EV.ROT) AU.play('rotate', 0, 0.1);
    if (r.ev & E.EV.SPLIT) AU.play('split', 0, 0.1);
    const g0 = E.gateOpen(L, prev), g1 = E.gateOpen(L, s);
    if (g0 !== g1) AU.play(g1 ? 'gateOpen' : 'gateClose', 0, 0.09);
    const before = seatedSet(prev), after = seatedSet(s);
    const gained = after.filter(i => !before.includes(i)).length, lost = before.filter(i => !after.includes(i)).length;
    if (gained) AU.play('seat', after.length - 1, 0.13);
    else if (lost) AU.play('unseat', 0, 0.1);
    AU.vibe(gained ? 16 : 8);
    if (E.isWin(L, s)) win(); else hud();
  }

  function undo() {
    if (!hist.length || busy) return;
    const h = hist.pop();
    s = h.s; moves = h.moves; won = false; hint = null;
    board.clearCheer(); board.update(s, { kind: 'undo' });
    AU.play('undo'); AU.vibe(6);
    stat(lv.id).undos++; persist(); closeSheet(); msg(''); hud();
  }

  function restart() {
    if (busy) return;
    s = s0; hist = []; moves = 0; won = false; hint = null;
    board.clearCheer(); board.update(s, { kind: 'restart' });
    AU.play('restart'); AU.vibe(8);
    stat(lv.id).restarts++; persist(); closeSheet(); msg(''); hud();
  }

  // The solved moment is staged, not instant: the last boat lands, every lantern flares with a bell,
  // the lamps and windows of the town light up, and only then the paper card slides up.
  async function win() {
    won = true; busy = true;
    const id = lv.id, st = stat(id);
    if (!st.solves) st.firstSolveMs = Date.now() - startedAt;
    st.solves++;
    const prevBest = save.best[id];
    save.best[id] = Math.min(prevBest || Infinity, moves);
    save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, id + 1));
    if (id < LEVELS.length) save.current = id + 1;
    persist();
    hud();
    await wait(230);
    await board.celebrate(k => { AU.play('cheer', k); AU.vibe(12); }, () => { AU.play('win'); AU.vibe([18, 60, 26]); });
    busy = false; hud();
    const perfect = moves <= lv.len;
    const stars = perfect ? 3 : moves <= Math.ceil(lv.len * 1.5) ? 2 : 1;
    openSheet(`
      ${perfect ? `<div class="seal"><span>${t('perfect')}</span></div>` : ''}
      <h2>${t('solved')}</h2>
      <div class="stars">${[1, 2, 3].map(k => `<i class="${k <= stars ? 'on' : ''}"></i>`).join('')}</div>
      <p class="result">${t('solvedIn', moves)}${perfect ? '' : '<br>' + t('shortest', lv.len)}</p>
      ${id === LEVELS.length ? `<p class="fine">${t('last')}</p>` : ''}
      <div class="sheet-actions">
        <button class="btn small ghost" data-act="retry">${t('retry')}</button>
        ${id < LEVELS.length ? `<button class="btn small primary" data-act="next">${t('next')}</button>` : `<button class="btn" data-act="menu">${t('menu')}</button>`}
      </div>`, 'card');
  }

  // Progressive hint, always computed from the current state.
  function doHint() {
    if (won || busy || !L) return;
    AU.unlock();
    const k = E.key(s);
    if (!hint || hint.key !== k) hint = { key: k, r: E.solve(L, s, 300000), tier: 0 };
    if (hint.r.status !== 'solved') { msg(t(hint.r.status === 'unsolvable' ? 'hintNone' : 'hintCap')); AU.play('stuck'); return; }
    hint.tier = Math.min(3, hint.tier + 1);
    stat(lv.id).hints++; save.hints[lv.id] = (save.hints[lv.id] || 0) + 1; persist();
    const [rep, sg] = hint.r.path[0], dir = t(sg > 0 ? 'dFwd' : 'dBack');
    if (hint.tier === 1) msg(t('hint1', hint.r.path.length));
    else if (hint.tier === 2) msg(t('hint2', dir));
    else { sel = rep; msg(t('hint3', dir)); }
    AU.play('hint'); AU.vibe(6);
    hud();
  }

  function msg(text) {
    const m = $('msg');
    m.textContent = text;
    m.classList.toggle('show', !!text);
  }

  // ---------- events ----------
  $('sheet').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) { if (e.target.id === 'sheet' && !$('sheet').classList.contains('card')) closeSheet(); return; }
    AU.unlock(); AU.play('tap');
    const act = b.dataset.act;
    if (b.dataset.level) load(+b.dataset.level);
    else if (act === 'next') load(lv.id + 1);
    else if (act === 'retry') restart();
    else if (act === 'menu') { closeSheet(); show('menu'); }
    else if (act === 'close') closeSheet();
    else if (act === 'sound') { save.sound = AU.sound = !save.sound; AU.ambient(save.sound); persist(); showSettings(); }
    else if (act === 'music') { save.music = !save.music; AU.setMusic(save.music); persist(); showSettings(); }
    else if (act === 'haptics') { save.haptics = AU.haptics = !save.haptics; persist(); if (save.haptics) AU.vibe(20); showSettings(); }
    else if (act === 'lang') { localStorage.setItem('cs.lang', lang === 'tr' ? 'en' : 'tr'); location.reload(); }
    else if (act === 'reset') showSettings(true);
    else if (act === 'resetGo') {
      Object.assign(save, { unlocked: 1, current: 1, best: {}, hints: {}, stats: {} }); persist();
      closeSheet(); renderMenu(); startDemo();
    }
  });

  const press = (id, fn) => $(id).addEventListener('click', () => { AU.unlock(); fn(); });
  press('mPlay', () => { AU.play('tap'); load(save.current || 1); });
  press('mLevels', () => { AU.play('tap'); showLevels(); });
  press('mRules', () => { AU.play('tap'); openSheet(`<h2>${t('rules')}</h2>${t('rulesBody')}<div class="sheet-actions"><button class="btn small" data-act="close">${t('close')}</button></div>`); });
  press('mSettings', () => { AU.play('tap'); showSettings(); });
  press('gHome', () => { AU.play('tap'); closeSheet(); show('menu'); });
  press('bFwd', () => move(1));
  press('bBack', () => move(-1));
  press('bUndo', undo);
  press('bRestart', restart);
  press('bHint', doHint);
  press('bSkip', () => {
    if (lv.id < LEVELS.length) { save.unlocked = Math.max(save.unlocked, lv.id + 1); persist(); load(lv.id + 1); }
  });

  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || $('game').hidden) return;
    const k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowUp' || k === 'w' || k === 'd') move(1);
    else if (k === 'ArrowLeft' || k === 'ArrowDown' || k === 's' || k === 'a') move(-1);
    else if (k === 'z' || k === 'Backspace') undo();
    else if (k === 'r') restart();
    else if (k === 'h') doHint();
    else if (k === 'Enter' && won && !busy && lv.id < LEVELS.length) load(lv.id + 1);
    else if (k === 'Escape') { if (!$('sheet').hidden && !won) closeSheet(); else if ($('sheet').hidden) show('menu'); }
    else if (k === 'Tab') {
      const r = E.reps(L, s), cur = sel >= 0 ? r.indexOf(group(sel)) : -1;
      sel = r[(cur + (e.shiftKey ? r.length - 1 : 1)) % r.length]; hud();
    } else if (/^[1-6]$/.test(k) && +k <= L.n) { sel = +k - 1; hud(); }
    else return;
    e.preventDefault();
  });

  // Repaint whenever the play area changes size (rotation, browser bars, fonts), so the painted
  // squares and the boats never drift apart.
  const refit = () => { if (!$('game').hidden) fitBoard(); if (!$('menu').hidden && startDemo.fit) startDemo.fit(); };
  window.addEventListener('resize', refit);
  if (window.ResizeObserver) { let rq = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(rq); rq = requestAnimationFrame(refit); }); ro.observe($('stage')); ro.observe(document.querySelector('.demo-stage')); }

  $('bFwd').querySelector('span').textContent = t('fwd');
  $('bBack').querySelector('span').textContent = t('back');
  $('bUndo').querySelector('span').textContent = t('undo');
  $('bRestart').querySelector('span').textContent = t('restart');
  $('bHint').querySelector('span').textContent = t('hint');
  $('bSkip').querySelector('span').textContent = t('skip');
  $('bSkip').hidden = !DEV;

  if (!LEVELS.length) { document.body.textContent = 'levels.js missing'; return; }
  show('menu');
})();

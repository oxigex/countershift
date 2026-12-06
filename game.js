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
      tagline: 'kanal kasabasında bir bulmaca', play: 'Başla', cont: 'Devam et · {0}', levels: 'Harita', rules: 'Nasıl oynanır',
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
      dFwd: 'ileri', dBack: 'geri', chapter: '{0}. Mahalle{1}',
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
        <li><b>Akıntı</b> (akan oklar): kendi hamlesiyle üstüne gelen tekneyi okların yönünde bir kare daha sürükler.</li>
        <li><b>Asma köprü</b> her hamlede bir kalkar, bir iner. Kalkıkken (yeşil fener) altından geçilir, inikken (kırmızı) geçilmez. Bölüm başında kalkıktır.</li>
        <li><b>Feribot</b> senin değildir: her hamleden sonra burnu yönünde bir kare gider, önü kapanınca geri döner. Noktalar rotasını gösterir. Tekneler onu, o da tekneleri durdurur.</li>
        <li>Teknenin üstünde parmağını burnu yönünde kaydırırsan ileri, tersine kaydırırsan geri gider.</li>
        <li>Süre yok, ceza yok. Geri al ve Baştan sınırsız. Takılırsan İpucu’na bas.</li></ol>`,
      tip_l1: 'İleri’ye bas: tekne burnunun gösterdiği yöne gider. Onu kendi renkli şamandırasına götür.',
      tip_l2: 'Halatla bağlı tekneler birlikte, her biri kendi burnu yönünde gider. Geri, tornistan çeker.',
      tip_slip: 'Takılan tekne durur; halat gevşer, ötekiler yine ilerler.',
      tip_groups: 'Birden çok grup var. Oynatacağın grubu bir teknesine dokunarak seç.',
      tip_gate: 'Kanal kapağı yalnızca bir tekne vinçli iskelenin üstündeyken açılır.',
      tip_rot: 'Girdaba giren teknenin burnu saat yönünde döner ve öyle kalır.',
      tip_split: 'İki kazık arasındaki kesiciye giren tekne halatından kurtulur.',
      tip_current: 'Akıntıya giren tekne okların yönünde bir kare daha sürüklenir.',
      tip_bridge: 'Asma köprü her hamlede bir kalkar, bir iner. Kalkıkken geç.',
      tip_ferry: 'Feribot her hamleden sonra bir kare gider; önü kapanınca geri döner. Onu sen yönetemezsin.',
      ferryTap: 'Feribot kendi rotasında gider; onu yönetemezsin.',
    },
    en: {
      tagline: 'a puzzle in a canal town', play: 'Play', cont: 'Continue · {0}', levels: 'Map', rules: 'How to play',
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
      dFwd: 'forward', dBack: 'back', chapter: 'District {0}{1}',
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
        <li>A <b>current</b> (flowing arrows) carries a boat that arrives on it by its own move one more square the way it flows.</li>
        <li>A <b>drawbridge</b> rises and lowers on every move. Up (green lamp): boats pass under. Down (red): they cannot. It starts up.</li>
        <li>A <b>ferry</b> is not yours: after every move it steps one square along its bow, and turns around when the way is shut. The dots show its route. Boats stop it and it stops boats.</li>
        <li>Swipe on a boat along its bow to move Forward, against it to move Back.</li>
        <li>No timer, no penalty. Undo and Restart are unlimited. Stuck? Press Hint.</li></ol>`,
      tip_l1: 'Press Forward: the boat goes the way its bow points. Take it to the buoy of its colour.',
      tip_l2: 'Boats tied with rope move together, each the way its own bow points. Back rows astern.',
      tip_slip: 'A stopped boat stays put; the rope slackens and the others still move.',
      tip_groups: 'There is more than one group. Tap a boat to choose which group moves.',
      tip_gate: 'The lock gate opens only while a boat sits on the winch pontoon.',
      tip_rot: 'A boat entering the whirlpool turns clockwise and stays turned.',
      tip_split: 'A boat entering the cutter between two stakes is freed from its rope.',
      tip_current: 'A boat that enters a current is carried one more square the way it flows.',
      tip_bridge: 'The drawbridge rises and lowers on every move. Pass while it is up.',
      tip_ferry: 'The ferry steps one square after every move and turns around when blocked. You cannot steer it.',
      ferryTap: 'The ferry keeps to its route; you cannot steer it.',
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

  // ---------- the map: a boardwalk winding up through the harbour, one stop per level ----------
  // Level 1 is at the bottom. Only the chapters near the view are drawn, so 1000 stops stay light.
  const STEP = 96, PAD_TOP = 190, PAD_BOT = 250, CH_LEN = 50;
  const starsFor = id => { const b = save.best[id], l = LEVELS[id - 1]; return !b ? 0 : b <= l.len ? 3 : b <= Math.ceil(l.len * 1.5) ? 2 : 1; };
  const mapH = () => PAD_TOP + PAD_BOT + (LEVELS.length - 1) * STEP;
  function nodeXY(i, W) { // i: level id
    const amp = Math.min(W * .3, 130), t = i * .55;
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
  function island(r, x, y, sz, P) {
    let s = '';
    const pts = []; for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, rr = sz * (.75 + r() * .4); pts.push([x + Math.cos(a) * rr * 1.25, y + Math.sin(a) * rr * .7]); }
    const blob = smooth(pts.concat([pts[0], pts[1]]).slice(0, 11));
    s += `<path d="${blob}" transform="translate(0 7)" fill="rgba(0,40,70,.25)"/><path d="${blob}" fill="#e9d2a2" stroke="#fff6dd" stroke-width="3"/>`;
    s += `<ellipse cx="${x}" cy="${y - sz * .08}" rx="${sz * .95}" ry="${sz * .48}" fill="${P.green}"/>`;
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const hx = x + (k - (n - 1) / 2) * sz * .55, hy = y - sz * .2 + r() * sz * .15, hw = sz * .34, hh = sz * .28;
      const roof = ['#d9643a', '#c85532', '#e48a4c', '#7d8f9c'][Math.floor(r() * 4)];
      s += `<rect x="${hx - hw / 2}" y="${hy - hh}" width="${hw}" height="${hh}" fill="#f6e7cf" stroke="#d6c4a6"/>`;
      s += `<path d="M${hx - hw * .62} ${hy - hh}L${hx} ${hy - hh - hw * .45}L${hx + hw * .62} ${hy - hh}z" fill="${roof}"/>`;
      s += `<rect x="${hx - hw * .12}" y="${hy - hh * .55}" width="${hw * .24}" height="${hh * .3}" fill="#ffc86a"/>`;
    }
    if (r() < .6) { const tx = x + sz * (r() < .5 ? -.8 : .8), ty = y - sz * .1; s += `<circle cx="${tx}" cy="${ty - sz * .25}" r="${sz * .26}" fill="#4f8a3e"/><circle cx="${tx - sz * .08}" cy="${ty - sz * .32}" r="${sz * .12}" fill="#6aa64a"/>`; }
    return s;
  }
  function bandHTML(c, W) {
    const P = Board.palette(c), r = mrng(c * 977 + 13);
    P.green = ['#6aa64a', '#5d9643', '#7aa84a', '#5f9a52'][c % 4];
    const first = c * CH_LEN + 1, last = Math.min(LEVELS.length, first + CH_LEN - 1);
    const top = nodeXY(last, W)[1] - STEP / 2 - (last === LEVELS.length ? PAD_TOP : 0), bottom = nodeXY(first, W)[1] + STEP / 2 + (c === 0 ? PAD_BOT : 0);
    const H = bottom - top;
    let svg = `<svg class="band-art" width="${W}" height="${H}" viewBox="0 ${top} ${W} ${H}" aria-hidden="true">`;
    for (let k = 0; k < H / 40; k++) { const x = r() * W, y = top + r() * H; svg += `<path d="M${x} ${y}q7 -5 14 0t14 0" class="wv"/>`; }
    for (let y = top + 60; y < bottom - 40; y += 150 + r() * 120) {
      const left = r() < .5, x = left ? W * (.07 + r() * .1) : W * (.83 + r() * .1);
      svg += island(r, x, y, 34 + r() * 22, P);
    }
    if (r() < .7) { const y = top + r() * H, x = r() < .5 ? 24 : W - 24; svg += `<g transform="translate(${x} ${y})"><path d="M-9 0L-6 -46H6L9 0z" fill="#f3ece2"/><path d="M-8 -12H8M-7 -28H7" stroke="#d2453a" stroke-width="7"/><rect x="-7" y="-58" width="14" height="12" fill="#ffe08a"/><path d="M-10 -58L0 -70L10 -58z" fill="#c03a30"/></g>`; }
    const pts = []; for (let i = Math.max(1, first - 1); i <= Math.min(LEVELS.length, last + 1); i++) pts.push(nodeXY(i, W));
    const d = smooth(pts);
    svg += `<path d="${d}" class="walk-shadow"/><path d="${d}" class="walk"/><path d="${d}" class="walk-planks"/>`;
    svg += '</svg>';
    let html = `<div class="band" data-c="${c}" style="top:${top}px;height:${H}px;background:linear-gradient(180deg, ${P.deep}, ${P.water} 50%, ${P.deep})">${svg}`;
    const [sx, sy] = nodeXY(first, W);
    html += `<div class="sign chap-sign" style="left:${sx < W / 2 ? sx + 70 : sx - 70}px;top:${sy - top + 8}px"><b>${t('chapter', c + 1, '')}</b><span>${chapName(c)}</span></div>`;
    for (let i = first; i <= last; i++) {
      const [x, y] = nodeXY(i, W), ok = canPlay(i), st = starsFor(i);
      const cls = ['node', st ? 'done' : '', i === save.current ? 'cur' : '', ok ? '' : 'locked'].join(' ');
      html += `<button class="${cls}" data-level="${i}" style="left:${x}px;top:${y - top}px" ${ok ? '' : 'disabled'} aria-label="${t('level', i)}"><b>${i}</b>`;
      if (st) html += `<span class="nstars">${[1, 2, 3].map(k => `<i class="${k <= st ? 'on' : ''}"></i>`).join('')}</span>`;
      html += '</button>';
    }
    return html + '</div>';
  }
  let mapW = 0, mapRaf = 0, lastMarker = 0;
  function renderBands(force) {
    const sc = $('mapScroll'), inner = $('mapInner'), W = sc.clientWidth;
    if (force || W !== mapW) { inner.innerHTML = '<div class="marker" id="mapMarker"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8v48" stroke="#4a2f1c" stroke-width="5"/><path d="M52 10l30 12-30 12z" fill="#e2553b"/><path d="M12 60h76l-12 22H24z" fill="#2e6fd0" stroke="#183e7a" stroke-width="4"/><path d="M18 60h64" stroke="#fff" stroke-width="5"/></svg></div>'; mapW = W; inner.style.height = mapH() + 'px'; }
    const H = mapH(), y0 = sc.scrollTop, y1 = y0 + sc.clientHeight;
    const nch = Math.ceil(LEVELS.length / CH_LEN), want = new Set();
    for (let c = 0; c < nch; c++) {
      const first = c * CH_LEN + 1, last = Math.min(LEVELS.length, first + CH_LEN - 1);
      const top = nodeXY(last, W)[1] - STEP, bottom = nodeXY(first, W)[1] + STEP;
      if (bottom > y0 - 600 && top < y1 + 600) want.add(c);
    }
    for (const b of [...inner.querySelectorAll('.band')]) if (!want.has(+b.dataset.c)) b.remove();
    for (const c of want) if (!inner.querySelector(`.band[data-c="${c}"]`)) inner.insertAdjacentHTML('beforeend', bandHTML(c, W));
    // the chapter name in the header follows the view
    const mid = (y0 + y1) / 2, lv = Math.max(1, Math.min(LEVELS.length, Math.round((H - PAD_BOT - mid) / STEP) + 1));
    $('mapChap').textContent = chapName(chapterOf(lv));
  }
  function placeMarker(id, animate) {
    const m = $('mapMarker'); if (!m) return;
    const [x, y] = nodeXY(id, mapW);
    m.classList.toggle('moving', !!animate);
    m.style.transform = `translate(${x}px, ${y - 58}px)`;
  }
  function showMap() {
    show('map');
    const sc = $('mapScroll');
    renderBands(true);
    const cur = Math.min(save.current, LEVELS.length), from = lastMarker && lastMarker !== cur ? lastMarker : cur;
    sc.scrollTop = nodeXY(from, mapW)[1] - sc.clientHeight * .55;
    renderBands();
    placeMarker(from, false);
    if (from !== cur) setTimeout(() => {
      placeMarker(cur, true);
      sc.scrollTo({ top: nodeXY(cur, mapW)[1] - sc.clientHeight * .55, behavior: 'smooth' });
      AU.play('seat', 2);
    }, 450);
    lastMarker = cur;
    let total = 0; for (const id in save.best) total += starsFor(+id);
    $('mapStars').textContent = total;
    $('mapPlay').textContent = t('cont', t('level', cur));
  }
  $('mapScroll').addEventListener('scroll', () => { cancelAnimationFrame(mapRaf); mapRaf = requestAnimationFrame(() => renderBands()); }, { passive: true });
  $('mapInner').addEventListener('click', e => {
    const b = e.target.closest('.node'); if (!b || b.disabled) return;
    AU.unlock(); AU.play('tap'); load(+b.dataset.level);
  });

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
  const onSwipe = (i, sign) => { if (won || busy) return; tapPiece(i); move(sign); };
  const board = new Board($('board'), B3 ? { onTap: tapPiece, onSwipe, canvas: $('game3d') } : { onTap: tapPiece, onSwipe, scene: $('gameScene'), water: $('gameWater') });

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
    if (L && L.ferry[i]) { msg(t('ferryTap')); return; }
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
    if (r.ev & E.EV.CURRENT) AU.play('current', 0, 0.14);
    if (L.hasBridge) AU.play('bridge', E.bridgeUp(L, r.s) ? 1 : 0, 0.2);
    if (L.hasFerry) { let turned = false; for (let i = 0; i < L.n; i++) if (L.ferry[i] && prev[L.n + i] !== r.s[L.n + i]) turned = true; AU.play(turned ? 'ferryTurn' : 'ferry', 0, 0.22); }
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
  press('mLevels', () => { AU.play('tap'); showMap(); });
  press('mapHome', () => { AU.play('tap'); show('menu'); });
  press('mapPlay', () => { AU.play('tap'); load(save.current || 1); });
  press('mRules', () => { AU.play('tap'); openSheet(`<h2>${t('rules')}</h2>${t('rulesBody')}<div class="sheet-actions"><button class="btn small" data-act="close">${t('close')}</button></div>`); });
  press('mSettings', () => { AU.play('tap'); showSettings(); });
  press('gHome', () => { AU.play('tap'); closeSheet(); showMap(); });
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
    } else if (/^[1-6]$/.test(k) && +k <= L.n && !L.ferry[+k - 1]) { sel = +k - 1; hud(); }
    else return;
    e.preventDefault();
  });

  // Repaint whenever the play area changes size (rotation, browser bars, fonts), so the painted
  // squares and the boats never drift apart.
  const refit = () => { if (!$('game').hidden) fitBoard(); if (!$('menu').hidden && startDemo.fit) startDemo.fit(); };
  window.addEventListener('resize', refit);
  if (window.ResizeObserver) { let rq = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(rq); rq = requestAnimationFrame(refit); }); ro.observe($('stage')); ro.observe(document.querySelector('.demo-stage')); }

  $('mapTitle').textContent = t('levels');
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

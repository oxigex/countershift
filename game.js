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
  // Opening the game with ?hepsi unlocks every level for looking around (remembered on this device);
  // ?hepsi=0 locks them again. Real progress is not moved by playing ahead.
  const query = new URLSearchParams(location.search);
  if (query.has('hepsi')) localStorage.setItem('cs.all', query.get('hepsi') === '0' ? '0' : '1');
  // deneme.html: a handful of sample levels, all open, with its own save, to judge difficulty by playing
  const TEST = !!window.CS_TEST;
  const ALL = TEST || DEV || localStorage.getItem('cs.all') === '1';
  const lang = (localStorage.getItem('cs.lang') || navigator.language || 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en';
  document.documentElement.lang = lang;

  // One neighbourhood of the canal town per 20-level district; each has its own light and colours.
  const CHAPTERS = [
    ['Değirmen Kanalı', 'Mill Canal'], ['Tuz İskelesi', 'Salt Quay'], ['Balıkçılar', 'Fishers’ Row'], ['Kayıkhane', 'The Boathouse'],
    ['Halatçılar', 'Ropewalk'], ['Fener Burnu', 'Lantern Point'], ['Kireç Rıhtımı', 'Lime Wharf'], ['Söğütlü Ark', 'Willow Cut'],
    ['Bakır Köprü', 'Copper Bridge'], ['Mavi Havuz', 'Blue Basin'], ['Sis Limanı', 'Fog Harbour'], ['Çan Kulesi', 'Bell Tower'],
    ['Kuru Havuz', 'Dry Dock'], ['Yel Değirmeni', 'Windmill Reach'], ['İncir Bahçesi', 'Fig Garden'], ['Taş Mahzen', 'Stone Cellars'],
    ['Martı Adası', 'Gull Isle'], ['Gümrük', 'Customs House'], ['Dokumacılar', 'Weavers’ Quay'], ['Son Fener', 'Last Light'],
  ];
  const chapterOf = id => Math.floor((id - 1) / 20);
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
      hint1: 'En az {0} hamle kaldı. Işıldayan tekne sıradaki hamlede.', thinking: 'Liman ustası düşünüyor…', rotate: 'Telefonu dik tut',
      hint2: 'Sıradaki hamlenin yönü: {0}.', hint3: 'Sıradaki hamle: bu grup, {0}.',
      dFwd: 'ileri', dBack: 'geri', dMag: 'mıknatıs', magnet: 'Mıknatıs', chapter: '{0}. Mahalle{1}',
      praise1: ['Başardın!', 'Limana vardın!'], praise2: ['Harika!', 'Çok iyi seyir!', 'Güzel rota!'], praise3: ['Usta kaptan!', 'Muhteşem rota!', 'Tam isabet!'],
      newRecord: 'Yeni rekor!', unlocked: '{0}. bölüm açıldı', newDistrict: 'Yeni mahalle açıldı: {0}',
      newTag: 'YENİ', fogHint: '{0}. bölümü geç, sis dağılsın', fogNew: 'Yeni bir parça seni bekliyor',
      fogMore: 'Sisin ardında {0} mahalle daha', newChap: 'Yeni mahalle: {0}', storm: 'Fırtına', boss: 'Mahalle finali',
      sound: 'Ses efektleri', music: 'Müzik', haptics: 'Titreşim', language: 'Dil', on: 'Açık', off: 'Kapalı',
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
        <li><b>Uzun tekne (mavna)</b> iki kare kaplar ve iki karelik yerine tam oturmalıdır. Her iki ucu da vinçli iskeleye basar. Girdap onu döndüremez. Öne giden ucu akıntıya girerse tamamı sürüklenir, halat kesiciye girerse halatından kurtulur.</li>
        <li><b>Akıntı</b> (akan oklar): kendi hamlesiyle üstüne gelen tekneyi okların yönünde bir kare daha sürükler.</li>
        <li><b>Asma köprü</b> her hamlede bir kalkar, bir iner. Kalkıkken (yeşil fener) altından geçilir, inikken (kırmızı) geçilmez. Bölüm başında kalkıktır.</li>
        <li><b>Mıknatıs duba:</b> Mıknatıs düğmesiyle, seçili gruptaki her tekne aynı satır ya da sütunda gördüğü en yakın dubaya doğru bir kare kayar. Duvar ve kapalı kapak çekimi keser; eşit uzaklıkta iki duba birbirini götürür.</li>
        <li><b>Mayın:</b> mayına değen tekne parçalanır ve bölüm baştan başlar.</li>
        <li><b>Köpek balığı</b> feribot gibi yüzer ama ısırır: ona tekne sürmek ya da yüzeceği karede (kırmızı halka) tekne bırakmak tekneyi parçalar ve bölüm baştan başlar.</li>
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
      tip_buoy: 'Mıknatıs duba: Mıknatıs’a basınca, dubayla aynı satır ya da sütundaki seçili tekneler burnu nereye bakarsa baksın ona doğru bir kare kayar.',
      tip_mine: 'Dikkat! Mayına değen tekne parçalanır ve bölüm baştan başlar. Geri al kurtarmaz: hamleden önce düşün.',
      tip_shark: 'Köpek balığı her hamleden sonra bir kare yüzer. Ona tekne sürersen ya da kırmızı halkada bırakırsan tekne parçalanır, bölüm baştan başlar.',
      boomMine: 'Mayın! Tekne parçalandı — bölüm baştan.', boomShark: 'Köpek balığı tekneyi parçaladı — bölüm baştan.', sharkTap: 'Köpek balığını yönetemezsin; yolundan çekil.',
      tip_long: 'Mavna iki kare kaplar: iki karelik yerine tam oturt. Her iki ucu da vinçli iskeleye basar.',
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
      hint1: 'At least {0} moves left. The glowing boat is in the next move.', thinking: 'The harbour master is thinking…', rotate: 'Turn your phone upright',
      hint2: 'Direction of the next move: {0}.', hint3: 'Next move: this group, {0}.',
      dFwd: 'forward', dBack: 'back', dMag: 'magnet', magnet: 'Magnet', chapter: 'District {0}{1}',
      praise1: ['You did it!', 'Safe in harbour!'], praise2: ['Great!', 'Well sailed!', 'Nice course!'], praise3: ['Master captain!', 'Perfect course!', 'Bullseye!'],
      newRecord: 'New record!', unlocked: 'Level {0} unlocked', newDistrict: 'New district open: {0}',
      newTag: 'NEW', fogHint: 'Clear level {0} to lift the fog', fogNew: 'A new piece is waiting',
      fogMore: '{0} more districts beyond the fog', newChap: 'New district: {0}', storm: 'Storm', boss: 'District finale',
      sound: 'Sound effects', music: 'Music', haptics: 'Vibration', language: 'Language', on: 'On', off: 'Off',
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
        <li><b>A barge</b> (long boat) covers two squares and must sit exactly in its two-square berth. Either end presses the crane quay. A whirlpool cannot turn it. When its leading end enters a current the whole barge drifts; when it enters a cutter it is freed.</li>
        <li>A <b>current</b> (flowing arrows) carries a boat that arrives on it by its own move one more square the way it flows.</li>
        <li>A <b>drawbridge</b> rises and lowers on every move. Up (green lamp): boats pass under. Down (red): they cannot. It starts up.</li>
        <li><b>Magnet buoy:</b> the Magnet button slides every boat of the chosen group one square towards the nearest buoy in its row or column. Walls and closed gates cut the pull; two buoys equally near cancel out.</li>
        <li><b>Mines:</b> a boat that touches one is wrecked and the level starts over.</li>
        <li>A <b>shark</b> swims like a ferry but bites: drive into it, or leave a boat on the square it swims into (red ring), and the boat is wrecked and the level starts over.</li>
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
      tip_buoy: 'Magnet buoy: press Magnet and every chosen boat in line with it slides one square towards it, whatever way its bow points.',
      tip_mine: 'Careful! A boat that touches a mine is wrecked and the level starts over. Undo cannot save it: think first.',
      tip_shark: 'The shark swims one square after every move. Drive into it, or leave a boat in its red ring, and the boat is wrecked: the level starts over.',
      boomMine: 'Mine! The boat is wrecked — starting over.', boomShark: 'The shark wrecked the boat — starting over.', sharkTap: 'You cannot steer the shark; stay out of its way.',
      tip_long: 'A barge covers two squares: fit it into its two-square berth. Either end presses the crane quay.',
      tip_current: 'A boat that enters a current is carried one more square the way it flows.',
      tip_bridge: 'The drawbridge rises and lowers on every move. Pass while it is up.',
      tip_ferry: 'The ferry steps one square after every move and turns around when blocked. You cannot steer it.',
      ferryTap: 'The ferry keeps to its route; you cannot steer it.',
    },
  };
  const t = (k, ...a) => (STR[lang][k] || STR.en[k] || k).replace(/\{(\d)\}/g, (_, i) => a[i]);

  // ---------- save ----------
  const SAVE = TEST ? 'countershift.deneme.v1' : 'countershift.save.v1';
  let save = null;
  try { save = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { save = null; }
  save = Object.assign({ unlocked: 1, current: 1, best: {}, hints: {}, stats: {}, sound: true, music: true, haptics: true }, save || {});
  const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) { /* private mode */ } };
  // v6 is a new campaign of 300 levels; only the first 30 lessons are the same puzzles. Results beyond
  // them go and play continues from level 31 at the latest.
  if (!TEST && save.lv === 6) { // v7 swapped districts 9, 10 and 15 for magnet water: their results go
    for (const bag of [save.best, save.hints, save.stats]) for (const id of Object.keys(bag)) if ((+id > 160 && +id <= 200) || +id > 280) delete bag[id];
    save.lv = 7; persist();
  }
  const LEVELS_V = 7;
  if (!TEST && (save.lv || 3) < 6) {
    for (const bag of [save.best, save.hints, save.stats]) for (const id of Object.keys(bag)) if (+id > 30) delete bag[id];
    save.unlocked = Math.min(save.unlocked, 31); save.current = Math.min(save.current, save.unlocked); save.seen = 0;
    save.lv = LEVELS_V; persist();
  }
  const stat = id => save.stats[id] || (save.stats[id] = { plays: 0, restarts: 0, undos: 0, hints: 0, solves: 0, firstSolveMs: null });
  const canPlay = id => ALL || id <= save.unlocked;
  const resume = () => Math.min(save.current, ALL ? LEVELS.length : save.unlocked); // where "continue" goes
  AU.sound = save.sound; AU.music = save.music; AU.haptics = save.haptics;

  // ---------- screens ----------
  function show(id) {
    for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
    window.scrollTo(0, 0);
    if (id === 'menu') startDemo(); else stopDemo();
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
    guard();
  }
  function closeSheet() { $('sheet').hidden = true; $('sheet').classList.remove('in'); }

  // ---------- menu ----------
  let demo = null, demoTimer = 0, demoRun = 0;
  function renderMenu() {
    const solved = Object.keys(save.best).length;
    $('mTag').textContent = t('tagline');
    $('mPlay').textContent = solved || resume() > 1 ? t('cont', t('level', resume())) : t('play');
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

  // ---------- the map: a walk winding up through the town, one stop per level ----------
  // Level 1 is at the bottom. The map shows the neighbourhoods reached so far and the next one
  // under fog; the fog lifts when its first level opens. Only bands near the view are drawn.
  const STEP = 96, PAD_TOP = 250, PAD_BOT = 250, CH_LEN = 20, MA = window.CSMapArt;
  const NCH = Math.ceil(LEVELS.length / CH_LEN);
  const starsFor = id => { const b = save.best[id], l = LEVELS[id - 1]; return !b ? 0 : b <= l.len ? 3 : b <= Math.ceil(l.len * 1.5) ? 2 : 1; };
  const chapRange = c => [c * CH_LEN + 1, Math.min(LEVELS.length, c * CH_LEN + CH_LEN)];
  const reachedChap = () => chapterOf(Math.min(save.unlocked, LEVELS.length));
  const frontier = () => ALL ? NCH - 1 : Math.min(NCH - 1, reachedChap() + 1);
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
    const th = MA.theme(c), prev = MA.theme(Math.max(0, c - 1)), next = MA.theme(c + 1), r = mrng(c * 977 + 13);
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
      if (Math.abs(x - pxx) > 46 && (side ? W - sw - x : x - sw) > 30) svg += MA.island(r, x, y, 13 + r() * 8, c);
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
    if (!fog) svg += MA.landmark(c, lmX, lmY, ls, starsFor(last) > 0 && last % CH_LEN === 0);
    const pts = []; for (let i = Math.max(1, first - 1); i <= Math.min(mapLast, last + 1); i++) pts.push(nodeXY(i, W));
    svg += MA.walk(smooth(pts), th);
    if (c > 0) { const a = nodeXY(first - 1, W), b = nodeXY(first, W); svg += MA.gate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 10, c, !fog); }
    svg += '</svg>';
    const edgeB = mix(prev.sea, th.sea), edgeT = mix(th.sea, next.sea);
    let html = `<div class="band mood-${th.mood}" data-c="${c}" style="top:${top}px;height:${H}px;background:linear-gradient(180deg, ${c === NCH - 1 ? th.sea : edgeT}, ${th.sea} 14%, ${th.deep} 50%, ${th.sea} 86%, ${c === 0 ? th.sea : edgeB})">${svg}`;
    if (th.mood === 'fog') for (let k = 0; k < 4; k++) html += `<div class="mist" style="top:${(H * (.12 + k * .22)).toFixed(0)}px;animation-delay:${(-k * 6).toFixed(0)}s"></div>`;
    for (let k = 0; k < 2; k++) html += `<div class="cshadow" style="top:${(H * (.15 + k * .45 + r() * .2)).toFixed(0)}px;animation-duration:${(70 + r() * 40).toFixed(0)}s;animation-delay:${(-r() * 90).toFixed(0)}s"></div>`;
    html += `<div class="mgull" style="top:${(H * (.1 + r() * .8)).toFixed(0)}px;animation-duration:${(26 + r() * 16).toFixed(0)}s;animation-delay:${(-r() * 40).toFixed(0)}s"><svg viewBox="0 0 30 14" aria-hidden="true"><path d="M1 8Q8 0 15 8Q22 0 29 8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg></div>`;
    html += `<div class="sailer" style="top:${(H * (.2 + r() * .6)).toFixed(0)}px;animation-duration:${(50 + r() * 30).toFixed(0)}s;animation-delay:${(-r() * 60).toFixed(0)}s">${SAILER}</div>`;
    const [sx, sy] = nodeXY(first, W), signX = sx < W / 2 ? sx + 74 : sx - 74;
    if (fog) {
      // the next neighbourhood: its name and what is waiting, the rest hidden in cloud
      const hasNew = LEVELS.slice(first - 1, last).some(l => MA.icon(l.tip || ''));
      html += `<div class="fogcover">${Array.from({ length: Math.ceil(H / 70) }, () => `<i class="puff" style="left:${(r() * 100 - 20).toFixed(0)}%;top:${(r() * (H - 60) + 40).toFixed(0)}px;width:${(160 + r() * 200).toFixed(0)}px;height:${(110 + r() * 110).toFixed(0)}px;--dx:${((r() - .5) * 300).toFixed(0)}px;animation-delay:${(-r() * 9).toFixed(1)}s"></i>`).join('')}</div>`;
      html += `<div class="sign fog-sign" style="top:${(sy - top - 300).toFixed(0)}px"><i class="lock">${SVG_LOCK}</i><b>${t('chapter', c + 1, '')}</b><span>${chapName(c)}</span><em>${t('fogHint', first - 1)}</em>${hasNew ? `<em class="new">${t('fogNew')}</em>` : ''}</div>`;
      if (c < NCH - 1) html += `<div class="fog-more" style="top:${(PAD_TOP * .5).toFixed(0)}px">${t('fogMore', NCH - c - 1)}</div>`;
      return html + '</div>';
    }
    const done = chapStars(c), all = (last - first + 1) * 3;
    html += `<div class="sign chap-sign${done === all ? ' full' : ''}" style="left:${signX}px;top:${sy - top + 8}px"><b>${t('chapter', c + 1, '')}</b><span>${chapName(c)}</span><em>★ ${done} / ${all}</em></div>`;
    for (let i = first; i <= last; i++) {
      const [x, y] = nodeXY(i, W), ok = canPlay(i), st = starsFor(i), l = LEVELS[i - 1];
      const boss = i % CH_LEN === 0, ic = MA.icon(l.tip || '');
      const cls = ['node', st ? 'done' : '', i === save.current ? 'cur' : '', ok ? '' : 'locked', boss ? 'boss' : '', l.hard ? 'hard' : '', ic ? 'nw' : '', i === freshId ? 'fresh' : ''].join(' ').replace(/\s+/g, ' ');
      html += `<button class="${cls}" data-level="${i}" style="left:${x}px;top:${y - top}px" ${ok ? '' : 'disabled'} aria-label="${t('level', i)}"><b>${i}</b>`;
      if (st) html += `<span class="nstars">${[1, 2, 3].map(k => `<i class="${k <= st ? 'on' : ''}"></i>`).join('')}</span>`;
      if (ic) html += `<span class="nbadge">${t('newTag')}</span><span class="nicon ${x > W / 2 ? 'l' : 'r'}">${ic}</span>`;
      if (l.hard) html += `<span class="nstorm">${SVG_STORM}</span>`;
      if (boss) html += `<span class="ncrown">${SVG_CROWN}</span>`;
      html += '</button>';
    }
    if (c === revealChap) html += `<div class="fogcover lifting">${Array.from({ length: Math.ceil(H / 70) }, () => `<i class="puff" style="left:${(r() * 100 - 20).toFixed(0)}%;top:${(r() * (H - 60) + 40).toFixed(0)}px;width:${(160 + r() * 200).toFixed(0)}px;height:${(110 + r() * 110).toFixed(0)}px;--dx:${((r() - .5) * 400).toFixed(0)}px"></i>`).join('')}</div>`;
    return html + '</div>';
  }
  let mapW = 0, mapRaf = 0, lastMarker = 0;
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
    const sc = $('mapScroll'), rc = reachedChap();
    // a neighbourhood reached for the first time: its fog lifts on this visit
    if (save.seen == null) save.seen = rc;
    revealChap = !ALL && rc > save.seen ? rc : -1;
    if (rc > save.seen) { save.seen = rc; persist(); }
    // a level opened since the map was last seen pops into place
    if (seenUnlock == null) seenUnlock = save.unlocked;
    freshId = !ALL && save.unlocked > seenUnlock ? save.unlocked : 0;
    seenUnlock = save.unlocked;
    if (freshId) setTimeout(() => { AU.play('unlock'); AU.vibe(12); }, 900);
    setTimeout(() => { freshId = 0; }, 2500);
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
      setTimeout(() => { mapToast(t('newChap', rcName)); AU.play('win'); }, 700);
      setTimeout(() => { revealChap = -1; }, 3400);
    }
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
  let lv, L, s0, s, hist, moves, sel, hint, startedAt, won, busy = false, loadNo = 0;
  const onSwipe = (i, sign) => { if (won || busy) return; tapPiece(i); move(sign); };
  const board = new Board($('board'), B3 ? { onTap: tapPiece, onSwipe, canvas: $('game3d') } : { onTap: tapPiece, onSwipe, scene: $('gameScene'), water: $('gameWater') });

  function load(id) {
    id = Math.max(1, Math.min(LEVELS.length, id | 0));
    if (!canPlay(id)) id = Math.min(save.unlocked, LEVELS.length);
    loadNo++;
    lv = LEVELS[id - 1]; L = E.parse(lv); s0 = E.initState(L);
    $('bMag').hidden = !L.hasBuoy; document.querySelector('.dock').classList.toggle('has-mag', L.hasBuoy);
    s = s0; hist = []; moves = 0; sel = -1; hint = null; won = false; busy = false; startedAt = Date.now();
    save.current = id; stat(id).plays++; persist();
    closeSheet(); show('game');
    board.setPalette(chapterOf(id));
    board.setLevel(lv, L, s);
    fitBoard(); board.dropIn();
    msg('');
    // the card about a new piece: shown the first time, closed with a tap or the first move, and kept
    // behind the "?" button afterwards
    $('tipText').textContent = lv.tip ? t('tip_' + lv.tip) : '';
    showTip(!!lv.tip && !(save.tips && save.tips[lv.tip]));
    hud();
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
    const hp = hint && hint.r && hint.r.path;
    board.setHint(hp && hint.tier >= 1 ? hint.r.path[0][0] : -1);
    const hs = hp && hint.tier >= 2 ? hint.r.path[0][1] : null;
    $('bFwd').classList.toggle('glow', hs === 1);
    $('bBack').classList.toggle('glow', hs === -1);
    $('bMag').classList.toggle('glow', hs === 0);
    $('bFwd').classList.toggle('nudge', lv.id === 1 && moves === 0 && !won);
    $('gChap').textContent = lv.tier ? `Deneme · ${lv.tier}` : chapName(chapterOf(lv.id)) + (lv.id % 20 === 0 ? ' · ' + t('boss') : lv.hard ? ' · ' + t('storm') : '');
    $('gLevel').textContent = t('level', lv.id);
    $('gMoves').textContent = moves;
    $('gMovesLbl').textContent = t('movesLbl');
    $('bUndo').disabled = !hist.length || busy;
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
    const g0 = E.gateOpen(L, prev), g1 = E.gateOpen(L, s);
    if (g0 !== g1) AU.play(g1 ? 'gateOpen' : 'gateClose', 0, 0.2);
    const before = seatedSet(prev), after = seatedSet(s);
    const gained = after.filter(i => !before.includes(i)).length, lost = before.filter(i => !after.includes(i)).length;
    if (gained) AU.play('seat', after.length - 1, 0.23);
    else if (lost) AU.play('unseat', 0, 0.1);
    if (gained) setTimeout(() => AU.vibe(16), 220); else AU.vibe(8); // the landing is felt when the boat lands
    if (E.isWin(L, s)) win(); else hud();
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
  // The solved moment is staged so it feels like a win: the boats ring in one by one, the town lights
  // up to a brass fanfare while fireworks burst over the basin and the camera leans in, then the card
  // comes up: praise, the stars landing one by one with chimes, a new record, the district filling up,
  // the next level unlocking, and confetti for the best results.
  async function win() {
    won = true; busy = true;
    const id = lv.id, st = stat(id);
    if (!st.solves) st.firstSolveMs = Date.now() - startedAt;
    st.solves++;
    const prevBest = save.best[id], prevUnlocked = save.unlocked, c = chapterOf(id);
    const chapBefore = chapStars(c);
    const perfect = moves <= lv.len;
    const stars = perfect ? 3 : moves <= Math.ceil(lv.len * 1.5) ? 2 : 1;
    save.best[id] = Math.min(prevBest || Infinity, moves);
    if (id <= save.unlocked) save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, id + 1));
    if (id < LEVELS.length) save.current = id + 1;
    persist();
    hud();
    const finale = id % CH_LEN === 0, record = prevBest && moves < prevBest;
    const newOpen = save.unlocked > prevUnlocked;
    if (!(DEV && window.__fast)) { // automated play-throughs skip the show
      await wait(230);
      await board.celebrate(k => { AU.play('cheer', k); AU.vibe(12); }, () => {
        AU.play('fanfare', stars); AU.vibe([20, 50, 20, 50, 40]);
        if (board.fireworks) board.fireworks(finale ? 8 : stars === 3 ? 5 : stars === 2 ? 3 : 2, () => AU.play('rocket'), () => { AU.play('pop'); AU.vibe(14); });
      });
    }
    busy = false; hud();
    const chapAfter = chapStars(c), all = (chapRange(c)[1] - chapRange(c)[0] + 1) * 3;
    const praise = STR[lang]['praise' + stars] || STR.en['praise' + stars];
    const word = praise[Math.floor(Math.random() * praise.length)];
    const SVG_KEY = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="12" r="4.5" fill="none" stroke="#a5720f" stroke-width="2.6"/><path d="M12.5 12H21M18 12v3.5M21 12v2.5" stroke="#a5720f" stroke-width="2.6" stroke-linecap="round"/></svg>';
    openSheet(`
      ${perfect ? `<div class="seal"><span>${t('perfect')}</span></div>` : ''}
      <h2 class="praise">${word}</h2>
      <div class="stars lg">${[1, 2, 3].map(k => `<i class="${k <= stars ? 'on' : ''}"></i>`).join('')}</div>
      <p class="result">${t('solvedIn', moves)}${perfect ? '' : '<br>' + t('shortest', lv.len)}</p>
      ${record ? `<div class="record">${t('newRecord')}</div>` : ''}
      <div class="cprog"><span>${chapName(c)}</span><b class="bar"><i style="--a:${(100 * chapBefore / all).toFixed(1)}%;--b:${(100 * chapAfter / all).toFixed(1)}%"></i></b><em>★ ${chapAfter} / ${all}</em></div>
      ${newOpen ? `<div class="unlock${finale ? ' big' : ''}">${SVG_KEY}<span>${finale ? t('newDistrict', chapName(c + 1)) : t('unlocked', id + 1)}</span></div>` : ''}
      ${id === LEVELS.length ? `<p class="fine">${t('last')}</p>` : ''}
      <div class="sheet-actions">
        <button class="btn small ghost" data-act="retry">${t('retry')}</button>
        ${id < LEVELS.length ? `<button class="btn small primary pulse" data-act="next">${t('next')}</button>` : `<button class="btn" data-act="menu">${t('menu')}</button>`}
      </div>`, 'card');
    for (let k = 0; k < stars; k++) setTimeout(() => { AU.play('star', k); AU.vibe(10 + k * 6); }, 520 + k * 230);
    if (record) setTimeout(() => AU.play('record'), 1250);
    if (newOpen) setTimeout(() => AU.play('unlock'), 1500);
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
      if (!hintWorker) hintWorker = new Worker('hintworker.js?v=7000');
      hintBusy = true;
      hintWorker.onmessage = e => { hintBusy = false; if (e.data.id === ask) done(e.data.r); };
      hintWorker.onerror = () => { hintWorker = null; done(E.solve(L, s, 200000)); };
      hintWorker.postMessage({ id: ask, lv, s: Array.from(s), cap: 3000000 });
    } catch (e) { done(E.solve(L, s, 200000)); }
  }
  function doHint() {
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
    if (hint.r.status !== 'solved') { msg(t(hint.r.status === 'unsolvable' ? 'hintNone' : 'hintCap')); AU.play('stuck'); return; }
    hint.tier = Math.min(3, hint.tier + 1);
    stat(lv.id).hints++; save.hints[lv.id] = (save.hints[lv.id] || 0) + 1; persist();
    const [rep, sg] = hint.r.path[0], dir = t(sg > 0 ? 'dFwd' : sg < 0 ? 'dBack' : 'dMag');
    if (hint.tier === 1) msg(t('hint1', hint.r.path.length));
    else if (hint.tier === 2) msg(t('hint2', dir));
    else { sel = rep; msg(t('hint3', dir)); }
    AU.play('hint'); AU.vibe(6);
    hud();
  }

  // short notes above the buttons: they leave by themselves, or at a tap
  let msgTimer = 0;
  function msg(text) {
    const m = $('msg');
    clearTimeout(msgTimer);
    m.textContent = text;
    m.classList.toggle('show', !!text);
    if (text) msgTimer = setTimeout(() => msg(''), 4200);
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
      Object.assign(save, { unlocked: 1, current: 1, best: {}, hints: {}, stats: {}, tips: {}, seen: 0 }); persist(); lastMarker = 0;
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
  press('tipClose', () => { AU.play('tap'); closeTip(); });
  $('tip').addEventListener('click', closeTip);
  press('tipOpen', () => { AU.play('page'); showTip(true); });
  $('msg').addEventListener('click', () => msg(''));
  press('bFwd', () => move(1));
  press('bBack', () => move(-1));
  press('bMag', () => { if (L.hasBuoy) move(0); });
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
    else if ((k === 'm' || k === ' ') && L.hasBuoy) move(0);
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
  $('rotateTxt').textContent = t('rotate');
  $('bFwd').querySelector('span').textContent = t('fwd');
  $('bBack').querySelector('span').textContent = t('back');
  $('bMag').querySelector('span').textContent = t('magnet');
  $('bUndo').querySelector('span').textContent = t('undo');
  $('bRestart').querySelector('span').textContent = t('restart');
  $('bHint').querySelector('span').textContent = t('hint');
  $('bSkip').querySelector('span').textContent = t('skip');
  $('bSkip').hidden = !DEV;

  if (!LEVELS.length) { document.body.textContent = 'levels.js missing'; return; }
  show('menu');
  document.body.classList.add('ready');
  // for automated play-throughs in developer mode: the same functions the buttons call
  if (DEV) window.__cs = { load, move, tap: tapPiece, undo, restart, hint: doHint, get: () => ({ id: lv && lv.id, moves, won, busy, sel, unlocked: save.unlocked, best: save.best[lv && lv.id], sheet: !$('sheet').hidden, msg: $('msg').textContent }) };
  // offline play and installing to the home screen
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* no offline copy then */ }));
  }
})();

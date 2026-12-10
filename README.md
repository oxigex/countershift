# COUNTERSHIFT

Abstract mechanical logic puzzle. Plain HTML/CSS/JS, no dependencies, no build step.

Each mode has 50 main levels and five treasure levels unlocked through the other mode.

- **Classic** — move a group of tied boats forward or backward. A blocked boat stays while the rest of its group moves. After four lessons, the campaign introduces gates (11), whirlpools (21), rope cutters (26–30), currents (31), long boats (34) and mines (37).
- **Tugboat** — steer a tug and push roped barges onto their berths. Tap a barge for approach arrows, or use the arrow keys, swipes or direction pad. Difficulty accounts for the minimum number of pushes, switches between barges, traps and search effort.

Both modes have move limits and save progress separately.

## Play
Play online: https://oxigex.github.io/countershift/ — or serve the folder (the 3D scene is an ES module, so `file://` falls back to 2D):

    python3 -m http.server 8765    # → http://127.0.0.1:8765

`?dev=1` turns developer mode on (all levels open, Skip button, link to `debug.html`); `?dev=0` turns it off.
The game opens in English; Settings → Language offers 25 languages (`i18n-1/2/3/4.js`), `?lang=xx` forces one.
On CrazyGames the language the platform reports is used (their rule), English if there is none. Keys: ←/→ move, 1–6 or Tab pick a group, Z undo, R restart, H hint.

## Worlds and board size
Both campaigns use size bands. A board can stay the same size for several levels. Its width, height, number of obstacle/mechanic cells and minimum move count cannot fall. Each board has one connected basin. From Classic 11, the boats in the stored solution span at least two thirds of each board dimension. From Tugboat 11, a solid interior cell holds a roped barge during the optimal route. Classic walls must affect the optimal solution, and the picker checks the role of special tiles individually.

Around the basin the 3D scene changes too (`THEMES` in `scene3d.js`, bands in `THEME_BANDS` of `game.js`):
harbour town, a canal lock (concrete walls, steel mitre gates, cranes, mule locomotives on the wall), a reef
(rocks and palms), a pirate cove (beached galleons, torches, skull rock, pirates on the beach), a container
dock (cranes, stacks, tanks) and a stone fortress (curtain wall, towers, cannons). The blocked squares are
built from the theme's things: crates and barrels, concrete blocks and containers, rocks, cannons, chests and
skull flags, drums, battlements. In play the house button returns to the main menu (the arrow goes back to
the map); undo is three per try on a short level, up to eight on the longest (the number on the button).

## Look and feel
The game draws a 3D harbour with three.js (`scene3d.js`, library in `vendor/three/`, MIT): a tilted
perspective camera, a low warm sun with soft shadows, live water (refraction, caustics, glints, foam, boat
wakes), stone quay and piers, a town with lit windows, a lighthouse and gulls; boats are small 3D models
that row, bob and carry their colour and symbol on a flag. Around the basin the town is laid out like a
real one: a paved promenade (benches, cafes, bunting between the lamps), a cobbled street with kerbs and
zebra crossings, a pavement and the house fronts (storeys, framed windows, shops with awnings and fruit,
balconies, chimneys). It lives: people walk the promenades and pavements and sit at the cafes, vans and
bikes drive the streets, chimneys smoke, washing swings in the alleys and gulls circle overhead; people
hop when a level is solved. Back-row houses are kept plain so phones stay light. Browsers without WebGL get the painted 2D
version described below (`board.js` + `water.js`).

A sunny little harbour town in warm evening light, drawn at an angle so stone, crates and boats have a
visible front face. Each block is a boat whose bow is its direction; its flag carries its colour and symbol.
A group is boats tied with rope; targets are glowing dashed berths. Walls are crates on stone, `G` a wooden
lock barrier (red lamp shut, green open), `K` a brass anchor plate, `R` a purple turning tile, `S` a
rope-cutting tile. The town around the basin (canal, quay blocks, bollards, tiled houses with flower boxes,
lighthouse) is painted on a canvas from the level id; each 10-level district is a quarter with its own
colours. Solving is staged: every lantern flares with a small bell, lamps and windows light up, the
lighthouse sweeps its beam, the gulls fly off, the water sparkles, then the card shows 1–3 stars.
The interface is harbour gear: titles are navy harbour boards with brass rivets and a rope edge, round buttons
are lifebuoys, the move counter is a brass porthole, Forward and Back are little hulls (round bow pointing
the way), the control panel is a plank pier with a rope rail between two bollards, other buttons are
stitched sailcloth (the main one buoy red) and cards are sea-chart paper with a compass rose.
Sounds are synthesised with Web Audio (`audio.js`); haptics use the Vibration API, or the iOS 18+ switch tick.
The water is live (`water.js`, a WebGL shader): moving surface, slabs and pebbles seen through it with
refraction and caustics, sun glints, foam along the stone, and rings pushed out by the boats; boats row
with oars on every move. Without WebGL a painted water is used.
Files: `board.js` (basin, town painting and animation), `water.js`, `game.js` (screens and flow), `style.css`.
When you change a file, raise the `?v=` number on its tag in `index.html` so phones fetch the new copy.

Music (original, played live by `audio.js`): "Bosun's Hornpipe" (D major, 4/4, 132 bpm: tuba oom-pah,
accordion, tin whistle, woodblock, a ship's horn toot) twice, then "Harbour Waltz" as a breather. It stops
while the game is in the background and has its own switch in Settings. On iPhone the game plays as media
(audioSession "playback", or a silent looping <audio> on older iOS), so the silent switch does not mute it.

Map (mapart.js + game.js): a pier walk on pilings with rope rails winding up a canal, one lifebuoy per
level (red when solved, the current one glowing), a ship's wheel for each district finale and a little boat
on the current level. Both banks run the whole way with beaches, foam and shallows, a lane, houses, trees
and piers with boats; islets sit in the wider water, cloud shadows drift over it and gulls fly across. Every district has its own colours, hour of the day (morning to night), kind of path, island
props and a landmark that lights up when its last level is solved; a gate opens each district. Only the
districts reached so far are shown, the next one lies under fog (name and "a new piece is waiting" when
it brings one) and the fog lifts with a toast when it opens. Special stops: NEW (a level that introduces a
piece, with its icon), storm (a hard level before each finale) and the crowned district finale (every tenth level).
Only the districts near the view are drawn.
Controls: tap a boat to pick its group, then Forward/Back, or swipe on a boat (along its bow = Forward).
Keyboard: arrows or WASD move, Z/Backspace undo, R restart, H hint, Tab or 1-6 pick a group.

## The solved moment
The boats ring in one by one, then the town lights up to a brass fanfare (the music steps aside) while
fireworks climb from the quays and burst over the basin, each with a crack and a buzz, and the camera
leans in a little. The card follows: a word of praise by the stars earned, the stars landing one by one
with rising chimes, "new record" when the best is beaten, the district's star bar filling up, the next
level (or a new district) unlocking with a key, and confetti for three stars, a record or a finale. On
the map the newly opened stop pops into place. Screens fade in.

## On phones
- The back button (Android) steps back inside the game: card, level, map, menu.
- Offline: `sw.js` keeps a copy of everything once loaded (pages network-first, files cache-first by
  their `?v=` version). Installable: manifest with PNG icons (192, 512, maskable) and an apple-touch-icon.
- Hints: on the level's own shortest solution the next move is instant; off it, `hintworker.js` searches
  in a worker (up to 3 million positions), so no level freezes the screen.
- Sound effects and music are separate switches; vibration can be turned off; 25 languages.
- Wide screens get a three-column layout (title, board, controls); a lifebuoy spins while the game loads.
- Lost graphics (long in the background) are rebuilt; slow phones draw at a lower resolution.
- Saves: a save from the earlier 1000-level campaign keeps levels 1-30 and continues from 31 at most.

## Rules (engine.js is the single source of truth)
Pick a group, press Forward (each block steps along its arrow, the boat's bow) or Back (against it). Blocks
stopped by a wall, the edge, a closed gate or a block that stays put remain; the rest of the group still
moves. Moves are simultaneous and order-independent. Gate `G` is open while any block is on switch `K`.
Arriving on `R` turns a block 90° clockwise for good; arriving on `S` detaches it into its own group. Win:
every block on its target. The classic campaign also uses directional currents, two-cell barges, mines and sharks.

## Campaign tools (Node, no packages)

    node tools/test.js          # engine rule tests
    node tools/elite-pick.js     # classic campaign from the generated pools in tools/pools/
    node tools/tug-trim.js       # tug campaign from the tug2 pools
    node tools/validate.js      # validate the shipped boards and regenerate the classic debug report

The classic picker fits procedural layouts to the required basin, tests the altered rules with the solver, then selects a complete sequence. Difficulty is a solver estimate. Player completion times and perceived difficulty require playtesting.

The validator replays every stored solution with the real engine, re-proves optimal length by full BFS,
checks that every special tile, mine, ferry, shark and long boat matters, and detects duplicates including
rotated/mirrored copies.

## New pieces for the redesign (engine, solver, pictures; no shipped level uses them yet)
- **Silt channel `C`:** open water that silts up for good behind the last boat that leaves it. A sand bar with reeds
  rises (3D), or the tile fills (2D). Help card `tip_silt`, tip name `silt`.
- **Water levels and locks:** `1` is raised water (level 1; boats only cross between equal levels); `L`/`H` are lock
  chambers that start low/high; `P`/`Q` are pumps (on low/high water): a boat arriving on one turns the chamber it
  touches. The chamber and its boats rise with sinking gates, a gurgle and a hum. Help card `tip_lock`.
- Rules and tests: `engine.js`, `tools/test.js`. Solver and measures: `tools/solver2.js`, `tools/metrics.js`,
  `tools/test-solver2.js`. `?2d=1` shows the painted (non-WebGL) version for testing.

## CrazyGames
`node tools/build-portal.js` builds `dist/countershift-crazygames.zip`. `platform.js` wraps their SDK:
saves, player language, platform mute, gameplay events and an advert between levels (from level 11 on).
Rewarded adverts are not used: their button is not allowed during play. Uploading is done by hand.
Covers and preview videos are drawn from the game's 3D scene: `python3 tools/media-server.py FRAMES_DIR`, open
http://127.0.0.1:8767/tools/media.html, run `await media.cover('landscape')` (or portrait, square) and
`await media.video('landscape')` (or portrait), then join the frames with ffmpeg at 30 fps. Output: `store/`.

## iPhone, iPad and Mac
`node tools/build-apple.js` writes an Xcode project (one target, a WKWebView around the game; sources in
`apple/`), store texts and a quick Mac build to `~/Desktop/Countershift-AppStore`. `apple/dev/main.swift` runs
the app's web view off screen for tests and screenshots.

## Status
Delay mechanic not implemented. Store packaging (Capacitor for iOS/Android, Tauri or Electron for
macOS/Windows) is still to do.

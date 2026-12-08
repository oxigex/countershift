# COUNTERSHIFT

Abstract mechanical logic puzzle. Plain HTML/CSS/JS, no dependencies, no build step.

Two kinds of puzzle, 100 levels each, every level open from the start:
- **Classic** (`engine.js`, `levels.js`): tied boats moved with Forward / Back; a blocked boat stays while its
  group moves on. Lessons 1–4, then ropes (5–20), lock gates (21–40), whirlpools (41–50), rope cutters
  (51–60), currents (61–70), long barges (71–80) and all of them (81–100). Picked by `tools/classic-pick.js`
  from the pools of `tools/campaign.js`: a level is kept only if a player who always moves towards the
  berths, one who looks four moves ahead and one who presses at random within the move limit all fail.
- **Tugboat** (`tug.js`, `tug-levels.js`): steer a tug and push roped barges home (push, never pull); a tied
  barge that is blocked stays while the others go on. Found by `tools/tug-gen.js` (every position searched;
  difficulty from pushes, changes of barge, wrong-looking pushes, dead ends and the effort of a
  look-what-seems-closest player) and ordered by `tools/tug-pick.js`; the rope is needed in every level
  after the lessons. Controls: tap a barge for yellow arrows, tap an arrow to sail there, tap the barge to
  push; arrow keys, swipes and the arrow pad work too.
Every level has a move (push) limit; undo does not give it back. Progress is kept per kind (save v9).

## Play
Play online: https://oxigex.github.io/countershift/ — or serve the folder (the 3D scene is an ES module, so `file://` falls back to 2D):

    python3 -m http.server 8765    # → http://127.0.0.1:8765

`?dev=1` turns developer mode on (all levels open, Skip button, link to `debug.html`); `?dev=0` turns it off.
The game opens in English; Settings → Language offers 25 languages (`i18n-1/2/3/4.js`), `?lang=xx` forces one.
On CrazyGames the language the platform reports is used (their rule), English if there is none. Keys: ←/→ move, 1–6 or Tab pick a group, Z undo, R restart, H hint.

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
lighthouse) is painted on a canvas from the level id; each 20-level district is a quarter with its own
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
piece, with its icon), storm (the three hardest of a district, `hard` in levels.js, chosen by
tools/campaign.js) and the crowned district finale (every 20th level).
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
every block on its target. Pieces and where the campaign introduces them:
- gate and switch (21), whirlpool `R` (41)
- barges (61): `"l": 2`, bow (x, y) and the cell behind; never turn; a berth of two cells
- cutter `S` (81)
- currents `^ > v <` (101): carry a boat that arrives on them one more square
- drawbridges `B` (121): up at the start, flipping on every move
- magnet buoys `O` (161): a third move, "magnet" (sign 0, `"0o"` in solutions): each boat of the group
  steps one cell towards the nearest buoy in its row or column; walls and shut gates cut the pull
- ferries (141): `"f": 1`, not the player's; step after every move, turn around when the way is shut
- mines `*` (201): a boat that touches one is wrecked and the level starts over (the solver never makes
  such a move)
- sharks (241): `"sh": 1`, swim like ferries; driving into one, or being where it swims, wrecks the boat

## Campaign
300 levels in 15 districts of 20. Levels 1-30 are the playtested lessons (`tools/lessons.json`). Levels
31-300 are found by evolution (`tools/campaign.js`): a board is changed a little at a time and a change is
kept only if the puzzle does not get easier, which reaches far harder puzzles than random sampling. Each
level is asked for a solution length and a least number of group changes that grow along the campaign
(about 10 and 4 at 31, 31 and 15 at 220, 52 and 28 at the finale). Numbers are computer measurements;
difficulty has to be confirmed by playing. `deneme.html` holds twelve earlier samples.

## Tools (Node, no packages)
    node tools/test.js                    # engine rule tests
    node tools/campaign.js --jobs 9       # harvest every district by evolution and build levels.json + levels.js
    node tools/campaign.js --build        # rebuild from the last harvest (tools/pools/)
    node tools/validate.js                # validation_report.json + report.js; exit 1 on any error

The validator replays every stored solution with the real engine, re-proves optimal length by full BFS,
checks that every special tile, mine, ferry, shark and long boat matters, and detects duplicates including
rotated/mirrored copies.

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

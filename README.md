# COUNTERSHIFT

Abstract mechanical logic puzzle. Plain HTML/CSS/JS, no dependencies, no build step.

## Play
Play online: https://oxigex.github.io/countershift/ — or serve the folder (the 3D scene is an ES module, so `file://` falls back to 2D):

    python3 -m http.server 8765    # → http://127.0.0.1:8765

`?dev=1` turns developer mode on (all levels open, Skip button, link to `debug.html`); `?dev=0` turns it off.
`?lang=tr` / `?lang=en` sets the language. Keys: ←/→ move, 1–6 or Tab pick a group, Z undo, R restart, H hint.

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
lighthouse) is painted on a canvas from the level id; each 50-level chapter is a district with its own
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
tools/generate.js from levels.json difficulty) and the crowned district finale (every 50th level).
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
- Sound effects and music are separate switches; vibration can be turned off; language TR/EN.
- Held sideways a notice asks for upright play; a lifebuoy spins while the game loads.
- Lost graphics (long in the background) are rebuilt; slow phones draw at a lower resolution.
- Saves: a save made before the v4 levels drops its results for levels 451-1000 (other puzzles now).

## Rules (engine.js is the single source of truth)
Long boats (supported by the engine and the views; so far only in the sample page `deneme.html`): long boats (`"l": 2`, "barges") cover the bow (x, y) and the cell behind it, never
turn (a whirlpool does nothing to them), move one cell at a time, press a switch with either half, are
freed by a cutter and carried by a current when the leading end enters it, and are never cut by a bridge
that lowers over them. Their berth is two cells.
Since v3 (levels 101+): currents `^ > v <` carry a boat that arrives on them one more square; drawbridges
`B` are up at the start and flip on every move (down = closed to boats); ferries (blocks with `"f": 1`)
are not the player's: after every move each steps along its bow, or turns around when its way is shut.
Introduced at levels 101, 201 and 301 with a tip each.

Pick a group, press Forward (each block steps along its arrow, the boat's bow) or Back (against it). Blocks stopped by a
wall, the edge, a closed gate or a block that stays put remain; the rest of the group still moves. Moves are
simultaneous and order-independent. Gate `G` is open while any block is on switch `K`. Arriving on `R` turns
a block 90° clockwise for good; arriving on `S` detaches it into its own group. Win: every block on its target.

## Tools (Node, no packages)
    node tools/test.js            # engine rule tests
    node tools/generate.js 1000 --keep 150 --jobs 9 [--reuse]
                                  # levels.json + levels.js; keeps levels 1-100 as they are, builds the
                                  # candidate pools of the later chapters in 10 parallel processes
    node tools/generate.js --game-file   # rewrite the slim levels.js the game loads from levels.json
    node tools/validate.js        # validation_report.json + report.js; exit 1 on any error

The validator replays every stored solution with the real engine, re-proves optimal length by full BFS,
checks that every special tile matters, and detects duplicates including rotated/mirrored copies.
Difficulty numbers are a solver-derived proxy with assumed weights; no playtesting has been done.

The "mind" score (tools/analyze.js, 0-100) estimates how much thinking a level asks for: how many
positions a thoughtful player (best-first search on distance to the targets) has to look at, how far
every solution must step back from apparent progress, tempting wrong moves, length and forced steps.
Since v4, levels 451-1000 are chosen on it with floors that rise chapter by chapter (tools/curve.js:
mindFloor, effortFloor): 451-500 bridge, 501-800 demanding, 801-1000 the hardest.

## Finding hard levels
`node tools/evolve.js <seed> <minutes> <out.json> [style] [minGroups] [lenCap]` searches by evolution: it
keeps changing a board and keeps changes that do not make the puzzle easier. It reaches far harder
puzzles (40-60 moves, 20-30 forced group changes) than random sampling (about 28 and 12). `deneme.html`
plays twelve such samples (`deneme-levels.js`) with their own save, to judge difficulty by playing.

## Status
1000 levels. Levels 1-100 are the playtested first phase and are kept unchanged by `--keep 100`; levels
101-1000 come in 50-level chapters, each with a focus (currents, drawbridges, ferries, locks, tides,
cutters, long ropes, machinery, everything) and growing boards (up to 8x9), groups (up to 6 boats) and optimal lengths (up to 28).
v4 (levels 451-1000 rebuilt with `--keep 450 --reuse`): every chapter asks for more thinking than the one
before (mind 64 at 451 to 90 at 951, the finale 98; the thoughtful player's search grows from ~500 to
~8000 positions). Levels 1-450 are unchanged. All 1000 levels were played through the game's own code
(load, pick, move, win card, unlock) without a failure; no human has played 451+ yet.
Level 1000 is a separate finale. Delay mechanic not implemented. Store packaging (Capacitor for
iOS/Android, Tauri or Electron for macOS/Windows) is still to do.

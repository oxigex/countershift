# Overnight report

Night of 9-10 December 2026: 5 hours of generation (01:22-06:22), 84 jobs on 7 workers, none crashed, pools 88 MB.

| basin | jobs | goals tried | measured | kept (judged) | best score | longest | why the others were turned away |
|---|---|---|---|---|---|---|---|
| basin | 9 | 369 | 2605 | 299 | 34.2 | 64 | one group does most pushes: 2060, decomposes: 63, one group after another wins: 44 |
| channel | 6 | 491 | 6237 | 1980 | 29.63 | 41 | one group does most pushes: 1012, decomposes: 2838, one group after another wins: 250 |
| dock | 6 | 51 | 528 | 23 | 33.6 | 54 | decomposes: 106, one group does most pushes: 210, one group after another wins: 171 |
| gulf | 9 | 95 | 893 | 67 | 34.37 | 65 | one group after another wins: 220, one group does most pushes: 408, decomposes: 157 |
| harbourmouth | 7 | 54 | 665 | 271 | 34.34 | 63 | decomposes: 97, one group after another wins: 232, one group does most pushes: 37 |
| knot | 6 | 141 | 1893 | 564 | 28.95 | 35 | decomposes: 669, one group does most pushes: 164, one group after another wins: 10 |
| locks-silt-tug | 11 | 2488 | 10944 | 3188 | 34.47 | 63 | one group does most pushes: 1703, one group after another wins: 95, silt changes nothing: 963, decomposes: 496 |
| panama-tug | 8 | 375251 | 392711 | 12056 | 28.7 | 24 | decomposes: 124408, one group does most pushes: 10130, one group after another wins: 13790, water levels change nothing: 1066 |
| quay | 4 | 908 | 11694 | 115 | 20.98 | 20 | decomposes: 4060, one group after another wins: 148, one group does most pushes: 45 |
| shoals-tug | 9 | 819197 | 545459 | 10387 | 25.82 | 17 | one group does most pushes: 117084, decomposes: 95873, silt changes nothing: 40254, one group after another wins: 5531 |
| slip | 3 | 39754 | 314857 | 3657 | 20.6 | 12 | one group does most pushes: 7625, one group after another wins: 11556, decomposes: 3163 |
| tow | 4 | 203 | 2415 | 12 | 20.73 | 24 | one group does most pushes: 838, decomposes: 1119, one group after another wins: 58 |
| willows | 6 | 583 | 6397 | 442 | 28.13 | 37 | one group after another wins: 124, decomposes: 3762, one group does most pushes: 1365 |

## What happened at the end

The campaign was built at 06:22 and tools/test.js and tools/test-tug2.js passed, but tools/validate.js failed: during the evening it had been
changed outside this work to require the rules of an earlier tug picker (every level at least as big as the one before, a stored difficulty
field, a barge held at a bank). The new campaign does not follow those rules on purpose, so the safety rule of the night shift put the old
tug-levels.js back and published nothing. In the morning the tug part of validate.js was rewritten to check what matters for any set (every
solution plays and wins with the pushes it claims, the push count is the fewest where a full search fits, the limit is not below it), the new
set passed, and the remaining steps were done by hand. Six of the largest levels are too big for the search to prove their push count optimal.

pools: 162 files, 61412 entries, 14861 distinct judged candidates
score curve 17.93 -> 32.92 (20th and 99th percentile)

| level | template | board | barges | pushes | score | interaction | busiest group | |
|---|---|---|---|---|---|---|---|---|
| 1 | lesson | 5x4 | 1 | 1 | - | - | - | tug1 |
| 2 | lesson | 5x4 | 1 | 2 | - | - | - | tug2 |
| 3 | lesson | 5x4 | 2 | 3 | - | - | - | tug3 |
| 4 | lesson | 5x4 | 2 | 3 | - | - | - | tug4 |
| 5 | slip | 6x5 | 2 | 8 | 18.12 | 0.5 | 0.75 |  |
| 6 | slip | 6x5 | 2 | 11 | 18.92 | 0.55 | 0.73 |  |
| 7 | tow | 7x7 | 3 | 18 | 19.18 | 0.33 | 0.56 |  |
| 8 | knot | 8x7 | 3 | 29 | 19.82 | needs each other | 0.69 |  |
| 9 | knot | 8x7 | 3 | 23 | 20.63 | needs each other | 0.57 | storm |
| 10 | knot | 8x7 | 3 | 34 | 21.64 | needs each other | 0.74 |  |
| 11 | channel | 9x7 | 3 | 29 | 19.43 | 0.21 | 0.72 |  |
| 12 | channel | 9x7 | 3 | 28 | 20.41 | 0.32 | 0.71 |  |
| 13 | quay | 6x6 | 3 | 17 | 20.98 | 0.35 | 0.35 |  |
| 14 | channel | 9x7 | 3 | 29 | 21.1 | needs each other | 0.72 |  |
| 15 | willows | 7x7 | 3 | 26 | 21.76 | needs each other | 0.73 |  |
| 16 | knot | 8x7 | 3 | 29 | 22.3 | needs each other | 0.52 |  |
| 17 | knot | 8x7 | 3 | 26 | 22.86 | needs each other | 0.5 |  |
| 18 | willows | 7x7 | 3 | 33 | 23 | needs each other | 0.73 |  |
| 19 | willows | 7x7 | 3 | 26 | 23.65 | needs each other | 0.69 | storm |
| 20 | knot | 8x7 | 3 | 25 | 24.29 | needs each other | 0.52 |  |
| 21 | shoals-tug | 7x7 | 3 | 8 | 12.36 | 0.25 | 0.63 | silt |
| 22 | shoals-tug | 7x7 | 3 | 15 | 23.91 | needs each other | 0.67 |  |
| 23 | channel | 9x7 | 3 | 32 | 24.5 | needs each other | 0.72 |  |
| 24 | shoals-tug | 7x7 | 3 | 15 | 25.11 | needs each other | 0.67 |  |
| 25 | shoals-tug | 7x7 | 3 | 16 | 25.64 | needs each other | 0.69 |  |
| 26 | harbourmouth | 9x7 | 3 | 26 | 25.65 | needs each other | 0.54 |  |
| 27 | shoals-tug | 7x7 | 3 | 15 | 25.82 | needs each other | 0.73 |  |
| 28 | harbourmouth | 9x7 | 3 | 29 | 26.28 | needs each other | 0.62 |  |
| 29 | harbourmouth | 9x7 | 3 | 33 | 27.51 | needs each other | 0.52 | storm |
| 30 | knot | 8x7 | 3 | 30 | 28.44 | needs each other | 0.6 |  |
| 31 | panama-tug | 9x7 | 3 | 9 | 12.87 | 0.22 | 0.56 | lock |
| 32 | panama-tug | 9x7 | 3 | 19 | 27.04 | 0.63 | 0.53 |  |
| 33 | channel | 9x7 | 3 | 36 | 27.65 | needs each other | 0.64 |  |
| 34 | panama-tug | 9x7 | 3 | 21 | 28.18 | 0.67 | 0.57 |  |
| 35 | panama-tug | 9x7 | 3 | 20 | 28.27 | 0.6 | 0.6 |  |
| 36 | panama-tug | 9x7 | 3 | 21 | 28.62 | 0.57 | 0.57 |  |
| 37 | basin | 9x7 | 4 | 50 | 28.75 | 0.5 | 0.64 |  |
| 38 | basin | 9x7 | 4 | 53 | 29.4 | 0.55 | 0.66 |  |
| 39 | basin | 9x7 | 4 | 54 | 30.52 | 0.69 | 0.74 | storm |
| 40 | dock | 10x7 | 4 | 52 | 31.36 | 0.65 | 0.48 |  |
| 41 | panama-tug | 9x7 | 3 | 19 | 27.78 | 0.74 | 0.53 |  |
| 42 | panama-tug | 9x7 | 3 | 22 | 27.85 | 0.64 | 0.55 |  |
| 43 | panama-tug | 9x7 | 3 | 19 | 27.94 | 0.74 | 0.47 |  |
| 44 | locks-silt-tug | 10x7 | 3 | 41 | 29.11 | needs each other | 0.71 |  |
| 45 | locks-silt-tug | 10x7 | 3 | 45 | 30.03 | needs each other | 0.71 |  |
| 46 | locks-silt-tug | 10x7 | 3 | 47 | 30.61 | needs each other | 0.64 |  |
| 47 | basin | 9x7 | 4 | 54 | 32.28 | needs each other | 0.72 |  |
| 48 | dock | 10x7 | 4 | 52 | 32.9 | needs each other | 0.69 |  |
| 49 | harbourmouth | 9x7 | 4 | 53 | 33.44 | needs each other | 0.47 | storm |
| 50 | gulf | 12x7 | 4 | 65 | 34.31 | needs each other | 0.45 |  |
| 51 | knot | 8x7 | 3 | 28 | 21.66 | needs each other | 0.71 | treasure |
| 52 | willows | 7x7 | 3 | 28 | 24.29 | needs each other | 0.75 | treasure |
| 53 | channel | 9x7 | 3 | 38 | 28.6 | needs each other | 0.61 | treasure |
| 54 | basin | 9x7 | 4 | 62 | 31.38 | needs each other | 0.58 | treasure |
| 55 | harbourmouth | 9x7 | 4 | 63 | 34.31 | needs each other | 0.56 | treasure |


## How the levels were judged

A level is kept only if: the greedy player, the three-push look-ahead player and random pushing all fail; every barge must move; it has at least
two rope groups; no group does more than 75% of the pushes; the groups solved alone add up to at most 80% of the pushes (or one of them cannot be
done alone at all); bringing the groups home one after another, in any order, does not win within the push limit; and silt and water levels,
where present, change the solution. The score is provisional, to be calibrated on real play: interaction first, then length, conflicts, how often
the pushes change group, pushes against the bound, traps, few solutions.

## Links

- Branch: https://github.com/oxigex/countershift/tree/sokoban-2026-12-10
- Playable preview: https://oxigex.github.io/countershift/next/ (the live game at /countershift/ is unchanged)

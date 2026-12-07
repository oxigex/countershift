'use strict';
// Difficulty targets. These are design targets, not measurements.

const ONB = [
  5, 9, 16, 20, 25,
  16, 20, 28, 33, 38,
  24, 28, 33, 39, 43,
  29, 33, 42, 47, 51,
  35, 39, 44, 49, 54,
  39, 44, 52, 56, 63,
];
const ONB_COMPLETION = [
  99, 98, 97, 96, 94,
  98, 97, 95, 93, 91,
  97, 96, 95, 92, 90,
  96, 95, 92, 90, 88,
  96, 95, 93, 91, 89,
  95, 94, 91, 88, 85,
];

function formula(level) {
  const n = Math.max(1, Math.min(1000, level));
  const t = (n - 1) / 999;
  const baseline = 8 + 76 * Math.pow(t, 0.53);
  const cycle = [-3, -1, 1, 4, 6, -4, -2, 3, 6, 10];
  const amplitude = 0.6 + 0.4 * t;
  return Math.max(1, Math.min(95, baseline + cycle[(n - 1) % 10] * amplitude));
}

// Shared campaign scale. The onboarding curve (0-100 within onboarding) is mapped linearly so that
// level 30 (onboarding 63) lands at ~20, right next to formula(31) ≈ 18.
function target(level) {
  const v = level <= 30 ? 3 + ONB[level - 1] * 0.27 : formula(level);
  return Math.round(v * 10) / 10;
}

function lenRange(level) {
  if (level <= 2) return [1, 2];
  if (level === 101 || level === 151 || level === 201 || level === 301) return [5, 8]; // introductions of currents, long boats, bridges, ferries
  // v2: raised after the first playtest felt too easy (original brief: 3-5, 4-7, 5-9, 6-11, ...)
  if (level <= 10) return [4, 7];
  if (level <= 30) return [5, 11];
  if (level <= 100) return [5, 15];
  if (level <= 200) return [10, 16];
  if (level <= 400) return [11, 18];
  if (level <= 450) return [12, 19];
  if (level <= 500) return [13, 20]; // v4 bridge into the deep half
  // v4: from 501 longer, deeper puzzles; from 801 the hardest of the campaign
  if (level <= 650) return [15, 22];
  if (level <= 800) return [16, 24];
  if (level <= 900) return [17, 26];
  if (level <= 999) return [18, 28];
  return [20, 30];
}

// v4 floors for levels 501+: the "mind" score (analyze.js) and the thoughtful player's search effort.
// 501 starts just above where 401-500 ended; 801 steps up to genius level; both keep rising.
function mindFloor(level) {
  if (level <= 500) return 0;
  if (level <= 800) return Math.round(58 + 12 * (level - 501) / 299);
  return Math.round(70 + 10 * (level - 801) / 199);
}
// v4 target "mind" per level for 451+: a steady climb with the same 10-level wave as the rest of the
// campaign (a breather, a build-up, a peak). 451-500 bridges, 501-800 demanding, 801+ the hardest.
function mindTarget(level) {
  const base = level <= 450 ? 51 + 10 * (level - 151) / 299 // v5: 151-450 rebuilt with long boats, on the same smooth climb
    : level <= 500 ? 61 + 5 * (level - 451) / 49
    : level <= 800 ? 66 + 13 * (level - 501) / 299
    : 80 + 10 * (level - 801) / 198;
  const cycle = [-3, -1, 1, 4, 6, -4, -2, 3, 6, 10];
  return level === 1000 ? 100 : base + cycle[(level - 1) % 10] * 0.5;
}
function effortFloor(level) {
  if (level <= 500) return 0;
  if (level <= 800) return Math.round(100 * Math.pow(4, (level - 501) / 299));
  return Math.round(300 * Math.pow(2.3, (level - 801) / 199));
}

// v5: the felt difficulty, per 50-level district from 151 on: how many groups a level starts with, and
// how many times every shortest solution must change between them. Both only ever go up.
const SHAPE = [ // [first level, fewest groups, fewest group changes]
  [151, 2, 3], [201, 3, 4], [251, 3, 4], [301, 3, 5], [351, 3, 5], [401, 3, 6], [451, 3, 6],
  [501, 3, 7], [551, 3, 7], [601, 3, 8], [651, 3, 8], [701, 4, 8], [751, 4, 8],
  [801, 4, 9], [851, 4, 9], [901, 4, 10], [951, 4, 10], [1000, 4, 11],
];
function shape(level) {
  let s = [1, 0];
  for (const [from, g, sw] of SHAPE) if (level >= from) s = [g, sw];
  return { groups: s[0], switches: s[1] };
}

module.exports = { ONB, ONB_COMPLETION, formula, target, lenRange, mindFloor, effortFloor, mindTarget, shape };

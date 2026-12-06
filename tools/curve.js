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
  if (level === 101 || level === 201 || level === 301) return [5, 8]; // introductions of currents, bridges, ferries
  // v2: raised after the first playtest felt too easy (original brief: 3-5, 4-7, 5-9, 6-11, ...)
  if (level <= 10) return [4, 7];
  if (level <= 30) return [5, 11];
  if (level <= 100) return [5, 15];
  if (level <= 200) return [10, 16];
  if (level <= 400) return [11, 18];
  if (level <= 600) return [12, 19];
  if (level <= 800) return [13, 20];
  if (level <= 999) return [14, 21];
  return [19, 22];
}

module.exports = { ONB, ONB_COMPLETION, formula, target, lenRange };

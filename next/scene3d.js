/* COUNTERSHIFT — the 3D harbour (three.js). Same interface as board.js (window.CSBoard), so game.js can
 * use either: a tilted perspective camera, a warm low sun with soft shadows, live water with refraction,
 * caustics, glints, foam and boat wakes, a stone quay, crate piers, a little town with lit windows,
 * a lighthouse and gulls; boats are small 3D models that row, bob and carry their colour on a flag.
 * One cell is one world unit: grid (x, y) is world (x + .5, 0, y + .5), water level is y = 0. */
import * as THREE from './vendor/three/three.module.js';

const E = window.CS;
const TAU = Math.PI * 2;

const BOATS = [
  { col: '#E2553B', shape: 'circle' }, { col: '#2E6FD0', shape: 'square' }, { col: '#3FA34D', shape: 'diamond' },
  { col: '#F0A92C', shape: 'star' }, { col: '#9A55C6', shape: 'cross' }, { col: '#1FA6A0', shape: 'hex' },
];
const SYM = {
  circle: 'M50 28a22 22 0 1 1-.01 0z',
  square: 'M34 29h32a5 5 0 0 1 5 5v32a5 5 0 0 1-5 5H34a5 5 0 0 1-5-5V34a5 5 0 0 1 5-5z',
  diamond: 'M50 23L77 50 50 77 23 50z',
  star: 'M50 22l8.3 17 18.7 2.6-13.6 13 3.3 18.5L50 64.3 33.3 73.1l3.3-18.5-13.6-13 18.7-2.6z',
  cross: 'M42 24h16v18h18v16H58v18H42V58H24V42h18z',
  hex: 'M50 24l22.5 13v26L50 76 27.5 63V37z',
};
// chapter moods (the first three keys are also used by the level list swatches)
const PALETTES = [
  { water: '#2a93c4', deep: '#145f8c', stone: '#d9d1c4', slab: '#62b0d2', land: '#d8c29e', fog: '#f3d6ae', sky: '#ffe2b8', ground: '#5d7f95', sun: '#ffd49a',
    roofs: ['#d9643a', '#e07a45', '#c85532', '#e48a4c'], walls: ['#f6e7cf', '#f3d9b4', '#f7e1d2', '#efe3c8'], shutters: ['#3f7fb0', '#4f9a6a', '#2f6f86', '#a05a3c'] },
  { water: '#2f9ba5', deep: '#16697a', stone: '#dcd5c8', slab: '#66b9ba', land: '#d4c6a2', fog: '#e9dcc0', sky: '#fff0cf', ground: '#5f8a86', sun: '#ffe0b0',
    roofs: ['#c96a43', '#7d8f9c', '#d9814d', '#b8573a'], walls: ['#f4ead6', '#e9dcc0', '#f2e2c9', '#e6e0cf'], shutters: ['#4a8c5c', '#3c7aa8', '#7a5a9a', '#b06a3a'] },
  { water: '#2a7fc4', deep: '#134f8c', stone: '#d6d0c8', slab: '#5c9cd2', land: '#d0bc9c', fog: '#f0c9a8', sky: '#ffd0b0', ground: '#56708f', sun: '#ffc490',
    roofs: ['#cf5f3e', '#b44c34', '#d97a4a', '#9a5a4a'], walls: ['#f3e6d6', '#eed5b8', '#f4dccf', '#e3dccd'], shutters: ['#2f6fa0', '#3f8f6a', '#8a4f7a', '#a86030'] },
  { water: '#3a95b8', deep: '#1e6688', stone: '#e0d9cc', slab: '#6aaecb', land: '#dec8a2', fog: '#f6dcb4', sky: '#fff0d0', ground: '#6a8a9a', sun: '#ffdca0',
    roofs: ['#e06e3e', '#d05a38', '#e88f55', '#c4683e'], walls: ['#fbefd9', '#f6dcb8', '#fae6d6', '#f1e6cd'], shutters: ['#3a86b8', '#52a070', '#c0603a', '#5a6fb0'] },
];

// The weather of a district: light, haze and what falls from the sky. Every district has its own, so the
// journey through the town is felt: morning, noon, sunset, rain, night; mist, clear, dusk, snow, storm.
const WEATHER = {
  clear: {},
  morning: { sun: '#fff0d8', sunI: 2.5, hemiI: 1.65 },
  golden: { sun: '#ffb469', sunI: 2.3, hemiI: 1.35, fog: '#f2bd8a', tint: '#ffcf9a', win: .6, lamp: .5 },
  dusk: { sun: '#ffa079', sunI: 1.9, hemiI: 1.45, sky: '#e0b8d0', fog: '#c0a6c4', tint: '#d4bce0', water: .92, win: 1.0, lamp: .7 },
  night: { sun: '#c4d2ff', sunI: 1.9, hemiI: 1.7, sky: '#8394bc', ground: '#5d6a88', fog: '#62729c', tint: '#9eb0dc', water: .95, win: 1.4, lamp: .9 },
  rain: { sun: '#eef2f6', sunI: 1.7, hemiI: 1.45, fog: '#b3c0ca', tint: '#ccd6dc', water: .93, fall: 'rain', win: .6, lamp: .5 },
  storm: { sun: '#dde4f0', sunI: 1.5, hemiI: 1.3, sky: '#8a98ae', fog: '#74829a', tint: '#a4b0c2', water: .85, fall: 'storm', win: .9, lamp: .8, bolt: true },
  mist: { sun: '#f4f1ea', sunI: 1.9, hemiI: 1.5, fog: '#cdd6da', tint: '#dfe6e8', haze: .55 },
  snow: { sun: '#f2f6ff', sunI: 2.1, hemiI: 1.55, fog: '#e6edf2', tint: '#eef3f7', fall: 'snow', haze: .8 },
};

// What lies around the basin in each theme (the colours override the district's palette); see scenery().
const THEMES = {
  harbour: {},
  canal: { land: '#a9aeab', stone: '#c3c7c4', fog: '#dfe6e3', ground: '#4f6a62', water: '#2f8f8a', deep: '#17606a', slab: '#6cb8b0' },
  reef: { land: '#e0cfa4', stone: '#bdb7a8', fog: '#d6ecea', water: '#2fb3b0', deep: '#14788a', slab: '#6cd0c4' },
  pirate: { land: '#dcc592', stone: '#8c8272', fog: '#f0d3a8', water: '#2a8aa8', deep: '#12566f', slab: '#62b4c8' },
  dock: { land: '#9e9d98', stone: '#b8b4ac', fog: '#d8dde0', ground: '#59656e', water: '#3a7fa0', deep: '#1c4f6e', slab: '#68a2bc' },
  fortress: { land: '#b4ad9d', stone: '#b0aa9c', fog: '#cdd3da', water: '#3a86b4', deep: '#1c5f8c', slab: '#6ca6c8' },
};

// ---------- small helpers ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const col = h => new THREE.Color(h);
const easeInOut = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
const lerp = (a, b, k) => a + (b - a) * k;

function canvasTex(size, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = size; c.height = opts.h || size;
  draw(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat !== false) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

let TEX = null;
function textures() {
  if (TEX) return TEX;
  const R = rng(7);
  TEX = {};
  TEX.stone = canvasTex(256, (g, w) => {
    g.fillStyle = '#f2f0ec'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${R() < .5 ? '90,80,70' : '255,255,255'},${.04 + R() * .08})`; const s = 2 + R() * 6; g.fillRect(R() * w, R() * w, s, s); }
    for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(110,95,80,.22)'; g.beginPath(); g.arc(R() * w, R() * w, 2 + R() * 4, 0, TAU); g.fill(); }
  });
  TEX.cobble = canvasTex(256, (g, w) => {
    g.fillStyle = '#b8a888'; g.fillRect(0, 0, w, w);
    const s = 32;
    for (let y = 0; y < w; y += s * .8) for (let x = -((y / (s * .8)) % 2) * s / 2; x < w; x += s) {
      const v = 225 + R() * 30;
      g.fillStyle = `rgb(${v},${v - 8},${v - 22})`; rrect(g, x + 2, y + 2, s - 4, s * .8 - 4, 9); g.fill();
      g.fillStyle = 'rgba(255,255,255,.25)'; rrect(g, x + 4, y + 3, s - 10, 4, 2); g.fill();
    }
  });
  TEX.wood = canvasTex(256, (g, w) => {
    for (let i = 0; i < 8; i++) { const v = 215 + R() * 40; g.fillStyle = `rgb(${v},${v - 30},${v - 70})`; g.fillRect(0, i * 32, w, 32); g.fillStyle = 'rgba(80,45,20,.55)'; g.fillRect(0, i * 32, w, 2); }
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(110,65,30,${.08 + R() * .12})`; g.lineWidth = 1; const y = R() * w; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + R() * 6 - 3, w * .6, y + R() * 6 - 3, w, y); g.stroke(); }
  });
  TEX.crate = canvasTex(256, (g, w) => {
    g.fillStyle = '#d29a5c'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(90,50,20,${.1 + R() * .1})`; g.fillRect(0, i * w / 6, w, 3); }
    g.strokeStyle = '#7a4622'; g.lineWidth = 24; g.strokeRect(12, 12, w - 24, w - 24);
    g.lineWidth = 20; g.beginPath(); g.moveTo(24, 24); g.lineTo(w - 24, w - 24); g.moveTo(w - 24, 24); g.lineTo(24, w - 24); g.stroke();
    g.fillStyle = '#4a3020'; for (const [x, y] of [[14, 14], [w - 14, 14], [14, w - 14], [w - 14, w - 14]]) { g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); }
  }, { repeat: false });
  TEX.roof = canvasTex(256, (g, w) => {
    g.fillStyle = '#e8e2dc'; g.fillRect(0, 0, w, w);
    const s = 32;
    for (let y = 0; y < w + s; y += s * .62) for (let x = (Math.round(y / (s * .62)) % 2) * s / 2 - s; x < w + s; x += s) {
      const v = 200 + R() * 55;
      const gr = g.createLinearGradient(0, y, 0, y + s * .7); gr.addColorStop(0, `rgb(${v},${v},${v})`); gr.addColorStop(1, `rgb(${v - 70},${v - 70},${v - 70})`);
      g.fillStyle = gr; g.beginPath(); g.arc(x + s / 2, y, s / 2, 0, Math.PI); g.lineTo(x, y); g.fill();
    }
  });
  TEX.slab = canvasTex(256, (g, w) => {
    g.fillStyle = '#bdb4a6'; g.fillRect(0, 0, w, w);
    const rows = 4, rh = w / rows, widths = [64, 48, 80, 64];
    for (let r = 0; r < rows; r++) {
      let x = Math.floor(R() * w);
      for (const sw of widths) {
        const v = 226 + R() * 24, px = x % w;
        for (const ox of [px, px - w]) { g.fillStyle = `rgb(${v},${v - 4},${v - 12})`; rrect(g, ox + 2, r * rh + 2, sw - 4, rh - 4, 5); g.fill(); g.fillStyle = 'rgba(255,255,255,.22)'; rrect(g, ox + 5, r * rh + 4, sw - 12, 3, 1.5); g.fill(); }
        x += sw;
      }
    }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(90,80,70,${.03 + R() * .05})`; g.fillRect(R() * w, R() * w, 2, 2); }
  });
  TEX.plaster = canvasTex(256, (g, w) => {
    g.fillStyle = '#f7f4ee'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${R() < .5 ? '120,100,80' : '255,255,255'},${.03 + R() * .05})`; const s = 3 + R() * 10; g.fillRect(R() * w, R() * w, s, s); }
  });
  TEX.rope = canvasTex(64, (g, w) => { for (let i = -w; i < w * 2; i += 10) { g.fillStyle = '#f0d9a2'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 6, 0); g.lineTo(i + 6 - w, w); g.lineTo(i - w, w); g.fill(); g.fillStyle = '#b08850'; g.beginPath(); g.moveTo(i + 6, 0); g.lineTo(i + 10, 0); g.lineTo(i + 10 - w, w); g.lineTo(i + 6 - w, w); g.fill(); } });
  TEX.awning = canvasTex(128, (g, w) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f7f1e6' : '#d6453a'; g.fillRect(i * w / 8, 0, w / 8, w); } });
  TEX.sand = canvasTex(128, (g, w) => {
    g.fillStyle = '#e6d39c'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 7; i++) { g.strokeStyle = i % 2 ? 'rgba(196,166,98,.55)' : 'rgba(255,244,214,.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 12 + i * 17); g.bezierCurveTo(w * .3, 2 + i * 17, w * .6, 24 + i * 17, w, 10 + i * 17); g.stroke(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(150,120,70,.35)'; g.fillRect((i * 37) % w, (i * 53) % w, 2, 2); }
  }, { repeat: false });
  TEX.lvlRipple = canvasTex(128, (g, w) => { // tileable ripples for raised water and lock chambers
    g.fillStyle = '#dff2f8'; g.fillRect(0, 0, w, w); // opaque: the colour of the material tints it
    for (let i = 0; i < 5; i++) {
      g.strokeStyle = i % 2 ? 'rgba(255,255,255,.9)' : 'rgba(40,120,170,.28)'; g.lineWidth = 2.6; g.beginPath();
      for (let x = 0; x <= w; x += 4) { const y = (i + .5) * w / 5 + Math.sin(x / w * Math.PI * 4 + i * 1.3) * 5; if (x) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
  });
  TEX.iconPump = canvasTex(128, (g, w) => {
    g.clearRect(0, 0, w, w); g.fillStyle = '#ffffff'; g.strokeStyle = '#1f4f7a'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(w * .36, w * .46); g.lineTo(w * .36, w * .2); g.lineTo(w * .22, w * .36); g.moveTo(w * .36, w * .2); g.lineTo(w * .5, w * .36);
    g.moveTo(w * .64, w * .54); g.lineTo(w * .64, w * .8); g.lineTo(w * .5, w * .64); g.moveTo(w * .64, w * .8); g.lineTo(w * .78, w * .64); g.stroke();
  }, { repeat: false });
  TEX.stripes = canvasTex(128, (g, w) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#f5efe6' : '#d2453a'; g.fillRect(0, i * w / 6, w, w / 6); } });
  TEX.glow = canvasTex(128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.25, 'rgba(255,200,120,.6)'); gr.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }, { repeat: false });
  TEX.spark = canvasTex(64, (g, w) => { g.fillStyle = '#fff'; g.beginPath(); const c = w / 2; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? 6 : 30; g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } g.fill(); }, { repeat: false });
  const icon = (paths, color, stroke) => canvasTex(128, (g, w) => {
    g.scale(w / 100, w / 100); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [d, mode, lw] of paths) { const p = new Path2D(d); if (mode === 's') { g.strokeStyle = stroke || color; g.lineWidth = lw || 9; g.stroke(p); } else { g.fillStyle = color; g.fill(p); } }
  }, { repeat: false });
  TEX.iconRot = icon([['M27 40A25 25 0 0 1 70 32', 's', 10], ['M73 60A25 25 0 0 1 30 68', 's', 10], ['M62 21L84 34 63 47z', 'f'], ['M38 79L16 66 37 53z', 'f']], '#f6edff');
  TEX.iconCut = icon([['M31 70m-11 0a11 11 0 1 0 22 0a11 11 0 1 0-22 0', 's', 8], ['M69 70m-11 0a11 11 0 1 0 22 0a11 11 0 1 0-22 0', 's', 8], ['M38 61L72 20M62 61L28 20', 's', 8]], '#fff4ec');
  TEX.current = canvasTex(128, (g, w) => {
    g.clearRect(0, 0, w, w);
    g.strokeStyle = 'rgba(235,252,255,.85)'; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const y0 of [12, 76]) { g.beginPath(); g.moveTo(34, y0 + 34); g.lineTo(64, y0 + 6); g.lineTo(94, y0 + 34); g.stroke(); }
  });
  TEX.iconAnchor = icon([['M50 22m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0', 's', 8], ['M50 30V82M34 42H66M22 58a28 26 0 0 0 56 0', 's', 8]], '#6e4a10');
  TEX.flag = BOATS.map(b => canvasTex(128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, new THREE.Color(b.col).offsetHSL(0, 0, .12).getStyle()); gr.addColorStop(1, b.col);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w * .42, h / 2); g.scale(h * .72 / 100, h * .72 / 100); g.translate(-50, -50); g.fillStyle = '#fff'; g.fill(new Path2D(SYM[b.shape])); g.restore();
  }, { h: 88, repeat: false }));
  TEX.berth = BOATS.map(b => canvasTex(128, (g, w) => {
    g.fillStyle = b.col; g.globalAlpha = .66; rrect(g, 10, 10, w - 20, w - 20, 22); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = b.col; g.lineWidth = 12; rrect(g, 10, 10, w - 20, w - 20, 22); g.stroke();
    g.setLineDash([16, 10]); g.strokeStyle = '#ffffff'; g.lineWidth = 6; rrect(g, 10, 10, w - 20, w - 20, 22); g.stroke(); g.setLineDash([]);
    g.save(); g.translate(w / 2, w / 2); g.scale(.68, .68); g.translate(-50, -50); g.fillStyle = '#ffffff'; g.fill(new Path2D(SYM[b.shape])); g.restore();
  }, { repeat: false }));
  TEX.berthLong = BOATS.map(b => canvasTex(128, (g, w, h) => {
    g.fillStyle = b.col; g.globalAlpha = .66; rrect(g, 10, 10, w - 20, h - 20, 22); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = b.col; g.lineWidth = 12; rrect(g, 10, 10, w - 20, h - 20, 22); g.stroke();
    g.setLineDash([16, 10]); g.strokeStyle = '#ffffff'; g.lineWidth = 6; rrect(g, 10, 10, w - 20, h - 20, 22); g.stroke(); g.setLineDash([]);
    for (const y of [h * .27, h * .73]) { g.save(); g.translate(w / 2, y); g.scale(.46, .46); g.translate(-50, -50); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill(new Path2D(SYM[b.shape])); g.restore(); }
  }, { h: 256, repeat: false }));
  return TEX;
}

// rounded boxes (extruded rounded rectangles with a bevel), centred, cached by size
const GEO = new Map();
function rbox(w, h, d, r) {
  r = Math.min(r, w / 2 - .001, d / 2 - .001, h / 2 - .001);
  const key = `rb${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${r.toFixed(3)}`;
  if (GEO.has(key)) return GEO.get(key);
  const s = new THREE.Shape(), iw = w - 2 * r, id = d - 2 * r, cr = Math.min(r, iw / 2, id / 2) * .8;
  s.moveTo(-iw / 2 + cr, -id / 2); s.lineTo(iw / 2 - cr, -id / 2); s.quadraticCurveTo(iw / 2, -id / 2, iw / 2, -id / 2 + cr);
  s.lineTo(iw / 2, id / 2 - cr); s.quadraticCurveTo(iw / 2, id / 2, iw / 2 - cr, id / 2); s.lineTo(-iw / 2 + cr, id / 2);
  s.quadraticCurveTo(-iw / 2, id / 2, -iw / 2, id / 2 - cr); s.lineTo(-iw / 2, -id / 2 + cr); s.quadraticCurveTo(-iw / 2, -id / 2, -iw / 2 + cr, -id / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, h - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 2, curveSegments: 3 });
  g.rotateX(-Math.PI / 2); g.translate(0, r - h / 2, 0);
  g.userData.shared = true; GEO.set(key, g);
  return g;
}
function cached(key, make) { if (!GEO.has(key)) { const g = make(); if (g.userData) g.userData.shared = true; GEO.set(key, g); } return GEO.get(key); }
const BOX = () => cached('box', () => new THREE.BoxGeometry(1, 1, 1));
const CYL = (seg = 12) => cached('cyl' + seg, () => new THREE.CylinderGeometry(.5, .5, 1, seg));
const SPH = () => cached('sph', () => new THREE.IcosahedronGeometry(.5, 1));
const SPH0 = () => cached('sph0', () => new THREE.IcosahedronGeometry(.5, 0)); // for small things: 20 triangles

// static parts are gathered per material and merged into one mesh each
class Batch {
  constructor() { this.parts = new Map(); }
  add(mat, geo, pos, rot, scale, color) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))), new THREE.Vector3(...(scale || [1, 1, 1])));
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push({ geo, m, c: color ? col(color) : new THREE.Color(1, 1, 1) });
  }
  // the same, inside a frame (a house's own position and turn)
  addM(mat, geo, base, pos, rot, scale, color) {
    this.add(mat, geo, pos, rot, scale, color);
    this.parts.get(mat)[this.parts.get(mat).length - 1].m.premultiply(base);
  }
  build(group, shadows = true) {
    for (const [mat, list] of this.parts) {
      let n = 0;
      const gs = list.map(p => { const g = (p.geo.index ? p.geo.toNonIndexed() : p.geo.clone()); g.applyMatrix4(p.m); n += g.attributes.position.count; return [g, p.c]; });
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), cl = new Float32Array(n * 3);
      let o = 0;
      for (const [g, c] of gs) {
        const k = g.attributes.position.count;
        pos.set(g.attributes.position.array, o * 3);
        if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
        if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
        for (let i = 0; i < k; i++) { cl[(o + i) * 3] = c.r; cl[(o + i) * 3 + 1] = c.g; cl[(o + i) * 3 + 2] = c.b; }
        o += k; g.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = shadows && !mat.userData.noShadow; mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
}

// ---------- the water material: Lambert (so it takes the sun's shadows) with a live surface ----------
function waterMaterial(u) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `
varying vec3 vWPos;
uniform float uTime; uniform vec4 uBasin, uQuay, uLand; uniform vec3 uWater, uDeep, uSlab, uSky;
uniform vec3 uRip[8]; uniform vec3 uBoat[6]; uniform sampler2D uWalls; uniform vec2 uGrid;
float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 wh2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float wn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(wh(i), wh(i + vec2(1., 0.)), u.x), mix(wh(i + vec2(0., 1.)), wh(i + vec2(1., 1.)), u.x), u.y); }
float surf(vec2 q){
  float t = uTime, h = 0.;
  h += .45 * sin(dot(q, vec2(.9, .4)) * 2.3 + t * 1.15);
  h += .32 * sin(dot(q, vec2(-.5, .85)) * 3.1 + t * 1.45);
  h += .2 * sin(dot(q, vec2(.25, -1.)) * 4.6 - t * 1.9);
  h += .55 * wn(q * 1.8 + vec2(t * .28, -t * .2));
  h += .3 * wn(q * 4.2 - vec2(t * .35, t * .24));
  h *= .045;
  for (int i = 0; i < 8; i++) { vec3 r = uRip[i]; if (r.z < 0.) continue; float age = t - r.z; if (age < 0. || age > 3.) continue;
    float d = length(q - r.xy), front = age * 1.7; h += .15 * exp(-age * 1.25) * exp(-abs(d - front) * 3.5) * sin((d - front) * 15.); }
  for (int i = 0; i < 6; i++) { vec3 b = uBoat[i]; if (b.z < .5) continue; float d = length(q - b.xy); h += .02 * exp(-d * 2.4) * sin(d * 17. - t * 3.6); }
  return h;
}
float caus(vec2 p, float t){
  vec2 i = floor(p), f = fract(p); float d1 = 8., d2 = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = wh2(i + g);
    o = .5 + .42 * sin(t * .8 + 6.2831 * o); vec2 r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return 1. - smoothstep(0., .22, sqrt(d2) - sqrt(d1));
}
float sdB(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float rectD(vec2 p, vec4 r){ return sdB(p - r.xy - r.zw * .5, r.zw * .5, 0.); }
vec3 waterCol(vec2 q, out vec3 n, out float foam){
  float e = .03, h0 = surf(q), hx = surf(q + vec2(e, 0.)), hz = surf(q + vec2(0., e));
  n = normalize(vec3(-(hx - h0) / e, 1., -(hz - h0) / e));
  float inB = step(rectD(q, uBasin), 0.);
  float depth = mix(.85, .3, inB);
  vec2 fp = q + n.xz * mix(.45, .1, inB);
  vec3 fc;
  if (inB > .5) {
    vec2 cp = fp - uBasin.xy, id = floor(cp), lq = fract(cp) - .5;
    float d = sdB(lq, vec2(.44), .15);
    float v = wh(id) * .12 - .06 + (mod(id.x + id.y, 2.) < 1. ? .035 : -.035);
    vec3 slab = uSlab * (1. + v) + smoothstep(-.05, -.01, d) * smoothstep(.01, -.01, d) * .14 * step(lq.y, 0.);
    fc = mix(uSlab * .42, slab, smoothstep(.015, -.015, d));
  } else {
    vec2 sp = fp * 2.2, i = floor(sp), f = fract(sp); float m = 9.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 r = g + wh2(i + g) - f; m = min(m, dot(r, r)); }
    fc = uDeep * (.75 + .5 * smoothstep(0., .5, m)) * (.85 + .3 * wh(floor(sp)));
  }
  float c = caus(fp * 1.25 + vec2(0., uTime * .05), uTime) * caus(fp * .9 - vec2(uTime * .04, 0.), uTime * .8 + 3.);
  fc *= .82;
  fc += vec3(1., .97, .85) * pow(c, 2.4) * mix(.1, .22, inB);
  vec3 cl = mix(fc, uWater, depth * .7);
  cl = mix(cl, uDeep, depth * depth * .35);
  float wm = inB > .5 ? texture2D(uWalls, (q - uBasin.xy) / uGrid).r : 0.;
  float wallD = inB > .5 ? -rectD(q, uBasin) : 9.;
  cl *= (.72 + .28 * smoothstep(0., .45, wallD)) * (1. - wm * .35);
  float edge = min(min(wallD, abs(rectD(q, uQuay))), abs(rectD(q, uLand)));
  float fn = wn(q * 7. + vec2(uTime * .6, -uTime * .4));
  foam = max(smoothstep(.07, 0., edge - fn * .05), smoothstep(.38, .5, wm) * smoothstep(.58, .5, wm)) * (.35 + .65 * fn);
  return cl;
}
` + sh.fragmentShader
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec3 wN; float wFoam; vec4 diffuseColor = vec4( waterCol(vWPos.xz, wN, wFoam), opacity );')
      .replace('#include <opaque_fragment>', `
  vec3 wV = normalize(cameraPosition - vWPos), wL = normalize(vec3(-.5, .7, -.5));
  float wSpec = pow(max(dot(reflect(-wL, wN), wV), 0.), 160.);
  float wFres = pow(1. - max(dot(wN, wV), 0.), 4.);
  outgoingLight = mix(outgoingLight, vec3(.97, .99, 1.), wFoam * .6);
  outgoingLight += uSky * wFres * .5 + vec3(1., .93, .78) * wSpec * 1.5;
#include <opaque_fragment>`);
  };
  return m;
}

// ---------- the board ----------
class Board3D {
  static supported() {
    if (/[?&]2d=1/.test(location.search)) return false; // for testing the painted version
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
  }
  static palette(k) { return PALETTES[k % PALETTES.length]; }

  constructor(root, opts) {
    this.opts = opts || {};
    this.root = root;
    this.canvas = this.opts.canvas;
    this.pal = PALETTES[0];
    this.reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.dpr = Math.min(window.devicePixelRatio || 1, window.CS_DPR_MAX || 2); // raised only to take store pictures
    r.setPixelRatio(this.dpr);
    // the phone may take the graphics away (long in the background, low memory): wait for them back and rebuild
    this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    this.canvas.addEventListener('webglcontextrestored', () => { this.lost = false; if (this.lv) { this.setLevel(this.lv, this.L, this.s); } });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 1, 200);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 1.6); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.6);
    this.sun.castShadow = true;
    const isPhone = Math.min(screen.width, screen.height) < 600;
    this.sun.shadow.mapSize.set(isPhone ? 1536 : 2048, isPhone ? 1536 : 2048);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.02; this.sun.shadow.radius = 3;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.scene.fog = new THREE.Fog(0xffffff, 10, 40);
    this.tex = textures();
    this.mats = this.makeMaterials();
    this.wu = {
      uTime: { value: 0 }, uBasin: { value: new THREE.Vector4() }, uQuay: { value: new THREE.Vector4() }, uLand: { value: new THREE.Vector4() },
      uWater: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uSlab: { value: new THREE.Color() }, uSky: { value: new THREE.Color() },
      uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, -1)) }, uBoat: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
      uWalls: { value: null }, uGrid: { value: new THREE.Vector2(1, 1) },
    };
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), waterMaterial(this.wu));
    this.water.rotation.x = -Math.PI / 2; this.water.receiveShadow = true;
    this.scene.add(this.water);
    this.ri = 0;
    this.t0 = performance.now();
    this.raycaster = new THREE.Raycaster();
    if (this.opts.onTap) {
      // a tap picks a boat; a swipe on a boat moves it: along its bow is Forward, against it is Back
      const area = root.parentElement || root;
      let start = null;
      area.addEventListener('pointerdown', e => { start = { x: e.clientX, y: e.clientY, i: this.pick(e) }; });
      area.addEventListener('pointerup', e => {
        if (!start) return;
        const dx = e.clientX - start.x, dy = e.clientY - start.y, i = start.i; start = null;
        if (Math.hypot(dx, dy) < 24) { if (i >= 0) this.opts.onTap(i); return; }
        if (i < 0 || !this.opts.onSwipe) return;
        const n = this.L.n, d = this.s[n + i], c = new THREE.Vector3(this.vis[i].x + .5, .1, this.vis[i].y + .5);
        const a = c.clone().project(this.camera), b = c.clone().add(new THREE.Vector3(E.DX[d] * .5, 0, E.DY[d] * .5)).project(this.camera);
        const bx = (b.x - a.x), by = -(b.y - a.y), dot = (dx * bx + dy * by) / (Math.hypot(dx, dy) * Math.hypot(bx, by) || 1);
        if (Math.abs(dot) < .35) { // across the boat: towards its buoy is the magnet, else just pick it
          const p = E.pull(this.L, this.s, i);
          if (p >= 0) {
            const q = c.clone().add(new THREE.Vector3(E.DX[p] * .5, 0, E.DY[p] * .5)).project(this.camera), qx = q.x - a.x, qy = -(q.y - a.y);
            if ((dx * qx + dy * qy) / (Math.hypot(dx, dy) * Math.hypot(qx, qy) || 1) > .7) { this.opts.onSwipe(i, 0); return; }
          }
          this.opts.onTap(i); return;
        }
        this.opts.onSwipe(i, dot > 0 ? 1 : -1);
      });
      area.addEventListener('pointercancel', () => { start = null; });
    }
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    if (localStorage.getItem('cs.dev') === '1') (window.__b3 = window.__b3 || []).push(this); // for looking around while testing
  }

  makeMaterials() {
    const T = this.tex, std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: .85, metalness: 0 }, o));
    const m = {
      stone: std({ vertexColors: true, map: T.stone }), cobble: std({ vertexColors: true, map: T.cobble }), slab: std({ vertexColors: true, map: T.slab }),
      wood: std({ vertexColors: true, map: T.wood, roughness: .8 }), crate: std({ vertexColors: true, map: T.crate }),
      roof: std({ vertexColors: true, map: T.roof, roughness: .75 }), wall: std({ vertexColors: true, map: T.plaster }),
      paint: std({ vertexColors: true, roughness: .55 }), plant: std({ vertexColors: true, roughness: .9 }),
      metal: std({ vertexColors: true, roughness: .45, metalness: .3 }), awning: std({ vertexColors: true, map: T.awning, side: THREE.DoubleSide }),
      stripes: std({ vertexColors: true, map: T.stripes }), sail: std({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }),
      woodPlain: std({ map: T.wood, color: 0xb07a48, roughness: .8 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x5a4a3a, emissive: 0xffb357, emissiveIntensity: .35, roughness: .3 }),
      lampGlass: new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffc870, emissiveIntensity: .6, roughness: .3 }),
      // raised water, lock chambers and their gates
      lvlWater: new THREE.MeshStandardMaterial({ color: 0x4cb3d0, map: T.lvlRipple, transparent: true, opacity: .9, roughness: .18, metalness: .05, depthWrite: false }),
      lvlStone: new THREE.MeshStandardMaterial({ color: 0xd8d0c2, map: T.stone, roughness: .85 }),
      lvlGate: new THREE.MeshStandardMaterial({ color: 0x4f6f84, roughness: .45, metalness: .35 }),
    };
    m.glass.userData.noShadow = true; m.lampGlass.userData.noShadow = true;
    return m;
  }

  setPalette(k) { this.pal = this.palBase = PALETTES[k % PALETTES.length]; }
  setWeather(name) { this.weather = WEATHER[name] ? name : 'clear'; }

  // ---------- building a level ----------
  setLevel(lv, L, s) {
    this.lv = lv; this.L = L; this.s = s;
    this.clear();
    this.pal = Object.assign({}, this.palBase || this.pal, THEMES[this.theme || 'harbour']);
    const P = this.pal, { w, h, n } = L;
    this.level = new THREE.Group(); this.scene.add(this.level);
    const Wx = WEATHER[this.weather || 'clear'];
    this.wx = Wx;
    const fogCol = Wx.fog || P.fog;
    this.scene.fog.color.set(fogCol); this.scene.background = new THREE.Color(fogCol);
    this.hemi.color.set(Wx.sky || P.sky); this.hemi.groundColor.set(Wx.ground || P.ground); this.sun.color.set(Wx.sun || P.sun);
    this.sun.intensity = Wx.sunI || 2.6; this.hemiBase = Wx.hemiI || 1.6;
    const cx = w / 2, cz = h / 2, span = Math.max(w, h) + 8;
    this.sun.position.set(cx - 6, 10, cz - 7); this.sun.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera; sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 40; sc.updateProjectionMatrix();
    this.water.position.set(cx, 0, cz);
    const wu = this.wu;
    wu.uBasin.value.set(0, 0, w, h); wu.uQuay.value.set(-.45, -.45, w + .9, h + .9); wu.uLand.value.set(-1.3, -1.3, w + 2.6, h + 2.6);
    wu.uWater.value.set(P.water); wu.uDeep.value.set(P.deep); wu.uSlab.value.set(P.slab); wu.uSky.value.set(Wx.tint || P.sky);
    if (Wx.water) for (const u of [wu.uWater, wu.uDeep, wu.uSlab]) u.value.multiplyScalar(Wx.water);
    wu.uGrid.value.set(w, h);
    const mask = new Uint8Array(w * h * 4);
    lv.grid.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#' || c === 'x') mask.fill(255, (y * w + x) * 4, (y * w + x) * 4 + 4); }));
    this.maskTex = new THREE.DataTexture(mask, w, h, THREE.RGBAFormat); this.maskTex.magFilter = THREE.LinearFilter; this.maskTex.minFilter = THREE.LinearFilter; this.maskTex.needsUpdate = true;
    wu.uWalls.value = this.maskTex;
    for (const r of wu.uRip.value) r.z = -1;

    const rnd = rng(lv.id * 9973 + 17);
    this.buildTown(rnd);
    this.buildPieces(rnd);
    this.buildWeather(rnd);
    this.refresh(false);
    this.place();
    this.fit();
  }

  clear() {
    this.marks = null; // they go with the level group
    this.fw = []; this.debris = []; this.flash = 0; this.shakeAt = 0; this.mines = []; this.warn = []; this.buoys = []; this.waves = [];
    if (!this.level) return;
    this.scene.remove(this.level);
    this.level.traverse(o => {
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      if (o.material && o.material.userData && o.material.userData.own) o.material.dispose();
    });
    if (this.maskTex) this.maskTex.dispose();
    this.level = null;
  }

  buildTown(rnd) {
    const { w, h } = this.L, P = this.pal, M = this.mats, B = new Batch(), grid = this.lv.grid;
    const town = (this.theme || 'harbour') === 'harbour'; this.moored = []; this.mules = false;
    const pick = a => a[Math.floor(rnd() * a.length)];
    const shade = (hex, k) => '#' + col(hex).offsetHSL(0, 0, k).getHexString();
    const land = .5, quay = .38, pier = .28;
    // Around the basin: a paved promenade, then a cobbled street (RO..RI out from the basin), then a
    // pavement and the house fronts at SW. The far and near streets run on out of sight both ways.
    const RO = 2.42, RI = 3.22, SW = 3.6;
    this.windowGroups = []; this.lamps = []; this.perches = [];
    const wins = [], chimneys = [], cafes = [], lines = [];
    // land banks around the canal
    const bank = (x0, z0, x1, z1) => B.add(M.cobble, BOX(), [(x0 + x1) / 2, land / 2 - .6, (z0 + z1) / 2], null, [x1 - x0, land + 1.2, z1 - z0], P.land);
    bank(-40, -40, w + 40, -1.3); bank(-40, h + 1.3, w + 40, h + 40); bank(-40, -1.3, -1.3, h + 1.3); bank(w + 1.3, -1.3, w + 40, h + 1.3);
    // ground surfaces: flat planes whose texture repeats every ts units, so stones keep their size
    const tile = (mat, x0, z0, x1, z1, y, color, ts) => {
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (x1 - x0) + x0) / ts, (uv.getY(i) * (z1 - z0) + z0) / ts);
      B.add(mat, g, [(x0 + x1) / 2, y, (z0 + z1) / 2], null, null, color);
    };
    const road = '#a3968a', prom = shade(P.stone, .01), walk = shade(P.stone, -.05);
    tile(M.cobble, -40, -40, w + 40, -1.3, land + .003, P.land, 1.5); tile(M.cobble, -40, h + 1.3, w + 40, h + 40, land + .003, P.land, 1.5);
    tile(M.cobble, -40, -1.3, -1.3, h + 1.3, land + .003, P.land, 1.5); tile(M.cobble, w + 1.3, -1.3, w + 40, h + 1.3, land + .003, P.land, 1.5);
    tile(M.slab, -RO, -RO, w + RO, -1.3, land + .007, prom, 1.2); tile(M.slab, -RO, h + 1.3, w + RO, h + RO, land + .007, prom, 1.2);
    tile(M.slab, -RO, -1.3, -1.3, h + 1.3, land + .007, prom, 1.2); tile(M.slab, w + 1.3, -1.3, w + RO, h + 1.3, land + .007, prom, 1.2);
    if (town) { tile(M.cobble, -40, -RI, w + 40, -RO, land + .009, road, .9); tile(M.cobble, -40, h + RO, w + 40, h + RI, land + .009, road, .9); }
    if (town) { tile(M.cobble, -RI, -RO, -RO, h + RO, land + .009, road, .9); tile(M.cobble, w + RO, -RO, w + RI, h + RO, land + .009, road, .9); }
    if (town) { tile(M.slab, -40, -SW, w + 40, -RI, land + .011, walk, .6); tile(M.slab, -40, h + RI, w + 40, h + SW, land + .011, walk, .6); }
    if (town) { tile(M.slab, -SW, -RO, -RI, h + RO, land + .011, walk, .6); tile(M.slab, w + RI, -RO, w + SW, h + RO, land + .011, walk, .6); }
    // kerbs along the streets and zebra crossings
    const kerb = (x0, z0, x1, z1) => B.add(M.stone, BOX(), [(x0 + x1) / 2, land + .02, (z0 + z1) / 2], null, [Math.max(.05, x1 - x0), .04, Math.max(.05, z1 - z0)], shade(P.stone, -.12));
    if (town) { for (const [zo, zi] of [[-RI, -RO], [h + RI, h + RO]]) { kerb(-40, zo, w + 40, zo); kerb(-40, zi, -RI, zi); kerb(-RO, zi, w + RO, zi); kerb(w + RI, zi, w + 40, zi); } }
    if (town) { for (const [xo, xi] of [[-RI, -RO], [w + RI, w + RO]]) { kerb(xo, -RO, xo, h + RO); kerb(xi, -RO, xi, h + RO); } }
    const zebra = (x, z, alongX) => { for (let k = 0; k < 5; k++) { const o = -.32 + k * .16; B.add(M.paint, BOX(), alongX ? [x, land + .012, z + o] : [x + o, land + .012, z], null, alongX ? [.46, .004, .08] : [.08, .004, .46], '#f4f1ea'); } };
    if (town) { zebra(w / 2, -(RO + RI) / 2, true); zebra(w / 2 + .5, h + (RO + RI) / 2, true); zebra(-(RO + RI) / 2, h / 2, false); zebra(w + (RO + RI) / 2, h / 2, false); }
    // stone curb along the water's edge
    const curb = (x, z, sx, sz) => B.add(M.stone, rbox(sx, .16, sz, .04), [x, land + .02, z], null, null, shade(P.stone, -.02));
    curb((w) / 2, -1.38, w + 2.9, .22); curb(w / 2, h + 1.38, w + 2.9, .22); curb(-1.38, h / 2, .22, h + 2.6); curb(w + 1.38, h / 2, .22, h + 2.6);
    // quay: chunky stone blocks around the basin
    const qblock = (x, z, sx, sz) => B.add(M.stone, rbox(sx - .03, quay + .45, sz - .03, .06), [x, (quay - .45) / 2, z], null, null, shade(P.stone, (rnd() - .5) * .08));
    for (const side of [0, 1]) { let x = -.45; while (x < w + .45 - .01) { const bw = Math.min(w + .45 - x, .5 + rnd() * .35); qblock(x + bw / 2, side ? h + .225 : -.225, bw, .45); x += bw; } }
    for (const side of [0, 1]) { let z = 0; while (z < h - .01) { const bd = Math.min(h - z, .5 + rnd() * .35); qblock(side ? w + .225 : -.225, z + bd / 2, .45, bd); z += bd; } }
    // bollards with rope coils, lamp posts on the far and side quays
    const bollard = (x, z) => {
      B.add(M.wood, CYL(10), [x, quay + .12, z], null, [.12, .24, .12], '#8a5a34');
      B.add(M.wood, CYL(10), [x, quay + .25, z], null, [.15, .04, .15], '#6a4326');
      B.add(M.paint, cached('coil', () => new THREE.TorusGeometry(.1, .025, 6, 14)), [x, quay + .04, z], [Math.PI / 2, 0, 0], null, '#d8bf8a');
    };
    const corners = [[-.22, -.22], [w + .22, -.22], [-.22, h + .22], [w + .22, h + .22]];
    for (const [x, z] of corners) bollard(x, z);
    for (let x = 1.5; x < w - .5; x += 2) { bollard(x, -.22); bollard(x + .5, h + .22); }
    this.perches.push([w + .22, quay + .3, -.22], [-.22, quay + .3, -.22]);
    const lampPost = (x, z) => {
      B.add(M.metal, CYL(8), [x, quay + .3, z], null, [.035, .6, .035], '#2d2a28');
      B.add(M.metal, BOX(), [x, quay + .62, z], null, [.1, .03, .1], '#2d2a28');
      B.add(M.lampGlass, BOX(), [x, quay + .68, z], null, [.08, .1, .08]);
      B.add(M.metal, cached('cone4', () => new THREE.ConeGeometry(.5, 1, 4)), [x, quay + .76, z], [0, Math.PI / 4, 0], [.13, .07, .13], '#2d2a28');
      this.lamps.push([x, quay + .68, z]);
    };
    for (let z = .8; z < h - .2; z += 2) { lampPost(-.22, z); lampPost(w + .22, z + 1); }
    const lampPostLand = (x, z) => {
      B.add(M.metal, CYL(8), [x, land + .42, z], null, [.04, .84, .04], '#2d2a28');
      B.add(M.lampGlass, BOX(), [x, land + .9, z], null, [.1, .13, .1]);
      B.add(M.metal, cached('cone4', () => new THREE.ConeGeometry(.5, 1, 4)), [x, land + 1.0, z], [0, Math.PI / 4, 0], [.16, .08, .16], '#2d2a28');
      this.lamps.push([x, land + .9, z]);
    };
    lampPost(w / 2 - .5, -.22);
    // piers: stone blocks in the basin with crates, barrels or flowers on top
    // shore: where the basin is not a plain rectangle the quay reaches in, as high and as solid as the rim
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (grid[y][x] !== 'x') continue;
      B.add(M.stone, rbox(1, quay + .45, 1, .05), [x + .5, (quay - .45) / 2, y + .5], null, null, shade(P.stone, -.02 + (rnd() - .5) * .05));
      // a paved top, so it cannot be taken for a loose block
      B.add(M.slab, BOX(), [x + .5, quay + .005, y + .5], null, [.9, .01, .9], shade(P.stone, -.1));
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (grid[y][x] !== '#') continue;
      const px = x + .5, pz = y + .5;
      if (!town) { this.obstacle(B, px, pz, rnd, pier); continue; }
      B.add(M.stone, rbox(.94, pier + .5, .94, .08), [px, (pier - .5) / 2, pz], null, null, shade(P.stone, .03 + (rnd() - .5) * .05));
      const r = rnd();
      if (r < .55) {
        const s = .5 + rnd() * .1;
        B.add(M.crate, BOX(), [px + (rnd() - .5) * .1, pier + s * .45 / 2, pz + (rnd() - .5) * .1], [0, (rnd() - .5) * .4, 0], [s, s * .45, s], '#ffffff');
      } else if (r < .78) {
        for (const [dx, dz] of [[-.18, -.12], [.18, -.08], [0, .17]]) {
          B.add(M.wood, CYL(12), [px + dx, pier + .12, pz + dz], null, [.24, .24, .24], '#a0683a');
          B.add(M.metal, CYL(12), [px + dx, pier + .2, pz + dz], null, [.25, .02, .25], '#3a2a1c');
        }
      } else {
        B.add(M.paint, CYL(10), [px, pier + .1, pz], null, [.3, .2, .3], '#b5603a');
        this.flowers(B, px, pier + .22, pz, .32, rnd);
      }
    }
    // houses, all merged into the town's batch: storeys with cornices, framed windows with shutters
    // and sills, doors with steps, shops with awnings and goods outside, balconies, chimneys, ivy
    const SHOPS = ['#2f6f86', '#a0483a', '#3f7d4a', '#7a4a8a', '#c08a2a', '#2a4a6a', '#b0603a'];
    const FRUIT = ['#e2553b', '#f2a52c', '#7ab648', '#f2d04a', '#9a3a6a'];
    const house = (x, z, hw, hd, rot, street, rich) => {
      const base = new THREE.Matrix4().makeRotationY(rot).setPosition(x, land, z);
      const lb = { add: (mat, geo, pos, r, s, c) => B.addM(mat, geo, base, pos, r, s, c) };
      const wall = pick(P.walls), roof = pick(P.roofs), shut = pick(P.shutters), trim = rnd() < .6 ? '#fbf6ec' : shade(wall, -.12);
      const floors = 1 + Math.floor(rnd() * (street ? 2.99 : 2.4)), fh = .6, hh = .22 + floors * fh, rh = .3 + rnd() * .22;
      lb.add(M.wall, BOX(), [0, hh / 2, 0], null, [hw, hh, hd], wall);
      lb.add(M.stone, BOX(), [0, .08, 0], null, [hw + .02, .16, hd + .02], shade(P.stone, -.1));
      for (let f = 1; f < floors; f++) lb.add(M.paint, BOX(), [0, .22 + f * fh - .03, 0], null, [hw + .03, .035, hd + .03], trim);
      lb.add(M.paint, BOX(), [0, hh - .025, 0], null, [hw + .06, .05, hd + .06], trim);
      // gable roof along x
      const tri = cached('gable', () => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(0, 1); s.closePath(); const gg = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); gg.translate(0, 0, -.5); return gg; });
      lb.add(M.wall, tri, [0, hh, 0], [0, Math.PI / 2, 0], [hd, rh, hw], wall);
      const slope = Math.atan2(rh, hd / 2), len = Math.hypot(rh, hd / 2) + .1;
      lb.add(M.roof, BOX(), [0, hh + rh / 2, -hd / 4], [-slope, 0, 0], [hw + .14, .05, len], roof);
      lb.add(M.roof, BOX(), [0, hh + rh / 2, hd / 4], [slope, 0, 0], [hw + .14, .05, len], roof);
      lb.add(M.roof, CYL(8), [0, hh + rh + .01, 0], [0, 0, Math.PI / 2], [.07, hw + .16, .07], shade(roof, -.1));
      if (rnd() < .65) {
        const cx = hw * (rnd() - .5) * .6, cz = -hd * .15, cy = hh + rh * .8;
        lb.add(M.stone, BOX(), [cx, cy, cz], null, [.13, .38, .13], shade(wall, -.15));
        lb.add(M.stone, BOX(), [cx, cy + .2, cz], null, [.17, .04, .17], shade(wall, -.28));
        chimneys.push(new THREE.Vector3(cx, cy + .25, cz).applyMatrix4(base));
      }
      const nw = Math.max(1, Math.round(hw / .42)), fz = hd / 2 + .005;
      const winAt = (wx, wy, tall) => {
        const wh = tall ? .4 : .25;
        lb.add(M.paint, BOX(), [wx, wy, fz - .004], null, [.25, wh + .05, .02], trim);
        lb.add(M.wood, BOX(), [wx, wy, fz], null, [.2, wh, .03], '#6b4424');
        wins.push({ base, rot, pos: [wx, wy, fz + .016], s: [.15, wh - .05] });
        lb.add(M.paint, BOX(), [wx - .165, wy, fz], null, [.08, wh, .025], shut);
        lb.add(M.paint, BOX(), [wx + .165, wy, fz], null, [.08, wh, .025], shut);
        if (!tall) {
          lb.add(M.paint, BOX(), [wx, wy - wh / 2 - .02, fz + .03], null, [.28, .03, .06], trim);
          if (rich && rnd() < .55) { lb.add(M.wood, BOX(), [wx, wy - .17, fz + .05], null, [.24, .06, .08], '#7a4a28'); this.flowers(lb, wx, wy - .13, fz + .06, .2, rnd); }
        }
      };
      // ground floor: a shop on the street now and then, else a door and windows
      if (street && rnd() < .5) {
        const sc = pick(SHOPS), wide = hw > .9;
        lb.add(M.paint, BOX(), [0, .35, fz - .004], null, [hw * .9, .48, .02], sc);
        wins.push({ base, rot, pos: [wide ? -.1 : 0, .34, fz + .012], s: [hw * .62 - (wide ? .14 : 0), .3] });
        lb.add(M.paint, BOX(), [wide ? -.1 : 0, .18, fz + .015], null, [hw * .64 - (wide ? .14 : 0), .03, .03], '#f5ecd8');
        if (wide) lb.add(M.wood, BOX(), [hw * .3, .27, fz + .006], null, [.17, .38, .03], shade(sc, -.18));
        lb.add(M.paint, BOX(), [0, .67, fz + .015], null, [hw * .72, .1, .03], '#f5ecd8');
        for (let k = 0; k < 4; k++) lb.add(M.paint, BOX(), [-hw * .24 + k * hw * .16, .67, fz + .033], null, [hw * .1, .035, .006], sc);
        lb.add(M.awning, BOX(), [0, .56, fz + .15], [.5, 0, 0], [hw * .94, .02, .32], rnd() < .5 ? '#ffffff' : pick(['#9fd0f0', '#bfe6a8', '#ffd6a0']));
        if (rnd() < .75) for (const k of [-1, 1]) {
          lb.add(M.crate, BOX(), [k * hw * .27, .07, fz + .17], [0, (rnd() - .5) * .2, 0], [.2, .11, .15], '#ffffff');
          const fc = pick(FRUIT); for (let q = 0; q < 5; q++) lb.add(M.paint, SPH0(), [k * hw * .27 + (rnd() - .5) * .14, .14, fz + .17 + (rnd() - .5) * .08], null, [.05, .05, .05], fc);
        }
      } else {
        const dk = Math.floor(rnd() * nw);
        for (let k = 0; k < nw; k++) {
          const wx = -hw / 2 + (k + .5) * hw / nw;
          if (k !== dk) { winAt(wx, .44); continue; }
          lb.add(M.paint, BOX(), [wx, .27, fz - .004], null, [.26, .47, .02], trim);
          lb.add(M.wood, BOX(), [wx, .25, fz], null, [.19, .4, .04], pick(['#7a4a28', '#2f5f7a', '#4a6a3a', '#8a3a2a', '#3a3a4a']));
          lb.add(M.stone, BOX(), [wx, .02, fz + .06], null, [.3, .04, .1], shade(P.stone, -.06));
          lb.add(M.metal, BOX(), [wx + .05, .25, fz + .03], null, [.02, .02, .02], '#d8b040');
          if (rich && rnd() < .4) { lb.add(M.paint, CYL(8), [wx - .2, .07, fz + .09], null, [.11, .14, .11], '#b5603a'); this.flowers(lb, wx - .2, .15, fz + .09, .17, rnd); }
          if (rnd() < .3) lb.add(M.awning, BOX(), [wx, .55, fz + .1], [.5, 0, 0], [.42, .02, .26], '#ffffff');
        }
      }
      // upper floors, sometimes a balcony with a French window
      const balc = floors >= 2 && rnd() < .45, bk = Math.floor(nw / 2);
      for (let f = 1; f < floors; f++) for (let k = 0; k < nw; k++) {
        const wx = -hw / 2 + (k + .5) * hw / nw, wy = .22 + f * fh + .28;
        if (balc && f === 1 && k === bk) {
          winAt(wx, wy - .06, true);
          const y0 = .22 + fh;
          lb.add(M.stone, BOX(), [wx, y0 + .02, fz + .1], null, [.44, .04, .2], trim);
          lb.add(M.metal, BOX(), [wx, y0 + .2, fz + .19], null, [.44, .02, .02], '#2d2a28');
          for (const sx of [-1, 1]) lb.add(M.metal, BOX(), [wx + sx * .21, y0 + .2, fz + .1], null, [.02, .02, .18], '#2d2a28');
          for (let i = -4; i <= 4; i++) lb.add(M.metal, BOX(), [wx + i * .05, y0 + .11, fz + .19], null, [.012, .17, .012], '#2d2a28');
          if (rich && rnd() < .7) this.flowers(lb, wx - .13, y0 + .07, fz + .13, .17, rnd);
        } else winAt(wx, wy);
      }
      if (rich && rnd() < .15) { const gx = hw / 2 - .12; for (let i = 0; i < 9; i++) lb.add(M.plant, SPH0(), [gx - rnd() * .18, .18 + rnd() * (hh - .3), fz + .01], null, [.15, .15, .05], pick(['#3f7d34', '#4f9440', '#5aa64a'])); }
    };
    // A real waterfront: a wide promenade along the canal, the street behind it and houses along the
    // street, with alleys between them (some with washing hung across).
    if (town) {
    const gap = () => (rnd() < .45 ? .45 + rnd() * .7 : .06);
    for (let row = 0; row < 4; row++) {
      let x = -9 - rnd() * 2, prev = null; const z0 = -SW - row * 1.75;
      while (x < w + 9) {
        const hw = .95 + rnd() * .75, hd = 1.05 + rnd() * .25;
        if (row === 0 && prev !== null && x - prev > .4) lines.push(['x', prev, x, z0 - .3]);
        house(x + hw / 2, z0 - hd / 2 - (row && rnd() < .3 ? .2 : 0), hw, hd, 0, row === 0, row === 0);
        prev = x + hw; x += hw + gap();
      }
    }
    for (const side of [0, 1]) {
      for (let c = 0; c < 3; c++) {
        let z = -RO + .06, prev = null; const off = SW + c * 1.6;
        while (z < h + RO - .5) {
          const hw = Math.min(h + RO - .06 - z, .95 + rnd() * .6), hd = 1.05 + rnd() * .2, x = side ? w + off + hd / 2 : -off - hd / 2;
          if (c === 0 && prev !== null && z - prev > .4) lines.push(['z', prev, z, side ? w + off + .3 : -off - .3]);
          house(x, z + hw / 2, hw, hd, side ? -Math.PI / 2 : Math.PI / 2, c === 0, c === 0);
          prev = z + hw; z += hw + gap();
        }
      }
    }
    for (let row = 0; row < 3; row++) {
      let x = -9 - rnd() * 2, prev = null; const z0 = h + SW + row * 1.7;
      while (x < w + 9) {
        const hw = .95 + rnd() * .75, hd = 1.05 + rnd() * .2;
        if (row === 0 && prev !== null && x - prev > .4) lines.push(['x', prev, x, z0 + .3]);
        house(x + hw / 2, z0 + hd / 2, hw, hd, 0, false, row === 0);
        prev = x + hw; x += hw + gap();
      }
    }
    const nearLighthouse = (x, z) => Math.hypot(x - (w + 1.15), z + 1.1) < 1.1;
    const bench = (x, z, ry) => {
      B.add(M.wood, BOX(), [x, land + .13, z], [0, ry, 0], [.5, .04, .16], '#9a6a3c');
      B.add(M.wood, BOX(), [x - Math.sin(ry) * .07, land + .22, z - Math.cos(ry) * .07], [0, ry, 0], [.5, .12, .03], '#9a6a3c');
      for (const sx of [-.2, .2]) B.add(M.metal, BOX(), [x + Math.cos(ry) * sx, land + .06, z - Math.sin(ry) * sx], [0, ry, 0], [.03, .12, .14], '#2d2a28');
    };
    const cafe = (x, z) => {
      B.add(M.metal, CYL(12), [x, land + .17, z], null, [.26, .02, .26], '#f1ece4');
      B.add(M.metal, CYL(6), [x, land + .09, z], null, [.03, .17, .03], '#2d2a28');
      B.add(M.metal, CYL(6), [x, land + .45, z], null, [.02, .55, .02], '#e9e2d6');
      B.add(M.stripes, cached('cone8', () => new THREE.ConeGeometry(.5, 1, 8, 1, true)), [x, land + .76, z], null, [.7, .16, .7], '#ffffff');
      B.add(M.paint, CYL(8), [x, land + .21, z], null, [.06, .05, .06], '#f6f2ea');
      cafes.push([x, z]);
    };
    const nets = (x, z) => {
      B.add(M.plant, SPH(), [x, land + .05, z], null, [.5, .12, .36], '#2f5d4f');
      for (let k = 0; k < 4; k++) B.add(M.paint, SPH0(), [x + (rnd() - .5) * .4, land + .1, z + (rnd() - .5) * .25], null, [.06, .06, .06], '#f08a2c');
    };
    const barrels = (x, z) => { for (let k = 0; k < 3; k++) { const bx = x + (k - 1) * .2, bz = z + (k % 2) * .12; B.add(M.wood, CYL(12), [bx, land + .12, bz], null, [.18, .24, .18], '#a0683a'); B.add(M.metal, CYL(12), [bx, land + .2, bz], null, [.19, .02, .19], '#3a2a1c'); } };
    const crates = (x, z) => { B.add(M.crate, BOX(), [x, land + .13, z], [0, rnd() * .4, 0], [.28, .26, .28], '#ffffff'); if (rnd() < .6) B.add(M.crate, BOX(), [x + .05, land + .38, z - .02], [0, rnd() * .6, 0], [.22, .22, .22], '#ffffff'); };
    const planterTree = (x, z) => { B.add(M.stone, CYL(12), [x, land + .08, z], null, [.34, .16, .34], shade(P.stone, -.05)); this.tree(B, x, land + .14, z, .55 + rnd() * .2, rnd); };
    const curbPost = (x, z) => { B.add(M.wood, CYL(10), [x, land + .1, z], null, [.1, .2, .1], '#5a3a22'); B.add(M.paint, cached('coil', () => new THREE.TorusGeometry(.1, .025, 6, 14)), [x, land + .03, z], [Math.PI / 2, 0, 0], [.8, .8, .8], '#d8bf8a'); };
    // bunting strung between the promenade lamps
    const PEN = ['#e2553b', '#f2c14a', '#3a8ad0', '#6ab04a', '#f6efe2'];
    const pennant = cached('pennant', () => new THREE.ConeGeometry(.045, .1, 3));
    const bunting = (x1, x2, z, y) => {
      const n = 10; let px = x1, py = y;
      for (let k = 1; k <= n; k++) {
        const a = k / n, x = x1 + (x2 - x1) * a, yy = y - Math.sin(a * Math.PI) * .17, dx = x - px, dy = yy - py;
        B.add(M.metal, BOX(), [(x + px) / 2, (yy + py) / 2, z], [0, 0, Math.atan2(dy, dx)], [Math.hypot(dx, dy), .008, .008], '#5a4a3a');
        if (k < n) B.add(M.paint, pennant, [x, yy - .05, z], [Math.PI, 0, 0], [1, 1, .25], PEN[k % 5]);
        px = x; py = yy;
      }
    };
    // the far promenade (between the canal and the street)
    for (let x = -7; x < w + 7; x += 1.1 + rnd() * .4) if (!nearLighthouse(x, -1.5)) curbPost(x, -1.48);
    let lastLamp = null;
    for (let x = -7; x < w + 7; x += 2.4) if (!nearLighthouse(x, -2.25)) { lampPostLand(x, -2.25); if (lastLamp !== null && x - lastLamp < 2.5) bunting(lastLamp, x, -2.25, land + .96); lastLamp = x; } else lastLamp = null;
    for (let x = -6.5; x < w + 6.5; x += 1.2 + rnd() * .9) {
      const z = -1.95 - rnd() * .2, r = rnd();
      if (nearLighthouse(x, z)) continue;
      if (r < .2) bench(x, -1.82, 0); else if (r < .4) cafe(x, -2.0); else if (r < .52) nets(x, z);
      else if (r < .66) barrels(x, z); else if (r < .8) crates(x, z); else planterTree(x, -2.05);
    }
    // the side promenades
    for (const side of [0, 1]) {
      const xc = side ? w + 1.48 : -1.48, xm = side ? w + 1.98 : -1.98;
      for (let z = -.6; z < h + 1; z += 1.2 + rnd() * .5) if (!nearLighthouse(xc, z)) curbPost(xc, z);
      for (let z = 0; z < h + 1; z += 1.1 + rnd() * .9) {
        const r = rnd(); if (nearLighthouse(xm, z)) continue;
        if (r < .25) bench(xm - (side ? -.1 : .1), z, side ? -Math.PI / 2 : Math.PI / 2); else if (r < .45) barrels(xm, z); else if (r < .65) crates(xm, z); else if (r < .8) nets(xm, z); else planterTree(xm, z);
      }
    }
    // the near bank: low things only, so nothing hides the basin
    for (let x = -6; x < w + 6; x += .9 + rnd() * .8) {
      const z = h + 1.8 + rnd() * .3, r = rnd();
      if (r < .3) this.tree(B, x, land, z + .1, .5 + rnd() * .2, rnd);
      else if (r < .5) crates(x, z); else if (r < .65) barrels(x, z); else if (r < .8) nets(x, z);
      else { B.add(M.paint, CYL(10), [x, land + .1, z], null, [.28, .2, .28], '#b5603a'); this.flowers(B, x, land + .22, z, .3, rnd); }
    }
    for (let x = -7; x < w + 7; x += 1.2 + rnd() * .4) curbPost(x, h + 1.48);
    // fishing boats moored in the outer canal
    this.moored = [];
    const spots = [];
    for (let x = .3; x < w - .3; x += 1.3 + rnd() * 1.2) spots.push([x, -.88, Math.PI / 2 * (rnd() < .5 ? 1 : -1)]);
    for (let z = .6; z < h - .3; z += 1.5 + rnd() * 1.5) spots.push([rnd() < .5 ? -.88 : w + .88, z, rnd() < .5 ? 0 : Math.PI]);
    for (const [x, z, ry] of spots) if (rnd() < .6 && !nearLighthouse(x, z)) this.moored.push(this.fishingBoat(x, z, ry + (rnd() - .5) * .2, rnd));
    }
    // the lighthouse on rocks at the far corner
    {
      const lx = w + 1.15, lz = -1.1, g = new THREE.Group(); g.position.set(lx, 0, lz);
      for (let k = 0; k < 6; k++) B.add(M.stone, SPH(), [lx + Math.cos(k) * .45, .1, lz + Math.sin(k * 1.3) * .4], [rnd(), rnd(), 0], [.5, .4, .45], shade(P.stone, -.15));
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(.24, .34, 2, 16, 1, true), new THREE.MeshStandardMaterial({ map: this.tex.stripes, roughness: .7 }));
      tower.material.userData.own = true; tower.position.y = 1.2; tower.castShadow = true; g.add(tower);
      const parts = new Batch();
      parts.add(M.metal, CYL(16), [0, 2.22, 0], null, [.62, .06, .62], '#2d2a28');
      parts.add(M.lampGlass, CYL(12), [0, 2.4, 0], null, [.34, .3, .34]);
      parts.add(M.paint, cached('cone12', () => new THREE.ConeGeometry(.5, 1, 12)), [0, 2.7, 0], null, [.46, .32, .46], '#c03a30');
      parts.build(g);
      const beam = new THREE.Mesh(new THREE.ConeGeometry(.6, 5, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.material.userData.own = true; beam.rotation.z = Math.PI / 2; beam.position.x = 2.5;
      const pivot = new THREE.Group(); pivot.position.y = 2.4; pivot.add(beam); g.add(pivot);
      this.beam = { pivot, mat: beam.material };
      this.level.add(g);
    }
    if (!town) this.scenery(B, rnd, { land, chimneys });
    B.build(this.level);
    // windows: lit softly now, brighter when the puzzle is solved; grouped so they light up in a sweep
    const groups = 6, cx = w / 2, cz = h / 2;
    const wb = Array.from({ length: groups }, () => new Batch());
    const winMats = Array.from({ length: groups }, () => { const m = this.mats.glass.clone(); m.userData.own = true; m.userData.noShadow = true; return m; });
    const v = new THREE.Vector3();
    for (const wn of wins) {
      v.set(...wn.pos).applyMatrix4(wn.base);
      const d = Math.min(groups - 1, Math.floor(Math.hypot(v.x - cx, v.z - cz) / 2.2));
      wb[d].add(winMats[d], BOX(), [v.x, v.y, v.z], [0, wn.rot, 0], [wn.s[0], wn.s[1], .012]);
    }
    wb.forEach(b => b.build(this.level, false));
    this.winMats = winMats;
    // glow sprites on lamps and gulls on bollards
    this.lampSprites = this.lamps.map(([x, y, z]) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: 0xffd58a, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.material.userData.own = true; sp.position.set(x, y, z); sp.scale.set(.6, .6, .6); this.level.add(sp); return sp;
    });
    this.gulls = this.perches.map(([x, y, z], k) => { const g = this.gull(); g.position.set(x, y, z); g.rotation.y = k ? .6 : -2.4; this.level.add(g); return g; });
    this.buildLife(rnd, { land, RO, RI, SW, cafes, chimneys, lines });
  }

  // ---------- the town's life: people walking, vans and bikes in the streets, smoke, washing, gulls ----------
  person(rnd, seated) {
    const g = new THREE.Group(), B = new Batch(), M = this.mats, pick = a => a[Math.floor(rnd() * a.length)], pk = this.pkind;
    const skin = pick(['#f3d2b3', '#e8b98f', '#c68a5e', '#8d5a3a']), top = pk === 'pirate' ? pick(['#2a2a30', '#8a2a2a', '#e8dcc0', '#3a4a6a']) : pk === 'worker' ? pick(['#f08a1c', '#f2d02c']) : pick(['#d9543a', '#3a7fc0', '#f2c14a', '#4f9a6a', '#f6efe2', '#7a5aa0', '#e88aa8', '#2f4f6f', '#e07a3a']);
    const legs = pick(['#2f3a4a', '#4a3a2a', '#3a5a8a', '#6a6a6a', '#c8b89a']), hair = pick(['#3a2a1c', '#6a4426', '#c89a4a', '#1c1c1c', '#9a9a9a']);
    const y0 = seated ? .1 : 0;
    if (seated) {
      for (const sx of [-1, 1]) { B.add(M.paint, BOX(), [sx * .025, .135, .045], null, [.035, .035, .1], legs); B.add(M.paint, BOX(), [sx * .025, .07, .09], null, [.035, .12, .035], legs); }
    } else if (rnd() < .3) {
      B.add(M.paint, cached('cone10', () => new THREE.ConeGeometry(.5, 1, 10)), [0, .14, 0], null, [.13, .2, .11], top);
      for (const sx of [-1, 1]) B.add(M.paint, BOX(), [sx * .022, .03, 0], null, [.025, .06, .03], skin);
    } else for (const sx of [-1, 1]) B.add(M.paint, BOX(), [sx * .024, .06, 0], null, [.036, .12, .042], legs);
    B.add(M.paint, CYL(10), [0, y0 + .175, 0], null, [.1, .13, .07], top);
    B.add(M.paint, SPH0(), [0, y0 + .235, 0], null, [.1, .045, .07], top);
    for (const sx of [-1, 1]) { B.add(M.paint, BOX(), [sx * .06, y0 + .17, 0], [0, 0, sx * .12], [.024, .11, .03], top); B.add(M.paint, SPH0(), [sx * .068, y0 + .11, 0], null, [.026, .026, .026], skin); }
    B.add(M.paint, SPH(), [0, y0 + .29, 0], null, [.075, .08, .075], skin);
    if (pk === 'pirate') { B.add(M.paint, CYL(10), [0, y0 + .33, 0], null, [.15, .012, .15], '#1c1c1e'); B.add(M.paint, CYL(10), [0, y0 + .35, 0], null, [.08, .04, .08], '#1c1c1e'); B.add(M.paint, CYL(10), [0, y0 + .335, 0], null, [.085, .01, .085], '#c03a30'); }
    else if (pk === 'worker') { B.add(M.paint, SPH(), [0, y0 + .32, -.004], null, [.1, .07, .1], '#f2d02c'); }
    else if (rnd() < .3) { const hc = pick(['#2d2a28', '#f2e6c8', '#a0483a', '#2f5f7a']); B.add(M.paint, CYL(10), [0, y0 + .325, 0], null, [.11, .012, .11], hc); B.add(M.paint, CYL(10), [0, y0 + .345, 0], null, [.07, .04, .07], hc); }
    else B.add(M.paint, SPH(), [0, y0 + .31, -.008], null, [.08, .055, .08], hair);
    B.build(g);
    return g;
  }
  vehicle(kind, rnd) {
    const g = new THREE.Group(), B = new Batch(), M = this.mats, pick = a => a[Math.floor(rnd() * a.length)];
    if (kind === 'van') {
      const c = pick(['#e8c25a', '#7fb8d8', '#e88a6a', '#9ccf8a', '#f3efe6', '#d8a0c8']);
      B.add(M.paint, rbox(.3, .27, .4, .05), [0, .215, -.06], null, null, c);
      B.add(M.paint, rbox(.3, .17, .2, .04), [0, .165, .2], null, null, c);
      B.add(M.paint, BOX(), [0, .2, -.06], null, [.305, .04, .405], '#f6f2ea');
      B.add(M.paint, BOX(), [0, .23, .29], [-.35, 0, 0], [.25, .09, .02], '#2a3a48');
      B.add(M.paint, BOX(), [0, .22, .21], null, [.305, .07, .1], '#2a3a48');
      B.add(M.metal, BOX(), [0, .1, .31], null, [.3, .04, .03], '#8a8a8a');
      for (const sx of [-1, 1]) B.add(M.lampGlass, BOX(), [sx * .1, .14, .3], null, [.05, .035, .01]);
      for (const [sx, sz] of [[-.14, .19], [.14, .19], [-.14, -.17], [.14, -.17]]) B.add(M.metal, CYL(10), [sx, .065, sz], [0, 0, Math.PI / 2], [.13, .05, .13], '#262626');
    } else if (kind === 'mule') {
      B.add(M.paint, rbox(.26, .16, .46, .04), [0, .14, 0], null, null, '#2f7a4a');
      B.add(M.paint, rbox(.22, .16, .2, .03), [0, .26, -.1], null, null, '#e8b82c');
      B.add(M.paint, BOX(), [0, .29, -.0], null, [.18, .06, .02], '#2a3a48');
      B.add(M.metal, BOX(), [0, .23, .26], null, [.1, .05, .06], '#2d2a28');
      for (const sx of [-1, 1]) for (const sz of [-.15, .15]) B.add(M.metal, CYL(10), [sx * .1, .045, sz], [0, 0, Math.PI / 2], [.09, .03, .09], '#262626');
    } else {
      const wheel = cached('wheel', () => new THREE.TorusGeometry(.075, .012, 5, 16));
      for (const sz of [-.12, .12]) B.add(M.metal, wheel, [0, .075, sz], [0, Math.PI / 2, 0], null, '#262626');
      B.add(M.paint, BOX(), [0, .13, 0], [.5, 0, 0], [.02, .02, .2], pick(['#d9543a', '#3a7fc0', '#4f9a6a', '#f2c14a']));
      B.add(M.paint, BOX(), [0, .17, .1], null, [.08, .015, .015], '#2d2a28');
      B.build(g);
      const rider = this.person(rnd, true); rider.position.set(0, .05, -.06); rider.scale.setScalar(1.2); g.add(rider);
      return g;
    }
    B.build(g);
    return g;
  }
  buildLife(rnd, o) {
    const { w, h } = this.L, { land, RO, RI, SW } = o, M = this.mats;
    this.landY = land; this.walkers = []; this.cars = []; this.smoke = []; this.skyGulls = [];
    if (!this.puffTex) this.puffTex = canvasTex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.5, 'rgba(246,246,246,.5)'); gr.addColorStop(1, 'rgba(240,240,240,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }, { repeat: false });
    // people walking up and down the promenades and pavements
    const pave = (RI + SW) / 2;
    const lanes = [
      ['x', -1.64, -2, w + 2, 6], ['x', -pave, -4, w + 4, 4], ['x', h + 1.62, -2, w + 2, 4], ['x', h + pave, -4, w + 4, 3],
      ['z', -1.66, -.6, h + .6, 1], ['z', w + 1.66, -.6, h + .6, 1], ['z', -pave, -RO + .2, h + RO - .2, 1], ['z', w + pave, -RO + .2, h + RO - .2, 1],
    ];
    const T = this.theme || 'harbour', town = T === 'harbour';
    this.pkind = T === 'pirate' || T === 'fortress' ? 'pirate' : T === 'canal' || T === 'dock' ? 'worker' : null;
    for (const [ax, c, a, b, n] of lanes) for (let k = 0; k < (T === 'reef' ? 0 : town ? n : Math.min(n, 3)); k++) {
      const p = this.person(rnd), u = a + rnd() * (b - a);
      p.scale.setScalar(1.3); this.level.add(p);
      this.walkers.push({ g: p, ax, c, a, b, u, dir: rnd() < .5 ? 1 : -1, v: .14 + rnd() * .14, wait: rnd() < .2 ? rnd() * 3 : 0, ph: rnd() * 6 });
    }
    // people at the cafe tables
    for (const [x, z] of o.cafes) for (let k = 0; k < 2; k++) if (rnd() < .7) {
      const a = k * Math.PI + .4 + rnd() * .6, p = this.person(rnd, true);
      p.scale.setScalar(1.3); p.position.set(x + Math.cos(a) * .3, land, z + Math.sin(a) * .3); p.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
      this.level.add(p);
    }
    // vans and bikes along the far and near streets; they drive out of sight and come round again
    const fc = -(RO + RI) / 2, nc = h + (RO + RI) / 2;
    if (this.mules) { const g = this.vehicle('mule', rnd); this.level.add(g); this.cars.push({ g, z: -2.46, y0: land + .98, dir: 1, v: .3, a: -14, b: w + 14, u: -6 + rnd() * (w + 12), bike: false, ph: 0, mule: true }); }
    for (const [kind, z, dir, v] of town ? [['van', fc + .16, 1, .9], ['van', fc - .16, -1, .75], ['bike', fc + .32, 1, .45], ['van', nc - .16, -1, .8], ['bike', nc + .32, 1, .5]] : []) {
      const g = this.vehicle(kind, rnd); this.level.add(g);
      this.cars.push({ g, z, dir, v, a: -14, b: w + 14, u: -14 + rnd() * (w + 28), bike: kind === 'bike', ph: rnd() * 6 });
    }
    // smoke from the chimneys in view
    const ch = o.chimneys.filter(p => !town || (p.x > -3 && p.x < w + 3 && p.z > -SW - 2.2 && p.z < h + SW + 2)).sort(() => rnd() - .5).slice(0, 7);
    for (const p of ch) for (let k = 0; k < 3; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puffTex, color: 0xf2f0ec, transparent: true, opacity: 0, depthWrite: false }));
      sp.material.userData.own = true; sp.userData = { p, off: k / 3 + rnd() * .1 }; this.level.add(sp); this.smoke.push(sp);
    }
    // washing hung across the alleys
    const CL = ['#f6f2ea', '#e2553b', '#3a8ad0', '#f2c14a', '#6ab04a', '#e88aa8', '#ffffff'];
    this.laundry = o.lines.filter(() => rnd() < .55).slice(0, 12).map(([ax, p0, p1, c]) => {
      const g = new THREE.Group(), lb = new Batch(), len = p1 - p0, y = land + .95 + rnd() * .4;
      if (ax === 'x') g.position.set((p0 + p1) / 2, y, c); else { g.position.set(c, y, (p0 + p1) / 2); g.rotation.y = Math.PI / 2; }
      lb.add(M.metal, BOX(), [0, 0, 0], null, [len, .01, .01], '#4a4a4a');
      const n = Math.max(1, Math.floor(len / .17));
      for (let k = 0; k < n; k++) { const ch2 = .1 + rnd() * .1; lb.add(M.paint, BOX(), [-len / 2 + (k + .5) * len / n, -ch2 / 2 - .01, 0], null, [.09 + rnd() * .05, ch2, .008], CL[Math.floor(rnd() * CL.length)]); }
      lb.build(g); g.userData.ph = rnd() * 6; this.level.add(g);
      return g;
    });
    // gulls gliding in circles above the town
    for (let k = 0; k < 3; k++) {
      const g = this.gull(); g.scale.setScalar(1.3); this.level.add(g);
      g.userData.orbit = { cx: w / 2 + (rnd() - .5) * 3, cz: h / 2 - 1 + (rnd() - .5) * 3, r: 2.5 + rnd() * 3, y: 2.3 + rnd() * .9, sp: (.18 + rnd() * .12) * (rnd() < .5 ? 1 : -1), ph: rnd() * 6 };
      this.skyGulls.push(g);
    }
  }
  life(t, dt, sol) {
    if (!this.walkers || this.reduce) return;
    const land = this.landY, cheer = sol >= 0 && sol < 2.6;
    for (const wk of this.walkers) {
      const g = wk.g;
      if (cheer) { g.position.y = land + Math.abs(Math.sin(sol * 8 + wk.ph)) * .08; g.rotation.z = 0; }
      else if (wk.wait > 0) { wk.wait -= dt; g.position.y = land; g.rotation.z = 0; }
      else {
        wk.u += wk.dir * wk.v * dt;
        if (wk.u > wk.b) { wk.u = wk.b; wk.dir = -1; } else if (wk.u < wk.a) { wk.u = wk.a; wk.dir = 1; }
        if (Math.random() < dt * .05) wk.wait = 1 + Math.random() * 3;
        wk.ph += wk.v * dt * 28;
        g.position.y = land + Math.abs(Math.sin(wk.ph)) * .016; g.rotation.z = Math.sin(wk.ph) * .05;
      }
      if (wk.ax === 'x') { g.position.x = wk.u; g.position.z = wk.c; g.rotation.y = wk.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
      else { g.position.z = wk.u; g.position.x = wk.c; g.rotation.y = wk.dir > 0 ? 0 : Math.PI; }
    }
    for (const c of this.cars) {
      c.u += c.dir * c.v * dt;
      if (c.u > c.b) c.u = c.a; else if (c.u < c.a) c.u = c.b;
      c.g.position.set(c.u, (c.y0 != null ? c.y0 : land) + (c.bike || c.mule ? 0 : Math.abs(Math.sin(t * 9 + c.ph)) * .004), c.z);
      c.g.rotation.y = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (c.bike) c.g.rotation.z = Math.sin(t * 3 + c.ph) * .04;
    }
    for (const sp of this.smoke) {
      const { p, off } = sp.userData, a = (t * .22 + off) % 1;
      sp.position.set(p.x + a * .35, p.y + a * .9, p.z - a * .1);
      sp.scale.setScalar(.14 + a * .4); sp.material.opacity = .5 * (1 - a) * Math.min(1, a * 6);
    }
    for (const g of this.laundry) g.rotation.x = Math.sin(t * 1.6 + g.userData.ph) * .18;
    for (const g of this.skyGulls) {
      const o = g.userData.orbit, a = t * o.sp + o.ph, [w1, w2] = g.userData.wings;
      g.position.set(o.cx + Math.cos(a) * o.r, o.y + Math.sin(t * .7 + o.ph) * .15, o.cz + Math.sin(a) * o.r);
      g.rotation.y = -a + (o.sp > 0 ? Math.PI : 0); g.rotation.z = o.sp > 0 ? -.25 : .25;
      const flap = Math.sin(t * 1.3 + o.ph) > .55 ? Math.sin(t * 16) * .7 : .15;
      w1.rotation.z = flap; w2.rotation.z = -flap;
    }
  }

  // ---------- themes: what lies around the basin, and what the blocked squares are made of ----------
  // harbour (the town), canal (a lock of the great canal), reef (rocks and palms), pirate (a cove with a
  // wrecked galleon), dock (a container yard with cranes), fortress (a stone fort with cannons)
  setTheme(name) { this.theme = THEMES[name] ? name : 'harbour'; }
  palm(B, x, y, z, s, rnd) {
    const M = this.mats, lean = (rnd() - .5) * .6, a = rnd() * TAU;
    let px = x, pz = z, py = y;
    for (let k = 0; k < 4; k++) {
      const dx = Math.cos(a) * lean * s * .1, dz = Math.sin(a) * lean * s * .1, r = s * (.11 - k * .012);
      B.add(M.wood, CYL(7), [px + dx / 2, py + s * .14, pz + dz / 2], [dz * 2.2, 0, -dx * 2.2], [r, s * .3, r], k % 2 ? '#8a6038' : '#765030');
      px += dx; pz += dz; py += s * .28;
    }
    for (let k = 0; k < 8; k++) {
      const b = k / 8 * TAU + rnd() * .3, droop = .25 + rnd() * .5;
      B.add(M.plant, SPH0(), [px + Math.cos(b) * s * .3, py - s * .04, pz + Math.sin(b) * s * .3], [0, -b, -droop], [s * .7, s * .035, s * .2], ['#3f8a3a', '#4f9a44', '#368032'][k % 3]);
    }
    B.add(M.wood, SPH0(), [px, py - s * .05, pz], null, [s * .12, s * .12, s * .12], '#5a3a1c');
  }
  rock(B, x, y, z, s, rnd, c) {
    const M = this.mats, shade = (hex, k) => '#' + col(hex).offsetHSL(0, 0, k).getHexString();
    for (let k = 0; k < 3; k++) B.add(M.stone, SPH(), [x + (rnd() - .5) * s * .6, y + s * (.18 + k * .06), z + (rnd() - .5) * s * .6], [rnd(), rnd() * 3, rnd()], [s * (.7 + rnd() * .5), s * (.5 + rnd() * .5), s * (.7 + rnd() * .5)], shade(c, (rnd() - .5) * .12));
  }
  container(B, x, y, z, ry, c) {
    const M = this.mats, d = col(c).offsetHSL(0, 0, -.1).getStyle();
    B.add(M.paint, BOX(), [x, y + .14, z], [0, ry, 0], [.78, .28, .3], c);
    for (let k = -3; k <= 3; k++) B.add(M.paint, BOX(), [x + Math.cos(ry) * k * .11, y + .14, z - Math.sin(ry) * k * .11], [0, ry, 0], [.03, .3, .31], d);
  }
  crane(B, x, y, z, s, ry) {
    if (B.sq) z = B.sq(z);
    const M = this.mats, yel = '#e8b82c', base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    const A = (mat, geo, pos, rot, sc, c) => B.addM(mat, geo, base, pos, rot, sc, c);
    for (const [px, pz] of [[-.6, -.5], [.6, -.5], [-.6, .5], [.6, .5]]) A(M.paint, BOX(), [px * s, 1.1 * s, pz * s], null, [.1 * s, 2.2 * s, .1 * s], yel);
    for (const hgt of [.5, 1.2, 1.9]) { A(M.paint, BOX(), [0, hgt * s, -.5 * s], null, [1.3 * s, .06 * s, .06 * s], yel); A(M.paint, BOX(), [0, hgt * s, .5 * s], null, [1.3 * s, .06 * s, .06 * s], yel); }
    A(M.paint, BOX(), [0, 2.25 * s, 0], null, [1.5 * s, .14 * s, 1.3 * s], '#d8a21e');
    A(M.paint, BOX(), [0, 2.35 * s, -1.6 * s], null, [.12 * s, .12 * s, 3.4 * s], yel);
    A(M.paint, BOX(), [0, 2.45 * s, 1.0 * s], null, [.3 * s, .3 * s, .6 * s], '#444a50');
    A(M.metal, BOX(), [0, 1.8 * s, -1.9 * s], null, [.015 * s, 1.0 * s, .015 * s], '#2d2a28');
    A(M.paint, BOX(), [0, 1.3 * s, -1.9 * s], null, [.3 * s, .2 * s, .2 * s], '#c8402c');
  }
  galleon(B, x, y, z, ry, s, sails) {
    if (B.sq) z = B.sq(z);
    const M = this.mats, base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).scale(new THREE.Vector3(s, s, s));
    const A = (mat, geo, pos, rot, sc, c) => B.addM(mat, geo, base, pos, rot, sc, c);
    A(M.wood, rbox(3.0, .5, .9, .12), [0, .3, 0], null, null, '#6a4426');
    A(M.wood, rbox(2.5, .1, .8, .04), [-.1, .6, 0], null, null, '#8a6038');
    A(M.wood, rbox(.8, .5, .85, .08), [-1.1, .78, 0], null, null, '#5a381c');
    A(M.wood, rbox(.5, .25, .8, .06), [1.1, .7, 0], null, null, '#5a381c');
    A(M.paint, BOX(), [0, .42, .455], null, [2.8, .06, .02], '#d8b24a'); A(M.paint, BOX(), [0, .42, -.455], null, [2.8, .06, .02], '#d8b24a');
    A(M.wood, CYL(6), [1.7, .75, 0], [0, 0, Math.PI / 2 - .35], [.05, .9, .05], '#5a381c');
    for (let k = 0; k < 6; k++) for (const sz of [-1, 1]) A(M.metal, CYL(6), [-.7 + k * .42, .36, sz * .47], [Math.PI / 2, 0, 0], [.07, .1, .07], '#1c1c1e');
    for (const [mx, mh] of [[.65, 2.0], [-.15, 2.3], [-.95, 1.5]]) {
      A(M.wood, CYL(6), [mx, .6 + mh / 2, 0], null, [.06, mh, .06], '#5a381c');
      const rows = mh > 2 ? 2 : 1;
      for (let r = 0; r < rows; r++) {
        const yy = .95 + r * .8, wd = .85 - r * .22, black = sails === 'black', c = black ? '#2a2a30' : '#efe3c8';
        A(M.wood, CYL(6), [mx, yy + .5, 0], [Math.PI / 2, 0, 0], [.035, wd + .2, .035], '#5a381c');
        A(M.sail, BOX(), [mx + .05, yy + .15, 0], [0, 0, -.12], [.025, .66, wd], c);
        if (black && r === 0 && mx === -.15) A(M.paint, SPH0(), [mx + .075, yy + .22, 0], null, [.02, .22, .22], '#f4f1ea');
      }
    }
    A(M.sail, BOX(), [-.15, 3.0, 0], null, [.02, .2, .38], sails === 'black' ? '#1c1c1e' : '#c03a30');
  }
  cannon(B, x, y, z, ry) {
    if (B.sq) z = B.sq(z);
    const M = this.mats, base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    const A = (mat, geo, pos, rot, sc, c) => B.addM(mat, geo, base, pos, rot, sc, c);
    A(M.wood, BOX(), [0, .07, 0], null, [.3, .06, .16], '#6a4426');
    A(M.metal, CYL(10), [.05, .16, 0], [0, 0, Math.PI / 2 - .15], [.1, .38, .1], '#25272b');
    for (const sz of [-1, 1]) A(M.wood, CYL(10), [-.05, .07, sz * .09], [Math.PI / 2, 0, 0], [.13, .03, .13], '#4a2c16');
  }
  torch(B, x, y, z) {
    const M = this.mats;
    B.add(M.wood, CYL(6), [x, y + .22, z], null, [.03, .44, .03], '#5a381c');
    B.add(M.lampGlass, SPH0(), [x, y + .48, z], null, [.1, .14, .1]);
    this.lamps.push([x, y + .48, B.sq ? B.sq(z) : z]);
  }
  // the far world of a non-town theme (the basin is 0..w by 0..h; the camera looks at it from z > h)
  scenery(Bo, rnd, o) {
    const { w, h } = this.L, T = this.theme, M = this.mats, land = o.land;
    // the far world is drawn 40% closer than it was laid out, so the screen holds more of it
    const sq = z => (z < -2 ? -2 + (z + 2) * .6 : z);
    const B = { sq, add: (mat, geo, pos, rot, sc, c) => Bo.add(mat, geo, [pos[0], pos[1], sq(pos[2])], rot, sc, c), addM: (...a) => Bo.addM(...a) };
    const shade = (hex, k) => '#' + col(hex).offsetHSL(0, 0, k).getHexString();
    const R = (a, b) => a + rnd() * (b - a);
    const inBasin = (x, z, m) => x > -m && x < w + m && z > -m && z < h + m;
    const cone8 = cached('cone8', () => new THREE.ConeGeometry(.5, 1, 8, 1, true));
    if (T === 'canal') {
      const c = '#a7adaa', ct = '#c4c9c6', yel = '#e8b82c';
      // the lock wall with its walkway, hand rails, bollards and lamps
      B.add(M.stone, BOX(), [w / 2, land + .4, -3.1], null, [w + 30, 1.0, .7], c);
      B.add(M.slab, BOX(), [w / 2, land + .92, -3.1], null, [w + 30, .04, .8], ct);
      for (let x = -12; x < w + 12; x += .5) B.add(M.metal, CYL(6), [x, land + 1.1, -3.4], null, [.025, .3, .025], yel);
      B.add(M.metal, BOX(), [w / 2, land + 1.22, -3.4], null, [w + 30, .025, .025], yel); B.add(M.metal, BOX(), [w / 2, land + 1.1, -3.4], null, [w + 30, .02, .02], yel);
      for (let x = -11; x < w + 11; x += 2.2) { B.add(M.metal, CYL(8), [x, land + 1.05, -2.85], null, [.13, .16, .13], yel); }
      for (let x = -10; x < w + 10; x += 4.4) { B.add(M.metal, CYL(8), [x, land + 1.5, -3.4], null, [.04, 1.1, .04], '#2d2a28'); B.add(M.lampGlass, BOX(), [x, land + 2.1, -3.4], null, [.14, .08, .14]); this.lamps.push([x, land + 2.1, sq(-3.4)]); }
      // a rail on the wall for the mules (little locomotives that haul the ships)
      B.add(M.metal, BOX(), [w / 2, land + .96, -2.7], null, [w + 30, .015, .03], '#52565a'); B.add(M.metal, BOX(), [w / 2, land + .96, -2.82], null, [w + 30, .015, .03], '#52565a');
      // great steel mitre gates in concrete frames at both ends of the lock, with a signal lamp
      for (const [gx, sgn] of [[-5.2, 1], [w + 5.2, -1]]) {
        const zc = h / 2 - .2, len = 3 + h * .5;
        B.add(M.stone, BOX(), [gx, land + .8, zc], null, [.9, 1.8, len + 2], c);
        B.add(M.slab, BOX(), [gx, land + 1.72, zc], null, [.95, .05, len + 2.1], ct);
        for (const k of [-1, 1]) {
          B.add(M.metal, BOX(), [gx - sgn * .8, land + .7, zc + k * len * .24], [0, sgn * k * .6, 0], [.2, 1.5, len * .3], '#4f6a7a');
          for (let r = 0; r < 4; r++) B.add(M.paint, BOX(), [gx - sgn * .9, land + .3 + r * .3, zc + k * len * .24], [0, sgn * k * .6, 0], [.22, .035, len * .3], '#3a525f');
        }
        B.add(M.metal, CYL(8), [gx, land + 2.1, zc], null, [.05, .8, .05], '#2d2a28');
        B.add(M.lampGlass, SPH0(), [gx, land + 2.55, zc], null, [.14, .14, .14]); this.lamps.push([gx, land + 2.55, zc]);
      }
      // jungle hills behind, palms and cranes
      for (let x = -14; x < w + 14; x += R(1.6, 2.6)) B.add(M.plant, SPH(), [x, land - .4, R(-9, -6.5)], [rnd(), rnd(), 0], [R(3, 5), R(2.2, 3.6), R(2.5, 4)], shade(['#2f6b3a', '#3f7d3a', '#2a5f3a'][Math.floor(rnd() * 3)], (rnd() - .5) * .08));
      for (let x = -13; x < w + 13; x += R(1.3, 2.4)) this.palm(B, x, land, R(-6.4, -4.6), R(.9, 1.4), rnd);
      this.crane(B, -3.5, land, -5.8, 1.1, 0); this.crane(B, w + 3.8, land, -6.2, 1.0, Math.PI);
      for (let k = 0; k < 8; k++) {
        const x = R(-12, w + 12); if (x > -6.5 && x < w + 6.5) continue;
        for (let l = 0; l < 1 + Math.floor(rnd() * 3); l++) this.container(B, x, land + l * .28, R(-4.5, -4.0), 0, ['#c8553d', '#3a6fa8', '#2f8a6a', '#d9a02c', '#8a5a9a'][Math.floor(rnd() * 5)]);
      }
      this.mules = true;
    } else if (T === 'reef') {
      for (let x = -14; x < w + 14; x += R(1.1, 1.9)) this.rock(B, x, land - .2, R(-7.5, -3.6), R(1.0, 1.9), rnd, ['#a39a88', '#b0a794', '#948b7a'][Math.floor(rnd() * 3)]);
      for (let z = -3; z < h + 3; z += R(1.3, 2.3)) { this.rock(B, R(-8, -3.6), land - .2, z, R(.7, 1.4), rnd, '#a39a88'); this.rock(B, w + R(3.6, 8), land - .2, z, R(.7, 1.4), rnd, '#a39a88'); }
      for (let k = 0; k < 22; k++) { const x = R(-12, w + 12), z = R(-6.5, h + 6); if (inBasin(x, z, 3.2) || (z > h + 2 && rnd() < .5)) continue; this.palm(B, x, land, z, R(.9, 1.5), rnd); }
      for (let k = 0; k < 14; k++) { const x = R(-9, w + 9), z = R(-3.4, h + 4.5); if (inBasin(x, z, 3.1)) continue; this.rock(B, x, land - .05, z, R(.3, .6), rnd, '#9a9282'); }
      for (let k = 0; k < 16; k++) B.add(M.plant, SPH0(), [R(-8, w + 8), land + .05, R(h + 2.2, h + 5)], null, [.3, .12, .3], ['#e86a5a', '#e8a04a', '#b46ad8', '#4fbfb0'][k % 4]);
    } else if (T === 'pirate') {
      this.galleon(B, w / 2 + R(-2, 2), land - .1, -5.6, R(-.15, .15), 1.9, 'black');
      this.galleon(B, -8.5, land - .05, R(1, Math.max(2, h - 1)), Math.PI / 2 + .25, 1.3, 'cream');
      for (let k = 0; k < 24; k++) { const x = R(-12, w + 12), z = R(-8.5, h + 5.5); if (inBasin(x, z, 3.2) || (z > h + 2 && rnd() < .55)) continue; this.palm(B, x, land, z, R(.9, 1.5), rnd); }
      for (let k = 0; k < 12; k++) { const x = R(-9, w + 9), z = R(-3.4, h + 4.5); if (inBasin(x, z, 3.1)) continue; this.rock(B, x, land - .05, z, R(.35, .8), rnd, '#8c8272'); }
      // the skull rock
      const sx0 = w + 5, sz0 = -4.3; this.rock(B, sx0, land - .2, sz0, 2.6, rnd, '#9a927e');
      for (const sx of [-.28, .28]) B.add(M.paint, SPH0(), [sx0 + sx, land + 1.1, sz0 + 1.05], null, [.34, .36, .2], '#1c1c1e');
      for (let x = -9; x < w + 9; x += R(2.2, 3.4)) if (x < -3 || x > w + 3) this.torch(B, x, land + .02, R(-2.4, -2.1));
      for (let k = 0; k < 7; k++) {
        const side = k % 2, x = side ? w + R(2.3, 3.2) : -R(2.3, 3.2), z = R(.5, h), kind = k % 3;
        if (kind === 0) { B.add(M.wood, BOX(), [x, land + .12, z], [0, rnd(), 0], [.3, .22, .2], '#6a4426'); B.add(M.paint, BOX(), [x, land + .25, z], [0, rnd(), 0], [.31, .05, .21], '#d9a02c'); }
        else if (kind === 1) for (let b = 0; b < 3; b++) B.add(M.wood, CYL(10), [x + b * .2, land + .12, z + (b % 2) * .12], null, [.18, .24, .18], '#a0683a');
        else this.cannon(B, x, land, z, side ? Math.PI : 0);
      }
      for (let x = -12; x < w + 12; x += R(3, 5)) {
        const z = R(-4.1, -3.6); if (x > -2 && x < w + 2 && rnd() < .3) continue;
        B.add(M.sail, cone8, [x, land + .5, z], null, [1.3, 1.0, 1.3], ['#c8b48a', '#a89468'][Math.floor(rnd() * 2)]); B.add(M.wood, CYL(6), [x, land + 1.1, z], null, [.03, .5, .03], '#5a381c'); B.add(M.sail, BOX(), [x + .12, land + 1.25, z], null, [.22, .14, .02], '#1c1c1e');
      }
    } else if (T === 'dock') {
      for (let x = -12; x < w + 12; x += .85) for (let z = -8; z < -3.4; z += .76) {
        if (rnd() < .38) continue;
        const n = 1 + Math.floor(rnd() * 3);
        for (let l = 0; l < n; l++) this.container(B, x, land + l * .28, z, 0, ['#c8553d', '#3a6fa8', '#2f8a6a', '#d9a02c', '#8a5a9a', '#e8e4da', '#4a5a6a'][Math.floor(rnd() * 7)]);
      }
      for (const [x, z] of [[-4, -3.9], [w + 4, -3.9], [w / 2, -9.5]]) this.crane(B, x, land, z, 1.3, 0);
      for (let k = 0; k < 4; k++) { const x = R(-12, w + 12), z = R(-12, -10), ww = R(2.2, 3.6); B.add(M.wall, BOX(), [x, land + .9, z], null, [ww, 1.8, 1.8], ['#8a98a0', '#a8a79a', '#7a8890'][k % 3]); B.add(M.roof, BOX(), [x, land + 1.95, z], null, [ww + .1, .2, 1.9], '#5a4a44'); }
      for (let k = 0; k < 4; k++) {
        const x = k % 2 ? w + R(3, 6) : -R(3, 6), z = R(h * .2, h + 3);
        if (k > 1) { B.add(M.metal, CYL(14), [x, land + .7, z], null, [1.1, 1.4, 1.1], '#d8d4cc'); B.add(M.metal, CYL(14), [x, land + 1.42, z], null, [1.14, .04, 1.14], '#8a8a8a'); }
        else { B.add(M.stone, CYL(10), [x, land + 1.6, z], null, [.5, 3.2, .5], '#8a4a3a'); o.chimneys.push({ x, y: land + 3.2, z }); }
      }
      for (let k = 0; k < 10; k++) { const x = k % 2 ? w + R(2.2, 3.4) : -R(2.2, 3.4); B.add(M.metal, CYL(10), [x, land + .17, R(0, h + 1)], null, [.2, .32, .2], ['#c8402c', '#3a6fa8', '#d9a02c'][k % 3]); }
    } else if (T === 'fortress') {
      const sc = '#a39d90', sd = shade(sc, -.1), cone12 = cached('cone12', () => new THREE.ConeGeometry(.5, 1, 12));
      B.add(M.stone, BOX(), [w / 2, land + .9, -3.6], null, [w + 30, 2.0, .9], sc);
      for (let x = -14; x < w + 14; x += .55) B.add(M.stone, BOX(), [x, land + 2.1, -3.2], null, [.34, .32, .16], sd);
      for (const [tx, tz, fl] of [[-4.6, -3.6, 0], [w + 4.6, -3.6, 1], [-4.6, h * .55, 1], [w + 4.6, h * .55, 0]]) {
        B.add(M.stone, CYL(14), [tx, land + 1.4, tz], null, [1.3, 3.0, 1.3], sc);
        B.add(M.stone, CYL(14), [tx, land + 2.95, tz], null, [1.46, .16, 1.46], sd);
        for (let a = 0; a < 10; a++) B.add(M.stone, BOX(), [tx + Math.cos(a / 10 * TAU) * .64, land + 3.15, tz + Math.sin(a / 10 * TAU) * .64], [0, -a / 10 * TAU, 0], [.2, .26, .2], sd);
        B.add(M.paint, cone12, [tx, land + 3.7, tz], null, [1.1, 1.0, 1.1], '#a83a30');
        B.add(M.wood, CYL(6), [tx, land + 4.5, tz], null, [.03, .7, .03], '#5a381c'); B.add(M.sail, BOX(), [tx + .2, land + 4.65, tz], null, [.4, .2, .02], fl ? '#2e5f9a' : '#c03a30');
      }
      B.add(M.stone, BOX(), [w / 2, land + .9, -3.6], null, [1.6, 2.0, .95], sd); B.add(M.wood, BOX(), [w / 2, land + .6, -3.12], null, [1.0, 1.3, .06], '#3a2a1c');
      for (let x = -9; x < w + 9; x += 2.4) if (Math.abs(x - w / 2) > 1.5) this.cannon(B, x, land + 2.0, -3.0, -Math.PI / 2);
      for (let x = -14; x < w + 14; x += R(1.8, 2.8)) B.add(M.stone, SPH(), [x, land - .6, R(-12, -9)], [rnd(), rnd(), 0], [R(4, 6), R(4, 7), R(3, 5)], shade('#7d8590', (rnd() - .5) * .1));
      for (let k = 0; k < 14; k++) this.tree(B, R(-12, w + 12), land, R(-8.5, -5), R(.9, 1.4), rnd);
      for (let k = 0; k < 8; k++) {
        const side = k % 2, x = side ? w + R(2.2, 3.4) : -R(2.2, 3.4), z = R(0, h + 1);
        if (k % 3) for (let l = 0; l < 3; l++) B.add(M.metal, SPH0(), [x + (l % 2) * .12 + (l > 1 ? .06 : 0), land + .08 + (l > 1 ? .14 : 0), z + (l % 2) * .1], null, [.16, .16, .16], '#2a2a2e');
        else this.cannon(B, x, land, z, side ? Math.PI : 0);
      }
    }
  }
  // the blocked squares: each theme builds them from its own things
  obstacle(B, px, pz, rnd, pier) {
    const T = this.theme, M = this.mats, r = rnd();
    const base = c => B.add(M.stone, rbox(.94, pier + .5, .94, .08), [px, (pier - .5) / 2, pz], null, null, c);
    if (T === 'canal') {
      base('#9aa09e');
      if (r < .5) {
        B.add(M.paint, BOX(), [px, pier + .17, pz], null, [.7, .34, .7], '#b8bdba');
        for (let k = 0; k < 4; k++) B.add(M.paint, BOX(), [px - .26 + k * .17, pier + .17, pz + .351], [0, 0, .6], [.07, .3, .01], k % 2 ? '#1c1c1e' : '#e8b82c');
        B.add(M.metal, CYL(8), [px, pier + .4, pz], null, [.18, .12, .18], '#e8b82c');
      } else this.container(B, px - .02, pier, pz, (rnd() - .5) * .3, ['#c8553d', '#3a6fa8', '#2f8a6a', '#d9a02c'][Math.floor(rnd() * 4)]);
    } else if (T === 'reef') {
      base('#b3ab98'); this.rock(B, px, pier + .02, pz, .5 + rnd() * .12, rnd, ['#9a9282', '#a89f8c'][Math.floor(rnd() * 2)]);
      if (r < .5) for (let k = 0; k < 5; k++) B.add(M.plant, SPH0(), [px + (rnd() - .5) * .6, pier + .06, pz + (rnd() - .5) * .6], null, [.12, .2, .12], ['#3f8a5a', '#2f7a50'][k % 2]);
    } else if (T === 'pirate') {
      base('#7a6f5c');
      if (r < .3) for (const [dx, dz] of [[-.18, -.12], [.18, -.08], [0, .17]]) { B.add(M.wood, CYL(12), [px + dx, pier + .12, pz + dz], null, [.24, .24, .24], '#8a5a30'); B.add(M.metal, CYL(12), [px + dx, pier + .2, pz + dz], null, [.25, .02, .25], '#2a1c10'); }
      else if (r < .55) this.cannon(B, px, pier, pz, rnd() * TAU);
      else if (r < .8) { B.add(M.wood, BOX(), [px, pier + .13, pz], [0, (rnd() - .5) * .5, 0], [.5, .26, .34], '#6a4426'); B.add(M.paint, BOX(), [px, pier + .28, pz], null, [.52, .05, .36], '#d9a02c'); B.add(M.metal, BOX(), [px, pier + .13, pz + .171], null, [.08, .08, .01], '#e8d070'); }
      else { B.add(M.wood, CYL(6), [px, pier + .4, pz], null, [.05, .8, .05], '#5a381c'); B.add(M.sail, BOX(), [px + .2, pier + .65, pz], null, [.36, .22, .02], '#1c1c1e'); B.add(M.paint, SPH0(), [px + .2, pier + .65, pz + .012], null, [.1, .1, .01], '#f4f1ea'); }
    } else if (T === 'dock') {
      base('#a8a49a');
      if (r < .6) { const n = 1 + Math.floor(rnd() * 2); for (let l = 0; l < n; l++) this.container(B, px, pier + l * .28, pz, (rnd() - .5) * .25, ['#c8553d', '#3a6fa8', '#2f8a6a', '#d9a02c', '#8a5a9a', '#e8e4da'][Math.floor(rnd() * 6)]); }
      else for (const [dx, dz] of [[-.18, -.12], [.18, -.08], [0, .17]]) { B.add(M.metal, CYL(12), [px + dx, pier + .14, pz + dz], null, [.24, .28, .24], ['#c8402c', '#3a6fa8', '#d9a02c'][Math.floor(rnd() * 3)]); B.add(M.metal, CYL(12), [px + dx, pier + .29, pz + dz], null, [.25, .02, .25], '#2a2a2e'); }
    } else if (T === 'fortress') {
      base('#8f8a7e');
      if (r < .55) { B.add(M.stone, BOX(), [px, pier + .26, pz], null, [.72, .52, .72], '#a39d90'); for (const [dx, dz] of [[-.26, -.26], [.26, -.26], [-.26, .26], [.26, .26]]) B.add(M.stone, BOX(), [px + dx, pier + .58, pz + dz], null, [.18, .16, .18], '#8a8478'); }
      else if (r < .8) this.cannon(B, px, pier, pz, rnd() * TAU);
      else for (let l = 0; l < 3; l++) B.add(M.metal, SPH0(), [px + (l - 1) * .2, pier + .09, pz + (l % 2) * .1], null, [.18, .18, .18], '#2a2a2e');
    }
  }

  flowers(B, x, y, z, s, rnd) {
    const M = this.mats, c = ['#b46ad8', '#e86a9a', '#f2c94c', '#ef7b5a', '#f4f0f8'][Math.floor(rnd() * 5)];
    for (let i = 0; i < 5; i++) B.add(M.plant, SPH0(), [x + (rnd() - .5) * s * .6, y + rnd() * s * .2, z + (rnd() - .5) * s * .5], null, [s * .4, s * .3, s * .4], ['#3f7d34', '#4f9440', '#5aa64a'][i % 3]);
    for (let i = 0; i < 6; i++) B.add(M.plant, SPH0(), [x + (rnd() - .5) * s * .7, y + s * .12 + rnd() * s * .2, z + (rnd() - .5) * s * .6], null, [s * .18, s * .18, s * .18], c);
  }
  tree(B, x, y, z, s, rnd) {
    const M = this.mats;
    B.add(M.wood, CYL(8), [x, y + s * .35, z], null, [s * .14, s * .7, s * .14], '#6a4326');
    const base = ['#4f8a3e', '#5d9643', '#47804a', '#6b963c'][Math.floor(rnd() * 4)];
    for (let k = 0; k < 5; k++) B.add(M.plant, SPH(), [x + (rnd() - .5) * s * .6, y + s * (.8 + rnd() * .35), z + (rnd() - .5) * s * .6], [rnd(), rnd(), 0], [s * .7, s * .6, s * .7], col(base).offsetHSL(0, 0, (rnd() - .5) * .08).getStyle());
  }
  fishingBoat(x, z, ry, rnd) {
    if (!GEO.has('hull')) { this.hullOnly = true; const b = this.boat(0); this.hullOnly = false; b.root.traverse(o => { if (o.material && o.material.userData && o.material.userData.own) o.material.dispose(); }); }
    const H = GEO.get('hull'), g = new THREE.Group(), M = this.mats;
    const hullCol = ['#f3efe6', '#3a6fa8', '#c8553d', '#2f8a6a'][Math.floor(rnd() * 4)], stripe = hullCol === '#f3efe6' ? '#2e5f9a' : '#f3efe6';
    const paint = new THREE.MeshStandardMaterial({ color: hullCol, roughness: .5 }); paint.userData.own = true;
    const rim = new THREE.MeshStandardMaterial({ color: stripe, roughness: .5 }); rim.userData.own = true;
    const deck = new THREE.MeshStandardMaterial({ color: 0xd8a466, map: this.tex.wood, roughness: .8 }); deck.userData.own = true;
    for (const [geo, mat] of [[H.wall, paint], [H.bottom, paint], [H.rim, rim], [H.deck, deck]]) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    const parts = new Batch();
    parts.add(M.paint, BOX(), [0, .14, .08], null, [.24, .16, .2], '#f6f2ea');
    parts.add(M.paint, BOX(), [0, .24, .08], null, [.28, .03, .24], hullCol === '#f3efe6' ? '#2e5f9a' : '#c8553d');
    parts.add(M.plant, SPH(), [0, .07, -.18], null, [.2, .07, .14], '#2f5d4f');
    parts.build(g);
    g.scale.setScalar(1.25); g.position.set(x, 0, z); g.rotation.y = ry;
    g.userData.phase = rnd() * 6;
    this.level.add(g);
    return g;
  }
  gull() {
    const g = new THREE.Group(), M = this.mats, B = new Batch();
    B.add(M.paint, SPH(), [0, .09, 0], null, [.14, .1, .22], '#fbfbf7');
    B.add(M.paint, SPH(), [0, .15, -.1], null, [.09, .09, .09], '#fbfbf7');
    B.add(M.paint, cached('cone6', () => new THREE.ConeGeometry(.5, 1, 6)), [0, .15, -.16], [-Math.PI / 2, 0, 0], [.03, .07, .03], '#f2a52c');
    B.add(M.paint, BOX(), [0, .1, .12], [.3, 0, 0], [.06, .02, .1], '#3d3f42');
    B.build(g);
    const wing = (sx) => { const wg = new THREE.Group(); const m = new THREE.Mesh(BOX(), new THREE.MeshStandardMaterial({ color: 0xb4bcc4, roughness: .8 })); m.material.userData.own = true; m.scale.set(.2, .015, .12); m.position.x = sx * .1; m.castShadow = true; wg.add(m); wg.position.set(sx * .05, .12, .02); g.add(wg); return wg; };
    g.userData.wings = [wing(-1), wing(1)];
    return g;
  }

  // ---------- water levels, lock chambers, pumps and silt channels ----------
  // The height of the water at cell q right now: raised cells stand at one step, a lock chamber follows its own level.
  cellY(q) {
    const L = this.L;
    if (!L || !L.hasLevels) return 0;
    const c = L.comp[q];
    return c >= 0 && this.lockVis && this.lockVis[c] ? this.lockVis[c].y : L.lvl[q] * (this.levelH || .34);
  }
  buildLevels() {
    const L = this.L, lv = this.lv, { w, h } = L, M = this.mats, H = this.levelH = .34, grid = lv.grid;
    this.lockVis = []; this.pumps = []; this.shoals = []; this.lockWord = L.hasLocks ? this.s[L.lockAt] : 0;
    if (!L.hasLevels && !L.hasSilt) return;
    const plane = cached('plane', () => new THREE.PlaneGeometry(1, 1)), B = new Batch(), top = H + .06;
    const solid = (x, y) => x < 0 || y < 0 || x >= w || y >= h || grid[y][x] === '#' || grid[y][x] === 'x';
    const wallAt = (x, y, d) => { // a retaining wall on side d of cell (x, y), from the sea bed up to a little above the raised water
      const along = d % 2 === 0, cx = x + .5 + E.DX[d] * .5, cz = y + .5 + E.DY[d] * .5;
      B.add(M.stone, rbox(along ? 1.04 : .12, top + .5, along ? .12 : 1.04, .03), [cx, (top - .5) / 2, cz], null, null, '#e2dacb');
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q = y * w + x, c = grid[y][x];
      if (L.lvl[q] === 1 && L.comp[q] < 0) {
        // raised water: a stone block with a water surface on it, walled in where the low canal or a chamber meets it
        B.add(M.stone, rbox(1, H + .5, 1, .03), [x + .5, (H - .02 - .5) / 2, y + .5], null, null, '#cfc7b8');
        const sur = new THREE.Mesh(plane, M.lvlWater); sur.rotation.x = -Math.PI / 2; sur.position.set(x + .5, H, y + .5); sur.renderOrder = 1; this.level.add(sur);
        for (let d = 0; d < 4; d++) {
          const nx = x + E.DX[d], ny = y + E.DY[d];
          if (solid(nx, ny)) continue;
          const nq = ny * w + nx;
          if (L.comp[nq] >= 0 || L.lvl[nq] === 1) continue;
          wallAt(x, y, d);
        }
      }
    }
    // lock chambers: a tub whose floor rises with the water, with sinking gates where it meets the canal
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q = y * w + x, c = L.comp[q];
      if (c < 0) continue;
      const vis = this.lockVis[c] || (this.lockVis[c] = { y: 0, target: 0, cells: [], gates: [], pumps: [] });
      const bm = new THREE.Mesh(cached('box', () => new THREE.BoxGeometry(1, 1, 1)), M.lvlStone); bm.receiveShadow = true;
      const sur = new THREE.Mesh(plane, M.lvlWater); sur.rotation.x = -Math.PI / 2; sur.renderOrder = 1;
      this.level.add(bm, sur); vis.cells.push({ bm, sur, x, y });
      for (let d = 0; d < 4; d++) {
        const nx = x + E.DX[d], ny = y + E.DY[d];
        if (solid(nx, ny)) continue;
        const nq = ny * w + nx;
        if (L.comp[nq] === c) continue;
        const along = d % 2 === 0, gh = H + .58, gm = new THREE.Mesh(cached('box', () => new THREE.BoxGeometry(1, 1, 1)), M.lvlGate);
        gm.scale.set(along ? .96 : .1, gh, along ? .1 : .96); gm.castShadow = true;
        gm.position.set(x + .5 + E.DX[d] * .5, 0, y + .5 + E.DY[d] * .5);
        this.level.add(gm); vis.gates.push({ gm, gh, nq, k: 1, closed: 1 });
      }
    }
    // pumps: a brass base, a blue cylinder with a lamp and a red valve wheel
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = grid[y][x]; if (c !== 'P' && c !== 'Q') continue;
      const q = y * w + x, g = new THREE.Group(); g.position.set(x + .5, L.lvl[q] * H, y + .5);
      const pb = new Batch();
      pb.add(M.metal, rbox(.82, .08, .82, .03), [0, .02, 0], null, null, '#d9b45e');
      pb.add(M.metal, CYL(16), [0, .22, 0], null, [.34, .32, .34], '#3a82c4');
      pb.add(M.metal, CYL(16), [0, .4, 0], null, [.38, .05, .38], '#dfe6ee');
      pb.add(M.paint, cached('torus', () => new THREE.TorusGeometry(.16, .035, 6, 16)), [0, .46, 0], [Math.PI / 2, 0, 0], null, '#d8402c');
      pb.build(g);
      const lm = new THREE.MeshStandardMaterial({ color: 0x56e08a, emissive: 0x56e08a, emissiveIntensity: 1 }); lm.userData.own = true;
      const lamp = new THREE.Mesh(SPH(), lm); lamp.scale.setScalar(.1); lamp.position.set(0, .36, .17); g.add(lamp);
      // arrows up and down on the cylinder say what it does
      const ic = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: this.tex.iconPump, transparent: true, depthWrite: false })); ic.material.userData.own = true;
      ic.rotation.x = -Math.PI / 2; ic.scale.set(.5, .5, 1); ic.position.y = .1; ic.renderOrder = 2; g.add(ic);
      this.level.add(g); this.pumps.push({ g, lamp: lm, pop: 0, q });
    }
    // silt channels: a sand ripple patch on the water, and the bar that rises when the way has silted up
    const sandTex = this.tex.sand;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (grid[y][x] !== 'C') continue;
      const g = new THREE.Group(); g.position.set(x + .5, 0, y + .5);
      const pm = new THREE.MeshBasicMaterial({ map: sandTex, transparent: true, opacity: .8, depthWrite: false }); pm.userData.own = true;
      const patch = new THREE.Mesh(plane, pm); patch.rotation.x = -Math.PI / 2; patch.scale.set(.96, .96, 1); patch.position.y = .014; patch.renderOrder = 2; g.add(patch);
      const bar = new THREE.Group(); bar.position.y = -.6;
      const bb = new Batch();
      bb.add(M.stone, rbox(.94, .5, .94, .16), [0, 0, 0], null, null, '#e0c98e');
      for (let k = 0; k < 5; k++) bb.add(M.plant, SPH0(), [(Math.sin(k * 2.4 + x) * .28), .27, (Math.cos(k * 1.9 + y) * .28)], null, [.2, .12 + (k % 2) * .05, .2], ['#7a9a4a', '#8aa856', '#a6b86a'][k % 3]);
      bb.build(bar); g.add(bar);
      this.level.add(g); this.shoals.push({ bar, patch: pm, q: y * w + x, k: 0, target: 0 });
    }
    B.build(this.level);
    this.levelRefresh(false);
    // start where the level starts, without a slide
    for (const v of this.lockVis) if (v) v.y = v.target;
    for (const sh of this.shoals) sh.k = sh.target;
    for (const v of this.lockVis) if (v) for (const g of v.gates) g.k = g.closed;
    this.levelStep(1);
  }
  // what the state asks of the pieces: chamber heights, gates shut or sunk, silt bars
  levelRefresh(animated) {
    const L = this.L, s = this.s, H = this.levelH || .34;
    if (!this.lockVis) return;
    if (L.hasLocks) {
      const word = s[L.lockAt];
      if (animated && word !== this.lockWord) for (const p of this.pumps) p.pop = performance.now();
      this.lockWord = word;
      this.lockVis.forEach((v, c) => {
        if (!v) return;
        v.target = ((word >> c) & 1) * H;
        for (const g of v.gates) { const nl = E.levelOf(L, s, g.nq); g.closed = nl !== ((word >> c) & 1) ? 1 : 0; }
      });
    }
    for (const sh of this.shoals) sh.target = E.silted(L, s, sh.q) ? 1 : 0;
    if (!animated || this.reduce) { for (const v of this.lockVis) if (v) { v.y = v.target; for (const g of v.gates) g.k = g.closed; } for (const sh of this.shoals) sh.k = sh.target; }
  }
  levelStep(dt) {
    const H = this.levelH || .34;
    if (!this.lockVis) return;
    const sp = dt >= 1 ? 99 : dt * .5; // a chamber needs about a second and a half
    for (const v of this.lockVis) {
      if (!v) continue;
      v.y += Math.max(-sp, Math.min(sp, v.target - v.y));
      for (const c of v.cells) {
        c.bm.scale.set(.98, v.y + .5, .98); c.bm.position.set(c.x + .5, (v.y - .5) / 2 - .01, c.y + .5);
        c.sur.position.set(c.x + .5, v.y + .004, c.y + .5);
      }
      for (const g of v.gates) {
        g.k += Math.max(-dt * 2.2, Math.min(dt * 2.2, g.closed - g.k));
        if (dt >= 1) g.k = g.closed;
        const up = (H + .08 - .5) / 2, down = up - g.gh + .22;
        g.gm.position.y = down + (up - down) * g.k;
      }
    }
    for (const sh of this.shoals) {
      sh.k += Math.max(-dt * .9, Math.min(dt * .9, sh.target - sh.k));
      sh.bar.position.y = -.6 + .61 * sh.k; sh.patch.opacity = .8 * (1 - sh.k * .8);
    }
    const now = performance.now();
    if (!this.reduce && this.mats.lvlWater.map) this.mats.lvlWater.map.offset.set((now / 38000) % 1, (now / 27000) % 1);
    for (const p of this.pumps) {
      const a = p.pop ? (now - p.pop) / 500 : 2;
      p.g.scale.setScalar(a < 1 ? 1 + Math.sin(a * Math.PI) * .18 : 1);
      p.lamp.emissiveIntensity = a < 1 ? 1 + 2 * Math.sin(a * Math.PI) : 1;
    }
  }

  buildPieces() {
    const L = this.L, lv = this.lv, { w, n } = L, M = this.mats, T = this.tex;
    this.gates = []; this.switches = []; this.pads = []; this.berths = []; this.boats = []; this.vis = []; this.ropes = new Map(); this.treeCache = new Map();
    this.currents = []; this.bridges = []; this.routes = []; this.mines = []; this.warn = []; this.buoys = []; this.waves = [];
    const blocked = (x, y) => x < 0 || y < 0 || x >= L.w || y >= L.h || lv.grid[y][x] === '#' || lv.grid[y][x] === 'x';
    const iconPlane = (tex, size) => { const m = new THREE.Mesh(cached('plane', () => new THREE.PlaneGeometry(1, 1)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); m.material.userData.own = true; m.rotation.x = -Math.PI / 2; m.scale.set(size, size, 1); return m; };
    const pad = (x, y, color, edge, tex) => {
      const g = new THREE.Group(); g.position.set(x + .5, 0, y + .5);
      const top = new THREE.MeshStandardMaterial({ color, roughness: .45 }); top.userData.own = true;
      const m = new THREE.Mesh(rbox(.86, .08, .86, .03), top); m.position.y = .01; m.receiveShadow = true; g.add(m);
      const ic = iconPlane(tex, .6); ic.position.y = .056; g.add(ic);
      this.level.add(g); return { g, ic };
    };
    lv.grid.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === 'R') { const p = pad(x, y, 0x9a6ae0, 0, T.iconRot); this.pads.push({ ...p, spin: true }); }
      else if (c === 'S') { this.pads.push(pad(x, y, 0xf27652, 0, T.iconCut)); }
      else if (c === 'K') {
        const g = new THREE.Group(); g.position.set(x + .5, 0, y + .5);
        const base = new THREE.Mesh(rbox(.86, .08, .86, .03), new THREE.MeshStandardMaterial({ color: 0xd9b45e, roughness: .4, metalness: .3 })); base.material.userData.own = true; base.position.y = .01; g.add(base);
        const plateMat = new THREE.MeshStandardMaterial({ color: 0xf0c75a, roughness: .3, metalness: .5, emissive: 0x33ff88, emissiveIntensity: 0 }); plateMat.userData.own = true;
        const plate = new THREE.Mesh(CYL(24), plateMat); plate.scale.set(.6, .06, .6); plate.position.y = .08; plate.castShadow = true; g.add(plate);
        const ic = iconPlane(T.iconAnchor, .44); ic.position.y = .115; g.add(ic);
        this.level.add(g); this.switches.push({ g, plate, ic, mat: plateMat, p: y * w + x, k: 0 });
      } else if ('^>v<'.includes(c)) {
        // a current: a darker channel with chevrons flowing the way it carries
        const d = '^>v<'.indexOf(c), g = new THREE.Group(); g.position.set(x + .5, 0, y + .5); g.rotation.y = -d * Math.PI / 2;
        const bed = new THREE.MeshBasicMaterial({ color: 0x0b5c86, transparent: true, opacity: .35, depthWrite: false }); bed.userData.own = true;
        const b = new THREE.Mesh(cached('plane', () => new THREE.PlaneGeometry(1, 1)), bed); b.rotation.x = -Math.PI / 2; b.scale.set(.86, .86, 1); b.position.y = .012; g.add(b);
        const tex = this.tex.current.clone(); tex.needsUpdate = true; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        const cm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: .9 }); cm.userData.own = true;
        const ch = new THREE.Mesh(cached('plane', () => new THREE.PlaneGeometry(1, 1)), cm); ch.rotation.x = -Math.PI / 2; ch.scale.set(.78, .78, 1); ch.position.y = .02; ch.renderOrder = 2; g.add(ch);
        this.level.add(g); this.currents.push({ tex });
      } else if (c === 'O') {
        // a magnet buoy: a banded float carrying a horseshoe magnet
        const g = new THREE.Group(); g.position.set(x + .5, 0, y + .5);
        const top = new THREE.Group(); g.add(top);
        const mb = new Batch();
        mb.add(M.paint, CYL(16), [0, .06, 0], null, [.62, .2, .62], '#8a35a8');
        mb.add(M.paint, CYL(16), [0, .13, 0], null, [.64, .045, .64], '#fbf7ee');
        mb.add(M.paint, CYL(16), [0, .2, 0], null, [.44, .12, .44], '#a847c4');
        mb.add(M.paint, cached('shoe', () => new THREE.TorusGeometry(.14, .055, 8, 18, Math.PI)), [0, .43, 0], [Math.PI, 0, 0], null, '#e0402e');
        for (const sx of [-1, 1]) { mb.add(M.paint, CYL(10), [sx * .14, .5, 0], null, [.11, .14, .11], '#e0402e'); mb.add(M.metal, CYL(10), [sx * .14, .6, 0], null, [.115, .06, .115], '#dfe6ee'); }
        mb.build(top);
        const rm = new THREE.MeshBasicMaterial({ color: 0xe58cff, transparent: true, opacity: .6, depthWrite: false }); rm.userData.own = true;
        const ring = new THREE.Mesh(cached('warn', () => new THREE.RingGeometry(.36, .43, 32)), rm); ring.rotation.x = -Math.PI / 2; ring.position.y = .02; g.add(ring);
        this.level.add(g); this.buoys.push({ top, ring, ph: (x * 5 + y * 11) % 6 });
      } else if (c === '*') {
        // a floating mine: a black iron ball with horns and a red lamp, bobbing in a ring of warning
        const g = new THREE.Group(); g.position.set(x + .5, 0, y + .5);
        const ball = new THREE.Group(); g.add(ball);
        const mb = new Batch();
        mb.add(M.metal, SPH(), [0, .1, 0], null, [.5, .5, .5], '#2a2d33');
        for (const [dx, dy, dz] of [[0, 1, 0], [1, .15, 0], [-1, .15, 0], [0, .15, 1], [0, .15, -1], [.7, .7, .7], [-.7, .7, -.7], [.7, .7, -.7], [-.7, .7, .7]]) {
          const v = new THREE.Vector3(dx, dy, dz).normalize(), eu = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v));
          mb.add(M.metal, CYL(6), [v.x * .27, .1 + v.y * .27, v.z * .27], [eu.x, eu.y, eu.z], [.055, .11, .055], '#5a606a');
        }
        mb.build(ball);
        const lm = new THREE.MeshStandardMaterial({ color: 0xff3a2a, emissive: 0xff3a2a, emissiveIntensity: 1 }); lm.userData.own = true;
        const lamp = new THREE.Mesh(SPH(), lm); lamp.scale.setScalar(.11); lamp.position.y = .42; ball.add(lamp);
        const rm = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: .5, depthWrite: false }); rm.userData.own = true;
        const ring = new THREE.Mesh(cached('warn', () => new THREE.RingGeometry(.36, .43, 32)), rm); ring.rotation.x = -Math.PI / 2; ring.position.y = .02; g.add(ring);
        this.level.add(g); this.mines.push({ ball, lamp: lm, ring: rm, ph: (x * 7 + y * 3) % 6 });
      } else if (c === 'B') {
        // a drawbridge: stone piers on both banks and a wooden deck that rises and lowers each move
        const vert = !(blocked(x - 1, y) && blocked(x + 1, y)) && blocked(x, y - 1) && blocked(x, y + 1);
        const g = new THREE.Group(); g.position.set(x + .5, 0, y + .5); if (vert) g.rotation.y = Math.PI / 2;
        const piers = new Batch();
        for (const sx of [-1, 1]) { piers.add(M.stone, rbox(.18, .74, .5, .04), [sx * .47, .05, 0], null, null, '#d8d0c2'); piers.add(M.metal, BOX(), [sx * .47, .44, -.2], null, [.04, .2, .04], '#2d2a28'); }
        piers.build(g);
        const hinge = new THREE.Group(); hinge.position.set(-.4, .4, 0); g.add(hinge);
        const deck = new THREE.Group(); hinge.add(deck);
        const dp = new Batch();
        dp.add(M.wood, BOX(), [.4, 0, 0], null, [.82, .07, .46], '#b07a48');
        for (const z of [-.21, .21]) dp.add(M.wood, BOX(), [.4, .07, z], null, [.82, .08, .04], '#7a4e28');
        dp.build(deck);
        const lampMat = new THREE.MeshStandardMaterial({ color: 0x56e08a, emissive: 0x56e08a, emissiveIntensity: 1.4 }); lampMat.userData.own = true;
        for (const sx of [-1, 1]) { const l = new THREE.Mesh(SPH(), lampMat); l.scale.setScalar(.08); l.position.set(sx * .47, .57, -.2); g.add(l); }
        this.level.add(g); this.bridges.push({ g, hinge, lamp: lampMat, k: 1, p: y * w + x });
      } else if (c === 'G') {
        const vert = !(blocked(x - 1, y) && blocked(x + 1, y)) && blocked(x, y - 1) && blocked(x, y + 1);
        const g = new THREE.Group(); g.position.set(x + .5, 0, y + .5); if (vert) g.rotation.y = Math.PI / 2;
        const bar = new THREE.Mesh(rbox(.84, .5, .16, .03), this.mats.woodPlain); bar.castShadow = true; bar.receiveShadow = true;
        const barGeoColor = new THREE.Group(); barGeoColor.add(bar); g.add(barGeoColor);
        const posts = new Batch();
        for (const sx of [-1, 1]) { posts.add(M.stone, rbox(.16, .7, .22, .03), [sx * .47, .1, 0], null, null, '#d8d0c2'); posts.add(M.metal, BOX(), [sx * .47, .27, 0], null, [.06, .3, .06], '#2d2a28'); }
        posts.build(g);
        const lampMat = new THREE.MeshStandardMaterial({ color: 0xff5a3c, emissive: 0xff5a3c, emissiveIntensity: 1.4 }); lampMat.userData.own = true;
        for (const sx of [-1, 1]) { const l = new THREE.Mesh(SPH(), lampMat); l.scale.setScalar(.09); l.position.set(sx * .47, .48, 0); g.add(l); }
        this.level.add(g); this.gates.push({ g, bar: barGeoColor, lamp: lampMat, k: 0 });
      }
    }));
    // berths
    lv.blocks.forEach((b, i) => {
      if (b.f || b.sh) { this.berths.push(null); return; }
      const long = b.l === 2, d = E.DIRS.indexOf(b.d);
      const m = iconPlane((long ? T.berthLong : T.berth)[i % 6], .9); m.position.set(b.tx + .5, .03, b.ty + .5); m.renderOrder = 2;
      if (long) { // two squares, from the bow's berth back to the stern's
        m.scale.set(.9, 1.9, 1); m.rotation.z = -d * Math.PI / 2;
        m.position.x -= E.DX[d] * .5; m.position.z -= E.DY[d] * .5;
      }
      // a berth under a lock gate would hide behind its bar: draw it through
      // (until its boat sits on it, so the marker never covers the boat)
      if (lv.grid[b.ty][b.tx] === 'G') { m.userData.through = true; m.material.depthTest = false; m.renderOrder = 5; }
      this.level.add(m); this.berths.push(m);
    });
    // boats
    for (let i = 0; i < n; i++) {
      const bt = lv.blocks[i].sh ? this.shark(i) : lv.blocks[i].f ? this.ferry(i) : this.boat(i);
      const ang = this.s[n + i];
      bt.rot.rotation.y = -ang * Math.PI / 2; bt.ang = -ang * Math.PI / 2;
      this.level.add(bt.root); this.boats.push(bt);
      if (bt.ferry && !lv.blocks[i].tug) this.ferryRoute(i); // the tug goes where it is steered
      const [x, y] = this.centre(this.s, i);
      this.vis.push({ x, y, fx: x, fy: y, tx: x, ty: y, bx: 0, by: 0 });
    }
    this.buildLevels();
  }

  // where block i is drawn: its cell, or for a long boat the middle of its two cells
  centre(s, i) {
    const L = this.L, x = s[i] % L.w, y = (s[i] / L.w) | 0;
    if (!L.long[i]) return [x, y];
    const d = s[L.n + i];
    return [x - E.DX[d] / 2, y - E.DY[d] / 2];
  }

  // A ferry: bigger, white, a wheelhouse and a funnel; it is not the player's, so no flag and no oars.
  ferry(i) {
    if (!GEO.has('hull')) { this.hullOnly = true; const b = this.boat(0); this.hullOnly = false; b.root.traverse(o => { if (o.material && o.material.userData && o.material.userData.own) o.material.dispose(); }); }
    const H = GEO.get('hull'), M = this.mats;
    const root = new THREE.Group(), bob = new THREE.Group(), rot = new THREE.Group();
    root.add(bob); bob.add(rot); root.scale.setScalar(1.3);
    const own = o => { o.userData.own = true; return o; };
    const tug = this.lv.blocks[i] && this.lv.blocks[i].tug; // the player's tug (romorkor.html) is bright yellow and ringed
    const paint = own(new THREE.MeshStandardMaterial({ color: tug ? 0xffc414 : 0xf4f1ea, roughness: .45 }));
    const band = own(new THREE.MeshStandardMaterial({ color: tug ? 0xffe680 : 0x1f4f8f, roughness: .45 }));
    const deck = own(new THREE.MeshStandardMaterial({ color: 0xc9a06e, map: this.tex.wood, roughness: .8 }));
    for (const [geo, mat] of [[H.wall, paint], [H.bottom, band], [H.rim, band], [H.deck, deck]]) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; rot.add(m); }
    const parts = new Batch();
    parts.add(M.paint, BOX(), [0, .15, .06], null, [.26, .17, .3], '#f8f5ee');
    parts.add(M.paint, BOX(), [0, .25, .06], null, [.3, .03, .34], '#1f4f8f');
    for (const z of [-.04, .06, .16]) for (const sx of [-1, 1]) parts.add(M.glass, BOX(), [sx * .131, .17, z], null, [.01, .05, .06]);
    parts.add(M.paint, CYL(12), [0, .34, .14], null, [.07, .16, .07], '#d6453a');
    parts.add(M.paint, CYL(12), [0, .43, .14], null, [.075, .03, .075], '#2d2a28');
    parts.add(M.paint, cached('ring', () => new THREE.TorusGeometry(.05, .016, 6, 14)), [.235, .07, -.1], [0, Math.PI / 2, 0], null, '#ffffff');
    parts.add(M.paint, cached('ring', () => new THREE.TorusGeometry(.05, .016, 6, 14)), [-.235, .07, -.1], [0, Math.PI / 2, 0], null, '#ffffff');
    parts.build(rot);
    const lampMat = own(new THREE.MeshStandardMaterial({ color: 0x6a5a44, emissive: 0xffc860, emissiveIntensity: .4 }));
    const lamp = new THREE.Mesh(SPH(), lampMat); lamp.scale.setScalar(.05); lamp.position.set(0, .3, -.12); rot.add(lamp);
    const glow = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: this.tex.glow, color: 0xffd080, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
    const haloMat = own(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }));
    if (tug) { // a ring that follows the tug, lit by setSelected like a chosen boat's
      haloMat.depthWrite = false;
      const ring = new THREE.Mesh(cached('halo', () => new THREE.RingGeometry(.4, .47, 40)), haloMat);
      ring.rotation.x = -Math.PI / 2; ring.scale.set(.86, .86, 1); ring.position.y = .02; root.add(ring);
    }
    return { root, bob, rot, oars: [], flag: null, fg: null, lampMat, glow, haloMat, phase: i * 1.37, row: -1, cheer: -1, seated: false, sel: false, hint: false, ferry: true };
  }

  // A shark: a grey back and tail fin cutting the water, with a shadow under it. Where it will swim next
  // is ringed in red, so its bite can be planned around.
  shark(i) {
    const M = this.mats, root = new THREE.Group(), bob = new THREE.Group(), rot = new THREE.Group();
    root.add(bob); bob.add(rot);
    const own = o => { o.userData.own = true; return o; };
    const shadow = new THREE.Mesh(cached('dot', () => new THREE.CircleGeometry(.06, 12)), own(new THREE.MeshBasicMaterial({ color: 0x08324a, transparent: true, opacity: .45, depthWrite: false })));
    shadow.rotation.x = -Math.PI / 2; shadow.scale.set(3.6, 7.2, 1); shadow.position.y = .016; rot.add(shadow);
    const pb = new Batch(), cone = cached('cone12', () => new THREE.ConeGeometry(.5, 1, 12));
    pb.add(M.metal, SPH(), [0, .02, -.02], null, [.3, .17, .6], '#6d7f8e');
    pb.add(M.metal, cone, [0, .02, -.38], [-Math.PI / 2, 0, 0], [.2, .2, .14], '#6d7f8e');
    pb.add(M.paint, SPH(), [0, -.01, -.1], null, [.26, .1, .42], '#e8eef2');
    pb.add(M.metal, cone, [0, .2, .02], [.55, 0, 0], [.07, .3, .22], '#55687a'); // dorsal fin
    for (const sx of [-1, 1]) {
      pb.add(M.metal, cone, [sx * .2, .03, -.03], [.4, 0, -sx * 1.45], [.08, .22, .15], '#55687a');
      pb.add(M.paint, SPH(), [sx * .1, .08, -.27], null, [.045, .045, .045], '#14181c');
      for (let k = 0; k < 3; k++) pb.add(M.paint, cone, [sx * (.05 + k * .022), .0, -.4 + k * .035], [Math.PI, 0, 0], [.018, .045, .018], '#ffffff');
    }
    pb.build(rot);
    const tail = new THREE.Group(); tail.position.set(0, .03, .27); rot.add(tail);
    const tb = new Batch();
    tb.add(M.metal, cone, [0, 0, .08], [Math.PI / 2, 0, 0], [.14, .2, .1], '#6d7f8e');
    tb.add(M.metal, cone, [0, .1, .2], [.75, 0, 0], [.05, .24, .12], '#55687a');
    tb.build(tail);
    const glow = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: this.tex.glow, color: 0xffd080, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
    const haloMat = own(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 })), lampMat = own(new THREE.MeshStandardMaterial());
    root.scale.setScalar(1.15);
    return { root, bob, rot, tail, oars: [], flag: null, fg: null, lampMat, glow, haloMat, phase: i * 1.37, row: -1, cheer: -1, seated: false, sel: false, hint: false, ferry: true, shark: true };
  }

  // the ring on the cell each shark swims into next
  sharkAim() {
    const L = this.L, w = L.w, h = L.h, g = this.lv.grid, s = this.s, up = E.bridgeUp(L, s), open = E.gateOpen(L, s);
    let k = 0;
    for (let i = 0; i < L.n; i++) {
      if (!L.shark[i]) continue;
      let d = s[L.n + i];
      const x = s[i] % w, y = (s[i] / w) | 0;
      const shut = (px, py) => px < 0 || py < 0 || px >= w || py >= h || '#*O'.includes(g[py][px]) || (g[py][px] === 'G' && !open) || (g[py][px] === 'B' && up);
      // (the bridge flips before the shark moves)
      if (shut(x + E.DX[d], y + E.DY[d])) d = -1;
      let m = this.warn[k];
      if (!m) {
        const mat = new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: .8, depthWrite: false }); mat.userData.own = true;
        m = this.warn[k] = new THREE.Mesh(cached('warn', () => new THREE.RingGeometry(.36, .43, 32)), mat); m.rotation.x = -Math.PI / 2; m.renderOrder = 4; this.level.add(m);
      }
      m.visible = d >= 0; if (d >= 0) m.position.set(x + E.DX[d] + .5, .03, y + E.DY[d] + .5);
      k++;
    }
  }

  // A mine goes off or a shark bites: the boat runs into it, blows apart into planks and sinks. The game
  // then starts the level over.
  boom(info) {
    const L = this.L, x = info.cell % L.w + .5, z = ((info.cell / L.w) | 0) + .5, i = info.who, lv = this.level;
    for (const v of this.vis) { v.fx = v.x; v.fy = v.y; v.tx = v.x; v.ty = v.y; v.bx = 0; v.by = 0; }
    const v = this.vis[i];
    if (v) { v.tx = v.x + (x - .5 - v.x) * .7; v.ty = v.y + (z - .5 - v.y) * .7; }
    this.animate(230);
    setTimeout(() => {
      if (this.level !== lv) return;
      const b = this.boats[i];
      const at = b ? b.root.position : new THREE.Vector3(x, 0, z);
      const col = new THREE.Color(info.kind === 'mine' ? 0xff8a2a : 0xff3a3a);
      this.burst(new THREE.Vector3((x + at.x) / 2, .35, (z + at.z) / 2), 0, col.getHex());
      this.burst(new THREE.Vector3(at.x, .3, at.z), 1, info.kind === 'mine' ? 0xffd24a : 0xffffff);
      this.ripple(x, z); this.ripple(at.x, at.z);
      this.shatter(at.x, at.z, i);
      if (b) b.root.visible = false;
      for (const [key, rope] of this.ropes) if (key.split('-').map(Number).includes(i)) rope.mesh.visible = false;
      this.shakeAt = performance.now() - 120;
      setTimeout(() => { if (this.level === lv) this.ripple(at.x, at.z); }, 350);
    }, 210);
  }
  // planks, crate pieces and a torn flag fly up, fall and float for a moment
  shatter(x, z, i) {
    this.debris = this.debris || [];
    const M = this.mats, paint = new THREE.MeshStandardMaterial({ color: BOATS[i % 6].col, roughness: .6 }); paint.userData.own = true;
    for (let k = 0; k < 26; k++) {
      const m = new THREE.Mesh(BOX(), k % 3 === 0 ? paint : M.woodPlain);
      m.scale.set(.05 + Math.random() * .16, .025 + Math.random() * .03, .03 + Math.random() * .05);
      m.position.set(x + (Math.random() - .5) * .4, .12, z + (Math.random() - .5) * .4);
      m.castShadow = true;
      const a = Math.random() * Math.PI * 2, sp = .5 + Math.random() * 1.4;
      m.userData = { v: new THREE.Vector3(Math.cos(a) * sp, 1.6 + Math.random() * 2.2, Math.sin(a) * sp), w: new THREE.Vector3(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6), t: performance.now() };
      this.level.add(m); this.debris.push(m);
    }
  }
  debrisStep(now, dt) {
    if (!this.debris || !this.debris.length) return;
    this.debris = this.debris.filter(m => {
      const u = m.userData, age = (now - u.t) / 1000;
      if (age > 1.9) { this.level.remove(m); return false; }
      if (m.position.y > .02 || u.v.y > 0) {
        u.v.y -= 7 * dt; m.position.addScaledVector(u.v, dt);
        m.rotation.x += u.w.x * dt; m.rotation.y += u.w.y * dt; m.rotation.z += u.w.z * dt;
      } else { m.position.y = Math.max(-.12, .02 - (age - .9) * .09); m.rotation.x *= .9; m.rotation.z *= .9; }
      return true;
    });
  }
  // everything whole again (the level starts over)
  unwreck() {
    for (const b of this.boats || []) b.root.visible = true;
    for (const [, rope] of this.ropes || []) rope.mesh.visible = true;
    for (const m of this.debris || []) this.level.remove(m);
    this.debris = [];
  }

  // the line a ferry runs on: every open cell straight ahead and behind it, as faint dots on the water
  ferryRoute(i) {
    const L = this.L, w = L.w, h = L.h, g = this.lv.grid, d = this.s[L.n + i], x0 = this.s[i] % w, y0 = (this.s[i] / w) | 0;
    const ok = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !'#*O'.includes(g[y][x]);
    const cells = [[x0, y0]];
    for (const sg of [1, -1]) { let x = x0 + E.DX[d] * sg, y = y0 + E.DY[d] * sg; while (ok(x, y)) { cells.push([x, y]); x += E.DX[d] * sg; y += E.DY[d] * sg; } }
    const mat = new THREE.MeshBasicMaterial({ color: this.L.shark[i] ? 0xff7a5a : 0xffffff, transparent: true, opacity: .45, depthWrite: false }); mat.userData.own = true;
    for (const [x, y] of cells) {
      const dot = new THREE.Mesh(cached('dot', () => new THREE.CircleGeometry(.06, 12)), mat);
      dot.rotation.x = -Math.PI / 2; dot.position.set(x + .5, .022, y + .5); dot.renderOrder = 1; this.level.add(dot);
    }
  }

  boat(i) {
    const b = BOATS[i % 6], M = this.mats, T = this.tex;
    const root = new THREE.Group(), bob = new THREE.Group(), rot = new THREE.Group();
    root.add(bob); bob.add(rot); root.scale.setScalar(1.14);
    const long = !!(this.L && this.L.long[i]) && !this.hullOnly, ex = long ? .44 : 0;
    const hullShape = (sx, sy) => {
      const s = new THREE.Shape(), L2 = .39 * sy, W2 = .23 * sx;
      s.moveTo(0, L2 + ex); s.bezierCurveTo(W2 * .78, L2 * .72 + ex, W2, L2 * .3 + ex, W2, -L2 * .1 + ex); s.lineTo(W2, -L2 * .62 - ex);
      s.quadraticCurveTo(W2, -L2 - ex, 0, -L2 - ex); s.quadraticCurveTo(-W2, -L2 - ex, -W2, -L2 * .62 - ex); s.lineTo(-W2, -L2 * .1 + ex);
      s.bezierCurveTo(-W2, L2 * .3 + ex, -W2 * .78, L2 * .72 + ex, 0, L2 + ex);
      return s;
    };
    const geos = cached(long ? 'hullLong' : 'hull', () => {
      const outer = hullShape(1, 1), inner = hullShape(.82, .86);
      const ring = outer.clone(); ring.holes.push(new THREE.Path(inner.getPoints(24).reverse()));
      const opt = d => ({ depth: d, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2, curveSegments: 16 });
      const wall = new THREE.ExtrudeGeometry(ring, opt(.16)); wall.rotateX(-Math.PI / 2); wall.translate(0, -.07, 0);
      const bottom = new THREE.ExtrudeGeometry(outer, opt(.05)); bottom.rotateX(-Math.PI / 2); bottom.translate(0, -.08, 0);
      const deck = new THREE.ExtrudeGeometry(inner, { depth: .02, bevelEnabled: false, curveSegments: 16 }); deck.rotateX(-Math.PI / 2); deck.translate(0, .0, 0);
      const rim = new THREE.ExtrudeGeometry((() => { const r = hullShape(1.02, 1.02); r.holes.push(new THREE.Path(hullShape(.86, .9).getPoints(24).reverse())); return r; })(), { depth: .018, bevelEnabled: false, curveSegments: 16 });
      rim.rotateX(-Math.PI / 2); rim.translate(0, .115, 0);
      for (const g of [wall, bottom, deck, rim]) g.userData.shared = true;
      return { wall, bottom, deck, rim };
    });
    const paint = new THREE.MeshStandardMaterial({ color: b.col, roughness: .42, metalness: .05 }); paint.userData.own = true;
    const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; rot.add(m); return m; };
    add(geos.wall, paint); add(geos.bottom, paint);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xe2ad6e, map: T.wood, roughness: .8 }); deckMat.userData.own = true;
    add(geos.deck, deckMat, false);
    const white = new THREE.MeshStandardMaterial({ color: 0xfff6e6, roughness: .5 }); white.userData.own = true;
    add(geos.rim, white);
    const parts = new Batch();
    parts.add(M.wood, BOX(), [0, .05, -.06], null, [.36, .03, .07], '#9a6a3c');
    parts.add(M.wood, BOX(), [0, .05, .16], null, [.34, .03, .07], '#9a6a3c');
    parts.add(M.crate, BOX(), [0, .1, .05], null, [.15, .12, .15], '#ffffff');
    parts.add(M.paint, cached('ring', () => new THREE.TorusGeometry(.05, .016, 6, 14)), [.235, .07, .1], [0, Math.PI / 2, 0], null, '#ffffff');
    if (long) { // a barge: cargo forward, a little cabin aft (the hull's bow points to -z)
      parts.add(M.crate, BOX(), [-.07, .1, -.34], [0, .2, 0], [.14, .12, .14], '#ffffff');
      parts.add(M.wood, CYL(10), [.08, .11, -.45], null, [.13, .14, .13], '#a0683a');
      parts.add(M.wood, CYL(10), [.07, .11, -.28], null, [.12, .13, .12], '#a0683a');
      parts.add(M.paint, BOX(), [0, .14, .46], null, [.27, .17, .26], '#f6f2ea');
      parts.add(M.paint, BOX(), [0, .24, .46], null, [.31, .035, .3], b.col);
      parts.add(M.lampGlass, BOX(), [0, .15, .327], null, [.17, .07, .008]);
      parts.add(M.wood, BOX(), [0, .05, .27], null, [.34, .03, .06], '#9a6a3c');
      parts.add(M.paint, cached('ring', () => new THREE.TorusGeometry(.05, .016, 6, 14)), [-.235, .07, -.4], [0, Math.PI / 2, 0], null, '#ffffff');
    }
    parts.build(rot);
    // oars hinge at the oarlocks
    const oars = [-1, 1].map(sx => {
      const piv = new THREE.Group(); piv.position.set(sx * .2, .1, -.02); rot.add(piv);
      const dir = new THREE.Vector3(sx * .85, -.32, .42).normalize();
      const eu = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
      const at = k => [dir.x * k, dir.y * k, dir.z * k];
      const op = new Batch();
      op.add(M.wood, CYL(6), at(.2), [eu.x, eu.y, eu.z], [.022, .4, .022], '#8a5a30');
      op.add(M.wood, BOX(), at(.42), [eu.x, eu.y, eu.z], [.08, .14, .018], '#c98d52');
      op.build(piv); piv.userData.sx = sx; return piv;
    });
    // mast, flag and lantern stay upright and face the camera
    const mast = new THREE.Group(); bob.add(mast);
    const pole = new THREE.Mesh(CYL(6), M.woodPlain); pole.scale.set(.024, .62, .024); pole.position.y = .36; pole.castShadow = true; mast.add(pole);
    const fg = new THREE.PlaneGeometry(.36, .25, 8, 1); fg.translate(.18, 0, 0);
    const flagMat = new THREE.MeshStandardMaterial({ map: T.flag[i % 6], side: THREE.DoubleSide, roughness: .7 }); flagMat.userData.own = true;
    const flag = new THREE.Mesh(fg, flagMat); flag.position.set(.014, .53, 0); flag.castShadow = true; mast.add(flag);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x6a5a44, emissive: 0xffc860, emissiveIntensity: 0 }); lampMat.userData.own = true;
    const lamp = new THREE.Mesh(SPH(), lampMat); lamp.scale.setScalar(.07); lamp.position.y = .69; mast.add(lamp);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffd080, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.material.userData.own = true; glow.position.y = .69; glow.scale.setScalar(.7); mast.add(glow);
    // selection ring on the water
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0, depthWrite: false }); haloMat.userData.own = true;
    const halo = new THREE.Mesh(cached('halo', () => new THREE.RingGeometry(.4, .47, 40)), haloMat); halo.rotation.x = -Math.PI / 2; halo.scale.set(.72, long ? 2.02 : 1.05, 1); halo.position.y = .015;
    const haloW = new THREE.Group(); haloW.add(halo); rot.add(haloW); halo.renderOrder = 3;
    return { root, bob, rot, oars, flag, fg, fbase: fg.attributes.position.array.slice(), lampMat, glow, haloMat, phase: i * 1.37, row: -1, cheer: -1, seated: false, sel: false, hint: false };
  }

  // ---------- camera ----------
  layout() { this.fit(); }
  // Round yellow arrows lying on cells (romorkor.html: where to push from, and which way). list:
  // [{ cell, d, big }]; an empty list takes them away.
  setMarks(list) {
    if (this.marks) {
      this.level && this.level.remove(this.marks);
      this.marks.traverse(o => { if (o.material) o.material.dispose(); });
      this.marks = null;
    }
    if (!list || !list.length || !this.level) return;
    if (!this.arrowTex) this.arrowTex = canvasTex(128, (c, w) => {
      c.beginPath(); c.arc(w / 2, w / 2, 56, 0, Math.PI * 2); c.fillStyle = '#ffd21f'; c.fill();
      c.lineWidth = 9; c.strokeStyle = '#17324a'; c.stroke();
      c.fillStyle = '#17324a'; c.fill(new Path2D('M64 22 L100 64 L78 64 L78 104 L50 104 L50 64 L28 64 Z'));
    }, { repeat: false });
    const g = this.marks = new THREE.Group(), w = this.L.w;
    for (const m of list) {
      const mat = new THREE.MeshBasicMaterial({ map: this.arrowTex, transparent: true, depthWrite: false, depthTest: false });
      const a = new THREE.Mesh(cached('plane', () => new THREE.PlaneGeometry(1, 1)), mat);
      a.rotation.x = -Math.PI / 2; a.rotation.z = -m.d * Math.PI / 2; a.renderOrder = 8;
      a.position.set(m.cell % w + .5, m.big ? .55 : .1, ((m.cell / w) | 0) + .5);
      a.userData.size = m.big ? .82 : .62; a.scale.setScalar(a.userData.size);
      g.add(a);
    }
    this.level.add(g);
  }
  // the cell under a point of the screen, or -1 (romorkor.html: tap the water to send the tug there)
  cellAt(clientX, clientY) {
    if (!this.L) return -1;
    const r = this.canvas.getBoundingClientRect(), { w, h } = this.L;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2), this.camera);
    const at = height => { // the cell under the pointer if the water there stands at this height
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
      if (!hit) return -1;
      const x = Math.floor(hit.x), y = Math.floor(hit.z);
      return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1;
    };
    const low = at(.08);
    if (!this.L.hasLevels) return low;
    // raised water lies closer to the camera: look at its own height first
    const high = at((this.levelH || .34) + .08);
    return high >= 0 && this.cellY(high) > .2 ? high : low;
  }
  fit() {
    if (!this.L) return;
    const cv = this.canvas, cr = cv.getBoundingClientRect();
    if (!cr.width || !cr.height) return;
    this.renderer.setSize(cr.width, cr.height, false);
    const st = (this.root.parentElement || this.root).getBoundingClientRect();
    const W = cr.width, H = cr.height;
    const cx = st.left - cr.left + st.width / 2, cy = st.top - cr.top + st.height / 2;
    const fw = 2 * Math.max(cx, W - cx), fh = 2 * Math.max(cy, H - cy);
    const cam = this.camera, { w, h } = this.L;
    cam.aspect = fw / fh; cam.setViewOffset(fw, fh, fw / 2 - cx, fh / 2 - cy, W, H);
    const pitch = 60 * Math.PI / 180, tgt = new THREE.Vector3(w / 2, 0, h / 2);
    const pts = [];
    for (const x of [-.5, w + .5]) for (const z of [-.5, h + .5]) for (const y of [0, .45]) pts.push(new THREE.Vector3(x, y, z));
    for (const x of [0, w]) pts.push(new THREE.Vector3(x, .75, 0));
    const ok = D => {
      cam.position.set(tgt.x, tgt.y + Math.sin(pitch) * D, tgt.z + Math.cos(pitch) * D); cam.lookAt(tgt);
      cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      const v = new THREE.Vector3(), m = 2;
      for (const p of pts) {
        v.copy(p).project(cam);
        const px = (v.x + 1) / 2 * W, py = (1 - v.y) / 2 * H;
        if (px < st.left - cr.left - 10 + m || px > st.right - cr.left + 10 - m || py < st.top - cr.top + m || py > st.bottom - cr.top - m) return false;
      }
      return true;
    };
    let lo = 2, hi = 120;
    for (let k = 0; k < 28; k++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
    ok(hi);
    const haze = (this.wx && this.wx.haze) || 1;
    this.scene.fog.near = hi * .95 * haze; this.scene.fog.far = hi * 2.6 * (haze < 1 ? .75 + haze * .25 : 1);
    this.dist = hi;
    // resizing empties the canvas; draw straight away so the screen never blinks (phone toolbars sliding,
    // rotation, a lower resolution on a slow phone)
    if (!this.lost) this.renderer.render(this.scene, this.camera);
  }

  // ---------- weather: rain streaks or snowflakes over the basin, lightning in a storm ----------
  buildWeather(rnd) {
    this.fall = null; this.boltAt = 0; this.nextBolt = 0;
    const kind = this.wx && this.wx.fall;
    if (!kind) return;
    const { w, h } = this.L, cx = w / 2, cz = h / 2, R = Math.max(w, h) / 2 + 5, n = kind === 'snow' ? 700 : kind === 'storm' ? 1000 : 700;
    const pos = new Float32Array(n * (kind === 'snow' ? 3 : 6)), seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { seed[i * 3] = cx + (rnd() * 2 - 1) * R; seed[i * 3 + 1] = rnd() * 9; seed[i * 3 + 2] = cz + (rnd() * 2 - 1) * R; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    let obj;
    if (kind === 'snow') {
      const mat = new THREE.PointsMaterial({ color: 0xffffff, map: this.tex.glow, size: .26, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }); mat.userData.own = true;
      obj = new THREE.Points(g, mat);
    } else {
      const mat = new THREE.LineBasicMaterial({ color: kind === 'storm' ? 0xc8d4e4 : 0xdfe8f2, transparent: true, opacity: kind === 'storm' ? .6 : .5, depthWrite: false }); mat.userData.own = true;
      obj = new THREE.LineSegments(g, mat);
    }
    obj.frustumCulled = false; obj.renderOrder = 9;
    this.level.add(obj);
    this.fall = { kind, obj, pos, seed, n, R, cx, cz };
  }
  weatherStep(t, dt, now) {
    const f = this.fall;
    if (f) {
      const snow = f.kind === 'snow', speed = snow ? .55 : f.kind === 'storm' ? 11 : 8, slant = f.kind === 'storm' ? .35 : .12;
      for (let i = 0; i < f.n; i++) {
        let y = f.seed[i * 3 + 1] - (this.reduce ? 0 : speed * dt);
        if (y < 0) y += 9;
        f.seed[i * 3 + 1] = y;
        const x = f.seed[i * 3] + (snow ? Math.sin(t * .8 + i) * .25 : slant * y), z = f.seed[i * 3 + 2];
        if (snow) { f.pos[i * 3] = x; f.pos[i * 3 + 1] = y; f.pos[i * 3 + 2] = z; }
        else { const k = i * 6, len = f.kind === 'storm' ? .5 : .38; f.pos[k] = x; f.pos[k + 1] = y; f.pos[k + 2] = z; f.pos[k + 3] = x - slant * len; f.pos[k + 4] = y + len; f.pos[k + 5] = z; }
      }
      f.obj.geometry.attributes.position.needsUpdate = true;
    }
    if (this.wx && this.wx.bolt && !this.reduce) {
      if (!this.nextBolt) this.nextBolt = now + 4000 + Math.random() * 6000;
      if (now > this.nextBolt) { this.boltAt = now; this.nextBolt = now + 5000 + Math.random() * 9000; }
    }
  }

  // ---------- motion ----------
  dropIn() {
    if (this.reduce) return;
    const t = performance.now();
    this.boats.forEach((b, i) => { b.drop = t + i * 90; });
  }

  update(ns, info) {
    info = info || {};
    if (info.kind === 'restart') this.unwreck();
    const L = this.L, n = L.n, w = L.w, prev = this.s;
    for (let i = 0; i < n; i++) {
      const v = this.vis[i], b = this.boats[i];
      v.fx = v.x; v.fy = v.y; [v.tx, v.ty] = this.centre(ns, i); v.bx = 0; v.by = 0;
      if (info.kind === 'move') {
        if (prev[2 * n + i] === prev[2 * n + info.rep] && prev[i] === ns[i]) {
          const d = prev[n + i]; v.bx = E.DX[d] * info.sign; v.by = E.DY[d] * info.sign;
          this.ripple(v.tx + .5 + v.bx * .35, v.ty + .5 + v.by * .35);
        } else if (prev[i] !== ns[i]) {
          this.ripple(v.fx + .5, v.fy + .5);
          setTimeout(() => this.ripple(v.tx + .5, v.ty + .5), 200);
          b.row = performance.now(); b.rowSign = info.sign;
        }
      }
      const od = prev[n + i], nd = ns[n + i];
      if (od !== nd) { const dd = (nd - od + 4) % 4; b.ang -= (dd === 3 ? -1 : dd) * Math.PI / 2; }
    }
    this.s = ns;
    this.animate(info.kind === 'restart' ? 360 : info.kind === 'undo' ? 200 : 260);
    this.refresh(true);
  }
  bump(rep, sign) {
    const L = this.L, n = L.n, s = this.s;
    for (let i = 0; i < n; i++) {
      const v = this.vis[i];
      v.fx = v.x; v.fy = v.y; [v.tx, v.ty] = this.centre(s, i); v.bx = 0; v.by = 0;
      if (s[2 * n + i] === s[2 * n + rep]) { const d = s[n + i]; v.bx = E.DX[d] * sign; v.by = E.DY[d] * sign; this.ripple(v.tx + .5 + v.bx * .35, v.ty + .5 + v.by * .35); }
    }
    this.animate(240);
  }
  ripple(x, z) { const r = this.wu.uRip.value[this.ri++ % 8]; r.set(x, z, this.now()); }
  animate(dur) { this.ta = performance.now(); this.dur = this.reduce ? 0 : dur; }
  now() { return (performance.now() - this.t0) / 1000; }

  refresh(animated) {
    const L = this.L, n = L.n, s = this.s, open = E.gateOpen(L, s);
    for (const g of this.gates) g.open = open;
    const up = E.bridgeUp(L, s);
    const occ = new Set();
    for (let i = 0; i < n; i++) { if (!L.shark[i]) occ.add(s[i]); if (L.long[i]) occ.add(E.rear(L, s, i)); }
    this.sharkAim();
    for (const b of this.bridges) b.up = up || occ.has(b.p);
    for (const sw of this.switches) sw.on = occ.has(sw.p);
    for (let i = 0; i < n; i++) {
      const seated = s[i] === L.tgt[i];
      this.boats[i].seated = seated;
      if (this.berths[i]) this.berths[i].userData.filled = seated;
    }
    const want = new Set();
    for (const r of E.reps(L, s)) {
      const mem = []; for (let i = 0; i < n; i++) if (s[2 * n + i] === r) mem.push(i);
      if (mem.length < 2) continue;
      const key = mem.join(',');
      if (!this.treeCache.has(key)) {
        const pos = i => [s[i] % L.w, (s[i] / L.w) | 0], edges = [], inT = new Set([mem[0]]);
        while (inT.size < mem.length) {
          let best = null, bd = Infinity;
          for (const a of inT) for (const b of mem) { if (inT.has(b)) continue; const [ax, ay] = pos(a), [bx, by] = pos(b), d = Math.hypot(ax - bx, ay - by); if (d < bd) { bd = d; best = [a, b]; } }
          inT.add(best[1]); edges.push(Math.min(...best) + '-' + Math.max(...best));
        }
        this.treeCache.set(key, edges);
      }
      for (const e of this.treeCache.get(key)) want.add(e);
    }
    for (const [key, rope] of this.ropes) {
      if (want.has(key)) continue;
      this.ropes.delete(key);
      if (animated && !this.reduce) rope.snap = performance.now(); else { this.level.remove(rope.mesh); rope.mesh.geometry.dispose(); }
      if (rope.snap) (this.snapped = this.snapped || []).push(rope);
    }
    for (const key of want) {
      if (this.ropes.has(key)) continue;
      const map = this.tex.rope.clone(); map.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({ map, roughness: .9, transparent: true }); mat.userData.own = true;
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.castShadow = true;
      this.level.add(mesh); this.ropes.set(key, { mesh, mat, key: '' });
    }
    this.levelRefresh(animated);
  }

  setSelected(label, also) { // also: one more boat to ring (the tugboat's chosen barge)
    const n = this.L.n;
    for (let i = 0; i < n; i++) this.boats[i].sel = (label >= 0 && this.s[2 * n + i] === label) || i === also;
    this.aim();
  }
  // magnetic waves run from each chosen boat to the buoy that would pull it, so the move can be foreseen
  aim() {
    const L = this.L, w = L.w, g = this.lv.grid;
    let k = 0;
    if (L.hasBuoy) for (let i = 0; i < L.n; i++) {
      if (!this.boats[i].sel) continue;
      const d = E.pull(L, this.s, i);
      if (d < 0) continue;
      // from the half of the boat that sees the buoy
      const back = E.rear(L, this.s, i);
      let from = null, len = 0;
      for (const p of back < 0 ? [this.s[i]] : [this.s[i], back]) {
        let x = p % w + E.DX[d], y = ((p / w) | 0) + E.DY[d], m = 1;
        while (x >= 0 && y >= 0 && x < w && y < L.h && g[y][x] !== 'O' && g[y][x] !== '#' && g[y][x] !== 'x') { x += E.DX[d]; y += E.DY[d]; m++; }
        if (x >= 0 && y >= 0 && x < w && y < L.h && g[y][x] === 'O' && (!from || m < len)) { from = [p % w + .5, ((p / w) | 0) + .5]; len = m; }
      }
      if (!from) continue;
      for (let q = 0; q < 3; q++) {
        let m = this.waves[k];
        if (!m) {
          const mat = new THREE.MeshBasicMaterial({ color: 0xf2a8ff, transparent: true, opacity: .95, depthWrite: false }); mat.userData.own = true;
          m = this.waves[k] = new THREE.Mesh(cached('wave', () => new THREE.RingGeometry(.19, .3, 16, 1, -Math.PI / 3, Math.PI * 2 / 3)), mat);
          m.rotation.x = -Math.PI / 2; m.renderOrder = 4; this.level.add(m);
        }
        m.rotation.z = Math.atan2(-E.DY[d], E.DX[d]);
        m.userData = { x: from[0], z: from[1], dx: E.DX[d], dz: E.DY[d], len, q };
        m.visible = true; k++;
      }
    }
    for (; k < this.waves.length; k++) this.waves[k].visible = false;
  }
  setHint(i) { this.boats.forEach((b, k) => { b.hint = k === i; }); }

  celebrate(onPiece, onTown) {
    return new Promise(resolve => {
      const L = this.L, order = [];
      for (let i = 0; i < L.n; i++) order.push(i);
      order.sort((a, b) => (this.vis[a].x + this.vis[a].y) - (this.vis[b].x + this.vis[b].y));
      this.setSelected(-1); this.setHint(-1);
      const gap = this.reduce ? 0 : 170;
      order.forEach((i, k) => setTimeout(() => { this.boats[i].cheer = performance.now(); if (onPiece) onPiece(k, i); }, 100 + k * gap));
      const end = 100 + order.length * gap;
      setTimeout(() => { this.solvedAt = performance.now(); this.sparkle(); if (onTown) onTown(); }, end + 120);
      setTimeout(resolve, end + (this.reduce ? 150 : 1300));
    });
  }
  // Fireworks over the basin: rockets climb from the quays and burst into coloured stars that fall
  // and fade. onBurst(k) is called at each burst (sound, buzz), onLaunch(k) at each launch.
  fireworks(n, onLaunch, onBurst) {
    if (this.reduce || !this.L) return;
    this.fw = this.fw || [];
    const lv = this.level;
    for (let k = 0; k < n; k++) setTimeout(() => { if (this.level === lv) this.launch(k, onLaunch, onBurst); }, k * 380 + Math.random() * 160);
  }
  launch(k, onLaunch, onBurst) {
    const { w, h } = this.L, side = k % 2;
    const from = new THREE.Vector3(side ? w + .4 : -.4, .5, h * (.25 + Math.random() * .5));
    const to = new THREE.Vector3(w * (.2 + Math.random() * .6), 3.2 + Math.random() * 1.2, h * (.15 + Math.random() * .5));
    const mat = new THREE.SpriteMaterial({ map: this.tex.glow, color: 0xfff0c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    mat.userData.own = true;
    const sp = new THREE.Sprite(mat); sp.scale.setScalar(.35); sp.position.copy(from); this.level.add(sp);
    this.fw.push({ kind: 'rocket', sp, from, to, t0: performance.now(), dur: 620, k, onBurst });
    if (onLaunch) onLaunch(k);
  }
  burst(p, k, color) {
    const COLS = [0xff5a3c, 0xffd24a, 0x5ad0ff, 0x7dff8a, 0xff8ad8, 0xffffff];
    const n = 120, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), sp = 1.7 + Math.random() * .6;
      vel[i * 3] = r * Math.cos(a) * sp; vel[i * 3 + 1] = u * sp; vel[i * 3 + 2] = r * Math.sin(a) * sp;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ map: this.tex.glow, color: color || COLS[(k + Math.floor(Math.random() * 6)) % COLS.length], size: color ? .5 : .7, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    mat.userData.own = true;
    const pts = new THREE.Points(geo, mat); this.level.add(pts);
    this.fw.push({ kind: 'burst', pts, vel, t0: performance.now(), dur: 1700 });
    this.flash = performance.now();
  }
  fireworksStep(now, dt) {
    if (!this.fw || !this.fw.length) return;
    this.fw = this.fw.filter(f => {
      const a = (now - f.t0) / f.dur;
      if (f.kind === 'rocket') {
        if (a >= 1) { this.level.remove(f.sp); this.burst(f.to, f.k); if (f.onBurst) f.onBurst(f.k); return false; }
        const e = 1 - Math.pow(1 - a, 2); f.sp.position.lerpVectors(f.from, f.to, e); f.sp.position.y += Math.sin(a * Math.PI) * .3;
        f.sp.material.opacity = .6 + .4 * Math.sin(now / 30); return true;
      }
      if (a >= 1) { this.level.remove(f.pts); f.pts.geometry.dispose(); return false; }
      const pa = f.pts.geometry.attributes.position, v = f.vel, drag = Math.pow(.2, dt);
      for (let i = 0; i < v.length; i += 3) { v[i] *= drag; v[i + 1] = v[i + 1] * drag - 2.2 * dt; v[i + 2] *= drag; pa.array[i] += v[i] * dt; pa.array[i + 1] += v[i + 1] * dt; pa.array[i + 2] += v[i + 2] * dt; }
      pa.needsUpdate = true;
      f.pts.material.opacity = a < .1 ? 1 : 1 - (a - .1) / .9; f.pts.material.size = .7 * (1 - a * .5);
      return true;
    });
  }
  clearCheer() { this.solvedAt = 0; this.boats && this.boats.forEach(b => { b.cheer = -1; }); if (this.gulls) this.gulls.forEach(g => { g.userData.fly = 0; }); }

  sparkle() {
    if (this.reduce) return;
    const { w, h } = this.L;
    this.sparks = [];
    for (let k = 0; k < 22; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.spark, color: 0xfff6d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.material.userData.own = true; sp.position.set(Math.random() * w, .1, Math.random() * h); sp.userData.t = performance.now() + Math.random() * 800;
      this.level.add(sp); this.sparks.push(sp);
    }
  }

  pick(e) {
    if (!this.L) return -1;
    const cr = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2((e.clientX - cr.left) / cr.width * 2 - 1, -((e.clientY - cr.top) / cr.height) * 2 + 1);
    this.raycaster.setFromCamera(p, this.camera);
    const hits = this.raycaster.intersectObjects(this.boats.filter(b => !b.ferry).map(b => b.root), true);
    if (hits.length) { let o = hits[0].object; while (o && !this.boats.some(b => b.root === o)) o = o.parent; const i = this.boats.findIndex(b => b.root === o); if (i >= 0) return i; }
    // otherwise the boat whose square was tapped (or the nearest within half a square)
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) return -1;
    let best = -1, bd = .75;
    this.vis.forEach((v, i) => {
      if (this.boats[i].ferry) return;
      const dir = this.s[this.L.n + i], halves = this.L.long[i] ? [-.5, .5] : [0];
      for (const k of halves) { const d = Math.hypot(hit.x - (v.x + .5 + E.DX[dir] * k), hit.z - (v.y + .5 + E.DY[dir] * k)); if (d < bd) { bd = d; best = i; } }
    });
    return best;
  }

  // ---------- every frame ----------
  loop() {
    requestAnimationFrame(this.loop);
    if (!this.L || !this.canvas.offsetParent) return;
    const now = performance.now(), t = this.now(), dt = Math.min(.1, (now - (this.lastNow || now)) / 1000);
    this.lastNow = now;
    this.f60 = dt * 60 || 1; // frames of a 60 Hz screen that this frame is worth
    this.wu.uTime.value = this.reduce ? 4 : t;
    // boats slide
    const k = this.dur ? Math.min(1, (now - this.ta) / this.dur) : 1, e = easeInOut(k), bmp = Math.sin(Math.PI * k) * .12;
    for (const v of this.vis) { v.x = v.fx + (v.tx - v.fx) * e + v.bx * bmp; v.y = v.fy + (v.ty - v.fy) * e + v.by * bmp; if (k >= 1) { v.bx = v.by = 0; v.x = v.tx; v.y = v.ty; } }
    this.levelStep(dt);
    this.place(now, t);
    // fittings
    for (const g of this.gates) { g.k = lerp(g.k, g.open ? 1 : 0, this.ease(.18)); g.bar.position.y = -g.k * .5; g.lamp.color.set(g.open ? 0x56e08a : 0xff5a3c); g.lamp.emissive.copy(g.lamp.color); }
    for (const s of this.switches) { s.k = lerp(s.k, s.on ? 1 : 0, this.ease(.25)); s.plate.position.y = .08 - s.k * .035; s.ic.position.y = .115 - s.k * .035; s.mat.emissiveIntensity = s.k * .55; }
    for (const p of this.pads) if (p.spin && !this.reduce) p.ic.rotation.z = -t * 1.1;
    if (this.marks) for (const a of this.marks.children) a.scale.setScalar(a.userData.size * (1 + (this.reduce ? 0 : .09 * Math.sin(t * 5))));
    this.berths.forEach((m, i) => {
      if (!m) return;
      m.material.opacity = m.userData.filled ? 1 : .9 + .1 * Math.sin(t * 2.6);
      if (m.userData.through) m.material.depthTest = !!m.userData.filled;
      // the berths of the chosen boats breathe, so it is plain where they belong
      if (!this.L.long[i]) m.scale.setScalar(this.boats[i].sel && !m.userData.filled ? .96 + .09 * Math.sin(t * 5) : .9);
    });
    for (const c of this.currents) if (!this.reduce) c.tex.offset.y = -(t * .9) % 1;
    for (const b of this.bridges) { b.k = lerp(b.k, b.up ? 1 : 0, this.ease(.16)); b.hinge.rotation.z = b.k * 1.35; b.lamp.color.set(b.up ? 0x56e08a : 0xff5a3c); b.lamp.emissive.copy(b.lamp.color); }
    // the solved moment: windows, lamps, beam, gulls, sparkles
    const sol = this.solvedAt ? (now - this.solvedAt) / 1000 : -1;
    const wx = this.wx || {}, winBase = wx.win || .35, lampBase = wx.lamp || .35;
    if (this.winMats) this.winMats.forEach((m, i) => { m.emissiveIntensity = sol < 0 ? winBase : lerp(winBase, 1.6, Math.min(1, Math.max(0, (sol - i * .15) / .4))); });
    if (this.lampSprites) this.lampSprites.forEach((sp, i) => { const a = sol < 0 ? 0 : Math.min(1, Math.max(0, (sol - i * .06) / .3)); sp.material.opacity = lampBase + (.95 - lampBase) * a; sp.scale.setScalar(.6 + .5 * a); });
    this.weatherStep(t, dt, now);
    if (this.beam) { this.beam.pivot.rotation.y = t * .6; this.beam.mat.opacity = sol < 0 ? 0 : .2 * Math.min(1, sol / .5); this.beam.pivot.visible = sol >= 0; }
    if (this.gulls) this.gulls.forEach((g, i) => {
      const [w1, w2] = g.userData.wings;
      if (sol > i * .25) {
        const f = sol - i * .25, k = this.f60; g.position.y += (.03 + f * .01) * k; g.position.x += (i ? -1 : 1) * .02 * k; g.position.z -= .03 * k;
        w1.rotation.z = Math.sin(now / 40) * .9; w2.rotation.z = -Math.sin(now / 40) * .9;
      } else { w1.rotation.z = .1; w2.rotation.z = -.1; g.rotation.x = Math.max(0, Math.sin(t * 1.3 + i * 2)) * .25; }
    });
    this.life(t, dt, sol);
    for (const b of this.buoys) { b.top.position.y = Math.sin(t * 1.5 + b.ph) * .025; b.ring.opacity = .35 + .25 * Math.sin(t * 3 + b.ph); b.ring.scale.setScalar(1 + .12 * ((t * .8 + b.ph) % 1)); }
    for (const m of this.waves) if (m.visible) {
      const u = m.userData, a = ((t * .9 + u.q / 3) % 1), at = .35 + a * (u.len - .65);
      m.position.set(u.x + u.dx * at, .16, u.z + u.dz * at); m.material.opacity = Math.min(1, 1.5 * Math.sin(a * Math.PI));
    }
    for (const m of this.mines) { m.ball.position.y = Math.sin(t * 1.7 + m.ph) * .03; const blink = Math.sin(t * 4 + m.ph) > .3 ? 1.6 : .25; m.lamp.emissiveIntensity = blink; m.ring.opacity = .3 + .25 * Math.sin(t * 3 + m.ph); }
    for (const b of this.boats) if (b.shark) { b.tail.rotation.y = Math.sin(t * 5 + b.phase) * .45; b.rot.position.x = Math.sin(t * 5 + b.phase + 1.2) * .02; }
    for (const m of this.warn) if (m.visible) { m.material.opacity = .55 + .35 * Math.sin(t * 5); m.scale.setScalar(1 + .08 * Math.sin(t * 5)); }
    // an explosion shakes the view for a moment
    const sh = this.shakeAt ? Math.max(0, 1 - (now - this.shakeAt - 120) / 420) : 0;
    const shake = sh > 0 && sh < 1 ? sh * 7 : 0;
    this.canvas.style.transform = shake ? `translate(${(Math.sin(now / 17) * shake).toFixed(1)}px, ${(Math.cos(now / 23) * shake).toFixed(1)}px)` : '';
    this.fireworksStep(now, dt);
    this.debrisStep(now, dt);
    // the light of a burst, and the camera leaning in a little at the solved moment
    const since = this.flash ? now - this.flash : 1e9, fl = since < 120 ? since / 120 : Math.max(0, 1 - (since - 120) / 450);
    const bolt = this.boltAt ? Math.max(0, 1 - (now - this.boltAt) / 260) : 0;
    this.hemi.intensity = (this.hemiBase || 1.6) + fl * .25 + bolt * bolt * 2.2;
    const zoom = sol >= 0 && sol < 2.4 && !this.reduce ? 1 + .055 * Math.sin(Math.min(1, sol / 2.4) * Math.PI) : 1;
    if (Math.abs(this.camera.zoom - zoom) > 1e-4) { this.camera.zoom = zoom; this.camera.updateProjectionMatrix(); }
    if (this.moored && !this.reduce) for (const m of this.moored) { m.position.y = Math.sin(t * 1.5 + m.userData.phase) * .015; m.rotation.z = Math.sin(t * 1.1 + m.userData.phase) * .035; }
    if (this.sparks) for (const sp of this.sparks) { const a = (now - sp.userData.t) / 900; sp.material.opacity = a < 0 || a > 1 ? 0 : Math.sin(a * Math.PI); sp.scale.setScalar(.12 + .25 * Math.sin(Math.max(0, Math.min(1, a)) * Math.PI)); sp.position.y = .1 + a * .3; }
    if (this.snapped) this.snapped = this.snapped.filter(r => { const a = (now - r.snap) / 450; r.mat.opacity = Math.max(0, 1 - a); if (a >= 1) { this.level.remove(r.mesh); r.mesh.geometry.dispose(); return false; } return true; });
    if (this.lost) return;
    this.renderer.render(this.scene, this.camera);
    // a slow phone: draw fewer pixels rather than stutter (checked over two seconds, only downwards)
    if (!this.fr || now - this.fr.last > 250) this.fr = { n: 0, t: now }; // after a pause (hidden, other screen) start counting again
    this.fr.last = now;
    if (++this.fr.n >= 120) {
      const ms = (now - this.fr.t) / this.fr.n;
      if (ms > 40 && this.dpr > 1) { /* below 25 fps; a battery saver's steady 30 fps does not count */ this.dpr = Math.max(1, this.dpr - .25); this.renderer.setPixelRatio(this.dpr); this.fit(); }
      this.fr = { n: 0, t: now, last: now };
    }
  }

  ease(k) { return 1 - Math.pow(1 - k, this.f60 || 1); }

  place(now = performance.now(), t = this.now()) {
    const bv = this.wu.uBoat.value;
    this.boats.forEach((b, i) => {
      const v = this.vis[i];
      b.root.position.set(v.x + .5, this.cellY(this.s[i]), v.y + .5);
      // turn smoothly towards the boat's heading
      b.rot.rotation.y = lerp(b.rot.rotation.y, b.ang, this.ease(.2));
      const ph = b.phase;
      let lift = 0, sc = 1;
      if (b.drop && now < b.drop + 800) { const a = Math.max(0, (now - b.drop) / 800); lift = -(1 - easeInOut(a)) * .5; sc = .7 + .3 * easeInOut(a); }
      if (b.cheer > 0 && now < b.cheer + 700) { const a = (now - b.cheer) / 700; lift += Math.sin(a * Math.PI) * .22; }
      b.bob.position.y = (this.reduce ? 0 : Math.sin(t * 1.8 + ph) * .012) + lift + (b.sel ? .03 : 0);
      b.bob.rotation.z = this.reduce ? 0 : Math.sin(t * 1.3 + ph) * .04;
      b.bob.rotation.x = this.reduce ? 0 : Math.sin(t * 1.1 + ph * 2) * .03;
      b.bob.scale.setScalar(sc);
      // oars: one stroke per move
      const ra = b.row > 0 ? (now - b.row) / 340 : 2;
      const sw = ra < 1 ? Math.sin(ra * Math.PI) * .75 : 0;
      for (const o of b.oars) o.rotation.y = o.userData.sx * sw;
      // flag ripples in the breeze
      if (b.fg) {
        const pa = b.fg.attributes.position, base = b.fbase;
        for (let k = 0; k < pa.count; k++) { const x = base[k * 3]; pa.array[k * 3 + 2] = Math.sin(x * 18 - t * 6 + ph) * .03 * (x / .36); }
        pa.needsUpdate = true;
      }
      // lantern, glow, selection ring
      const ch = b.cheer > 0 ? Math.max(0, 1 - (now - b.cheer) / 900) : 0;
      b.lampMat.emissiveIntensity = (b.seated ? 1.6 : 0) + ch * 2;
      b.glow.material.opacity = (b.seated ? .7 : 0) + ch * .6; b.glow.scale.setScalar(.7 + ch * .6);
      b.haloMat.color.set(b.hint ? 0xffb347 : 0xfff3b0);
      b.haloMat.opacity = b.hint ? .55 + .45 * Math.sin(t * 6) : b.sel ? .75 + .2 * Math.sin(t * 4) : 0;
      bv[i] = bv[i] || new THREE.Vector3(); bv[i].set(v.x + .5, v.y + .5, 1);
    });
    for (let i = this.boats.length; i < 6; i++) bv[i].set(0, 0, 0);
    // ropes: a sagging tube between tied boats, rebuilt only when a boat moved
    for (const [key, rope] of this.ropes) {
      const [i, j] = key.split('-').map(Number), a = this.boats[i].root.position, b = this.boats[j].root.position;
      const sig = `${a.x.toFixed(3)},${a.y.toFixed(3)},${a.z.toFixed(3)},${b.x.toFixed(3)},${b.y.toFixed(3)},${b.z.toFixed(3)}`;
      if (rope.key === sig) continue;
      rope.key = sig;
      const len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(.5);
      mid.y = Math.max(.02, .13 - len * .05) + (a.y + b.y) / 2;
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a.x, a.y + .13, a.z), mid, new THREE.Vector3(b.x, b.y + .13, b.z));
      rope.mesh.geometry.dispose();
      rope.mesh.geometry = new THREE.TubeGeometry(curve, Math.max(8, Math.round(len * 8)), .028, 6, false);
      rope.mat.map.repeat.set(len * 6, 1);
    }
  }
}

window.CSBoard3D = Board3D;

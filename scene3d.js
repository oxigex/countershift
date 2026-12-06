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
  TEX.plaster = canvasTex(256, (g, w) => {
    g.fillStyle = '#f7f4ee'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${R() < .5 ? '120,100,80' : '255,255,255'},${.03 + R() * .05})`; const s = 3 + R() * 10; g.fillRect(R() * w, R() * w, s, s); }
  });
  TEX.rope = canvasTex(64, (g, w) => { for (let i = -w; i < w * 2; i += 10) { g.fillStyle = '#f0d9a2'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 6, 0); g.lineTo(i + 6 - w, w); g.lineTo(i - w, w); g.fill(); g.fillStyle = '#b08850'; g.beginPath(); g.moveTo(i + 6, 0); g.lineTo(i + 10, 0); g.lineTo(i + 10 - w, w); g.lineTo(i + 6 - w, w); g.fill(); } });
  TEX.awning = canvasTex(128, (g, w) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f7f1e6' : '#d6453a'; g.fillRect(i * w / 8, 0, w / 8, w); } });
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
    g.fillStyle = b.col; g.globalAlpha = .38; rrect(g, 10, 10, w - 20, w - 20, 22); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = b.col; g.lineWidth = 12; rrect(g, 10, 10, w - 20, w - 20, 22); g.stroke();
    g.setLineDash([16, 10]); g.strokeStyle = '#ffffff'; g.lineWidth = 6; rrect(g, 10, 10, w - 20, w - 20, 22); g.stroke(); g.setLineDash([]);
    g.save(); g.translate(w / 2, w / 2); g.scale(.5, .5); g.translate(-50, -50); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill(new Path2D(SYM[b.shape])); g.restore();
  }, { repeat: false }));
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

// static parts are gathered per material and merged into one mesh each
class Batch {
  constructor() { this.parts = new Map(); }
  add(mat, geo, pos, rot, scale, color) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))), new THREE.Vector3(...(scale || [1, 1, 1])));
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push({ geo, m, c: color ? col(color) : new THREE.Color(1, 1, 1) });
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
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, .1, 200);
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
        if (Math.abs(dot) < .35) { this.opts.onTap(i); return; } // across the boat: just pick it
        this.opts.onSwipe(i, dot > 0 ? 1 : -1);
      });
      area.addEventListener('pointercancel', () => { start = null; });
    }
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  makeMaterials() {
    const T = this.tex, std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: .85, metalness: 0 }, o));
    const m = {
      stone: std({ vertexColors: true, map: T.stone }), cobble: std({ vertexColors: true, map: T.cobble }),
      wood: std({ vertexColors: true, map: T.wood, roughness: .8 }), crate: std({ vertexColors: true, map: T.crate }),
      roof: std({ vertexColors: true, map: T.roof, roughness: .75 }), wall: std({ vertexColors: true, map: T.plaster }),
      paint: std({ vertexColors: true, roughness: .55 }), plant: std({ vertexColors: true, roughness: .9 }),
      metal: std({ vertexColors: true, roughness: .45, metalness: .3 }), awning: std({ vertexColors: true, map: T.awning, side: THREE.DoubleSide }),
      stripes: std({ vertexColors: true, map: T.stripes }),
      woodPlain: std({ map: T.wood, color: 0xb07a48, roughness: .8 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x5a4a3a, emissive: 0xffb357, emissiveIntensity: .35, roughness: .3 }),
      lampGlass: new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffc870, emissiveIntensity: .6, roughness: .3 }),
    };
    m.glass.userData.noShadow = true; m.lampGlass.userData.noShadow = true;
    return m;
  }

  setPalette(k) { this.pal = PALETTES[k % PALETTES.length]; }

  // ---------- building a level ----------
  setLevel(lv, L, s) {
    this.lv = lv; this.L = L; this.s = s;
    this.clear();
    const P = this.pal, { w, h, n } = L;
    this.level = new THREE.Group(); this.scene.add(this.level);
    this.scene.fog.color.set(P.fog); this.scene.background = new THREE.Color(P.fog);
    this.hemi.color.set(P.sky); this.hemi.groundColor.set(P.ground); this.sun.color.set(P.sun);
    const cx = w / 2, cz = h / 2, span = Math.max(w, h) + 8;
    this.sun.position.set(cx - 6, 10, cz - 7); this.sun.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera; sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 40; sc.updateProjectionMatrix();
    this.water.position.set(cx, 0, cz);
    const wu = this.wu;
    wu.uBasin.value.set(0, 0, w, h); wu.uQuay.value.set(-.45, -.45, w + .9, h + .9); wu.uLand.value.set(-1.3, -1.3, w + 2.6, h + 2.6);
    wu.uWater.value.set(P.water); wu.uDeep.value.set(P.deep); wu.uSlab.value.set(P.slab); wu.uSky.value.set(P.sky);
    wu.uGrid.value.set(w, h);
    const mask = new Uint8Array(w * h * 4);
    lv.grid.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') mask.fill(255, (y * w + x) * 4, (y * w + x) * 4 + 4); }));
    this.maskTex = new THREE.DataTexture(mask, w, h, THREE.RGBAFormat); this.maskTex.magFilter = THREE.LinearFilter; this.maskTex.minFilter = THREE.LinearFilter; this.maskTex.needsUpdate = true;
    wu.uWalls.value = this.maskTex;
    for (const r of wu.uRip.value) r.z = -1;

    const rnd = rng(lv.id * 9973 + 17);
    this.buildTown(rnd);
    this.buildPieces(rnd);
    this.refresh(false);
    this.place();
    this.fit();
  }

  clear() {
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
    const pick = a => a[Math.floor(rnd() * a.length)];
    const shade = (hex, k) => '#' + col(hex).offsetHSL(0, 0, k).getHexString();
    const land = .5, quay = .38, pier = .28;
    this.windowGroups = []; this.lamps = []; this.perches = [];
    const wins = [];
    // land banks around the canal
    const bank = (x0, z0, x1, z1) => B.add(M.cobble, BOX(), [(x0 + x1) / 2, land / 2 - .6, (z0 + z1) / 2], null, [x1 - x0, land + 1.2, z1 - z0], P.land);
    bank(-40, -40, w + 40, -1.3); bank(-40, h + 1.3, w + 40, h + 40); bank(-40, -1.3, -1.3, h + 1.3); bank(w + 1.3, -1.3, w + 40, h + 1.3);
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
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (grid[y][x] !== '#') continue;
      const px = x + .5, pz = y + .5;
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
    // houses: rows on the far bank, stacks on the sides, low things on the near bank
    const house = (x, z, hw, hd, face, rot) => {
      const g = new THREE.Group(); g.position.set(x, land, z); g.rotation.y = rot;
      const wall = pick(P.walls), roof = pick(P.roofs), shut = pick(P.shutters), hh = .75 + rnd() * .75, rh = .35 + rnd() * .2;
      const lb = new Batch();
      lb.add(M.wall, BOX(), [0, hh / 2, 0], null, [hw, hh, hd], wall);
      lb.add(M.stone, BOX(), [0, .06, 0], null, [hw + .02, .12, hd + .02], shade(P.stone, -.08));
      // gable roof along x
      const tri = cached('gable', () => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(0, 1); s.closePath(); const gg = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); gg.translate(0, 0, -.5); return gg; });
      lb.add(M.wall, tri, [0, hh, 0], [0, Math.PI / 2, 0], [hd, rh, hw], wall);
      const slope = Math.atan2(rh, hd / 2), len = Math.hypot(rh, hd / 2) + .08;
      lb.add(M.roof, BOX(), [0, hh + rh / 2, -hd / 4], [slope, 0, 0], [hw + .12, .05, len], roof);
      lb.add(M.roof, BOX(), [0, hh + rh / 2, hd / 4], [-slope, 0, 0], [hw + .12, .05, len], roof);
      lb.add(M.roof, CYL(8), [0, hh + rh + .01, 0], [0, 0, Math.PI / 2], [.07, hw + .14, .07], shade(roof, -.1));
      if (rnd() < .5) lb.add(M.stone, BOX(), [hw * (rnd() - .5) * .6, hh + rh * .8, -hd * .15], null, [.12, .32, .12], shade(wall, -.15));
      // front: windows (lit at dusk), shutters, flower boxes, a door, sometimes an awning
      const nw = Math.max(1, Math.round(hw / .42)), floors = hh > 1.1 ? 2 : 1, door = Math.floor(rnd() * nw);
      const fz = hd / 2 + .005;
      for (let f = 0; f < floors; f++) for (let k = 0; k < nw; k++) {
        const wx = -hw / 2 + (k + .5) * hw / nw, wy = f === 0 ? .42 : .42 + (hh - .5) * .62;
        if (f === 0 && k === door) {
          lb.add(M.wood, BOX(), [wx, .26, fz], null, [.2, .4, .04], '#7a4a28');
          if (rnd() < .5) lb.add(M.awning, BOX(), [wx, .55, fz + .1], [.5, 0, 0], [.42, .02, .26], '#ffffff');
          continue;
        }
        lb.add(M.wood, BOX(), [wx, wy, fz], null, [.2, .25, .03], '#6b4424');
        wins.push({ g, pos: [wx, wy, fz + .016], d: 0 });
        lb.add(M.paint, BOX(), [wx - .15, wy, fz], null, [.08, .25, .025], shut);
        lb.add(M.paint, BOX(), [wx + .15, wy, fz], null, [.08, .25, .025], shut);
        if (rnd() < .65) { lb.add(M.wood, BOX(), [wx, wy - .16, fz + .04], null, [.24, .06, .08], '#7a4a28'); this.flowers(lb, wx, wy - .12, fz + .05, .2, rnd); }
      }
      lb.build(g);
      return g;
    };
    const town = new THREE.Group(); this.level.add(town);
    this.houses = [];
    // A real waterfront: a wide promenade along the canal, houses set back behind it with alleys
    // between them, and life on the quay: benches, a cafe, nets, barrels, trees, lamp posts.
    const gap = () => (rnd() < .45 ? .45 + rnd() * .7 : .06);
    for (let row = 0; row < 4; row++) {
      let x = -9 - rnd() * 2; const z0 = -2.95 - row * 1.7;
      while (x < w + 9) { const hw = .95 + rnd() * .75, hd = 1.05 + rnd() * .25; const g = house(x + hw / 2, z0 - hd / 2 - (rnd() < .3 ? .2 : 0), hw, hd, 1, 0); town.add(g); this.houses.push(g); x += hw + gap(); }
    }
    for (const side of [0, 1]) {
      for (let col = 0; col < 3; col++) {
        let z = -2.6; const off = 2.75 + col * 1.6;
        while (z < h + 5) { const hw = .95 + rnd() * .6, hd = 1.05 + rnd() * .2; const x = side ? w + off + hd / 2 : -off - hd / 2; const g = house(x, z + hw / 2, hw, hd, 1, side ? Math.PI / 2 : -Math.PI / 2); town.add(g); this.houses.push(g); z += hw + gap(); }
      }
    }
    for (let row = 0; row < 3; row++) {
      let x = -9 - rnd() * 2; const z0 = h + 3.0 + row * 1.7;
      while (x < w + 9) { const hw = .95 + rnd() * .75, hd = 1.05 + rnd() * .2; const g = house(x + hw / 2, z0 + hd / 2, hw, hd, 1, 0); town.add(g); this.houses.push(g); x += hw + gap(); }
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
      for (let k = 0; k < 3; k++) { const a = k * 2.1 + rnd(); B.add(M.wood, BOX(), [x + Math.cos(a) * .22, land + .08, z + Math.sin(a) * .22], [0, a, 0], [.1, .16, .1], '#8a5a34'); }
    };
    const nets = (x, z) => {
      B.add(M.plant, SPH(), [x, land + .05, z], null, [.5, .12, .36], '#2f5d4f');
      for (let k = 0; k < 4; k++) B.add(M.paint, SPH(), [x + (rnd() - .5) * .4, land + .1, z + (rnd() - .5) * .25], null, [.06, .06, .06], '#f08a2c');
    };
    const barrels = (x, z) => { for (let k = 0; k < 3; k++) { const bx = x + (k - 1) * .2, bz = z + (k % 2) * .12; B.add(M.wood, CYL(12), [bx, land + .12, bz], null, [.18, .24, .18], '#a0683a'); B.add(M.metal, CYL(12), [bx, land + .2, bz], null, [.19, .02, .19], '#3a2a1c'); } };
    const crates = (x, z) => { B.add(M.crate, BOX(), [x, land + .13, z], [0, rnd() * .4, 0], [.28, .26, .28], '#ffffff'); if (rnd() < .6) B.add(M.crate, BOX(), [x + .05, land + .38, z - .02], [0, rnd() * .6, 0], [.22, .22, .22], '#ffffff'); };
    const planterTree = (x, z) => { B.add(M.stone, CYL(12), [x, land + .08, z], null, [.34, .16, .34], shade(P.stone, -.05)); this.tree(B, x, land + .14, z, .55 + rnd() * .2, rnd); };
    const curbPost = (x, z) => { B.add(M.wood, CYL(10), [x, land + .1, z], null, [.1, .2, .1], '#5a3a22'); B.add(M.paint, cached('coil', () => new THREE.TorusGeometry(.1, .025, 6, 14)), [x, land + .03, z], [Math.PI / 2, 0, 0], [.8, .8, .8], '#d8bf8a'); };
    // the far promenade (between the canal and the houses)
    for (let x = -7; x < w + 7; x += 1.1 + rnd() * .4) if (!nearLighthouse(x, -1.5)) curbPost(x, -1.48);
    for (let x = -7; x < w + 7; x += 2.4) if (!nearLighthouse(x, -2.6)) { lampPostLand(x, -2.62); }
    for (let x = -6.5; x < w + 6.5; x += 1.2 + rnd() * .9) {
      const z = -1.9 - rnd() * .5, r = rnd();
      if (nearLighthouse(x, z)) continue;
      if (r < .2) bench(x, -1.78, 0); else if (r < .38) cafe(x, -2.2); else if (r < .52) nets(x, z);
      else if (r < .66) barrels(x, z); else if (r < .8) crates(x, z); else planterTree(x, -2.3);
    }
    // the side promenades
    for (const side of [0, 1]) {
      const xc = side ? w + 1.48 : -1.48, xm = side ? w + 1.95 : -1.95;
      for (let z = -.6; z < h + 1; z += 1.2 + rnd() * .5) if (!nearLighthouse(xc, z)) curbPost(xc, z);
      for (let z = 0; z < h + 1; z += 1.1 + rnd() * .9) {
        const r = rnd(); if (nearLighthouse(xm, z)) continue;
        if (r < .25) bench(xm - (side ? -.1 : .1), z, side ? -Math.PI / 2 : Math.PI / 2); else if (r < .45) barrels(xm, z); else if (r < .65) crates(xm, z); else if (r < .8) nets(xm, z); else planterTree(xm + (side ? .2 : -.2), z);
      }
    }
    // the near bank: low things only, so nothing hides the basin
    for (let x = -6; x < w + 6; x += .9 + rnd() * .8) {
      const z = h + 1.75 + rnd() * .4, r = rnd();
      if (r < .3) this.tree(B, x, land, z + .3, .5 + rnd() * .2, rnd);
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
    B.build(this.level);
    // windows: lit softly now, brighter when the puzzle is solved; grouped so they light up in a sweep
    const groups = 6, cx = w / 2, cz = h / 2;
    const wb = Array.from({ length: groups }, () => new Batch());
    const winMats = Array.from({ length: groups }, () => { const m = this.mats.glass.clone(); m.userData.own = true; m.userData.noShadow = true; return m; });
    const v = new THREE.Vector3();
    for (const wn of wins) {
      wn.g.updateMatrixWorld(true);
      v.set(...wn.pos).applyMatrix4(wn.g.matrixWorld);
      const d = Math.min(groups - 1, Math.floor(Math.hypot(v.x - cx, v.z - cz) / 2.2));
      wb[d].add(winMats[d], BOX(), [v.x, v.y, v.z], [0, wn.g.rotation.y, 0], [.15, .2, .012]);
    }
    wb.forEach(b => b.build(this.level, false));
    this.winMats = winMats;
    // glow sprites on lamps and gulls on bollards
    this.lampSprites = this.lamps.map(([x, y, z]) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: 0xffd58a, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.material.userData.own = true; sp.position.set(x, y, z); sp.scale.set(.6, .6, .6); this.level.add(sp); return sp;
    });
    this.gulls = this.perches.map(([x, y, z], k) => { const g = this.gull(); g.position.set(x, y, z); g.rotation.y = k ? .6 : -2.4; this.level.add(g); return g; });
  }

  flowers(B, x, y, z, s, rnd) {
    const M = this.mats, c = ['#b46ad8', '#e86a9a', '#f2c94c', '#ef7b5a', '#f4f0f8'][Math.floor(rnd() * 5)];
    for (let i = 0; i < 5; i++) B.add(M.plant, SPH(), [x + (rnd() - .5) * s * .6, y + rnd() * s * .2, z + (rnd() - .5) * s * .5], null, [s * .4, s * .3, s * .4], ['#3f7d34', '#4f9440', '#5aa64a'][i % 3]);
    for (let i = 0; i < 6; i++) B.add(M.plant, SPH(), [x + (rnd() - .5) * s * .7, y + s * .12 + rnd() * s * .2, z + (rnd() - .5) * s * .6], null, [s * .18, s * .18, s * .18], c);
  }
  tree(B, x, y, z, s, rnd) {
    const M = this.mats;
    B.add(M.wood, CYL(8), [x, y + s * .35, z], null, [s * .14, s * .7, s * .14], '#6a4326');
    const base = ['#4f8a3e', '#5d9643', '#47804a', '#6b963c'][Math.floor(rnd() * 4)];
    for (let k = 0; k < 5; k++) B.add(M.plant, SPH(), [x + (rnd() - .5) * s * .6, y + s * (.8 + rnd() * .35), z + (rnd() - .5) * s * .6], [rnd(), rnd(), 0], [s * .7, s * .6, s * .7], col(base).offsetHSL(0, 0, (rnd() - .5) * .08).getStyle());
  }
  fishingBoat(x, z, ry, rnd) {
    if (!GEO.has('hull')) { const b = this.boat(0); b.root.traverse(o => { if (o.material && o.material.userData && o.material.userData.own) o.material.dispose(); }); }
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

  buildPieces() {
    const L = this.L, lv = this.lv, { w, n } = L, M = this.mats, T = this.tex;
    this.gates = []; this.switches = []; this.pads = []; this.berths = []; this.boats = []; this.vis = []; this.ropes = new Map(); this.treeCache = new Map();
    this.currents = []; this.bridges = []; this.routes = [];
    const blocked = (x, y) => x < 0 || y < 0 || x >= L.w || y >= L.h || lv.grid[y][x] === '#';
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
        this.level.add(g); this.bridges.push({ g, hinge, lamp: lampMat, k: 1 });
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
      if (b.f) { this.berths.push(null); return; }
      const m = iconPlane(T.berth[i % 6], .9); m.position.set(b.tx + .5, .03, b.ty + .5); m.renderOrder = 2;
      this.level.add(m); this.berths.push(m);
    });
    // boats
    for (let i = 0; i < n; i++) {
      const bt = lv.blocks[i].f ? this.ferry(i) : this.boat(i);
      const ang = this.s[n + i];
      bt.rot.rotation.y = -ang * Math.PI / 2; bt.ang = -ang * Math.PI / 2;
      this.level.add(bt.root); this.boats.push(bt);
      if (bt.ferry) this.ferryRoute(i);
      const x = this.s[i] % w, y = (this.s[i] / w) | 0;
      this.vis.push({ x, y, fx: x, fy: y, tx: x, ty: y, bx: 0, by: 0 });
    }
  }

  // A ferry: bigger, white, a wheelhouse and a funnel; it is not the player's, so no flag and no oars.
  ferry(i) {
    if (!GEO.has('hull')) { const b = this.boat(0); b.root.traverse(o => { if (o.material && o.material.userData && o.material.userData.own) o.material.dispose(); }); }
    const H = GEO.get('hull'), M = this.mats;
    const root = new THREE.Group(), bob = new THREE.Group(), rot = new THREE.Group();
    root.add(bob); bob.add(rot); root.scale.setScalar(1.3);
    const own = o => { o.userData.own = true; return o; };
    const paint = own(new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: .45 }));
    const band = own(new THREE.MeshStandardMaterial({ color: 0x1f4f8f, roughness: .45 }));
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
    return { root, bob, rot, oars: [], flag: null, fg: null, lampMat, glow, haloMat, phase: i * 1.37, row: -1, cheer: -1, seated: false, sel: false, hint: false, ferry: true };
  }

  // the line a ferry runs on: every open cell straight ahead and behind it, as faint dots on the water
  ferryRoute(i) {
    const L = this.L, w = L.w, h = L.h, g = this.lv.grid, d = this.s[L.n + i], x0 = this.s[i] % w, y0 = (this.s[i] / w) | 0;
    const ok = (x, y) => x >= 0 && y >= 0 && x < w && y < h && g[y][x] !== '#';
    const cells = [[x0, y0]];
    for (const sg of [1, -1]) { let x = x0 + E.DX[d] * sg, y = y0 + E.DY[d] * sg; while (ok(x, y)) { cells.push([x, y]); x += E.DX[d] * sg; y += E.DY[d] * sg; } }
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .45, depthWrite: false }); mat.userData.own = true;
    for (const [x, y] of cells) {
      const dot = new THREE.Mesh(cached('dot', () => new THREE.CircleGeometry(.06, 12)), mat);
      dot.rotation.x = -Math.PI / 2; dot.position.set(x + .5, .022, y + .5); dot.renderOrder = 1; this.level.add(dot);
    }
  }

  boat(i) {
    const b = BOATS[i % 6], M = this.mats, T = this.tex;
    const root = new THREE.Group(), bob = new THREE.Group(), rot = new THREE.Group();
    root.add(bob); bob.add(rot); root.scale.setScalar(1.14);
    const hullShape = (sx, sy) => {
      const s = new THREE.Shape(), L2 = .39 * sy, W2 = .23 * sx;
      s.moveTo(0, L2); s.bezierCurveTo(W2 * .78, L2 * .72, W2, L2 * .3, W2, -L2 * .1); s.lineTo(W2, -L2 * .62);
      s.quadraticCurveTo(W2, -L2, 0, -L2); s.quadraticCurveTo(-W2, -L2, -W2, -L2 * .62); s.lineTo(-W2, -L2 * .1);
      s.bezierCurveTo(-W2, L2 * .3, -W2 * .78, L2 * .72, 0, L2);
      return s;
    };
    const geos = cached('hull', () => {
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
    const halo = new THREE.Mesh(cached('halo', () => new THREE.RingGeometry(.4, .47, 40)), haloMat); halo.rotation.x = -Math.PI / 2; halo.scale.set(.72, 1.05, 1); halo.position.y = .015;
    const haloW = new THREE.Group(); haloW.add(halo); rot.add(haloW); halo.renderOrder = 3;
    return { root, bob, rot, oars, flag, fg, fbase: fg.attributes.position.array.slice(), lampMat, glow, haloMat, phase: i * 1.37, row: -1, cheer: -1, seated: false, sel: false, hint: false };
  }

  // ---------- camera ----------
  layout() { this.fit(); }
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
    this.scene.fog.near = hi * .95; this.scene.fog.far = hi * 2.6;
    this.dist = hi;
  }

  // ---------- motion ----------
  dropIn() {
    if (this.reduce) return;
    const t = performance.now();
    this.boats.forEach((b, i) => { b.drop = t + i * 90; });
  }

  update(ns, info) {
    info = info || {};
    const L = this.L, n = L.n, w = L.w, prev = this.s;
    for (let i = 0; i < n; i++) {
      const v = this.vis[i], b = this.boats[i];
      v.fx = v.x; v.fy = v.y; v.tx = ns[i] % w; v.ty = (ns[i] / w) | 0; v.bx = 0; v.by = 0;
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
      v.fx = v.x; v.fy = v.y; v.tx = s[i] % L.w; v.ty = (s[i] / L.w) | 0; v.bx = 0; v.by = 0;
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
    for (const b of this.bridges) b.up = up;
    const occ = new Set(Array.from(s.subarray(0, n)));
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
  }

  setSelected(label) { const n = this.L.n; for (let i = 0; i < n; i++) this.boats[i].sel = label >= 0 && this.s[2 * n + i] === label; }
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
    this.vis.forEach((v, i) => { if (this.boats[i].ferry) return; const d = Math.hypot(hit.x - (v.x + .5), hit.z - (v.y + .5)); if (d < bd) { bd = d; best = i; } });
    return best;
  }

  // ---------- every frame ----------
  loop() {
    requestAnimationFrame(this.loop);
    if (!this.L || !this.canvas.offsetParent) return;
    const now = performance.now(), t = this.now();
    this.wu.uTime.value = this.reduce ? 4 : t;
    // boats slide
    const k = this.dur ? Math.min(1, (now - this.ta) / this.dur) : 1, e = easeInOut(k), bmp = Math.sin(Math.PI * k) * .12;
    for (const v of this.vis) { v.x = v.fx + (v.tx - v.fx) * e + v.bx * bmp; v.y = v.fy + (v.ty - v.fy) * e + v.by * bmp; if (k >= 1) { v.bx = v.by = 0; v.x = v.tx; v.y = v.ty; } }
    this.place(now, t);
    // fittings
    for (const g of this.gates) { g.k = lerp(g.k, g.open ? 1 : 0, .18); g.bar.position.y = -g.k * .5; g.lamp.color.set(g.open ? 0x56e08a : 0xff5a3c); g.lamp.emissive.copy(g.lamp.color); }
    for (const s of this.switches) { s.k = lerp(s.k, s.on ? 1 : 0, .25); s.plate.position.y = .08 - s.k * .035; s.ic.position.y = .115 - s.k * .035; s.mat.emissiveIntensity = s.k * .55; }
    for (const p of this.pads) if (p.spin && !this.reduce) p.ic.rotation.z = -t * 1.1;
    for (const m of this.berths) if (m) m.material.opacity = m.userData.filled ? 1 : .72 + .28 * Math.sin(t * 2.6);
    for (const c of this.currents) if (!this.reduce) c.tex.offset.y = -(t * .9) % 1;
    for (const b of this.bridges) { b.k = lerp(b.k, b.up ? 1 : 0, .16); b.hinge.rotation.z = b.k * 1.35; b.lamp.color.set(b.up ? 0x56e08a : 0xff5a3c); b.lamp.emissive.copy(b.lamp.color); }
    // the solved moment: windows, lamps, beam, gulls, sparkles
    const sol = this.solvedAt ? (now - this.solvedAt) / 1000 : -1;
    if (this.winMats) this.winMats.forEach((m, i) => { m.emissiveIntensity = sol < 0 ? .35 : lerp(.35, 1.6, Math.min(1, Math.max(0, (sol - i * .15) / .4))); });
    if (this.lampSprites) this.lampSprites.forEach((sp, i) => { const a = sol < 0 ? 0 : Math.min(1, Math.max(0, (sol - i * .06) / .3)); sp.material.opacity = .35 + .6 * a; sp.scale.setScalar(.6 + .5 * a); });
    if (this.beam) { this.beam.pivot.rotation.y = t * .6; this.beam.mat.opacity = sol < 0 ? .06 : .06 + .3 * Math.min(1, sol / .5); }
    if (this.gulls) this.gulls.forEach((g, i) => {
      const [w1, w2] = g.userData.wings;
      if (sol > i * .25) {
        const f = sol - i * .25; g.position.y += .03 + f * .01; g.position.x += (i ? -1 : 1) * .02; g.position.z -= .03;
        w1.rotation.z = Math.sin(now / 40) * .9; w2.rotation.z = -Math.sin(now / 40) * .9;
      } else { w1.rotation.z = .1; w2.rotation.z = -.1; g.rotation.x = Math.max(0, Math.sin(t * 1.3 + i * 2)) * .25; }
    });
    if (this.moored && !this.reduce) for (const m of this.moored) { m.position.y = Math.sin(t * 1.5 + m.userData.phase) * .015; m.rotation.z = Math.sin(t * 1.1 + m.userData.phase) * .035; }
    if (this.sparks) for (const sp of this.sparks) { const a = (now - sp.userData.t) / 900; sp.material.opacity = a < 0 || a > 1 ? 0 : Math.sin(a * Math.PI); sp.scale.setScalar(.12 + .25 * Math.sin(Math.max(0, Math.min(1, a)) * Math.PI)); sp.position.y = .1 + a * .3; }
    if (this.snapped) this.snapped = this.snapped.filter(r => { const a = (now - r.snap) / 450; r.mat.opacity = Math.max(0, 1 - a); if (a >= 1) { this.level.remove(r.mesh); r.mesh.geometry.dispose(); return false; } return true; });
    this.renderer.render(this.scene, this.camera);
  }

  place(now = performance.now(), t = this.now()) {
    const bv = this.wu.uBoat.value;
    this.boats.forEach((b, i) => {
      const v = this.vis[i];
      b.root.position.set(v.x + .5, 0, v.y + .5);
      // turn smoothly towards the boat's heading
      b.rot.rotation.y = lerp(b.rot.rotation.y, b.ang, .2);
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
      const sig = `${a.x.toFixed(3)},${a.z.toFixed(3)},${b.x.toFixed(3)},${b.z.toFixed(3)}`;
      if (rope.key === sig) continue;
      rope.key = sig;
      const len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(.5);
      mid.y = Math.max(.02, .13 - len * .05);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a.x, .13, a.z), mid, new THREE.Vector3(b.x, .13, b.z));
      rope.mesh.geometry.dispose();
      rope.mesh.geometry = new THREE.TubeGeometry(curve, Math.max(8, Math.round(len * 8)), .028, 6, false);
      rope.mat.map.repeat.set(len * 6, 1);
    }
  }
}

window.CSBoard3D = Board3D;

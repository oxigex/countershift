/* COUNTERSHIFT — live water. A WebGL fragment shader draws all water of a screen: a moving surface
 * (waves and noise), the stone slabs of the basin and the pebbles of the canal seen through it with
 * refraction and caustics, sun glints, foam along the quay, and rings pushed out by the boats.
 * The painted town (board.js) lies on top with transparent holes where the water is.
 * Without WebGL the canvas stays empty and the painted fallback colour shows. */
(function () {
  'use strict';

  const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FS = `
precision highp float;
uniform vec2 uRes; uniform float uScale, uTime, uCell;
uniform vec4 uBasin, uQuay;
uniform vec3 uWater, uDeep, uSlab, uSky;
uniform vec3 uRip[8];
uniform vec3 uBoat[6];
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y); }
// surface height at a point given in cell units
float height(vec2 q, vec2 px){
  float t = uTime, h = 0.;
  h += .45 * sin(dot(q, vec2(.9, .4)) * 2.3 + t * 1.15);
  h += .32 * sin(dot(q, vec2(-.5, .85)) * 3.1 + t * 1.45);
  h += .2 * sin(dot(q, vec2(.25, -1.)) * 4.6 - t * 1.9);
  h += .55 * noise(q * 1.8 + vec2(t * .28, -t * .2));
  h += .3 * noise(q * 4.2 - vec2(t * .35, t * .24));
  h *= .05;
  for (int i = 0; i < 8; i++) {
    vec3 r = uRip[i];
    if (r.z < 0.) continue;
    float age = t - r.z;
    if (age < 0. || age > 3.) continue;
    float d = length(px - r.xy) / uCell, front = age * 1.7;
    h += .16 * exp(-age * 1.25) * exp(-abs(d - front) * 3.5) * sin((d - front) * 15.);
  }
  for (int i = 0; i < 6; i++) {
    vec3 b = uBoat[i];
    if (b.z < .5) continue;
    float d = length(px - b.xy) / uCell;
    h += .022 * exp(-d * 2.2) * sin(d * 17. - t * 3.6);
  }
  return h;
}
float caustic(vec2 p, float t){
  vec2 i = floor(p), f = fract(p); float d1 = 8., d2 = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = hash2(i + g);
    o = .5 + .42 * sin(t * .8 + 6.2831 * o);
    vec2 r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return 1. - smoothstep(0., .22, sqrt(d2) - sqrt(d1));
}
float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float rectDist(vec2 p, vec4 r){ vec2 c = r.xy + r.zw * .5; return sdBox(p - c, r.zw * .5, 0.); }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  vec2 q = px / uCell;
  float e = .03;
  float h0 = height(q, px), hx = height(q + vec2(e, 0.), px + vec2(e * uCell, 0.)), hy = height(q + vec2(0., e), px + vec2(0., e * uCell));
  vec3 n = normalize(vec3(-(hx - h0) / e * 1.1, -(hy - h0) / e * 1.1, 1.));
  float inB = step(rectDist(px, uBasin), 0.);
  float depth = mix(.85, .32, inB);
  vec2 fp = px + n.xy * uCell * mix(.45, .11, inB);            // refracted floor point
  vec3 floorCol;
  if (inB > .5) {
    vec2 cp = (fp - uBasin.xy) / uCell, id = floor(cp), lq = fract(cp) - .5;
    float d = sdBox(lq, vec2(.44), .15);
    float var = hash(id) * .12 - .06 + (mod(id.x + id.y, 2.) < 1. ? .03 : -.03);
    vec3 slab = uSlab * (1. + var);
    slab += smoothstep(-.05, -.01, d) * smoothstep(.01, -.01, d) * .18 * step(lq.y, 0.); // worn top edge
    floorCol = mix(uSlab * .45, slab, smoothstep(.015, -.015, d));
  } else {
    vec2 sp = fp / uCell * 2.2; vec2 i = floor(sp), f = fract(sp); float m = 9.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 r = g + hash2(i + g) - f; m = min(m, dot(r, r)); }
    floorCol = uDeep * (.75 + .5 * smoothstep(.0, .5, m)) * (.85 + .3 * hash(floor(sp)));
  }
  float c = caustic(fp / uCell * 1.25 + vec2(0., uTime * .05), uTime) * caustic(fp / uCell * .9 - vec2(uTime * .04, 0.), uTime * .8 + 3.);
  floorCol += vec3(1., .97, .85) * pow(c, 2.2) * mix(.12, .3, inB);
  vec3 col = mix(floorCol, uWater, depth * .62);
  col = mix(col, uDeep, depth * depth * .35);
  // darker water hugging the walls
  float wallD = inB > .5 ? -rectDist(px, uBasin) / uCell : 9.;
  col *= .72 + .28 * smoothstep(0., .45, wallD);
  // sky reflection and sun glints
  vec3 L = normalize(vec3(-.45, -.6, .66));
  vec3 R = reflect(-L, n);
  float fres = pow(1. - n.z, 2.) * 6.;
  col += uSky * (.1 + fres);
  float spec = pow(max(R.z, 0.), 220.);
  col += vec3(1., .95, .8) * spec * 1.6;
  // foam where water meets stone
  float qd = abs(rectDist(px, uQuay)) / uCell;
  float edge = min(wallD, qd);
  float fn = noise(q * 7. + vec2(uTime * .6, -uTime * .4));
  float foam = smoothstep(.16, .0, edge - fn * .08) * (.45 + .55 * fn);
  col = mix(col, vec3(.95, .98, 1.), foam * .75);
  gl_FragColor = vec4(col, 1.);
}`;

  const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

  class Water {
    constructor(canvas) {
      this.cv = canvas;
      this.ok = false;
      this.rips = new Float32Array(24).fill(-1); this.ri = 0;
      this.boats = new Float32Array(18);
      this.reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      let gl = null;
      try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
      if (!gl) return;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      try {
        const p = gl.createProgram();
        gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        gl.useProgram(p);
        const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
        this.u = {};
        for (const k of ['uRes', 'uScale', 'uTime', 'uCell', 'uBasin', 'uQuay', 'uWater', 'uDeep', 'uSlab', 'uSky', 'uRip', 'uBoat']) this.u[k] = gl.getUniformLocation(p, k);
        this.gl = gl; this.ok = true;
      } catch (e) { console.warn('water shader', e); return; }
      this.t0 = performance.now();
      this.loop = this.loop.bind(this);
      this.raf = requestAnimationFrame(this.loop);
    }

    now() { return (performance.now() - this.t0) / 1000; }

    // geometry in CSS pixels of the canvas, colours from the chapter palette
    setScene(o) {
      if (!this.ok) return;
      const gl = this.gl, u = this.u, cv = this.cv;
      const r = cv.getBoundingClientRect();
      if (!r.width) return;
      // render below device resolution: water is soft anyway and phones stay cool
      this.scale = Math.min(1.25, (window.devicePixelRatio || 1) * 0.7);
      cv.width = Math.round(r.width * this.scale); cv.height = Math.round(r.height * this.scale);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(u.uRes, cv.width, cv.height);
      gl.uniform1f(u.uScale, this.scale);
      gl.uniform1f(u.uCell, o.cell);
      gl.uniform4f(u.uBasin, o.basin[0], o.basin[1], o.basin[2], o.basin[3]);
      gl.uniform4f(u.uQuay, o.quay[0], o.quay[1], o.quay[2], o.quay[3]);
      gl.uniform3fv(u.uWater, hex(o.pal.water)); gl.uniform3fv(u.uDeep, hex(o.pal.deep));
      gl.uniform3fv(u.uSlab, hex(o.pal.slab)); gl.uniform3fv(u.uSky, [0.16, 0.13, 0.1]);
      this.rips.fill(-1);
      this.ready = true;
      this.draw();
    }

    ripple(x, y) {
      const k = this.ri++ % 8;
      this.rips[k * 3] = x; this.rips[k * 3 + 1] = y; this.rips[k * 3 + 2] = this.now();
    }
    setBoats(list) {
      this.boats.fill(0);
      list.slice(0, 6).forEach((b, i) => { this.boats[i * 3] = b[0]; this.boats[i * 3 + 1] = b[1]; this.boats[i * 3 + 2] = 1; });
    }

    draw() {
      if (!this.ok || !this.ready) return;
      const gl = this.gl, u = this.u;
      gl.uniform1f(u.uTime, this.reduce ? 4 : this.now());
      gl.uniform3fv(u.uRip, this.rips);
      gl.uniform3fv(u.uBoat, this.boats);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    loop() {
      this.raf = requestAnimationFrame(this.loop);
      // draw only while this screen is on show; about 30 frames a second is plenty for water
      if (!this.cv.offsetParent && this.cv.clientWidth === 0) return;
      const t = performance.now();
      if (this.last && t - this.last < 31) return;
      this.last = t;
      if (!this.reduce || !this.drawn) { this.draw(); this.drawn = true; }
    }
  }

  window.CSWater = Water;
})();

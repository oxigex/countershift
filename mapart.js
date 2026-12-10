/* COUNTERSHIFT — map art. Every 50-level neighbourhood has its own look on the map: water and land
 * colours, the light of the hour (morning to night), its own kind of path, the little things on its
 * islands, and one big landmark that lights up when the neighbourhood's last level is solved.
 * Everything is drawn as SVG strings in map coordinates (y grows downwards). */
(function () {
  'use strict';

  const ROOFS = ['#d9643a', '#c85532', '#e48a4c', '#7d8f9c'];
  // sea, deep, sand, grass, mood, path [kind, main, detail], island props, roofs
  const T = (sea, deep, sand, grass, mood, path, props, roofs) => ({ sea, deep, sand, grass, mood, path, props, roofs: roofs || ROOFS });
  const THEMES = [
    T('#3aa7d4', '#2483b5', '#efd9a8', '#7cc35a', 'day', ['planks', '#b98552', '#7a4e28'], ['house', 'tree', 'house']),
    T('#45bfcf', '#2a95ad', '#f3e6c6', '#a7c86a', 'day', ['planks', '#d9b27a', '#a47a48'], ['salt', 'hut', 'salt']),
    T('#2f8fc8', '#1f6aa3', '#e8d2a0', '#6db152', 'day', ['planks', '#b07a48', '#6d4422'], ['net', 'house', 'barrel']),
    T('#3196b5', '#1f7090', '#e2c99a', '#6aa84e', 'day', ['planks', '#a8703f', '#653e1d'], ['boat', 'crate', 'house']),
    T('#2c8aa6', '#1b6680', '#e5cc9c', '#78a84a', 'gold', ['planks', '#b98552', '#7a4e28'], ['coil', 'barrel', 'house']),
    T('#2c86b9', '#1a5f92', '#d8c9a8', '#8aa65a', 'gold', ['stones', '#a9a39a', '#cfc9bd'], ['rock', 'lantern', 'house']),
    T('#4fb0b4', '#2d8a90', '#f1ece0', '#9cc06a', 'day', ['stones', '#d9d2c2', '#fffaf0'], ['lime', 'rock', 'hut'], ['#8fa0a8', '#c9b8a0', '#a9b6bc']),
    T('#3a9a8f', '#226f68', '#d9c79a', '#5aa048', 'day', ['stones', '#8f9a7a', '#b5c09a'], ['willow', 'reed', 'house']),
    T('#2b7fae', '#1b5a85', '#e3c497', '#79a04a', 'gold', ['planks', '#c7743d', '#7b3f1c'], ['tree', 'house', 'lantern']),
    T('#1f72c4', '#14509a', '#e6d8bc', '#6aa860', 'day', ['cobble', '#cfc4b0', '#b3a68e'], ['column', 'tree', 'house'], ['#3a6fb0', '#5a88c0', '#d9643a']),
    T('#5f8fa2', '#3f6c80', '#cfc6b2', '#7d9a78', 'fog', ['planks', '#9a9a92', '#6b6b66'], ['rock', 'lantern', 'hut']),
    T('#3c6fa0', '#264e7c', '#d9c3a0', '#6a8f58', 'dusk', ['cobble', '#b9a88e', '#9a8a72'], ['house', 'lantern', 'tree']),
    T('#3a7896', '#245670', '#d6bf98', '#6f9650', 'day', ['planks', '#8a5a34', '#553519'], ['crate', 'barrel', 'boat']),
    T('#3e9ac6', '#2672a0', '#ead7a6', '#94bf58', 'day', ['stones', '#c9b88f', '#e6d8b0'], ['mill', 'tree', 'house']),
    T('#2f9ca2', '#1c757c', '#e5cf9e', '#5fae4a', 'gold', ['stones', '#9fb07a', '#c4d39a'], ['fig', 'tree', 'house']),
    T('#2f6f8f', '#1d4f6b', '#c9bfae', '#6f8a62', 'dusk', ['cobble', '#8f8a82', '#6f6a63'], ['rock', 'lantern', 'rock'], ['#6f6a63', '#8a5a3a', '#7d8f9c']),
    T('#3aa4cc', '#2379a8', '#f2efe8', '#9cc27a', 'day', ['rope', '#c9a46a', '#8a6a3a'], ['gull', 'rock', 'hut']),
    T('#2c5f8f', '#1a416b', '#cdb894', '#5b7f52', 'dusk', ['cobble', '#a89a80', '#86795f'], ['house', 'crate', 'lantern']),
    T('#3a5c94', '#25406e', '#c8b393', '#587a54', 'night', ['planks', '#b07a58', '#6a3f2a'], ['cloth', 'house', 'lantern'], ['#b04a6a', '#5a6ab0', '#d98a3a']),
    T('#1d3566', '#111f42', '#a99a85', '#3f5e4a', 'night', ['stones', '#c9b88a', '#ffe7a0'], ['lantern', 'rock', 'house'], ['#3a4a6a', '#6a5a7a', '#4a5a7a']),
  ];
  const theme = c => THEMES[c % THEMES.length];
  const shadeHex = (h, k) => { const n = parseInt(h.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))); return `rgb(${c.join(',')})`; };
  const glowy = th => th.mood === 'dusk' || th.mood === 'night';

  const f = n => (+n).toFixed(1);
  const spin = (dur, rev) => `<animateTransform attributeName="transform" type="rotate" from="0" to="${rev ? -360 : 360}" dur="${dur}s" repeatCount="indefinite"/>`;
  const glow = (x, y, r) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#mglow)"/>`;
  const DEFS = '<defs><radialGradient id="mglow"><stop offset="0" stop-color="#ffe4a0" stop-opacity=".85"/><stop offset=".35" stop-color="#ffc860" stop-opacity=".35"/><stop offset="1" stop-color="#ffc860" stop-opacity="0"/></radialGradient>' +
    '<pattern id="mwave" width="96" height="64" patternUnits="userSpaceOnUse"><g fill="none" stroke="#fff" stroke-linecap="round" stroke-width="1.6"><path d="M6 12q5-4 10 0t10 0" opacity=".5"/><path d="M50 30q4-3 8 0t8 0" opacity=".35"/><path d="M20 50q5-4 10 0t10 0" opacity=".45"/><path d="M70 56q3-2.5 6 0" opacity=".3"/><path d="M80 10q3-2.5 6 0" opacity=".3"/></g></pattern></defs>';

  // ---------- small things on the islands ----------
  function prop(kind, x, y, s, r, th) {
    const lit = glowy(th), win = lit ? '#ffd36a' : '#ffc86a';
    switch (kind) {
      case 'house': {
        const w = s * .36, h = s * .3, roof = th.roofs[Math.floor(r() * th.roofs.length)];
        return `<ellipse cx="${f(x + w * .25)}" cy="${f(y + 1)}" rx="${f(w * .75)}" ry="${f(w * .2)}" fill="rgba(0,30,40,.18)"/><rect x="${f(x - w / 2)}" y="${f(y - h)}" width="${f(w)}" height="${f(h)}" fill="#f6e7cf" stroke="#d6c4a6"/>` +
          `<rect x="${f(x + w * .18)}" y="${f(y - h)}" width="${f(w * .32)}" height="${f(h)}" fill="rgba(120,90,60,.12)"/>` +
          `<path d="M${f(x - w * .62)} ${f(y - h)}L${f(x)} ${f(y - h - w * .45)}L${f(x + w * .62)} ${f(y - h)}z" fill="${roof}"/><path d="M${f(x)} ${f(y - h - w * .45)}L${f(x + w * .62)} ${f(y - h)}H${f(x)}z" fill="rgba(60,20,10,.18)"/>` +
          `<rect x="${f(x + w * .2)}" y="${f(y - h - w * .5)}" width="${f(w * .12)}" height="${f(w * .25)}" fill="#a8988a"/>` +
          `<rect x="${f(x - w * .12)}" y="${f(y - h * .6)}" width="${f(w * .24)}" height="${f(h * .3)}" fill="${win}"/>` + (lit ? glow(x, y - h * .45, s * .3) : '');
      }
      case 'hut': {
        const w = s * .3, h = s * .22;
        return `<rect x="${f(x - w / 2)}" y="${f(y - h)}" width="${f(w)}" height="${f(h)}" fill="#9a6a42" stroke="#6d4422"/><rect x="${f(x - w * .6)}" y="${f(y - h - 4)}" width="${f(w * 1.2)}" height="5" fill="#6d4422"/>`;
      }
      case 'tree': return `<ellipse cx="${f(x + s * .1)}" cy="${f(y)}" rx="${f(s * .22)}" ry="${f(s * .07)}" fill="rgba(0,30,40,.18)"/><rect x="${f(x - 2)}" y="${f(y - s * .2)}" width="4" height="${f(s * .2)}" fill="#7a4e28"/><circle cx="${f(x)}" cy="${f(y - s * .32)}" r="${f(s * .22)}" fill="#4f8a3e"/><circle cx="${f(x - s * .07)}" cy="${f(y - s * .38)}" r="${f(s * .1)}" fill="#6aa64a"/>`;
      case 'fig': return prop('tree', x, y, s * 1.1, r, th) + [0, 1, 2, 3].map(k => `<circle cx="${f(x - s * .12 + k * s * .08)}" cy="${f(y - s * (.28 + (k % 2) * .1))}" r="2.6" fill="#7a3a8a"/>`).join('');
      case 'salt': return `<path d="M${f(x - s * .34)} ${f(y)}L${f(x)} ${f(y - s * .42)}L${f(x + s * .34)} ${f(y)}z" fill="#fbfaf6"/><path d="M${f(x)} ${f(y - s * .42)}L${f(x + s * .34)} ${f(y)}H${f(x + s * .05)}z" fill="#dcd6cc"/>`;
      case 'lime': return prop('salt', x - s * .1, y, s * .8, r, th) + `<path d="M${f(x + s * .1)} ${f(y)}l${f(s * .06)} ${f(-s * .3)}h${f(s * .16)}l${f(s * .06)} ${f(s * .3)}z" fill="#c9bfae" stroke="#9a907f"/>`;
      case 'net': return `<path d="M${f(x - s * .3)} ${f(y)}V${f(y - s * .38)}M${f(x + s * .3)} ${f(y)}V${f(y - s * .38)}" stroke="#6d4422" stroke-width="3"/><path d="M${f(x - s * .3)} ${f(y - s * .36)}Q${f(x)} ${f(y - s * .1)} ${f(x + s * .3)} ${f(y - s * .36)}" fill="rgba(80,60,40,.25)" stroke="#5a4a3a" stroke-width="1" stroke-dasharray="2 2"/>`;
      case 'barrel': return `<rect x="${f(x - s * .09)}" y="${f(y - s * .24)}" width="${f(s * .18)}" height="${f(s * .24)}" rx="3" fill="#a0683a"/><path d="M${f(x - s * .09)} ${f(y - s * .17)}h${f(s * .18)}M${f(x - s * .09)} ${f(y - s * .07)}h${f(s * .18)}" stroke="#5a3a1c" stroke-width="1.6"/>`;
      case 'crate': { const w = s * .2; return `<rect x="${f(x - w / 2)}" y="${f(y - w)}" width="${f(w)}" height="${f(w)}" fill="#c08a52" stroke="#7a4e28" stroke-width="1.5"/><path d="M${f(x - w / 2)} ${f(y - w)}l${f(w)} ${f(w)}M${f(x + w / 2)} ${f(y - w)}l${f(-w)} ${f(w)}" stroke="#7a4e28" stroke-width="1.2"/>`; }
      case 'boat': return `<path d="M${f(x - s * .32)} ${f(y - s * .1)}H${f(x + s * .32)}L${f(x + s * .22)} ${f(y)}H${f(x - s * .22)}z" fill="#3a6fb0" stroke="#24467a"/><path d="M${f(x)} ${f(y - s * .1)}V${f(y - s * .5)}" stroke="#5a3a1c" stroke-width="2"/><path d="M${f(x + 1)} ${f(y - s * .48)}L${f(x + s * .22)} ${f(y - s * .16)}H${f(x + 1)}z" fill="#f6efe2"/>`;
      case 'coil': return [1, .7, .4].map(k => `<ellipse cx="${f(x)}" cy="${f(y - s * .07)}" rx="${f(s * .18 * k)}" ry="${f(s * .09 * k)}" fill="none" stroke="#b08850" stroke-width="3"/>`).join('');
      case 'rock': return `<path d="M${f(x - s * .3)} ${f(y)}Q${f(x - s * .28)} ${f(y - s * .3)} ${f(x - s * .02)} ${f(y - s * .3)}Q${f(x + s * .3)} ${f(y - s * .26)} ${f(x + s * .3)} ${f(y)}z" fill="#8f8c86"/><path d="M${f(x - s * .18)} ${f(y - s * .22)}Q${f(x)} ${f(y - s * .32)} ${f(x + s * .14)} ${f(y - s * .24)}" stroke="#b5b1a8" stroke-width="3" fill="none"/>`;
      case 'lantern': return (lit || th.mood === 'fog' ? glow(x, y - s * .42, s * .45) : '') + `<path d="M${f(x)} ${f(y)}V${f(y - s * .36)}" stroke="#3a3a3a" stroke-width="2.5"/><rect x="${f(x - 4)}" y="${f(y - s * .46)}" width="8" height="10" rx="2" fill="${lit || th.mood === 'fog' ? '#ffe08a' : '#f2d27a'}" stroke="#3a3a3a" stroke-width="1.5"/>`;
      case 'willow': return `<path d="M${f(x)} ${f(y)}V${f(y - s * .3)}" stroke="#6a4a2a" stroke-width="5"/><ellipse cx="${f(x)}" cy="${f(y - s * .36)}" rx="${f(s * .3)}" ry="${f(s * .16)}" fill="#6a9a48"/>` + [-.24, -.12, 0, .12, .24].map(k => `<path d="M${f(x + s * k)} ${f(y - s * .32)}q2 ${f(s * .14)} -1 ${f(s * .26)}" stroke="#5a8a3a" stroke-width="3" fill="none"/>`).join('');
      case 'reed': return [-.1, 0, .1].map(k => `<path d="M${f(x + s * k)} ${f(y)}q-2 ${f(-s * .2)} ${f(s * k * .3)} ${f(-s * .34)}" stroke="#7a8a4a" stroke-width="2" fill="none"/><ellipse cx="${f(x + s * k * 1.3)}" cy="${f(y - s * .34)}" rx="2" ry="5" fill="#6a4a2a"/>`).join('');
      case 'column': return `<rect x="${f(x - 5)}" y="${f(y - s * .42)}" width="10" height="${f(s * .42)}" fill="#f3efe6" stroke="#cfc8b8"/><rect x="${f(x - 8)}" y="${f(y - s * .46)}" width="16" height="5" fill="#e6e0d2"/>`;
      case 'mill': return `<path d="M${f(x - s * .1)} ${f(y)}L${f(x - s * .06)} ${f(y - s * .36)}H${f(x + s * .06)}L${f(x + s * .1)} ${f(y)}z" fill="#efe3c8" stroke="#bfae8a"/><g transform="translate(${f(x)} ${f(y - s * .36)})"><g>${[0, 90, 180, 270].map(a => `<rect x="-2" y="${f(-s * .28)}" width="5" height="${f(s * .28)}" fill="#f6efe2" stroke="#8a7a5a" transform="rotate(${a})"/>`).join('')}${spin(9)}</g></g>`;
      case 'gull': return prop('rock', x, y, s, r, th) + `<path d="M${f(x - 10)} ${f(y - s * .34)}q5 -5 10 0q5 -5 10 0" stroke="#fff" stroke-width="2.4" fill="none"/>`;
      case 'cloth': {
        const cs = ['#d9543a', '#e8b03a', '#3a8ad0', '#6ab04a', '#b04a8a'];
        let o = `<path d="M${f(x - s * .34)} ${f(y)}V${f(y - s * .42)}M${f(x + s * .34)} ${f(y)}V${f(y - s * .42)}" stroke="#6d4422" stroke-width="3"/><path d="M${f(x - s * .34)} ${f(y - s * .4)}Q${f(x)} ${f(y - s * .32)} ${f(x + s * .34)} ${f(y - s * .4)}" stroke="#4a3a2a" fill="none"/>`;
        for (let k = 0; k < 4; k++) o += `<rect x="${f(x - s * .28 + k * s * .15)}" y="${f(y - s * .37)}" width="${f(s * .11)}" height="${f(s * .18)}" fill="${cs[(k + Math.floor(r() * 5)) % 5]}"/>`;
        return o;
      }
    }
    return '';
  }

  function blob(r, x, y, sz) {
    const pts = []; for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, rr = sz * (.75 + r() * .4); pts.push([x + Math.cos(a) * rr * 1.25, y + Math.sin(a) * rr * .7]); }
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 0; i < 9; i++) {
      const p0 = pts[(i + 8) % 9], p1 = pts[i], p2 = pts[(i + 1) % 9], p3 = pts[(i + 2) % 9];
      d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
    }
    return d + 'z';
  }
  function island(r, x, y, sz, c) {
    const th = theme(c), d = blob(r, x, y, sz);
    const halo = blob(r, x, y + 3, sz * 1.3);
    let s = `<path d="${halo}" fill="#bfeaf0" opacity=".28"/><path d="${d}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-dasharray="7 6" transform="translate(0 4)"/>`;
    s += `<path d="${d}" transform="translate(0 8)" fill="${shadeHex(th.sand, -.28)}"/><path d="${d}" fill="${th.sand}" stroke="rgba(255,250,235,.8)" stroke-width="2.5"/>`;
    s += `<ellipse cx="${f(x)}" cy="${f(y - sz * .08)}" rx="${f(sz * .95)}" ry="${f(sz * .48)}" fill="${th.grass}"/>`;
    const n = 1 + Math.floor(r() * 3), start = Math.floor(r() * 3);
    for (let k = 0; k < n; k++) s += prop(th.props[(start + k) % th.props.length], x + (k - (n - 1) / 2) * sz * .6, y - sz * .05 + r() * sz * .15, sz, r, th);
    return s;
  }

  // ---------- the landmark of each neighbourhood: (x, y) is the middle of its ground line ----------
  function landmark(c, x, y, s, lit) {
    const th = theme(c), W = lit ? '#ffd86a' : '#5b6b78', wg = (gx, gy, r) => lit ? glow(gx, gy, r) : '';
    let o = `<g transform="translate(${f(x)} ${f(y)}) scale(${f(s)})">`;
    // ground
    o += `<ellipse cx="0" cy="8" rx="78" ry="26" fill="rgba(0,30,60,.25)"/><ellipse cx="0" cy="0" rx="76" ry="25" fill="${th.sand}" stroke="rgba(255,250,235,.85)" stroke-width="3"/><ellipse cx="0" cy="-4" rx="64" ry="18" fill="${th.grass}"/>`;
    const roof = th.roofs[0];
    switch (c % 20) {
      case 0: // water mill
        o += `<rect x="-46" y="-56" width="54" height="52" fill="#f3e3c6" stroke="#cdb894" stroke-width="2"/><path d="M-54 -56L-19 -86L16 -56z" fill="${roof}"/><rect x="-36" y="-40" width="12" height="14" fill="${W}"/><rect x="-14" y="-40" width="12" height="14" fill="${W}"/>${wg(-24, -33, 30)}`;
        o += `<g transform="translate(30 -24)"><g><circle r="26" fill="none" stroke="#7a4e28" stroke-width="5"/>${[0, 45, 90, 135].map(a => `<rect x="-28" y="-2.5" width="56" height="5" fill="#8a5a30" transform="rotate(${a})"/>`).join('')}${spin(10)}</g><circle r="5" fill="#5a3a1c"/></g>`;
        break;
      case 1: // salt pans
        o += prop('salt', -34, -2, 120, Math.random, th) + prop('salt', 14, -6, 90, Math.random, th) + prop('salt', 44, 0, 70, Math.random, th);
        o += `<rect x="-62" y="-34" width="26" height="22" fill="#a07a52"/><rect x="-55" y="-27" width="10" height="9" fill="${W}"/>${wg(-50, -22, 24)}<path d="M-66 -34h34l-17 -14z" fill="${roof}"/>`;
        break;
      case 2: // fisher hut on stilts
        o += `<path d="M-30 0V-40M-6 0V-40M18 0V-40M42 0V-40" stroke="#6d4422" stroke-width="5"/><rect x="-38" y="-80" width="88" height="42" fill="#c08a52" stroke="#7a4e28" stroke-width="2"/><path d="M-46 -80L6 -110L58 -80z" fill="${roof}"/><rect x="-24" y="-68" width="14" height="14" fill="${W}"/><rect x="18" y="-68" width="14" height="14" fill="${W}"/>${wg(-17, -61, 28)}${wg(25, -61, 28)}`;
        o += `<path d="M50 -40Q66 -20 52 0" fill="rgba(80,60,40,.3)" stroke="#4a3a2a" stroke-dasharray="3 3"/>` + prop('boat', -56, 6, 70, Math.random, th);
        break;
      case 3: // boathouse
        o += `<rect x="-60" y="-66" width="120" height="62" fill="#b98552" stroke="#7a4e28" stroke-width="2"/><path d="M-68 -66L0 -104L68 -66z" fill="${roof}"/><path d="M-30 -4V-36A30 30 0 0 1 30 -36V-4z" fill="#2a3a48"/><path d="M-18 -4L0 -26L18 -4z" fill="#3a6fb0"/><circle cx="0" cy="-80" r="9" fill="${W}"/>${wg(0, -80, 30)}`;
        for (let k = -54; k <= 54; k += 12) o += `<path d="M${k} -64V-6" stroke="rgba(90,55,25,.35)" stroke-width="1.5"/>`;
        break;
      case 4: // ropewalk
        o += `<rect x="-66" y="-40" width="132" height="34" fill="#efe0c4" stroke="#bfa47a" stroke-width="2"/><path d="M-72 -40H72L60 -56H-60z" fill="${roof}"/>`;
        for (let k = -52; k <= 52; k += 26) o += `<path d="M${k - 8} -6V-24A8 8 0 0 1 ${k + 8} -24V-6z" fill="${lit ? '#ffcf70' : '#6a5a48'}"/>`;
        o += (lit ? glow(0, -20, 60) : '') + `<g transform="translate(58 4)">${prop('coil', 0, 0, 80, Math.random, th)}</g>` + prop('barrel', -66, 6, 70, Math.random, th);
        break;
      case 5: // lighthouse on the point
        o += `<path d="M-60 0Q-50 -30 -20 -28Q10 -40 40 -24Q62 -14 64 0z" fill="#8f8c86"/><path d="M-12 -28L-8 -118H8L12 -28z" fill="#f6efe6"/><path d="M-11 -50H11M-10 -78H10M-9 -104H9" stroke="#d2453a" stroke-width="11"/><rect x="-11" y="-136" width="22" height="18" fill="${W}" stroke="#3a3a3a" stroke-width="2"/>${wg(0, -127, 46)}<path d="M-14 -136L0 -152L14 -136z" fill="#c03a30"/>`;
        break;
      case 6: // lime kiln
        o += `<path d="M-50 0L-36 -64H24L38 0z" fill="#d9d2c2" stroke="#a69c88" stroke-width="2"/><path d="M-14 0V-22A10 10 0 0 1 6 -22V0z" fill="${lit ? '#ff9a4a' : '#3a3a3a'}"/>${wg(-4, -12, 30)}<rect x="-8" y="-92" width="14" height="30" fill="#b9ae98"/>`;
        o += `<g fill="rgba(240,240,240,.75)"><circle cx="0" cy="-104" r="9"><animate attributeName="cy" values="-100;-140" dur="4s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="4s" repeatCount="indefinite"/></circle><circle cx="6" cy="-120" r="12"><animate attributeName="cy" values="-110;-150" dur="4s" begin="2s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="4s" begin="2s" repeatCount="indefinite"/></circle></g>` + prop('lime', 52, 2, 60, Math.random, th);
        break;
      case 7: // great willow
        o += `<path d="M-6 0Q-10 -40 0 -64Q8 -40 6 0z" fill="#6a4a2a"/><ellipse cx="0" cy="-78" rx="62" ry="34" fill="#5a8f40"/><ellipse cx="-16" cy="-88" rx="34" ry="18" fill="#72a84e"/>`;
        for (let k = -54; k <= 54; k += 9) o += `<path d="M${k} -70q${k % 2 ? 3 : -3} 28 ${k % 2 ? -2 : 2} 54" stroke="#5a8a3a" stroke-width="3.5" fill="none"/>`;
        o += prop('reed', 56, 4, 60, Math.random, th) + prop('reed', -60, 6, 50, Math.random, th) + (lit ? [-30, 0, 30].map(k => `<circle cx="${k}" cy="-50" r="3" fill="#ffe08a"/>` + glow(k, -50, 14)).join('') : '');
        break;
      case 8: // copper bridge
        o += `<path d="M-74 -4Q0 -96 74 -4" fill="none" stroke="#5aa68f" stroke-width="9"/><path d="M-74 -26H74" stroke="#c7743d" stroke-width="6"/><path d="M-74 -38H74" stroke="#c7743d" stroke-width="3"/>`;
        for (let k = -60; k <= 60; k += 15) { const yy = -4 - 92 * (1 - (k / 74) * (k / 74)) * .5; o += `<path d="M${k} -26V${f(Math.min(-26, yy))}" stroke="#4a8a78" stroke-width="2.5"/>`; }
        o += `<rect x="-80" y="-56" width="12" height="54" fill="#d9cfbf"/><rect x="68" y="-56" width="12" height="54" fill="#d9cfbf"/><circle cx="-74" cy="-62" r="6" fill="${W}"/><circle cx="74" cy="-62" r="6" fill="${W}"/>${wg(-74, -62, 22)}${wg(74, -62, 22)}`;
        break;
      case 9: // fountain basin
        o += `<ellipse cx="0" cy="-8" rx="52" ry="16" fill="#d9d2c2"/><ellipse cx="0" cy="-10" rx="44" ry="12" fill="#3a8ad8"/><rect x="-6" y="-46" width="12" height="38" fill="#efe9dc"/><ellipse cx="0" cy="-46" rx="20" ry="6" fill="#e2dccd"/>`;
        o += `<path d="M0 -50Q-14 -80 -26 -46M0 -50Q14 -80 26 -46M0 -50V-84" stroke="#bfe6ff" stroke-width="3" fill="none" opacity=".9"><animate attributeName="opacity" values=".9;.5;.9" dur="1.6s" repeatCount="indefinite"/></path>`;
        o += prop('column', -62, 0, 90, Math.random, th) + prop('column', 62, 0, 90, Math.random, th) + (lit ? glow(0, -40, 50) : '');
        break;
      case 10: // fog horn tower
        o += `<path d="M-20 -2L-14 -100H14L20 -2z" fill="#a9a59c" stroke="#7d7a72" stroke-width="2"/><path d="M14 -86L44 -98V-70L14 -78z" fill="#6a6a66"/><rect x="-8" y="-70" width="16" height="14" fill="${W}"/><rect x="-8" y="-40" width="16" height="14" fill="${W}"/>${wg(0, -55, 40)}<path d="M-22 -100H22L0 -118z" fill="#5a6a72"/>`;
        break;
      case 11: // bell tower
        o += `<rect x="-20" y="-120" width="40" height="118" fill="#e9dcc2" stroke="#bba886" stroke-width="2"/><path d="M-12 -110V-90A12 12 0 0 1 12 -90V-110z" fill="#3a3a48"/><path d="M-7 -92Q-7 -104 0 -104Q7 -104 7 -92z" fill="#e0b040"/>`;
        o += `<path d="M-26 -120L0 -158L26 -120z" fill="${roof}"/><circle cx="0" cy="-64" r="11" fill="#fff8e6" stroke="#7a6a4a" stroke-width="2"/><path d="M0 -64V-71M0 -64H5" stroke="#3a3a3a" stroke-width="1.8"/><rect x="-7" y="-34" width="14" height="22" fill="${W}"/>${wg(0, -24, 30)}${wg(0, -96, 26)}`;
        break;
      case 12: // dry dock with a ship on its stocks
        o += `<path d="M-60 -10H60L48 0H-48z" fill="#7d7a72"/>`;
        for (let k = -40; k <= 40; k += 13) o += `<path d="M${k} -12Q${k - 4} -42 ${k} -60" stroke="#a8703f" stroke-width="4" fill="none"/>`;
        o += `<path d="M-50 -14Q0 -2 50 -14" stroke="#7a4e28" stroke-width="5" fill="none"/><path d="M60 0V-110H34" stroke="#d9a43a" stroke-width="5" fill="none"/><path d="M40 -110V-80" stroke="#3a3a3a" stroke-width="1.5"/><rect x="34" y="-80" width="12" height="9" fill="#c08a52"/><circle cx="60" cy="-112" r="5" fill="${W}"/>${wg(60, -112, 24)}`;
        break;
      case 13: // big windmill
        o += `<path d="M-24 -2L-16 -92H16L24 -2z" fill="#efe3c8" stroke="#bfae8a" stroke-width="2"/><path d="M-20 -92Q0 -116 20 -92z" fill="${roof}"/><rect x="-7" y="-30" width="14" height="28" fill="#7a4e28"/><rect x="-6" y="-66" width="12" height="12" fill="${W}"/>${wg(0, -60, 30)}`;
        o += `<g transform="translate(0 -94)"><g>${[0, 90, 180, 270].map(a => `<g transform="rotate(${a})"><rect x="-3" y="-72" width="6" height="72" fill="#6a4a2a"/><rect x="3" y="-70" width="16" height="56" fill="rgba(250,244,230,.92)" stroke="#8a7a5a"/></g>`).join('')}${spin(7)}</g><circle r="6" fill="#5a3a1c"/></g>`;
        break;
      case 14: // fig garden
        o += `<path d="M-70 -2V-22H70V-2" fill="none" stroke="#d9c3a0" stroke-width="8"/><path d="M-6 0Q-8 -30 0 -50Q6 -30 6 0z" fill="#6a4a2a"/><circle cx="0" cy="-76" r="40" fill="#4f8a3e"/><circle cx="-26" cy="-62" r="24" fill="#5a9a46"/><circle cx="26" cy="-62" r="24" fill="#5a9a46"/><circle cx="-8" cy="-92" r="18" fill="#6aaa52"/>`;
        for (const [fx, fy] of [[-30, -60], [-12, -84], [8, -66], [26, -80], [34, -56], [-20, -44], [14, -96], [-38, -76], [0, -50], [20, -46]]) o += `<circle cx="${fx}" cy="${fy}" r="4" fill="#7a3a8a"/><circle cx="${fx - 1}" cy="${fy - 1.5}" r="1.3" fill="#b07ac0"/>`;
        o += lit ? [-50, 50].map(k => prop('lantern', k, -2, 70, Math.random, Object.assign({}, th, { mood: 'night' }))).join('') : '';
        break;
      case 15: // stone cellars in the rock
        o += `<path d="M-74 0Q-70 -80 -10 -84Q60 -88 74 0z" fill="#8a857c"/><path d="M-60 -20Q-50 -70 -10 -72" stroke="#a9a49a" stroke-width="5" fill="none"/>`;
        for (const k of [-38, 0, 38]) o += `<path d="M${k - 12} 0V-26A12 12 0 0 1 ${k + 12} -26V0z" fill="${lit ? '#ffcf70' : '#3a3632'}" stroke="#6a655c" stroke-width="3"/>`;
        o += lit ? glow(0, -14, 70) : '';
        break;
      case 16: // gull isle: white cliffs and an arch
        o += `<path d="M-70 0Q-72 -60 -40 -80Q0 -96 40 -76Q70 -60 70 0H30V-30A22 22 0 0 0 -14 -30V0z" fill="#efeae0" stroke="#c9c2b2" stroke-width="2"/><path d="M-40 -80Q0 -96 40 -76Q10 -84 -40 -76z" fill="${th.grass}"/>`;
        o += [[-30, -104, 1], [10, -120, 1.3], [40, -98, .9], [-6, -90, .8]].map(([gx, gy, k]) => `<path d="M${gx - 9 * k} ${gy}q${f(4.5 * k)} ${f(-5 * k)} ${f(9 * k)} 0q${f(4.5 * k)} ${f(-5 * k)} ${f(9 * k)} 0" stroke="#fff" stroke-width="3" fill="none"><animateTransform attributeName="transform" type="translate" values="0 0;0 -6;0 0" dur="${f(2 + k)}s" repeatCount="indefinite"/></path>`).join('');
        o += lit ? `<circle cx="8" cy="-24" r="5" fill="#ffe08a"/>${glow(8, -24, 30)}` : '';
        break;
      case 17: // customs house
        o += `<rect x="-60" y="-56" width="120" height="54" fill="#efe6d2" stroke="#bba886" stroke-width="2"/><path d="M-68 -56L0 -88L68 -56z" fill="#d9cfbb" stroke="#bba886" stroke-width="2"/>`;
        for (let k = -48; k <= 48; k += 24) o += `<rect x="${k - 4}" y="-52" width="8" height="48" fill="#f8f2e4" stroke="#cfc4ae"/>`;
        for (const k of [-36, -12, 12, 36]) o += `<rect x="${k - 5}" y="-40" width="10" height="16" fill="${W}"/>`;
        o += `<circle cx="0" cy="-70" r="9" fill="#fff8e6" stroke="#7a6a4a" stroke-width="2"/><path d="M0 -88V-122" stroke="#5a5a5a" stroke-width="2.5"/><path d="M1 -122h22l-5 6 5 6h-22z" fill="#c03a30"><animateTransform attributeName="transform" type="skewY" values="0;-6;0;5;0" dur="2.4s" repeatCount="indefinite"/></path>${lit ? glow(0, -32, 70) : ''}`;
        break;
      case 18: { // weavers' quay
        const cs = ['#d9543a', '#e8b03a', '#3a8ad0', '#6ab04a', '#b04a8a', '#f0e0c0'];
        o += `<rect x="-66" y="-60" width="44" height="58" fill="#f0e0c8"/><path d="M-72 -60L-44 -82L-16 -60z" fill="${th.roofs[0]}"/><rect x="22" y="-66" width="44" height="64" fill="#e8d8bc"/><path d="M16 -66L44 -88L72 -66z" fill="${th.roofs[1]}"/>`;
        o += `<rect x="-52" y="-44" width="14" height="14" fill="${W}"/><rect x="36" y="-50" width="14" height="14" fill="${W}"/>${wg(-45, -37, 26)}${wg(43, -43, 26)}<path d="M-22 -58Q0 -44 22 -60" stroke="#4a3a2a" fill="none"/><path d="M-22 -36Q0 -24 22 -38" stroke="#4a3a2a" fill="none"/>`;
        for (let k = 0; k < 5; k++) o += `<rect x="${-19 + k * 8}" y="${f(-56 + Math.abs(k - 2) * -1.5)}" width="7" height="20" fill="${cs[k]}"><animateTransform attributeName="transform" type="skewX" values="0;${k % 2 ? 4 : -4};0" dur="${2 + k * .3}s" repeatCount="indefinite"/></rect>`;
        for (let k = 0; k < 5; k++) o += `<rect x="${-19 + k * 8}" y="-34" width="7" height="16" fill="${cs[(k + 2) % 6]}"/>`;
        break;
      }
      default: // 19: the last light: a grand lighthouse with a turning beam
        o += `<path d="M-50 0Q-40 -26 0 -26Q40 -26 50 0z" fill="#6a6660"/><path d="M-16 -24L-10 -150H10L16 -24z" fill="#f2ece2"/><path d="M-15 -56H15M-13 -90H13M-11 -122H11" stroke="#c03a30" stroke-width="12"/>`;
        o += `<rect x="-14" y="-172" width="28" height="22" fill="${lit ? '#fff2b0' : '#8a9aa8'}" stroke="#2a2a2a" stroke-width="2"/><path d="M-18 -172L0 -192L18 -172z" fill="#2a3a5a"/>`;
        if (lit) o += `<g transform="translate(0 -161)"><g><path d="M0 0L240 -26V26z" fill="rgba(255,240,170,.28)"/><path d="M0 0L-240 -26V26z" fill="rgba(255,240,170,.16)"/>${spin(9)}</g></g>${glow(0, -161, 70)}`;
        break;
    }
    return o + '</g>';
  }

  // ---------- the shore along one side: pts are [y, width of land at y] from top to bottom ----------
  function shore(side, pts, W, th) {
    const X = w => side ? W - w : w;
    const line = k => pts.map(([y, w], i) => `${i ? 'L' : 'M'}${f(X(w + k))} ${f(y)}`).join('');
    const poly = k => `${line(k)}L${f(side ? W + 2 : -2)} ${f(pts[pts.length - 1][0])}L${f(side ? W + 2 : -2)} ${f(pts[0][0])}z`;
    return `<path d="${poly(22)}" fill="#c9f0f2" opacity=".2"/><path d="${poly(12)}" fill="#c9f0f2" opacity=".25"/>` +
      `<path d="${line(4)}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="3" stroke-dasharray="9 7" stroke-linecap="round"/>` +
      `<path d="${poly(0)}" fill="${shadeHex(th.sand, -.25)}" transform="translate(0 6)"/><path d="${poly(0)}" fill="${th.sand}"/>` +
      `<path d="${poly(-9)}" fill="${th.grass}"/><path d="${poly(-16)}" fill="${shadeHex(th.grass, .08)}"/>` +
      `<path d="${line(-27)}" fill="none" stroke="${shadeHex(th.sand, -.08)}" stroke-width="5" stroke-linecap="round" opacity=".85"/><path d="${line(-27)}" fill="none" stroke="${shadeHex(th.sand, .15)}" stroke-width="1.2" stroke-dasharray="3 5" opacity=".7"/>`;
  }
  // a little wooden pier from the shore into the water, with a boat tied to it
  function pier(x, y, dir, len, th, r) {
    let o = '';
    for (let k = 6; k < len; k += 10) o += `<rect x="${f(x + dir * k - 1.8)}" y="${f(y + 3)}" width="3.6" height="7" fill="#4a2f1c"/>`;
    o += `<rect x="${f(dir > 0 ? x : x - len)}" y="${f(y - 4)}" width="${f(len)}" height="8" rx="1.5" fill="${th.path[0] === 'planks' ? th.path[1] : '#a8703f'}" stroke="#5a3a1c" stroke-width="1"/>`;
    for (let k = 4; k < len; k += 5) o += `<path d="M${f(x + dir * k)} ${f(y - 4)}v8" stroke="rgba(60,30,10,.35)" stroke-width="1"/>`;
    const bx = x + dir * (len - 10), col = ['#e2553b', '#3a7fc0', '#f2c14a', '#f6efe2', '#4f9a6a'][Math.floor(r() * 5)];
    o += `<g transform="translate(${f(bx)} ${f(y + 14)})"><ellipse cx="1" cy="3" rx="13" ry="4" fill="rgba(0,30,50,.25)"/><path d="M-12 -3H12L8 4H-8z" fill="${col}" stroke="rgba(0,0,0,.3)"/><rect x="-6" y="-5" width="12" height="3" rx="1" fill="#d8a466"/></g>`;
    return o;
  }

  // ---------- the walk between the levels ----------
  function walk(d, th) {
    const [k, a, b] = th.path;
    let s = `<path d="${d}" class="walk-shadow"/>`;
    if (k === 'planks' || k === 'rope') s += `<path d="${d}" fill="none" stroke="#3a240f" stroke-width="36" stroke-dasharray="4 38"/><path d="${d}" fill="none" stroke="#e3c48a" stroke-width="31" stroke-linecap="round"/>`;
    if (k === 'planks') s += `<path d="${d}" fill="none" stroke="${a}" stroke-width="26" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${b}" stroke-width="22" stroke-dasharray="2.5 11"/>`;
    else if (k === 'stones') s += `<path d="${d}" fill="none" stroke="${a}" stroke-width="24" stroke-dasharray="0 32" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${b}" stroke-width="13" stroke-dasharray="0 32" stroke-linecap="round" transform="translate(-2 -2)"/>`;
    else if (k === 'cobble') s += `<path d="${d}" fill="none" stroke="${b}" stroke-width="30" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${a}" stroke-width="24" stroke-dasharray="7 3"/>`;
    else s += `<path d="${d}" fill="none" stroke="${b}" stroke-width="26" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${th.deep}" stroke-width="20"/><path d="${d}" fill="none" stroke="${a}" stroke-width="20" stroke-dasharray="7 5"/>`;
    return s;
  }

  // a gate where a neighbourhood begins: two stone posts with a banner
  function gate(x, y, c, done) {
    const th = theme(c);
    return `<g transform="translate(${f(x)} ${f(y)})"><rect x="-70" y="-40" width="15" height="46" rx="3" fill="#d9d1c4" stroke="#a69c88" stroke-width="2"/><rect x="55" y="-40" width="15" height="46" rx="3" fill="#d9d1c4" stroke="#a69c88" stroke-width="2"/>` +
      `<path d="M-62 -40Q0 -62 62 -40" stroke="#6d4422" stroke-width="4" fill="none"/>${[-40, -20, 0, 20, 40].map((k, i) => `<path d="M${k - 5} ${f(-49 + Math.abs(k) * .2)}h10l-5 9z" fill="${['#e2553b', '#f2c14a', '#3a8ad0', '#6ab04a', '#e2553b'][i]}"/>`).join('')}` +
      `<path d="M-62 -44l-6 -16M62 -44l6 -16" stroke="#5a3a1c" stroke-width="2.5"/><path d="M-68 -60l14 4-14 4zM68 -60l14 4-14 4z" fill="${th.roofs[0]}"/>` +
      `<circle cx="-62" cy="-42" r="6" fill="${done ? '#ffd86a' : '#f2ead8'}"/><circle cx="62" cy="-42" r="6" fill="${done ? '#ffd86a' : '#f2ead8'}"/>${done ? glow(-62, -42, 18) + glow(62, -42, 18) : ''}</g>`;
  }

  // ---------- icons for the "new piece" bubbles ----------
  const ICON = {
    slip: '<rect x="3" y="3" width="8" height="18" rx="1" fill="#8f8c86"/><path d="M13 12h8" stroke="#2e6fd0" stroke-width="5" stroke-linecap="round"/>',
    groups: '<rect x="2" y="8" width="8" height="8" rx="2" fill="#e2553b"/><rect x="14" y="8" width="8" height="8" rx="2" fill="#e2553b"/><path d="M10 12h4" stroke="#7a4e28" stroke-width="2"/>',
    gate: '<rect x="3" y="4" width="4" height="16" fill="#7d8f9c"/><rect x="17" y="4" width="4" height="16" fill="#7d8f9c"/><path d="M7 8h10M7 12h10M7 16h10" stroke="#c9a46a" stroke-width="2"/>',
    rot: '<path d="M12 4a8 8 0 1 1-7.4 5" fill="none" stroke="#2e6fd0" stroke-width="3" stroke-linecap="round"/><path d="M2 6l3 4 4-3z" fill="#2e6fd0"/>',
    split: '<circle cx="7" cy="17" r="3.5" fill="none" stroke="#c03a30" stroke-width="2.4"/><circle cx="17" cy="17" r="3.5" fill="none" stroke="#c03a30" stroke-width="2.4"/><path d="M9 14L17 3M15 14L7 3" stroke="#5a5a5a" stroke-width="2.4"/>',
    current: '<path d="M4 7l5 5-5 5M11 7l5 5-5 5" fill="none" stroke="#2a93c4" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
    bridge: '<path d="M2 18Q12 2 22 18" fill="none" stroke="#a8703f" stroke-width="3.4"/><path d="M2 18h20" stroke="#7a4e28" stroke-width="2"/>',
    long: '<path d="M1 12Q4 7 9 7H20Q23 7 23 12Q23 17 20 17H9Q4 17 1 12z" fill="#e2553b" stroke="#7a2a1c"/><rect x="14" y="9.5" width="6" height="5" rx="1" fill="#fbf6ea"/><rect x="8" y="10" width="4" height="4" fill="#d8a466"/>',
    buoy: '<path d="M5 4h4.5v8a2.5 2.5 0 0 0 5 0V4H19v8a7 7 0 0 1-14 0z" fill="#8a35a8"/><path d="M5 4h4.5v3.5H5zM14.5 4H19v3.5h-4.5z" fill="#e0402e"/>',
    silt: '<path d="M2 17Q7 9 12 15T22 13V20H2z" fill="#e0c98e" stroke="#a8905a"/><path d="M2 9q3-2 5 0t5 0t5 0t5 0" fill="none" stroke="#2a93c4" stroke-width="2"/>',
    lock: '<rect x="3" y="9" width="8" height="11" fill="#cfc7b8" stroke="#8f8c86"/><rect x="13" y="3" width="8" height="17" fill="#cfc7b8" stroke="#8f8c86"/><path d="M3 9h8M13 3h8" stroke="#2a93c4" stroke-width="2"/><path d="M12 14v-5l-2 2M12 9l2 2" fill="none" stroke="#c03a30" stroke-width="1.6"/>',
    mine: '<circle cx="12" cy="13" r="6" fill="#2a2d33"/><path d="M12 3v5M12 18v4M2 13h5M17 13h5M5 6l4 4M19 6l-4 4M5 20l4-4M19 20l-4-4" stroke="#2a2d33" stroke-width="2"/><circle cx="12" cy="13" r="2" fill="#ff3a2a"/>',
    shark: '<path d="M3 17Q9 16 11 6Q15 10 16 17H21Q17 20 12 20Q7 20 3 17z" fill="#6d7f8e" stroke="#3d4a55"/><path d="M2 21q4-2 7 0t7 0t6 0" fill="none" stroke="#2a93c4" stroke-width="2"/>',
    ferry: '<path d="M2 15h20l-3 5H5z" fill="#f3efe6" stroke="#5a5a5a"/><rect x="8" y="9" width="8" height="6" fill="#fff" stroke="#5a5a5a"/><rect x="13" y="4" width="3" height="5" fill="#c03a30"/>',
  };
  const icon = tip => ICON[tip] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[tip]}</svg>` : '';

  window.CSMapArt = { THEMES, theme, glowy, island, landmark, walk, gate, icon, DEFS, prop, shore, pier };
})();

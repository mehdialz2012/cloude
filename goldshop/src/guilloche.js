/* Security background for printed invoices, in the manner of cheques and banknotes:
   a woven guilloche border, a central rosette, fine pantograph lines and microtext.
   The pattern is derived from a seed (the invoice's verification code), so every
   invoice carries its own pattern and a photocopy or a re-made sheet is easy to spot. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Guilloche = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const rng = seed => {
    let s = 7;
    for (const ch of String(seed || 'zar')) s = (s * 31 + ch.charCodeAt(0)) % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => (s = s * 16807 % 2147483647) / 2147483647;
  };
  const r1 = v => Math.round(v * 10) / 10;
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  // Point on a rounded rectangle's outline at distance s, with its outward normal.
  function outline(W, H, d, rc) {
    const Lx = W - 2 * d - 2 * rc, Ly = H - 2 * d - 2 * rc, A = Math.PI * rc / 2;
    const segs = [
      ['l', Lx, d + rc, d, 1, 0, 0, -1],
      ['a', A, W - d - rc, d + rc, -Math.PI / 2],
      ['l', Ly, W - d, d + rc, 0, 1, 1, 0],
      ['a', A, W - d - rc, H - d - rc, 0],
      ['l', Lx, W - d - rc, H - d, -1, 0, 0, 1],
      ['a', A, d + rc, H - d - rc, Math.PI / 2],
      ['l', Ly, d, H - d - rc, 0, -1, -1, 0],
      ['a', A, d + rc, d + rc, Math.PI]
    ];
    const P = 2 * Lx + 2 * Ly + 4 * A;
    const at = s => {
      s = ((s % P) + P) % P;
      for (const g of segs) {
        if (s <= g[1]) {
          if (g[0] === 'l') return [g[2] + g[4] * s, g[3] + g[5] * s, g[6], g[7]];
          const th = g[4] + s / rc, c = Math.cos(th), n = Math.sin(th);
          return [g[2] + rc * c, g[3] + rc * n, c, n];
        }
        s -= g[1];
      }
      return [d + rc, d, 0, -1];
    };
    return { P, at };
  }

  function rosette(cx, cy, rad, R, r, dd, rot, steps) {
    const g = gcd(R, r), turns = r / g, T = 2 * Math.PI * turns, k = (R - r) / r;
    const scale = rad / (R - r + dd);
    const pts = [];
    const n = Math.min(steps * turns, 2400);
    for (let i = 0; i <= n; i++) {
      const t = T * i / n;
      let x = (R - r) * Math.cos(t) + dd * Math.cos(k * t), y = (R - r) * Math.sin(t) - dd * Math.sin(k * t);
      const xr = x * Math.cos(rot) - y * Math.sin(rot), yr = x * Math.sin(rot) + y * Math.cos(rot);
      pts.push(r1(cx + xr * scale) + ',' + r1(cy + yr * scale));
    }
    return pts.join(' ');
  }

  /* o: { w, h (mm), text (microtext), wine, gold, uid (suffix for the clip ids) } */
  function sheet(seed, o) {
    o = o || {};
    const W = o.w || 148, H = o.h || 210, R = rng(seed);
    const wine = o.wine || '#7a1f35', gold = o.gold || '#a8822f';
    const m = 4.2, band = 7.4, d = m + band / 2, rc = 5.5;
    const { P, at } = outline(W, H, d, rc);
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" aria-hidden="true">`;

    // Woven border: two families of closed waves around the sheet.
    const fams = [
      { c: wine, n: 6, k1: 60 + Math.floor(R() * 20), k2: 11 + Math.floor(R() * 6), w: .11 },
      { c: gold, n: 6, k1: 47 + Math.floor(R() * 20), k2: 7 + Math.floor(R() * 6), w: .1 }
    ];
    const amp = band * .46;
    for (const f of fams) {
      const ph0 = R() * Math.PI * 2;
      for (let i = 0; i < f.n; i++) {
        const ph = ph0 + i * 2 * Math.PI / f.n, ps = R() * Math.PI * 2;
        const pts = [];
        for (let s = 0; s <= P; s += .9) {
          const off = amp * (.72 * Math.sin(2 * Math.PI * f.k1 * s / P + ph) + .28 * Math.sin(2 * Math.PI * f.k2 * s / P + ps));
          const [x, y, nx, ny] = at(s);
          pts.push(r1(x + nx * off) + ',' + r1(y + ny * off));
        }
        svg += `<polyline points="${pts.join(' ')}" fill="none" stroke="${f.c}" stroke-width="${f.w}" stroke-opacity=".8"/>`;
      }
    }
    // Hairline frame on both edges of the band.
    for (const e of [m, m + band]) svg += `<rect x="${e}" y="${e}" width="${W - 2 * e}" height="${H - 2 * e}" rx="${e === m ? rc + band / 2 : Math.max(1, rc - band / 2)}" fill="none" stroke="${wine}" stroke-width=".18"/>`;

    // Fine pantograph lines over the writing area.
    const x0 = m + band + 1.2, x1 = W - x0, y0 = m + band + 1.2, y1 = H - y0;
    const lam = 9 + R() * 6, phs = R() * 6;
    let bg = '';
    for (let y = y0 + 1.5; y < y1; y += 2.6) {
      const pts = [];
      for (let x = x0; x <= x1 + .01; x += 2) pts.push(r1(x) + ',' + r1(y + .55 * Math.sin(2 * Math.PI * x / lam + phs + y * .21)));
      bg += `<polyline points="${pts.join(' ')}"/>`;
    }
    svg += `<g fill="none" stroke="${gold}" stroke-width=".07" stroke-opacity=".45">${bg}</g>`;

    // Central rosette, unique per seed.
    const RR = [96, 100, 105, 112, 120][Math.floor(R() * 5)];
    const rr = [29, 31, 37, 41, 43, 47][Math.floor(R() * 6)];
    const cx = W / 2, cy = H * .54, rad = 36;
    svg += `<g fill="none" stroke-width=".09">`;
    svg += `<polyline points="${rosette(cx, cy, rad, RR, rr, rr * (.75 + R() * .3), R() * 6, 90)}" stroke="${gold}" stroke-opacity=".38"/>`;
    svg += `<polyline points="${rosette(cx, cy, rad * .62, RR - 9, rr + 4, (rr + 4) * .8, R() * 6, 70)}" stroke="${wine}" stroke-opacity=".22"/>`;
    // A small inner rosette fills the centre that the larger curves leave open.
    svg += `<polyline points="${rosette(cx, cy, rad * .3, 64, [17, 19, 23][Math.floor(R() * 3)], 40, R() * 6, 60)}" stroke="${gold}" stroke-opacity=".32"/>`;
    svg += `</g>`;

    // Microtext on the inner edge of the band: reads as a line, legible under a loupe.
    const txt = o.text || 'طلا و جواهر';
    const run = (txt + ' • ').repeat(Math.ceil(480 / Math.max(8, txt.length + 3)));
    const fs = 1.15, ins = m + band + .25, u = o.uid || '0';
    svg += `<defs><clipPath id="mc${u}"><rect x="${ins}" y="0" width="${W - 2 * ins}" height="${H}"/></clipPath><clipPath id="mv${u}"><rect x="0" y="${ins}" width="${W}" height="${H - 2 * ins}"/></clipPath></defs>`;
    svg += `<g font-family="Vazirmatn,Tahoma,sans-serif" font-size="${fs}" fill="${wine}" fill-opacity=".85">`;
    svg += `<text clip-path="url(#mc${u})" x="${W - ins}" y="${ins + fs}" direction="rtl" text-anchor="start">${run}</text>`;
    svg += `<text clip-path="url(#mc${u})" x="${W - ins}" y="${H - ins - .25}" direction="rtl" text-anchor="start">${run}</text>`;
    svg += `<g clip-path="url(#mv${u})"><text transform="translate(${ins + fs},${ins}) rotate(90)" direction="rtl" text-anchor="end">${run}</text>`;
    svg += `<text transform="translate(${W - ins - fs},${H - ins}) rotate(-90)" direction="rtl" text-anchor="end">${run}</text></g>`;
    svg += `</g></svg>`;
    return svg;
  }

  return { sheet };
});

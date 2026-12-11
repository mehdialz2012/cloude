/* The shop's mark: the letter «ف» of فرانسه drawn in one thin line. Its loop is a ring and its dot a small
   diamond, for a shop of minimal gold. One colour, so it prints the same on a black-and-white printer.
   mark({ color, width, cls, square }) gives the SVG; square adds room around it (for the app icon). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RING = '<circle cx="44" cy="31" r="7.5" pathLength="100"/>';
  const BOWL = '<path d="M10.5 33C11.5 43.5 18 48.5 28 48.5H40C48.5 48.5 52 43 51.5 31" pathLength="100"/>';
  const GEM = 'M44 12.2L47.4 16.6L44 21L40.6 16.6Z';

  function mark(o) {
    o = o || {};
    const c = o.color || 'currentColor', sw = o.width || 2.6;
    const vb = o.square ? '0 0 64 64' : '8 10 46 41';
    return `<svg class="${o.cls || 'logo'}" viewBox="${vb}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">` +
      `${RING}${BOWL}<path class="gem" d="${GEM}" fill="${c}" stroke-width="1.2"/></svg>`;
  }
  return { mark };
});

/* Draws the app icon (the shop's mark, the letter «ف» as a ring with a diamond, in gold on wine) and writes
   build/icon.ico and build/icon.png. Run once with `node scripts/make-icon.js`; needs Playwright. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const Logo = require('../src/logo.js');

const root = path.join(__dirname, '..');
// Small icons get a heavier line so the mark still reads at 16 pixels.
const svg = size => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <defs>
    <radialGradient id="v" cx="35%" cy="25%" r="85%"><stop offset="0" stop-color="#7d2139"/><stop offset=".55" stop-color="#5c1428"/><stop offset="1" stop-color="#3a0c1a"/></radialGradient>
    <linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="52"><stop offset="0" stop-color="#f8e3a6"/><stop offset=".55" stop-color="#e0b55a"/><stop offset="1" stop-color="#b8862b"/></linearGradient>
  </defs>
  <rect x="8" y="8" width="240" height="240" rx="56" fill="url(#v)"/>
  ${Logo.mark({ color: 'url(#g)', width: size <= 24 ? 5 : size <= 48 ? 3.8 : 3 }).replace('<svg ', size <= 32 ? '<svg x="40" y="50" width="176" height="157" ' : '<svg x="50" y="58" width="156" height="139" ')}
</svg>`;

// An .ico file that holds PNG images (Windows Vista and later read these).
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach(({ size, buf }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(off, e + 12);
    off += buf.length;
  });
  return Buffer.concat([head, ...pngs.map(p => p.buf)]);
}

(async () => {
  const b = await chromium.launch();
  const pngs = [];
  for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(`<style>html,body{margin:0;background:transparent}body>svg{display:block;width:${size}px;height:${size}px}</style>${svg(size)}`);
    const buf = await p.screenshot({ omitBackground: true });
    if (size === 512) fs.writeFileSync(path.join(root, 'build', 'icon.png'), buf);
    else pngs.push({ size, buf });
    await p.close();
  }
  await b.close();
  fs.writeFileSync(path.join(root, 'build', 'icon.ico'), ico(pngs));
  console.log('build/icon.ico and build/icon.png written');
})();

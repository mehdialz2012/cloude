/* Draws the app icon (the word «طلا» in gold on wine velvet) and writes build/icon.ico and build/icon.png.
   Run once with `node scripts/make-icon.js`; needs Playwright, which only the developer machine has. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const font = path.join(root, 'src', 'fonts', 'lalezar-arabic-400-normal.woff2');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <defs>
    <radialGradient id="v" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#7a1f35"/><stop offset="1" stop-color="#3d0f1e"/></radialGradient>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dc95"/><stop offset=".55" stop-color="#d9a84a"/><stop offset="1" stop-color="#a8762a"/></linearGradient>
  </defs>
  <rect x="8" y="8" width="240" height="240" rx="52" fill="url(#v)"/>
  <rect x="22" y="22" width="212" height="212" rx="40" fill="none" stroke="url(#g)" stroke-width="6"/>
  <text x="128" y="170" text-anchor="middle" font-family="Lalezar" font-size="124" fill="url(#g)">طلا</text>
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
    await p.setContent(`<style>@font-face{font-family:Lalezar;src:url(data:font/woff2;base64,${fs.readFileSync(font).toString('base64')})}html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    await p.evaluate(() => document.fonts.ready);
    const buf = await p.screenshot({ omitBackground: true });
    if (size === 512) fs.writeFileSync(path.join(root, 'build', 'icon.png'), buf);
    else pngs.push({ size, buf });
    await p.close();
  }
  await b.close();
  fs.writeFileSync(path.join(root, 'build', 'icon.ico'), ico(pngs));
  console.log('build/icon.ico and build/icon.png written');
})();

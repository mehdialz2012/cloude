/* Builds the browser demo into web/: the app's own page and scripts, with demo/demo-api.js in place of
   the Electron bridge. Run: npm run demo. Open web/index.html from a local web server to try it. */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
const out = path.join(root, 'web');
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });

for (const f of ['app.css', 'invoice.css', 'fonts.css', 'core.js', 'guilloche.js', 'invoice.js', 'app.js']) fs.copyFileSync(path.join(src, f), path.join(out, f));
for (const f of fs.readdirSync(path.join(src, 'fonts'))) fs.copyFileSync(path.join(src, 'fonts', f), path.join(out, 'fonts', f));
fs.copyFileSync(path.join(root, 'demo', 'demo-api.js'), path.join(out, 'demo-api.js'));

let html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const swap = (a, b) => { if (!html.includes(a)) throw new Error('index.html changed, not found: ' + a); html = html.replace(a, b); };
// The host page sets its own content policy; the app's would block nothing here but is meant for Electron.
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '');
swap('<title>طلافروشی علی‌زاده</title>', '<title>طلافروشی علی‌زاده، نسخه‌ی نمایشی</title>\n<meta name="claude:search" content="Point-of-sale and bookkeeping app for a Persian gold shop, in Persian, right to left. Sell new gold by weight and wage, buy and sell second-hand and melted gold, run installment contracts, keep customer files, print A5 invoices with a guilloche security background, and see daily, monthly and yearly profit reports. A demo with sample data.">\n<meta name="viewport" content="width=device-width, initial-scale=1">');
swap('<script src="app.js"></script>', '<script src="demo-api.js"></script>\n<script src="app.js"></script>');
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('demo built in', out);

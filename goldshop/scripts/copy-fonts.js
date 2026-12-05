// Copies the Persian fonts from node_modules into src/fonts so the app works offline.
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'src', 'fonts');
fs.mkdirSync(out, { recursive: true });
const pick = [
  ['@fontsource/vazirmatn/files', /^vazirmatn-(arabic|latin)-(400|700|800)-normal\.woff2$/],
  ['@fontsource/lalezar/files', /^lalezar-(arabic|latin)-400-normal\.woff2$/],
];
for (const [dir, re] of pick) {
  const src = path.join(__dirname, '..', 'node_modules', dir);
  for (const f of fs.readdirSync(src)) if (re.test(f)) fs.copyFileSync(path.join(src, f), path.join(out, f));
}
console.log(fs.readdirSync(out).join('\n'));

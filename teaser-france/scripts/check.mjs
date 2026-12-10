#!/usr/bin/env node
/**
 * Sanity checks on src/config.ts: Persian texts, ZWNJ, timings, placeholder date.
 * Exit code 2 when the opening date is still a placeholder (blocks the final render).
 */
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const {TEXTS, TEXT_CUES, TITLE_CUES, VIDEO, SCENES} = await import(pathToFileURL(path.join(root, 'src/config.ts')).href);

let errors = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => {
  errors++;
  console.log(`  ✘ ${m}`);
};

// Words that must keep their zero-width non-joiner.
const ZWNJ = {line1: ['می‌شوند'], line2: ['چشم‌ها'], line4: ['می‌داند'], line6: ['می‌شود'], address: ['نی‌ریز']};
for (const [k, words] of Object.entries(ZWNJ))
  for (const w of words) (TEXTS[k].includes(w) ? ok : bad)(`${k}: «${w}» keeps U+200C`);
for (const [k, v] of Object.entries(TEXTS)) {
  if (/[يك]/.test(v)) bad(`${k}: contains Arabic ي/ك (use Persian ی/ک)`);
}
for (const [k, c] of Object.entries(TEXT_CUES)) (c.hold >= 2.5 ? ok : bad)(`${k}: fully visible ${c.hold.toFixed(2)} s (>= 2.5 s)`);
const endFull = (start) => VIDEO.durationInFrames / VIDEO.fps - (start + TITLE_CUES.lineFadeIn);
for (const k of ['line6', 'opening', 'address', 'tagline'])
  (endFull(TITLE_CUES[k]) >= 2.5 ? ok : bad)(`end title ${k}: fully visible ${endFull(TITLE_CUES[k]).toFixed(2)} s`);
const total = Object.values(SCENES).reduce((a, s) => a + (s.to - s.from), 0);
(total === VIDEO.durationInFrames ? ok : bad)(`scenes cover ${total} frames (${total / VIDEO.fps} s)`);

const placeholder = /\[[^\]]*\]/.test(TEXTS.openingLine);
if (placeholder) console.log(`\n  ⚠ Opening date is still a placeholder: «${TEXTS.openingLine}» — set it in src/config.ts (TEXTS.openingLine).`);
else ok(`opening line: «${TEXTS.openingLine}»`);
process.exit(errors ? 1 : placeholder ? 2 : 0);

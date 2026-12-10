#!/usr/bin/env node
/**
 * Render preview stills.
 *   node scripts/stills.mjs                    -> one still per scene into out/stills/ (+ out/cover.png)
 *   node scripts/stills.mjs 30 95 840 --out=dir  -> specific frames
 *   --scale=0.5 for quick half-size previews
 */
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition, openBrowser} from '@remotion/renderer';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {browserExecutable, glRenderer} from './render-env.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => {
  const a = args.find((x) => x.startsWith(`--${k}=`));
  return a ? a.split('=')[1] : d;
};
const frames = args.filter((a) => /^\d+$/.test(a)).map(Number);
const outDir = path.resolve(root, opt('out', 'out/stills'));
const scale = Number(opt('scale', '1'));

// Default: the key frame of every scene, chosen to show each scene at its best.
const DEFAULT = [
  ['s1_darkness', 96],
  ['s2_depths', 318],
  ['s3_fire', 520],
  ['s4_hands', 720],
  ['s5_brand_card', 1012],
  ['s6_crescendo', 1150],
  ['s7_opening', 1500],
  ['s8_title', 1795],
];
const COVER_FRAME = 1012;

const main = async () => {
  fs.mkdirSync(outDir, {recursive: true});
  const serveUrl = await bundle({entryPoint: path.join(root, 'src/index.ts'), publicDir: path.join(root, 'public')});
  const chromiumOptions = {gl: glRenderer()};
  const browser = await openBrowser('chrome', {browserExecutable: browserExecutable(), chromiumOptions});
  const composition = await selectComposition({serveUrl, id: 'Teaser', puppeteerInstance: browser, chromiumOptions, browserExecutable: browserExecutable()});
  const list = frames.length ? frames.map((f) => [`f${String(f).padStart(4, '0')}`, f]) : DEFAULT;
  for (const [name, frame] of list) {
    const output = path.join(outDir, `${name}.png`);
    const t0 = Date.now();
    await renderStill({
      serveUrl,
      composition,
      frame,
      output,
      imageFormat: 'png',
      scale,
      puppeteerInstance: browser,
      chromiumOptions,
      browserExecutable: browserExecutable(),
      timeoutInMilliseconds: 600000,
      overwrite: true,
    });
    console.log(`${output}  (frame ${frame}, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
  if (!frames.length) {
    const cover = path.join(root, 'out/cover.png');
    await renderStill({serveUrl, composition, frame: COVER_FRAME, output: cover, imageFormat: 'png', puppeteerInstance: browser, chromiumOptions, browserExecutable: browserExecutable(), overwrite: true, timeoutInMilliseconds: 600000});
    console.log(`${cover}  (cover, frame ${COVER_FRAME})`);
  }
  await browser.close({silent: true});
};
main().catch((e) => {
  console.error(e);
  process.exit(1);
});

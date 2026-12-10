#!/usr/bin/env node
/**
 * Full pipeline: check -> assets -> sound -> picture -> mux -> verify.
 *
 *   npm run render                 final render (refuses while the opening date is a placeholder)
 *   npm run render -- --draft      allow the placeholder date (writes the same file names)
 *   npm run render -- --only=s8    re-render only the end title and splice it into the last
 *                                  full render (fast: use after changing the date / end texts)
 *   --no-audio                     keep the existing out/audio/mix.wav
 *   --concurrency=N                parallel browser tabs (default: 2 on CPU, auto on GPU)
 */
import {bundle} from '@remotion/bundler';
import {openBrowser, renderMedia, selectComposition} from '@remotion/renderer';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {browserExecutable, glRenderer, hasGpu} from './render-env.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (k) => args.includes(`--${k}`);
const opt = (k, d) => {
  const a = args.find((x) => x.startsWith(`--${k}=`));
  return a ? a.split('=')[1] : d;
};
const run = (cmd, a, o = {}) => {
  const r = spawnSync(cmd, a, {cwd: root, stdio: 'inherit', ...o});
  return r.status ?? 1;
};
const must = (cmd, a) => {
  if (run(cmd, a) !== 0) {
    console.error(`\n✘ failed: ${cmd} ${a.join(' ')}`);
    process.exit(1);
  }
};

const {VIDEO, SCENES} = await import(pathToFileURL(path.join(root, 'src/config.ts')).href);
const OUT = path.join(root, 'out');
const TMP = path.join(OUT, 'tmp');
const FINAL = path.join(OUT, 'teaser_france_9x16.mp4');
const MIX = path.join(OUT, 'audio', 'mix.wav');
const FULL = path.join(TMP, 'video.mp4');
fs.mkdirSync(TMP, {recursive: true});

// 1. texts, timings and the opening date
console.log('\n▶ 1/6  checking texts and timings');
const chk = run('node', ['scripts/check.mjs']);
if (chk === 1) process.exit(1);
if (chk === 2 && !flag('draft')) {
  console.error('\n✘ The opening date is still a placeholder. Set TEXTS.openingLine in src/config.ts, or render a draft with --draft.');
  process.exit(2);
}

// 2. assets
console.log('\n▶ 2/6  assets');
must('node', ['scripts/prepare-assets.mjs']);

// 3. sound
if (!flag('no-audio')) {
  console.log('\n▶ 3/6  sound (procedural score + SFX, loudness)');
  must('node', ['scripts/export-config.mjs']);
  must('python3', ['scripts/audio/synth.py']);
  must('node', ['scripts/prepare-assets.mjs']);
} else console.log('\n▶ 3/6  sound: keeping out/audio/mix.wav');
if (!fs.existsSync(MIX)) {
  console.error('✘ out/audio/mix.wav is missing (run without --no-audio).');
  process.exit(1);
}

// 4. picture
const only = opt('only', null);
const range = only ? [SCENES[only].from, SCENES[only].to - 1] : null;
if (only && !SCENES[only]) {
  console.error(`✘ unknown scene ${only}`);
  process.exit(1);
}
if (only && !fs.existsSync(FULL)) {
  console.error('✘ --only needs a previous full render (out/tmp/video.mp4).');
  process.exit(1);
}
console.log(`\n▶ 4/6  picture${range ? ` (frames ${range[0]}–${range[1]})` : ''}  [GL: ${glRenderer()}]`);
const serveUrl = await bundle({entryPoint: path.join(root, 'src/index.ts'), publicDir: path.join(root, 'public')});
const chromiumOptions = {gl: glRenderer()};
const browser = await openBrowser('chrome', {browserExecutable: browserExecutable(), chromiumOptions});
const composition = await selectComposition({serveUrl, id: 'Teaser', puppeteerInstance: browser, chromiumOptions, browserExecutable: browserExecutable()});
const part = range ? path.join(TMP, `part_${only}.mp4`) : FULL;
const t0 = Date.now();
let last = 0;
await renderMedia({
  serveUrl,
  composition,
  codec: 'h264',
  crf: 10,
  pixelFormat: 'yuv420p',
  imageFormat: 'jpeg',
  jpegQuality: 95,
  muted: true,
  outputLocation: part,
  frameRange: range,
  overwrite: true,
  puppeteerInstance: browser,
  chromiumOptions,
  browserExecutable: browserExecutable(),
  concurrency: Number(opt('concurrency', hasGpu() ? 0 : 2)) || null,
  timeoutInMilliseconds: 600000,
  onProgress: ({renderedFrames, encodedFrames}) => {
    const now = Date.now();
    if (now - last > 15000) {
      last = now;
      const el = (now - t0) / 1000;
      const total = range ? range[1] - range[0] + 1 : VIDEO.durationInFrames;
      const eta = renderedFrames ? (el / renderedFrames) * (total - renderedFrames) : 0;
      console.log(`  ${renderedFrames}/${total} frames rendered, ${encodedFrames} encoded  (${el.toFixed(0)} s, ~${(eta / 60).toFixed(1)} min left)`);
    }
  },
});
await browser.close({silent: true});
console.log(`  picture done in ${((Date.now() - t0) / 60000).toFixed(1)} min`);

let video = FULL;
if (range) {
  // splice the re-rendered scene into the last full render
  video = path.join(TMP, 'video_spliced.mp4');
  const tail = range[1] + 1;
  const filter =
    `[0:v]trim=end_frame=${range[0]},setpts=PTS-STARTPTS[a];` +
    `[1:v]setpts=PTS-STARTPTS[b];` +
    (tail < VIDEO.durationInFrames ? `[0:v]trim=start_frame=${tail},setpts=PTS-STARTPTS[c];[a][b][c]concat=n=3:v=1:a=0[v]` : `[a][b]concat=n=2:v=1:a=0[v]`);
  must('ffmpeg', ['-v', 'error', '-y', '-i', FULL, '-i', part, '-filter_complex', filter, '-map', '[v]', '-c:v', 'libx264', '-crf', '10', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-r', String(VIDEO.fps), video]);
  fs.renameSync(video, FULL);
  video = FULL;
}

// 5. mux: final H.264 yuv420p + AAC 48 kHz stereo, exactly 60.0 s
console.log('\n▶ 5/6  mux');
const secs = (VIDEO.durationInFrames / VIDEO.fps).toFixed(3);
must('ffmpeg', [
  '-v', 'error', '-y',
  '-i', video,
  '-i', MIX,
  '-map', '0:v:0', '-map', '1:a:0',
  '-c:v', 'libx264', '-crf', '15', '-preset', 'slow', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-r', String(VIDEO.fps), '-g', String(VIDEO.fps * 2), '-bf', '2',
  '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
  '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2',
  '-t', secs,
  '-movflags', '+faststart',
  FINAL,
]);

// 6. verify
console.log('\n▶ 6/6  verify');
process.exit(run('node', ['scripts/verify.mjs', FINAL]));

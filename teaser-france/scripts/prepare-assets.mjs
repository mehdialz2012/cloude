#!/usr/bin/env node
/**
 * Detects the optional assets in ./assets, mirrors them into public/user-assets/
 * (what the Remotion bundle can see), probes footage with ffprobe, writes
 * public/user-assets/manifest.json and prints which shots use real assets and
 * which use procedural fallbacks. Runs automatically before every render.
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A = path.join(root, 'assets');
const PUB = path.join(root, 'public', 'user-assets');
fs.mkdirSync(PUB, {recursive: true});

const firstExisting = (dir, names) => {
  for (const n of names) {
    const p = path.join(A, dir, n);
    if (fs.existsSync(p) && fs.statSync(p).size > 0) return p;
  }
  return null;
};
const listMatching = (dir, re) => {
  const d = path.join(A, dir);
  if (!fs.existsSync(d)) return [];
  return fs
    .readdirSync(d)
    .filter((f) => re.test(f))
    .sort((a, b) => a.localeCompare(b, 'en', {numeric: true}))
    .map((f) => path.join(d, f));
};

const kept = new Set(['manifest.json']);
/** Copy into public/user-assets when new or changed; returns the public path. */
const mirror = (src, name) => {
  const dst = path.join(PUB, name);
  kept.add(name);
  const s = fs.statSync(src);
  const same = fs.existsSync(dst) && fs.statSync(dst).size === s.size && fs.statSync(dst).mtimeMs >= s.mtimeMs;
  if (!same) {
    fs.copyFileSync(src, dst);
    fs.utimesSync(dst, s.atime, s.mtime);
  }
  return `user-assets/${name}`;
};

const probe = (file) => {
  try {
    const out = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file], {encoding: 'utf8'});
    const j = JSON.parse(out);
    return {width: j.streams?.[0]?.width ?? 0, height: j.streams?.[0]?.height ?? 0, duration: Number(j.format?.duration ?? 0)};
  } catch {
    return null;
  }
};
const video = (src, name) => {
  if (!src) return null;
  const info = probe(src);
  if (!info || !info.width) {
    console.warn(`  ! ${path.relative(root, src)} could not be read by ffprobe — using the fallback`);
    return null;
  }
  return {src: mirror(src, name), ...info};
};

const logoSrc = firstExisting('brand', ['logo.svg', 'logo.png', 'logo.webp']);
const cardSrc = firstExisting('brand', ['card.jpg', 'card.jpeg', 'card.png', 'card.webp']);
const musicSrc = firstExisting('audio', ['music.wav', 'music.mp3', 'music.flac', 'music.m4a']);

const manifest = {
  logo: logoSrc ? mirror(logoSrc, `logo${path.extname(logoSrc).toLowerCase()}`) : null,
  card: cardSrc ? mirror(cardSrc, `card${path.extname(cardSrc).toLowerCase()}`) : null,
  hands: video(firstExisting('footage', ['hands.mp4', 'hands.mov']), 'hands.mp4'),
  shutter: video(firstExisting('footage', ['shutter.mp4', 'shutter.mov']), 'shutter.mp4'),
  jewelry: listMatching('footage', /^jewelry_.*\.(mp4|mov)$/i)
    .map((f, i) => video(f, `jewelry_${String(i + 1).padStart(2, '0')}.mp4`))
    .filter(Boolean),
  music: musicSrc ? path.relative(root, musicSrc) : null,
  mixAvailable: false,
};

// Audio mix for live preview in Remotion Studio (the final file is muxed separately).
const mix = path.join(root, 'out', 'audio', 'mix.wav');
if (fs.existsSync(mix)) {
  mirror(mix, 'mix.wav');
  manifest.mixAvailable = true;
}

// Remove stale mirrored files.
for (const f of fs.readdirSync(PUB)) if (!kept.has(f)) fs.rmSync(path.join(PUB, f), {force: true});
fs.writeFileSync(path.join(PUB, 'manifest.json'), JSON.stringify(manifest, null, 2));

// ---------------------------------------------------------------- report
const S6 = ['chain', 'bangle', 'ring', 'pendant', 'eye', 'chain2', 'ring2', 'bangle2', 'glint'];
const row = (label, ok, use, fallback) => `  ${ok ? '✔' : '·'} ${label.padEnd(28)} ${ok ? use : `missing -> ${fallback}`}`;
console.log('\nAsset report (assets/):');
console.log(row('brand/logo.svg|png', !!manifest.logo, 'card + end title use your logo', 'shop name set in Vazirmatn'));
console.log(row('brand/card.jpg|png', !!manifest.card, 'scene 5 card uses your card texture', 'minimal black card, gold-foil name'));
console.log(row('footage/hands.mp4', !!manifest.hands, `scene 4 uses real footage (${manifest.hands?.width}x${manifest.hands?.height})`, '3D slim bangle at the bench pin'));
console.log(row('footage/shutter.mp4', !!manifest.shutter, `scene 7 uses real footage (${manifest.shutter?.width}x${manifest.shutter?.height})`, 'procedural shutter + volumetric light'));
console.log(
  row(
    'footage/jewelry_*.mp4',
    manifest.jewelry.length > 0,
    `${manifest.jewelry.length} clip(s) replace scene 6 shots: ${S6.slice(0, manifest.jewelry.length).join(', ')}`,
    '3D chain, bangle, ring, pendant, eye',
  ),
);
console.log(row('audio/music.wav|mp3', !!manifest.music, 'replaces the synthesized score (SFX kept)', 'fully synthesized score'));
console.log(`  ${manifest.mixAvailable ? '✔' : '·'} out/audio/mix.wav            ${manifest.mixAvailable ? 'audible in Remotion Studio preview' : 'not built yet (npm run audio)'}\n`);

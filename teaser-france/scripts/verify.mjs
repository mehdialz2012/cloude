#!/usr/bin/env node
// Verifies the delivered file: 1080x1920, 30 fps, H.264 yuv420p, AAC 48 kHz stereo,
// 60.0 s, about -14 LUFS integrated, true peak <= -1 dBTP, and the two planned silences.
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.resolve(root, process.argv[2] ?? 'out/teaser_france_9x16.mp4');
const {VIDEO, CUES, AUDIO} = await import(pathToFileURL(path.join(root, 'src/config.ts')).href);

let errors = 0;
const ok = (c, m) => {
  if (!c) errors++;
  console.log(`  ${c ? '✔' : '✘'} ${m}`);
};

const probe = spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], {encoding: 'utf8'});
if (probe.status !== 0) {
  console.error(probe.stderr);
  process.exit(1);
}
const info = JSON.parse(probe.stdout);
const v = info.streams.find((s) => s.codec_type === 'video');
const a = info.streams.find((s) => s.codec_type === 'audio');
const dur = Number(info.format.duration);
const want = VIDEO.durationInFrames / VIDEO.fps;
console.log(`  ${path.relative(root, file)}  (${(Number(info.format.size) / 1e6).toFixed(1)} MB)`);
ok(v && v.width === VIDEO.width && v.height === VIDEO.height, `video ${v?.width}x${v?.height}`);
ok(v && v.codec_name === 'h264' && v.pix_fmt === 'yuv420p', `codec ${v?.codec_name} ${v?.pix_fmt} (${v?.profile})`);
ok(v && v.r_frame_rate === `${VIDEO.fps}/1`, `frame rate ${v?.r_frame_rate}`);
ok(v && Number(v.nb_frames) === VIDEO.durationInFrames, `frames ${v?.nb_frames}`);
ok(a && a.codec_name === 'aac' && Number(a.sample_rate) === 48000 && a.channels === 2, `audio ${a?.codec_name} ${a?.sample_rate} Hz, ${a?.channels} ch`);
ok(Math.abs(dur - want) < 0.011, `duration ${dur.toFixed(3)} s (video stream ${Number(v?.duration).toFixed(3)} s)`);

const eb = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-map', '0:a', '-af', 'ebur128=peak=true', '-f', 'null', '-'], {encoding: 'utf8'});
const s = eb.stderr.slice(eb.stderr.lastIndexOf('Summary:'));
const I = Number(/I:\s+(-?[\d.]+) LUFS/.exec(s)?.[1]);
const TP = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(s.slice(s.indexOf('True peak')))?.[1]);
const LRA = Number(/LRA:\s+(-?[\d.]+) LU/.exec(s)?.[1]);
ok(Math.abs(I - AUDIO.targetLufs) <= 0.5, `integrated loudness ${I} LUFS (target ${AUDIO.targetLufs})`);
ok(TP <= -1.0, `true peak ${TP} dBTP (<= -1.0)`);
console.log(`    loudness range ${LRA} LU`);

// planned silences (inner window: AAC frames may smear a few ms around the cuts)
for (const [t0, t1, name] of [
  [CUES.slip, CUES.impact, 'scene-5 drop silence'],
  [CUES.blackout[0], CUES.blackout[1], '1 s blackout'],
]) {
  const r = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-ss', String(t0 + 0.03), '-t', String(t1 - t0 - 0.06), '-i', file, '-map', '0:a', '-af', 'astats=metadata=0:reset=0', '-f', 'null', '-'],
    {encoding: 'utf8'},
  );
  const pk = /Overall[\s\S]*?Peak level dB:\s+(-?[\w.]+)/.exec(r.stderr)?.[1];
  const silent = pk === '-inf' || Number(pk) < -90;
  ok(silent, `${name} ${t0}–${t1} s: peak ${pk} dBFS`);
  // and the picture is black there for the blackout
}
const bl = spawnSync(
  'ffmpeg',
  ['-hide_banner', '-nostats', '-ss', String(CUES.blackout[0] + 0.05), '-t', '0.9', '-i', file, '-map', '0:v', '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YMAX', '-f', 'null', '-'],
  {encoding: 'utf8'},
);
const ymax = Math.max(...[...bl.stderr.matchAll(/YMAX=(\d+)/g)].map((m) => Number(m[1])));
ok(ymax <= 20, `blackout picture is black (max luma ${ymax})`);

console.log(errors ? `\n✘ ${errors} check(s) failed` : '\n✔ all checks passed');
process.exit(errors ? 1 : 0);

#!/usr/bin/env node
// Exports src/config.ts to build/config.json for the Python sound engine.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = await import(pathToFileURL(path.join(root, 'src/config.ts')).href);
const out = path.join(root, 'build', 'config.json');
fs.mkdirSync(path.dirname(out), {recursive: true});
const {VIDEO, SCENES, CUES, TEXT_CUES, TITLE_CUES, AUDIO, BLACK_KEYS} = cfg;
fs.writeFileSync(out, JSON.stringify({VIDEO, SCENES, CUES, TEXT_CUES, TITLE_CUES, AUDIO, BLACK_KEYS}, null, 2));
console.log(`wrote ${path.relative(root, out)}`);

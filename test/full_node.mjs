// brazuca-nx-installer: the page's whole build (lib/install.js) in Node, into a zip:
//   node test/full_node.mjs <disc image or game folder> <title update, or a zip of them> <out.zip>
//   node test/full_node.mjs --update-only <out.zip>
// and, with either, --dlc=<package, or a zip of them> for each optional download.
// Then test/check_zip.py compares the zip with what it was made from. The zips hold the game's files: never share them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPackage, sha256 } from '../lib/install.js';
import { downloads, gameFiles, updates } from '../tools/files.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const updateOnly = process.argv.includes('--update-only');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--')), out = args.at(-1);
if (args.length !== (updateOnly ? 1 : 3)) { console.error('usage: see the top of this file'); process.exit(2); }
const json = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const fd = fs.openSync(out, 'w'), began = performance.now();
const say = (t) => console.log(`[${((performance.now() - began) / 1000).toFixed(0).padStart(4)} s] ${t}`);
let shown = 0;
const report = await buildPackage({
  game: json('game.json'), manifest: json('release/manifest.json'), updateOnly,
  dlc: await downloads(process.argv.flatMap((a) => (a.startsWith('--dlc=') ? a.slice(6) : [])), json('game.json')),
  files: updateOnly ? [] : await gameFiles(args[0]), updates: updateOnly ? [] : await updates(args[1]),
  fetchRelease: async (name, hash) => {
    const bytes = new Uint8Array(fs.readFileSync(path.join(root, 'release', name)));
    if (await sha256(bytes) !== hash) throw new Error(`release/${name} is not the one the manifest names`);
    return bytes;
  },
  sink: { write: async (b) => { let at = 0; while (at < b.length) at += fs.writeSync(fd, b, at); }, close: async () => fs.closeSync(fd) },
  events: { log: say, progress: (f) => { if (f - shown >= 0.1) { shown = f; say(`${Math.round(f * 100)} %`); } } },
});
say(`${out}: ${report.size.toLocaleString('en-US')} bytes, ${report.files} files`);

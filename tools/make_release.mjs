// brazuca-nx-installer: fills release/ for one version of the port.
//
//   node tools/make_release.mjs --port=<brazuca-nx> --nro=<the NRO> --version=1.0.0 --licenses=<LICENSES.txt>
//        --ready=<file> ... --update=<the title updates' zip> --disc="<edition>|<media ID>|<disc image or folder>" ...
//
// Without --update and --disc, the discs of the last manifest.json are kept: a new build of the port changes none of them.
//
// Writes the NRO and every --ready file (deko3d_shaders.bin, its .idx, pipeline_list.bin: a console's own, made with this
// build's shader compiler) as release/<name>.gz, LICENSES.txt as it is, and manifest.json: the files with their SHA-256
// (packed and unpacked) and, for each edition of the disc, its default.xex's SHA-256, its files with their sizes and its
// title update. The page refuses any other copy (lib/game_check.js, lib/update.js).
// After renut_nx_ultimate_installer's tools/make_release.py (ChanseyIsTheBest, GPL-3.0).
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../lib/install.js';
import { gameFiles, updates } from './files.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), release = path.join(root, 'release');
const every = (k) => process.argv.slice(2).filter((a) => a.startsWith(`--${k}=`)).map((a) => a.slice(k.length + 3));
const one = (k) => { const [v] = every(k); if (!v) throw new Error(`--${k}= is missing`); return v; };
const game = JSON.parse(fs.readFileSync(path.join(root, 'game.json'), 'utf8'));
const skip = game.skip.map((p) => new RegExp(`^(?:${p})$`, 'i'));
const count = (n) => n.toLocaleString('en-US');

// The console starts its shader cache over when the file's tag is not its program's: every shader compiled again.
const renderer = fs.readFileSync(path.join(one('port'), 'app/src/renut_engine/gpu/banjo_renut_deko3d.cpp'), 'utf8');
const tag = /constexpr char kCacheTag\[16\] = "([^"]+)"/.exec(renderer)[1];

const keep = !every('disc').length && !every('update').length;
const manifest = { version: one('version'), files: [], discs: keep ? JSON.parse(fs.readFileSync(path.join(release, 'manifest.json'), 'utf8')).discs : [] };
if (keep && !manifest.discs.length) throw new Error('--disc= is missing, and the last manifest has none');
async function add(source, name) {
  const bytes = fs.readFileSync(source);
  if (/^deko3d_shaders\.bin/.test(name) && bytes.indexOf(`${tag}\0`, 0, 'latin1') !== 8) {
    throw new Error(`${source} has not the port's tag (${tag})`);
  }
  const packed = gzipSync(bytes, { level: 9 });
  if (packed.length > 95e6) throw new Error(`${name}.gz is ${count(packed.length)} bytes: GitHub takes no file over 100 MB`);
  fs.writeFileSync(path.join(release, `${name}.gz`), packed);
  manifest.files.push({ path: name, source: `${name}.gz`, gzip: true, sha256: await sha256(packed), unpacked_sha256: await sha256(bytes) });
  console.log(`${name}: ${count(bytes.length)} bytes, ${count(packed.length)} packed`);
}
await add(one('nro'), game.nro);
for (const f of every('ready')) await add(f, path.basename(f));
const licenses = fs.readFileSync(one('licenses'));
fs.writeFileSync(path.join(release, 'LICENSES.txt'), licenses);
manifest.files.push({ path: 'LICENSES.txt', source: 'LICENSES.txt', sha256: await sha256(licenses) });

const known = keep ? [] : await updates(one('update'));  // each made for one disc, named by its media ID
for (const spec of every('disc')) {
  const [edition, media, at] = spec.split('|');
  const files = await gameFiles(at), xex = files.find((f) => f.path.toLowerCase() === 'default.xex');
  const sizes = files.filter((f) => !skip.some((r) => r.test(f.path))).map((f) => [f.path, f.size])
    .sort(([a], [b]) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));
  const mine = known.find((u) => u.media === media.toUpperCase());
  if (!mine) throw new Error(`${edition}: no title update for media ${media}`);
  const xexp = mine.files.find((f) => f.path.toLowerCase() === 'default.xexp'), bytes = await xex.read(0, xex.size);
  if (mediaId(bytes) !== media.toUpperCase()) throw new Error(`${edition}: its media ID is ${mediaId(bytes)}, not ${media}`);
  manifest.discs.push({
    edition, media_id: media.toUpperCase(), xex_sha256: await sha256(bytes), game_files: Object.fromEntries(sizes),
    update: { xexp_sha256: await sha256(await xexp.read(0, xexp.size)), files: Object.fromEntries(mine.files.filter((f) => !/^default\.xexp$/i.test(f.path)).map((f) => [f.path, f.size])) },
  });
  console.log(`${edition} (${media}): ${sizes.length} files, ${count(sizes.reduce((n, [, s]) => n + s, 0))} bytes`);
}
fs.writeFileSync(path.join(release, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);
console.log(`release/manifest.json: version ${manifest.version}, ${manifest.discs.length} discs`);

// The media ID in an XEX2's optional header 0x00040006 (the execution info).
function mediaId(xex) {
  const v = new DataView(xex.buffer, xex.byteOffset, xex.byteLength);
  for (let i = 0; i < v.getUint32(0x14); i++) {
    if (v.getUint32(0x18 + i * 8) === 0x00040006) return v.getUint32(v.getUint32(0x1c + i * 8)).toString(16).toUpperCase().padStart(8, '0');
  }
  return '';
}

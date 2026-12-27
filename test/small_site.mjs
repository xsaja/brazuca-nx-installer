// brazuca-nx-installer: a copy of the page with a release of a few KB and a disc of a few files, to try the whole page in a
// browser in seconds:
//   node test/small_site.mjs <a zip of the title updates> <out folder> <the Squads package> <the Assets package>
// Writes <out>/site (the page, its release/ made up here) and <out>/files (disc.iso, other.iso: a disc the page does not
// know, short.iso: one with a file missing, updates.zip, squads.bin, assets.bin, both of them in dlc.zip, and
// store.bin: a store package made up from one of them) and <out>/disc (the disc's files, for test/check_zip.py). Then
//   python serve.py 8195 <out>/site --test-files <out>/files --test-out <out>/page.zip
// and run test/small_page.js in the page, which gives it those files (they are at /_test/). The update is the real one: the made-up disc asks for it.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../lib/install.js';
import { ZipWriter } from '../lib/zip.js';
import { updates } from '../tools/files.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), [tu, out, squads, assets] = process.argv.slice(2);
const site = path.join(out, 'site'), files = path.join(out, 'files'), release = path.join(site, 'release');
for (const d of [release, files]) fs.mkdirSync(d, { recursive: true });
for (const n of ['index.html', 'style.css', 'app.js', 'texts.js', 'look.js', 'worker.js', 'sw.js', 'game.json', 'lib', 'img', 'fonts']) {
  fs.cpSync(path.join(root, n), path.join(site, n), { recursive: true });
}

// A disc image (lib/xiso.js says how one is laid out): each directory's entries as a list down their right branches.
function xiso(tree) {
  const parts = new Map();
  let next = 40;
  const place = (bytes) => { const at = next; parts.set(at, bytes); next += Math.max(1, Math.ceil(bytes.length / 2048)); return at; };
  const folder = (node) => {
    const entries = Object.entries(node).map(([name, v]) => {
      const inner = v instanceof Uint8Array ? { at: place(v), size: v.length, kind: 0x80 } : { ...folder(v), kind: 0x10 };
      return { name: Buffer.from(name, 'latin1'), ...inner };
    });
    const table = Buffer.alloc(2048, 0xff);
    let at = 0;
    entries.forEach((e, i) => {
      const end = (at + 14 + e.name.length + 3) & ~3;
      table.writeUInt16LE(0, at);
      table.writeUInt16LE(i + 1 < entries.length ? end / 4 : 0, at + 2);
      table.writeUInt32LE(e.at, at + 4);
      table.writeUInt32LE(e.size, at + 8);
      table[at + 12] = e.kind;
      table[at + 13] = e.name.length;
      e.name.copy(table, at + 14);
      at = end;
    });
    return { at: place(table), size: 2048 };
  };
  const top = folder(tree), image = Buffer.alloc(next * 2048);
  image.write('MICROSOFT*XBOX*MEDIA', 0x10000, 'latin1');
  image.writeUInt32LE(top.at, 0x10014);
  image.writeUInt32LE(top.size, 0x10018);
  for (const [sector, bytes] of parts) Buffer.from(bytes).copy(image, sector * 2048);
  return image;
}
const noise = (n, seed) => { const b = new Uint8Array(n); let x = seed; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; b[i] = x >>> 16; } return b; };
const disc = { 'default.xex': noise(70001, 7), 'data1.big': noise(9 << 20, 3), nxeart: noise(99, 2), $SystemUpdate: { 'system.xex': noise(500, 9) },
  data: { loc: { 'locale.big': noise(12345, 5) }, 'empty.bin': new Uint8Array(0) } };
const { data: _, ...short } = disc;
(function write(node, at) {  // the same files as a folder, for test/check_zip.py
  fs.mkdirSync(at, { recursive: true });
  for (const [name, v] of Object.entries(node)) if (v instanceof Uint8Array) fs.writeFileSync(path.join(at, name), v); else write(v, path.join(at, name));
})(disc, path.join(out, 'disc'));
fs.writeFileSync(path.join(files, 'disc.iso'), xiso(disc));
fs.writeFileSync(path.join(files, 'short.iso'), xiso(short));
fs.writeFileSync(path.join(files, 'other.iso'), xiso({ ...disc, 'default.xex': noise(70001, 8) }));
fs.copyFileSync(tu, path.join(files, 'updates.zip'));
fs.copyFileSync(squads, path.join(files, 'squads.bin'));
fs.copyFileSync(assets, path.join(files, 'assets.bin'));
const store = fs.readFileSync(assets);
store.writeUInt32BE(2, 0x344);
Buffer.from('Store pack\0', 'utf16le').swap16().copy(store, 0x411);
fs.writeFileSync(path.join(files, 'store.bin'), store);
const both = [], zip = new ZipWriter({ write: async (b) => { both.push(b.slice()); }, close: async () => {} });
for (const f of [squads, assets]) await zip.addBytes(`DLC/${path.basename(f)}`, new Uint8Array(fs.readFileSync(f)));
await zip.finish();
fs.writeFileSync(path.join(files, 'dlc.zip'), Buffer.concat(both));
fs.copyFileSync(path.join(root, 'test', 'small_page.js'), path.join(files, 'small_page.js'));

const manifest = { version: '0.0.0', files: [], discs: [] };
for (const [name, bytes, gzip] of [['brazuca-nx.nro', noise(3 << 20, 11), true], ['deko3d_shaders.bin', noise(5000, 12), true], ['LICENSES.txt', noise(100, 13), false]]) {
  const stored = gzip ? gzipSync(bytes) : bytes, source = gzip ? `${name}.gz` : name;
  fs.writeFileSync(path.join(release, source), stored);
  manifest.files.push({ path: name, source, ...(gzip ? { gzip: true, unpacked_sha256: await sha256(bytes) } : {}), sha256: await sha256(stored) });
}
for (const [i, u] of (await updates(tu)).entries()) {
  const xexp = u.files.find((f) => f.path === 'default.xexp');
  manifest.discs.push({ edition: i ? `Another (${i})` : 'Small (Test)', media_id: u.media,
    xex_sha256: i ? `${i}`.repeat(64) : await sha256(disc['default.xex']),
    game_files: { 'data/empty.bin': 0, 'data/loc/locale.big': 12345, 'data1.big': 9 << 20, 'default.xex': 70001 },
    update: { xexp_sha256: await sha256(await xexp.read(0, xexp.size)), files: Object.fromEntries(u.files.filter((f) => f !== xexp).map((f) => [f.path, f.size])) } });
}
fs.writeFileSync(path.join(release, 'manifest.json'), JSON.stringify(manifest));
console.log(`${out}: the disc's update is media ${manifest.discs[0].media_id}`);

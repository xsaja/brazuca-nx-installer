// brazuca-nx-installer: lib/update.js, lib/stfs.js and lib/unzip.js on the real title updates (a zip of the four):
//   node test/update_node.mjs <zip> [<folder with each one extracted, by media ID>]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickUpdate, readUpdates } from '../lib/update.js';
import { folderFiles, updates } from '../tools/files.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), [zip, extracted] = process.argv.slice(2);
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'release', 'manifest.json'), 'utf8'));
let bad = 0;
const ok = (test, what) => { console.log(`${test ? 'ok ' : 'BAD'} ${what}`); bad += !test; };
const all = await updates(zip), bytes = async (f) => Buffer.from(await f.read(0, f.size));
ok(all.length === manifest.discs.length, `${all.length} updates in the zip`);
for (const disc of manifest.discs) {
  const { update } = await pickUpdate(manifest, disc, all);
  ok(update?.length === 1 + Object.keys(disc.update.files).length, `${disc.edition}: its own, ${update?.length} files`);
  const other = await pickUpdate(manifest, disc, all.filter((u) => u.media !== disc.media_id).slice(0, 1));
  ok(other.key === 'other' && other.media !== disc.media_id, `${disc.edition}: another edition's (${other.media}) is told apart`);
  if (!extracted) continue;
  const same = folderFiles(path.join(extracted, disc.media_id));
  const equal = await Promise.all(same.map(async (f) => (await bytes(f)).equals(await bytes(update.find((u) => u.path === f.path)))));
  ok(same.length === update.length && equal.every(Boolean), `${disc.edition}: the same bytes as the ones extracted by another tool`);
}
const [disc] = manifest.discs, mine = all.find((u) => u.media === disc.media_id);
const cut = { media: mine.media, files: mine.files.filter((f) => f.path !== 'patch.big') };
ok((await pickUpdate(manifest, disc, [cut])).key === 'damaged', 'one without a file');
ok((await pickUpdate(manifest, disc, [])).key === 'none', 'none given');
ok((await pickUpdate(manifest, disc, [{ media: '', files: [] }])).key === 'unknown', 'a package that is not an update');
const junk = new Uint8Array(9999);
ok((await readUpdates(async (o, n) => junk.subarray(o, o + n), junk.length)).length === 0, 'a file that is neither a package nor a zip');
process.exit(bad ? 1 : 0);

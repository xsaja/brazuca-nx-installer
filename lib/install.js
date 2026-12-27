// brazuca-nx-installer: the whole package, from the player's disc and title update to the zip. The page's worker
// (worker.js) and the Node test (test/full_node.mjs) both run this, so what the test checks is what the page does.
// From renut_nx_ultimate_installer's lib/install.js (ChanseyIsTheBest, GPL-3.0), with the parts this port uses: the game's
// files go in as they are, and its shader files come ready made with the release.
//   1. the disc: default.xex's SHA-256 names its edition (release/manifest.json "discs"); the copy must be whole;
//   2. the title update: each edition has its own (lib/update.js), and the code is the updated game's;
//   3. the zip: the program and the release's files, checked; the game's files in game_root/, the update's in update/, and
//      the optional downloads the player gave (lib/dlc.js), each where the port reads it.
import { checkGameFiles, describeProblems, optionalPaths } from './game_check.js';
import { pickUpdate } from './update.js';
import { ZipWriter } from './zip.js';

export async function sha256(bytes) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

// A release file stored as one gzip member (GitHub takes no file over 100 MB).
async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function* chunks(file, size = 8 << 20) {
  for (let at = 0; at < file.size; at += size) yield await file.read(at, Math.min(size, file.size - at));
}

// The edition of release/manifest.json these files are, or throws.
export async function findDisc(manifest, files, game) {
  const xex = files.find((f) => f.path.toLowerCase() === 'default.xex');
  if (!xex) throw new Error('no default.xex: choose the disc image, or the folder the disc was extracted to');
  const hash = await sha256(await xex.read(0, xex.size));
  const disc = manifest.discs.find((d) => d.xex_sha256 === hash);
  if (!disc) throw new Error(`this default.xex is not one this release supports (SHA-256 ${hash})`);
  const problems = describeProblems(checkGameFiles(files, disc.game_files, optionalPaths(game)));
  if (problems) throw new Error(problems);
  return disc;
}

// game: game.json; manifest: release/manifest.json; files: the game's, [{ path, size, read(offset, length) }];
// updates: the title updates the player gave (lib/update.js readUpdates); dlc: the optional downloads (lib/dlc.js); fetchRelease(name, sha256) -> bytes, checked;
// sink: { write(bytes), close() }. updateOnly: no game files (and none read): the zip is what a new version replaces, for
// a card that has the game. events: { log(text), progress(fraction), start(the zip's size, nearly) }.
export async function buildPackage({ game, manifest, files, updates = [], dlc = [], fetchRelease, sink, updateOnly = false, events }) {
  const { log = () => {}, progress = () => {}, start = () => {} } = events || {};
  const root = `switch/${game.package}`;
  let disc = null, update = null, own = [];
  if (!updateOnly) {
    disc = await findDisc(manifest, files, game);
    const picked = await pickUpdate(manifest, disc, updates);
    if (!picked.update) throw new Error(`the title update of this disc is needed (${picked.key})`);
    update = picked.update;
    const skip = (game.skip || []).map((p) => new RegExp(`^(?:${p})$`, 'i'));
    own = files.filter((f) => !skip.some((r) => r.test(f.path)));
    log(`The disc: ${disc.edition} (media ${disc.media_id}), ${own.length} files. Its update: ${update.length} files.`);
  }

  log('Downloading the program and its files...');
  const release = [];
  for (const f of manifest.files) {
    let bytes = await fetchRelease(f.source, f.sha256);
    if (f.gzip) {
      bytes = await gunzip(bytes);
      if (await sha256(bytes) !== f.unpacked_sha256) throw new Error(`release/${f.source} did not unpack as it should`);
    }
    release.push({ path: f.path, bytes });
  }

  const total = [...release.map((f) => f.bytes.length), ...own.map((f) => f.size), ...(update || []).map((f) => f.size), ...dlc.map((f) => f.size)]
    .reduce((a, b) => a + b, 0);
  start(total);
  let done = 0;
  const counted = (c) => { done += c.length; progress(done / total); };
  const zip = new ZipWriter(sink);
  for (const f of release) { await zip.addBytes(`${root}/${f.path}`, f.bytes); counted(f.bytes); }
  for (const f of update || []) await zip.addFile(`${root}/${game.update}/${f.path}`, f.size, chunks(f), counted);
  for (const f of dlc) await zip.addFile(`${root}/${f.path}`, f.size, chunks(f), counted);
  for (const f of own) await zip.addFile(`${root}/game_root/${f.path}`, f.size, chunks(f), counted);
  const size = await zip.finish();
  if (dlc.length) log(`Optional downloads: ${dlc.map((f) => f.name).join(', ')}.`);
  log(updateOnly ? 'Update only: the game files on the SD card stay as they are.' : 'The zip is whole.');
  return { size, disc: disc && disc.media_id, files: release.length + own.length + (update || []).length + dlc.length };
}

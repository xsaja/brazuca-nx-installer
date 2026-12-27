// brazuca-nx-installer: the game's title update, which the player gives too (this port is the updated game's code). Each
// edition of the disc has its own: release/manifest.json "discs"[].update names it by its default.xexp's SHA-256 and every
// file with its size. The player gives the Xbox 360 package (a file named TU_..., lib/stfs.js) or a zip that holds one or
// several of them (lib/unzip.js): the one of their disc is found among them.
// From renut_nx_ultimate_installer's lib/update.js (blur-nx-installer's, ChanseyIsTheBest, GPL-3.0). There default.xexp goes
// to game_root/; this port reads the whole update, as it comes, from update/.
import { readStfs } from './stfs.js';
import { listZip } from './unzip.js';

const hex = (d) => Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');

const package_ = ({ mediaId, files }) => ({ media: mediaId, files: files.map(lazy) });

// Reads each of a package's files whole, once: an update's are small.
function lazy(file) {
  let whole = null;
  return { path: file.path.replace(/\\/g, '/'), size: file.size, read: async (offset, length) => {
    whole ??= await file.read();
    return whole.subarray(offset, offset + length);
  } };
}

// The updates in one file the player chose: [{ media (the disc edition's ID), files: [{ path, size, read(offset, length) }] }],
// one per package; empty when there is none. read(offset, length) -> Uint8Array.
export async function readUpdates(read, size) {
  if (size < 0x1000) return [];
  const magic = String.fromCharCode(...await read(0, 4));
  if (magic === 'LIVE' || magic === 'PIRS' || magic === 'CON ') return [package_(await readStfs(read, size))];
  if (magic !== 'PK\x03\x04') return [];
  const found = [];
  for (const entry of await listZip(read, size)) {
    if (entry.size < 0x1000 || entry.size > (64 << 20)) continue;  // an update is a few MB
    const bytes = await entry.read();
    if (!/^(LIVE|PIRS|CON )/.test(String.fromCharCode(...bytes.subarray(0, 4)))) continue;
    const inside = async (offset, length) => bytes.subarray(offset, offset + length);
    found.push(package_(await readStfs(inside, bytes.length)));
  }
  return found;
}

// The update of this disc among the player's: { update: [files] }, or { key, media } with what is wrong: 'none' (no
// update at all), 'other' (another edition's: media is its ID), 'unknown' or 'damaged'.
export async function pickUpdate(manifest, disc, updates) {
  let wrong = { key: 'none' };
  for (const { files } of updates) {
    const xexp = files.find((f) => f.path.toLowerCase() === 'default.xexp');
    if (!xexp) { if (wrong.key === 'none') wrong = { key: 'unknown' }; continue; }
    const hash = hex(await crypto.subtle.digest('SHA-256', await xexp.read(0, xexp.size)));
    if (hash !== disc.update.xexp_sha256) {
      const other = manifest.discs.find((d) => d.update.xexp_sha256 === hash);
      wrong = other ? { key: 'other', media: other.media_id } : { key: 'unknown' };
      continue;
    }
    const sizes = new Map(files.map((f) => [f.path.toLowerCase(), f.size]));
    const whole = Object.entries(disc.update.files).every(([path, size]) => sizes.get(path.toLowerCase()) === size);
    if (whole) return { update: files.filter((f) => f === xexp || Object.keys(disc.update.files).some((p) => p.toLowerCase() === f.path.toLowerCase())) };
    wrong = { key: 'damaged' };
  }
  return wrong;
}

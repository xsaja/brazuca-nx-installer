// brazuca-nx-installer: the game's optional downloads, which the player may give too. Two kinds of Xbox 360 package
// (lib/stfs.js), each alone or in a zip (lib/unzip.js):
//   content type 1, "Squads <date>" and "Assets <date>": what EA's servers gave the game, kept by it as saved data (the last
//     ones are from 15 July 2014). The game opens the newest by itself at every start. The port keeps saved data unpacked,
//     in its profile's folder (game.json "saves"): <package>/<package>. The player's own saves have other names, so none is
//     replaced; and no other saved data is taken from here;
//   content type 2, the store's: copied whole to dlc/, where the port's base reads it in place.
import { readStfs } from './stfs.js';
import { listZip } from './unzip.js';

const TITLE = 0x454109D4, SAVED = 1, STORE = 2, UPDATE = 0xB0000;
const MOST = 1 << 30;  // of a zip's entries

// One package: { item: { kind ('squads', 'assets' or 'store'), name, date (YYYY-MM-DD, or null), path, size,
// read(offset, length) } }, path being from the port's folder; or { key } with what is wrong: 'none' or 'update'.
async function readPackage(read, size, fileName, game) {
  const p = await readStfs(read, size);
  if (p.titleId !== TITLE) return { key: 'none' };
  if (p.contentType === UPDATE) return { key: 'update' };
  if (p.contentType === STORE) {
    return { item: { kind: 'store', name: p.name || fileName, date: null, path: `dlc/${fileName}`, size, read } };
  }
  const [file] = p.files, is = file && /^(Squads|Assets) (\d{4})(\d\d)(\d\d)\w*$/.exec(file.path);
  if (p.contentType !== SAVED || p.files.length !== 1 || !is) return { key: 'none' };
  const bytes = await file.read();  // small (Squads is 1.7 MB); the game's own mark is at its start
  if (new TextDecoder('latin1').decode(bytes.subarray(0, 15)) !== `SaveType_${is[1]}`) return { key: 'none' };
  return { item: { kind: is[1].toLowerCase(), name: file.path, date: `${is[2]}-${is[3]}-${is[4]}`,
    path: `${game.saves}/${file.path}/${file.path}`, size: bytes.length, read: async (o, n) => bytes.subarray(o, o + n) } };
}

// What one file the player chose holds: { items, key }: key says what is wrong when there is no item: 'none', 'update' (it
// is the title update) or 'packed' (a .7z or .rar, which this page does not open).
export async function readDlc(read, size, fileName, game) {
  if (size < 0x1000) return { items: [], key: 'none' };
  const magic = new TextDecoder('latin1').decode(await read(0, 4));
  if (magic === '7z\xBC\xAF' || magic === 'Rar!') return { items: [], key: 'packed' };
  const found = [];
  if (/^(LIVE|PIRS|CON )$/.test(magic)) found.push(await readPackage(read, size, fileName, game));
  else if (magic === 'PK\x03\x04') {
    for (const entry of await listZip(read, size)) {
      if (entry.size < 0x1000 || entry.size > MOST) continue;
      const bytes = await entry.read();
      if (!/^(LIVE|PIRS|CON )$/.test(new TextDecoder('latin1').decode(bytes.subarray(0, 4)))) continue;
      found.push(await readPackage(async (o, n) => bytes.subarray(o, o + n), bytes.length, entry.path.split('/').pop(), game));
    }
  }
  const items = found.flatMap((f) => f.item || []);
  return { items, key: items.length ? null : found.find((f) => f.key === 'update')?.key || 'none' };
}

// The items of several files, one per place (the last one given stays).
export const mergeDlc = (items) => [...new Map(items.map((i) => [i.path, i])).values()];

// The files of a disc image, a folder or a package as the page sees them, for Node (tools/, test/).
import fs from 'node:fs';
import path from 'node:path';
import { listXiso } from '../lib/xiso.js';
import { readUpdates } from '../lib/update.js';
import { mergeDlc, readDlc } from '../lib/dlc.js';

export function reader(name, start = 0) {
  const fd = fs.openSync(name, 'r');
  return async (offset, length) => {
    const buffer = Buffer.alloc(length);
    const n = fs.readSync(fd, buffer, 0, length, start + offset);
    return new Uint8Array(buffer.buffer, buffer.byteOffset, n);
  };
}

export function folderFiles(dir) {
  return fs.readdirSync(dir, { recursive: true }).map(String).filter((p) => fs.statSync(path.join(dir, p)).isFile()).sort()
    .map((p) => {
      const full = path.join(dir, p);
      let read = null;
      return { path: p.split(path.sep).join('/'), size: fs.statSync(full).size, read: (o, n) => (read ??= reader(full))(o, n) };
    });
}

// The game: a disc image (.iso) or a folder.
export async function gameFiles(at) {
  if (fs.statSync(at).isDirectory()) return folderFiles(at);
  const read = reader(at), files = await listXiso(read, fs.statSync(at).size);
  if (!files) throw new Error(`${at}: not an Xbox 360 disc image`);
  return files.map((f) => ({ path: f.path, size: f.size, read: (o, n) => read(f.offset + o, n) }));
}

// The title updates: a package, a zip of them, or a folder one was extracted to.
export async function updates(at) {
  if (fs.statSync(at).isDirectory()) return [{ media: '', files: folderFiles(at) }];
  return readUpdates(reader(at), fs.statSync(at).size);
}

// The optional downloads in some packages, or zips of them; game: game.json.
export async function downloads(names, game) {
  const all = [];
  for (const n of names) {
    const { items, key } = await readDlc(reader(n), fs.statSync(n).size, path.basename(n), game);
    if (key) throw new Error(`${n}: ${key}`);
    all.push(...items);
  }
  return mergeDlc(all);
}

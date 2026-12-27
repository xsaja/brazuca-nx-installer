// brazuca-nx-installer: reads a zip (stored or deflated entries, under 4 GB): the title updates are often kept in one.
// The entries are the central directory's, so a zip written as a stream reads too.
const END = 0x06054b50, ENTRY = 0x02014b50, LOCAL = 0x04034b50;

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// read(offset, length) -> Promise<Uint8Array>. Returns [{ path, size, read() }], the folders left out.
export async function listZip(read, size) {
  const length = Math.min(size, 22 + 0xffff), tail = await read(size - length, length);
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let end = tail.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== END) end--;
  if (end < 0) throw new Error('the zip is cut short');
  const bytes = await read(view.getUint32(end + 16, true), view.getUint32(end + 12, true));
  const dir = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = [];
  for (let at = 0; at + 46 <= bytes.length && dir.getUint32(at, true) === ENTRY;) {
    const method = dir.getUint16(at + 10, true), packed = dir.getUint32(at + 20, true), full = dir.getUint32(at + 24, true);
    const nameLength = dir.getUint16(at + 28, true), start = dir.getUint32(at + 42, true);
    const path = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + dir.getUint16(at + 30, true) + dir.getUint16(at + 32, true);
    if (path.endsWith('/') || (method !== 0 && method !== 8)) continue;
    out.push({ path, size: full, read: async () => {
      const head = await read(start, 30), h = new DataView(head.buffer, head.byteOffset, head.byteLength);
      if (h.getUint32(0, true) !== LOCAL) throw new Error(`${path}: the zip is damaged`);
      const data = await read(start + 30 + h.getUint16(26, true) + h.getUint16(28, true), packed);
      const file = method ? await inflate(data) : data;
      if (file.length !== full) throw new Error(`${path}: the zip is damaged`);
      return file;
    } });
  }
  return out;
}

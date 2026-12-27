// brazuca-nx-installer: makes the package off the page's thread (lib/install.js) and streams the zip to the download
// service worker (sw.js). From renut_nx_ultimate_installer's worker.js (rr6-nx-installer's and kameo-nx-installer's,
// ChanseyIsTheBest; nfsmw-nx-installer's download stream, StevensND; GPL-3.0).
import { buildPackage, sha256 } from './lib/install.js';
import { readUpdates } from './lib/update.js';
import { mergeDlc, readDlc } from './lib/dlc.js';

// no-cache: the browser asks the server whether its copy is still current (an unchanged file still comes from its cache),
// so an old copy (GitHub Pages allows 10 minutes) never meets a newer manifest
async function fetchBytes(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

// A release file, checked against the SHA-256 the manifest gives for it.
async function fetchRelease(name, hash) {
  const bytes = await fetchBytes(`./release/${name}`), got = await sha256(bytes);
  if (got !== hash) throw new Error(`release/${name} is not the one the manifest names (${got})`);
  return bytes;
}

// Sends every write as one chunk, and only when the download has asked for more ("pull").
function portSink(port) {
  let credits = 0, cancelled = false, waiting = null;
  port.onmessage = ({ data }) => {
    if (data.type === 'pull') credits++;
    else if (data.type === 'cancel') cancelled = true;
    if (waiting) { const wake = waiting; waiting = null; wake(); }
  };
  return {
    async write(bytes) {
      while (!credits) {
        if (cancelled) throw new Error('the download was cancelled');
        await new Promise((resolve) => (waiting = resolve));
      }
      if (cancelled) throw new Error('the download was cancelled');
      credits--;
      const copy = bytes.slice();
      port.postMessage({ type: 'chunk', buffer: copy.buffer }, [copy.buffer]);
    },
    async close() { port.postMessage({ type: 'end' }); },
    fail(message) { port.postMessage({ type: 'error', message }); },
  };
}

// A File, or a file inside a disc image (the image and the file's offset there, lib/xiso.js), as lib/ reads it.
const reader = (file, start = 0) => async (offset, length) =>
  new Uint8Array(await file.slice(start + offset, start + offset + length).arrayBuffer());

self.onmessage = async ({ data }) => {
  const sink = portSink(data.port);
  try {
    const [game, manifest] = (await Promise.all([fetchBytes('./game.json'), fetchBytes('./release/manifest.json')]))
      .map((b) => JSON.parse(new TextDecoder().decode(b)));
    const updates = [];
    for (const file of data.updates) updates.push(...await readUpdates(reader(file), file.size));
    const dlc = [];
    for (const file of data.dlc) dlc.push(...(await readDlc(reader(file), file.size, file.name, game)).items);
    let shown = 0;
    const report = await buildPackage({
      game, manifest, updates, dlc: mergeDlc(dlc), fetchRelease, sink, updateOnly: data.updateOnly,
      files: data.entries.map((e) => ({ path: e.path, size: e.size, read: reader(e.file, e.offset) })),
      events: {
        log: (text) => self.postMessage({ type: 'log', text }),
        start: (estimate) => self.postMessage({ type: 'start', estimate }),
        progress: (fraction) => {
          const now = performance.now();
          if (now - shown < 100 && fraction < 1) return;
          shown = now;
          self.postMessage({ type: 'progress', fraction });
        },
      },
    });
    self.postMessage({ type: 'done', size: report.size });
  } catch (error) {
    sink.fail(error.message);
    self.postMessage({ type: 'error', message: error.message });
  }
};

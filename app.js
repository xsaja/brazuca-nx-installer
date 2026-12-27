// brazuca-nx-installer: the page. The player chooses their disc image (lib/xiso.js) or the folder the game was extracted
// to, and the game's title update (lib/update.js); worker.js makes the Switch package from them (lib/install.js) and sw.js
// serves it as a download. The texts are in texts.js (six languages), the look in style.css and look.js. What the port is
// comes from game.json and release/manifest.json.
// tekken6-nx-installer's app.js with the title update in the place of the player's picture. From renut_nx_ultimate_installer's
// app.js (rr6-nx-installer's and kameo-nx-installer's, bejeweled3-nx-installer's, ChanseyIsTheBest; nfsmw-nx-installer's
// download flow, StevensND; GPL-3.0).
import { listXiso } from './lib/xiso.js';
import { checkGameFiles, optionalPaths } from './lib/game_check.js';
import { pickUpdate, readUpdates } from './lib/update.js';
import { mergeDlc, readDlc } from './lib/dlc.js';
import { TEXTS } from './texts.js?v=1.0.0c';

const $ = (id) => document.getElementById(id), all = (q) => [...document.querySelectorAll(q)];
// no-cache (blur-nx-installer, 2026-11-19): the browser asks the server whether its copy is current, so a copy it
// cached (GitHub Pages allows 10 minutes) never meets a newer release
const manifest = fetch('./release/manifest.json', { cache: 'no-cache' }).then((r) => r.json());
const game = fetch('./game.json', { cache: 'no-cache' }).then((r) => r.json());

let lang, T;                  // the language and its texts
let mode = 'install';         // the tab: 'install' or 'update'
let busy = false;             // a zip is being made
let version = '', name = 'brazuca-nx';
let entries = null;           // the game: [{ path, size, file, offset (in a disc image) }], once it is checked
let copy = { state: 'none' }; // what the page says of it: none, checking, ok, bad (with its text's key and details)
let disc = null;              // its edition (release/manifest.json "discs")
let chosen = [], updates = []; // the title update: the files the player chose, and the updates read in them
let update = { state: 'none' }; // what the page says of it: none, checking, kept (no game yet to check it with), ok, bad
let dlc = { files: [], items: [] }; // the optional downloads (lib/dlc.js): the files that hold them, what they are, and
                              // what is wrong with the last one given (key, detail)
let choice = 0, choiceUp = 0; // which choice is the last one (an older check that ends later is dropped)
const size = { install: 0, update: 0 };  // of the zips, once known
const work = {};              // per tab: { state: making, done or failed, fraction, why }
const log = [];

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const formatSize = (n) => n >= 1e9 ? `${(n / 1e9).toLocaleString(lang, { maximumFractionDigits: 1 })} GB` : `${Math.round(n / 1e6)} MB`;

// ---- the language: the address (?lang=), the last one chosen here, the system's, English
const stored = () => { try { return localStorage.getItem('lang'); } catch { return null; } };
const known = (l) => (l && TEXTS[l.slice(0, 2).toLowerCase()] ? l.slice(0, 2).toLowerCase() : null);
const firstLanguage = () => known(new URLSearchParams(location.search).get('lang')) || known(stored()) ||
  navigator.languages.map(known).find(Boolean) || 'en';
const chooseLanguage = (l) => { try { localStorage.setItem('lang', l); } catch { /* kept for this visit only */ } show(l); };
for (const l in TEXTS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.lang = b.dataset.l = l;
  b.textContent = TEXTS[l].name;
  b.addEventListener('click', () => chooseLanguage(l));
  $('langSel').before(b);
  $('langSel').add(new Option(TEXTS[l].name, l));
}
$('langSel').addEventListener('change', (e) => chooseLanguage(e.target.value));

// The texts of texts.js are this page's own HTML; what comes from the player's files goes through escape() or textContent.
function show(l) {
  lang = l;
  T = TEXTS[l];
  document.documentElement.lang = $('langSel').value = l;
  document.title = `${T.h1}: brazuca-nx`;
  for (const b of all('.langs button')) b.setAttribute('aria-pressed', b.dataset.l === l);
  for (const e of all('[data-t]')) e.innerHTML = T[e.dataset.t];
  for (const e of all('[data-ta]')) e.setAttribute('aria-label', T[e.dataset.ta === 'card' ? 'lZip' : e.dataset.ta]);
  const open = all('#qa details').map((d) => d.open);
  $('qa').innerHTML = T.qa.map(([q, a], i) => `<details${open[i] ? ' open' : ''}><summary>${q}</summary><p>${a}</p></details>`).join('');
  draw();
}

function report(key) {
  log.unshift([new Date().toLocaleTimeString([], { hour12: false }), key]);
  log.length = Math.min(4, log.length);
  draw();
}

// ---- everything the page shows of its state
function draw() {
  const updating = mode === 'update', two = (a, b) => `${a}<small>${b}</small>`;
  const ok = copy.state === 'ok', bad = copy.state === 'bad';
  $('vGame').className = `value${updating ? '' : ok ? ' ok' : bad ? ' bad' : ''}`;
  $('vGame').innerHTML = updating ? two(T.notNeeded, T.stays) : ok ? two(disc.edition, T.whole.replace('{n}', Object.keys(disc.game_files).length))
    : bad ? T[copy.short] : copy.state === 'checking' ? T.checking : T.none;
  const up = update.state;
  $('vUp').className = `value${updating ? '' : up === 'ok' ? ' ok' : up === 'bad' ? ' bad' : ''}`;
  $('vUp').innerHTML = updating ? two(T.notNeeded, T.stays) : up === 'ok' ? two('Title Update 1', `Media ID ${disc.media_id}`)
    : up === 'bad' ? T.badUp : up === 'kept' ? two('Title Update 1', T.keptUp) : up === 'checking' ? T.checking : T.none;
  const pack = (i) => (i.kind === 'store' ? escape(i.name) : i.kind === 'squads' ? 'Squads' : 'Assets');
  $('vDlc').className = `value${dlc.items.length ? ' ok' : ''}`;
  $('vDlc').innerHTML = dlc.checking ? T.checking : dlc.items.length ? two(dlc.items.map(pack).join(', '), T.dlcIn) : two(T.none, T.optional);
  $('vZip').innerHTML = two(`${name}${updating ? '-update' : ''}.zip`,
    [version && `${T.version} ${version}`, size[mode] && formatSize(size[mode])].filter(Boolean).join(', '));
  for (const e of all('[data-version]')) e.textContent = version;

  const told = $('told');
  told.hidden = copy.state === 'none';
  told.className = `told${ok ? ' ok' : bad ? ' bad' : ''}`;
  told.innerHTML = ok ? T.rFound : copy.state === 'checking' ? T.checking : bad ? T[copy.key] + escape(copy.detail || '') : '';

  const toldUp = $('toldUp');
  toldUp.hidden = up === 'none';
  toldUp.className = `told${up === 'ok' ? ' ok' : up === 'bad' ? ' bad' : ''}`;
  toldUp.innerHTML = up === 'ok' ? T.upOk : up === 'kept' ? T.upKept : up === 'checking' ? T.checking
    : up === 'bad' ? T[update.key] + escape(update.detail || '') : '';

  // Squads and Assets come as a pair, each a package of its own
  const has = (k) => dlc.items.some((i) => i.kind === k), alone = has('squads') !== has('assets') && (has('squads') ? 'Assets' : 'Squads');
  const day = (d) => new Date(`${d}T12:00`).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' });
  const lines = dlc.items.map((i) => (i.kind === 'store' ? escape(i.name) : T[i.kind].replace('{d}', day(i.date))));
  if (alone) lines.push(T.dlcPair.replace('{x}', alone));
  if (dlc.key) lines.unshift(T[dlc.key] + escape(dlc.detail || ''));
  for (const e of all('[data-tolddlc]')) {
    e.hidden = !dlc.checking && !lines.length;
    e.className = `told${dlc.checking ? '' : dlc.key ? ' bad' : ' ok'}`;
    e.innerHTML = dlc.checking ? T.checking : lines.join('<br>');
  }
  for (const b of all('[data-nodlc]')) { b.hidden = !dlc.items.length; b.disabled = busy; }

  $('report').innerHTML = log.map(([t, k]) => `<li><time>${t}</time><span>${T[k]}</span></li>`).join('');

  for (const b of all('[data-pick]')) {
    const on = b.dataset.pick === mode;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
    b.disabled = busy;
  }
  for (const p of all('[data-mode]')) p.hidden = p.dataset.mode !== mode;
  for (const e of all('[data-only]')) e.hidden = e.dataset.only !== mode;
  for (const e of all('input[type=file]')) e.disabled = busy;
  for (const p of all('[data-mode]')) {
    p.querySelector('[data-go]').disabled = busy || dlc.checking || (p.dataset.mode === 'install' && !(entries && update.state === 'ok'));
    drawWork(p.querySelector('.work'), work[p.dataset.mode], p.dataset.mode);
  }
}

function drawWork(box, w, which) {
  box.hidden = !w;
  if (!w) return;
  if (!box.firstChild) {
    box.innerHTML = '<div class="gauge"><div class="run" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i><b></b></div>' +
      '<span class="pct"></span></div><p class="state" role="status"></p><a class="btn" href="#sd"></a>';
  }
  const percent = Math.floor(w.fraction * 100), state = box.querySelector('.state'), next = box.querySelector('a');
  box.querySelector('.run').style.setProperty('--f', w.fraction);
  box.querySelector('.pct').textContent = `${percent} %`;
  box.querySelector('.run').setAttribute('aria-valuenow', percent);
  box.querySelector('.gauge').hidden = w.state === 'failed';
  state.className = `state${w.state === 'failed' ? ' bad' : ''}`;
  const text = w.state === 'making' ? T.making : w.state === 'done' ? T[which === 'update' ? 'doneUp' : 'done'] : T[w.key || 'failed'];
  const html = text + (w.why ? `<br><small>${escape(w.why)}</small>` : '');
  if (state.dataset.shown !== html) state.innerHTML = state.dataset.shown = html;  // only when it changes: it is read aloud
  next.hidden = w.state !== 'done';
  next.textContent = T.next;
}

// ---- install or update
function go(m) {
  if (busy) return;
  mode = m;
  draw();
}
for (const b of all('[data-pick]')) {
  b.addEventListener('click', () => go(b.dataset.pick));
  b.addEventListener('keydown', (e) => {
    if (!/^Arrow/.test(e.key)) return;
    e.preventDefault();
    const other = all('[data-pick]').find((x) => x !== b);
    go(other.dataset.pick);
    other.focus();
  });
}

// ---- the game
async function sha256(blob) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

// What is wrong with a list of the game's files: { short, key (texts.js), detail }; or its edition: { disc }.
async function problemOf(list) {
  const names = (a) => `: ${a.slice(0, 6).join(', ')}${a.length > 6 ? `, +${a.length - 6} ${T.more}` : ''}.`;
  const xex = list.find((e) => e.path.toLowerCase() === 'default.xex');
  if (!xex) return { short: 'broken', key: 'eXex' };
  const hash = await sha256(xex.offset === undefined ? xex.file : xex.file.slice(xex.offset, xex.offset + xex.size));
  const found = (await manifest).discs.find((d) => d.xex_sha256 === hash);
  if (!found) return { short: 'other', key: 'eOther', detail: ` (default.xex, SHA-256 ${hash})` };
  // every file of the copy the release was made from, with its size (lib/game_check.js)
  const g = await game, { missing, wrong } = checkGameFiles(list, found.game_files, optionalPaths(g));
  if (missing.length) return { short: 'broken', key: 'eMiss', detail: names(missing) };
  if (wrong.length) return { short: 'broken', key: 'eSize', detail: names(wrong.map((w) => w.path)) };
  return { disc: found };
}

// get: gives the list of the files, or null when the file is not a disc image.
async function chooseGame(get) {
  const mine = ++choice;
  entries = disc = null;
  size.install = 0;
  delete work.install;
  copy = { state: 'checking' };
  report('rCheck');
  let problem, list;
  try {
    list = await get();
    problem = list ? await problemOf(list) : { short: 'broken', key: 'eIso' };
  } catch (error) {
    problem = { short: 'broken', key: 'eRead', detail: `: ${error.message}` };
  }
  if (mine !== choice) return;
  if (problem.key) {
    copy = { state: 'bad', ...problem };
    report('rBadGame');
  } else {
    entries = list;
    disc = problem.disc;
    copy = { state: 'ok' };
    report('rFound');
  }
  if (updates.length) await checkUpdate();
}

// ---- the title update: each edition of the disc has its own, so it is checked once both are here
async function chooseUpdate(files) {
  const mine = ++choiceUp;
  chosen = files;
  updates = [];
  delete work.install;
  update = { state: 'checking' };
  draw();
  const read = [];
  try {
    for (const file of files) {
      read.push(...await readUpdates(async (o, n) => new Uint8Array(await file.slice(o, o + n).arrayBuffer()), file.size));
    }
  } catch (error) {
    if (mine === choiceUp) { update = { state: 'bad', key: 'eUpRead', detail: `: ${error.message}` }; report('rBadUp'); }
    return;
  }
  if (mine !== choiceUp) return;
  updates = read;
  await checkUpdate();
}

const WRONG = { none: 'eUpUnknown', unknown: 'eUpUnknown', other: 'eUpOther', damaged: 'eUpDamaged' };
async function checkUpdate() {
  const m = await manifest, for_ = disc, given = updates;
  // without the game, only whether it is an update of one of its editions
  const fits = async (d) => (await pickUpdate(m, d, given)).key !== 'unknown';
  const picked = for_ ? await pickUpdate(m, for_, given) : given.length && await fits(m.discs[0]) ? null : { key: 'unknown' };
  if (for_ !== disc || given !== updates) return;  // another choice since: its own check answers
  if (picked === null) update = { state: 'kept' };
  else if (picked.update) update = { state: 'ok' };
  else update = { state: 'bad', key: WRONG[picked.key], detail: picked.key === 'other' ? ` ${for_.media_id}.` : '' };
  report(update.state === 'bad' ? 'rBadUp' : 'rUp');
  if (entries && update.state === 'ok') report('rBoth');
}

$('tu').addEventListener('change', (event) => {
  const files = [...event.target.files];
  event.target.value = '';
  if (files.length) chooseUpdate(files);
});

// ---- the optional downloads, for either zip: what is given is added to what was there, for they are often kept apart
const setDlc = (now, key) => {
  dlc = now;
  delete work.install;
  delete work.update;
  size.install = size.update = 0;
  if (key) report(key); else draw();
};
async function chooseDlc(files) {
  const before = { files: dlc.files, items: dlc.items }, g = await game, good = [], items = [];
  let key = null, detail = '';
  setDlc({ ...before, checking: true });
  for (const file of files) {
    try {
      const r = await readDlc(async (o, n) => new Uint8Array(await file.slice(o, o + n).arrayBuffer()), file.size, file.name, g);
      if (r.items.length) { good.push(file); items.push(...r.items); }
      if (r.key) key = { none: 'eDlcNone', update: 'eDlcUpdate', packed: 'eDlcPacked' }[r.key];
    } catch (error) {
      key = 'eUpRead';
      detail = `: ${error.message}`;
    }
  }
  setDlc({ files: [...before.files, ...good], items: mergeDlc([...before.items, ...items]), key, detail }, key ? 'rBadDlc' : 'rDlc');
}
for (const input of all('[data-dlc]')) {
  input.addEventListener('change', (event) => {
    const files = [...event.target.files];
    event.target.value = '';
    if (files.length && !dlc.checking) chooseDlc(files);
  });
}
for (const b of all('[data-nodlc]')) b.addEventListener('click', () => setDlc({ files: [], items: [] }, 'rNoDlc'));

$('folder').addEventListener('change', (event) => {
  const files = [...event.target.files];
  event.target.value = '';
  if (!files.length) return;
  // the paths inside the chosen folder (its own name dropped)
  chooseGame(async () => files.map((file) => ({ path: file.webkitRelativePath.split('/').slice(1).join('/'), size: file.size, file })));
});

$('iso').addEventListener('change', (event) => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  chooseGame(async () => {
    const files = await listXiso(async (offset, length) => new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()), file.size);
    return files && files.map((f) => ({ path: f.path, size: f.size, file, offset: f.offset }));
  });
});

// ---- the zip, served by sw.js as a normal browser download, streamed while it is being made
async function downloadHelper() {
  if (!('serviceWorker' in navigator)) throw new Error('no service workers');
  await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  const registration = await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    const claimed = new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    registration.active.postMessage({ type: 'claim' });
    await claimed;
  }
  return navigator.serviceWorker.controller;
}
const helper = downloadHelper();
helper.catch(() => {});
let downloadFrame = null;

// updateOnly: the zip without the game's files, for a card that has them (lib/install.js).
async function make(which) {
  const updateOnly = which === 'update';
  if (busy || dlc.checking || (!updateOnly && !(entries && update.state === 'ok'))) return;
  busy = true;
  const w = work[which] = { state: 'making', fraction: 0 };
  report('rMake');
  let controller;
  try {
    controller = await helper;
  } catch (error) {
    busy = false;
    Object.assign(w, { state: 'failed', key: 'eStream', why: error.message });
    report('rFail');
    return;
  }
  const zipName = `${name}${updateOnly ? '-update' : ''}.zip`;
  const channel = new MessageChannel();
  const keepAlive = setInterval(() => controller.postMessage({ type: 'ping' }), 10000);
  const worker = new Worker('./worker.js', { type: 'module' });
  const finish = (state, key, why) => {
    if (state === 'done') dispatchEvent(new Event('goal'));  // look.js
    clearInterval(keepAlive);
    worker.terminate();
    busy = false;
    Object.assign(w, { state, why });
    report(key);
  };
  worker.onmessage = async ({ data }) => {
    if (data.type === 'log') {
      console.info(data.text);  // the details, in English, for a report of a problem
    } else if (data.type === 'progress') {
      w.fraction = Math.min(1, data.fraction);
      drawWork(document.querySelector(`[data-mode=${which}] .work`), w, which);
    } else if (data.type === 'start') {
      size[which] = data.estimate;
      draw();
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const ack = new MessageChannel();
      const registered = new Promise((resolve) => (ack.port1.onmessage = resolve));
      controller.postMessage({ type: 'download', id, filename: zipName, size: null }, [channel.port2, ack.port2]);
      await registered;
      // a hidden frame opens the download: its request is a navigation, which always reaches the service worker
      downloadFrame?.remove();
      downloadFrame = document.createElement('iframe');
      downloadFrame.hidden = true;
      downloadFrame.src = `./download/${id}/${zipName}`;
      document.body.appendChild(downloadFrame);
    } else if (data.type === 'done') {
      w.fraction = 1;
      size[which] = data.size;
      finish('done', 'rDone');
    } else if (data.type === 'error') {
      finish('failed', 'rFail', data.message);
    }
  };
  worker.onerror = (event) => finish('failed', 'rFail', event.message);
  worker.postMessage({ entries: updateOnly ? [] : entries, updates: updateOnly ? [] : chosen, dlc: dlc.files, updateOnly, port: channel.port1 }, [channel.port1]);
}
for (const p of all('[data-mode]')) p.querySelector('[data-go]').addEventListener('click', () => make(p.dataset.mode));
// closing the page would cut the zip short: the browser asks first
addEventListener('beforeunload', (event) => { if (busy) event.preventDefault(); });

if (new URLSearchParams(location.search).has('update')) mode = 'update';
show(firstLanguage());
Promise.all([game, manifest]).then(([g, m]) => {
  name = g.package;
  version = m.version;
  report('rReady');
});

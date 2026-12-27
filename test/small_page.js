// The checks of test/small_site.mjs's page, run inside it (a browser's console, or an automated one): gives the page its
// files as a person would, makes both zips and sends the first one back to serve.py (--test-out). Returns what it found.
globalThis.smallPage = async () => {
  const $ = (q) => document.querySelector(q), wait = (ms) => new Promise((r) => setTimeout(r, ms)), found = [];
  const until = async (test, what) => { for (let i = 0; i < 400; i++) { if (test()) return; await wait(50); } throw new Error(`never: ${what}`); };
  const ok = (test, what) => found.push(`${test ? 'ok ' : 'BAD'} ${what}`);
  const give = async (input, ...names) => {
    const all = new DataTransfer();
    for (const n of names) {
      const r = n.includes('|') ? null : await fetch(`/_test/${n}`);
      all.items.add(new File([r ? await r.blob() : new Uint8Array(5000)], n.replace('|', '')));
    }
    $(input).files = all.files;
    $(input).dispatchEvent(new Event('change'));
    await wait(60);
    await until(() => !/\.\.\.$/.test($('#told').textContent) && !/\.\.\.$/.test($('#toldUp').textContent) && !/\.\.\.$/.test($('[data-tolddlc]').textContent), 'the check');
  };
  const go = () => $('[data-mode=install] [data-go]'), said = (q) => `${$(q).className}: ${$(q).textContent}`;
  ok(go().disabled, 'no zip before the files');
  await give('#iso', '|not_a_disc.iso'); ok(/bad/.test($('#told').className), said('#told'));
  await give('#iso', 'other.iso'); ok(/bad/.test($('#told').className) && /SHA-256/.test($('#told').textContent), said('#told'));
  await give('#iso', 'short.iso'); ok(/bad/.test($('#told').className) && /locale\.big/.test($('#told').textContent), said('#told'));
  await give('#tu', '|nothing.bin'); ok(/bad/.test($('#toldUp').className), said('#toldUp'));
  await give('#tu', 'updates.zip'); ok($('#toldUp').className === 'told' && go().disabled, `the update alone: ${said('#toldUp')}`);
  await give('#iso', 'disc.iso'); ok(/ok/.test($('#told').className), said('#told'));
  ok(/ok/.test($('#toldUp').className) && !go().disabled, `the update, once the disc is known: ${said('#toldUp')}`);
  ok(true, `${$('#vGame').innerText.replace(/\n/g, ' | ')} || ${$('#vUp').innerText.replace(/\n/g, ' | ')}`);
  // the optional downloads, from either tab: wrong files, one by one, taken away, all from a zip
  const dlc = '[data-mode=install] [data-tolddlc]', card = () => $('#vDlc').innerText.replace(/\n/g, ' | ');
  ok($(dlc).hidden && $('[data-nodlc]').hidden, `no optional download: ${card()}`);
  for (const n of ['|nothing.bin', 'updates.zip', 'disc.iso']) { await give('#dlcI', n); ok(/bad/.test($(dlc).className) && $('[data-nodlc]').hidden, `${n}: ${said(dlc)}`); }
  await give('#dlcI', 'assets.bin'); ok(/ok/.test($(dlc).className) && /<b>Squads/.test($(dlc).innerHTML), said(dlc));
  await give('#dlcU', 'squads.bin'); ok(/ok/.test($(dlc).className) && !/<b>/.test($(dlc).innerHTML), `${said(dlc)} || ${card()}`);
  await give('#dlcI', '|nothing.bin'); ok(/bad/.test($(dlc).className) && /Squads/.test(card()), `a wrong one keeps the others: ${said(dlc)} || ${card()}`);
  await give('#dlcI', 'store.bin'); ok(/Store pack/.test(card()), card());
  $('[data-nodlc]').click(); ok($(dlc).hidden && !/Squads/.test(card()), `taken away: ${card()}`);
  await give('#dlcI', 'dlc.zip'); ok(/ok/.test($(dlc).className) && /Squads, Assets/.test(card()), `from a zip: ${card()}`);
  ok(!go().disabled, 'the zip can be made');
  // the download's own frame is taken out of the way: the zip is read here instead
  const append = document.body.appendChild.bind(document.body);
  const make = async (button, box) => {
    let zip = null;
    document.body.appendChild = (e) => { if (e.tagName !== 'IFRAME') return append(e); zip = fetch(e.src).then((r) => { zip.name = r.headers.get('Content-Disposition'); return r.blob(); }); return e; };
    button.click();
    await until(() => zip, 'the download');
    const blob = await zip;
    await until(() => !$(`${box} .work a`).hidden, 'the end');
    ok($(`${box} .pct`).textContent === '100 %', `${zip.name}: ${blob.size} bytes, ${$(`${box} .state`).textContent}`);
    return blob;
  };
  const whole = await make(go(), '[data-mode=install]');
  for (let at = 0; at < whole.size; at += 1 << 20) await fetch(`/_test_write?offset=${at}`, { method: 'POST', body: whole.slice(at, at + (1 << 20)) });
  $('[data-pick=update]').click();
  const half = await make($('[data-mode=update] [data-go]'), '[data-mode=update]');
  ok(half.size > 3e6 && half.size < whole.size - 9e6, `the update zip has no game (${half.size} bytes)`);
  const { listZip } = await import(new URL('./lib/unzip.js', location)), read = async (o, n) => new Uint8Array(await half.slice(o, o + n).arrayBuffer());
  const inside = (await listZip(read, half.size)).map((e) => e.path.split('/').slice(2).join('/'));
  ok(inside.filter((p) => /^renut\/.*(Squads|Assets) \w+\/(Squads|Assets) \w+$/.test(p)).length === 2 && !inside.some((p) => /^(game_root|update)/.test(p)), `the update zip has the optional downloads: ${inside.join(', ')}`);
  document.body.appendChild = append;
  return found;
};

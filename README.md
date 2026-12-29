# brazuca-nx installer

The installer page of brazuca-nx, the native Nintendo Switch port of **2014 FIFA World Cup Brazil** (Xbox 360). You give it
your own disc image (or a folder you extracted it into) and the game's title update, and it gives you `brazuca-nx.zip`, ready
to extract to the root of the microSD card. Everything runs in your browser: the game's files never leave your computer.

It is [renut_nx_ultimate_installer](https://github.com/ChanseyIsTheBest/renut_nx_ultimate_installer) by ChanseyIsTheBest, by
way of tekken6-nx-installer, with this game's look and its title update.

## What it does

1. Finds the game in what you chose (a disc image read in place, or a folder with `default.xex`), tells which of the four
   editions it is by the SHA-256 of `default.xex`, and checks that the copy is whole: every file, with its size.
2. Finds **title update 1** in the file you chose: an Xbox 360 package (`TU_12K22EK_...`) or a zip with one or several. Each
   edition of the disc has its own, and only that one is taken.
3. Downloads the program and the release's files, and checks each by its SHA-256.
4. Takes the **optional downloads**, if you give them (each package, or a zip of them): **Squads** and **Assets**, the squads EA's
   servers gave the game (the last ones known here are from 15 July 2014). They are saved data, not store content, so they are
   unpacked to `renut/<profile>/454109D4/00000001/`, where the game finds them at its start. A store package (content type 2)
   goes whole to `dlc/`; none is known for this game, so that part was only tried with a made-up one.
5. Streams the zip to disk: the program, `game_root/` (the disc's files, as they are) and `update/`.

**Update only** needs no game: `brazuca-nx-update.zip` has what a new version replaces on a card that already has the game,
and the optional downloads if you give them there.

Six languages (Spanish, English, Portuguese, French, German, Italian), by the browser's language, with a choice at the top;
`?lang=es` in the address sets one, `?update` opens the page on its Update tab.

## The editions of the disc

| Edition | Media ID |
|---|---|
| USA (English, French, Latin American Spanish) | `290A9ADA` |
| Brazil (English, Portuguese) | `553FCC9A` |
| Europe (French, Spanish, Dutch) | `12BDAEFA` |
| Europe (English, German, Italian) | `5D31A745` |

They hold the same program: with its own update, each becomes the same code, which is the one the port is made from.

## Making a release

```bash
node tools/make_release.mjs --port=<brazuca-nx> --nro=<the NRO> --version=1.0.2 \
  --licenses=<brazuca-nx>/docs/licenses/package-licenses.txt \
  --ready=<deko3d_shaders.bin> --ready=<deko3d_shaders.bin.idx> --ready=<pipeline_list.bin> \
  --update=<a zip of the four title updates> \
  --disc="USA (En, Fr, Es)|290A9ADA|<disc image or folder>" --disc="..."
```

For a new build of the port, leave out `--update` and every `--disc`: the last manifest's discs are kept.

The shader files are a console's own, made with that build. A console starts its cache over when the file's tag is not its
program's, so the tool checks it. Everything is stored packed, since GitHub takes no file over 100 MB.

At each version, change the `?v=` of `index.html` (and of `texts.js` in `app.js`): a browser that kept the last version's
files must not mix them with the new page. The size of the update zip is written in `texts.js` (`updateP`).

## The page's art

`python tools/make_art.py` draws the SVG files; `python tools/make_pictures.py <the port's icon> <the team, wide> <the team, tall>` makes the
cup, the first screen's background and the painted paper (Pillow and numpy).

## Tests

```bash
node test/update_node.mjs <zip of the title updates>                      # the updates' reader
node test/full_node.mjs <disc image> <title update> test/out/brazuca-nx.zip   # the page's whole build
python test/check_zip.py test/out/brazuca-nx.zip release <game folder> <update folder>
node test/full_node.mjs --update-only --dlc=<Squads package> --dlc=<Assets package> test/out/update.zip   # with the optional downloads
```

`test/small_site.mjs` makes a copy of the page with a release and a disc of a few KB, and `test/small_page.js` goes through it
in a browser: the wrong files, the right ones and both zips. To see the page itself: `python serve.py 8193 .`, then
http://127.0.0.1:8193/.

The zips of the tests hold the game's files: never commit or share them.

## License

GPL-3.0 (see [LICENSE](LICENSE)). Third-party components are listed in [NOTICES.md](NOTICES.md).

An unofficial fan project, with no affiliation with FIFA, Electronic Arts, adidas, Microsoft or Nintendo; all names and
trademarks belong to their owners.

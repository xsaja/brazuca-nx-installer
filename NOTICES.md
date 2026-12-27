# Third-party notices

brazuca-nx-installer is [renut_nx_ultimate_installer](https://github.com/ChanseyIsTheBest/renut_nx_ultimate_installer) by
ChanseyIsTheBest (GPL-3.0), by way of tekken6-nx-installer, with the parts this port uses: it has no shader translator,
compiler or re-encoder, since its files come ready made with the release.

| Component | Where | License |
|---|---|---|
| renut_nx_ultimate_installer, and [kameo-nx-installer](https://github.com/ChanseyIsTheBest/kameo-nx-installer), [rr6-nx-installer](https://github.com/ChanseyIsTheBest/rr6-nx-installer), [katamari-nx-installer](https://github.com/ChanseyIsTheBest/katamari-nx-installer), [bejeweled3-nx-installer](https://github.com/ChanseyIsTheBest/bejeweled3-nx-installer) and [renut-nx-webinstaller](https://github.com/ChanseyIsTheBest/renut-nx-webinstaller) it was built from, by ChanseyIsTheBest: the page's program, the worker, the zip writer, the disc image reader, the check of the copy, the test server | `app.js`, `worker.js`, `lib/`, `serve.py`, `tools/make_release.mjs` | GPL-3.0 |
| blur-nx-installer by ChanseyIsTheBest: the title update's reader | `lib/stfs.js`, `lib/update.js` | GPL-3.0 |
| [nfsmw-nx-installer](https://github.com/StevensND/nfsmw-nx-installer) by StevensND: the download service worker and the worker's download stream, the zip writer | `sw.js`, `worker.js`, `lib/zip.js` | GPL-3.0 |
| tekken6-nx-installer: the page's structure and its texts in six languages | `index.html`, `app.js`, `texts.js` | GPL-3.0 |
| [Poppins](https://github.com/itfoundry/poppins) SemiBold and [Libre Franklin](https://github.com/googlefonts/Libre-Franklin), their Latin part | `fonts/` | SIL Open Font License 1.1 (`fonts/OFL-*.txt`) |

The licenses of the software in the NRO are in `release/LICENSES.txt`, which goes into the package, and in the port's
repository with its source code.

The page's stems, leaves, waves, ribbons, paint and ball (`img/*.svg`, `img/paint.webp`) are drawn by `tools/make_art.py` and
`tools/make_pictures.py` for this page, after the look of the game's own screens; none of it is taken from the game.

The game's artwork, shown to tell which game this is, is not covered by this repository's license and belongs to its owners
(Electronic Arts, FIFA and the others named in it): `img/game-icon.webp` (the port's icon), `img/cup.webp` (the trophy, cut out
of it), `img/team.webp` and `img/team-tall.webp` (the first screen's background, extended with an image generator) and
`img/share.jpg`, a picture of the page.

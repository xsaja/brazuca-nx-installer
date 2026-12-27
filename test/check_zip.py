#!/usr/bin/env python3
"""brazuca-nx-installer: checks a zip the page (or test/full_node.mjs) made against what it was made from.

  python test/check_zip.py <zip> <release folder> [<extracted game folder> <extracted update folder>] [--extra=<folder>]

Every entry's CRC, the release's files against release/manifest.json, and each file of the game and of the update byte for
byte; no file missing and none too many. --extra: a folder laid out as the port's, with the optional downloads. The zip holds the game's files: never share it.
"""
import gzip
import hashlib
import json
import os
import re
import sys
import zipfile

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHUNK = 8 << 20


def digest(f):
    h = hashlib.sha256()
    while data := f.read(CHUNK):
        h.update(data)
    return h.hexdigest()


def tree(folder):
    return {os.path.relpath(os.path.join(d, n), folder).replace(os.sep, '/'): os.path.join(d, n) for d, _, ns in os.walk(folder) for n in ns}


def main():
    path, release, *folders = [a for a in sys.argv[1:] if not a.startswith('--extra=')]
    extra = [a[8:] for a in sys.argv[1:] if a.startswith('--extra=')]
    cfg = json.load(open(os.path.join(HERE, 'game.json'), encoding='utf-8'))
    manifest = json.load(open(os.path.join(release, 'manifest.json'), encoding='utf-8'))
    root, bad = f'switch/{cfg["package"]}/', []
    with zipfile.ZipFile(path) as z:
        entries = {i.filename: i for i in z.infolist()}
        want = {}
        for f in manifest['files']:
            data = open(os.path.join(release, f['source']), 'rb').read()
            want[root + f['path']] = hashlib.sha256(gzip.decompress(data) if f.get('gzip') else data).hexdigest()
        if folders:
            for name, full in tree(folders[0]).items():
                if not any(re.fullmatch(p, name, re.I) for p in cfg['skip']):
                    want[f'{root}game_root/{name}'] = full
            for name, full in tree(folders[1]).items():
                want[f'{root}{cfg["update"]}/{name}'] = full
        for folder in extra:
            for name, full in tree(folder).items():
                want[root + name] = full
        bad += [f'missing: {n}' for n in want if n not in entries] + [f'not expected: {n}' for n in entries if n not in want]
        for name, source in want.items():
            if name not in entries:
                continue
            with z.open(name) as f:  # reading to the end checks the CRC
                got = digest(f)
            if os.path.sep in source or '/' in source:
                with open(source, 'rb') as f:
                    source = digest(f)
            if got != source:
                bad.append(f'differs: {name}')
    print('\n'.join(bad) or f'{path}: {len(want)} files, every one as it should be')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())

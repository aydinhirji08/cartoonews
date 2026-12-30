#!/usr/bin/env python3
"""Turn a comic PDF into website panels.

  python3 tools/add_comic.py "My Comic.pdf" --id enigma --title "Enigma"
  python3 tools/add_comic.py "My Comic.pdf" --id enigma --title "Enigma" --split

Default: each PDF page becomes one panel. --split cuts each page into its panels
along straight, plain gutters. Angled or overlapping panels are left joined, so look
at img/<id>-0.jpg and onward before you share the change.
Needs: pip install pymupdf pillow numpy
"""
import argparse, json, re, sys
from pathlib import Path
import pymupdf, numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

def runs(blank, gap):
    """Stretches of content separated by at least `gap` blank lines."""
    out, start, empty = [], None, 0
    for i, b in enumerate(blank):
        if b: empty += 1
        else:
            if start is None: start = i
            elif empty >= gap: out.append((start, i - empty)); start = i
            empty = 0
    if start is not None: out.append((start, len(blank) - empty))
    return out

def split(im):
    a = np.asarray(im.convert('RGB')).astype(int)
    edge = np.concatenate([a[:4].reshape(-1, 3), a[-4:].reshape(-1, 3), a[:, :4].reshape(-1, 3), a[:, -4:].reshape(-1, 3)])
    ink = np.abs(a - np.median(edge, axis=0)).max(axis=2) > 48
    H, W = ink.shape; gap = max(4, W // 200); boxes = []
    def cut(x0, y0, x1, y1, depth=0):
        s = ink[y0:y1, x0:x1]
        rows = [r for r in runs(s.mean(axis=1) < .006, gap) if r[1] - r[0] > H * .05]
        cols = [c for c in runs(s.mean(axis=0) < .006, gap) if c[1] - c[0] > W * .08]
        if depth < 6 and len(rows) > 1: [cut(x0, y0 + a, x1, y0 + b, depth + 1) for a, b in rows]
        elif depth < 6 and len(cols) > 1: [cut(x0 + a, y0, x0 + b, y1, depth + 1) for a, b in cols]
        elif rows and cols: boxes.append((x0 + cols[0][0], y0 + rows[0][0], x0 + cols[-1][1], y0 + rows[-1][1]))
    cut(0, 0, W, H)
    return [im.crop(b) for b in boxes] or [im]

def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('pdf'); p.add_argument('--id', required=True); p.add_argument('--title', required=True)
    p.add_argument('--split', action='store_true'); p.add_argument('--background', default='#f3e6c4')
    o = p.parse_args()
    if not re.fullmatch(r'[a-z0-9]+', o.id): sys.exit('--id must be lowercase letters and numbers only')
    panels = []
    for page in pymupdf.open(o.pdf):
        z = 1700 / max(page.rect.width, 1)
        px = page.get_pixmap(matrix=pymupdf.Matrix(z, z)); im = Image.frombytes('RGB', (px.width, px.height), px.samples)
        panels += split(im) if o.split else [im]
    for old in (ROOT / 'img').glob(f'{o.id}-*.jpg'):
        if re.fullmatch(rf'{o.id}-\d+\.jpg', old.name): old.unlink()
    sizes = []
    for i, im in enumerate(panels):
        im.thumbnail((1000, 1350), Image.LANCZOS); im.save(ROOT / f'img/{o.id}-{i}.jpg', quality=84, optimize=True); sizes.append(list(im.size))
    f = ROOT / f'comics/{o.id}.json'
    d = json.loads(f.read_text()) if f.exists() else {'title': '', 'background': o.background, 'panels': [], 'sources': '', 'guess': None, 'quiz': []}
    d['title'], d['panels'] = o.title, sizes
    f.write_text(re.sub(r'\[\s+(\d+),\s+(\d+)\s+\]', r'[\1, \2]', json.dumps(d, indent=1, ensure_ascii=False)) + '\n')
    lf = ROOT / 'comics/list.json'; order = json.loads(lf.read_text())
    if o.id not in order: order.append(o.id); lf.write_text(json.dumps(order, indent=1) + '\n')
    print(f'{len(sizes)} panels added. Next: check img/{o.id}-*.jpg, then write the sources and quiz in comics/{o.id}.json')

if __name__ == '__main__': main()

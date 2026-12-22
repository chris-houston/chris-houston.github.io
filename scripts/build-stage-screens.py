"""Builds the phone-screen images for the drawn phones from the archived store posters.

Each output is exactly one phone screen (600 x 1308, the drawn screen's 1 : 2.18). Every pixel of app
content in it comes straight from the store original; nothing is blurred, smeared, cloned or painted in.
The posters are the only material there is. Where one lays a mascot or a prop over the screen, or cuts the
phone off, `rect` ends the screen at a boundary of its own above that (between two cards or rows) and the
rest is the screen's own background colour, flat (see docs/app-preview-sources.json for each picture).

There are two ways a screen is placed, `mode` in stage-screens.json:

  below   (the default) The poster shows the app on an older iPhone or an Android phone. `rect` is the app's
          screen under that phone's own status bar; it is scaled to 600 wide and set under a blank status
          zone, where the page draws its own clock, signal, battery and island.
  full    `rect` is the whole screen as the poster shows it on a modern iPhone, its own status bar and island
          included, or a full-bleed picture. It is scaled to cover the canvas and the page draws nothing on it
          (app-stage.ts gives such a screen the status `own`). A screen pictured at an angle is first laid flat
          with `quad`, the four corners of its glass (top left, top right, bottom right, bottom left).

The only fill there is: one flat colour.
  - The status zone of a `below` screen takes the colour of the screen's own top edge.
  - Where a poster shows a shorter screen than the drawn phone (a 16:9 iPhone, an Android phone above its
    navigation buttons), the rest below it takes the colour of the screen's bottom edge. A screen must ask for
    this with "fill": "flat", and the script refuses more than 42% of the height. Both edges must really be
    one colour: the script prints how much of each edge is within a few levels of its median.
  - Where the screen ends on a card that runs the width of its last rows (a white list on a grey page), the
    colour is not the edge's but the page's: `ground` is a rectangle of the poster (after `quad`) that shows
    nothing but the page's background, and the fill takes its median.
  - Where the poster's phone shows its own system bars in a colour of their own (Jokes: a white status bar and a
    white navigation bar above and below the yellow app), `system` gives that colour and both zones take it, as
    on the pictured phone, rather than a colour continued out of the app's patterned background.

The centre screen of each app (screen-2) also gets a small copy, rank.webp (300 x 654), for the
line-up of small phones on /apps/. It is always made from the written screen-2.webp, so it comes out
the same whether the screens were just rebuilt from the archive or only the thumbnails are remade.
Its mean brightness goes into src/data/rank-light.json, from which the line-up stops down its
brightest screens so that the mostly white ones do not wash out one end of it.

stage-screens.json lists, per app, the screens by slot: "1" the left phone, "2" the centre one, "3" the
right one. An app has a centre screen and may have none, one or both of the others.

usage: python3 -I build-stage-screens.py <store-archive-dir> <out-dir> [slug ...]
       python3 -I build-stage-screens.py --thumbs <out-dir> [slug ...]    (no archive needed)
"""
import json, os, sys
import numpy as np
from PIL import Image

W, H = 600, 1308
STATUS = round(H * 0.095)          # the zone the page's own status bar and island occupy
MAX_FILL = 0.42                    # the most of the height one flat colour may stand in for
MAX_TRIM = 0.05                    # the most a `full` screen may lose off one dimension to fit 1 : 2.18

def persp(img, quad, size):
    (w, h) = size; dst = [(0, 0), (w, 0), (w, h), (0, h)]
    A = []; B = []
    for (u, v), (x, y) in zip(dst, quad):
        A.append([u, v, 1, 0, 0, 0, -x * u, -x * v]); B.append(x)
        A.append([0, 0, 0, u, v, 1, -y * u, -y * v]); B.append(y)
    co = np.linalg.solve(np.array(A, float), np.array(B, float))
    return img.transform(size, Image.PERSPECTIVE, tuple(co), Image.BICUBIC)

def edge(rows):
    """The one colour of an edge (its median), and the share of the edge within 10 levels of it."""
    flat = rows.reshape(-1, 3)
    colour = np.median(flat, axis=0)
    return colour, float((np.abs(flat - colour).max(axis=1) <= 10).mean())

def compose(src_dir, spec):
    img = Image.open(os.path.join(src_dir, spec['src'])).convert('RGB')
    unknown = set(spec) - {'src', 'quad', 'quad_size', 'rect', 'mode', 'fill', 'ground', 'system'}
    if unknown: raise SystemExit(f"{spec['src']}: unknown keys {sorted(unknown)}")
    if 'quad' in spec:
        img = persp(img, spec['quad'], spec['quad_size'])
    x0, y0, x1, y1 = spec['rect']
    part = img.crop((x0, y0, x1, y1))
    mode = spec.get('mode', 'below')
    out = np.zeros((H, W, 3), float)
    info = {'mode': mode}
    hc = round(part.height * W / part.width)
    if mode == 'full':
        top = 0
        if hc >= H or spec.get('fill') == 'flat':
            # as wide as the canvas, from the top: a screen a little taller than 1 : 2.18 loses its bottom edge
            a = np.asarray(part.resize((W, hc), Image.LANCZOS)).astype(float)
            if hc > H:
                if (hc - H) / hc > MAX_TRIM: raise SystemExit(f"{spec['src']}: {hc - H}px too tall for a full screen")
                info['trimmed_bottom'] = hc - H; a = a[:H]; hc = H
        else:
            # a little wider than 1 : 2.18: as tall as the canvas, and the two sides lose the same sliver
            wc = round(part.width * H / part.height)
            if (wc - W) / wc > MAX_TRIM: raise SystemExit(f"{spec['src']}: {wc - W}px too wide for a full screen")
            a = np.asarray(part.resize((wc, H), Image.LANCZOS)).astype(float)
            off = (wc - W) // 2; a = a[:, off:off + W]; hc = H; info['trimmed_sides'] = wc - W
    else:
        top = STATUS
        a = np.asarray(part.resize((W, hc), Image.LANCZOS)).astype(float)
        if hc > H - top: info['trimmed_bottom'] = hc - (H - top); a = a[:H - top]; hc = H - top
        colour, share = edge(a[:3])
        if 'system' in spec: colour = np.array(spec['system'], float); info['system'] = spec['system']
        else: info['status_flat'] = round(share, 2)
        out[:top] = colour
    out[top:top + hc] = a
    rest = H - top - hc
    if rest > 0:
        if spec.get('fill') != 'flat': raise SystemExit(f"{spec['src']}: the screen ends {rest}px short; say \"fill\": \"flat\" if its bottom edge is one flat colour")
        if rest / H > MAX_FILL: raise SystemExit(f"{spec['src']}: {rest}px ({rest / H:.0%}) is more than one flat colour may stand in for")
        colour, share = edge(a[-3:])
        if 'ground' in spec:
            gx0, gy0, gx1, gy1 = spec['ground']
            colour, share = edge(np.asarray(img.crop((gx0, gy0, gx1, gy1))).astype(float))
            info['ground'] = [round(float(c)) for c in colour]
        if 'system' in spec: colour = np.array(spec['system'], float)
        else: info['fill_flat'] = round(share, 2)
        out[top + hc:] = colour; info['fill'] = f'{rest}px {rest / H:.1%}'
    res = np.clip(np.rint(out), 0, 255).astype(np.uint8)
    lum = res.astype(float).dot([0.2126, 0.7152, 0.0722])
    info['status_lum'] = round(float(lum[:STATUS].mean())); info['home_lum'] = round(float(lum[-40:-14, 180:420].mean()))
    return Image.fromarray(res), info

RANK_W, RANK_H = W // 2, H // 2    # a line-up phone is at most 150px wide: enough for a dense screen

LIGHT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data', 'rank-light.json')

def thumb(out_dir, slug):
    """The line-up's small copy of the centre screen, and its mean brightness (0 to 255)."""
    path = os.path.join(out_dir, slug, 'rank.webp')
    Image.open(os.path.join(out_dir, slug, 'screen-2.webp')).convert('RGB').resize((RANK_W, RANK_H), Image.LANCZOS).save(path, 'WEBP', quality=60, method=6)
    light = json.load(open(LIGHT)) if os.path.exists(LIGHT) else {}
    light[slug] = round(float(np.asarray(Image.open(path).convert('L')).mean()))
    json.dump(light, open(LIGHT, 'w'), indent=1); open(LIGHT, 'a').write('\n')
    print(slug, 'rank', os.path.getsize(path) // 1024, 'KB', 'brightness', light[slug])

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    specs = json.load(open(os.path.join(here, 'stage-screens.json')))
    if sys.argv[1] == '--thumbs':
        out_dir, only = sys.argv[2], sys.argv[3:]
        for slug in specs:
            if not only or slug in only: thumb(out_dir, slug)
        sys.exit(0)
    src_dir, out_dir = sys.argv[1], sys.argv[2]
    only = sys.argv[3:]
    for slug, screens in specs.items():
        if only and slug not in only: continue
        if '2' not in screens or set(screens) - {'1', '2', '3'}: raise SystemExit(f'{slug}: needs a centre screen "2", and only slots "1", "2", "3"')
        os.makedirs(os.path.join(out_dir, slug), exist_ok=True)
        for slot in ('1', '2', '3'):
            path = os.path.join(out_dir, slug, f'screen-{slot}.webp')
            if slot not in screens:
                if os.path.exists(path): os.remove(path); print(slug, slot, 'removed: the app has no screen for this phone')
                continue
            im, info = compose(src_dir, screens[slot])
            im.save(path, 'WEBP', quality=84, method=6)
            print(slug, slot, screens[slot]['src'], info, os.path.getsize(path) // 1024, 'KB')
        thumb(out_dir, slug)

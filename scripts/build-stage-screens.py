"""Builds the phone-screen images for the drawn phones from the archived store posters.

Each output is exactly one phone screen (600 x 1308, the drawn screen's 1 : 2.18): the app's own
screen content cut out of the poster's pictured phone, placed under a clean status-bar zone.
The poster's own status bar, notch/island/punch-hole, bezel and Android navigation buttons are
never included; the page draws the clock, signal, battery, island and home indicator itself.

The centre screen of each app (screen-2) also gets a small copy, rank.webp (300 x 654), for the
line-up of small phones on /apps/. It is always made from the written screen-2.webp, so it comes out
the same whether the screens were just rebuilt from the archive or only the thumbnails are remade.
Its mean brightness goes into src/data/rank-light.json, from which the line-up stops down its
brightest screens so that the mostly white ones do not wash out one end of it.

usage: python3 -I build-stage-screens.py <store-archive-dir> <out-dir> [slug ...]
       python3 -I build-stage-screens.py --thumbs <out-dir> [slug ...]    (no archive needed)
"""
import json, os, sys
import numpy as np
from PIL import Image

W, H = 600, 1308
STATUS = round(H * 0.095)          # the zone the page's own status bar and island occupy

def persp(img, quad, size):
    (w, h) = size; dst = [(0, 0), (w, 0), (w, h), (0, h)]
    A = []; B = []
    for (u, v), (x, y) in zip(dst, quad):
        A.append([u, v, 1, 0, 0, 0, -x * u, -x * v]); B.append(x)
        A.append([0, 0, 0, u, v, 1, -y * u, -y * v]); B.append(y)
    co = np.linalg.solve(np.array(A, float), np.array(B, float))
    return img.transform(size, Image.PERSPECTIVE, tuple(co), Image.BICUBIC)

def blur_row(row, sigma=28):
    k = np.arange(-3 * sigma, 3 * sigma + 1); g = np.exp(-k * k / (2.0 * sigma * sigma)); g /= g.sum()
    pad = np.pad(row, ((3 * sigma, 3 * sigma), (0, 0)), mode='edge')
    return np.stack([np.convolve(pad[:, c], g, mode='valid') for c in range(3)], axis=1)

def compose(src_dir, spec):
    img = Image.open(os.path.join(src_dir, spec['src'])).convert('RGB')
    if 'quad' in spec:
        img = persp(img, spec['quad'], spec['quad_size'])
    for (dx, dy, sx, sy, w, h, flip) in spec.get('patches', []):
        tile = img.crop((sx, sy, sx + w, sy + h))
        if flip: tile = tile.transpose(Image.FLIP_LEFT_RIGHT)
        img.paste(tile, (dx, dy))
    for (xa, xb, ysrc, ya, yb) in spec.get('vsmear', []):
        img.paste(img.crop((xa, ysrc, xb, ysrc + 1)).resize((xb - xa, yb - ya)), (xa, ya))
    for (xa, ya, xb, yb, sx, sy) in spec.get('flat', []):
        img.paste(img.getpixel((sx, sy)), (xa, ya, xb, yb))
    x0, y0, x1, y1 = spec['rect']
    part = img.crop((x0, y0, x1, y1))
    hc = round(part.height * W / part.width)
    a = np.asarray(part.resize((W, hc), Image.LANCZOS)).astype(float)
    anchor = spec.get('anchor', 'top')
    if anchor == 'top':
        top = STATUS
        if hc > H - top: a = a[:H - top]; hc = H - top
    else:
        top = H - hc
        if top < STATUS: raise SystemExit(f"{spec['src']}: content is {STATUS - top}px too tall for a bottom anchor")
    out = np.zeros((H, W, 3), float)
    sigma = 20 if spec.get('fill') == 'smear' else 110
    head = blur_row(a[:3].mean(axis=0), 110); out[:top] = head
    out[top:top + hc] = a
    rest = H - top - hc
    foot = blur_row(a[-3:].mean(axis=0), sigma)
    if spec.get('fill') == 'head': foot = head
    if 'fill_cols' in spec:
        ca, cb = spec['fill_cols']; foot = np.broadcast_to(np.median(a[-3:, ca:cb].reshape(-1, 3), axis=0), (W, 3))
    if rest > 0:
        out[top + hc:] = foot
    fade = round(spec.get('fade', 0) * H)
    if fade:
        if rest <= 0: foot = np.broadcast_to(np.array(spec['fade_to'], float), (W, 3)) if 'fade_to' in spec else foot
        t = (np.linspace(0, 1, fade) ** 1.5)[:, None, None]
        seg = out[top + hc - fade:top + hc]; out[top + hc - fade:top + hc] = seg * (1 - t) + foot[None] * t
        if 'fade_to' in spec: out[top + hc:] = foot
    res = np.clip(np.rint(out), 0, 255).astype(np.uint8)
    lum = float((0.2126 * head[:, 0] + 0.7152 * head[:, 1] + 0.0722 * head[:, 2]).mean())
    foot_lum = float(res[-40:-14, 180:420].astype(float).dot([0.2126, 0.7152, 0.0722]).mean())
    return Image.fromarray(res), {'top': top, 'content': hc, 'rest': rest, 'status_lum': round(lum), 'home_lum': round(foot_lum)}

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
    if sys.argv[1] == '--thumbs':
        out_dir, only = sys.argv[2], sys.argv[3:]
        for slug in json.load(open(os.path.join(here, 'stage-screens.json'))):
            if not only or slug in only: thumb(out_dir, slug)
        sys.exit(0)
    src_dir, out_dir = sys.argv[1], sys.argv[2]
    specs = json.load(open(os.path.join(here, 'stage-screens.json')))
    only = sys.argv[3:]
    for slug, screens in specs.items():
        if only and slug not in only: continue
        os.makedirs(os.path.join(out_dir, slug), exist_ok=True)
        for i, spec in enumerate(screens, 1):
            im, info = compose(src_dir, spec)
            path = os.path.join(out_dir, slug, f'screen-{i}.webp')
            im.save(path, 'WEBP', quality=84, method=6)
            print(slug, i, spec['src'], info, os.path.getsize(path) // 1024, 'KB')
        thumb(out_dir, slug)

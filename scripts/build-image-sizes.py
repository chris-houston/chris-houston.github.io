"""Writes the smaller copies of the site's pictures that phones and ordinary screens load (srcset in src/lib/pictures.ts):
the store posters the pages show, at 360, 540 and 720px wide, and the app icons at 192px for the homepage's dock.

usage: python3 -I scripts/build-image-sizes.py
"""
import glob, os
from PIL import Image

# the posters the pages show whole (src/data/app-gallery.ts, src/pages/index.astro); `npm run verify` reports one that is missing
shown = {
    'elementals-alchemy': (3, 4),
    'idle-harvest': (1, 2, 3, 4, 5),
    'idle-hobo': (3, 4),
}

images = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'images')

def smaller(path, width, quality):
    picture = Image.open(path).convert('RGB')
    small = picture.resize((width, round(picture.height * width / picture.width)), Image.LANCZOS)
    small.save(path.replace('.webp', f'-{width}.webp'), 'WEBP', quality=quality, method=6)

for slug, numbers in shown.items():
    for number in numbers:
        for width in (360, 540, 720): smaller(os.path.join(images, 'app-previews', slug, f'preview-{number}.webp'), width, 78)
for path in sorted(glob.glob(os.path.join(images, 'app-icons', '*-small.webp'))):
    smaller(path, 192, 86)

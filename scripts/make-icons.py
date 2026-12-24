"""Generates the PNG icon set from the same JP mark
as src/icons/favicon.svg. Run only when the brand mark changes. The share card
(src/og-image.png) is drawn per edition by `npm run og` instead:
    python scripts/make-icons.py
Requires Pillow (pip install pillow). The generated PNGs are committed, so the build never needs Python."""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICONS = os.path.join(ROOT, 'src', 'icons')
BG = (14, 22, 19, 255)
INK = (233, 240, 235, 255)


def mark(size, rounded=True):
    """Draw the 32-unit design grid at 32x supersampling, then downsample."""
    S = 32
    px = 32 * S
    img = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if rounded:
        d.rounded_rectangle([0, 0, px - 1, px - 1], radius=5 * S, fill=BG)
    else:
        d.rectangle([0, 0, px - 1, px - 1], fill=BG)
    w = 3 * S
    r = w / 2

    def P(x, y):
        return (x * S, y * S)

    def cap(p):
        x, y = P(*p)
        d.ellipse([x - r, y - r, x + r, y + r], fill=INK)

    def seg(a, b):
        d.line([P(*a), P(*b)], fill=INK, width=w)
        cap(a)
        cap(b)

    def arc(cx, cy, rad, start, end):
        R = rad * S
        x, y = P(cx, cy)
        d.arc([x - R - r, y - R - r, x + R + r, y + R + r], start, end, fill=INK, width=w)

    # J: top bar, stem, hook
    seg((6, 9), (15, 9))
    seg((12, 9), (12, 19))
    arc(8, 19, 4, 0, 90)
    seg((8, 23), (7, 23))
    # P: stem, bowl
    seg((19, 24), (19, 9))
    seg((19, 9), (23, 9))
    arc(23, 13, 4, -90, 90)
    seg((23, 17), (19, 17))
    return img.resize((size, size), Image.LANCZOS)


os.makedirs(ICONS, exist_ok=True)
mark(32).save(os.path.join(ICONS, 'favicon-32.png'), optimize=True)
mark(192).save(os.path.join(ICONS, 'icon-192.png'), optimize=True)
mark(512).save(os.path.join(ICONS, 'icon-512.png'), optimize=True)
mark(180, rounded=False).convert('RGB').save(os.path.join(ICONS, 'apple-touch-icon.png'), optimize=True)
print('icons written')

"""Draws src/og-image.png (1200x630) from the card spec that scripts/og-card.cjs writes.
Run it through `npm run og`, not directly. Uses the site's own IBM Plex Sans files from src/fonts, the
dark theme's colors from src/styles/style.css and the ribbon of src/scripts/transmission.js, held still.
Requires Pillow (pip install pillow)."""
import json
import math
import os
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, 'src', 'fonts')
W, H = 1200, 630
SCALE = 3  # the ribbon's fine lines are drawn large, then reduced
PAPER = (14, 22, 19)
LINE = (43, 56, 50)
INK = (233, 240, 235)
MUTED = (163, 179, 172)
RIBBON = (134, 160, 194)
TEXT = {'Tailwind': (76, 196, 148), 'Headwind': (233, 160, 102), 'Neutral': (163, 179, 191)}
MARK = {'Tailwind': (18, 162, 113), 'Headwind': (223, 130, 56), 'Neutral': (163, 179, 191)}
LEFT, GAP = 64, 28
COLUMN = (W - 2 * LEFT - 3 * GAP) / 4
BAND = 200  # height of the strip the ribbon is drawn on
RING = 74
TILT = 0.72


def font(weight, size):
    return ImageFont.truetype(os.path.join(FONTS, f'ibm-plex-sans-{weight}-latin.woff2'), size)


def fit(draw, text, weight, size, width):
    """Largest size up to `size` at which the text fits the width."""
    while size > 12 and draw.textlength(text, font=font(weight, size)) > width:
        size -= 1
    return font(weight, size)


def blend(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def ribbon(rings, mid, half):
    """The page's guilloche ribbon, its ink taking a ring's color as it passes through."""
    img = Image.new('RGB', (W * SCALE, BAND * SCALE), PAPER)
    d = ImageDraw.Draw(img, 'RGBA')
    turn, sigma, steps, strands = 2 * math.pi / 190, 62, 420, 26

    def near(x):
        ink, held = RIBBON, 0.0
        for at, tone in rings:
            g = math.exp(-((x - at) / sigma) ** 2)
            ink, held = blend(ink, tone, g), max(held, g)
        return ink, half * (1 - 0.3 * held)

    xs = [-10 + (W + 20) * i / steps for i in range(steps + 1)]
    along = [near(x) for x in xs]
    for twist in (1, -1):
        for n in range(strands):
            phase = 2 * math.pi * n / strands
            last = None
            for x, (ink, width) in zip(xs, along):
                a = phase + twist * x * turn
                y = mid + (0.8 * math.sin(a) + 0.2 * math.sin(2 * a - twist * x * turn * 0.5)) * width
                here = (x * SCALE, y * SCALE)
                if last:
                    alpha = round(255 * (0.13 + 0.42 * (math.cos(a) + 1) / 2))
                    d.line([last, here], fill=ink + (alpha,), width=SCALE)
                last = here
    for at, tone in rings:
        last = None
        for i in range(2601):
            t = 2 * math.pi * i / 2600
            wind = t * 44
            big = 0.8 + 0.2 * math.cos(wind)
            px, py, pz = 0.2 * math.sin(wind), big * math.cos(t), big * math.sin(t)
            sx = px * math.cos(TILT) + pz * math.sin(TILT)
            sz = -px * math.sin(TILT) + pz * math.cos(TILT)
            here = ((at + sx * RING) * SCALE, (mid + py * RING) * SCALE)
            if last:
                alpha = round(255 * (0.25 + 0.6 * (sz + 1) / 2))
                d.line([last, here], fill=tone + (alpha,), width=SCALE)
            last = here
    return img.resize((W, BAND), Image.LANCZOS)


def main(spec_path):
    with open(spec_path, encoding='utf-8') as f:
        card = json.load(f)
    if len(card['readings']) != 4:
        raise SystemExit('expected four readings')
    img = Image.new('RGB', (W, H), PAPER)
    d = ImageDraw.Draw(img)

    d.text((LEFT, 46), 'Jake Percy', font=font(600, 26), fill=INK)
    d.text((LEFT + d.textlength('Jake Percy', font=font(600, 26)) + 14, 46),
           'Digital Asset Macro & Policy Monitor', font=font(400, 26), fill=MUTED)
    stamp = card['stamp']
    d.text((W - LEFT - d.textlength(stamp, font=font(500, 24)), 48), stamp, font=font(500, 24), fill=INK)
    title = 'Four questions on the backdrop for crypto'
    d.text((LEFT, 96), title, font=fit(d, title, 600, 54, W - 2 * LEFT), fill=INK)

    # The three measured readings hold a ring on the ribbon. The rulebook, a judgment, is not on the chain.
    lefts = [LEFT + i * (COLUMN + GAP) for i in range(4)]
    rings = [(lefts[i] + RING * math.sin(TILT) + 8, MARK.get(r['direction'], MARK['Neutral']))
             for i, r in enumerate(card['readings']) if r['measured']]
    img.paste(ribbon(rings, BAND / 2, 58), (0, 176))
    d = ImageDraw.Draw(img)

    # One size for the four questions and one for the four answers, set by the longest, so each row lines up.
    question = min((fit(d, r['question'], 500, 22, COLUMN) for r in card['readings']), key=lambda f: f.size)
    answer = min((fit(d, r['answer'], 600, 50, COLUMN) for r in card['readings']), key=lambda f: f.size)
    for x, r in zip(lefts, card['readings']):
        tone = TEXT.get(r['direction'], TEXT['Neutral'])
        d.text((x, 408), r['question'], font=question, fill=INK, anchor='ls')
        d.text((x, 464), r['answer'], font=answer, fill=tone, anchor='ls')
        for n, line in enumerate(r['figure']):
            d.text((x, 484 + n * 28), line, font=fit(d, line, 400, 22, COLUMN), fill=MUTED)

    d.line([(LEFT, H - 72), (W - LEFT, H - 72)], fill=LINE, width=1)
    # The address comes from site.config.json, through the card spec that scripts/og-card.cjs writes.
    d.text((LEFT, H - 54), card['url'], font=font(500, 22), fill=INK)
    # Who drafted and approved the edition. A picture cannot carry the merge date, so it states the rule.
    note = card['note'] + ' Not investment advice.'
    room = W - 2 * LEFT - d.textlength(card['url'], font=font(500, 22)) - 32
    note_font = fit(d, note, 400, 20, room)
    d.text((W - LEFT - d.textlength(note, font=note_font), H - 52), note, font=note_font, fill=MUTED)
    img.save(os.path.join(ROOT, 'src', 'og-image.png'), optimize=True)


if __name__ == '__main__':
    main(sys.argv[1])

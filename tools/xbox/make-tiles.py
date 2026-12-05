# Draws the Xbox/Windows tile and splash images for xbox/StewZombies/Assets.
# Run: python3 tools/xbox/make-tiles.py   (needs Pillow; uses the game's Anton font)
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
OUT = os.path.join(ROOT, 'xbox', 'StewZombies', 'Assets')
FONT = os.path.join(ROOT, 'assets', 'fonts', 'anton.woff2')
BG, INK, GLOW = (12, 10, 8), (242, 230, 201), (120, 255, 140)

def tile(w, h, lines, name, pad=0.12):
    im = Image.new('RGB', (w, h), BG)
    # ember vignette along the bottom edge
    ember = Image.new('RGB', (w, h), (0, 0, 0)); d = ImageDraw.Draw(ember)
    d.ellipse((-w * 0.3, h * 0.72, w * 1.3, h * 1.5), fill=(150, 50, 10))
    im = Image.blend(im, ember.filter(ImageFilter.GaussianBlur(max(2, h // 8))), 0.55)
    size = h
    while True:
        f = ImageFont.truetype(FONT, size)
        boxes = [f.getbbox(t) for t in lines]
        tw = max(b[2] - b[0] for b in boxes); th = sum(b[3] - b[1] for b in boxes) + (len(lines) - 1) * size * 0.12
        if tw <= w * (1 - 2 * pad) and th <= h * (1 - 2 * pad): break
        size -= 1
    glow = Image.new('RGB', (w, h), (0, 0, 0)); g = ImageDraw.Draw(glow); dr = ImageDraw.Draw(im)
    y = (h - th) / 2
    for t, b in zip(lines, boxes):
        x = (w - (b[2] - b[0])) / 2 - b[0]
        g.text((x, y - b[1]), t, font=f, fill=GLOW)
        y += (b[3] - b[1]) + size * 0.12
    im = Image.blend(im, Image.composite(glow, im, glow.convert('L')).filter(ImageFilter.GaussianBlur(max(1, size // 10))), 0.35)
    dr = ImageDraw.Draw(im); y = (h - th) / 2
    for t, b in zip(lines, boxes):
        x = (w - (b[2] - b[0])) / 2 - b[0]
        dr.text((x, y - b[1]), t, font=f, fill=INK)
        y += (b[3] - b[1]) + size * 0.12
    im.save(os.path.join(OUT, name), optimize=True)

os.makedirs(OUT, exist_ok=True)
tile(44, 44, ['SZ'], 'Square44x44Logo.png', 0.08)
tile(50, 50, ['SZ'], 'StoreLogo.png', 0.1)
tile(150, 150, ['STEW', 'ZOMBIES'], 'Square150x150Logo.png')
tile(310, 150, ['STEW ZOMBIES'], 'Wide310x150Logo.png')
tile(620, 300, ['STEW ZOMBIES'], 'SplashScreen.png', 0.18)
print('tiles written to', OUT)

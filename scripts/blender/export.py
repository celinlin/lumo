"""Turn the Blender studio renders into app assets: public/octo/<pose>.webp (560px) and <pose>-s.webp (200px),
plus the app icons (octopus over its golden aura on an oatmeal tile).

    python scripts/blender/export.py <render_dir>
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter

SRC = sys.argv[1]
POSES = ['idle', 'wave', 'explore', 'analyze', 'prepare', 'write', 'wait', 'send', 'response', 'celebrate', 'blocked', 'rest']
os.makedirs('public/octo', exist_ok=True)

def soften_edges(im):
    """Fade the alpha towards the frame so the floor shadow never ends on a hard edge."""
    w, h = im.size
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).ellipse((w * 0.02, h * 0.02, w * 0.98, h * 0.98), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(w * 0.06))
    r, g, b, a = im.split()
    a = Image.composite(a, Image.new('L', (w, h), 0), mask)
    return Image.merge('RGBA', (r, g, b, a))


for p in POSES:
    im = soften_edges(Image.open(os.path.join(SRC, f'{p}.png')).convert('RGBA'))
    for size, suffix in ((560, ''), (200, '-s')):
        im.resize((size, size), Image.LANCZOS).save(f'public/octo/{p}{suffix}.webp', 'WEBP', quality=90, method=6)


def aura(size):
    """Soft golden glow, same recipe as the .octo-aura CSS."""
    layer = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i in range(60, 0, -1):
        r = size * 0.46 * i / 60
        t = i / 60
        a = int(240 * (1 - t) ** 1.2)
        col = (255, int(150 + 46 * (1 - t)), int(80 + 40 * (1 - t)), a)
        cx, cy = size / 2, size * 0.5
        d.ellipse((cx - r, cy - r * 0.92, cx + r, cy + r * 0.92), fill=col)
    return layer.filter(ImageFilter.GaussianBlur(size * 0.04))


def tile(size, inset):
    base = Image.new('RGBA', (size, size), (245, 239, 223, 255))
    base.alpha_composite(aura(size))
    o = soften_edges(Image.open(os.path.join(SRC, 'idle.png')).convert('RGBA'))
    s = size - inset * 2
    base.alpha_composite(o.resize((s, s), Image.LANCZOS), (inset, inset + int(size * 0.02)))
    return base.convert('RGB')


for name, size, inset in (('icon-512.png', 512, 18), ('icon-192.png', 192, 7), ('maskable-512.png', 512, 80), ('apple-touch-icon.png', 180, 8)):
    tile(size, inset).save(f'public/{name}', optimize=True)
print('exported', len(POSES), 'poses + icons')

# favicon: the octopus alone, cropped to its silhouette, transparent
o = Image.open(os.path.join(SRC, 'idle.png')).convert('RGBA')
alpha = o.split()[3].point(lambda a: 255 if a > 200 else 0)  # ignore the faint floor shadow when cropping
box = alpha.getbbox()
c = o.crop(box)
side = max(c.size)
sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
sq.alpha_composite(c, ((side - c.size[0]) // 2, (side - c.size[1]) // 2))
sq.resize((64, 64), Image.LANCZOS).save('public/favicon.png', optimize=True)

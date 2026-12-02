"""Compose Blender renders: oatmeal preview sheet (review) and transparent WebP exports for the app."""
import sys, os
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
names = sys.argv[3].split(',')
tiles = []
for n in names:
    im = Image.open(os.path.join(src, f'{n}.png')).convert('RGBA')
    bg = Image.new('RGBA', im.size, (245, 239, 223, 255))
    bg.alpha_composite(im)
    tiles.append(bg)
w, h = tiles[0].size
cols = min(4, len(tiles))
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new('RGB', (w * cols, h * rows), (245, 239, 223))
for i, t in enumerate(tiles):
    sheet.paste(t.convert('RGB'), ((i % cols) * w, (i // cols) * h))
sheet.save(out)

"""
Noesis's icon is the owner's artwork (scripts/icons/noesis-artwork.png: the rounded blue tile with the open book
and sprout, on a transparent canvas with its own shadow). This cuts the tile out and writes every icon file from it.
build.mjs drew the earlier icon and is no longer run.

Run: python3 scripts/icons/from-artwork.py  (needs Pillow)
Writes public/icons/*.png, public/favicon.svg and public/noesis-mark.svg.
"""
import base64, io
from pathlib import Path
from PIL import Image

here = Path(__file__).resolve().parent
public = here.parent.parent / 'public'
art = Image.open(here / 'noesis-artwork.png').convert('RGBA')

# The tile alone: the opaque box inside the shadow.
solid = art.getchannel('A').point(lambda v: 255 if v >= 250 else 0)
box = solid.getbbox()
tile = art.crop(box)
side = max(tile.size)
tile = tile.resize((side, side), Image.LANCZOS)



def full_bleed(img):
  """The tile with its corners filled from the nearest opaque pixel of each row, for crops that make their own shape."""
  img = img.copy()
  w, h = img.size
  px = img.load()
  rows = []
  for y in range(h):
    xs = [x for x in range(w) if px[x, y][3] >= 250]
    rows.append((xs[0], xs[-1]) if xs else None)
  first = next(i for i, r in enumerate(rows) if r)
  last = max(i for i, r in enumerate(rows) if r)
  for y in range(h):
    src = min(max(y, first + 4), last - 4)
    a, b = rows[src]
    left, right = px[a + 6, src], px[b - 6, src]
    for x in range(w):
      if px[x, y][3] < 250:
        c = left if x < w / 2 else right
        p = px[x, y]
        t = p[3] / 255
        px[x, y] = tuple(round(p[i] * t + c[i] * (1 - t)) for i in range(3)) + (255,)
  return img


square = full_bleed(tile)

# The rounded icon: the full tile under a clean rounded square (the artwork's own corner, about 23.6% of the side),
# so none of its shadow comes along.
from PIL import ImageDraw
big = side * 4
mask = Image.new('L', (big, big), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), radius=round(big * 0.236), fill=255)
tile = square.copy()
tile.putalpha(mask.resize((side, side), Image.LANCZOS))
icons = public / 'icons'
icons.mkdir(parents=True, exist_ok=True)

for size in (64, 192, 256, 512):
  tile.resize((size, size), Image.LANCZOS).save(icons / f'icon-{size}.png', optimize=True)
square.resize((180, 180), Image.LANCZOS).convert('RGB').save(icons / 'apple-touch-icon.png', optimize=True)

# Maskable: a launcher crops to a circle of 80%, so the book sits smaller on the same blue.
canvas = square.resize((512, 512), Image.LANCZOS)
inner = square.resize((420, 420), Image.LANCZOS)
canvas.paste(inner, (46, 46))
canvas.convert('RGB').save(icons / 'icon-maskable-512.png', optimize=True)

buf = io.BytesIO()
tile.resize((96, 96), Image.LANCZOS).save(buf, 'PNG', optimize=True)
data = base64.b64encode(buf.getvalue()).decode()
svg = (
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 128 128">'
  f'<image width="128" height="128" href="data:image/png;base64,{data}"/></svg>\n'
)
(public / 'favicon.svg').write_text(svg)
(public / 'noesis-mark.svg').write_text(svg)
print('Noesis icons written from the artwork')

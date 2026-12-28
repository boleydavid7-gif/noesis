"""
Traces the white book and sprout out of the owner's artwork (noesis-artwork.png) into one SVG path on the icon's
1024 canvas, and writes it to src/lib/markGlyph.ts for the app's own mark. Traced at twice the size, so the path
matches the artwork to within its edge pixels.

Run: python3 -I scripts/icons/trace-glyph.py  (needs Pillow, numpy and potracer: pip install potracer)
"""
from pathlib import Path
import numpy as np
import potrace
from PIL import Image, ImageFilter

here = Path(__file__).resolve().parent
art = Image.open(here / 'noesis-artwork.png').convert('RGBA')
box = art.getchannel('A').point(lambda v: 255 if v >= 250 else 0).getbbox()
tile = art.crop(box).convert('L').resize((1024, 1024), Image.LANCZOS)
gray = tile.resize((2048, 2048), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
white = np.array(gray) > 150
# The tile's lit top edge is not part of the glyph.
white[:160, :] = white[-160:, :] = False
white[:, :160] = white[:, -160:] = False

curves = potrace.Bitmap(white).trace(turdsize=50, alphamax=1.1, opticurve=True, opttolerance=0.3)


def at(p):
    return f'{p.x / 2:.1f} {p.y / 2:.1f}'


paths = []
for curve in curves:
    d = [f'M{at(curve.start_point)}']
    for s in curve.segments:
        d.append(f'L{at(s.c)} L{at(s.end_point)}' if s.is_corner else f'C{at(s.c1)} {at(s.c2)} {at(s.end_point)}')
    paths.append(' '.join(d) + ' Z')
# potracer's first curve is the canvas's own edge; the rest are the glyph and the two cuts through its leaves.
glyph = ' '.join(paths[1:])

(here.parent.parent / 'src/lib/markGlyph.ts').write_text(
    "// Noesis's glyph, traced from the icon artwork by scripts/icons/trace-glyph.py, on the icon's 1024 canvas.\n"
    "// One path: the book with its sprout, the cuts through the leaves as holes (draw with fill-rule evenodd).\n"
    f"export const MARK_GLYPH =\n  '{glyph}'\n"
)
print('markGlyph.ts written')

# AI-Model: claude-opus-5-6
# Makes web/assets/nave.webp and web/assets/glass.webp from the photographs named in web/assets/README.md.
#   python nave.py <folder with screen.jpg, rose.jpg, lancets.jpg, wall.jpg> <output folder>     needs numpy, pillow
# The arch over the choir screen of Lincoln is closed with a wall, and the wall gets the glass of Notre-Dame.
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
source, target = sys.argv[1:3]
S = 3400 / 1400  # everything below is measured on the photograph at a width of 1400
photo = Image.open(f"{source}/screen.jpg").convert("RGB")
photo = photo.resize((3400, round(photo.height * 3400 / photo.width)), Image.LANCZOS)
W, H = photo.size
cx, cy, r = 697.5, 445, 212  # the rose
edge = [(482, 845), (482, 440), (484, 392), (489, 350), (500, 300), (517, 255), (541, 212), (570, 172), (604, 136), (645, 102), (697.5, 74)]
arch = edge + [(2 * cx - x, y) for x, y in edge[::-1][1:]]
mask = Image.new("L", (W, H), 0)
draw = ImageDraw.Draw(mask)
draw.polygon([(x * S, y * S) for x, y in arch], fill=255)
draw.rectangle([452 * S, 796 * S, 483 * S, 845 * S], fill=255)  # the red curtain
draw.rectangle([912 * S, 796 * S, 943 * S, 845 * S], fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(1.2))
tile = Image.open(f"{source}/wall.jpg").convert("RGB").resize((520, 520), Image.LANCZOS)
wall = Image.new("RGB", (W, H))
for y in range(0, H, 520):
    for x in range(0, W, 520):
        wall.paste(tile, (x, y))
wall = np.asarray(wall, np.float32) * 1.25
# mouldings: rings around the rose and a ledge over the lancets, lit from below
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) / S
d = np.hypot(xx - cx, yy - cy)
shade = np.ones((H, W), np.float32)
for a, b in [(r + 1, r + 5), (r + 7, r + 9)]:
    t = np.clip((d - a) / (b - a), 0, 1)
    shade += np.where((d > a) & (d < b), np.sin(t * np.pi * 2) * 0.55, 0) * np.where(yy < cy, 1, -1)
for y0 in (664, 818):
    t = (yy - y0) / 7
    shade += np.where((t > 0) & (t < 1), np.sin(t * np.pi * 2) * -0.6, 0)
inside = np.asarray(mask.filter(ImageFilter.GaussianBlur(26)), np.float32) / 255
shade *= np.where(d < r, 0.22, 1) * np.where((yy > 671) & (yy < 818) & (np.abs(xx - cx) < 208), 0.3, 1)
wall *= (shade * np.clip(inside * 1.6 - 0.55, 0.25, 1))[..., None]
m = (np.asarray(mask, np.float32) / 255)[..., None]
out = np.asarray(photo, np.float32) * (1 - m) + wall * m
Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(f"{target}/nave.webp", quality=78, method=6)

# the glass: x from cx - r to cx + r, y from cy - r to 845, three pixels for each unit
gw, gh = 2 * r * 3, (845 - (cy - r)) * 3
glass = Image.new("RGB", (gw, gh))
k = 2209 / 900
rose = Image.open(f"{source}/rose.jpg").convert("RGB")
side = 415 * k
rose = rose.crop((round(450 * k - side), round(445 * k - side), round(450 * k + side), round(445 * k + side))).resize((gw, gw), Image.LANCZOS)
glass.paste(rose, (0, 0))
ImageDraw.Draw(glass).rectangle([0, (651 - cy + r) * 3, gw, gh], fill=0)
q = 2636 / 1300
lancets = Image.open(f"{source}/lancets.jpg").convert("RGB")
lancets = lancets.crop((round(36 * q), 2215 + round(196 * q), round(1246 * q), 2215 + round(510 * q)))
lancets = lancets.resize((400 * 3, 112 * 3), Image.LANCZOS)
a = np.asarray(lancets, np.float32)
a *= np.clip((a.max(-1, keepdims=True) - 60) / 50, 0, 1)  # only the glass, the brown stone is ours
glass.paste(Image.fromarray(a.astype(np.uint8)), ((gw - 1200) // 2, (690 - cy + r) * 3))
glass.save(f"{target}/glass.webp", quality=86, method=6)
print(photo.size, glass.size)

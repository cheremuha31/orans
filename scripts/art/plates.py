# AI-Model: claude-opus-5-6
# Makes web/assets/plates/: one work for each sphere of life, and a small square of it for the list of prayers.
#   python plates.py <folder with health.jpg, sleep.jpg, ...> <output folder>     needs pillow
# Where each work comes from: web/references.js
import sys
from pathlib import Path
from PIL import Image, ImageOps

source, target = Path(sys.argv[1]), Path(sys.argv[2])
# the paper around the print, as parts of width and height: left, top, right, bottom
trim = {
    "family": (0.035, 0.1, 0.965, 0.965), "money": (0.05, 0.085, 0.95, 0.95), "sleep": (0.13, 0.08, 0.87, 0.88),
    "meaning": (0.03, 0.02, 0.96, 0.98), "love": (0.02, 0.06, 0.98, 0.995), "study": (0.01, 0.01, 0.99, 0.985),
    "mind": (0.02, 0.02, 0.98, 0.98), "time": (0.1, 0.26, 0.9, 1), "friendship": (0.02, 0.015, 0.98, 0.985),
    "caller": (0.01, 0.01, 0.99, 0.99), "safety": (0.03, 0.02, 0.97, 0.98), "hands": (0.02, 0.02, 0.98, 0.98),
}
# the middle of the square and its side, as parts of the trimmed picture (side: of the shorter edge)
focus = {
    "caller": (0.35, 0.45, 0.8), "health": (0.42, 0.55, 0.95), "sleep": (0.45, 0.55, 0.95), "mind": (0.72, 0.4, 0.62),
    "family": (0.62, 0.62, 0.85), "friendship": (0.5, 0.75, 0.9), "love": (0.45, 0.75, 0.8), "study": (0.6, 0.55, 0.7),
    "future": (0.5, 0.62, 0.7), "craft": (0.6, 0.55, 0.85), "creation": (0.45, 0.42, 0.8), "money": (0.5, 0.55, 0.9),
    "home": (0.3, 0.72, 0.75), "time": (0.5, 0.55, 0.95), "safety": (0.5, 0.45, 0.9), "joy": (0.45, 0.35, 0.8), "meaning": (0.5, 0.35, 0.9),
}
target.mkdir(parents=True, exist_ok=True)
for path in sorted(source.glob("*.jpg")):
    name = path.stem
    image = Image.open(path).convert("RGB")
    a, b, c, d = trim.get(name, (0, 0, 1, 1))
    image = image.crop((round(a * image.width), round(b * image.height), round(c * image.width), round(d * image.height)))
    if name in focus:
        x, y, side = focus[name]
        half = side * min(image.size) / 2
        x = min(max(x * image.width, half), image.width - half)
        y = min(max(y * image.height, half), image.height - half)
        small = image.crop((round(x - half), round(y - half), round(x + half), round(y + half))).resize((224, 224), Image.LANCZOS)
        ImageOps.autocontrast(small, 0.5, preserve_tone=True).save(target / f"{name}-small.webp", quality=80, method=6)
    image.thumbnail((820, 1000), Image.LANCZOS)
    image.save(target / f"{name}.webp", quality=76, method=6)

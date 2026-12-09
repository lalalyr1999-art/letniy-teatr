from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
candidates = root / "img" / "candidates"
design = root / "img" / "design"

with Image.open(candidates / "hero-illustration-v1.png") as image:
    hero = image.convert("RGB")
    hero.save(design / "hero-theatre-4k.webp", "WEBP", quality=90, method=6)
    # Квадратный мобильный кадр сохраняет всю сцену, красную крышу и первые ряды.
    mobile = hero.crop((880, 0, 2320, 1440))
    mobile.save(design / "hero-theatre-mobile.webp", "WEBP", quality=90, method=6)

with Image.open(candidates / "footer-illustration-v1.png") as image:
    footer = image.convert("RGB")
    footer.save(design / "footer-theatre-white.webp", "WEBP", quality=90, method=6)

for name in ["hero-theatre-4k.webp", "hero-theatre-mobile.webp", "footer-theatre-white.webp"]:
    file = design / name
    with Image.open(file) as image:
        print(f"{name}: {image.size}, {file.stat().st_size} bytes")

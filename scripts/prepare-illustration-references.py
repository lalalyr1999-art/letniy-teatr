from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
source = root / "references" / "15-original.png"
target = root / "references" / "15-preview.jpg"
with Image.open(source) as image:
    image = image.convert("RGB")
    image.thumbnail((1800, 1800), Image.Resampling.LANCZOS)
    image.save(target, "JPEG", quality=86, optimize=True)
    print(f"Исходный кадр: {source.name}; рабочая копия: {image.size}")
for relative in ["references/15-preview.jpg", "img/design/hero-theatre-4k.webp", "img/design/footer-theatre-white.webp"]:
    file = root / relative
    with Image.open(file) as image:
        print(f"{relative}: {image.size}, {file.stat().st_size} bytes")

for name in ["hero-illustration-v1", "footer-illustration-v1"]:
    source = root / "img" / "candidates" / f"{name}.png"
    if not source.exists():
        continue
    target = source.with_name(f"{name}-preview.jpg")
    with Image.open(source) as image:
        image = image.convert("RGB")
        image.thumbnail((1800, 1800), Image.Resampling.LANCZOS)
        image.save(target, "JPEG", quality=88, optimize=True)
        print(f"Предпросмотр: {target.name}, {image.size}, {target.stat().st_size} bytes")

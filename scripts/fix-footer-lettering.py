from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageOps

root = Path(__file__).resolve().parent.parent
source = root / "img" / "candidates" / "footer-illustration-v1.png"
lettering_source = root / "references" / "footer-lettering-exact-user.png"
target = root / "img" / "candidates" / "footer-illustration-v4.png"
design = root / "img" / "design" / "footer-theatre-white.webp"
preview = root / "img" / "candidates" / "footer-illustration-v4-preview.jpg"
area = root / "references" / "footer-lettering-area-v4.png"

with Image.open(source) as original:
    image = original.convert("RGB")
    # Убираем прежнюю надпись, сохраняя кирпичную фактуру одобренной иллюстрации.
    tile = image.crop((840, 770, 940, 832))
    patch = Image.new("RGB", (370, 66))
    for index, x in enumerate(range(0, patch.width, tile.width)):
        part = ImageOps.mirror(tile) if index % 2 else tile
        patch.paste(part, (x, 0))
    mask = Image.new("L", patch.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((2, 2, patch.width - 3, patch.height - 3), radius=5, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(2.2))
    image.paste(patch, (465, 768), mask)

    # Используем точные очертания присланного пользователем логотипа,
    # удаляем только его голубой фон и делаем буквы белыми для кирпичной стены.
    with Image.open(lettering_source) as rendered:
        rendered = rendered.convert("RGB")
        background = rendered.getpixel((0, 0))
        lettering = Image.new("RGBA", rendered.size, (255, 253, 245, 0))
        pixels = []
        for red, green, blue in rendered.getdata():
            difference = max(abs(red - background[0]), abs(green - background[1]), abs(blue - background[2]))
            alpha = max(0, min(255, round((difference - 3) / 145 * 255)))
            pixels.append((255, 253, 245, alpha))
        lettering.putdata(pixels)
        lettering = lettering.crop(lettering.getbbox())
        width = 270
        height = round(lettering.height * width / lettering.width)
        lettering = lettering.resize((width, height), Image.Resampling.LANCZOS)
        position = (1400, 837)
        shadow = Image.new("RGBA", image.size, (0, 0, 0, 0))
        alpha = lettering.getchannel("A").point(lambda value: round(value * .42))
        shadow_layer = Image.new("RGBA", lettering.size, (55, 30, 21, 0))
        shadow_layer.putalpha(alpha)
        shadow.paste(shadow_layer, (position[0] + 2, position[1] + 2), shadow_layer)
        shadow = shadow.filter(ImageFilter.GaussianBlur(1.0))
        result = Image.alpha_composite(image.convert("RGBA"), shadow)
        result.paste(lettering, position, lettering)
        image = result.convert("RGB")

    image.save(target, "PNG", optimize=True)
    image.save(design, "WEBP", quality=90, method=6)
    image.crop((1120, 690, 1770, 950)).save(area)
    image.thumbnail((1800, 1800), Image.Resampling.LANCZOS)
    image.save(preview, "JPEG", quality=88, optimize=True)

for file in (target, design, preview, area):
    print(file, file.stat().st_size)

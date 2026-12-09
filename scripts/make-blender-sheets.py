from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
source = root / 'verification' / 'blender-core'
font = ImageFont.truetype('arial.ttf', 20)

def make(name, patterns, columns, size):
    paths = []
    for pattern in patterns:
        paths.extend(sorted(source.glob(pattern)))
    label = 30
    rows = (len(paths) + columns - 1) // columns
    sheet = Image.new('RGB', (columns * size, rows * (size + label)), '#202326')
    draw = ImageDraw.Draw(sheet)
    for index, path in enumerate(paths):
        with Image.open(path) as original:
            image = original.convert('RGB').resize((size, size), Image.Resampling.LANCZOS)
        x, y = index % columns * size, index // columns * (size + label)
        sheet.paste(image, (x, y))
        draw.text((x + 8, y + size + 3), path.stem, fill='white', font=font)
    output = source / name
    sheet.save(output, quality=92)
    print(output)

make('blender-orbit-sheet.jpg', ['orbit-*.png', 'top.png'], 3, 400)
make('blender-details-sheet.jpg', ['supports-close-*.png', 'canopy-close-*.png'], 5, 320)

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
paths = sorted((root / 'img' / 'views').glob('*.jpg'))
thumb_w, thumb_h, label_h = 600, 400, 42
cols = 2
rows = (len(paths) + cols - 1) // cols
sheet = Image.new('RGB', (cols * thumb_w, rows * (thumb_h + label_h)), '#202326')
draw = ImageDraw.Draw(sheet)
font = ImageFont.truetype('arial.ttf', 25)
for index, path in enumerate(paths):
    with Image.open(path) as source:
        image = source.convert('RGB')
        image.thumbnail((thumb_w, thumb_h), Image.Resampling.LANCZOS)
        x = (index % cols) * thumb_w
        y = (index // cols) * (thumb_h + label_h)
        sheet.paste(image, (x + (thumb_w - image.width) // 2, y + (thumb_h - image.height) // 2))
        draw.text((x + 14, y + thumb_h + 7), path.name, fill='white', font=font)
out = root / 'verification' / 'reference-views-sheet.jpg'
out.parent.mkdir(exist_ok=True)
sheet.save(out, quality=91)
print(out)

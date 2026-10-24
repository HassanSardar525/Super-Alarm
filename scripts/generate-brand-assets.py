from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parent.parent / 'assets'
for filename, background in [('icon.png', '#121316'), ('adaptive-icon.png', (0, 0, 0, 0))]:
    image = Image.new('RGBA', (1024, 1024), background)
    draw = ImageDraw.Draw(image)
    mint = '#a3f2c3'
    draw.arc((240, 260, 780, 800), 0, 360, fill=mint, width=38)
    draw.line((510, 400, 510, 540, 620, 610), fill=mint, width=38)
    draw.arc((190, 185, 420, 390), 190, 295, fill=mint, width=40)
    draw.arc((610, 185, 840, 390), 245, 350, fill=mint, width=40)
    draw.line((320, 765, 290, 815), fill=mint, width=34)
    draw.line((700, 765, 730, 815), fill=mint, width=34)
    draw.rounded_rectangle((600, 540, 820, 780), radius=28, fill='#121316')
    for x, y in [(635, 575), (730, 575), (635, 670)]:
        draw.rounded_rectangle((x, y, x + 64, y + 64), radius=8, outline=mint, width=12)
    for x, y in [(730, 670), (765, 670), (730, 705), (765, 740)]:
        draw.rectangle((x, y, x + 24, y + 24), fill=mint)
    image.save(root / filename)
print('Generated app and adaptive icons.')

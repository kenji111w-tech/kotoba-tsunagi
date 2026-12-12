"""縛りしりとりのアイコン（オリジナルの図形）: python3 tools/make_icons.py"""
from PIL import Image, ImageDraw, ImageFont
import os
S = 1024
img = Image.new("RGB", (S, S), (13, 17, 23))
d = ImageDraw.Draw(img)
for k in range(1, 16):
    d.line([0, k * 64, S, k * 64], fill=(20, 27, 37), width=3)
font = None
for f in ["/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc", "/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc"]:
    if os.path.exists(f):
        font = ImageFont.truetype(f, 330, index=0)
        break
# 2枚の 札：「縛」→「り」
d.rounded_rectangle([90, 170, 520, 700], radius=40, fill=(233, 237, 243))
d.text((305, 430), "縛", font=font, fill=(13, 17, 23), anchor="mm")
d.rounded_rectangle([560, 330, 940, 860], radius=40, fill=(28, 42, 61))
d.text((750, 590), "り", font=font, fill=(233, 237, 243), anchor="mm")
d.line([520, 470, 560, 560], fill=(124, 198, 255), width=22)
d.rectangle([90, 760, 520, 800], fill=(124, 198, 255))
out = os.path.join(os.path.dirname(__file__), "..", "icons")
for n in (180, 192, 512):
    img.resize((n, n), Image.LANCZOS).save(os.path.join(out, f"icon-{n}.png"), optimize=True)
print("ok")

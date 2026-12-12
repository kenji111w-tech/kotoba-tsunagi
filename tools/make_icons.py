"""③ ことばつなぎの アイコン（オリジナルの図形）: python3 tools/make_icons.py"""
from PIL import Image, ImageDraw, ImageFont
import os
S = 2048
img = Image.new("RGB", (S, S), "#e7f3ec")
d = ImageDraw.Draw(img)
ol = "#23263a"; w = 40
font = ImageFont.truetype("/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc", 560)
# そら と おひさま
d.ellipse([1500, 200, 1840, 540], fill="#ffc857", outline=ol, width=30)
# せんろ
d.rectangle([0, 1640, S, 1700], fill="#6b4a2b")
for i in range(11):
    d.rectangle([i * 200 + 30, 1700, i * 200 + 140, 1790], fill="#a0643a")
# きかんしゃ
d.polygon([(110, 1580), (110, 900), (560, 900), (560, 640), (760, 640), (760, 900), (860, 900), (860, 1580)], fill="#2e7d5b", outline=ol)
d.line([(110, 1580), (110, 900), (560, 900), (560, 640), (760, 640), (760, 900), (860, 900), (860, 1580), (110, 1580)], fill=ol, width=w)
d.rectangle([190, 990, 460, 1210], fill="#bfe3f5", outline=ol, width=30)
for cx in (280, 700):
    d.ellipse([cx - 120, 1500, cx + 120, 1740], fill=ol)
# きゃくしゃ（「あ」）
d.rounded_rectangle([960, 820, 1940, 1580], radius=90, fill="#fffdf6", outline=ol, width=w)
d.text((1450, 1170), "あ", font=font, fill=ol, anchor="mm")
for cx in (1160, 1740):
    d.ellipse([cx - 120, 1500, cx + 120, 1740], fill=ol)
d.rectangle([860, 1380, 960, 1440], fill=ol)
# けむり
for (x, y, r) in ((700, 520, 90), (860, 380, 120), (1080, 260, 150)):
    d.ellipse([x - r, y - r, x + r, y + r], fill="#ffffff", outline=ol, width=24)
out = os.path.join(os.path.dirname(__file__), "..", "icons")
os.makedirs(out, exist_ok=True)
for n in (180, 192, 512):
    img.resize((n, n), Image.LANCZOS).save(os.path.join(out, f"icon-{n}.png"), optimize=True)
print("ok")

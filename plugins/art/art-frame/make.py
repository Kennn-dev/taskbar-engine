"""Vẽ hình mẫu (vịt con đi bộ) và biểu tượng của plugin Khung ảnh động.

Chạy: python3 plugins/art/art-frame/make.py   (cần Pillow)
Hình tự vẽ bằng code trong repo này, không lấy từ nguồn nào khác.
"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[2] / "builtin" / "art-frame"
COLORS = {"o": "#4a2f1b", "y": "#ffd34e", "d": "#f0a92e", "w": "#fff3c4", "b": "#ff7a3d", "e": "#2b1a10"}
BODY = [
    "..........oooo....",
    ".........oyyyyo...",
    "........oywyyeyo..",
    "........oyyyyyybbo",
    ".oo.....oyyyyybbo.",
    "oyyo....oyyyyyoo..",
    "oyyyoooooyyyyo....",
    ".oyyyyyyyyyyyyo...",
    ".oyydddddyyyyyo...",
    ".oyyyddddyyyyyo...",
    "..oyyyyyyyyyyo....",
    "...ooyyyyyyoo.....",
    ".....oooooo.......",
]
# Hai chân ở từng nhịp: (cột, số hàng chìm xuống).
LEGS = [((6, 3), (10, 3)), ((5, 2), (11, 3)), ((6, 3), (10, 3)), ((7, 3), (9, 2))]
BOB = [0, 1, 0, 1]


def frame(n: int) -> Image.Image:
    im = Image.new("RGBA", (18, 16))
    px = im.load()
    for x, length in LEGS[n]:
        for y in range(length):
            px[x, 12 + y + (3 - length)] = COLORS_RGBA["b"]
        px[x + 1, 14 if length == 3 else 13] = COLORS_RGBA["b"]
    top = 1 - BOB[n]
    for y, row in enumerate(BODY):
        for x, c in enumerate(row):
            if c != ".":
                px[x, y + top] = COLORS_RGBA[c]
    return im


COLORS_RGBA = {k: tuple(int(v[i : i + 2], 16) for i in (1, 3, 5)) + (255,) for k, v in COLORS.items()}

if __name__ == "__main__":
    frames = [frame(n) for n in range(4)]
    frames[0].save(OUT / "demo.gif", save_all=True, append_images=frames[1:], duration=140, loop=0, disposal=2)
    icon = Image.new("RGBA", (128, 128))
    d = ImageDraw.Draw(icon)
    d.rounded_rectangle((4, 4, 123, 123), 26, fill="#2f6f8f")
    d.rounded_rectangle((16, 16, 111, 111), 14, fill="#bfe6ef")
    d.rectangle((16, 88, 111, 97), fill="#7cc06a")
    d.rounded_rectangle((16, 88, 111, 111), 14, fill="#7cc06a")
    duck = frames[0].resize((72, 64), Image.NEAREST)
    icon.alpha_composite(duck, (28, 32))
    icon.save(OUT / "icon.png")

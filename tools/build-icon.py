"""Draws the site icon into icons/: 塾 in flat slate grey, in the manner of a
console logo, on a white tile, which stands out on a black tab bar or home
screen.

Needs Pillow and a heavy Japanese gothic font (default: BIZ UDGothic Bold on Windows).

Usage:
  python tools/build-icon.py [font.ttc] [preview.png]
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
FONT = sys.argv[1] if len(sys.argv) > 1 else "C:/Windows/Fonts/BIZ-UDGothicB.ttc"
SIZE = 1024
INK = (120, 144, 156, 255)  # slate grey
WHITE = (255, 255, 255, 255)


def tile(rounded=True):
    image = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    ImageDraw.Draw(image).rounded_rectangle([0, 0, SIZE - 1, SIZE - 1], radius=220 if rounded else 0, fill=WHITE)
    art = Image.new("RGBA", (SIZE * 2, SIZE * 2), (0, 0, 0, 0))
    ImageDraw.Draw(art).text((SIZE // 4, SIZE // 4), "塾", font=ImageFont.truetype(FONT, SIZE), fill=INK)
    # Centre the character, with a margin inside the tile.
    art = art.crop(art.getbbox())
    scale = SIZE * 0.82 / max(art.size)
    art = art.resize((round(art.width * scale), round(art.height * scale)), Image.LANCZOS)
    image.alpha_composite(art, ((SIZE - art.width) // 2, (SIZE - art.height) // 2))
    return image


def main():
    image = tile()
    # A phone's home screen rounds the corners itself, so its icon is full square.
    square = tile(rounded=False)

    out = os.path.join(ROOT, "icons")
    os.makedirs(out, exist_ok=True)
    for name, size, art in (("icon-32.png", 32, image), ("icon-180.png", 180, square), ("icon-512.png", 512, image)):
        art.resize((size, size), Image.LANCZOS).save(os.path.join(out, name))
    image.resize((64, 64), Image.LANCZOS).save(os.path.join(out, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

    # How it looks on black, large and at the sizes a browser shows it (not part of the site).
    if len(sys.argv) > 2:
        sheet = Image.new("RGBA", (760, 440), (0, 0, 0, 255))
        left = 20
        for size in (400, 180, 64, 32, 16):
            sheet.alpha_composite(image.resize((size, size), Image.LANCZOS), (left, 20))
            left += size + 14
        sheet.save(sys.argv[2])


if __name__ == "__main__":
    main()

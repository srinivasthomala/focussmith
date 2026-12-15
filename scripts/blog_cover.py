"""Make a cover picture for a FocusSmith blog post.

The picture is 1200x630 (the size link previews on X, LinkedIn and Slack use),
in the site's dark style: the post title on the left, a product screenshot on
the right. It is shown on the blog list, at the top of the post, and as the
post's link preview.

    python scripts/blog_cover.py --slug how-to-block-websites-on-chrome \
        --title "How to block websites on Chrome" \
        --screenshot docs/store/2-blocked.png

Writes web/public/blog/<slug>.png. Then add to the post's header:
    image: /blog/<slug>.png
    imageAlt: <one sentence describing the picture>
"""

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H = 1200, 630
TEAL = (45, 212, 191)
WHITE = (245, 248, 250)
MUTED = (148, 163, 184)
BOLD = "C:/Windows/Fonts/segoeuib.ttf"
REGULAR = "C:/Windows/Fonts/segoeui.ttf"


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(path, size)
    except OSError:  # not on Windows
        return ImageFont.load_default(size)


def wrap(draw: ImageDraw.ImageDraw, text: str, f, width: int) -> list[str]:
    lines, line = [], ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if draw.textlength(trial, font=f) <= width:
            line = trial
        else:
            lines.append(line)
            line = word
    lines.append(line)
    return lines


def background() -> Image.Image:
    bg = Image.new("RGB", (W, H), (4, 8, 16))
    glow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(glow).ellipse((-300, -400, 700, 500), fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(150))
    return Image.composite(Image.new("RGB", (W, H), (9, 46, 48)), bg, glow)


def make(title: str, screenshot: Path | None, out: Path) -> None:
    img = background()
    d = ImageDraw.Draw(img)
    text_w = 560 if screenshot else 1040

    # Title: largest size that fits in 4 lines.
    for size in range(64, 34, -2):
        f = font(BOLD, size)
        lines = wrap(d, title, f, text_w)
        if len(lines) <= 4:
            break
    line_h = int(size * 1.18)
    block_h = line_h * len(lines)
    y = (H - block_h) // 2 + 10
    d.text((64, y - 62), "FocusSmith Blog", font=font(BOLD, 26), fill=TEAL)
    for line in lines:
        d.text((64, y), line, font=f, fill=WHITE)
        y += line_h
    d.text((64, H - 70), "focussmith.com", font=font(REGULAR, 22), fill=MUTED)

    if screenshot:
        shot = Image.open(screenshot).convert("RGB")
        sw = 520
        sh = round(shot.height * sw / shot.width)
        if sh > 420:
            sh = 420
            sw = round(shot.width * sh / shot.height)
        shot = shot.resize((sw, sh), Image.LANCZOS)
        x0, y0 = W - sw - 56, (H - sh) // 2
        shadow = Image.new("L", (W, H), 0)
        ImageDraw.Draw(shadow).rounded_rectangle((x0 + 8, y0 + 14, x0 + sw + 8, y0 + sh + 14), 16, fill=160)
        img = Image.composite(Image.new("RGB", (W, H), (0, 0, 0)), img, shadow.filter(ImageFilter.GaussianBlur(18)))
        mask = Image.new("L", (sw, sh), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, sw - 1, sh - 1), 14, fill=255)
        border = Image.new("RGB", (sw + 2, sh + 2), (40, 52, 70))
        bmask = Image.new("L", (sw + 2, sh + 2), 0)
        ImageDraw.Draw(bmask).rounded_rectangle((0, 0, sw + 1, sh + 1), 15, fill=255)
        img.paste(border, (x0 - 1, y0 - 1), bmask)
        img.paste(shot, (x0, y0), mask)

    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, optimize=True)
    print(f"Wrote {out.relative_to(ROOT)} ({W}x{H})")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--slug", required=True, help="the post's file name without .md")
    p.add_argument("--title", required=True, help="text for the picture (can be shorter than the post title)")
    p.add_argument("--screenshot", type=Path, help="optional product screenshot for the right side")
    a = p.parse_args()
    shot = a.screenshot if a.screenshot is None or a.screenshot.is_absolute() else ROOT / a.screenshot
    make(a.title, shot, ROOT / "web" / "public" / "blog" / f"{a.slug}.png")


if __name__ == "__main__":
    main()

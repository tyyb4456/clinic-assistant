"""Build the landing page images from the originals in assets-src/.

    python scripts/landing-images.py        (run from frontend/; needs Pillow only)

Writes to public/:
  hero.webp, how-it-works.webp, features.webp, safe.webp, pilot.webp   section images
  features/{sources,languages,handoff,updates,unanswered,quality}.webp  6 icons cut from features/*.jpeg
  avatar.webp                                                          mascot face, for the brand and chat card
  favicon.png, apple-touch-icon.png, og-image.jpg                       from the hero image

The section originals are 1344x756, so nothing is upscaled: the "about 1600px" target is capped at the
source width. Hero, safe and pilot are cropped to their subject, so text placed next to them can
never sit on top of the illustration.
"""

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps, ImageStat

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src"
OUT = ROOT / "public"
QUALITY = 82
MAX_WIDTH = 1600

# (left, top, right, bottom) in source pixels. None keeps the whole image.
CROPS: dict[str, tuple[int, int, int, int] | None] = {
    "hero": (620, 100, 1300, 700),  # chat window, mascot and floating icons; the empty left side is dropped
    "how-it-works": (40, 170, 1304, 600),  # 3 scenes, still centred on 1/6, 1/2 and 5/6 of the width
    "features": None,  # single mode only
    "safe": (545, 180, 1305, 640),  # question, mascot and staff desk
    "pilot": (80, 80, 720, 700),  # mascot with the gift
}

# Feature icons, one 1024x1024 original each in assets-src/features/
ICON_NAMES = ["sources", "languages", "handoff", "updates", "unanswered", "quality"]
ICON_WORK_SIZE = 512  # cut at this size: averages out the grain and keeps the flood fills quick
ICON_SIZE = 256  # longest side; shown at 64-88 CSS px, so this covers 3x screens
ICON_MARGIN = 0.06  # transparent margin around the trimmed icon, as a share of its size
# Distance from the sheet background (0-255, largest channel) that counts as "not background".
# The folded paper corners are under 12 off the background and its grain reaches ~4, so this sits
# between the two; it also catches each icon's drop shadow.
EDGE_THRESHOLD = 8
# Background seen through an icon, which fill_holes would keep: a point inside it, at ICON_WORK_SIZE
ICON_HOLES = {"handoff": (382, 288)}  # gap inside the arrow's loop
# The icons float, so each drop shadow is a separate blob below its icon. A shadow is never more
# than ~35 off the background at its darkest; every drawn part (paper outlines, colour) goes past this.
SHADOW_MAX = 48

AVATAR_BOX = (978, 196, 1188, 406)  # mascot head in hero.jpeg


def save_webp(image: Image.Image, name: str) -> None:
    if image.width > MAX_WIDTH:
        image = image.resize((MAX_WIDTH, round(image.height * MAX_WIDTH / image.width)), Image.LANCZOS)
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=QUALITY, method=6)
    print(f"{path.relative_to(ROOT)}  {image.width}x{image.height}  {path.stat().st_size // 1024} KB")


def section_images() -> None:
    for name, box in CROPS.items():
        image = Image.open(SRC / f"{name}.jpeg").convert("RGB")
        save_webp(image.crop(box) if box else image, f"{name}.webp")


def distance_from(image: Image.Image, color: tuple[int, int, int]) -> Image.Image:
    """Per pixel, the largest channel difference from `color` (0-255, mode L)."""
    diff = ImageChops.difference(image, Image.new("RGB", image.size, color))
    r, g, b = diff.split()
    return ImageChops.lighter(ImageChops.lighter(r, g), b)


def border_color(image: Image.Image) -> tuple[int, int, int]:
    w, h = image.size
    points = [(x, y) for x in range(0, w, 8) for y in (2, h - 3)] + [(x, y) for y in range(0, h, 8) for x in (2, w - 3)]
    channels = list(zip(*(image.getpixel(p) for p in points)))
    return tuple(sorted(c)[len(c) // 2] for c in channels)  # median, so a stray shadow pixel does not count


def fill_holes(mask: Image.Image) -> Image.Image:
    """Flood the background in from the border; whatever it cannot reach is inside a shape."""
    padded = ImageOps.expand(mask, border=1, fill=0)
    ImageDraw.floodfill(padded, (0, 0), 128)
    outside = padded.crop((1, 1, padded.width - 1, padded.height - 1)).point(lambda v: 255 if v == 128 else 0)
    return ImageChops.invert(outside)


def drop_shadow_blobs(mask: Image.Image, distance: Image.Image) -> Image.Image:
    """Keep the connected blobs that contain a clearly drawn pixel; drop shadows and noise specks."""
    work = mask.copy()
    pixels = work.load()
    keep = Image.new("L", mask.size, 0)
    label = 1
    for y in range(0, work.height, 2):
        for x in range(0, work.width, 2):
            if pixels[x, y] != 255:
                continue
            ImageDraw.floodfill(work, (x, y), label)
            blob = work.point(lambda v, label=label: 255 if v == label else 0)
            if ImageStat.Stat(distance, mask=blob).extrema[0][1] > SHADOW_MAX:
                keep = ImageChops.lighter(keep, blob)
            label = label + 1 if label < 250 else 1  # labels only need to differ from 255 and each other in turn
    return keep


def cut_icon(cell: Image.Image, hole: tuple[int, int] | None = None) -> Image.Image:
    """Transparent icon from one image: everything off the background, minus the drop shadow."""
    bg = border_color(cell)
    distance = distance_from(cell, bg)
    mask = distance.point(lambda v: 255 if v > EDGE_THRESHOLD else 0)
    mask = mask.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))  # close small gaps in outlines
    see_through = None
    if hole:
        flooded = mask.copy()
        ImageDraw.floodfill(flooded, hole, 128)
        see_through = flooded.point(lambda v: 255 if v == 128 else 0)
    mask = fill_holes(mask)  # pale insides (cream paper) count as the icon
    mask = drop_shadow_blobs(mask, distance)
    if see_through:
        mask = ImageChops.subtract(mask, see_through)

    # Pull the edge in by a pixel so no background fringe is left, then anti-alias it
    alpha = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))

    icon = cell.convert("RGBA")
    icon.putalpha(alpha)
    box = alpha.point(lambda v: 255 if v > 8 else 0).getbbox()
    icon = icon.crop(box)

    side = max(icon.size)
    pad = round(side * ICON_MARGIN)
    canvas = Image.new("RGBA", (side + 2 * pad, side + 2 * pad), (0, 0, 0, 0))
    canvas.paste(icon, ((canvas.width - icon.width) // 2, (canvas.height - icon.height) // 2), icon)
    return canvas.resize((ICON_SIZE, ICON_SIZE), Image.LANCZOS)


def feature_icons() -> None:
    for name in ICON_NAMES:
        image = Image.open(SRC / "features" / f"{name}.jpeg").convert("RGB")
        image = image.resize((ICON_WORK_SIZE, ICON_WORK_SIZE), Image.LANCZOS)
        save_webp(cut_icon(image, ICON_HOLES.get(name)), f"features/{name}.webp")


def round_mask(size: int) -> Image.Image:
    big = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(big).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    return big.resize((size, size), Image.LANCZOS)


def brand_images() -> None:
    hero = Image.open(SRC / "hero.jpeg").convert("RGB")
    face = hero.crop(AVATAR_BOX)

    save_webp(face.resize((192, 192), Image.LANCZOS), "avatar.webp")  # shown at 32-40 CSS px, clipped round in CSS

    favicon = face.resize((64, 64), Image.LANCZOS).convert("RGBA")
    favicon.putalpha(round_mask(64))
    favicon.save(OUT / "favicon.png", optimize=True)
    face.resize((180, 180), Image.LANCZOS).save(OUT / "apple-touch-icon.png", optimize=True)  # iOS rounds it itself
    print("public/favicon.png, public/apple-touch-icon.png")

    # Open Graph: 1200x630, the hero art with the headline in its empty left side
    og = hero.resize((1200, round(hero.height * 1200 / hero.width)), Image.LANCZOS)
    top = (og.height - 630) // 2
    og = og.crop((0, top, 1200, top + 630))
    draw = ImageDraw.Draw(og)
    fonts = Path("C:/Windows/Fonts")
    bold = ImageFont.truetype(str(fonts / "segoeuib.ttf"), 58)
    small = ImageFont.truetype(str(fonts / "seguisb.ttf"), 30)
    og.paste(face.resize((64, 64), Image.LANCZOS), (72, 150), round_mask(64))
    draw.text((152, 166), "ClinicDesk AI", font=small, fill=(29, 59, 56))
    y = 250
    # Three short lines keep the headline inside the empty left side, clear of the chat window
    for line in ["Your clinic's", "front desk,", "answering 24/7."]:
        draw.text((72, y), line, font=bold, fill=(20, 44, 42))
        y += 70
    og.save(OUT / "og-image.jpg", "JPEG", quality=86, optimize=True, progressive=True)
    print(f"public/og-image.jpg  {og.width}x{og.height}")


if __name__ == "__main__":
    section_images()
    feature_icons()
    brand_images()

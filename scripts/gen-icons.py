#!/usr/bin/env python3
"""
Generates custom hand-painted Ghibli-style Witch & Starlight launcher icons
for all Android mipmap densities (mdpi..xxxhdpi + adaptive foreground/background).
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

RES_DIR = os.path.join("android", "app", "src", "main", "res")


def render_witch_icon(size: int, is_foreground: bool = False) -> Image.Image:
    S = 1024
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    if not is_foreground:
        # Shinkai twilight-cerulean sky gradient background
        for y in range(S):
            t = y / (S - 1)
            r = int(28 + 56 * (t ** 1.25))
            g = int(56 + 102 * (t ** 1.15))
            b = int(112 + 112 * (t ** 0.95))
            d.line([(0, y), (S, y)], fill=(r, g, b, 255))

        # Soft cumulus cloud bank at bottom
        cloud = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        cd = ImageDraw.Draw(cloud)
        puffs = [
            (160, 880, 210), (390, 850, 240), (650, 860, 230), (880, 890, 200),
            (270, 940, 190), (540, 930, 210), (770, 950, 190),
        ]
        for cx, cy, cr in puffs:
            cd.ellipse((cx - cr, cy - cr, cx + cr, cy + cr), fill=(255, 251, 242, 235))
        cloud = cloud.filter(ImageFilter.GaussianBlur(4))
        img = Image.alpha_composite(img, cloud)
        d = ImageDraw.Draw(img)

        # Twinkling starlight dots
        stars = [(210, 210, 8), (790, 190, 6), (840, 340, 9), (180, 410, 6), (690, 260, 5)]
        for sx, sy, sr in stars:
            d.ellipse((sx - sr, sy - sr, sx + sr, sy + sr), fill=(255, 248, 220, 220))

    # Safe zone scale for adaptive foreground vs full icon
    scale = 0.64 if is_foreground else 0.84
    ox, oy = S * 0.5, S * (0.50 if is_foreground else 0.49)

    def pt(px, py):
        return (ox + px * scale, oy + py * scale)

    # Warm golden crescent moon / starlight halo behind the witch
    halo = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    hr = int(265 * scale)
    hd.ellipse((ox - hr, oy - hr - 20 * scale, ox + hr, oy + hr - 20 * scale), fill=(255, 236, 178, 245))
    cut_r = int(215 * scale)
    hd.ellipse((ox - cut_r + 78 * scale, oy - cut_r - 58 * scale, ox + cut_r + 78 * scale, oy + cut_r - 58 * scale), fill=(0, 0, 0, 0))
    img = Image.alpha_composite(img, halo)
    d = ImageDraw.Draw(img)

    # Diagonal Willow Broomstick shaft
    d.line([pt(-290, 145), pt(275, -95)], fill=(98, 56, 28, 255), width=max(4, int(24 * scale)))
    # Golden straw broom tail on the left-bottom
    straw_poly = [pt(-170, 95), pt(-325, 120), pt(-350, 185), pt(-295, 225), pt(-155, 132)]
    d.polygon(straw_poly, fill=(232, 182, 78, 255), outline=(58, 36, 22, 255))
    d.line([pt(-168, 98), pt(-152, 134)], fill=(206, 66, 56, 255), width=max(3, int(14 * scale)))

    # Billowing Cobalt-Blue Witch Cloak
    cloak_poly = [pt(-15, -55), pt(-145, 35), pt(-115, 118), pt(-15, 92), pt(48, 60), pt(35, -35)]
    d.polygon(cloak_poly, fill=(44, 92, 168, 255), outline=(28, 38, 62, 255))

    # Straw Sun-Hat + Crimson Ribbon
    d.polygon([pt(-92, -78), pt(88, -98), pt(22, -135), pt(-30, -128)], fill=(242, 198, 102, 255), outline=(48, 34, 24, 255))
    d.ellipse([pt(-42, -148), pt(38, -95)], fill=(242, 198, 102, 255), outline=(48, 34, 24, 255))
    d.ellipse([pt(-36, -118), pt(32, -98)], fill=(208, 48, 48, 255))

    # Black Cat Jiji perched on the front of the broom!
    cat_body = [pt(95, -22), pt(145, -28), pt(152, -82), pt(112, -78)]
    d.polygon(cat_body, fill=(28, 30, 44, 255))
    d.ellipse([pt(108, -122), pt(158, -74)], fill=(28, 30, 44, 255))
    # Pointed cat ears
    d.polygon([pt(112, -112), pt(118, -146), pt(132, -116)], fill=(28, 30, 44, 255))
    d.polygon([pt(136, -116), pt(152, -148), pt(156, -112)], fill=(28, 30, 44, 255))
    # Tiny crimson collar dot & golden star ahead
    d.ellipse([pt(124, -79), pt(142, -68)], fill=(226, 68, 58, 255))

    # Four-point golden star ahead of broom
    sx, sy = pt(245, -175)
    sr = 36 * scale
    star_pts = [
        (sx, sy - sr), (sx + sr * 0.26, sy - sr * 0.26),
        (sx + sr, sy), (sx + sr * 0.26, sy + sr * 0.26),
        (sx, sy + sr), (sx - sr * 0.26, sy + sr * 0.26),
        (sx - sr, sy), (sx - sr * 0.26, sy - sr * 0.26),
    ]
    d.polygon(star_pts, fill=(255, 242, 168, 255))

    return img.resize((size, size), Image.Resampling.LANCZOS)


def make_round(im: Image.Image) -> Image.Image:
    s = im.size[0]
    mask = Image.new("L", (s, s), 0)
    md = ImageDraw.Draw(mask)
    md.ellipse((2, 2, s - 3, s - 3), fill=255)
    out = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def main():
    if not os.path.isdir(RES_DIR):
        raise SystemExit(f"Android res dir not found: {RES_DIR}")

    densities = {
        "mipmap-mdpi": (48, 108),
        "mipmap-hdpi": (72, 162),
        "mipmap-xhdpi": (96, 216),
        "mipmap-xxhdpi": (144, 324),
        "mipmap-xxxhdpi": (192, 432),
    }

    for folder, (legacy_sz, fg_sz) in densities.items():
        out_dir = os.path.join(RES_DIR, folder)
        os.makedirs(out_dir, exist_ok=True)
        full = render_witch_icon(legacy_sz, is_foreground=False)
        full.save(os.path.join(out_dir, "ic_launcher.png"))
        make_round(full).save(os.path.join(out_dir, "ic_launcher_round.png"))
        fg = render_witch_icon(fg_sz, is_foreground=True)
        fg.save(os.path.join(out_dir, "ic_launcher_foreground.png"))

    bg_xml_dir = os.path.join(RES_DIR, "values")
    os.makedirs(bg_xml_dir, exist_ok=True)
    bg_xml = os.path.join(bg_xml_dir, "ic_launcher_background.xml")
    with open(bg_xml, "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#264B82</color>\n</resources>\n')

    print("✦ Generated custom Ghibli Witch Android icons across all mipmap densities!")


if __name__ == "__main__":
    main()

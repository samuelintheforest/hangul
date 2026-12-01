#!/usr/bin/env python3
"""
Generates a Nintendo DS box cover PNG (nds-port/hangu-ds.png, 512x460 RGB PNG)
styled directly from nds-port/icon.bmp (retro teal '한' emblem + warm paper + amber).
Compatible with Anbernic RG DS, DraStic, Daijisho, ES-DE, melonDS, and TWiLight Menu++.
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

W, H = 512, 460
SCALE = 2  # Render at 2x (1024x920) then downsample with LANCZOS for crisp anti-aliased edges
SW, SH = W * SCALE, H * SCALE

# Exact Hangu DS retro palette matching icon.bmp
PAPER = (244, 241, 234)       # #f4f1ea
SPINE = (252, 251, 248)       # #fcfbf8
SPINE_LINE = (212, 206, 194)  # #d4cec2
DOT = (224, 219, 208)         # #e0dbd0
TEAL = (15, 118, 110)         # #0f766e
TEAL_DARK = (11, 90, 84)      # #0b5a54
TEAL_LIGHT = (20, 148, 138)   # #14948a
TEAL_BG = (225, 244, 241)     # #e1f4f1
AMBER = (217, 119, 6)         # #d97706
AMBER_LIGHT = (245, 158, 11)  # #f59e0b
AMBER_BG = (254, 243, 199)    # #fef3c7
EMERALD = (4, 120, 87)        # #047857
EMERALD_BG = (209, 250, 229)  # #d1fae5
INK = (28, 25, 23)            # #1c1917
INK_MUTED = (108, 102, 94)    # #6c665e
WHITE = (255, 255, 255)
SHADOW = (218, 212, 200)


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    candidates = (
        [
            ("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", 1),
            ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", 1),
        ]
        if bold
        else [
            ("/usr/share/fonts/opentype/noto/NotoSansCJK-Medium.ttc", 1),
            ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", 1),
        ]
    )
    for path, idx in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size, index=idx)
            except OSError:
                return ImageFont.truetype(path, size, index=0)
    return ImageFont.load_default()


def draw_centered_text(
    draw: ImageDraw.ImageDraw,
    cx: int,
    cy: int,
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int],
) -> tuple[int, int, int, int]:
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x = cx - tw // 2 - bbox[0]
    y = cy - th // 2 - bbox[1]
    draw.text((x, y), text, font=font, fill=fill)
    return (x + bbox[0], y + bbox[1], x + bbox[2], y + bbox[3])


def draw_ds_spine(img: Image.Image, draw: ImageDraw.ImageDraw, spine_w: int) -> None:
    # Classic Nintendo DS white left bar
    draw.rectangle([0, 0, spine_w, SH], fill=SPINE)
    draw.rectangle([spine_w, 0, spine_w + 3, SH], fill=SPINE_LINE)
    draw.rectangle([spine_w + 3, 0, spine_w + 8, SH], fill=(232, 228, 218))

    # Top accent bar on spine
    draw.rectangle([0, 0, spine_w, 16], fill=TEAL)

    # Dual-screen DS icon motif near top of spine
    cx = spine_w // 2
    box_w, box_h = 42, 30
    # Top screen square (outlined)
    draw.rounded_rectangle(
        [cx - box_w // 2 - 8, 52, cx + box_w // 2 - 8, 52 + box_h],
        radius=5,
        outline=INK_MUTED,
        width=4,
    )
    # Bottom touch screen square (filled teal)
    draw.rounded_rectangle(
        [cx - box_w // 2 + 8, 70, cx + box_w // 2 + 8, 70 + box_h],
        radius=5,
        fill=TEAL,
        outline=TEAL_DARK,
        width=3,
    )

    # Vertical "NINTENDO DS · HOMEBREW" rotated text on spine
    font_ds = load_font(30, bold=True)
    font_sub = load_font(19, bold=False)

    txt_canvas = Image.new("RGBA", (540, spine_w), (0, 0, 0, 0))
    td = ImageDraw.Draw(txt_canvas)
    td.text((16, spine_w // 2 - 22), "NINTENDO DS", font=font_ds, fill=INK)
    td.text((280, spine_w // 2 - 14), "HOMEBREW", font=font_sub, fill=TEAL)
    rotated = txt_canvas.rotate(90, expand=True)
    img.paste(rotated, (0, 155), rotated)

    # Bottom retro badge on spine ("KR 1A")
    draw.rounded_rectangle([16, SH - 118, spine_w - 16, SH - 36], radius=12, fill=TEAL_BG, outline=TEAL, width=3)
    draw_centered_text(draw, cx, SH - 92, "KR", load_font(26, bold=True), TEAL)
    draw_centered_text(draw, cx, SH - 58, "1A", load_font(24, bold=True), AMBER)


def main() -> int:
    nds_root = Path(__file__).resolve().parent.parent
    out_path = nds_root / "hangu-ds.png"

    img = Image.new("RGB", (SW, SH), PAPER)
    draw = ImageDraw.Draw(img)

    spine_w = 136  # 68px at 1x — classic NDS cover proportion
    main_x0 = spine_w + 8
    main_w = SW - main_x0
    cx = main_x0 + main_w // 2

    # Subtle architectural dot grid across paper canvas
    for gy in range(28, SH - 20, 28):
        for gx in range(main_x0 + 24, SW - 16, 28):
            draw.ellipse([gx - 2, gy - 2, gx + 2, gy + 2], fill=DOT)

    # Top thin retro teal & amber dual-stripe accent
    draw.rectangle([main_x0, 0, SW, 16], fill=TEAL)
    draw.rectangle([main_x0, 16, SW, 24], fill=AMBER_LIGHT)

    # Subtle decorative geometric corner frames (warm editorial feel)
    draw.rounded_rectangle(
        [main_x0 + 34, 52, SW - 34, SH - 34],
        radius=24,
        outline=(216, 210, 198),
        width=3,
    )

    # Small top-right edition pill inside frame
    pill_w, pill_h = 186, 40
    px1, py0 = SW - 58, 72
    draw.rounded_rectangle(
        [px1 - pill_w, py0, px1, py0 + pill_h],
        radius=20,
        fill=AMBER_BG,
        outline=AMBER_LIGHT,
        width=3,
    )
    draw_centered_text(draw, px1 - pill_w // 2, py0 + pill_h // 2, "KOREAN 1A", load_font(20, bold=True), AMBER)

    # Small top-left dual-screen language pill
    lp_x0 = main_x0 + 58
    draw.rounded_rectangle(
        [lp_x0, py0, lp_x0 + 160, py0 + pill_h],
        radius=20,
        fill=TEAL_BG,
        outline=TEAL,
        width=3,
    )
    draw_centered_text(draw, lp_x0 + 80, py0 + pill_h // 2, "한글 · EN", load_font(20, bold=True), TEAL)

    # === HERO EMBLEM (scaled-up faithful tribute to nds-port/icon.bmp) ===
    emblem_sz = 340
    ex0 = cx - emblem_sz // 2
    ey0 = 152
    ex1 = ex0 + emblem_sz
    ey1 = ey0 + emblem_sz

    # Soft offset retro shadow
    draw.rounded_rectangle([ex0 + 14, ey0 + 16, ex1 + 14, ey1 + 16], radius=38, fill=SHADOW)
    # Outer warm cream bezel (matching icon.bmp's cream outer frame)
    draw.rounded_rectangle([ex0 - 10, ey0 - 10, ex1 + 10, ey1 + 10], radius=44, fill=WHITE, outline=SPINE_LINE, width=4)
    # Core deep retro teal tile (#0f766e)
    draw.rounded_rectangle([ex0, ey0, ex1, ey1], radius=34, fill=TEAL, outline=TEAL_DARK, width=6)
    # Subtle inner hairline border (just like icon.bmp)
    draw.rounded_rectangle([ex0 + 16, ey0 + 16, ex1 - 16, ey1 - 16], radius=24, outline=TEAL_LIGHT, width=3)

    # Tiny amber corner dot accent inside seal
    draw.ellipse([ex1 - 46, ey0 + 30, ex1 - 30, ey0 + 46], fill=AMBER_LIGHT)

    # Crisp bold '한' glyph centered inside hero emblem
    font_han = load_font(225, bold=True)
    # Subtle engraved dark shadow behind '한'
    draw_centered_text(draw, cx + 4, ey0 + emblem_sz // 2 + 2, "한", font_han, TEAL_DARK)
    draw_centered_text(draw, cx, ey0 + emblem_sz // 2 - 4, "한", font_han, WHITE)

    # === TITLE LOCKUP ===
    title_y = 576
    font_title = load_font(84, bold=True)
    font_ds_badge = load_font(44, bold=True)
    t_bbox = draw.textbbox((0, 0), "HANGU", font=font_title)
    t_w = t_bbox[2] - t_bbox[0]
    badge_w, badge_h = 104, 60
    gap = 18
    total_w = t_w + gap + badge_w
    tx = cx - total_w // 2

    draw.text((tx - t_bbox[0], title_y - (t_bbox[3] - t_bbox[1]) // 2 - t_bbox[1]), "HANGU", font=font_title, fill=INK)
    bx0 = tx + t_w + gap
    by0 = title_y - badge_h // 2 + 4
    draw.rounded_rectangle([bx0, by0, bx0 + badge_w, by0 + badge_h], radius=14, fill=TEAL, outline=TEAL_DARK, width=4)
    draw_centered_text(draw, bx0 + badge_w // 2, by0 + badge_h // 2 - 1, "DS", font_ds_badge, WHITE)

    # Korean + English Subtitle
    draw_centered_text(draw, cx, 656, "한국어 1A 트레이너", load_font(36, bold=True), TEAL)
    draw_centered_text(draw, cx, 712, "Vocabulary · 3D Prepositions · Calendar · IME", load_font(25, bold=False), INK_MUTED)

    # === BOTTOM FEATURE PILLS ===
    chips = [
        ("374 Words", TEAL_BG, TEAL),
        ("988 Audio", AMBER_BG, AMBER),
        ("HW 3D & IME", EMERALD_BG, EMERALD),
    ]
    chip_w, chip_h, chip_gap = 212, 54, 20
    row_w = len(chips) * chip_w + (len(chips) - 1) * chip_gap
    rx = cx - row_w // 2
    ry = 776
    font_chip = load_font(24, bold=True)
    for label, bg, fg in chips:
        draw.rounded_rectangle([rx, ry, rx + chip_w, ry + chip_h], radius=14, fill=bg, outline=fg, width=3)
        draw_centered_text(draw, rx + chip_w // 2, ry + chip_h // 2, label, font_chip, fg)
        rx += chip_w + chip_gap

    # Draw left NDS spine last so border overlaps cleanly
    draw_ds_spine(img, draw, spine_w)

    # Outer crisp box border
    draw.rectangle([0, 0, SW - 1, SH - 1], outline=(190, 184, 174), width=4)

    # High-quality downsample to final 512x460 standard RGB PNG
    final = img.resize((W, H), Image.Resampling.LANCZOS)
    final.save(out_path, format="PNG", optimize=True)
    print(f"[make_box_cover] Wrote {out_path} ({W}x{H} RGB PNG, {out_path.stat().st_size / 1024:.1f} KB).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

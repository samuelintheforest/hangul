#!/usr/bin/env python3
"""
Builds a compact dual-size (12px UI + 16px Hangul) bitmap font atlas
(nitrofiles/fonts/hangul.hbf) for Nintendo DS ARM9.

Uses hand-crafted pixel-perfect Galmuri bitmap fonts when present:
  - Galmuri11.bdf -> 12x12 Small12 slot (authentic Nintendo DS Korean pixel font!)
  - Galmuri14.bdf -> 16x16 Large16 slot (crisp large Hangul headers & cards!)
Falls back cleanly to NotoSansCJK FreeType rasterization if a glyph is missing.

Format (.hbf v1):
  Header (24 bytes):
    magic:      4s  "HNBF"
    version:    u16 1
    smallSize:  u8  12 (glyph box 12x12 -> 18 bytes/glyph @ 1bpp)
    largeSize:  u8  16 (glyph box 16x16 -> 32 bytes/glyph @ 1bpp)
    glyphCount: u32 total glyphs (sorted ascending by Unicode codepoint!)
    tableOff:   u32 offset to sorted uint32_t codepoints[glyphCount]
    smallOff:   u32 offset to small glyph bitmaps (glyphCount * (1 + 18) bytes: advance + 18b)
    largeOff:   u32 offset to large glyph bitmaps (glyphCount * (1 + 32) bytes: advance + 32b)
"""

from __future__ import annotations

import struct
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

MAGIC = b"HNBF"
VERSION = 1

CANDIDATE_FONTS = [
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Medium.ttc",
    "/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc",
    "/home/samu/.local/share/fonts/NotoSerifKR-VariableFont_wght.ttf",
]

EXTRA_SYMBOLS = [
    0x00B7,  # ·
    0x00D7,  # ×
    0x2018, 0x2019, 0x201C, 0x201D,  # smart quotes
    0x2014,  # —
    0x2022,  # •
    0x2190, 0x2191, 0x2192, 0x2193, 0x2194,  # ← ↑ → ↓ ↔
    0x25A1, 0x25CF, 0x25CB,  # □ ● ○
    0x266A,  # ♪
    0x2713, 0x2715,  # ✓ ✕
]


def find_fallback_font_path() -> Path | None:
    for p in CANDIDATE_FONTS:
        path = Path(p)
        if path.exists():
            return path
    return None


def collect_codepoints() -> list[int]:
    cps = set(range(0x20, 0x7F))
    cps.update(EXTRA_SYMBOLS)
    cps.update(range(0x3131, 0x3164))  # Hangul Compatibility Jamo
    cps.update(range(0xAC00, 0xD7A4))  # All 11,172 Hangul syllables
    return sorted(cps)


def parse_bdf(path: Path, wanted: set[int]) -> dict[int, tuple[int, int, int, int, int, list[int]]]:
    """
    Parses a BDF bitmap font and returns:
      codepoint -> (dwidth, bbw, bbh, bbx, bby, row_ints)
    where each entry in row_ints is an integer with the MSB of the padded byte
    sequence corresponding to column 0 of the glyph bounding box.
    """
    glyphs: dict[int, tuple[int, int, int, int, int, list[int]]] = {}
    enc = -1
    dwidth = 0
    bbw = bbh = bbx = bby = 0
    in_bitmap = False
    rows: list[int] = []
    keep = False

    with path.open("r", encoding="utf-8", errors="ignore") as f:
        for raw_line in f:
            line = raw_line.strip()
            if not line:
                continue
            if line.startswith("STARTCHAR"):
                enc = -1
                dwidth = 0
                bbw = bbh = bbx = bby = 0
                in_bitmap = False
                rows = []
                keep = False
            elif line.startswith("ENCODING "):
                enc = int(line.split()[1])
                keep = enc in wanted
            elif keep and line.startswith("DWIDTH "):
                dwidth = int(line.split()[1])
            elif keep and line.startswith("BBX "):
                parts = line.split()
                bbw, bbh, bbx, bby = int(parts[1]), int(parts[2]), int(parts[3]), int(parts[4])
            elif keep and line == "BITMAP":
                in_bitmap = True
            elif line == "ENDCHAR":
                if keep and enc >= 0:
                    glyphs[enc] = (dwidth, bbw, bbh, bbx, bby, rows)
                in_bitmap = False
                keep = False
            elif in_bitmap and keep:
                rows.append(int(line, 16))
    return glyphs


def pack_bdf_glyph(
    glyph: tuple[int, int, int, int, int, list[int]],
    cp: int,
    box: int,
    baseline_y: int,
) -> tuple[int, bytes]:
    dwidth, bbw, bbh, bbx, bby, rows = glyph
    out_len = (box * box + 7) // 8
    packed = bytearray(out_len)

    if cp == 0x20:
        adv = max(3, min(box, dwidth if dwidth > 0 else box // 3))
        return adv, bytes(packed)

    # In BDF, bby is the Y coordinate of the bottom of the glyph bounding box
    # relative to the baseline (positive = above baseline, negative = descender).
    # Top row (row 0) sits at y = baseline_y - (bby + bbh) + 1.
    top_y = baseline_y - (bby + bbh) + 1
    # Shift slightly if a tall glyph would clip at the top or bottom of the box
    if top_y < 0:
        top_y = 0
    elif top_y + bbh > box:
        top_y = max(0, box - bbh)

    draw_x = bbx
    if draw_x < 0:
        draw_x = 0
    elif draw_x + bbw > box:
        draw_x = max(0, box - bbw)

    byte_cols = ((bbw + 7) // 8) * 8
    for r_idx, row_val in enumerate(rows[:bbh]):
        py = top_y + r_idx
        if py < 0 or py >= box:
            continue
        for c_idx in range(bbw):
            bit = (row_val >> (byte_cols - 1 - c_idx)) & 1
            if bit:
                px = draw_x + c_idx
                if 0 <= px < box:
                    idx = py * box + px
                    packed[idx >> 3] |= 1 << (idx & 7)

    adv = max(3, min(box, dwidth if dwidth > 0 else (bbw + 1)))
    return adv, bytes(packed)


def rasterize_glyph_fallback(
    font: ImageFont.FreeTypeFont,
    cp: int,
    box: int,
    y_offset: int,
    threshold: int = 100,
) -> tuple[int, bytes]:
    ch = chr(cp)
    if cp == 0x20:
        adv = max(3, box // 3)
        return adv, bytes((box * box + 7) // 8)

    img = Image.new("L", (box, box), 0)
    draw = ImageDraw.Draw(img)
    bbox = draw.textbbox((0, 0), ch, font=font)
    gw = max(0, bbox[2] - bbox[0])
    is_wide = cp >= 0x3000
    draw_x = 0 if is_wide else max(0, -bbox[0])
    adj_y = y_offset if is_wide else (y_offset - 1)
    draw.text((draw_x, adj_y), ch, fill=255, font=font)

    advance = box if is_wide else max(4, min(box, gw + 1))
    pixels = img.tobytes()
    out_len = (box * box + 7) // 8
    packed = bytearray(out_len)
    for i, val in enumerate(pixels):
        if val >= threshold:
            packed[i >> 3] |= 1 << (i & 7)
    return advance, bytes(packed)


def main() -> int:
    nds_root = Path(__file__).resolve().parent.parent
    out_path = nds_root / "nitrofiles" / "fonts" / "hangul.hbf"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    galmuri_dir = nds_root / "assets" / "fonts" / "galmuri"
    bdf_11 = galmuri_dir / "Galmuri11.bdf"
    bdf_14 = galmuri_dir / "Galmuri14.bdf"

    codepoints = collect_codepoints()
    wanted = set(codepoints)
    count = len(codepoints)

    g11 = parse_bdf(bdf_11, wanted) if bdf_11.exists() else {}
    g14 = parse_bdf(bdf_14, wanted) if bdf_14.exists() else {}

    fb_path = find_fallback_font_path()
    font_12 = font_16 = None
    if fb_path is not None:
        ttc_index = 1 if fb_path.suffix.lower() == ".ttc" else 0
        try:
            font_12 = ImageFont.truetype(str(fb_path), 11, index=ttc_index)
            font_16 = ImageFont.truetype(str(fb_path), 14, index=ttc_index)
        except OSError:
            font_12 = ImageFont.truetype(str(fb_path), 11, index=0)
            font_16 = ImageFont.truetype(str(fb_path), 14, index=0)

    print(
        f"[build_hangul_font] Packing {count} glyphs "
        f"(Galmuri11: {len(g11)}/{count}, Galmuri14: {len(g14)}/{count})..."
    )

    small_blob = bytearray()
    large_blob = bytearray()
    fb12_used = 0
    fb16_used = 0

    for cp in codepoints:
        if cp in g11:
            adv12, bmp12 = pack_bdf_glyph(g11[cp], cp, box=12, baseline_y=10)
        elif font_12 is not None:
            adv12, bmp12 = rasterize_glyph_fallback(font_12, cp, 12, y_offset=-1)
            fb12_used += 1
        else:
            adv12, bmp12 = 6, bytes(18)
        small_blob.append(adv12)
        small_blob.extend(bmp12)

        if cp in g14:
            adv16, bmp16 = pack_bdf_glyph(g14[cp], cp, box=16, baseline_y=13)
        elif font_16 is not None:
            adv16, bmp16 = rasterize_glyph_fallback(font_16, cp, 16, y_offset=-1)
            fb16_used += 1
        else:
            adv16, bmp16 = 10, bytes(32)
        large_blob.append(adv16)
        large_blob.extend(bmp16)

    table_off = 24
    small_off = table_off + count * 4
    large_off = small_off + len(small_blob)

    header = struct.pack(
        "<4sHBBIIII",
        MAGIC,
        VERSION,
        12,
        16,
        count,
        table_off,
        small_off,
        large_off,
    )
    cp_table = struct.pack(f"<{count}I", *codepoints)

    with out_path.open("wb") as f:
        f.write(header)
        f.write(cp_table)
        f.write(small_blob)
        f.write(large_blob)

    print(
        f"[build_hangul_font] Wrote {out_path} ({out_path.stat().st_size / 1024:.1f} KB). "
        f"Fallbacks used: 12px={fb12_used}, 16px={fb16_used}."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

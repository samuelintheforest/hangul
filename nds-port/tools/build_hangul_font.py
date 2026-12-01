#!/usr/bin/env python3
"""
Builds a compact dual-size (12px UI + 16px Hangul) bitmap font atlas
(nitrofiles/fonts/hangul.hbf) from NotoSansCJK for Nintendo DS ARM9.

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

Covers:
  - ASCII 0x20..0x7E
  - UI symbols (arrows, checkmarks, bullets, punctuation)
  - Hangul Compatibility Jamo 0x3131..0x3163 (51 jamo for 2-bulsik keyboard & tips)
  - ALL 11,172 Hangul syllables 0xAC00..0xD7A3 (so ANY Hangul typed/imported renders crisply!)
Total file size: ~620 KB in NitroFS; ARM9 caches hot glyphs in a tiny 24 KB LRU cache!
"""

from __future__ import annotations

import struct
import sys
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


def find_font_path() -> Path:
    for p in CANDIDATE_FONTS:
        path = Path(p)
        if path.exists():
            return path
    raise FileNotFoundError("No Korean CJK font found on system.")


def collect_codepoints() -> list[int]:
    cps = set(range(0x20, 0x7F))
    cps.update(EXTRA_SYMBOLS)
    cps.update(range(0x3131, 0x3164))  # Hangul Compatibility Jamo
    cps.update(range(0xAC00, 0xD7A4))  # All 11,172 Hangul syllables
    return sorted(cps)


def rasterize_glyph_1bpp(
    font: ImageFont.FreeTypeFont,
    cp: int,
    box: int,
    y_offset: int,
    threshold: int = 105,
) -> tuple[int, bytes]:
    ch = chr(cp)
    if cp == 0x20:
        adv = max(3, box // 3)
        return adv, bytes((box * box + 7) // 8)

    img = Image.new("L", (box, box), 0)
    draw = ImageDraw.Draw(img)

    bbox = draw.textbbox((0, 0), ch, font=font)
    gw = max(0, bbox[2] - bbox[0])
    # Center narrow ASCII slightly, keep Hangul crisp inside box
    is_wide = cp >= 0x3000
    draw_x = 0 if is_wide else max(0, -bbox[0])
    adj_y = y_offset if is_wide else (y_offset - 1)
    draw.text((draw_x, adj_y), ch, fill=255, font=font)

    if is_wide:
        advance = box
    else:
        advance = max(4, min(box, gw + 1))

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

    font_path = find_font_path()
    # NotoSansCJK TTC index 1 is typically KR (fallback to index 0 if single TTF)
    ttc_index = 1 if font_path.suffix.lower() == ".ttc" else 0
    try:
        font_12 = ImageFont.truetype(str(font_path), 11, index=ttc_index)
        font_16 = ImageFont.truetype(str(font_path), 14, index=ttc_index)
    except OSError:
        font_12 = ImageFont.truetype(str(font_path), 11, index=0)
        font_16 = ImageFont.truetype(str(font_path), 14, index=0)

    codepoints = collect_codepoints()
    count = len(codepoints)
    print(f"[build_hangul_font] Rasterizing {count} glyphs from {font_path.name} (index={ttc_index})...")

    small_blob = bytearray()
    large_blob = bytearray()
    for cp in codepoints:
        adv12, bmp12 = rasterize_glyph_1bpp(font_12, cp, 12, y_offset=-1, threshold=100)
        small_blob.append(adv12)
        small_blob.extend(bmp12)

        adv16, bmp16 = rasterize_glyph_1bpp(font_16, cp, 16, y_offset=-1, threshold=100)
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

    print(f"[build_hangul_font] Wrote {out_path} ({out_path.stat().st_size / 1024:.1f} KB).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

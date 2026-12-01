#include "core/canvas_2d.hpp"
#include "core/utf8.hpp"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>

#ifdef ARM9
#include <nds.h>
#endif

namespace hangu {

Canvas2D::Canvas2D(FontEngine& font) : font_(font) {
  clear(rgb555(19, 21, 24));
}

void Canvas2D::clear(uint16_t color) {
  uint32_t pair = (static_cast<uint32_t>(color) << 16) | color;
  uint32_t* dst = reinterpret_cast<uint32_t*>(fb_);
  constexpr int count = (kScreenW * kScreenH) / 2;
  for (int i = 0; i < count; ++i) dst[i] = pair;
}

void Canvas2D::fillRect(int x, int y, int w, int h, uint16_t color) {
  if (w <= 0 || h <= 0) return;
  int x0 = std::max(0, x);
  int y0 = std::max(0, y);
  int x1 = std::min(kScreenW, x + w);
  int y1 = std::min(kScreenH, y + h);
  for (int py = y0; py < y1; ++py) {
    uint16_t* row = fb_ + py * kScreenW;
    for (int px = x0; px < x1; ++px) row[px] = color;
  }
}

void Canvas2D::drawHLine(int x, int y, int w, uint16_t color) {
  fillRect(x, y, w, 1, color);
}

void Canvas2D::drawVLine(int x, int y, int h, uint16_t color) {
  fillRect(x, y, 1, h, color);
}

void Canvas2D::strokeRect(int x, int y, int w, int h, uint16_t color) {
  if (w <= 0 || h <= 0) return;
  drawHLine(x, y, w, color);
  drawHLine(x, y + h - 1, w, color);
  drawVLine(x, y, h, color);
  drawVLine(x + w - 1, y, h, color);
}

void Canvas2D::drawCard(const Rect& r, uint16_t fill, uint16_t border) {
  fillRect(r.x, r.y, r.w, r.h, fill);
  strokeRect(r.x, r.y, r.w, r.h, border);
}

void Canvas2D::drawProgressBar(int x, int y, int w, int h, int percent, uint16_t fg, uint16_t bg) {
  fillRect(x, y, w, h, bg);
  int p = std::max(0, std::min(100, percent));
  int fw = (w * p) / 100;
  if (fw > 0) fillRect(x, y, fw, h, fg);
}

void Canvas2D::drawDualBar(int x, int y, int w, int h, int pctA, int pctB,
                           uint16_t colA, uint16_t colB, uint16_t bg) {
  fillRect(x, y, w, h, bg);
  int pA = std::max(0, std::min(100, pctA));
  int pB = std::max(0, std::min(100 - pA, pctB));
  int wA = (w * pA) / 100;
  int wB = (w * pB) / 100;
  if (wA > 0) fillRect(x, y, wA, h, colA);
  if (wB > 0) fillRect(x + wA, y, wB, h, colB);
}

void Canvas2D::drawRing(int cx, int cy, int radius, int thickness, int percent,
                        uint16_t fg, uint16_t bg) {
  int rOut2 = radius * radius;
  int rIn = std::max(1, radius - thickness);
  int rIn2 = rIn * rIn;
  int p = std::max(0, std::min(100, percent));
  // Clockwise angle in 0..3600 tenths of a degree starting from 12 o'clock (pure integer!)
  int maxDeg10 = p * 36;

  auto angleDeg10 = [](int dx, int dy) -> int {
    // 12 o'clock is (dx=0, dy<0) -> let x = dx, y = -dy so 12 o'clock is +y axis
    int x = dx;
    int y = -dy;
    if (x == 0 && y == 0) return 0;
    int ax = x < 0 ? -x : x;
    int ay = y < 0 ? -y : y;
    // Fast integer atan approximation in 0..450 tenths of a degree for 0 <= min/max <= 1
    int mn = ax < ay ? ax : ay;
    int mx = ax > ay ? ax : ay;
    int oct = (450 * mn) / mx;
    int deg = 0;
    if (x >= 0 && y > 0) {
      deg = (ax <= ay) ? oct : (900 - oct);
    } else if (x > 0 && y <= 0) {
      deg = (ay <= ax) ? (900 + oct) : (1800 - oct);
    } else if (x <= 0 && y < 0) {
      deg = (ax <= ay) ? (1800 + oct) : (2700 - oct);
    } else {
      deg = (ay <= ax) ? (2700 + oct) : (3600 - oct);
    }
    return deg;
  };

  for (int dy = -radius; dy <= radius; ++dy) {
    for (int dx = -radius; dx <= radius; ++dx) {
      int d2 = dx * dx + dy * dy;
      if (d2 >= rIn2 && d2 <= rOut2) {
        bool fill = (p >= 100) || (p > 0 && angleDeg10(dx, dy) <= maxDeg10);
        putPixel(cx + dx, cy + dy, fill ? fg : bg);
      }
    }
  }
}

int Canvas2D::drawText(int x, int y, std::string_view utf8, uint16_t color, FontSize size) {
  auto cps = utf8ToCodepoints(utf8);
  int box = (size == FontSize::Large16) ? 16 : 12;
  int curX = x;

  for (uint32_t cp : cps) {
    if (cp == '\n') continue;
    const CachedGlyph* g = font_.getGlyph(cp, size);
    if (!g) {
      curX += box / 2;
      continue;
    }
    int idx = 0;
    for (int row = 0; row < box; ++row) {
      int py = y + row;
      if (py < 0 || py >= kScreenH) {
        idx += box;
        continue;
      }
      uint16_t* dstRow = fb_ + py * kScreenW;
      for (int col = 0; col < box; ++col, ++idx) {
        if ((g->bitmap[idx >> 3] & (1u << (idx & 7))) != 0) {
          int px = curX + col;
          if (px >= 0 && px < kScreenW) dstRow[px] = color;
        }
      }
    }
    curX += g->advance;
  }
  return curX - x;
}

void Canvas2D::drawTextCentered(const Rect& r, std::string_view utf8, uint16_t color, FontSize size) {
  int w = font_.measureWidth(utf8, size);
  int h = (size == FontSize::Large16) ? 16 : 12;
  int x = r.x + (r.w - w) / 2;
  int y = r.y + (r.h - h) / 2;
  drawText(x, y, utf8, color, size);
}

int Canvas2D::drawTextWrapped(int x, int y, int maxW, int maxLines, std::string_view utf8,
                              uint16_t color, FontSize size) {
  int lineH = font_.lineHeight(size);
  auto words = splitWhitespace(utf8);
  if (words.empty()) return 0;

  int linesDrawn = 0;
  std::string current;
  for (size_t i = 0; i < words.size(); ++i) {
    std::string candidate = current.empty() ? words[i] : (current + " " + words[i]);
    if (font_.measureWidth(candidate, size) <= maxW || current.empty()) {
      current = std::move(candidate);
    } else {
      drawText(x, y + linesDrawn * lineH, current, color, size);
      linesDrawn++;
      if (linesDrawn >= maxLines) return linesDrawn;
      current = words[i];
    }
  }
  if (!current.empty() && linesDrawn < maxLines) {
    drawText(x, y + linesDrawn * lineH, current, color, size);
    linesDrawn++;
  }
  return linesDrawn;
}

void Canvas2D::drawButton(const Rect& r, std::string_view label, uint16_t bg, uint16_t border,
                          uint16_t textCol, FontSize size) {
  drawCard(r, bg, border);
  drawTextCentered(r, label, textCol, size);
}

void Canvas2D::drawStudyHeader(std::string_view title, int idx, int total, int score, int streak,
                               const ThemePalette& pal) {
  fillRect(0, 0, kScreenW, 20, pal.surface);
  drawHLine(0, 19, kScreenW, pal.border);
  int pct = total > 0 ? ((idx * 100) / total) : 0;
  drawProgressBar(0, 0, kScreenW, 2, pct, pal.teal, pal.surfaceAlt);

  drawText(6, 4, title, pal.text, FontSize::Small12);

  if (total > 0) {
    char statBuf[48];
    int disp = std::min(idx + 1, total);
    if (streak > 0) {
      std::snprintf(statBuf, sizeof(statBuf), "%d/%d  %d OK  %dx", disp, total, score, streak);
    } else {
      std::snprintf(statBuf, sizeof(statBuf), "%d/%d  %d OK", disp, total, score);
    }
    int sw = font_.measureWidth(statBuf, FontSize::Small12);
    drawText(kScreenW - sw - 6, 4, statBuf, pal.teal, FontSize::Small12);
  }
}

void Canvas2D::blitToVram(uint16_t* vramDest) const {
  if (!vramDest) return;
  // Direct 32-bit CPU word copy straight to uncached VRAM (avoids DMA3/DCache quirks on DraStic)
  const uint32_t* src = reinterpret_cast<const uint32_t*>(fb_);
  uint32_t* dst = reinterpret_cast<uint32_t*>(vramDest);
  constexpr int words = (kScreenW * kScreenH) / 2;
  for (int i = 0; i < words; ++i) {
    dst[i] = src[i];
  }
}

} // namespace hangu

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
  clear(rgb555(0, 0, 0));
}

void Canvas2D::clear(uint16_t color) {
  clearClipRect();
  uint32_t pair = (static_cast<uint32_t>(color) << 16) | color;
  uint32_t* dst = reinterpret_cast<uint32_t*>(fb_);
  constexpr int count = (kScreenW * kScreenH) / 2;
  for (int i = 0; i < count; ++i) dst[i] = pair;
}

void Canvas2D::setClipRect(const Rect& r) {
  clipX0_ = std::max(0, std::min(kScreenW, r.x));
  clipY0_ = std::max(0, std::min(kScreenH, r.y));
  clipX1_ = std::max(clipX0_, std::min(kScreenW, r.x + r.w));
  clipY1_ = std::max(clipY0_, std::min(kScreenH, r.y + r.h));
}

void Canvas2D::clearClipRect() {
  clipX0_ = 0;
  clipY0_ = 0;
  clipX1_ = kScreenW;
  clipY1_ = kScreenH;
}

void Canvas2D::fillRect(int x, int y, int w, int h, uint16_t color) {
  if (w <= 0 || h <= 0) return;
  int x0 = std::max(clipX0_, x);
  int y0 = std::max(clipY0_, y);
  int x1 = std::min(clipX1_, x + w);
  int y1 = std::min(clipY1_, y + h);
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

void Canvas2D::drawMasteryBar(int x, int y, int w, int h,
                              int countMastered, int countKnown, int countFamiliar, int total,
                              uint16_t colMastered, uint16_t colKnown, uint16_t colFamiliar, uint16_t colNewBg) {
  if (w <= 0 || h <= 0) return;
  fillRect(x, y, w, h, colNewBg);
  if (total <= 0) return;

  auto segW = [&](int c) -> int {
    if (c <= 0) return 0;
    int px = (w * c + total / 2) / total;
    return std::max(2, px); // Keep non-zero progress visible even on 1/374 words
  };

  int wM = segW(countMastered);
  int wK = segW(countKnown);
  int wF = segW(countFamiliar);

  // Clamp total filled width cleanly inside w
  int sum = wM + wK + wF;
  if (sum > w) {
    int excess = sum - w;
    int cutF = std::min(excess, std::max(0, wF - (countFamiliar > 0 ? 1 : 0)));
    wF -= cutF;
    excess -= cutF;
    int cutK = std::min(excess, std::max(0, wK - (countKnown > 0 ? 1 : 0)));
    wK -= cutK;
    excess -= cutK;
    if (excess > 0) wM = std::max(0, wM - excess);
  }

  int curX = x;
  if (wM > 0) { fillRect(curX, y, wM, h, colMastered); curX += wM; }
  if (wK > 0) { fillRect(curX, y, wK, h, colKnown); curX += wK; }
  if (wF > 0) { fillRect(curX, y, wF, h, colFamiliar); }
}

void Canvas2D::drawRing(int cx, int cy, int radius, int thickness, int percent,
                        uint16_t fg, uint16_t bg) {
  int rOut2 = radius * radius;
  int rIn = std::max(1, radius - thickness);
  int rIn2 = rIn * rIn;
  int p = std::max(0, std::min(100, percent));
  int maxDeg10 = p * 36;

  auto angleDeg10 = [](int dx, int dy) -> int {
    int x = dx;
    int y = -dy;
    if (x == 0 && y == 0) return 0;
    int ax = x < 0 ? -x : x;
    int ay = y < 0 ? -y : y;
    int mn = ax < ay ? ax : ay;
    int mx = ax > ay ? ax : ay;
    int oct = (450 * mn) / mx;
    if (x >= 0 && y > 0) return (ax <= ay) ? oct : (900 - oct);
    if (x > 0 && y <= 0) return (ay <= ax) ? (900 + oct) : (1800 - oct);
    if (x <= 0 && y < 0) return (ax <= ay) ? (1800 + oct) : (2700 - oct);
    return (ay <= ax) ? (2700 + oct) : (3600 - oct);
  };

  for (int dy = -radius; dy <= radius; ++dy) {
    for (int dx = -radius; dx <= radius; ++dx) {
      int d2 = dx * dx + dy * dy;
      if (d2 >= rIn2 && d2 < rOut2) {
        bool fill = (p >= 100) || (p > 0 && angleDeg10(dx, dy) <= maxDeg10);
        putPixel(cx + dx, cy + dy, fill ? fg : bg);
      }
    }
  }
}

std::string Canvas2D::truncateToWidth(std::string_view utf8, int maxW, FontSize size) {
  if (maxW <= 0) return {};
  if (font_.measureWidth(utf8, size) <= maxW) return std::string(utf8);

  const std::string ell = "...";
  int ellW = font_.measureWidth(ell, size);
  int budget = std::max(0, maxW - ellW);

  auto cps = utf8ToCodepoints(utf8);
  std::string out;
  int usedW = 0;
  int box = (size == FontSize::Large16) ? 16 : 12;
  for (uint32_t cp : cps) {
    if (cp == '\n') break;
    const CachedGlyph* g = font_.getGlyph(cp, size);
    int adv = g ? g->advance : (box / 2);
    if (usedW + adv > budget) break;
    appendCodepointUtf8(out, cp);
    usedW += adv;
  }
  while (!out.empty() && out.back() == ' ') out.pop_back();
  if (ellW <= maxW) out += ell;
  return out;
}

std::vector<std::string> Canvas2D::wrapLines(std::string_view utf8, int maxW, FontSize size) {
  std::vector<std::string> lines;
  if (utf8.empty() || maxW <= 0) return lines;

  int box = (size == FontSize::Large16) ? 16 : 12;

  auto pushWordOrBreak = [&](std::string& current, const std::string& word) {
    if (word.empty()) return;
    std::string cand = current.empty() ? word : (current + " " + word);
    if (font_.measureWidth(cand, size) <= maxW) {
      current = std::move(cand);
      return;
    }
    if (!current.empty()) {
      lines.push_back(std::move(current));
      current.clear();
    }
    if (font_.measureWidth(word, size) <= maxW) {
      current = word;
      return;
    }
    // Single token wider than maxW (e.g. long Korean phrase or slash compound) — break cleanly by UTF-8 codepoint!
    auto cps = utf8ToCodepoints(word);
    std::string chunk;
    int chunkW = 0;
    for (uint32_t cp : cps) {
      const CachedGlyph* g = font_.getGlyph(cp, size);
      int adv = g ? g->advance : (box / 2);
      if (!chunk.empty() && chunkW + adv > maxW) {
        lines.push_back(std::move(chunk));
        chunk.clear();
        chunkW = 0;
      }
      appendCodepointUtf8(chunk, cp);
      chunkW += adv;
    }
    current = std::move(chunk);
  };

  // Preserve explicit newlines while word-wrapping each paragraph
  size_t pos = 0;
  while (pos <= utf8.size()) {
    size_t nl = utf8.find('\n', pos);
    std::string_view para = (nl == std::string_view::npos)
                                ? utf8.substr(pos)
                                : utf8.substr(pos, nl - pos);
    auto words = splitWhitespace(para);
    if (words.empty()) {
      if (nl != std::string_view::npos) lines.emplace_back();
    } else {
      std::string current;
      for (const auto& w : words) {
        pushWordOrBreak(current, w);
      }
      if (!current.empty()) lines.push_back(std::move(current));
    }
    if (nl == std::string_view::npos) break;
    pos = nl + 1;
  }
  return lines;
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
    if (curX < clipX1_ && curX + box > clipX0_) {
      int idx = 0;
      for (int row = 0; row < box; ++row) {
        int py = y + row;
        if (py < clipY0_ || py >= clipY1_) {
          idx += box;
          continue;
        }
        uint16_t* dstRow = fb_ + py * kScreenW;
        for (int col = 0; col < box; ++col, ++idx) {
          if ((g->bitmap[idx >> 3] & (1u << (idx & 7))) != 0) {
            int px = curX + col;
            if (px >= clipX0_ && px < clipX1_) dstRow[px] = color;
          }
        }
      }
    }
    curX += g->advance;
  }
  return curX - x;
}

int Canvas2D::drawTextClipped(int x, int y, int maxW, std::string_view utf8, uint16_t color, FontSize size) {
  if (maxW <= 0) return 0;
  std::string fitted = truncateToWidth(utf8, maxW, size);
  int oldX0 = clipX0_, oldY0 = clipY0_, oldX1 = clipX1_, oldY1 = clipY1_;
  clipX0_ = std::max(clipX0_, x);
  clipX1_ = std::min(clipX1_, x + maxW);
  int w = drawText(x, y, fitted, color, size);
  clipX0_ = oldX0;
  clipY0_ = oldY0;
  clipX1_ = oldX1;
  clipY1_ = oldY1;
  return w;
}

void Canvas2D::drawTextCentered(const Rect& r, std::string_view utf8, uint16_t color, FontSize size) {
  int innerW = std::max(4, r.w - 4);
  int oldX0 = clipX0_, oldY0 = clipY0_, oldX1 = clipX1_, oldY1 = clipY1_;
  int padX = (r.w >= 16) ? 1 : 0;
  int padY = (r.h >= 16) ? 1 : 0;
  setClipRect(Rect{r.x + padX, r.y + padY, std::max(0, r.w - 2 * padX), std::max(0, r.h - 2 * padY)});

  FontSize useSize = size;
  int w = font_.measureWidth(utf8, useSize);
  if (w > innerW && useSize == FontSize::Large16) {
    useSize = FontSize::Small12;
    w = font_.measureWidth(utf8, useSize);
  }

  int glyphH = (useSize == FontSize::Large16) ? 16 : 12;
  if (w <= innerW) {
    int x = r.x + (r.w - w) / 2;
    int y = r.y + (r.h - glyphH) / 2;
    drawText(x, y, utf8, color, useSize);
  } else {
    int lineH = font_.lineHeight(useSize);
    int maxLines = std::max(1, (r.h - 2) / lineH);
    if (maxLines >= 2) {
      auto lines = wrapLines(utf8, innerW, useSize);
      int showCount = std::min<int>(static_cast<int>(lines.size()), maxLines);
      int totalH = showCount * lineH;
      int startY = r.y + std::max(1, (r.h - totalH) / 2);
      for (int i = 0; i < showCount; ++i) {
        std::string line = lines[static_cast<size_t>(i)];
        if (i == showCount - 1 && static_cast<int>(lines.size()) > showCount) {
          line = truncateToWidth(line + "...", innerW, useSize);
        }
        int lw = font_.measureWidth(line, useSize);
        int lx = r.x + std::max(2, (r.w - lw) / 2);
        drawText(lx, startY + i * lineH, line, color, useSize);
      }
    } else {
      std::string fitted = truncateToWidth(utf8, innerW, useSize);
      int lw = font_.measureWidth(fitted, useSize);
      int x = r.x + std::max(2, (r.w - lw) / 2);
      int y = r.y + (r.h - glyphH) / 2;
      drawText(x, y, fitted, color, useSize);
    }
  }

  clipX0_ = oldX0;
  clipY0_ = oldY0;
  clipX1_ = oldX1;
  clipY1_ = oldY1;
}

int Canvas2D::drawTextWrapped(int x, int y, int maxW, int maxLines, std::string_view utf8,
                              uint16_t color, FontSize size) {
  if (maxW <= 0 || maxLines <= 0) return 0;
  auto lines = wrapLines(utf8, maxW, size);
  if (lines.empty()) return 0;

  int lineH = font_.lineHeight(size);
  int showCount = std::min<int>(static_cast<int>(lines.size()), maxLines);
  int oldX0 = clipX0_, oldY0 = clipY0_, oldX1 = clipX1_, oldY1 = clipY1_;
  clipX0_ = std::max(clipX0_, x);
  clipX1_ = std::min(clipX1_, x + maxW);

  for (int i = 0; i < showCount; ++i) {
    std::string line = lines[static_cast<size_t>(i)];
    if (i == showCount - 1 && static_cast<int>(lines.size()) > showCount) {
      line = truncateToWidth(line + "...", maxW, size);
    }
    drawText(x, y + i * lineH, line, color, size);
  }

  clipX0_ = oldX0;
  clipY0_ = oldY0;
  clipX1_ = oldX1;
  clipY1_ = oldY1;
  return showCount;
}

void Canvas2D::appendWrapped(std::vector<StyledTextLine>& out, std::string_view utf8, int maxW,
                             uint16_t color, FontSize size, bool centered) {
  auto wrapped = wrapLines(utf8, maxW, size);
  for (auto& ln : wrapped) {
    out.push_back(StyledTextLine{std::move(ln), color, size, centered});
  }
}

int Canvas2D::drawScrollableLines(const Rect& box, const std::vector<StyledTextLine>& lines,
                                  int& scrollLine, const ThemePalette& pal) {
  if (box.w <= 8 || box.h <= 8 || lines.empty()) {
    scrollLine = 0;
    return 0;
  }

  int totalH = 0;
  for (const auto& ln : lines) {
    totalH += font_.lineHeight(ln.size);
  }

  bool needsScroll = (totalH > box.h);
  int maxScroll = 0;
  if (needsScroll) {
    // Compute the smallest starting line index from which all remaining lines fit in box.h
    int tailH = 0;
    int firstFitFromEnd = static_cast<int>(lines.size()) - 1;
    for (int i = static_cast<int>(lines.size()) - 1; i >= 0; --i) {
      int lh = font_.lineHeight(lines[static_cast<size_t>(i)].size);
      if (tailH + lh > box.h && i < static_cast<int>(lines.size()) - 1) break;
      tailH += lh;
      firstFitFromEnd = i;
    }
    maxScroll = std::max(1, firstFitFromEnd);
  }

  if (scrollLine < 0) scrollLine = 0;
  if (scrollLine > maxScroll) scrollLine = maxScroll;

  int textAreaW = needsScroll ? std::max(8, box.w - 8) : box.w;
  int oldX0 = clipX0_, oldY0 = clipY0_, oldX1 = clipX1_, oldY1 = clipY1_;
  setClipRect(Rect{box.x, box.y, textAreaW, box.h});

  int curY = box.y;
  for (int i = scrollLine; i < static_cast<int>(lines.size()); ++i) {
    const auto& ln = lines[static_cast<size_t>(i)];
    int lh = font_.lineHeight(ln.size);
    if (curY >= box.y + box.h) break;
    int drawX = box.x;
    if (ln.centered) {
      int lw = font_.measureWidth(ln.text, ln.size);
      drawX = box.x + std::max(0, (textAreaW - lw) / 2);
    }
    drawText(drawX, curY, ln.text, ln.color, ln.size);
    curY += lh;
  }

  clipX0_ = oldX0;
  clipY0_ = oldY0;
  clipX1_ = oldX1;
  clipY1_ = oldY1;

  if (needsScroll) {
    int barX = box.x + box.w - 5;
    int trackY = box.y + 5;
    int trackH = std::max(8, box.h - 10);
    // Up arrow (3px triangle)
    uint16_t upCol = (scrollLine > 0) ? pal.teal : pal.borderStrong;
    putPixel(barX + 1, box.y + 1, upCol);
    fillRect(barX, box.y + 2, 3, 1, upCol);
    // Down arrow (3px triangle)
    uint16_t dnCol = (scrollLine < maxScroll) ? pal.teal : pal.borderStrong;
    fillRect(barX, box.y + box.h - 3, 3, 1, dnCol);
    putPixel(barX + 1, box.y + box.h - 2, dnCol);
    // Track + thumb
    fillRect(barX, trackY, 3, trackH, pal.surfaceAlt);
    int thumbH = std::max(6, (trackH * box.h) / std::max(box.h, totalH));
    if (thumbH > trackH) thumbH = trackH;
    int thumbY = trackY + ((trackH - thumbH) * scrollLine) / std::max(1, maxScroll);
    fillRect(barX, thumbY, 3, thumbH, pal.teal);
  }

  return maxScroll;
}

int Canvas2D::drawScrollableText(const Rect& box, std::string_view utf8, uint16_t color,
                                 FontSize preferredSize, int& scrollLine,
                                 const ThemePalette& pal, bool centered) {
  FontSize useSize = preferredSize;
  int availW = std::max(8, box.w - 8);
  if (useSize == FontSize::Large16) {
    auto testLines = wrapLines(utf8, box.w, FontSize::Large16);
    int needH = static_cast<int>(testLines.size()) * font_.lineHeight(FontSize::Large16);
    if (needH > box.h) {
      useSize = FontSize::Small12;
    }
  }
  auto testSmall = wrapLines(utf8, box.w, useSize);
  bool overflows = static_cast<int>(testSmall.size()) * font_.lineHeight(useSize) > box.h;
  std::vector<StyledTextLine> styled;
  appendWrapped(styled, utf8, overflows ? availW : box.w, color, useSize, centered);
  return drawScrollableLines(box, styled, scrollLine, pal);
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

  int statW = 0;
  if (total > 0) {
    char statBuf[48];
    int disp = std::min(idx + 1, total);
    if (streak > 0) {
      std::snprintf(statBuf, sizeof(statBuf), "%d/%d  %d OK  %dx", disp, total, score, streak);
    } else {
      std::snprintf(statBuf, sizeof(statBuf), "%d/%d  %d OK", disp, total, score);
    }
    statW = font_.measureWidth(statBuf, FontSize::Small12);
    drawText(kScreenW - statW - 6, 4, statBuf, pal.teal, FontSize::Small12);
  }
  int titleMaxW = (statW > 0) ? std::max(40, kScreenW - statW - 18) : (kScreenW - 12);
  drawTextClipped(6, 4, titleMaxW, title, pal.text, FontSize::Small12);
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

#pragma once

#include "core/font_engine.hpp"
#include "core/types.hpp"
#include <cstdint>
#include <string_view>
#include <vector>

namespace hangu {

constexpr int kScreenW = 256;
constexpr int kScreenH = 192;

class Canvas2D {
public:
  explicit Canvas2D(FontEngine& font);

  void clear(uint16_t color);
  void fillRect(int x, int y, int w, int h, uint16_t color);
  void strokeRect(int x, int y, int w, int h, uint16_t color);
  void drawCard(const Rect& r, uint16_t fill, uint16_t border);
  void drawHLine(int x, int y, int w, uint16_t color);
  void drawVLine(int x, int y, int h, uint16_t color);
  void drawProgressBar(int x, int y, int w, int h, int percent, uint16_t fg, uint16_t bg);
  void drawDualBar(int x, int y, int w, int h, int pctA, int pctB, uint16_t colA, uint16_t colB, uint16_t bg);
  void drawRing(int cx, int cy, int radius, int thickness, int percent, uint16_t fg, uint16_t bg);

  int drawText(int x, int y, std::string_view utf8, uint16_t color, FontSize size = FontSize::Small12);
  void drawTextCentered(const Rect& r, std::string_view utf8, uint16_t color, FontSize size = FontSize::Small12);
  int drawTextWrapped(int x, int y, int maxW, int maxLines, std::string_view utf8, uint16_t color, FontSize size = FontSize::Small12);

  void drawButton(const Rect& r, std::string_view label, uint16_t bg, uint16_t border, uint16_t textCol,
                  FontSize size = FontSize::Small12);
  void drawStudyHeader(std::string_view title, int idx, int total, int score, int streak,
                       const ThemePalette& pal);

  uint16_t* data() { return fb_; }
  const uint16_t* data() const { return fb_; }

  void blitToVram(uint16_t* vramDest) const;

private:
  FontEngine& font_;
  alignas(4) uint16_t fb_[kScreenW * kScreenH]{};

  void putPixel(int x, int y, uint16_t color) {
    if (x >= 0 && x < kScreenW && y >= 0 && y < kScreenH) {
      fb_[y * kScreenW + x] = color;
    }
  }
};

} // namespace hangu

#pragma once

#include "core/font_engine.hpp"
#include "core/types.hpp"
#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace hangu {

constexpr int kScreenW = 256;
constexpr int kScreenH = 192;

struct StyledTextLine {
  std::string text;
  uint16_t color = 0xFFFF;
  FontSize size = FontSize::Small12;
  bool centered = false;
};

class Canvas2D {
public:
  explicit Canvas2D(FontEngine& font);

  void clear(uint16_t color);
  void setClipRect(const Rect& r);
  void clearClipRect();

  void fillRect(int x, int y, int w, int h, uint16_t color);
  void strokeRect(int x, int y, int w, int h, uint16_t color);
  void drawCard(const Rect& r, uint16_t fill, uint16_t border);
  void drawHLine(int x, int y, int w, uint16_t color);
  void drawVLine(int x, int y, int h, uint16_t color);
  void drawProgressBar(int x, int y, int w, int h, int percent, uint16_t fg, uint16_t bg);
  void drawDualBar(int x, int y, int w, int h, int pctA, int pctB, uint16_t colA, uint16_t colB, uint16_t bg);
  // 4-state mastery bar: state3 (Learned/Mastered), state2 (Known), state1 (Familiar), state0 (Unseen bg)
  void drawMasteryBar(int x, int y, int w, int h, int countMastered, int countKnown, int countFamiliar, int total,
                      uint16_t colMastered, uint16_t colKnown, uint16_t colFamiliar, uint16_t colNewBg);
  void drawRing(int cx, int cy, int radius, int thickness, int percent, uint16_t fg, uint16_t bg);

  // UTF-8 safe pixel-width wrapping (handles newlines AND breaks overly long single words cleanly)
  std::vector<std::string> wrapLines(std::string_view utf8, int maxW, FontSize size = FontSize::Small12);
  std::string truncateToWidth(std::string_view utf8, int maxW, FontSize size = FontSize::Small12);

  int drawText(int x, int y, std::string_view utf8, uint16_t color, FontSize size = FontSize::Small12);
  int drawTextClipped(int x, int y, int maxW, std::string_view utf8, uint16_t color, FontSize size = FontSize::Small12);
  void drawTextCentered(const Rect& r, std::string_view utf8, uint16_t color, FontSize size = FontSize::Small12);
  int drawTextWrapped(int x, int y, int maxW, int maxLines, std::string_view utf8, uint16_t color, FontSize size = FontSize::Small12);

  // Appends wrapped lines of `utf8` into `out` with the requested style
  void appendWrapped(std::vector<StyledTextLine>& out, std::string_view utf8, int maxW,
                     uint16_t color, FontSize size = FontSize::Small12, bool centered = false);

  // Draws multi-line styled text inside `box` starting at `scrollLine`, clipped strictly to `box`.
  // Automatically renders a scrollbar + up/down arrows when content exceeds `box.h`.
  // Clamps `scrollLine` in-place and returns `maxScroll` (0 when everything fits without scrolling).
  int drawScrollableLines(const Rect& box, const std::vector<StyledTextLine>& lines,
                          int& scrollLine, const ThemePalette& pal);

  // Convenience single-paragraph scrollable box (automatically drops Large16 -> Small12 if needed)
  int drawScrollableText(const Rect& box, std::string_view utf8, uint16_t color, FontSize preferredSize,
                         int& scrollLine, const ThemePalette& pal, bool centered = false);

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
  int clipX0_ = 0;
  int clipY0_ = 0;
  int clipX1_ = kScreenW;
  int clipY1_ = kScreenH;

  void putPixel(int x, int y, uint16_t color) {
    if (x >= clipX0_ && x < clipX1_ && y >= clipY0_ && y < clipY1_) {
      fb_[y * kScreenW + x] = color;
    }
  }
};

} // namespace hangu

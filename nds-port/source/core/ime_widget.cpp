#include "core/ime_widget.hpp"
#include "core/utf8.hpp"

namespace hangu {

namespace {

struct KeyDef {
  uint32_t normalCp;
  uint32_t shiftCp;
  const char* normalLbl;
  const char* shiftLbl;
};

// Authentic Korean 2-bulsik (두벌식) keyboard rows
constexpr KeyDef kRow0[10] = {
    {0x3142, 0x3143, "ㅂ", "ㅃ"}, {0x3148, 0x3149, "ㅈ", "ㅉ"}, {0x3137, 0x3138, "ㄷ", "ㄸ"},
    {0x3131, 0x3132, "ㄱ", "ㄲ"}, {0x3145, 0x3146, "ㅅ", "ㅆ"}, {0x315B, 0x315B, "ㅛ", "ㅛ"},
    {0x3155, 0x3155, "ㅕ", "ㅕ"}, {0x3151, 0x3151, "ㅑ", "ㅑ"}, {0x3150, 0x3152, "ㅐ", "ㅒ"},
    {0x3154, 0x3156, "ㅔ", "ㅖ"},
};

constexpr KeyDef kRow1[9] = {
    {0x3141, 0x3141, "ㅁ", "ㅁ"}, {0x3134, 0x3134, "ㄴ", "ㄴ"}, {0x3147, 0x3147, "ㅇ", "ㅇ"},
    {0x3139, 0x3139, "ㄹ", "ㄹ"}, {0x314E, 0x314E, "ㅎ", "ㅎ"}, {0x3157, 0x3157, "ㅗ", "ㅗ"},
    {0x3153, 0x3153, "ㅓ", "ㅓ"}, {0x314F, 0x314F, "ㅏ", "ㅏ"}, {0x3163, 0x3163, "ㅣ", "ㅣ"},
};

constexpr KeyDef kRow2[7] = {
    {0x314B, 0x314B, "ㅋ", "ㅋ"}, {0x314C, 0x314C, "ㅌ", "ㅌ"}, {0x314A, 0x314A, "ㅊ", "ㅊ"},
    {0x314D, 0x314D, "ㅍ", "ㅍ"}, {0x3160, 0x3160, "ㅠ", "ㅠ"}, {0x315C, 0x315C, "ㅜ", "ㅜ"},
    {0x3161, 0x3161, "ㅡ", "ㅡ"},
};

Rect row0Rect(int i, int y0) {
  return Rect{static_cast<int16_t>(3 + i * 25), static_cast<int16_t>(y0 + 26), 24, 21};
}
Rect row1Rect(int i, int y0) {
  return Rect{static_cast<int16_t>(14 + i * 25), static_cast<int16_t>(y0 + 49), 24, 21};
}
Rect row2Rect(int i, int y0) {
  return Rect{static_cast<int16_t>(38 + i * 25), static_cast<int16_t>(y0 + 72), 24, 21};
}
Rect shiftRect(int y0) { return Rect{3, static_cast<int16_t>(y0 + 72), 33, 21}; }
Rect bkspRect(int y0) { return Rect{215, static_cast<int16_t>(y0 + 72), 38, 21}; }
Rect hintRect(int y0) { return Rect{3, static_cast<int16_t>(y0 + 95), 62, 21}; }
Rect spaceRect(int y0) { return Rect{68, static_cast<int16_t>(y0 + 95), 112, 21}; }
Rect checkRect(int y0) { return Rect{183, static_cast<int16_t>(y0 + 95), 70, 21}; }

} // namespace

void HangulImeWidget::reset() {
  ime_.clear();
  shift_ = false;
}

void HangulImeWidget::setExpected(std::string_view expected, const std::vector<std::string>& variants) {
  expected_ = std::string(expected);
  variants_ = variants;
}

void HangulImeWidget::revealHint() {
  ime_.revealNextChar(expected_, variants_);
}

ImeWidgetResult HangulImeWidget::update(const InputState& in,
                                        int yOrigin,
                                        bool disabled,
                                        bool allowHint,
                                        bool allowTypoTolerance) {
  ImeWidgetResult res{};
  if (disabled || !in.touchDown) return res;

  for (int i = 0; i < 10; ++i) {
    if (row0Rect(i, yOrigin).contains(in.touchX, in.touchY)) {
      ime_.inputJamo(shift_ ? kRow0[i].shiftCp : kRow0[i].normalCp);
      shift_ = false;
      return res;
    }
  }
  for (int i = 0; i < 9; ++i) {
    if (row1Rect(i, yOrigin).contains(in.touchX, in.touchY)) {
      ime_.inputJamo(kRow1[i].normalCp);
      shift_ = false;
      return res;
    }
  }
  for (int i = 0; i < 7; ++i) {
    if (row2Rect(i, yOrigin).contains(in.touchX, in.touchY)) {
      ime_.inputJamo(kRow2[i].normalCp);
      shift_ = false;
      return res;
    }
  }
  if (shiftRect(yOrigin).contains(in.touchX, in.touchY)) {
    shift_ = !shift_;
    return res;
  }
  if (bkspRect(yOrigin).contains(in.touchX, in.touchY)) {
    ime_.backspace();
    return res;
  }
  if (allowHint && hintRect(yOrigin).contains(in.touchX, in.touchY)) {
    revealHint();
    return res;
  }
  if (spaceRect(yOrigin).contains(in.touchX, in.touchY)) {
    ime_.inputChar(' ');
    return res;
  }
  if (checkRect(yOrigin).contains(in.touchX, in.touchY)) {
    ime_.commit();
    std::string val = ime_.text();
    if (!normalizeKoreanForCompare(val).empty()) {
      auto eval = evaluateKoreanWriteAnswer(val, expected_, variants_, allowTypoTolerance);
      res.submitted = true;
      res.value = val;
      res.correct = eval.correct;
      res.typoWarning = eval.typoWarning;
    }
    return res;
  }

  return res;
}

void HangulImeWidget::draw(Canvas2D& c,
                           const ThemePalette& pal,
                           int yOrigin,
                           bool disabled,
                           bool allowHint,
                           const char* submitLabel) const {
  // Input bar (auto-scrolls horizontally so long Korean sentences never overflow off-screen!)
  Rect box{3, static_cast<int16_t>(yOrigin), 250, 22};
  c.drawCard(box, pal.surface, disabled ? pal.border : pal.teal);
  std::string current = ime_.text();
  if (current.empty()) {
    c.drawTextClipped(8, yOrigin + 5, 240, "Tap Korean keys below...", pal.textMuted, FontSize::Small12);
  } else {
    c.setClipRect(Rect{box.x + 3, box.y + 1, box.w - 6, box.h - 2});
    // Measure width by keeping the rightmost characters visible when input exceeds box width
    FontSize sz = FontSize::Large16;
    auto cps = utf8ToCodepoints(current);
    // Estimate width conservatively (16px/Hangul, 8px/ASCII) and trim leading chars if needed
    int maxChars = 14;
    if (static_cast<int>(cps.size()) > maxChars) {
      sz = FontSize::Small12;
      maxChars = 19;
    }
    std::string visible = current;
    bool clippedLeft = false;
    if (static_cast<int>(cps.size()) > maxChars) {
      clippedLeft = true;
      visible.clear();
      for (size_t i = cps.size() - static_cast<size_t>(maxChars); i < cps.size(); ++i) {
        uint32_t cp = cps[i];
        if (cp < 0x80u) visible.push_back(static_cast<char>(cp));
        else if (cp < 0x800u) {
          visible.push_back(static_cast<char>(0xC0u | (cp >> 6)));
          visible.push_back(static_cast<char>(0x80u | (cp & 0x3Fu)));
        } else {
          visible.push_back(static_cast<char>(0xE0u | (cp >> 12)));
          visible.push_back(static_cast<char>(0x80u | ((cp >> 6) & 0x3Fu)));
          visible.push_back(static_cast<char>(0x80u | (cp & 0x3Fu)));
        }
      }
    }
    int drawX = 8;
    if (clippedLeft) {
      c.drawText(6, yOrigin + 5, "<", pal.amber, FontSize::Small12);
      drawX = 14;
    }
    int drawY = (sz == FontSize::Large16) ? (yOrigin + 3) : (yOrigin + 5);
    int w = c.drawText(drawX, drawY, visible, pal.text, sz);
    // Subtle caret bar at end of input
    if (!disabled) {
      c.fillRect(drawX + w + 1, yOrigin + 4, 2, 14, pal.teal);
    }
    c.clearClipRect();
  }

  // Row 0
  for (int i = 0; i < 10; ++i) {
    c.drawButton(row0Rect(i, yOrigin), shift_ ? kRow0[i].shiftLbl : kRow0[i].normalLbl,
                 pal.surface, pal.border, pal.text, FontSize::Small12);
  }
  // Row 1
  for (int i = 0; i < 9; ++i) {
    c.drawButton(row1Rect(i, yOrigin), kRow1[i].normalLbl,
                 pal.surface, pal.border, pal.text, FontSize::Small12);
  }
  // Row 2
  for (int i = 0; i < 7; ++i) {
    c.drawButton(row2Rect(i, yOrigin), kRow2[i].normalLbl,
                 pal.surface, pal.border, pal.text, FontSize::Small12);
  }

  // Controls
  c.drawButton(shiftRect(yOrigin), "SHF", shift_ ? pal.amber : pal.surfaceAlt, pal.border,
               shift_ ? pal.darkInk : pal.text, FontSize::Small12);
  c.drawButton(bkspRect(yOrigin), "DEL", pal.surfaceAlt, pal.border, pal.text, FontSize::Small12);
  if (allowHint) {
    c.drawButton(hintRect(yOrigin), "+Char", pal.amberBg, pal.amber, pal.amber, FontSize::Small12);
  } else {
    c.drawButton(hintRect(yOrigin), "Blind", pal.surfaceAlt, pal.border, pal.textMuted, FontSize::Small12);
  }
  c.drawButton(spaceRect(yOrigin), "Space", pal.surface, pal.border, pal.textMuted, FontSize::Small12);
  c.drawButton(checkRect(yOrigin), submitLabel, disabled ? pal.surfaceAlt : pal.teal, pal.teal,
               disabled ? pal.textMuted : pal.white, FontSize::Small12);
}

} // namespace hangu

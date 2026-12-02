#pragma once

#include "core/canvas_2d.hpp"
#include "core/hangul_ime.hpp"
#include "core/types.hpp"
#include <string>
#include <vector>

namespace hangu {

struct InputState {
  uint32_t keysDown = 0;
  uint32_t keysHeld = 0;
  bool touchDown = false;
  bool touchHeld = false;
  bool touchUp = false;
  int touchX = 0;
  int touchY = 0;
  int prevTouchX = 0;
  int prevTouchY = 0;
};

struct ImeWidgetResult {
  bool submitted = false;
  bool correct = false;
  bool typoWarning = false;
  std::string value;
};

/**
 * Reusable Bottom-Screen 2-bulsik Hangul touch keyboard + live input box
 * with Shift (쌍자음/이중모음), Space, Backspace, +Char (H) hint, and Check.
 */
class HangulImeWidget {
public:
  void reset();
  void setExpected(std::string_view expected, const std::vector<std::string>& variants = {});
  void revealHint();
  std::string value() const { return ime_.text(); }

  ImeWidgetResult update(const InputState& in,
                         int yOrigin = 74,
                         bool disabled = false,
                         bool allowHint = true,
                         bool allowTypoTolerance = true);
  void draw(Canvas2D& c,
            const ThemePalette& pal,
            int yOrigin = 74,
            bool disabled = false,
            bool allowHint = true,
            const char* submitLabel = "Check") const;

private:
  HangulIme ime_;
  std::string expected_;
  std::vector<std::string> variants_;
  bool shift_ = false;
  int pressedKeyId_ = -1;
  uint8_t pressedFlashFrames_ = 0;
};

} // namespace hangu

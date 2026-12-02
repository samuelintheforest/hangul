#include "scenes/scene.hpp"
#include <cstdio>
#include <vector>

namespace hangu {

namespace {
int gSummaryScroll = 0;
int gSummaryMaxScroll = 0;
const SessionSummary* gLastSummaryPtr = nullptr;
} // namespace

void drawSessionSummaryTop(Canvas2D& top, const SessionSummary& sum, const VocabStore& vocab,
                           const ProgressService& prog, const ThemePalette& pal) {
  if (gLastSummaryPtr != &sum) {
    gLastSummaryPtr = &sum;
    gSummaryScroll = 0;
    gSummaryMaxScroll = 0;
  }

  top.clear(pal.canvas);
  top.drawStudyHeader("Session Complete", 0, 0, sum.correctCount, sum.bestStreak, pal);

  int acc = sum.totalQuestions > 0 ? (sum.correctCount * 100 + sum.totalQuestions / 2) / sum.totalQuestions : 0;
  top.drawTextClipped(8, 24, 240, sum.gameTitle, pal.teal, FontSize::Small12);

  char b1[24], b2[24], b3[24];
  std::snprintf(b1, sizeof(b1), "%d%%", acc);
  std::snprintf(b2, sizeof(b2), "%d/%d", sum.correctCount, sum.totalQuestions);
  std::snprintf(b3, sizeof(b3), "%d", sum.bestStreak);

  Rect c1{8, 40, 76, 40};
  Rect c2{90, 40, 76, 40};
  Rect c3{172, 40, 76, 40};
  top.drawCard(c1, pal.surface, pal.border);
  top.drawCard(c2, pal.surface, pal.border);
  top.drawCard(c3, pal.surface, pal.border);

  top.drawTextCentered(Rect{c1.x, c1.y + 4, c1.w, 18}, b1, pal.teal, FontSize::Large16);
  top.drawTextCentered(Rect{c1.x, c1.y + 24, c1.w, 12}, "Accuracy", pal.textMuted, FontSize::Small12);

  top.drawTextCentered(Rect{c2.x, c2.y + 4, c2.w, 18}, b2, pal.emerald, FontSize::Large16);
  top.drawTextCentered(Rect{c2.x, c2.y + 24, c2.w, 12}, "Correct", pal.textMuted, FontSize::Small12);

  top.drawTextCentered(Rect{c3.x, c3.y + 4, c3.w, 18}, b3, pal.amber, FontSize::Large16);
  top.drawTextCentered(Rect{c3.x, c3.y + 24, c3.w, 12}, "Best Strk", pal.textMuted, FontSize::Small12);

  if (!sum.missedIndices.empty()) {
    top.drawText(8, 86, "Review Missed (D-Pad Up/Down):", pal.red, FontSize::Small12);
    top.drawCard(Rect{6, 100, 244, 86}, pal.surface, pal.border);
    std::vector<StyledTextLine> lines;
    for (uint16_t idx : sum.missedIndices) {
      const VocabEntry* e = vocab.findByIndex(idx);
      if (!e) continue;
      std::string line = prog.preferredKorean(*e) + " - " + e->english;
      top.appendWrapped(lines, line, 224, pal.text, FontSize::Small12, false);
    }
    gSummaryMaxScroll = top.drawScrollableLines(Rect{10, 103, 236, 80}, lines, gSummaryScroll, pal);
  } else {
    gSummaryMaxScroll = 0;
    top.drawCard(Rect{8, 94, 240, 46}, pal.emeraldBg, pal.emerald);
    top.drawTextCentered(Rect{8, 94, 240, 46}, "Perfect round! Zero misses.", pal.emerald, FontSize::Small12);
  }
}

int updateAndDrawSessionSummaryBottom(Canvas2D& bot, const SessionSummary& sum, const InputState& in,
                                      bool allowMissedRetry, const ThemePalette& pal) {
  if (in.keysDown & (1u << 6)) { if (gSummaryScroll > 0) gSummaryScroll--; }
  if (in.keysDown & (1u << 7)) { if (gSummaryScroll < gSummaryMaxScroll) gSummaryScroll++; }

  bot.clear(pal.canvas);
  Rect btnAgain{20, 32, 216, 36};
  Rect btnMissed{20, 78, 216, 36};
  Rect btnDash{20, 126, 216, 36};

  bot.drawButton(btnAgain, "Play Another Round (A)", pal.teal, pal.teal, pal.white, FontSize::Small12);
  bool canRetry = allowMissedRetry && !sum.missedIndices.empty();
  if (canRetry) {
    char buf[40];
    std::snprintf(buf, sizeof(buf), "Retry Missed (%d)", static_cast<int>(sum.missedIndices.size()));
    bot.drawButton(btnMissed, buf, pal.redBg, pal.red, pal.red, FontSize::Small12);
  }
  bot.drawButton(btnDash, "Back to Dashboard (B)", pal.surface, pal.border, pal.text, FontSize::Small12);

  if (in.touchDown) {
    if (btnAgain.contains(in.touchX, in.touchY)) return 1;
    if (canRetry && btnMissed.contains(in.touchX, in.touchY)) return 2;
    if (btnDash.contains(in.touchX, in.touchY)) return 3;
  }
  if (in.keysDown & (1u << 0)) return 1; // KEY_A
  if (in.keysDown & (1u << 1)) return 3; // KEY_B
  return 0;
}

} // namespace hangu

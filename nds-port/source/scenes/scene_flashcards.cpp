#include "scenes/all_scenes.hpp"
#include <algorithm>

namespace hangu {

namespace {

class FlashcardsScene final : public Scene {
public:
  void onEnter(AppContext& ctx) override {
    ctx.use3DOnTop = false;
    startDeck(ctx, {});
  }

  void update(AppContext& ctx, const InputState& in) override {
    if (showSummary_) {
      int act = updateAndDrawSessionSummaryBottom(*ctx.botCanvas, summary_, in, true, ctx.palette());
      if (act == 1) startDeck(ctx, {});
      else if (act == 2) startDeck(ctx, summary_.missedIndices);
      else if (act == 3) ctx.navigateTo(SceneId::Dashboard);
      return;
    }
    if (deck_.empty()) return;

    // Zero-peek advance animation countdown (12 frames: card hides back, swaps to next front)
    if (advanceFrames_ > 0) {
      advanceFrames_--;
      if (advanceFrames_ == 6) {
        if (curIdx_ + 1 < static_cast<int>(deck_.size())) curIdx_++;
        flipped_ = false;
        writeChecked_ = false;
        writeOk_ = false;
        cardScroll_ = 0;
        cardMaxScroll_ = 0;
        syncIme(ctx);
      }
      if (advanceFrames_ == 0 && curIdx_ < static_cast<int>(deck_.size()) &&
          ctx.progress.settings().autoPlayAudio && !writeMode_ && krFront_) {
        speakCard(ctx, deck_[curIdx_]);
      }
      return;
    }

    const VocabEntry* card = deck_[curIdx_];
    if (in.keysDown & (1u << 2)) { ctx.navigateTo(SceneId::Dashboard); return; }
    if (in.keysDown & (1u << 10)) { speakCard(ctx, card); }
    if (in.keysDown & (1u << 6)) { if (cardScroll_ > 0) cardScroll_--; }
    if (in.keysDown & (1u << 7)) { if (cardScroll_ < cardMaxScroll_) cardScroll_++; }
    if (in.keysDown & (1u << 0)) { // A = Flip (or confirm written card)
      if (writeMode_ && writeChecked_ && flipped_) { gradeCard(ctx, writeOk_); return; }
      if (!writeMode_) { toggleFlip(ctx); return; }
    }
    if (in.keysDown & (1u << 5)) { gradeCard(ctx, false); return; } // D-Pad Left = Still Learning
    if (in.keysDown & (1u << 4)) { gradeCard(ctx, true); return; }  // D-Pad Right = Know It

    if (in.touchDown) {
      int x = in.touchX, y = in.touchY;
      if (Rect{4, 4, 28, 20}.contains(x, y)) { ctx.navigateTo(SceneId::Dashboard); return; }
      if (Rect{36, 4, 54, 20}.contains(x, y)) { krFront_ = true; flipped_ = false; return; }
      if (Rect{92, 4, 54, 20}.contains(x, y)) { krFront_ = false; flipped_ = false; return; }
      if (Rect{150, 4, 38, 20}.contains(x, y)) { setWriteMode(ctx, false); return; }
      if (Rect{190, 4, 38, 20}.contains(x, y)) { setWriteMode(ctx, true); return; }
      if (Rect{232, 4, 20, 20}.contains(x, y)) { speakCard(ctx, card); return; }

      if (!writeMode_ || flipped_) {
        if (Rect{16, 36, 224, 58}.contains(x, y)) { toggleFlip(ctx); return; }
        if (Rect{8, 114, 116, 56}.contains(x, y)) { gradeCard(ctx, false); return; }
        if (Rect{132, 114, 116, 56}.contains(x, y)) { gradeCard(ctx, true); return; }
      }
    }

    if (writeMode_ && !flipped_) {
      auto res = ime_.update(in, 66, false);
      if (res.submitted) {
        writeChecked_ = true;
        writeOk_ = res.correct;
        flipped_ = true;
        if (ctx.progress.settings().autoPlayAudio) speakCard(ctx, card);
      }
    }
  }

  void renderTop(AppContext& ctx, Canvas2D& top) override {
    auto pal = ctx.palette();
    if (showSummary_) {
      drawSessionSummaryTop(top, summary_, ctx.vocab, ctx.progress, pal);
      return;
    }
    top.clear(pal.canvas);
    top.drawStudyHeader("Classic Flashcards", curIdx_, static_cast<int>(deck_.size()), known_, streak_, pal);
    if (deck_.empty()) return;

    const VocabEntry* card = deck_[curIdx_];
    WordProgress wp = ctx.progress.getWordProgress(card->idHash);

    // Zero-peek flip width shrink animation
    int halfW = 120;
    if (advanceFrames_ > 0) {
      int dist = std::abs(advanceFrames_ - 6);
      halfW = 20 + (dist * 100) / 6;
    }
    Rect cardRect{static_cast<int16_t>(128 - halfW), 28, static_cast<int16_t>(halfW * 2), 156};

    bool showBack = flipped_ && advanceFrames_ == 0;
    top.drawCard(cardRect, pal.surface, showBack ? pal.teal : pal.border);
    if (halfW < 85) return; // Zero-peek: hide text while card edge-flips!

    top.drawTextClipped(cardRect.x + 8, 34, 138, card->category + " · " + getStatusLabel(wp.status), pal.textMuted);

    if (!showBack) {
      std::vector<StyledTextLine> fLines;
      if (!writeMode_ && krFront_) {
        std::string ko = ctx.progress.preferredKorean(*card);
        FontSize koSz = (ctx.font.measureWidth(ko, FontSize::Large16) <= cardRect.w - 20)
                            ? FontSize::Large16
                            : FontSize::Small12;
        top.appendWrapped(fLines, ko, cardRect.w - 22, pal.text, koSz, true);
        if (ctx.progress.settings().showRomanization && !card->romanization.empty()) {
          top.appendWrapped(fLines, "[" + card->romanization + "]", cardRect.w - 22, pal.textMuted, FontSize::Small12, true);
        }
      } else {
        auto testL = top.wrapLines(card->english, cardRect.w - 22, FontSize::Large16);
        FontSize enSz = (testL.size() <= 4) ? FontSize::Large16 : FontSize::Small12;
        top.appendWrapped(fLines, card->english, cardRect.w - 22, pal.text, enSz, true);
      }
      cardMaxScroll_ = top.drawScrollableLines(Rect{cardRect.x + 8, 56, cardRect.w - 16, 102}, fLines, cardScroll_, pal);
      top.drawTextCentered(Rect{cardRect.x + 6, 164, cardRect.w - 12, 14},
                           cardMaxScroll_ > 0
                               ? "D-Pad Up/Down: scroll · A: Flip"
                               : (writeMode_ ? "Type Korean on bottom screen" : "Tap FLIP or press A"),
                           pal.textMuted);
    } else {
      if (writeMode_ && writeChecked_) {
        top.drawText(cardRect.x + 150, 34, writeOk_ ? "✓ Written OK" : "✕ Check",
                     writeOk_ ? pal.emerald : pal.red);
      }
      std::vector<StyledTextLine> bLines;
      int w = cardRect.w - 22;
      if (!writeMode_ && krFront_) {
        auto testL = top.wrapLines(card->english, w, FontSize::Large16);
        FontSize enSz = (testL.size() <= 2) ? FontSize::Large16 : FontSize::Small12;
        top.appendWrapped(bLines, card->english, w, pal.text, enSz, false);
      } else {
        std::string ko = ctx.progress.preferredKorean(*card);
        FontSize koSz = (ctx.font.measureWidth(ko, FontSize::Large16) <= w)
                            ? FontSize::Large16
                            : FontSize::Small12;
        top.appendWrapped(bLines, ko, w, pal.teal, koSz, false);
      }
      if (!card->presentPolite.empty() && !card->pastPolite.empty()) {
        std::string forms = card->korean + " · " + card->presentPolite + " · " + card->pastPolite;
        top.appendWrapped(bLines, forms, w, pal.amber, FontSize::Small12, false);
      }
      if (!card->exampleKo.empty()) {
        bLines.push_back(StyledTextLine{"---", pal.borderStrong, FontSize::Small12, false});
        top.appendWrapped(bLines, card->exampleKo, w, pal.text, FontSize::Small12, false);
      }
      if (!card->exampleEn.empty()) {
        top.appendWrapped(bLines, card->exampleEn, w, pal.textMuted, FontSize::Small12, false);
      }
      cardMaxScroll_ = top.drawScrollableLines(Rect{cardRect.x + 8, 50, cardRect.w - 16, 128}, bLines, cardScroll_, pal);
    }
  }

  void renderBottom(AppContext& ctx, Canvas2D& bot) override {
    auto pal = ctx.palette();
    if (showSummary_) {
      InputState dummy{};
      updateAndDrawSessionSummaryBottom(bot, summary_, dummy, true, pal);
      return;
    }
    bot.clear(pal.canvas);
    bot.drawButton(Rect{4, 4, 28, 20}, "←", pal.surface, pal.border, pal.text);
    bot.drawButton(Rect{36, 4, 54, 20}, "KR Frnt", krFront_ ? pal.teal : pal.surface, pal.border, krFront_ ? pal.white : pal.text);
    bot.drawButton(Rect{92, 4, 54, 20}, "EN Frnt", !krFront_ ? pal.teal : pal.surface, pal.border, !krFront_ ? pal.white : pal.text);
    bot.drawButton(Rect{150, 4, 38, 20}, "Flip", !writeMode_ ? pal.amber : pal.surface, pal.border, !writeMode_ ? pal.darkInk : pal.text);
    bot.drawButton(Rect{190, 4, 38, 20}, "Wrt", writeMode_ ? pal.amber : pal.surface, pal.border, writeMode_ ? pal.darkInk : pal.text);
    bot.drawButton(Rect{232, 4, 20, 20}, "♪", pal.tealBg, pal.teal, pal.teal);

    if (writeMode_ && !flipped_) {
      bot.drawText(6, 36, "Write Korean to check & flip:", pal.textMuted);
      ime_.draw(bot, pal, 66, false);
      return;
    }

    bot.drawButton(Rect{16, 36, 224, 58}, flipped_ ? "Flip Back to Front (A)" : "Reveal Answer (A)",
                   pal.surface, pal.teal, pal.teal, FontSize::Large16);
    bot.drawButton(Rect{8, 114, 116, 56}, "← Still Learning", pal.amberBg, pal.amber, pal.amber);
    bot.drawButton(Rect{132, 114, 116, 56}, "Know It →", pal.emeraldBg, pal.emerald, pal.emerald);
  }

private:
  bool krFront_ = true;
  bool writeMode_ = false;
  bool flipped_ = false;
  bool writeChecked_ = false;
  bool writeOk_ = false;
  int advanceFrames_ = 0;
  int cardScroll_ = 0;
  int cardMaxScroll_ = 0;

  std::vector<const VocabEntry*> deck_;
  int curIdx_ = 0;
  int known_ = 0;
  int learning_ = 0;
  int streak_ = 0;
  int bestStreak_ = 0;
  std::vector<uint16_t> missed_;
  bool showSummary_ = false;
  SessionSummary summary_{};
  HangulImeWidget ime_;

  void syncIme(AppContext& ctx) {
    ime_.reset();
    if (curIdx_ < static_cast<int>(deck_.size())) {
      const VocabEntry* c = deck_[curIdx_];
      ime_.setExpected(ctx.progress.preferredSpeechText(*c),
                       {c->korean, c->baseKorean, c->presentPolite, c->pastPolite});
    }
  }

  void setWriteMode(AppContext& ctx, bool w) {
    if (w == writeMode_) return;
    writeMode_ = w;
    flipped_ = false;
    writeChecked_ = false;
    writeOk_ = false;
    syncIme(ctx);
  }

  void startDeck(AppContext& ctx, const std::vector<uint16_t>& onlyIndices) {
    std::vector<const VocabEntry*> pool;
    if (!onlyIndices.empty()) {
      for (uint16_t idx : onlyIndices) {
        if (const VocabEntry* e = ctx.vocab.findByIndex(idx)) pool.push_back(e);
      }
    } else {
      pool = ctx.progress.filterEntries(ctx.vocab.entries(), ctx.currentEpochSec());
      if (pool.empty()) {
        for (const auto& e : ctx.vocab.entries()) pool.push_back(&e);
      }
    }
    deck_ = onlyIndices.empty() ? ctx.progress.selectSessionCards(pool, ctx.rng) : ctx.rng.shuffled(pool);
    curIdx_ = 0;
    flipped_ = false;
    writeChecked_ = false;
    writeOk_ = false;
    advanceFrames_ = 0;
    known_ = 0;
    learning_ = 0;
    streak_ = 0;
    bestStreak_ = 0;
    missed_.clear();
    showSummary_ = false;
    syncIme(ctx);

    if (ctx.progress.settings().autoPlayAudio && !deck_.empty() && !writeMode_ && krFront_) {
      speakCard(ctx, deck_[0]);
    }
  }

  void toggleFlip(AppContext& ctx) {
    flipped_ = !flipped_;
    cardScroll_ = 0;
    cardMaxScroll_ = 0;
    if (flipped_ && ctx.progress.settings().autoPlayAudio) {
      speakCard(ctx, deck_[curIdx_]);
    }
  }

  void gradeCard(AppContext& ctx, bool known) {
    const VocabEntry* card = deck_[curIdx_];
    // Practice-only mode: does not alter mastery or SRS progression
    if (known) {
      known_++;
      streak_++;
      if (streak_ > bestStreak_) bestStreak_ = streak_;
    } else {
      learning_++;
      streak_ = 0;
      if (std::find(missed_.begin(), missed_.end(), card->index) == missed_.end()) {
        missed_.push_back(card->index);
      }
    }
    if (curIdx_ + 1 >= static_cast<int>(deck_.size())) {
      ctx.persistIfDirty();
      summary_ = SessionSummary{"Classic Flashcards", static_cast<int>(deck_.size()),
                                known_, learning_, bestStreak_, missed_};
      showSummary_ = true;
      return;
    }
    if (!flipped_) {
      curIdx_++;
      writeChecked_ = false;
      writeOk_ = false;
      cardScroll_ = 0;
      cardMaxScroll_ = 0;
      syncIme(ctx);
      if (ctx.progress.settings().autoPlayAudio && !writeMode_ && krFront_) speakCard(ctx, deck_[curIdx_]);
    } else {
      // Zero-peek flip back cleanly before revealing next card!
      advanceFrames_ = 12;
    }
  }

  void speakCard(AppContext& ctx, const VocabEntry* card) {
    ctx.audio.speakByMode(ctx.progress.preferredSpeechText(*card), card->exampleKo,
                          ctx.progress.settings().audioReadMode);
  }
};

} // namespace

std::unique_ptr<Scene> createFlashcardsScene() {
  return std::make_unique<FlashcardsScene>();
}

} // namespace hangu

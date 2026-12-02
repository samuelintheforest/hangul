#include "scenes/all_scenes.hpp"
#include "core/utf8.hpp"
#include <algorithm>

namespace hangu {

namespace {

struct SentTile {
  int uid = 0;
  std::string text;
};

struct SentQuestion {
  const VocabEntry* entry = nullptr;
  std::vector<std::string> expectedTokens;
  std::string trailingPunct;
  std::vector<SentTile> initialBank;
};

class SentencesScene final : public Scene {
public:
  void onEnter(AppContext& ctx) override {
    ctx.use3DOnTop = false;
    startRound(ctx, {});
  }

  void update(AppContext& ctx, const InputState& in) override {
    if (showSummary_) {
      int act = updateAndDrawSessionSummaryBottom(*ctx.botCanvas, summary_, in, true, ctx.palette());
      if (act == 1) startRound(ctx, {});
      else if (act == 2) startRound(ctx, summary_.missedIndices);
      else if (act == 3) ctx.navigateTo(SceneId::Dashboard);
      return;
    }
    if (questions_.empty()) return;
    const SentQuestion& q = questions_[curIdx_];

    if (in.keysDown & (1u << 2)) { ctx.navigateTo(SceneId::Dashboard); return; }
    if (in.keysDown & (1u << 10)) {
      ctx.audio.speakByMode(ctx.progress.preferredSpeechText(*q.entry), q.entry->exampleKo,
                            ctx.progress.settings().audioReadMode);
    }
    if (in.keysDown & (1u << 6)) {
      if (infoMaxScroll_ > 0 && infoScroll_ > 0) infoScroll_--;
      else if (promptScroll_ > 0) promptScroll_--;
    }
    if (in.keysDown & (1u << 7)) {
      if (infoMaxScroll_ > 0 && infoScroll_ < infoMaxScroll_) infoScroll_++;
      else if (promptScroll_ < promptMaxScroll_) promptScroll_++;
    }
    if (checked_ && (in.keysDown & (1u << 0))) { nextQuestion(ctx); return; }

    if (in.touchDown) {
      int x = in.touchX, y = in.touchY;
      if (Rect{4, 4, 28, 20}.contains(x, y)) { ctx.navigateTo(SceneId::Dashboard); return; }
      if (Rect{36, 4, 52, 20}.contains(x, y)) { setWriteMode(ctx, false); return; }
      if (Rect{90, 4, 52, 20}.contains(x, y)) { setWriteMode(ctx, true); return; }
      if (Rect{146, 4, 82, 20}.contains(x, y)) {
        inspectMode_ = !inspectMode_;
        tooltip_.matched = false;
        tooltip_.surface.clear();
        return;
      }
      if (Rect{232, 4, 20, 20}.contains(x, y)) {
        ctx.audio.speakByMode(ctx.progress.preferredSpeechText(*q.entry), q.entry->exampleKo,
                              ctx.progress.settings().audioReadMode);
        return;
      }

      if (checked_) {
        if (Rect{16, 152, 224, 32}.contains(x, y)) { nextQuestion(ctx); return; }
      } else if (!writeMode_) {
        // Bank tiles (2 columns x up to 4 rows)
        for (size_t i = 0; i < bank_.size() && i < 8; ++i) {
          Rect r{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(32 + (i / 2) * 28), 120, 24};
          if (r.contains(x, y)) {
            if (inspectMode_ && ctx.progress.settings().sentenceMeaningHelp) {
              tooltip_ = resolveToken(bank_[i].text, ctx.vocab.entries());
            } else {
              placed_.push_back(bank_[i]);
              bank_.erase(bank_.begin() + static_cast<ptrdiff_t>(i));
              tooltip_.surface.clear();
            }
            return;
          }
        }
        // Bottom controls: Clear | Undo | Hint | Check
        if (Rect{6, 156, 54, 28}.contains(x, y)) {
          for (const auto& t : placed_) bank_.push_back(t);
          placed_.clear();
          return;
        }
        if (Rect{64, 156, 54, 28}.contains(x, y) && !placed_.empty()) {
          bank_.push_back(placed_.back());
          placed_.pop_back();
          return;
        }
        if (Rect{122, 156, 56, 28}.contains(x, y)) {
          placeHintTile(q);
          return;
        }
        if (Rect{182, 156, 68, 28}.contains(x, y) && bank_.empty()) {
          std::string attempt;
          for (size_t i = 0; i < placed_.size(); ++i) {
            if (i > 0) attempt += " ";
            attempt += placed_[i].text;
          }
          std::string exp;
          for (size_t i = 0; i < q.expectedTokens.size(); ++i) {
            if (i > 0) exp += " ";
            exp += q.expectedTokens[i];
          }
          recordOutcome(ctx, q, attempt == exp);
          return;
        }
      }
    }

    if (writeMode_ && !checked_) {
      auto res = ime_.update(in, 66, false);
      if (res.submitted) recordOutcome(ctx, q, res.correct);
    }
  }

  void renderTop(AppContext& ctx, Canvas2D& top) override {
    auto pal = ctx.palette();
    if (showSummary_) {
      drawSessionSummaryTop(top, summary_, ctx.vocab, ctx.progress, pal);
      return;
    }
    top.clear(pal.canvas);
    top.drawStudyHeader("Sentence Organizer", curIdx_, static_cast<int>(questions_.size()), correct_, streak_, pal);
    if (questions_.empty()) return;
    const SentQuestion& q = questions_[curIdx_];

    // English prompt (scrollable if very long)
    top.drawCard(Rect{6, 26, 244, 44}, pal.surface, pal.border);
    promptMaxScroll_ = top.drawScrollableText(Rect{12, 29, 232, 38}, q.entry->exampleEn, pal.text,
                                              FontSize::Small12, promptScroll_, pal);

    // Constructed Sentence Area
    Rect zone{6, 76, 244, 52};
    uint16_t zBorder = checked_ ? (lastCorrect_ ? pal.emerald : pal.red) : pal.teal;
    top.drawCard(zone, pal.surface, zBorder);
    if (!writeMode_) {
      if (placed_.empty()) {
        top.drawTextClipped(12, 94, 232, "Tap word tiles below to assemble...", pal.textMuted);
      } else {
        std::string built;
        for (size_t i = 0; i < placed_.size(); ++i) {
          if (i > 0) built += " ";
          built += placed_[i].text;
        }
        built += q.trailingPunct;
        auto testL = top.wrapLines(built, 232, FontSize::Large16);
        FontSize bSz = (testL.size() <= 2) ? FontSize::Large16 : FontSize::Small12;
        top.drawTextWrapped(12, 80, 232, bSz == FontSize::Large16 ? 2 : 3, built, pal.teal, bSz);
      }
    } else {
      top.drawText(12, 80, "Write Sentence Mode", pal.teal);
      if (ctx.progress.settings().sentenceMeaningHelp) {
        std::string keyLine = "Key: " + ctx.progress.preferredKorean(*q.entry) + " (" + q.entry->english + ")";
        top.drawTextWrapped(12, 95, 232, 2, keyLine, pal.textMuted, FontSize::Small12);
      }
    }

    // Bottom info box: Tooltip OR Result Banner (scrollable!)
    infoMaxScroll_ = 0;
    if (checked_) {
      top.drawCard(Rect{6, 134, 244, 52}, lastCorrect_ ? pal.emeraldBg : pal.redBg,
                   lastCorrect_ ? pal.emerald : pal.red);
      std::vector<StyledTextLine> iLines;
      iLines.push_back(StyledTextLine{
          lastCorrect_ ? "Perfect Sentence!" : "Correct Sentence:",
          lastCorrect_ ? pal.emerald : pal.red, FontSize::Small12, false});
      top.appendWrapped(iLines, q.entry->exampleKo, 224, pal.text, FontSize::Small12, false);
      infoMaxScroll_ = top.drawScrollableLines(Rect{12, 137, 232, 46}, iLines, infoScroll_, pal);
    } else if (!tooltip_.surface.empty()) {
      top.drawCard(Rect{6, 134, 244, 52}, pal.amberBg, pal.amber);
      std::vector<StyledTextLine> iLines;
      if (tooltip_.matched) {
        top.appendWrapped(iLines, tooltip_.rootKorean + " = " + tooltip_.rootMeaning, 224, pal.text, FontSize::Small12, false);
        std::string extra = tooltip_.particle.empty()
                                ? tooltip_.tenseNote
                                : (tooltip_.particle + " · " + tooltip_.particleMeaning);
        if (!extra.empty()) {
          top.appendWrapped(iLines, extra, 224, pal.amber, FontSize::Small12, false);
        }
      } else {
        top.appendWrapped(iLines, tooltip_.cleanToken + " (Korean phrase token)", 224, pal.textMuted, FontSize::Small12, false);
      }
      infoMaxScroll_ = top.drawScrollableLines(Rect{12, 137, 232, 46}, iLines, infoScroll_, pal);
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
    bot.drawButton(Rect{36, 4, 52, 20}, "Tiles", !writeMode_ ? pal.teal : pal.surface, pal.border, !writeMode_ ? pal.white : pal.text);
    bot.drawButton(Rect{90, 4, 52, 20}, "Write", writeMode_ ? pal.teal : pal.surface, pal.border, writeMode_ ? pal.white : pal.text);
    bot.drawButton(Rect{146, 4, 82, 20}, inspectMode_ ? "Inspect ON" : "Inspect [?]",
                   inspectMode_ ? pal.amber : pal.surface, pal.border, inspectMode_ ? pal.darkInk : pal.text);
    bot.drawButton(Rect{232, 4, 20, 20}, "♪", pal.tealBg, pal.teal, pal.teal);

    if (questions_.empty()) return;
    const SentQuestion& q = questions_[curIdx_];

    if (checked_) {
      bot.drawCard(Rect{16, 42, 224, 94}, pal.surface, pal.border);
      auto testL = bot.wrapLines(q.entry->exampleKo, 208, FontSize::Large16);
      FontSize sz = (testL.size() <= 3) ? FontSize::Large16 : FontSize::Small12;
      bot.drawTextWrapped(24, 48, 208, sz == FontSize::Large16 ? 3 : 4, q.entry->exampleKo, pal.teal, sz);
      bot.drawTextClipped(24, 114, 208, "Focus: " + ctx.progress.preferredKorean(*q.entry), pal.textMuted);
      bot.drawButton(Rect{16, 152, 224, 32},
                     curIdx_ + 1 >= static_cast<int>(questions_.size()) ? "See Results (A)" : "Continue (A)",
                     pal.teal, pal.teal, pal.white);
      return;
    }

    if (!writeMode_) {
      for (size_t i = 0; i < bank_.size() && i < 8; ++i) {
        Rect r{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(32 + (i / 2) * 28), 120, 24};
        bot.drawButton(r, bank_[i].text, pal.surface, inspectMode_ ? pal.amber : pal.border, pal.text);
      }
      bot.drawButton(Rect{6, 156, 54, 28}, "Clear", pal.surfaceAlt, pal.border, pal.text);
      bot.drawButton(Rect{64, 156, 54, 28}, "Undo", pal.surfaceAlt, pal.border, pal.text);
      bot.drawButton(Rect{122, 156, 56, 28}, "Hint", pal.amberBg, pal.amber, pal.amber);
      bot.drawButton(Rect{182, 156, 68, 28}, "Check", bank_.empty() ? pal.teal : pal.surfaceAlt,
                     pal.teal, bank_.empty() ? pal.white : pal.textMuted);
    } else {
      bot.drawText(6, 36, "Write full Korean sentence:", pal.textMuted);
      ime_.draw(bot, pal, 66, false);
    }
  }

private:
  bool writeMode_ = false;
  bool inspectMode_ = false;
  std::vector<SentQuestion> questions_;
  std::vector<SentTile> placed_;
  std::vector<SentTile> bank_;
  MorphemeResolution tooltip_{};
  int curIdx_ = 0;
  bool checked_ = false;
  bool lastCorrect_ = false;
  int promptScroll_ = 0;
  int promptMaxScroll_ = 0;
  int infoScroll_ = 0;
  int infoMaxScroll_ = 0;
  int correct_ = 0;
  int wrong_ = 0;
  int streak_ = 0;
  int bestStreak_ = 0;
  std::vector<uint16_t> missed_;
  bool showSummary_ = false;
  SessionSummary summary_{};
  HangulImeWidget ime_;

  void setWriteMode(AppContext& ctx, bool w) {
    if (w == writeMode_) return;
    writeMode_ = w;
    tooltip_.surface.clear();
    if (checked_) { nextQuestion(ctx); return; }
    syncIme();
  }

  void syncIme() {
    ime_.reset();
    if (curIdx_ < static_cast<int>(questions_.size())) {
      const auto& q = questions_[curIdx_];
      std::string joined;
      for (size_t i = 0; i < q.expectedTokens.size(); ++i) {
        if (i > 0) joined += " ";
        joined += q.expectedTokens[i];
      }
      ime_.setExpected(joined, {q.entry->exampleKo});
    }
  }

  void loadCurrentTiles() {
    checked_ = false;
    lastCorrect_ = false;
    promptScroll_ = 0;
    promptMaxScroll_ = 0;
    infoScroll_ = 0;
    infoMaxScroll_ = 0;
    tooltip_.surface.clear();
    placed_.clear();
    bank_ = curIdx_ < static_cast<int>(questions_.size()) ? questions_[curIdx_].initialBank : std::vector<SentTile>{};
    syncIme();
  }

  void placeHintTile(const SentQuestion& q) {
    size_t mismatch = placed_.size();
    for (size_t i = 0; i < placed_.size(); ++i) {
      if (i >= q.expectedTokens.size() || placed_[i].text != q.expectedTokens[i]) {
        mismatch = i;
        break;
      }
    }
    while (placed_.size() > mismatch) {
      bank_.push_back(placed_.back());
      placed_.pop_back();
    }
    if (placed_.size() < q.expectedTokens.size()) {
      const std::string& need = q.expectedTokens[placed_.size()];
      for (size_t i = 0; i < bank_.size(); ++i) {
        if (bank_[i].text == need) {
          placed_.push_back(bank_[i]);
          bank_.erase(bank_.begin() + static_cast<ptrdiff_t>(i));
          break;
        }
      }
    }
  }

  void startRound(AppContext& ctx, const std::vector<uint16_t>& onlyIndices) {
    std::vector<const VocabEntry*> allSent;
    for (const auto& e : ctx.vocab.entries()) {
      if (!e.exampleKo.empty() && !e.exampleEn.empty() && splitWhitespace(e.exampleKo).size() >= 2) {
        allSent.push_back(&e);
      }
    }
    std::vector<const VocabEntry*> pool;
    if (!onlyIndices.empty()) {
      for (uint16_t idx : onlyIndices) {
        const VocabEntry* e = ctx.vocab.findByIndex(idx);
        if (e && splitWhitespace(e->exampleKo).size() >= 2) pool.push_back(e);
      }
    } else {
      pool = ctx.progress.filterEntries(allSent, ctx.currentEpochSec());
    }
    if (pool.empty()) pool = allSent;

    auto chosen = onlyIndices.empty()
                      ? ctx.progress.selectSessionCards(pool, ctx.rng)
                      : ctx.rng.shuffled(pool);

    questions_.clear();
    int uid = 1;
    for (const VocabEntry* e : chosen) {
      std::string raw = e->exampleKo;
      std::string punct;
      while (!raw.empty() && (raw.back() == '.' || raw.back() == '?' || raw.back() == '!')) {
        punct.insert(punct.begin(), raw.back());
        raw.pop_back();
      }
      auto toks = splitWhitespace(raw);
      std::vector<SentTile> tiles;
      for (const auto& t : toks) tiles.push_back({uid++, t});
      auto shuf = ctx.rng.shuffled(tiles);
      if (shuf.size() > 1) {
        bool same = true;
        for (size_t i = 0; i < shuf.size(); ++i) if (shuf[i].text != toks[i]) same = false;
        if (same) std::rotate(shuf.begin(), shuf.begin() + 1, shuf.end());
      }
      questions_.push_back({e, std::move(toks), punct, std::move(shuf)});
    }

    curIdx_ = 0;
    correct_ = 0;
    wrong_ = 0;
    streak_ = 0;
    bestStreak_ = 0;
    missed_.clear();
    showSummary_ = false;
    loadCurrentTiles();
  }

  void recordOutcome(AppContext& ctx, const SentQuestion& q, bool ok) {
    checked_ = true;
    lastCorrect_ = ok;
    // Practice-only mode: does not alter mastery or SRS progression
    if (ok) {
      correct_++;
      streak_++;
      if (streak_ > bestStreak_) bestStreak_ = streak_;
    } else {
      wrong_++;
      streak_ = 0;
      if (std::find(missed_.begin(), missed_.end(), q.entry->index) == missed_.end()) {
        missed_.push_back(q.entry->index);
      }
    }
    if (ctx.progress.settings().autoPlayAudio) {
      ctx.audio.speakByMode(ctx.progress.preferredSpeechText(*q.entry), q.entry->exampleKo,
                            ctx.progress.settings().audioReadMode);
    }
  }

  void nextQuestion(AppContext& ctx) {
    curIdx_++;
    if (curIdx_ >= static_cast<int>(questions_.size())) {
      ctx.persistIfDirty();
      summary_ = SessionSummary{"Sentence Organizer", static_cast<int>(questions_.size()),
                                correct_, wrong_, bestStreak_, missed_};
      showSummary_ = true;
      return;
    }
    loadCurrentTiles();
  }
};

} // namespace

std::unique_ptr<Scene> createSentencesScene() {
  return std::make_unique<SentencesScene>();
}

} // namespace hangu

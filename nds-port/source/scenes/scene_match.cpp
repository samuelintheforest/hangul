#include "scenes/all_scenes.hpp"
#include <algorithm>

namespace hangu {

namespace {

enum class MatchDir : uint8_t { KrEn = 0, EnKr = 1, Mixed = 2 };

struct MatchQ {
  const VocabEntry* target = nullptr;
  bool krToEn = true;
  std::vector<const VocabEntry*> options;
};

class MatchScene final : public Scene {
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
    const MatchQ& q = questions_[curIdx_];

    // Quick keyboard shortcuts: SELECT = Back, X = Audio, A = Continue when answered
    if (in.keysDown & (1u << 2)) { ctx.navigateTo(SceneId::Dashboard); return; }
    if (in.keysDown & (1u << 10)) { speakCurrent(ctx, q, answered_); }
    if (answered_ && (in.keysDown & (1u << 0))) { nextQuestion(ctx); return; }

    if (in.touchDown) {
      int x = in.touchX, y = in.touchY;
      // Top control strip on bottom screen (y=4..24)
      if (Rect{4, 4, 28, 20}.contains(x, y)) { ctx.navigateTo(SceneId::Dashboard); return; }
      if (Rect{36, 4, 38, 20}.contains(x, y)) { setDirection(ctx, MatchDir::KrEn); return; }
      if (Rect{76, 4, 38, 20}.contains(x, y)) { setDirection(ctx, MatchDir::EnKr); return; }
      if (Rect{116, 4, 34, 20}.contains(x, y)) { setDirection(ctx, MatchDir::Mixed); return; }
      if (Rect{154, 4, 44, 20}.contains(x, y)) { setWriteMode(ctx, false); return; }
      if (Rect{200, 4, 30, 20}.contains(x, y)) { setWriteMode(ctx, true); return; }
      if (Rect{232, 4, 20, 20}.contains(x, y)) { speakCurrent(ctx, q, answered_); return; }

      if (answered_) {
        if (Rect{16, 152, 224, 32}.contains(x, y)) {
          nextQuestion(ctx);
          return;
        }
      } else if (!writeMode_) {
        for (size_t i = 0; i < q.options.size() && i < 4; ++i) {
          Rect r{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(36 + (i / 2) * 54), 120, 48};
          if (r.contains(x, y)) {
            selectedIdx_ = static_cast<int>(i);
            recordOutcome(ctx, q, q.options[i]->index == q.target->index);
            return;
          }
        }
        // Hint button
        if (Rect{6, 154, 80, 26}.contains(x, y)) {
          showHint_ = !showHint_;
          return;
        }
      }
    }

    if (writeMode_ && !answered_) {
      auto res = ime_.update(in, 66, false);
      if (res.submitted) {
        recordOutcome(ctx, q, res.correct);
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
    top.drawStudyHeader("Quick Match & Write", curIdx_, static_cast<int>(questions_.size()), correct_, streak_, pal);
    if (questions_.empty()) return;

    const MatchQ& q = questions_[curIdx_];
    const auto& s = ctx.progress.settings();
    WordProgress wp = ctx.progress.getWordProgress(q.target->idHash);

    // Category + Mastery badge
    top.drawText(8, 25, q.target->category + " · " + getStatusLabel(wp.status), pal.textMuted, FontSize::Small12);

    // Prompt Card
    Rect card{6, 40, 244, 72};
    top.drawCard(card, pal.surface, pal.border);

    bool showKoreanFront = (!writeMode_ && q.krToEn);
    if (showKoreanFront) {
      std::string mainKo = ctx.progress.preferredKorean(*q.target);
      top.drawTextCentered(Rect{10, 46, 236, 24}, mainKo, pal.text, FontSize::Large16);
      if (s.showRomanization && !q.target->romanization.empty()) {
        top.drawTextCentered(Rect{10, 72, 236, 14}, "[" + q.target->romanization + "]", pal.textMuted);
      }
      if (!q.target->presentPolite.empty() && !q.target->pastPolite.empty()) {
        std::string sub = (s.verbDisplayForm == VerbDisplayForm::Basic)
                              ? ("Pres: " + q.target->presentPolite)
                              : ("Basic: " + q.target->korean);
        top.drawTextCentered(Rect{10, 88, 236, 16}, sub, pal.teal);
      }
    } else {
      top.drawTextWrapped(14, 52, 228, 3, q.target->english, pal.text, FontSize::Large16);
    }

    // Hint or Feedback card
    if (answered_) {
      Rect fb{6, 118, 244, 68};
      top.drawCard(fb, lastCorrect_ ? pal.emeraldBg : pal.redBg, lastCorrect_ ? pal.emerald : pal.red);
      std::string head = lastCorrect_ ? "Correct!" : ("Answer: " + ctx.progress.preferredKorean(*q.target));
      top.drawText(12, 122, head, lastCorrect_ ? pal.emerald : pal.red, FontSize::Small12);
      if (!q.target->exampleKo.empty()) {
        top.drawTextWrapped(12, 138, 232, 2, q.target->exampleKo, pal.text, FontSize::Small12);
        top.drawTextWrapped(12, 166, 232, 1, q.target->exampleEn, pal.textMuted, FontSize::Small12);
      }
    } else if (showHint_) {
      Rect hb{6, 118, 244, 28};
      top.drawCard(hb, pal.amberBg, pal.amber);
      std::string hint = showKoreanFront
                             ? ("Starts with: " + q.target->english.substr(0, 1))
                             : ("Rom: [" + q.target->romanization + "]");
      top.drawText(12, 125, hint, pal.amber);
    }
  }

  void renderBottom(AppContext& ctx, Canvas2D& bot) override {
    auto pal = ctx.palette();
    if (showSummary_) {
      // Drawn via updateAndDrawSessionSummaryBottom? Draw cleanly here too
      InputState dummy{};
      updateAndDrawSessionSummaryBottom(bot, summary_, dummy, true, pal);
      return;
    }

    bot.clear(pal.canvas);
    bot.drawButton(Rect{4, 4, 28, 20}, "←", pal.surface, pal.border, pal.text);
    bot.drawButton(Rect{36, 4, 38, 20}, "K→E", dir_ == MatchDir::KrEn ? pal.teal : pal.surface, pal.border, dir_ == MatchDir::KrEn ? pal.white : pal.text);
    bot.drawButton(Rect{76, 4, 38, 20}, "E→K", dir_ == MatchDir::EnKr ? pal.teal : pal.surface, pal.border, dir_ == MatchDir::EnKr ? pal.white : pal.text);
    bot.drawButton(Rect{116, 4, 34, 20}, "Mix", dir_ == MatchDir::Mixed ? pal.teal : pal.surface, pal.border, dir_ == MatchDir::Mixed ? pal.white : pal.text);
    bot.drawButton(Rect{154, 4, 44, 20}, "4-Opt", !writeMode_ ? pal.amber : pal.surface, pal.border, !writeMode_ ? pal.darkInk : pal.text);
    bot.drawButton(Rect{200, 4, 30, 20}, "Wrt", writeMode_ ? pal.amber : pal.surface, pal.border, writeMode_ ? pal.darkInk : pal.text);
    bot.drawButton(Rect{232, 4, 20, 20}, "♪", pal.tealBg, pal.teal, pal.teal);

    if (questions_.empty()) return;
    const MatchQ& q = questions_[curIdx_];

    if (answered_) {
      bot.drawCard(Rect{16, 42, 224, 90}, pal.surface, pal.border);
      bot.drawTextCentered(Rect{16, 52, 224, 20}, ctx.progress.preferredKorean(*q.target), pal.teal, FontSize::Large16);
      bot.drawTextCentered(Rect{16, 78, 224, 18}, q.target->english, pal.text, FontSize::Small12);
      if (!q.target->presentPolite.empty()) {
        bot.drawTextCentered(Rect{16, 102, 224, 16},
                             q.target->presentPolite + " / " + q.target->pastPolite, pal.textMuted);
      }
      bot.drawButton(Rect{16, 152, 224, 32},
                     curIdx_ + 1 >= static_cast<int>(questions_.size()) ? "See Results (A)" : "Continue (A)",
                     pal.teal, pal.teal, pal.white);
      return;
    }

    if (!writeMode_) {
      for (size_t i = 0; i < q.options.size() && i < 4; ++i) {
        Rect r{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(36 + (i / 2) * 54), 120, 48};
        bot.drawCard(r, pal.surface, pal.border);
        std::string txt = q.krToEn ? q.options[i]->english : ctx.progress.preferredKorean(*q.options[i]);
        bot.drawTextWrapped(r.x + 6, r.y + 8, r.w - 12, 3, txt, pal.text,
                            q.krToEn ? FontSize::Small12 : FontSize::Large16);
      }
      bot.drawButton(Rect{6, 154, 80, 26}, "Hint", pal.amberBg, pal.amber, pal.amber);
    } else {
      bot.drawText(6, 36, "Write Korean (dict or polite):", pal.textMuted);
      ime_.draw(bot, pal, 66, false);
    }
  }

private:
  MatchDir dir_ = MatchDir::KrEn;
  bool writeMode_ = false;
  std::vector<MatchQ> questions_;
  int curIdx_ = 0;
  int selectedIdx_ = -1;
  bool answered_ = false;
  bool lastCorrect_ = false;
  bool showHint_ = false;
  int correct_ = 0;
  int wrong_ = 0;
  int streak_ = 0;
  int bestStreak_ = 0;
  std::vector<uint16_t> missed_;
  bool showSummary_ = false;
  SessionSummary summary_{};
  HangulImeWidget ime_;

  MatchQ buildQuestion(AppContext& ctx, const VocabEntry* target, int idx, MatchDir d) {
    bool krToEn = (d == MatchDir::Mixed) ? ((idx % 2) == 0) : (d == MatchDir::KrEn);
    auto dist = pickSmartDistractors(
        *target, ctx.vocab.entries(), 3,
        [&](const VocabEntry& e) { return krToEn ? e.english : ctx.progress.preferredKorean(e); },
        ctx.rng);
    std::vector<const VocabEntry*> opts = {target};
    opts.insert(opts.end(), dist.begin(), dist.end());
    return MatchQ{target, krToEn, ctx.rng.shuffled(opts)};
  }

  void syncImeForCurrent(AppContext& ctx) {
    ime_.reset();
    if (curIdx_ < static_cast<int>(questions_.size())) {
      const VocabEntry* t = questions_[curIdx_].target;
      std::vector<std::string> vars = {t->korean, t->baseKorean, t->presentPolite, t->pastPolite};
      ime_.setExpected(ctx.progress.preferredSpeechText(*t), vars);
    }
  }

  void setDirection(AppContext& ctx, MatchDir d) {
    if (d == dir_) return;
    dir_ = d;
    // Preserve exact card deck order and currentIndex!
    int startFrom = answered_ ? (curIdx_ + 1) : curIdx_;
    for (int i = startFrom; i < static_cast<int>(questions_.size()); ++i) {
      questions_[i] = buildQuestion(ctx, questions_[i].target, i, dir_);
    }
    if (!answered_) showHint_ = false;
  }

  void setWriteMode(AppContext& ctx, bool w) {
    if (w == writeMode_) return;
    writeMode_ = w;
    if (answered_) {
      nextQuestion(ctx);
      return;
    }
    showHint_ = false;
    syncImeForCurrent(ctx);
  }

  void startRound(AppContext& ctx, const std::vector<uint16_t>& onlyIndices) {
    std::vector<const VocabEntry*> pool;
    if (!onlyIndices.empty()) {
      for (uint16_t idx : onlyIndices) {
        if (const VocabEntry* e = ctx.vocab.findByIndex(idx)) pool.push_back(e);
      }
    } else {
      pool = ctx.progress.filterEntries(ctx.vocab.entries());
      if (pool.empty()) {
        for (const auto& e : ctx.vocab.entries()) pool.push_back(&e);
      }
    }

    auto chosen = onlyIndices.empty()
                      ? ctx.progress.selectSessionCards(pool, ctx.rng)
                      : ctx.rng.shuffled(pool);

    questions_.clear();
    for (size_t i = 0; i < chosen.size(); ++i) {
      questions_.push_back(buildQuestion(ctx, chosen[i], static_cast<int>(i), dir_));
    }

    curIdx_ = 0;
    selectedIdx_ = -1;
    answered_ = false;
    showHint_ = false;
    correct_ = 0;
    wrong_ = 0;
    streak_ = 0;
    bestStreak_ = 0;
    missed_.clear();
    showSummary_ = false;
    syncImeForCurrent(ctx);

    if (ctx.progress.settings().autoPlayAudio && !questions_.empty() && !writeMode_ && questions_[0].krToEn) {
      speakCurrent(ctx, questions_[0], false);
    }
  }

  void recordOutcome(AppContext& ctx, const MatchQ& q, bool ok) {
    answered_ = true;
    lastCorrect_ = ok;
    ctx.progress.recordResult(q.target->idHash, ok);
    if (ok) {
      correct_++;
      streak_++;
      if (streak_ > bestStreak_) bestStreak_ = streak_;
    } else {
      wrong_++;
      streak_ = 0;
      if (std::find(missed_.begin(), missed_.end(), q.target->index) == missed_.end()) {
        missed_.push_back(q.target->index);
      }
    }
    if (ctx.progress.settings().autoPlayAudio) {
      speakCurrent(ctx, q, true);
    }
  }

  void nextQuestion(AppContext& ctx) {
    curIdx_++;
    if (curIdx_ >= static_cast<int>(questions_.size())) {
      ctx.persistIfDirty();
      summary_ = SessionSummary{"Quick Match & Write", static_cast<int>(questions_.size()),
                                correct_, wrong_, bestStreak_, missed_};
      showSummary_ = true;
      return;
    }
    selectedIdx_ = -1;
    answered_ = false;
    showHint_ = false;
    syncImeForCurrent(ctx);
    if (ctx.progress.settings().autoPlayAudio && !writeMode_ && questions_[curIdx_].krToEn) {
      speakCurrent(ctx, questions_[curIdx_], false);
    }
  }

  void speakCurrent(AppContext& ctx, const MatchQ& q, bool includeSentence) {
    std::string word = ctx.progress.preferredSpeechText(*q.target);
    if (!includeSentence) {
      if (q.krToEn) ctx.audio.speak(word);
      return;
    }
    ctx.audio.speakByMode(word, q.target->exampleKo, ctx.progress.settings().audioReadMode);
  }
};

} // namespace

std::unique_ptr<Scene> createMatchScene() {
  return std::make_unique<MatchScene>();
}

} // namespace hangu

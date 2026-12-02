#include "scenes/all_scenes.hpp"
#include <algorithm>

namespace hangu {

namespace {

enum class ConjDir : uint8_t { DictPres = 0, DictPast = 1, Flip = 2 };

struct ConjQ {
  const VocabEntry* entry = nullptr;
  ConjugationAnalysis analysis{};
  std::string promptForm;
  std::string arrowLabel;
  std::string expected;
  std::vector<std::string> options;
};

class ConjugationScene final : public Scene {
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
    const ConjQ& q = questions_[curIdx_];

    if (in.keysDown & (1u << 2)) { ctx.navigateTo(SceneId::Dashboard); return; }
    if (in.keysDown & (1u << 10)) {
      if (answered_) ctx.audio.speakByMode(q.expected, q.entry->exampleKo, ctx.progress.settings().audioReadMode);
      else ctx.audio.speak(q.promptForm);
    }
    if (in.keysDown & (1u << 6)) { if (infoScroll_ > 0) infoScroll_--; }
    if (in.keysDown & (1u << 7)) { if (infoScroll_ < infoMaxScroll_) infoScroll_++; }
    if (answered_ && (in.keysDown & (1u << 0))) { nextQuestion(ctx); return; }

    if (in.touchDown) {
      int x = in.touchX, y = in.touchY;
      if (Rect{4, 4, 28, 20}.contains(x, y)) { ctx.navigateTo(SceneId::Dashboard); return; }
      if (Rect{36, 4, 38, 20}.contains(x, y)) { setDirection(ctx, ConjDir::DictPres); return; }
      if (Rect{76, 4, 38, 20}.contains(x, y)) { setDirection(ctx, ConjDir::DictPast); return; }
      if (Rect{116, 4, 34, 20}.contains(x, y)) { setDirection(ctx, ConjDir::Flip); return; }
      if (Rect{154, 4, 44, 20}.contains(x, y)) { setWriteMode(ctx, false); return; }
      if (Rect{200, 4, 30, 20}.contains(x, y)) { setWriteMode(ctx, true); return; }
      if (Rect{232, 4, 20, 20}.contains(x, y)) {
        if (answered_) ctx.audio.speakByMode(q.expected, q.entry->exampleKo, ctx.progress.settings().audioReadMode);
        else ctx.audio.speak(q.promptForm);
        return;
      }

      if (answered_) {
        if (Rect{16, 152, 224, 32}.contains(x, y)) { nextQuestion(ctx); return; }
      } else if (!writeMode_) {
        for (size_t i = 0; i < q.options.size() && i < 4; ++i) {
          Rect r{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(36 + (i / 2) * 54), 120, 48};
          if (r.contains(x, y)) {
            recordOutcome(ctx, q, q.options[i] == q.expected);
            return;
          }
        }
        if (Rect{6, 154, 94, 26}.contains(x, y)) {
          showHint_ = !showHint_;
          return;
        }
      }
    }

    if (writeMode_ && !answered_) {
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
    top.drawStudyHeader("Conjugation Forge", curIdx_, static_cast<int>(questions_.size()), correct_, streak_, pal);
    if (questions_.empty()) return;
    const ConjQ& q = questions_[curIdx_];

    top.drawText(8, 25, q.arrowLabel, pal.teal, FontSize::Small12);
    if (showHint_ || answered_) {
      int rw = ctx.font.measureWidth(q.analysis.ruleBadge, FontSize::Small12);
      top.drawText(kScreenW - rw - 8, 25, q.analysis.ruleBadge, pal.amber, FontSize::Small12);
    }

    top.drawCard(Rect{6, 40, 244, 68}, pal.surface, pal.border);
    top.drawTextCentered(Rect{10, 44, 236, 24}, q.promptForm, pal.text, FontSize::Large16);
    top.drawTextCentered(Rect{10, 70, 236, 32}, "\"" + q.entry->english + "\"", pal.textMuted, FontSize::Small12);

    infoMaxScroll_ = 0;
    if (answered_) {
      top.drawCard(Rect{6, 114, 244, 72}, lastCorrect_ ? pal.emeraldBg : pal.redBg,
                   lastCorrect_ ? pal.emerald : pal.red);
      top.drawTextClipped(12, 117, 232, lastCorrect_ ? "Correct!" : ("Expected: " + q.expected),
                          lastCorrect_ ? pal.emerald : pal.red);
      std::vector<StyledTextLine> lines;
      top.appendWrapped(lines, q.analysis.explanation, 224, pal.text, FontSize::Small12, false);
      top.appendWrapped(lines,
                        q.analysis.dictionaryForm + " → " + q.analysis.presentPolite + " → " + q.analysis.pastPolite,
                        224, pal.textMuted, FontSize::Small12, false);
      infoMaxScroll_ = top.drawScrollableLines(Rect{12, 132, 232, 50}, lines, infoScroll_, pal);
    } else if (showHint_) {
      top.drawCard(Rect{6, 114, 244, 52}, pal.amberBg, pal.amber);
      infoMaxScroll_ = top.drawScrollableText(Rect{12, 118, 232, 44}, q.analysis.explanation,
                                              pal.amber, FontSize::Small12, infoScroll_, pal);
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
    bot.drawButton(Rect{36, 4, 38, 20}, "→Prs", dir_ == ConjDir::DictPres ? pal.teal : pal.surface, pal.border, dir_ == ConjDir::DictPres ? pal.white : pal.text);
    bot.drawButton(Rect{76, 4, 38, 20}, "→Pst", dir_ == ConjDir::DictPast ? pal.teal : pal.surface, pal.border, dir_ == ConjDir::DictPast ? pal.white : pal.text);
    bot.drawButton(Rect{116, 4, 34, 20}, "P↔P", dir_ == ConjDir::Flip ? pal.teal : pal.surface, pal.border, dir_ == ConjDir::Flip ? pal.white : pal.text);
    bot.drawButton(Rect{154, 4, 44, 20}, "4-Opt", !writeMode_ ? pal.amber : pal.surface, pal.border, !writeMode_ ? pal.darkInk : pal.text);
    bot.drawButton(Rect{200, 4, 30, 20}, "Wrt", writeMode_ ? pal.amber : pal.surface, pal.border, writeMode_ ? pal.darkInk : pal.text);
    bot.drawButton(Rect{232, 4, 20, 20}, "♪", pal.tealBg, pal.teal, pal.teal);

    if (questions_.empty()) return;
    const ConjQ& q = questions_[curIdx_];

    if (answered_) {
      bot.drawCard(Rect{16, 42, 224, 90}, pal.surface, pal.border);
      bot.drawTextCentered(Rect{16, 56, 224, 24}, q.expected, pal.teal, FontSize::Large16);
      bot.drawTextCentered(Rect{16, 86, 224, 18}, q.analysis.ruleBadge, pal.amber);
      bot.drawButton(Rect{16, 152, 224, 32},
                     curIdx_ + 1 >= static_cast<int>(questions_.size()) ? "See Results (A)" : "Continue (A)",
                     pal.teal, pal.teal, pal.white);
      return;
    }

    if (!writeMode_) {
      for (size_t i = 0; i < q.options.size() && i < 4; ++i) {
        Rect r{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(36 + (i / 2) * 54), 120, 48};
        bot.drawButton(r, q.options[i], pal.surface, pal.border, pal.text, FontSize::Large16);
      }
      bot.drawButton(Rect{6, 154, 94, 26}, "Rule Hint", pal.amberBg, pal.amber, pal.amber);
    } else {
      bot.drawText(6, 36, "Write conjugated Korean:", pal.textMuted);
      ime_.draw(bot, pal, 66, false);
    }
  }

private:
  ConjDir dir_ = ConjDir::DictPres;
  bool writeMode_ = false;
  std::vector<ConjQ> questions_;
  int curIdx_ = 0;
  bool answered_ = false;
  bool lastCorrect_ = false;
  bool showHint_ = false;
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

  ConjQ buildQuestion(AppContext& ctx, const VocabEntry* e, int idx, ConjDir d,
                      const std::vector<const VocabEntry*>& allConj) {
    ConjQ q;
    q.entry = e;
    q.analysis = analyzeConjugation(*e);
    bool targetPast = false;

    if (d == ConjDir::DictPres) {
      q.promptForm = e->baseKorean.empty() ? e->korean : e->baseKorean;
      q.arrowLabel = "Dict → Present Polite";
      q.expected = e->presentPolite;
    } else if (d == ConjDir::DictPast) {
      q.promptForm = e->baseKorean.empty() ? e->korean : e->baseKorean;
      q.arrowLabel = "Dict → Past Polite";
      q.expected = e->pastPolite;
      targetPast = true;
    } else {
      if ((idx % 2) == 0) {
        q.promptForm = e->presentPolite;
        q.arrowLabel = "Present → Past Polite";
        q.expected = e->pastPolite;
        targetPast = true;
      } else {
        q.promptForm = e->pastPolite;
        q.arrowLabel = "Past → Present Polite";
        q.expected = e->presentPolite;
      }
    }

    auto dist = generateConjugationDistractors(*e, targetPast, allConj, ctx.rng);
    q.options = {q.expected};
    q.options.insert(q.options.end(), dist.begin(), dist.end());
    q.options = ctx.rng.shuffled(q.options);
    return q;
  }

  void syncIme() {
    ime_.reset();
    if (curIdx_ < static_cast<int>(questions_.size())) {
      ime_.setExpected(questions_[curIdx_].expected);
    }
  }

  void setDirection(AppContext& ctx, ConjDir d) {
    if (d == dir_) return;
    dir_ = d;
    auto allConj = ctx.vocab.conjugatableEntries();
    int startFrom = answered_ ? (curIdx_ + 1) : curIdx_;
    for (int i = startFrom; i < static_cast<int>(questions_.size()); ++i) {
      questions_[i] = buildQuestion(ctx, questions_[i].entry, i, dir_, allConj);
    }
    if (!answered_) { showHint_ = false; syncIme(); }
  }

  void setWriteMode(AppContext& ctx, bool w) {
    if (w == writeMode_) return;
    writeMode_ = w;
    if (answered_) { nextQuestion(ctx); return; }
    showHint_ = false;
    syncIme();
  }

  void startRound(AppContext& ctx, const std::vector<uint16_t>& onlyIndices) {
    auto allConj = ctx.vocab.conjugatableEntries();
    std::vector<const VocabEntry*> pool;
    if (!onlyIndices.empty()) {
      for (uint16_t idx : onlyIndices) {
        const VocabEntry* e = ctx.vocab.findByIndex(idx);
        if (e && !e->presentPolite.empty() && !e->pastPolite.empty()) pool.push_back(e);
      }
    } else {
      pool = ctx.progress.filterEntries(allConj, ctx.currentEpochSec());
    }
    if (pool.empty()) pool = allConj;

    auto chosen = onlyIndices.empty()
                      ? ctx.progress.selectSessionCards(pool, ctx.rng)
                      : ctx.rng.shuffled(pool);

    questions_.clear();
    for (size_t i = 0; i < chosen.size(); ++i) {
      questions_.push_back(buildQuestion(ctx, chosen[i], static_cast<int>(i), dir_, allConj));
    }

    curIdx_ = 0;
    answered_ = false;
    showHint_ = false;
    correct_ = 0;
    wrong_ = 0;
    streak_ = 0;
    bestStreak_ = 0;
    missed_.clear();
    showSummary_ = false;
    syncIme();
  }

  void recordOutcome(AppContext& ctx, const ConjQ& q, bool ok) {
    answered_ = true;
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
      ctx.audio.speakByMode(q.expected, q.entry->exampleKo, ctx.progress.settings().audioReadMode);
    }
  }

  void nextQuestion(AppContext& ctx) {
    curIdx_++;
    if (curIdx_ >= static_cast<int>(questions_.size())) {
      ctx.persistIfDirty();
      summary_ = SessionSummary{"Conjugation Forge", static_cast<int>(questions_.size()),
                                correct_, wrong_, bestStreak_, missed_};
      showSummary_ = true;
      return;
    }
    answered_ = false;
    showHint_ = false;
    infoScroll_ = 0;
    infoMaxScroll_ = 0;
    syncIme();
  }
};

} // namespace

std::unique_ptr<Scene> createConjugationScene() {
  return std::make_unique<ConjugationScene>();
}

} // namespace hangu

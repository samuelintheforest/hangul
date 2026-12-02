#include "scenes/all_scenes.hpp"
#include <algorithm>
#include <cstdio>
#include <ctime>
#include <unordered_set>

namespace hangu {

namespace {

struct LearnCard {
  uint32_t uid = 0;
  const VocabEntry* target = nullptr;
  PromptType promptType = PromptType::Pick;
  uint8_t stateAtBuild = 0;
  bool blindRecall = false;
  std::vector<const VocabEntry*> options;
};

struct BatchTracker {
  const VocabEntry* entry = nullptr;
  uint8_t initialState = 0;
  uint8_t currentState = 0;
  bool advanced = false;
  bool pausedAsLeech = false;
};

const char* shortStateName(uint8_t st) {
  switch (st) {
    case 0: return "New";
    case 1: return "Fam";
    case 2: return "Knw";
    default: return "Lrn";
  }
}

std::string stripParens(const std::string& s) {
  std::string out;
  bool inParen = false;
  for (char c : s) {
    if (c == '(') inParen = true;
    else if (c == ')') inParen = false;
    else if (!inParen) out.push_back(c);
  }
  return normalizeKoreanAnswer(out);
}

class MatchScene final : public Scene {
public:
  void onEnter(AppContext& ctx) override {
    ctx.use3DOnTop = false;
    startNewSession(ctx, {});
  }

  void onExit(AppContext& ctx) override {
    ctx.persistIfDirty();
  }

  void update(AppContext& ctx, const InputState& in) override {
    if (showSummary_) {
      int act = updateAndDrawSessionSummaryBottom(*ctx.botCanvas, summary_, in, true, ctx.palette());
      if (act == 1) startNewSession(ctx, {});
      else if (act == 2) startNewSession(ctx, summary_.missedIndices);
      else if (act == 3) ctx.navigateTo(SceneId::Dashboard);
      return;
    }

    // SELECT = Back to Dashboard
    if (in.keysDown & (1u << 2)) {
      ctx.persistIfDirty();
      ctx.navigateTo(SceneId::Dashboard);
      return;
    }

    if (showRoundComplete_) {
      if (in.keysDown & (1u << 0)) { // A = Next micro-round
        startNextMicroRound(ctx);
        return;
      }
      if (in.keysDown & (1u << 1)) { // B = Finish session
        finishSession(ctx);
        return;
      }
      if (in.touchDown) {
        if (Rect{16, 62, 224, 42}.contains(in.touchX, in.touchY)) {
          startNextMicroRound(ctx);
          return;
        }
        if (Rect{16, 114, 224, 34}.contains(in.touchX, in.touchY)) {
          finishSession(ctx);
          return;
        }
        if (Rect{4, 4, 28, 20}.contains(in.touchX, in.touchY)) {
          ctx.persistIfDirty();
          ctx.navigateTo(SceneId::Dashboard);
          return;
        }
      }
      return;
    }

    if (queue_.empty()) return;
    const LearnCard& card = queue_[curIdx_];

    if (!answered_) {
      questionFrames_++;
    }

    // X = Audio, A = Continue when answered (if copy gate satisfied), D-Pad Up/Down = Scroll overflow text
    if (in.keysDown & (1u << 10)) {
      speakCurrent(ctx, card, answered_);
    }
    if (in.keysDown & (1u << 6)) { // D-Pad Up
      if (answered_ && feedbackMaxScroll_ > 0 && feedbackScroll_ > 0) feedbackScroll_--;
      else if (promptScroll_ > 0) promptScroll_--;
    }
    if (in.keysDown & (1u << 7)) { // D-Pad Down
      if (answered_ && feedbackMaxScroll_ > 0 && feedbackScroll_ < feedbackMaxScroll_) feedbackScroll_++;
      else if (promptScroll_ < promptMaxScroll_) promptScroll_++;
    }
    if (answered_ && !needsCopyToContinue_ && (in.keysDown & (1u << 0))) {
      nextCard(ctx);
      return;
    }

    if (in.touchDown) {
      int x = in.touchX, y = in.touchY;
      // Top control bar
      if (Rect{4, 4, 28, 20}.contains(x, y)) {
        ctx.persistIfDirty();
        ctx.navigateTo(SceneId::Dashboard);
        return;
      }
      if (Rect{232, 4, 20, 20}.contains(x, y)) {
        speakCurrent(ctx, card, answered_);
        return;
      }

      if (answered_) {
        if (needsCopyToContinue_) {
          // Override: I was right button
          if (Rect{156, 28, 96, 22}.contains(x, y)) {
            overrideWriteAsCorrect(ctx);
            return;
          }
        } else {
          if (card.promptType == PromptType::Write && !lastCorrect_ && !overriddenCorrect_ &&
              Rect{16, 122, 110, 22}.contains(x, y)) {
            overrideWriteAsCorrect(ctx);
            return;
          }
          if (Rect{16, 152, 224, 32}.contains(x, y)) {
            nextCard(ctx);
            return;
          }
        }
      } else if (card.promptType == PromptType::Pick) {
        for (size_t i = 0; i < card.options.size() && i < 4; ++i) {
          Rect r{static_cast<int16_t>(6 + (i % 2) * 124),
                 static_cast<int16_t>(36 + (i / 2) * 54), 120, 48};
          if (r.contains(x, y)) {
            selectedIdx_ = static_cast<int>(i);
            bool ok = (card.options[i]->index == card.target->index);
            uint32_t confused = ok ? 0u : card.options[i]->idHash;
            applyOutcome(ctx, card, ok, false, confused);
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

    if (answered_ && needsCopyToContinue_) {
      auto res = copyIme_.update(in, 56, false, false, false);
      if (res.submitted) {
        if (res.correct) {
          // Strictly visual/motor encoding — awards NO mastery points!
          needsCopyToContinue_ = false;
          copyError_ = false;
        } else {
          copyError_ = true;
        }
      }
      return;
    }

    if (!answered_ && card.promptType == PromptType::Write) {
      WordProgress wp = ctx.progress.getWordProgress(card.target->idHash);
      bool allowHint = (!card.blindRecall || wp.isLeech != 0);
      auto res = ime_.update(in, 66, false, allowHint, true);
      if (res.submitted) {
        applyOutcome(ctx, card, res.correct, res.typoWarning, 0u);
        if (!res.correct) {
          needsCopyToContinue_ = true;
          copyError_ = false;
          syncCopyIme(ctx, card.target);
        }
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

    if (showRoundComplete_) {
      top.fillRect(0, 0, kScreenW, 22, pal.surface);
      top.drawHLine(0, 21, kScreenW, pal.border);
      char hdr[48];
      std::snprintf(hdr, sizeof(hdr), "Micro-Round %d Complete!", roundNumber_);
      top.drawText(8, 5, hdr, pal.teal, FontSize::Small12);
      std::snprintf(hdr, sizeof(hdr), "%d/%d Adv", roundAdvancedCount(), static_cast<int>(trackers_.size()));
      top.drawText(190, 5, hdr, pal.emerald, FontSize::Small12);

      int y = 28;
      for (size_t i = 0; i < trackers_.size() && i < 7; ++i) {
        const auto& tr = trackers_[i];
        WordProgress wp = ctx.progress.getWordProgress(tr.entry->idHash);
        top.drawCard(Rect{6, static_cast<int16_t>(y), 244, 21}, pal.surface, pal.border);
        top.drawTextClipped(10, y + 4, 78, ctx.progress.preferredKorean(*tr.entry), pal.text, FontSize::Small12);
        top.drawTextClipped(92, y + 4, 90, tr.entry->english, pal.textMuted, FontSize::Small12);
        char stBuf[32];
        if (tr.pausedAsLeech) {
          std::snprintf(stBuf, sizeof(stBuf), "Leech!");
          top.drawText(196, y + 4, stBuf, pal.red, FontSize::Small12);
        } else {
          std::snprintf(stBuf, sizeof(stBuf), "%s→%s", shortStateName(tr.initialState),
                        shortStateName(wp.masteryState));
          top.drawText(186, y + 4, stBuf, wp.masteryState >= 3 ? pal.emerald : pal.teal, FontSize::Small12);
        }
        y += 23;
      }
      return;
    }

    char titleBuf[32];
    std::snprintf(titleBuf, sizeof(titleBuf), "Learn R%d", roundNumber_);
    top.drawStudyHeader(titleBuf, curIdx_, static_cast<int>(queue_.size()), correct_, streak_, pal);
    if (queue_.empty()) return;

    const LearnCard& card = queue_[curIdx_];
    const auto& s = ctx.progress.settings();
    WordProgress wp = ctx.progress.getWordProgress(card.target->idHash);

    // Sub-header: Category · Mastery State + 4-step gate pips
    std::string meta = card.target->category + " · " + getMasteryStateLabel(wp);
    if (wp.isLeech) meta += " [!]";
    top.drawTextClipped(8, 25, 184, meta, wp.isLeech ? pal.red : pal.textMuted, FontSize::Small12);

    for (int step = 0; step < 4; ++step) {
      bool filled = (wp.masteryState >= step && (step > 0 || wp.seenCount > 0));
      uint16_t col = filled ? (step == 3 ? pal.emerald : pal.teal) : pal.surfaceAlt;
      top.fillRect(198 + step * 13, 28, 10, 6, col);
    }

    // Prompt Card
    Rect pcard{6, 40, 244, 72};
    top.drawCard(pcard, pal.surface, pal.border);

    if (card.promptType == PromptType::Pick) {
      std::string mainKo = ctx.progress.preferredKorean(*card.target);
      std::vector<StyledTextLine> pLines;
      FontSize koSz = (ctx.font.measureWidth(mainKo, FontSize::Large16) <= 226)
                          ? FontSize::Large16
                          : FontSize::Small12;
      top.appendWrapped(pLines, mainKo, 228, pal.text, koSz, true);
      if (s.showRomanization && !card.target->romanization.empty()) {
        top.appendWrapped(pLines, "[" + card.target->romanization + "]", 228, pal.textMuted, FontSize::Small12, true);
      }
      if (wp.isLeech && !answered_) {
        std::string clue = "Clue: starts '" + card.target->english.substr(0, 1) + "'";
        top.appendWrapped(pLines, clue, 228, pal.amber, FontSize::Small12, true);
      } else if (!card.target->presentPolite.empty() && !card.target->pastPolite.empty()) {
        std::string sub = (s.verbDisplayForm == VerbDisplayForm::Basic)
                              ? ("Pres: " + card.target->presentPolite)
                              : ("Basic: " + card.target->korean);
        top.appendWrapped(pLines, sub, 228, pal.teal, FontSize::Small12, true);
      }
      promptMaxScroll_ = top.drawScrollableLines(Rect{10, 45, 236, 62}, pLines, promptScroll_, pal);
    } else {
      const char* modeLbl = card.stateAtBuild == 3
                                ? "SRS REVIEW (Write Korean)"
                                : (card.blindRecall ? "BLIND RECALL (No Hints)" : "WRITE KOREAN");
      top.drawTextClipped(12, 43, 230, modeLbl, card.stateAtBuild == 3 ? pal.emerald : pal.amber, FontSize::Small12);
      std::vector<StyledTextLine> pLines;
      auto testL = top.wrapLines(card.target->english, 228, FontSize::Large16);
      bool useLarge = (testL.size() <= 2) && !(wp.isLeech && !answered_);
      top.appendWrapped(pLines, card.target->english, 226, pal.text,
                        useLarge ? FontSize::Large16 : FontSize::Small12, false);
      if (wp.isLeech && !answered_) {
        top.appendWrapped(pLines, "Clue: [" + card.target->romanization + "]", 226, pal.amber, FontSize::Small12, false);
      }
      promptMaxScroll_ = top.drawScrollableLines(Rect{12, 57, 234, 52}, pLines, promptScroll_, pal);
    }

    // Feedback or Hint Area
    feedbackMaxScroll_ = 0;
    if (answered_) {
      Rect fb{6, 118, 244, 68};
      bool okVis = lastCorrect_ || overriddenCorrect_;
      top.drawCard(fb, okVis ? pal.emeraldBg : pal.redBg, okVis ? pal.emerald : pal.red);

      std::string head;
      if (overriddenCorrect_) head = "Overridden: OK";
      else if (lastTypoWarning_ && okVis) head = "Close! Watch spelling";
      else if (okVis) head = "Correct!";
      else head = "Ans: " + ctx.progress.preferredKorean(*card.target);

      top.drawTextClipped(12, 121, 168, head, okVis ? pal.emerald : pal.red, FontSize::Small12);

      // Transition summary on top-right of feedback box
      char transBuf[32];
      if (lastOutcome_.next.masteryState == 3 && lastOutcome_.next.intervalDays > 0) {
        std::snprintf(transBuf, sizeof(transBuf), "SRS: %dd", lastOutcome_.next.intervalDays);
      } else if (lastOutcome_.newlyFlaggedLeech) {
        std::snprintf(transBuf, sizeof(transBuf), "Trouble!");
      } else {
        std::snprintf(transBuf, sizeof(transBuf), "%s→%s",
                      shortStateName(lastOutcome_.previous.masteryState),
                      shortStateName(lastOutcome_.next.masteryState));
      }
      int tw = ctx.font.measureWidth(transBuf, FontSize::Small12);
      top.drawText(244 - tw, 121, transBuf, pal.text, FontSize::Small12);

      if (needsCopyToContinue_) {
        std::string targetStr = ctx.progress.preferredSpeechText(*card.target);
        top.drawTextClipped(12, 138, 232, "Copy below to continue:", pal.amber, FontSize::Small12);
        top.drawTextClipped(12, 154, 150, targetStr, pal.text, FontSize::Large16);
        if (copyError_) {
          top.drawText(166, 158, "Try again!", pal.red, FontSize::Small12);
        }
      } else if (!card.target->exampleKo.empty() || !card.target->exampleEn.empty()) {
        std::vector<StyledTextLine> fbLines;
        if (!card.target->exampleKo.empty()) {
          top.appendWrapped(fbLines, card.target->exampleKo, 224, pal.text, FontSize::Small12, false);
        }
        if (!card.target->exampleEn.empty()) {
          top.appendWrapped(fbLines, card.target->exampleEn, 224, pal.textMuted, FontSize::Small12, false);
        }
        feedbackMaxScroll_ = top.drawScrollableLines(Rect{12, 136, 234, 46}, fbLines, feedbackScroll_, pal);
      }
    } else if (showHint_) {
      Rect hb{6, 118, 244, 34};
      top.drawCard(hb, pal.amberBg, pal.amber);
      std::string hint = (card.promptType == PromptType::Pick)
                             ? ("Starts with: " + card.target->english.substr(0, 1))
                             : ("Rom: [" + card.target->romanization + "]");
      top.drawTextWrapped(12, 122, 232, 2, hint, pal.amber, FontSize::Small12);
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

    if (showRoundComplete_) {
      bot.drawTextCentered(Rect{36, 6, 212, 16}, "Micro-Round Checkpoint", pal.teal, FontSize::Small12);
      bot.drawButton(Rect{16, 62, 224, 42}, "Next Micro-Round (A) →", pal.teal, pal.teal, pal.white);
      bot.drawButton(Rect{16, 114, 224, 34}, "Finish & Summary (B)", pal.surface, pal.border, pal.text);
      return;
    }

    if (queue_.empty()) return;
    const LearnCard& card = queue_[curIdx_];

    const char* modeTag = card.promptType == PromptType::Pick
                              ? "PICK · KR→EN"
                              : (card.stateAtBuild == 3
                                     ? "SRS · WRITE"
                                     : (card.blindRecall ? "BLIND · WRITE" : "WRITE · EN→KR"));
    uint16_t tagBg = card.promptType == PromptType::Pick
                         ? pal.teal
                         : (card.stateAtBuild == 3 ? pal.emerald : pal.amber);
    uint16_t tagFg = card.promptType == PromptType::Pick || card.stateAtBuild == 3 ? pal.white : pal.darkInk;
    bot.drawButton(Rect{36, 4, 116, 20}, modeTag, tagBg, tagBg, tagFg);

    char bBuf[32];
    std::snprintf(bBuf, sizeof(bBuf), "Batch %d/%d", roundAdvancedCount(), static_cast<int>(trackers_.size()));
    bot.drawText(158, 8, bBuf, pal.textMuted, FontSize::Small12);
    bot.drawButton(Rect{232, 4, 20, 20}, "♪", pal.tealBg, pal.teal, pal.teal);

    if (answered_) {
      if (needsCopyToContinue_) {
        std::string lbl = "Copy: " + ctx.progress.preferredSpeechText(*card.target);
        bot.drawTextClipped(6, 33, 146, lbl, pal.amber, FontSize::Small12);
        bot.drawButton(Rect{156, 28, 96, 22}, "I was right", pal.surface, pal.amber, pal.amber);
        copyIme_.draw(bot, pal, 56, false, false, "Copy");
        return;
      }

      bot.drawCard(Rect{16, 36, 224, 80}, pal.surface, pal.border);
      bot.drawTextCentered(Rect{20, 40, 216, 20}, ctx.progress.preferredKorean(*card.target), pal.teal, FontSize::Large16);
      bot.drawTextCentered(Rect{20, 62, 216, 30}, card.target->english, pal.text, FontSize::Small12);
      if (!card.target->presentPolite.empty()) {
        bot.drawTextCentered(Rect{20, 95, 216, 16},
                             card.target->presentPolite + " / " + card.target->pastPolite, pal.textMuted);
      }

      if (card.promptType == PromptType::Write && !lastCorrect_ && !overriddenCorrect_) {
        bot.drawButton(Rect{16, 122, 110, 22}, "I was right", pal.surface, pal.amber, pal.amber);
      } else if (feedbackMaxScroll_ > 0 || promptMaxScroll_ > 0) {
        bot.drawTextCentered(Rect{16, 126, 224, 14}, "D-Pad Up/Down: scroll long text", pal.textMuted, FontSize::Small12);
      }

      bot.drawButton(Rect{16, 152, 224, 32},
                     curIdx_ + 1 >= static_cast<int>(queue_.size()) ? "Finish Round (A)" : "Continue (A)",
                     pal.teal, pal.teal, pal.white);
      return;
    }

    if (card.promptType == PromptType::Pick) {
      for (size_t i = 0; i < card.options.size() && i < 4; ++i) {
        Rect r{static_cast<int16_t>(6 + (i % 2) * 124),
               static_cast<int16_t>(36 + (i / 2) * 54), 120, 48};
        bot.drawCard(r, pal.surface, pal.border);
        bot.drawTextWrapped(r.x + 5, r.y + 5, r.w - 10, 3, card.options[i]->english, pal.text, FontSize::Small12);
      }
      bot.drawButton(Rect{6, 154, 80, 26}, "Hint", pal.amberBg, pal.amber, pal.amber);
      if (promptMaxScroll_ > 0) {
        bot.drawText(92, 161, "D-Pad ↕ scroll", pal.textMuted, FontSize::Small12);
      }
    } else {
      WordProgress wp = ctx.progress.getWordProgress(card.target->idHash);
      bool allowHint = (!card.blindRecall || wp.isLeech != 0);
      bot.drawTextClipped(6, 38, 244,
                          promptMaxScroll_ > 0
                              ? "D-Pad Up/Down to scroll prompt"
                              : (allowHint ? "Write Korean (dict or polite):" : "Blind Recall (write from memory):"),
                          promptMaxScroll_ > 0 ? pal.teal : pal.textMuted);
      ime_.draw(bot, pal, 66, false, allowHint, "Check");
    }
  }

private:
  int roundNumber_ = 1;
  std::vector<LearnCard> queue_;
  std::vector<BatchTracker> trackers_;
  std::vector<uint16_t> sessionOnlyIndices_;
  std::unordered_set<uint32_t> previousBatchHashes_;

  int curIdx_ = 0;
  int selectedIdx_ = -1;
  bool answered_ = false;
  bool lastCorrect_ = false;
  bool lastTypoWarning_ = false;
  bool overriddenCorrect_ = false;
  bool needsCopyToContinue_ = false;
  bool copyError_ = false;
  bool showHint_ = false;
  bool showRoundComplete_ = false;
  int promptScroll_ = 0;
  int promptMaxScroll_ = 0;
  int feedbackScroll_ = 0;
  int feedbackMaxScroll_ = 0;

  uint32_t nextUid_ = 1;
  uint32_t questionFrames_ = 0;
  uint32_t lastResponseMs_ = 0;
  uint32_t lastReinjectedUid_ = 0;
  LearnAttemptOutcome lastOutcome_{};

  int correct_ = 0;
  int wrong_ = 0;
  int totalAnswered_ = 0;
  int streak_ = 0;
  int bestStreak_ = 0;
  std::vector<uint16_t> missed_;
  bool showSummary_ = false;
  SessionSummary summary_{};
  HangulImeWidget ime_;
  HangulImeWidget copyIme_;

  int roundAdvancedCount() const {
    int c = 0;
    for (const auto& t : trackers_) {
      if (t.advanced) c++;
    }
    return c;
  }

  std::vector<std::string> acceptedVariants(const VocabEntry* t) const {
    std::vector<std::string> vars = {
        t->korean, t->baseKorean, stripParens(t->baseKorean.empty() ? t->korean : t->baseKorean),
        t->presentPolite, t->pastPolite};
    return vars;
  }

  LearnCard buildCard(AppContext& ctx, const VocabEntry* target) {
    WordProgress wp = ctx.progress.getWordProgress(target->idHash);
    PromptType pt = (wp.masteryState == 0) ? PromptType::Pick : PromptType::Write;
    bool blind = (wp.masteryState >= 2);
    std::vector<const VocabEntry*> opts;
    if (pt == PromptType::Pick) {
      auto dist = pickSmartDistractors(
          *target, ctx.vocab.entries(), 3,
          [](const VocabEntry& e) { return e.english; },
          ctx.rng, wp.confusedIds, 4);
      opts.push_back(target);
      opts.insert(opts.end(), dist.begin(), dist.end());
      opts = ctx.rng.shuffled(opts);
    }
    return LearnCard{nextUid_++, target, pt, wp.masteryState, blind, std::move(opts)};
  }

  void syncImeForCurrent(AppContext& ctx) {
    ime_.reset();
    if (curIdx_ < static_cast<int>(queue_.size())) {
      const VocabEntry* t = queue_[curIdx_].target;
      ime_.setExpected(ctx.progress.preferredSpeechText(*t), acceptedVariants(t));
    }
  }

  void syncCopyIme(AppContext& ctx, const VocabEntry* t) {
    copyIme_.reset();
    copyIme_.setExpected(ctx.progress.preferredSpeechText(*t), acceptedVariants(t));
  }

  void startNewSession(AppContext& ctx, const std::vector<uint16_t>& onlyIndices) {
    sessionOnlyIndices_ = onlyIndices;
    roundNumber_ = 1;
    correct_ = 0;
    wrong_ = 0;
    totalAnswered_ = 0;
    streak_ = 0;
    bestStreak_ = 0;
    missed_.clear();
    previousBatchHashes_.clear();
    showSummary_ = false;
    startMicroRound(ctx);
  }

  void startNextMicroRound(AppContext& ctx) {
    roundNumber_++;
    startMicroRound(ctx);
  }

  void finishSession(AppContext& ctx) {
    ctx.persistIfDirty();
    showRoundComplete_ = false;
    summary_ = SessionSummary{"Learn Mode (Pick & Write)", totalAnswered_, correct_, wrong_, bestStreak_, missed_};
    showSummary_ = true;
  }

  void startMicroRound(AppContext& ctx) {
    uint32_t nowSec = ctx.currentEpochSec();
    std::vector<const VocabEntry*> pool;
    if (!sessionOnlyIndices_.empty()) {
      for (uint16_t idx : sessionOnlyIndices_) {
        if (const VocabEntry* e = ctx.vocab.findByIndex(idx)) pool.push_back(e);
      }
    } else {
      pool = ctx.progress.filterEntries(ctx.vocab.entries(), nowSec);
      if (pool.empty()) {
        for (const auto& e : ctx.vocab.entries()) pool.push_back(&e);
      }
    }

    bool allowLeeches = (ctx.progress.filter().scope == FilterScope::Leeches) || !sessionOnlyIndices_.empty();
    int batchSize = std::min<int>(kMicroRoundBatchSize, static_cast<int>(pool.size()));
    std::unordered_set<uint32_t> excl =
        static_cast<int>(pool.size()) > batchSize ? previousBatchHashes_ : std::unordered_set<uint32_t>{};

    auto batch = ctx.progress.selectMicroRoundBatch(pool, ctx.rng, nowSec, excl, allowLeeches, batchSize);
    previousBatchHashes_.clear();
    trackers_.clear();
    queue_.clear();

    for (const VocabEntry* e : batch) {
      previousBatchHashes_.insert(e->idHash);
      uint8_t st = ctx.progress.getWordProgress(e->idHash).masteryState;
      trackers_.push_back(BatchTracker{e, st, st, false, false});
      queue_.push_back(buildCard(ctx, e));
    }

    curIdx_ = 0;
    showRoundComplete_ = false;
    resetCardState(ctx);
  }

  void resetCardState(AppContext& ctx) {
    selectedIdx_ = -1;
    answered_ = false;
    lastCorrect_ = false;
    lastTypoWarning_ = false;
    overriddenCorrect_ = false;
    needsCopyToContinue_ = false;
    copyError_ = false;
    showHint_ = false;
    promptScroll_ = 0;
    promptMaxScroll_ = 0;
    feedbackScroll_ = 0;
    feedbackMaxScroll_ = 0;
    questionFrames_ = 0;
    lastReinjectedUid_ = 0;
    syncImeForCurrent(ctx);

    if (!queue_.empty() && ctx.progress.settings().autoPlayAudio && queue_[curIdx_].promptType == PromptType::Pick) {
      speakCurrent(ctx, queue_[curIdx_], false);
    }
  }

  void applyOutcome(AppContext& ctx,
                    const LearnCard& card,
                    bool ok,
                    bool typoWarn,
                    uint32_t confusedHash) {
    answered_ = true;
    lastCorrect_ = ok;
    lastTypoWarning_ = typoWarn;
    lastResponseMs_ = (questionFrames_ * 1000u) / 60u;
    lastReinjectedUid_ = 0;

    LearnAttemptInput inp{};
    inp.idHash = card.target->idHash;
    inp.promptType = card.promptType;
    inp.correct = ok;
    inp.responseMs = lastResponseMs_;
    inp.wasTypoTolerance = typoWarn;
    inp.confusedWithHash = confusedHash;
    inp.nowSec = ctx.currentEpochSec();

    lastOutcome_ = ctx.progress.recordLearnAttempt(inp);
    ctx.persistIfDirty();
    feedbackScroll_ = 0;
    totalAnswered_++;

    if (ok) {
      correct_++;
      streak_++;
      if (streak_ > bestStreak_) bestStreak_ = streak_;
      for (auto& tr : trackers_) {
        if (tr.entry->idHash == card.target->idHash) {
          tr.currentState = lastOutcome_.next.masteryState;
          tr.advanced = true;
        }
      }
    } else {
      wrong_++;
      streak_ = 0;
      if (std::find(missed_.begin(), missed_.end(), card.target->index) == missed_.end()) {
        missed_.push_back(card.target->index);
      }

      if (lastOutcome_.newlyFlaggedLeech || lastOutcome_.next.isLeech) {
        for (auto& tr : trackers_) {
          if (tr.entry->idHash == card.target->idHash) {
            tr.currentState = lastOutcome_.next.masteryState;
            tr.pausedAsLeech = true;
          }
        }
      } else {
        // Dynamic re-injection at currentIndex + 2 or + 3 using updated mastery state
        LearnCard reinjected = buildCard(ctx, card.target);
        lastReinjectedUid_ = reinjected.uid;
        int offset = 2 + ctx.rng.nextInt(2);
        size_t pos = std::min<size_t>(queue_.size(), static_cast<size_t>(curIdx_ + offset));
        queue_.insert(queue_.begin() + static_cast<std::ptrdiff_t>(pos), std::move(reinjected));
        for (auto& tr : trackers_) {
          if (tr.entry->idHash == card.target->idHash) {
            tr.currentState = lastOutcome_.next.masteryState;
          }
        }
      }
    }

    if (ctx.progress.settings().autoPlayAudio) {
      speakCurrent(ctx, card, true);
    }
  }

  void overrideWriteAsCorrect(AppContext& ctx) {
    if (queue_.empty() || overriddenCorrect_) return;
    const LearnCard& card = queue_[curIdx_];
    if (card.promptType != PromptType::Write) return;

    ctx.progress.restoreWordProgress(lastOutcome_.previous);
    LearnAttemptInput inp{};
    inp.idHash = card.target->idHash;
    inp.promptType = PromptType::Write;
    inp.correct = true;
    inp.responseMs = lastResponseMs_;
    inp.nowSec = ctx.currentEpochSec();
    lastOutcome_ = ctx.progress.recordLearnAttempt(inp);
    ctx.persistIfDirty();

    if (lastReinjectedUid_ != 0) {
      uint32_t uidRm = lastReinjectedUid_;
      queue_.erase(std::remove_if(queue_.begin(), queue_.end(),
                                  [uidRm](const LearnCard& c) { return c.uid == uidRm; }),
                   queue_.end());
      lastReinjectedUid_ = 0;
    }

    if (wrong_ > 0) wrong_--;
    correct_++;
    streak_++;
    if (streak_ > bestStreak_) bestStreak_ = streak_;
    missed_.erase(std::remove(missed_.begin(), missed_.end(), card.target->index), missed_.end());

    for (auto& tr : trackers_) {
      if (tr.entry->idHash == card.target->idHash) {
        tr.currentState = lastOutcome_.next.masteryState;
        tr.advanced = true;
        tr.pausedAsLeech = false;
      }
    }

    overriddenCorrect_ = true;
    needsCopyToContinue_ = false;
    copyError_ = false;
  }

  void nextCard(AppContext& ctx) {
    curIdx_++;
    if (curIdx_ >= static_cast<int>(queue_.size())) {
      ctx.persistIfDirty();
      showRoundComplete_ = true;
      return;
    }
    resetCardState(ctx);
  }

  void speakCurrent(AppContext& ctx, const LearnCard& card, bool includeSentence) {
    std::string word = ctx.progress.preferredSpeechText(*card.target);
    if (!includeSentence) {
      if (card.promptType == PromptType::Pick) ctx.audio.speak(word);
      return;
    }
    ctx.audio.speakByMode(word, card.target->exampleKo, ctx.progress.settings().audioReadMode);
  }
};

} // namespace

std::unique_ptr<Scene> createMatchScene() {
  return std::make_unique<MatchScene>();
}

} // namespace hangu

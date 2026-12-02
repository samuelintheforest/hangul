#include "scenes/all_scenes.hpp"
#include <algorithm>

namespace hangu {

namespace {

enum class NumTab : uint8_t { DragMatch = 0, Classifier = 1, Shortened = 2, Builder = 3 };

struct PairItem {
  std::string ko;
  std::string meaning;
  std::string speak;
};

struct NumQ {
  std::string subtitle;
  std::string title;
  std::string correct;
  std::vector<std::string> options;
  std::string note;
  std::string speak;
};

const std::vector<std::vector<PairItem>> kMatchDecks = {
    {{"하나", "1 (Native)", "하나"}, {"둘", "2 (Native)", "둘"}, {"셋", "3 (Native)", "셋"},
     {"넷", "4 (Native)", "넷"}, {"다섯", "5 (Native)", "다섯"}, {"스물", "20 (Native)", "스물"}},
    {{"일", "1 (Sino)", "일"}, {"이", "2 (Sino)", "이"}, {"삼", "3 (Sino)", "삼"},
     {"십", "10 (Sino)", "십"}, {"백", "100 (Sino)", "백"}, {"천", "1,000 (Sino)", "천"}},
    {{"권", "Books", "책 두 권"}, {"마리", "Animals", "고양이 두 마리"}, {"명", "People", "학생 다섯 명"},
     {"병", "Bottles", "물 한 병"}, {"잔", "Cups", "커피 두 잔"}, {"층", "Floors", "삼 층"}},
    {{"한", "__ 병 (1 btl)", "물 한 병"}, {"두", "__ 마리 (2)", "고양이 두 마리"}, {"세", "__ 장 (3)", "사진 세 장"},
     {"네", "__ 시 (4:00)", "네 시"}, {"스무", "__ 살 (20y)", "스무 살"}, {"열두", "__ 시 (12:00)", "열두 시"}},
};

const std::vector<NumQ> kClassifierQs = {
    {"Which number system?", "잔 (cups of coffee)", "Native (하나, 둘...)", {"Native (하나, 둘...)", "Sino (일, 이...)"}, "Cups use Native: 커피 두 잔", "커피 두 잔"},
    {"Which number system?", "마리 (animals)", "Native (하나, 둘...)", {"Native (하나, 둘...)", "Sino (일, 이...)"}, "Animals use Native: 고양이 두 마리", "고양이 두 마리"},
    {"Which number system?", "명 (people)", "Native (하나, 둘...)", {"Native (하나, 둘...)", "Sino (일, 이...)"}, "People use Native: 학생 다섯 명", "학생 다섯 명"},
    {"Which number system?", "시 (clock hour)", "Native (하나, 둘...)", {"Native (하나, 둘...)", "Sino (일, 이...)"}, "Hours use Native: 아홉 시", "아홉 시"},
    {"Which number system?", "분 (minutes)", "Sino (일, 이...)", {"Native (하나, 둘...)", "Sino (일, 이...)"}, "Minutes use Sino: 십오 분", "십오 분"},
    {"Which number system?", "층 (building floor)", "Sino (일, 이...)", {"Native (하나, 둘...)", "Sino (일, 이...)"}, "Floors use Sino: 삼 층", "삼 층"},
    {"Which number system?", "원 (Korean won)", "Sino (일, 이...)", {"Native (하나, 둘...)", "Sino (일, 이...)"}, "Money uses Sino: 천 원", "천 원"},
    {"Which number system?", "살 (years old)", "Native (하나, 둘...)", {"Native (하나, 둘...)", "Sino (일, 이...)"}, "Age uses Native: 스무 살", "스무 살"},
};

const std::vector<NumQ> kShortenedQs = {
    {"Shorten 하나 (1 bottle)", "물 [ __ ] 병", "한", {"한", "하나", "일", "두"}, "하나 → 한 before counter", "물 한 병"},
    {"Shorten 둘 (2 cats)", "고양이 [ __ ] 마리", "두", {"두", "둘", "이", "세"}, "둘 → 두 before counter", "고양이 두 마리"},
    {"Shorten 셋 (3 photos)", "사진 [ __ ] 장", "세", {"세", "셋", "삼", "네"}, "셋 → 세 before counter", "사진 세 장"},
    {"Shorten 넷 (4 o'clock)", "오후 [ __ ] 시", "네", {"네", "넷", "사", "세"}, "넷 → 네 before counter", "네 시"},
    {"Shorten 스물 (20 yrs old)", "동생은 [ __ ] 살이에요", "스무", {"스무", "스물", "이십", "열두"}, "스물 → 스무 before 살", "스무 살"},
    {"Shorten 열하나 (11:00)", "지금 [ __ ] 시예요", "열한", {"열한", "열하나", "십일", "두"}, "열하나 → 열한 before 시", "열한 시"},
};

const std::vector<NumQ> kBuilderQs = {
    {"Build phrase", "3:15 (three fifteen)", "세 시 십오 분", {"세 시 십오 분", "셋 시 십오 분", "삼 시 열다섯 분", "세 시 열다섯 분"}, "Native hour + Sino min", "세 시 십오 분"},
    {"Build phrase", "2 cats", "고양이 두 마리", {"고양이 두 마리", "고양이 둘 마리", "고양이 이 마리", "고양이 두 개"}, "둘 → 두 + 마리", "고양이 두 마리"},
    {"Build phrase", "5th floor", "오 층", {"오 층", "다섯 층", "오 호", "삼 층"}, "Floors use Sino-Korean", "오 층"},
    {"Build phrase", "1,000 won", "천 원", {"천 원", "백 원", "천 개", "일천 살"}, "Money uses Sino: 천 원", "천 원"},
    {"Build phrase", "1 bottle of water", "물 한 병", {"물 한 병", "물 하나 병", "물 일 병", "물 한 잔"}, "하나 → 한 + 병", "물 한 병"},
    {"Build phrase", "20 years old", "스무 살", {"스무 살", "스물 살", "이십 살", "스무 번"}, "스물 → 스무 + 살", "스무 살"},
};

class NumbersScene final : public Scene {
public:
  void onEnter(AppContext& ctx) override {
    ctx.use3DOnTop = false;
    startDrill(ctx);
  }

  void update(AppContext& ctx, const InputState& in) override {
    if (showSummary_) {
      int act = updateAndDrawSessionSummaryBottom(*ctx.botCanvas, summary_, in, false, ctx.palette());
      if (act == 1) startDrill(ctx);
      else if (act == 3) ctx.navigateTo(SceneId::Dashboard);
      return;
    }

    if (in.keysDown & (1u << 2)) { ctx.navigateTo(SceneId::Dashboard); return; }

    if (in.touchDown) {
      int x = in.touchX, y = in.touchY;
      if (Rect{4, 4, 24, 20}.contains(x, y)) { ctx.navigateTo(SceneId::Dashboard); return; }
      for (int i = 0; i < 4; ++i) {
        if (Rect{static_cast<int16_t>(30 + i * 56), 4, 54, 20}.contains(x, y)) {
          tab_ = static_cast<NumTab>(i);
          startDrill(ctx);
          return;
        }
      }
    }

    if (tab_ == NumTab::DragMatch) {
      updateDragMatch(ctx, in);
      return;
    }

    if (questions_.empty()) return;
    const NumQ& q = questions_[curIdx_];

    if (in.keysDown & (1u << 10)) { ctx.audio.speak(q.speak); }
    if (answered_ && (in.keysDown & (1u << 0))) { nextQ(ctx); return; }
    if (in.touchDown) {
      int x = in.touchX, y = in.touchY;
      if (tab_ == NumTab::Shortened || tab_ == NumTab::Builder) {
        if (Rect{184, 28, 68, 18}.contains(x, y)) {
          writeMode_ = !writeMode_;
          if (answered_) { nextQ(ctx); return; }
          ime_.reset();
          ime_.setExpected(q.correct);
          return;
        }
      }
      if (answered_) {
        if (Rect{16, 152, 224, 32}.contains(x, y)) { nextQ(ctx); return; }
      } else if (!writeMode_) {
        for (size_t i = 0; i < q.options.size() && i < 4; ++i) {
          Rect r = q.options.size() == 2
                       ? Rect{12, static_cast<int16_t>(54 + i * 46), 232, 38}
                       : Rect{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(50 + (i / 2) * 48), 120, 42};
          if (r.contains(x, y)) {
            gradeQ(ctx, q, q.options[i] == q.correct);
            return;
          }
        }
      }
    }

    if (writeMode_ && !answered_) {
      auto res = ime_.update(in, 66, false);
      if (res.submitted) gradeQ(ctx, q, res.correct);
    }
  }

  void renderTop(AppContext& ctx, Canvas2D& top) override {
    auto pal = ctx.palette();
    if (showSummary_) {
      drawSessionSummaryTop(top, summary_, ctx.vocab, ctx.progress, pal);
      return;
    }
    int total = tab_ == NumTab::DragMatch ? static_cast<int>(kMatchDecks.size()) : static_cast<int>(questions_.size());
    top.clear(pal.canvas);
    top.drawStudyHeader("Numbers & Counters Lab", curIdx_, total, correct_, streak_, pal);

    if (tab_ == NumTab::DragMatch) {
      static constexpr const char* kBoardTitles[4] = {
          "Board 1/4: Native Korean Numbers",
          "Board 2/4: Sino-Korean Numbers",
          "Board 3/4: Korean Counters",
          "Board 4/4: Shortened 한/두/세/네/스무",
      };
      top.drawText(8, 26, kBoardTitles[curIdx_ % 4], pal.teal);
      top.drawText(8, 42, "Drag or tap a Korean tile onto its slot:", pal.textMuted);

      for (size_t i = 0; i < pairs_.size(); ++i) {
        int y = 62 + static_cast<int>(i) * 20;
        bool done = matched_[i];
        top.drawCard(Rect{8, static_cast<int16_t>(y), 240, 18}, done ? pal.emeraldBg : pal.surface,
                     done ? pal.emerald : pal.border);
        top.drawText(14, y + 3, pairs_[i].meaning, pal.text);
        top.drawText(166, y + 3, done ? pairs_[i].ko : "?", done ? pal.emerald : pal.textMuted);
      }
      return;
    }

    if (questions_.empty()) return;
    const NumQ& q = questions_[curIdx_];
    top.drawCard(Rect{6, 30, 244, 72}, pal.surface, pal.border);
    top.drawTextCentered(Rect{10, 36, 236, 16}, q.subtitle, pal.textMuted);
    top.drawTextCentered(Rect{10, 58, 236, 24}, q.title, pal.text, FontSize::Large16);

    if (answered_) {
      top.drawCard(Rect{6, 110, 244, 74}, lastCorrect_ ? pal.emeraldBg : pal.redBg,
                   lastCorrect_ ? pal.emerald : pal.red);
      top.drawText(12, 116, lastCorrect_ ? "Correct!" : ("Answer: " + q.correct),
                   lastCorrect_ ? pal.emerald : pal.red);
      top.drawTextWrapped(12, 134, 232, 3, q.note, pal.text);
    }
  }

  void renderBottom(AppContext& ctx, Canvas2D& bot) override {
    auto pal = ctx.palette();
    if (showSummary_) {
      InputState dummy{};
      updateAndDrawSessionSummaryBottom(bot, summary_, dummy, false, pal);
      return;
    }
    bot.clear(pal.canvas);
    bot.drawButton(Rect{4, 4, 24, 20}, "←", pal.surface, pal.border, pal.text);
    static constexpr const char* kT[4] = {"Drag", "Nat/Sin", "한두세", "Build"};
    for (int i = 0; i < 4; ++i) {
      bool act = static_cast<int>(tab_) == i;
      bot.drawButton(Rect{static_cast<int16_t>(30 + i * 56), 4, 54, 20}, kT[i],
                     act ? pal.teal : pal.surface, pal.border, act ? pal.white : pal.text);
    }

    if (tab_ == NumTab::DragMatch) {
      // Unmatched tiles tray (top half: y=28..76)
      int tx = 6, ty = 30;
      for (size_t i = 0; i < tileOrder_.size(); ++i) {
        int pairIdx = tileOrder_[i];
        if (matched_[pairIdx]) continue;
        Rect r{static_cast<int16_t>(tx), static_cast<int16_t>(ty), 58, 20};
        bool sel = (selectedTile_ == pairIdx);
        bot.drawButton(r, pairs_[pairIdx].ko, sel ? pal.teal : pal.surface,
                       sel ? pal.teal : pal.borderStrong, sel ? pal.white : pal.text);
        tx += 62;
        if (tx > 200) { tx = 6; ty += 23; }
      }

      // Drop slots (2 columns x 3 rows: y=80..158)
      for (size_t i = 0; i < pairs_.size(); ++i) {
        Rect sr{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(82 + (i / 2) * 26), 120, 22};
        bool done = matched_[i];
        bot.drawCard(sr, done ? pal.emeraldBg : pal.surface, done ? pal.emerald : (selectedTile_ >= 0 ? pal.teal : pal.border));
        std::string txt = done ? (pairs_[i].ko + " ✓") : pairs_[i].meaning;
        bot.drawText(sr.x + 6, sr.y + 5, txt, done ? pal.emerald : pal.text);
      }

      if (dragging_ && selectedTile_ >= 0) {
        Rect ghost{static_cast<int16_t>(dragX_ - 26), static_cast<int16_t>(dragY_ - 10), 52, 20};
        bot.drawButton(ghost, pairs_[selectedTile_].ko, pal.amber, pal.amber, pal.darkInk);
      }

      if (boardComplete()) {
        bot.drawButton(Rect{16, 162, 224, 26}, curIdx_ + 1 >= 4 ? "See Results (A)" : "Next Board (A)",
                       pal.teal, pal.teal, pal.white);
      }
      return;
    }

    if (questions_.empty()) return;
    const NumQ& q = questions_[curIdx_];

    if (tab_ == NumTab::Shortened || tab_ == NumTab::Builder) {
      bot.drawButton(Rect{184, 28, 68, 18}, writeMode_ ? "4-Choice" : "Write", pal.amberBg, pal.amber, pal.amber);
    }

    if (answered_) {
      bot.drawButton(Rect{16, 152, 224, 32},
                     curIdx_ + 1 >= static_cast<int>(questions_.size()) ? "See Results (A)" : "Continue (A)",
                     pal.teal, pal.teal, pal.white);
      return;
    }

    if (!writeMode_) {
      for (size_t i = 0; i < q.options.size() && i < 4; ++i) {
        Rect r = q.options.size() == 2
                     ? Rect{12, static_cast<int16_t>(54 + i * 46), 232, 38}
                     : Rect{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(50 + (i / 2) * 48), 120, 42};
        bot.drawButton(r, q.options[i], pal.surface, pal.border, pal.text);
      }
    } else {
      ime_.draw(bot, pal, 66, false);
    }
  }

private:
  NumTab tab_ = NumTab::DragMatch;
  bool writeMode_ = false;
  std::vector<PairItem> pairs_;
  std::vector<int> tileOrder_;
  std::vector<bool> matched_;
  int selectedTile_ = -1;
  bool dragging_ = false;
  int dragX_ = 0, dragY_ = 0;

  std::vector<NumQ> questions_;
  int curIdx_ = 0;
  bool answered_ = false;
  bool lastCorrect_ = false;
  int correct_ = 0;
  int wrong_ = 0;
  int streak_ = 0;
  int bestStreak_ = 0;
  bool showSummary_ = false;
  SessionSummary summary_{};
  HangulImeWidget ime_;

  bool boardComplete() const {
    for (bool m : matched_) if (!m) return false;
    return !matched_.empty();
  }

  void loadBoard(AppContext& ctx, int idx) {
    pairs_ = kMatchDecks[idx % kMatchDecks.size()];
    matched_.assign(pairs_.size(), false);
    tileOrder_.clear();
    for (int i = 0; i < static_cast<int>(pairs_.size()); ++i) tileOrder_.push_back(i);
    tileOrder_ = ctx.rng.shuffled(tileOrder_);
    selectedTile_ = -1;
    dragging_ = false;
  }

  void startDrill(AppContext& ctx) {
    curIdx_ = 0;
    answered_ = false;
    correct_ = 0;
    wrong_ = 0;
    streak_ = 0;
    bestStreak_ = 0;
    showSummary_ = false;
    writeMode_ = false;
    ime_.reset();

    if (tab_ == NumTab::DragMatch) {
      loadBoard(ctx, 0);
      return;
    }
    const auto& src = (tab_ == NumTab::Classifier) ? kClassifierQs
                      : (tab_ == NumTab::Shortened) ? kShortenedQs : kBuilderQs;
    questions_ = ctx.rng.shuffled(src);
    for (auto& q : questions_) q.options = ctx.rng.shuffled(q.options);
    if (!questions_.empty()) ime_.setExpected(questions_[0].correct);
  }

  void attemptPair(AppContext& ctx, int tileIdx, int slotIdx) {
    if (slotIdx < 0 || slotIdx >= static_cast<int>(pairs_.size()) || matched_[slotIdx]) return;
    if (tileIdx == slotIdx) {
      matched_[slotIdx] = true;
      selectedTile_ = -1;
      correct_++;
      streak_++;
      if (streak_ > bestStreak_) bestStreak_ = streak_;
      if (ctx.progress.settings().autoPlayAudio) ctx.audio.speak(pairs_[slotIdx].speak);
    } else {
      wrong_++;
      streak_ = 0;
    }
  }

  void updateDragMatch(AppContext& ctx, const InputState& in) {
    if (boardComplete()) {
      if ((in.keysDown & (1u << 0)) || (in.touchDown && Rect{16, 162, 224, 26}.contains(in.touchX, in.touchY))) {
        curIdx_++;
        if (curIdx_ >= 4) {
          summary_ = SessionSummary{"Numbers · Drag & Match", correct_ + wrong_, correct_, wrong_, bestStreak_, {}};
          showSummary_ = true;
        } else {
          loadBoard(ctx, curIdx_);
        }
      }
      return;
    }

    if (in.touchDown) {
      int tx = 6, ty = 30;
      for (int pairIdx : tileOrder_) {
        if (matched_[pairIdx]) continue;
        Rect r{static_cast<int16_t>(tx), static_cast<int16_t>(ty), 58, 20};
        if (r.contains(in.touchX, in.touchY)) {
          selectedTile_ = pairIdx;
          dragging_ = true;
          dragX_ = in.touchX;
          dragY_ = in.touchY;
          return;
        }
        tx += 62;
        if (tx > 200) { tx = 6; ty += 23; }
      }
      // Tap slot directly if tile already selected
      if (selectedTile_ >= 0) {
        for (int i = 0; i < static_cast<int>(pairs_.size()); ++i) {
          Rect sr{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(82 + (i / 2) * 26), 120, 22};
          if (sr.contains(in.touchX, in.touchY)) {
            attemptPair(ctx, selectedTile_, i);
            return;
          }
        }
      }
    } else if (in.touchHeld && dragging_) {
      dragX_ = in.touchX;
      dragY_ = in.touchY;
    } else if (in.touchUp && dragging_) {
      dragging_ = false;
      for (int i = 0; i < static_cast<int>(pairs_.size()); ++i) {
        Rect sr{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(82 + (i / 2) * 26), 120, 22};
        if (sr.contains(in.prevTouchX, in.prevTouchY)) {
          attemptPair(ctx, selectedTile_, i);
          break;
        }
      }
    }
  }

  void gradeQ(AppContext& ctx, const NumQ& q, bool ok) {
    answered_ = true;
    lastCorrect_ = ok;
    if (ok) {
      correct_++;
      streak_++;
      if (streak_ > bestStreak_) bestStreak_ = streak_;
    } else {
      wrong_++;
      streak_ = 0;
    }
    if (ctx.progress.settings().autoPlayAudio) ctx.audio.speak(q.speak);
  }

  void nextQ(AppContext& ctx) {
    (void)ctx;
    curIdx_++;
    if (curIdx_ >= static_cast<int>(questions_.size())) {
      summary_ = SessionSummary{"Numbers & Counters Lab", static_cast<int>(questions_.size()),
                                correct_, wrong_, bestStreak_, {}};
      showSummary_ = true;
      return;
    }
    answered_ = false;
    ime_.reset();
    ime_.setExpected(questions_[curIdx_].correct);
  }
};

} // namespace

std::unique_ptr<Scene> createNumbersScene() {
  return std::make_unique<NumbersScene>();
}

} // namespace hangu

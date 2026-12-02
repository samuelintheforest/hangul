#include "scenes/all_scenes.hpp"
#include <algorithm>
#include <cstdio>

namespace hangu {

namespace {

enum class CalTab : uint8_t { Visual = 0, Drag = 1, Drill = 2 };

struct WeekdayInfo {
  const char* shortEn;
  const char* en;
  const char* ko;
  const char* stem;
  const char* elem;
};

struct MonthInfo {
  int num;
  const char* shortEn;
  const char* en;
  const char* ko;
  const char* durNative;
  const char* durSino;
  bool irregular;
};

struct CalSlot {
  const char* label;
  const char* ko;
  const char* speak;
};

struct DateDrillQ {
  const char* sub;
  const char* prompt;
  const char* correct;
  const char* alt;
  const char* w1;
  const char* w2;
  const char* w3;
  const char* note;
  const char* speak;
};

constexpr WeekdayInfo kWeekdays[7] = {
    {"Sun", "Sunday", "일요일", "일", "Sun"},
    {"Mon", "Monday", "월요일", "월", "Moon"},
    {"Tue", "Tuesday", "화요일", "화", "Fire"},
    {"Wed", "Wednesday", "수요일", "수", "Water"},
    {"Thu", "Thursday", "목요일", "목", "Wood"},
    {"Fri", "Friday", "금요일", "금", "Gold"},
    {"Sat", "Saturday", "토요일", "토", "Earth"},
};

constexpr MonthInfo kMonths[12] = {
    {1, "Jan", "January", "일월", "한 달", "일 개월", false},
    {2, "Feb", "February", "이월", "두 달", "이 개월", false},
    {3, "Mar", "March", "삼월", "세 달", "삼 개월", false},
    {4, "Apr", "April", "사월", "네 달", "사 개월", false},
    {5, "May", "May", "오월", "다섯 달", "오 개월", false},
    {6, "Jun", "June", "유월", "여섯 달", "육 개월", true},
    {7, "Jul", "July", "칠월", "일곱 달", "칠 개월", false},
    {8, "Aug", "August", "팔월", "여덟 달", "팔 개월", false},
    {9, "Sep", "September", "구월", "아홉 달", "구 개월", false},
    {10, "Oct", "October", "시월", "열 달", "십 개월", true},
    {11, "Nov", "November", "십일월", "열한 달", "십일 개월", false},
    {12, "Dec", "December", "십이월", "열두 달", "십이 개월", false},
};

const std::vector<DateDrillQ> kDateDrills = {
    {"Weekday (Moon)", "Monday", "월요일", "", "화요일", "목요일", "일요일", "월(Moon) + 요일", "월요일"},
    {"Weekday (Fire)", "Tuesday", "화요일", "", "수요일", "금요일", "월요일", "화(Fire) + 요일", "화요일"},
    {"Weekday (Water)", "Wednesday", "수요일", "", "화요일", "목요일", "토요일", "수(Water) + 요일", "수요일"},
    {"Weekday (Wood)", "Thursday", "목요일", "", "금요일", "월요일", "수요일", "목(Wood) + 요일 [모교일]", "목요일"},
    {"Weekday (Gold)", "Friday", "금요일", "", "목요일", "토요일", "일요일", "금(Gold) + 요일 [그묘일]", "금요일"},
    {"Weekday (Earth)", "Saturday", "토요일", "", "일요일", "금요일", "수요일", "토(Earth) + 요일", "토요일"},
    {"Weekday (Sun)", "Sunday", "일요일", "", "월요일", "토요일", "화요일", "일(Sun) + 요일 [이료일]", "일요일"},
    {"Irregular Month", "June (6th month)", "유월", "6월", "육월", "구월", "시월", "육 drops ㄱ → 유월!", "유월"},
    {"Irregular Month", "October (10th)", "시월", "10월", "십월", "사월", "십일월", "십 drops ㅂ → 시월!", "시월"},
    {"Duration (# mos)", "1 month", "한 달", "일 개월", "일월", "하나 달", "일 달", "Native 한 + 달 (or 일 개월)", "한 달"},
    {"Duration (# mos)", "2 months", "두 달", "이 개월", "이월", "둘 달", "이 달", "둘 → 두 달 (or 이 개월)", "두 달"},
    {"Duration (# mos)", "3 months", "세 달", "삼 개월", "삼월", "셋 달", "삼 달", "셋 → 세 달 (or 삼 개월)", "세 달"},
    {"Relative Year", "Last year", "작년", "", "올해", "내년", "지난달", "작년 [장년] = last year", "작년"},
    {"Relative Year", "This year", "올해", "금년", "작년", "내년", "이번 달", "올해 = this year", "올해"},
    {"Relative Year", "Next year", "내년", "", "작년", "올해", "다음 주", "내년 = next year", "내년"},
    {"Relative Week", "Last week", "지난주", "지난 주", "이번 주", "다음 주", "주말", "지난 + 주 = last week", "지난주"},
    {"Relative Month", "Next month", "다음 달", "다음달", "지난달", "이번 달", "내년", "다음 + 달 = next month", "다음 달"},
    {"Full Date", "May 15th", "오월 십오 일", "오월 십오일", "다섯월 십오 일", "유월 십오 일", "오월 열다섯 일", "Sino month + Sino day", "오월 십오 일"},
    {"Full Date", "October 3rd", "시월 삼 일", "시월 삼일", "십월 삼 일", "시월 세 일", "십월 세 일", "Irregular 시월 + 삼 일", "시월 삼 일"},
};

// Day-of-week Sakamoto algorithm (0 = Sunday .. 6 = Saturday)
int dayOfWeekSun0(int y, int m, int d) {
  static constexpr int t[12] = {0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4};
  if (m < 3) y -= 1;
  return (y + y / 4 - y / 100 + y / 400 + t[m - 1] + d) % 7;
}

int daysInMonth(int y, int m) {
  static constexpr int kDays[12] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
  if (m == 2 && ((y % 4 == 0 && y % 100 != 0) || (y % 400 == 0))) return 29;
  return kDays[m - 1];
}

class CalendarScene final : public Scene {
public:
  void onEnter(AppContext& ctx) override {
    ctx.use3DOnTop = false;
    ctx.currentDateYmd(year_, month_, day_);
    int maxD = daysInMonth(year_, month_);
    if (day_ > maxD) day_ = maxD;
    startRound(ctx);
  }

  void update(AppContext& ctx, const InputState& in) override {
    if (showSummary_) {
      int act = updateAndDrawSessionSummaryBottom(*ctx.botCanvas, summary_, in, false, ctx.palette());
      if (act == 1) startRound(ctx);
      else if (act == 3) ctx.navigateTo(SceneId::Dashboard);
      return;
    }

    if (in.keysDown & (1u << 2)) { ctx.navigateTo(SceneId::Dashboard); return; }

    if (in.touchDown) {
      int x = in.touchX, y = in.touchY;
      if (Rect{4, 4, 24, 20}.contains(x, y)) { ctx.navigateTo(SceneId::Dashboard); return; }
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(30 + i * 74), 4, 72, 20}.contains(x, y)) {
          tab_ = static_cast<CalTab>(i);
          startRound(ctx);
          return;
        }
      }
    }

    if (tab_ == CalTab::Visual) {
      updateVisual(ctx, in);
      return;
    }
    if (tab_ == CalTab::Drag) {
      updateDrag(ctx, in);
      return;
    }
    updateDrill(ctx, in);
  }

  void renderTop(AppContext& ctx, Canvas2D& top) override {
    auto pal = ctx.palette();
    if (showSummary_) {
      drawSessionSummaryTop(top, summary_, ctx.vocab, ctx.progress, pal);
      return;
    }
    int total = tab_ == CalTab::Visual ? 0 : (tab_ == CalTab::Drag ? 4 : static_cast<int>(drillOrder_.size()));
    top.clear(pal.canvas);
    top.drawStudyHeader("Calendar & Date Studio", curIdx_, total, correct_, streak_, pal);

    if (tab_ == CalTab::Visual) {
      // Full Korean Date readout card
      const auto& mo = kMonths[month_ - 1];
      int dow = dayOfWeekSun0(year_, month_, day_);
      const auto& wd = kWeekdays[dow];

      std::string yKo = sinoNumberToKorean(year_) + " 년";
      std::string dKo = sinoNumberToKorean(day_) + " 일";
      std::string fullKo = yKo + " " + mo.ko + " " + dKo + " " + wd.ko;

      top.drawCard(Rect{6, 26, 244, 54}, pal.tealBg, pal.teal);
      char engBuf[64];
      std::snprintf(engBuf, sizeof(engBuf), "%s %d, %d (%s)", mo.en, day_, year_, wd.en);
      top.drawText(12, 30, engBuf, pal.teal);
      top.drawTextWrapped(12, 46, 232, 2, fullKo, pal.text, FontSize::Small12);

      // Month vs Duration (# of months) card
      top.drawCard(Rect{6, 86, 244, 44}, pal.surface, mo.irregular ? pal.amber : pal.border);
      std::string line1 = std::string("Month #") + std::to_string(mo.num) + ": " + mo.ko +
                          (mo.irregular ? " (IRREGULAR!)" : "");
      std::string line2 = std::string("Duration (") + std::to_string(mo.num) + " mos): " +
                          mo.durNative + " / " + mo.durSino;
      top.drawTextClipped(12, 92, 232, line1, mo.irregular ? pal.amber : pal.teal);
      top.drawTextClipped(12, 110, 232, line2, pal.text);

      // Relative Timeline strip
      top.drawCard(Rect{6, 136, 244, 50}, pal.surface, pal.border);
      top.drawTextClipped(10, 141, 236, "Yr: 작년(Last) · 올해(This) · 내년(Next)", pal.textMuted);
      top.drawTextClipped(10, 156, 236, "Wk: 지난주 · 이번 주 · 다음 주 · 주말", pal.textMuted);
      top.drawTextClipped(10, 171, 236, "Day: 어제(Yst) · 오늘(Now) · 내일(Tmr)", pal.amber);
      return;
    }

    if (tab_ == CalTab::Drag) {
      static constexpr const char* kTitles[4] = {
          "Board 1/4: 7 Days of the Week (요일)",
          "Board 2/4: Months Jan-Jun (6월 유월!)",
          "Board 3/4: Months Jul-Dec (10월 시월!)",
          "Board 4/4: Relative & # of Months",
      };
      top.drawText(8, 26, kTitles[curIdx_ % 4], pal.teal);
      top.drawText(8, 42, "Drag or tap Korean tile onto the calendar:", pal.textMuted);
      for (size_t i = 0; i < dragSlots_.size(); ++i) {
        int y = 58 + static_cast<int>(i) * 18;
        bool done = dragMatched_[i];
        top.drawCard(Rect{8, static_cast<int16_t>(y), 240, 16}, done ? pal.emeraldBg : pal.surface,
                     done ? pal.emerald : pal.border);
        top.drawText(14, y + 2, dragSlots_[i].label, pal.text);
        top.drawText(164, y + 2, done ? dragSlots_[i].ko : "?", done ? pal.emerald : pal.textMuted);
      }
      return;
    }

    // Tab 3 Drill Top
    if (drillOrder_.empty()) return;
    const auto& q = kDateDrills[drillOrder_[curIdx_]];
    top.drawCard(Rect{6, 30, 244, 68}, pal.surface, pal.border);
    top.drawTextCentered(Rect{10, 36, 236, 16}, q.sub, pal.textMuted);
    top.drawTextCentered(Rect{10, 56, 236, 24}, q.prompt, pal.text, FontSize::Large16);

    if (answered_) {
      top.drawCard(Rect{6, 106, 244, 78}, lastCorrect_ ? pal.emeraldBg : pal.redBg,
                   lastCorrect_ ? pal.emerald : pal.red);
      top.drawText(12, 112, lastCorrect_ ? "Correct!" : (std::string("Answer: ") + q.correct),
                   lastCorrect_ ? pal.emerald : pal.red);
      top.drawTextWrapped(12, 130, 232, 3, q.note, pal.text);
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
    static constexpr const char* kT[3] = {"1.Calendar", "2.Drag&Drp", "3.Quiz"};
    for (int i = 0; i < 3; ++i) {
      bool act = static_cast<int>(tab_) == i;
      bot.drawButton(Rect{static_cast<int16_t>(30 + i * 74), 4, 72, 20}, kT[i],
                     act ? pal.teal : pal.surface, pal.border, act ? pal.white : pal.text);
    }

    if (tab_ == CalTab::Visual) {
      // Year & Month nav row (y=28..46)
      bot.drawButton(Rect{4, 28, 22, 18}, "<", pal.surface, pal.border, pal.text);
      char ymBuf[32];
      std::snprintf(ymBuf, sizeof(ymBuf), "%d년 %d월 (%s)", year_, month_, kMonths[month_ - 1].ko);
      bot.drawCard(Rect{28, 28, 134, 18}, pal.surface, kMonths[month_ - 1].irregular ? pal.amber : pal.border);
      bot.drawTextCentered(Rect{28, 28, 134, 18}, ymBuf, kMonths[month_ - 1].irregular ? pal.amber : pal.text);
      bot.drawButton(Rect{164, 28, 22, 18}, ">", pal.surface, pal.border, pal.text);
      bot.drawButton(Rect{190, 28, 62, 18}, "♪ Speak", pal.tealBg, pal.teal, pal.teal);

      // Clickable 7-column Korean Weekday Header (y=50..66)
      for (int i = 0; i < 7; ++i) {
        Rect wr{static_cast<int16_t>(4 + i * 35), 50, 34, 16};
        uint16_t col = i == 0 ? pal.red : (i == 6 ? pal.teal : pal.text);
        bot.drawButton(wr, kWeekdays[i].stem, pal.surfaceAlt, pal.border, col);
      }

      // Authentic Calendar Days Grid (y=68..188, 6 rows x 7 cols)
      int firstDow = dayOfWeekSun0(year_, month_, 1);
      int totalDays = daysInMonth(year_, month_);
      for (int d = 1; d <= totalDays; ++d) {
        int slot = firstDow + d - 1;
        int col = slot % 7;
        int row = slot / 7;
        Rect cr{static_cast<int16_t>(4 + col * 35), static_cast<int16_t>(68 + row * 20), 34, 19};
        uint16_t bg = pal.surface, fg = (col == 0 ? pal.red : (col == 6 ? pal.teal : pal.text));
        if (d == day_) { bg = pal.teal; fg = pal.white; }
        else if (d == day_ - 1) { bg = pal.amberBg; fg = pal.amber; }
        else if (d == day_ + 1) { bg = pal.emeraldBg; fg = pal.emerald; }
        char db[8];
        std::snprintf(db, sizeof(db), "%d", d);
        bot.drawButton(cr, db, bg, pal.border, fg);
      }
      return;
    }

    if (tab_ == CalTab::Drag) {
      // Unmatched tiles tray (y=28..74)
      int tx = 4, ty = 28;
      for (int idx : dragTileOrder_) {
        if (dragMatched_[idx]) continue;
        Rect r{static_cast<int16_t>(tx), static_cast<int16_t>(ty), 59, 20};
        bool sel = (selectedTile_ == idx);
        bot.drawButton(r, dragSlots_[idx].ko, sel ? pal.teal : pal.surface,
                       sel ? pal.teal : pal.borderStrong, sel ? pal.white : pal.text);
        tx += 62;
        if (tx > 200) { tx = 4; ty += 22; }
      }

      // Visual Calendar Drop Slots (2 cols x up to 4 rows: y=76..164)
      for (size_t i = 0; i < dragSlots_.size(); ++i) {
        Rect sr{static_cast<int16_t>(4 + (i % 2) * 125), static_cast<int16_t>(76 + (i / 2) * 21), 122, 19};
        bool done = dragMatched_[i];
        bot.drawCard(sr, done ? pal.emeraldBg : pal.surface, done ? pal.emerald : (selectedTile_ >= 0 ? pal.teal : pal.border));
        std::string txt = done ? (std::string(dragSlots_[i].ko) + " ✓") : dragSlots_[i].label;
        bot.drawText(sr.x + 5, sr.y + 3, txt, done ? pal.emerald : pal.text);
      }

      if (dragging_ && selectedTile_ >= 0) {
        Rect ghost{static_cast<int16_t>(dragX_ - 28), static_cast<int16_t>(dragY_ - 10), 56, 20};
        bot.drawButton(ghost, dragSlots_[selectedTile_].ko, pal.amber, pal.amber, pal.darkInk);
      }

      if (dragBoardDone()) {
        bot.drawButton(Rect{16, 166, 224, 22}, curIdx_ + 1 >= 4 ? "See Results (A)" : "Next Board (A)",
                       pal.teal, pal.teal, pal.white);
      }
      return;
    }

    // Tab 3 Drill Bottom
    if (drillOrder_.empty()) return;
    bot.drawButton(Rect{184, 28, 68, 18}, writeMode_ ? "4-Choice" : "Write", pal.amberBg, pal.amber, pal.amber);
    if (answered_) {
      bot.drawButton(Rect{16, 152, 224, 32},
                     curIdx_ + 1 >= static_cast<int>(drillOrder_.size()) ? "See Results (A)" : "Continue (A)",
                     pal.teal, pal.teal, pal.white);
      return;
    }
    if (!writeMode_) {
      for (size_t i = 0; i < curDrillOptions_.size() && i < 4; ++i) {
        Rect r{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(52 + (i / 2) * 48), 120, 42};
        bot.drawButton(r, curDrillOptions_[i], pal.surface, pal.border, pal.text);
      }
    } else {
      ime_.draw(bot, pal, 66, false);
    }
  }

private:
  CalTab tab_ = CalTab::Visual;
  int year_ = 2026;
  int month_ = 12;
  int day_ = 1;

  std::vector<CalSlot> dragSlots_;
  std::vector<int> dragTileOrder_;
  std::vector<bool> dragMatched_;
  int selectedTile_ = -1;
  bool dragging_ = false;
  int dragX_ = 0, dragY_ = 0;

  bool writeMode_ = false;
  std::vector<int> drillOrder_;
  std::vector<std::string> curDrillOptions_;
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

  bool dragBoardDone() const {
    for (bool m : dragMatched_) if (!m) return false;
    return !dragMatched_.empty();
  }

  void speakFullDate(AppContext& ctx) {
    int dow = dayOfWeekSun0(year_, month_, day_);
    ctx.audio.speakSequence({
        sinoNumberToKorean(year_) + " 년",
        kMonths[month_ - 1].ko,
        sinoNumberToKorean(day_) + " 일",
        kWeekdays[dow].ko,
    });
  }

  void loadDragBoard(AppContext& ctx, int idx) {
    dragSlots_.clear();
    if (idx == 0) {
      for (const auto& wd : kWeekdays) dragSlots_.push_back({wd.en, wd.ko, wd.ko});
    } else if (idx == 1) {
      for (int i = 0; i < 6; ++i) dragSlots_.push_back({kMonths[i].en, kMonths[i].ko, kMonths[i].ko});
    } else if (idx == 2) {
      for (int i = 6; i < 12; ++i) dragSlots_.push_back({kMonths[i].en, kMonths[i].ko, kMonths[i].ko});
    } else {
      dragSlots_ = {
          {"Last year", "작년", "작년"},
          {"This year", "올해", "올해"},
          {"Next year", "내년", "내년"},
          {"Last week", "지난주", "지난주"},
          {"This week", "이번 주", "이번 주"},
          {"1 month", "한 달", "한 달"},
          {"2 months", "두 달", "두 달"},
          {"3 months", "세 달", "세 달"},
      };
    }
    dragMatched_.assign(dragSlots_.size(), false);
    dragTileOrder_.clear();
    for (int i = 0; i < static_cast<int>(dragSlots_.size()); ++i) dragTileOrder_.push_back(i);
    dragTileOrder_ = ctx.rng.shuffled(dragTileOrder_);
    selectedTile_ = -1;
    dragging_ = false;
  }

  void loadDrillOptions(AppContext& ctx) {
    if (curIdx_ >= static_cast<int>(drillOrder_.size())) return;
    const auto& q = kDateDrills[drillOrder_[curIdx_]];
    curDrillOptions_ = ctx.rng.shuffled(std::vector<std::string>{q.correct, q.w1, q.w2, q.w3});
    ime_.reset();
    std::vector<std::string> vars;
    if (q.alt[0] != '\0') vars.push_back(q.alt);
    ime_.setExpected(q.correct, vars);
  }

  void startRound(AppContext& ctx) {
    curIdx_ = 0;
    answered_ = false;
    correct_ = 0;
    wrong_ = 0;
    streak_ = 0;
    bestStreak_ = 0;
    showSummary_ = false;
    writeMode_ = false;

    if (tab_ == CalTab::Drag) {
      loadDragBoard(ctx, 0);
    } else if (tab_ == CalTab::Drill) {
      drillOrder_.clear();
      for (int i = 0; i < static_cast<int>(kDateDrills.size()); ++i) drillOrder_.push_back(i);
      drillOrder_ = ctx.rng.shuffled(drillOrder_);
      int pref = ctx.progress.settings().sessionCardCount;
      if (pref > 0 && pref < static_cast<int>(drillOrder_.size())) drillOrder_.resize(static_cast<size_t>(pref));
      loadDrillOptions(ctx);
    }
  }

  void updateVisual(AppContext& ctx, const InputState& in) {
    if (!in.touchDown) return;
    int x = in.touchX, y = in.touchY;

    if (Rect{4, 28, 22, 18}.contains(x, y)) {
      month_--;
      if (month_ < 1) { month_ = 12; year_ = std::max(2024, year_ - 1); }
      day_ = std::min(day_, daysInMonth(year_, month_));
      if (ctx.progress.settings().autoPlayAudio) ctx.audio.speak(kMonths[month_ - 1].ko);
      return;
    }
    if (Rect{164, 28, 22, 18}.contains(x, y)) {
      month_++;
      if (month_ > 12) { month_ = 1; year_ = std::min(2027, year_ + 1); }
      day_ = std::min(day_, daysInMonth(year_, month_));
      if (ctx.progress.settings().autoPlayAudio) ctx.audio.speak(kMonths[month_ - 1].ko);
      return;
    }
    if (Rect{190, 28, 62, 18}.contains(x, y)) {
      speakFullDate(ctx);
      return;
    }
    for (int i = 0; i < 7; ++i) {
      if (Rect{static_cast<int16_t>(4 + i * 35), 50, 34, 16}.contains(x, y)) {
        ctx.audio.speak(kWeekdays[i].ko);
        return;
      }
    }
    int firstDow = dayOfWeekSun0(year_, month_, 1);
    int totalDays = daysInMonth(year_, month_);
    for (int d = 1; d <= totalDays; ++d) {
      int slot = firstDow + d - 1;
      Rect cr{static_cast<int16_t>(4 + (slot % 7) * 35), static_cast<int16_t>(68 + (slot / 7) * 20), 34, 19};
      if (cr.contains(x, y)) {
        day_ = d;
        if (ctx.progress.settings().autoPlayAudio) speakFullDate(ctx);
        return;
      }
    }
  }

  void attemptDragPair(AppContext& ctx, int tileIdx, int slotIdx) {
    if (slotIdx < 0 || slotIdx >= static_cast<int>(dragSlots_.size()) || dragMatched_[slotIdx]) return;
    if (tileIdx == slotIdx) {
      dragMatched_[slotIdx] = true;
      selectedTile_ = -1;
      correct_++;
      streak_++;
      if (streak_ > bestStreak_) bestStreak_ = streak_;
      if (ctx.progress.settings().autoPlayAudio) ctx.audio.speak(dragSlots_[slotIdx].speak);
    } else {
      wrong_++;
      streak_ = 0;
    }
  }

  void updateDrag(AppContext& ctx, const InputState& in) {
    if (dragBoardDone()) {
      if ((in.keysDown & (1u << 0)) || (in.touchDown && Rect{16, 166, 224, 22}.contains(in.touchX, in.touchY))) {
        curIdx_++;
        if (curIdx_ >= 4) {
          summary_ = SessionSummary{"Calendar Drag & Drop", correct_ + wrong_, correct_, wrong_, bestStreak_, {}};
          showSummary_ = true;
        } else {
          loadDragBoard(ctx, curIdx_);
        }
      }
      return;
    }

    if (in.touchDown) {
      int tx = 4, ty = 28;
      for (int idx : dragTileOrder_) {
        if (dragMatched_[idx]) continue;
        Rect r{static_cast<int16_t>(tx), static_cast<int16_t>(ty), 59, 20};
        if (r.contains(in.touchX, in.touchY)) {
          selectedTile_ = idx;
          dragging_ = true;
          dragX_ = in.touchX;
          dragY_ = in.touchY;
          return;
        }
        tx += 62;
        if (tx > 200) { tx = 4; ty += 22; }
      }
      if (selectedTile_ >= 0) {
        for (int i = 0; i < static_cast<int>(dragSlots_.size()); ++i) {
          Rect sr{static_cast<int16_t>(4 + (i % 2) * 125), static_cast<int16_t>(76 + (i / 2) * 21), 122, 19};
          if (sr.contains(in.touchX, in.touchY)) {
            attemptDragPair(ctx, selectedTile_, i);
            return;
          }
        }
      }
    } else if (in.touchHeld && dragging_) {
      dragX_ = in.touchX;
      dragY_ = in.touchY;
    } else if (in.touchUp && dragging_) {
      dragging_ = false;
      for (int i = 0; i < static_cast<int>(dragSlots_.size()); ++i) {
        Rect sr{static_cast<int16_t>(4 + (i % 2) * 125), static_cast<int16_t>(76 + (i / 2) * 21), 122, 19};
        if (sr.contains(in.prevTouchX, in.prevTouchY)) {
          attemptDragPair(ctx, selectedTile_, i);
          break;
        }
      }
    }
  }

  void updateDrill(AppContext& ctx, const InputState& in) {
    if (drillOrder_.empty()) return;
    const auto& q = kDateDrills[drillOrder_[curIdx_]];
    if (in.keysDown & (1u << 10)) { ctx.audio.speak(q.speak); }
    if (answered_ && (in.keysDown & (1u << 0))) { nextDrill(ctx); return; }

    if (in.touchDown) {
      if (Rect{184, 28, 68, 18}.contains(in.touchX, in.touchY)) {
        writeMode_ = !writeMode_;
        if (answered_) { nextDrill(ctx); return; }
        loadDrillOptions(ctx);
        return;
      }
      if (answered_) {
        if (Rect{16, 152, 224, 32}.contains(in.touchX, in.touchY)) { nextDrill(ctx); return; }
      } else if (!writeMode_) {
        for (size_t i = 0; i < curDrillOptions_.size() && i < 4; ++i) {
          Rect r{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(52 + (i / 2) * 48), 120, 42};
          if (r.contains(in.touchX, in.touchY)) {
            gradeDrill(ctx, q, curDrillOptions_[i] == q.correct);
            return;
          }
        }
      }
    }
    if (writeMode_ && !answered_) {
      auto res = ime_.update(in, 66, false);
      if (res.submitted) gradeDrill(ctx, q, res.correct);
    }
  }

  void gradeDrill(AppContext& ctx, const DateDrillQ& q, bool ok) {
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

  void nextDrill(AppContext& ctx) {
    curIdx_++;
    if (curIdx_ >= static_cast<int>(drillOrder_.size())) {
      summary_ = SessionSummary{"Calendar & Date Quiz", static_cast<int>(drillOrder_.size()),
                                correct_, wrong_, bestStreak_, {}};
      showSummary_ = true;
      return;
    }
    answered_ = false;
    loadDrillOptions(ctx);
  }
};

} // namespace

std::unique_ptr<Scene> createCalendarScene() {
  return std::make_unique<CalendarScene>();
}

} // namespace hangu

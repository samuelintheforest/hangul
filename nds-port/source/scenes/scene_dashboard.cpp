#include "scenes/all_scenes.hpp"
#include <cstdio>

namespace hangu {

namespace {

enum class DashTab : uint8_t { Play = 0, Deck = 1, Settings = 2 };

constexpr uint32_t kKeyL = 1u << 9;
constexpr uint32_t kKeyR = 1u << 8;

class DashboardScene final : public Scene {
public:
  void onEnter(AppContext& ctx) override {
    ctx.use3DOnTop = false;
    ctx.persistIfDirty();
  }

  void update(AppContext& ctx, const InputState& in) override {
    if (in.keysDown & kKeyL) tab_ = static_cast<DashTab>((static_cast<int>(tab_) + 2) % 3);
    if (in.keysDown & kKeyR) tab_ = static_cast<DashTab>((static_cast<int>(tab_) + 1) % 3);

    if (!in.touchDown) return;
    int x = in.touchX, y = in.touchY;

    // Top tab strip on bottom screen: Play | Deck Filter | Settings
    if (Rect{4, 4, 80, 20}.contains(x, y)) { tab_ = DashTab::Play; return; }
    if (Rect{88, 4, 80, 20}.contains(x, y)) { tab_ = DashTab::Deck; return; }
    if (Rect{172, 4, 80, 20}.contains(x, y)) { tab_ = DashTab::Settings; return; }

    if (tab_ == DashTab::Play) {
      struct Tile { Rect r; SceneId id; };
      static constexpr Tile kTiles[8] = {
          {{4, 30, 122, 36}, SceneId::Match},
          {{130, 30, 122, 36}, SceneId::Sentences},
          {{4, 70, 122, 36}, SceneId::Conjugation},
          {{130, 70, 122, 36}, SceneId::Numbers},
          {{4, 110, 122, 36}, SceneId::Flashcards},
          {{130, 110, 122, 36}, SceneId::Positions3D},
          {{4, 150, 122, 36}, SceneId::Calendar},
          {{130, 150, 122, 36}, SceneId::Grammar},
      };
      for (const auto& t : kTiles) {
        if (t.r.contains(x, y)) {
          ctx.navigateTo(t.id);
          return;
        }
      }
      return;
    }

    if (tab_ == DashTab::Deck) {
      // Scope buttons (6 scopes in 3x2)
      static constexpr FilterScope kScopes[6] = {
          FilterScope::All, FilterScope::Category, FilterScope::Learning,
          FilterScope::NewOnly, FilterScope::Unmastered, FilterScope::Missed,
      };
      for (int i = 0; i < 6; ++i) {
        Rect r{static_cast<int16_t>(4 + (i % 3) * 84), static_cast<int16_t>(30 + (i / 3) * 24), 80, 20};
        if (r.contains(x, y)) {
          ctx.progress.filter().scope = kScopes[i];
          if (kScopes[i] == FilterScope::All || kScopes[i] == FilterScope::Missed) {
            ctx.progress.filter().categoryMask = 0;
          }
          return;
        }
      }

      // Multi-Deck Category Toggles (up to 10 categories in 2 columns x 5 rows)
      const auto& cats = ctx.vocab.categories();
      for (size_t i = 0; i < cats.size() && i < 10; ++i) {
        Rect r{static_cast<int16_t>(4 + (i % 2) * 126), static_cast<int16_t>(84 + (i / 2) * 20), 122, 18};
        if (r.contains(x, y)) {
          ctx.progress.filter().categoryMask ^= static_cast<uint16_t>(1u << i);
          if (ctx.progress.filter().scope == FilterScope::All || ctx.progress.filter().scope == FilterScope::Missed) {
            ctx.progress.filter().scope = FilterScope::Category;
          }
          return;
        }
      }
      return;
    }

    if (tab_ == DashTab::Settings) {
      auto& s = ctx.progress.settings();
      // Row 1 (y=30): Verb/Adj Form: Basic | Pres | Past
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 58), 30, 54, 20}.contains(x, y)) {
          s.verbDisplayForm = static_cast<VerbDisplayForm>(i);
          if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
          return;
        }
      }
      // Row 2 (y=54): Audio Speed: Ultra | Slow | Norm
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 58), 54, 54, 20}.contains(x, y)) {
          s.audioSpeed = static_cast<AudioSpeedMode>(i);
          ctx.audio.setSpeedMode(s.audioSpeed);
          ctx.audio.speak("안녕하세요");
          if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
          return;
        }
      }
      // Row 3 (y=78): Audio Reads: Word | Sent | Both
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 58), 78, 54, 20}.contains(x, y)) {
          s.audioReadMode = static_cast<AudioReadMode>(i);
          if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
          return;
        }
      }
      // Row 4 (y=102): Cards/Session: 10 | 15 | 20 | All
      static constexpr uint8_t kCounts[4] = {10, 15, 20, 0};
      for (int i = 0; i < 4; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 44), 102, 40, 20}.contains(x, y)) {
          s.sessionCardCount = kCounts[i];
          if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
          return;
        }
      }
      // Row 5 (y=126): Order: Adapt | Bal | Pure
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 58), 126, 54, 20}.contains(x, y)) {
          s.randomnessMode = static_cast<RandomnessMode>(i);
          if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
          return;
        }
      }
      // Row 6 (y=154): Toggles: Theme | [abc] | Auto | Help
      if (Rect{4, 154, 60, 28}.contains(x, y)) { s.darkTheme = !s.darkTheme; }
      else if (Rect{68, 154, 60, 28}.contains(x, y)) { s.showRomanization = !s.showRomanization; }
      else if (Rect{132, 154, 60, 28}.contains(x, y)) { s.autoPlayAudio = !s.autoPlayAudio; }
      else if (Rect{196, 154, 56, 28}.contains(x, y)) { s.sentenceMeaningHelp = !s.sentenceMeaningHelp; }
      if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
    }
  }

  void renderTop(AppContext& ctx, Canvas2D& top) override {
    auto pal = ctx.palette();
    top.clear(pal.canvas);

    // Header
    top.fillRect(0, 0, kScreenW, 24, pal.surface);
    top.drawHLine(0, 23, kScreenW, pal.border);
    top.drawCard(Rect{6, 3, 18, 18}, pal.teal, pal.teal);
    top.drawText(9, 6, "한", pal.white, FontSize::Small12);
    top.drawText(28, 6, "HANGU DS  Korean 1A Trainer", pal.text, FontSize::Small12);

    // Verbs Hero Mastery Card
    auto verbs = ctx.progress.computeStats(ctx.vocab.entriesInCategory("Verb"));
    auto adjs = ctx.progress.computeStats(ctx.vocab.entriesInCategory("Adjective"));
    auto nums = ctx.progress.computeStats(ctx.vocab.entriesInCategory("Number & Counter"));
    auto total = ctx.progress.computeStatsAll(ctx.vocab.entries());

    top.drawCard(Rect{6, 30, 244, 62}, pal.surface, pal.border);
    top.drawText(14, 36, "VERBS MASTERY", pal.teal, FontSize::Small12);
    char vBuf[40];
    std::snprintf(vBuf, sizeof(vBuf), "%d / %d Mastered", verbs.mastered, verbs.total);
    top.drawText(14, 51, vBuf, pal.text, FontSize::Large16);
    std::snprintf(vBuf, sizeof(vBuf), "%d Learning  ·  %d New", verbs.learning, verbs.fresh);
    top.drawText(14, 72, vBuf, pal.amber, FontSize::Small12);

    top.drawRing(218, 61, 22, 5, verbs.percentage(), pal.teal, pal.surfaceAlt);
    std::snprintf(vBuf, sizeof(vBuf), "%d%%", verbs.percentage());
    top.drawTextCentered(Rect{196, 54, 44, 14}, vBuf, pal.text, FontSize::Small12);

    // Secondary 3 trackers
    struct RowStat { const char* lbl; CategoryStats st; };
    RowStat rows[3] = {
        {"Adjectives", adjs},
        {"Numbers", nums},
        {"Total Deck", total},
    };
    for (int i = 0; i < 3; ++i) {
      int y = 98 + i * 22;
      top.drawCard(Rect{6, static_cast<int16_t>(y), 244, 19}, pal.surface, pal.border);
      top.drawText(12, y + 3, rows[i].lbl, pal.text, FontSize::Small12);
      int learnPct = rows[i].st.total > 0 ? (rows[i].st.learning * 100) / rows[i].st.total : 0;
      top.drawDualBar(86, y + 6, 108, 7, rows[i].st.percentage(), learnPct, pal.teal, pal.amber, pal.surfaceAlt);
      std::snprintf(vBuf, sizeof(vBuf), "%d/%d", rows[i].st.mastered, rows[i].st.total);
      top.drawText(200, y + 3, vBuf, pal.textMuted, FontSize::Small12);
    }

    // Bottom active filter & settings status strip on Top Screen
    auto filtered = ctx.progress.filterEntries(ctx.vocab.entries());
    const auto& s = ctx.progress.settings();
    const char* vf = s.verbDisplayForm == VerbDisplayForm::Present ? "Pres" : (s.verbDisplayForm == VerbDisplayForm::Past ? "Past" : "Basic");
    const char* sp = s.audioSpeed == AudioSpeedMode::UltraSlow ? "Ultra" : (s.audioSpeed == AudioSpeedMode::Slow ? "Slow" : "Norm");
    char foot[64];
    std::snprintf(foot, sizeof(foot), "Deck: %d  |  Verb: %s  |  Spd: %s  |  Audio: %s",
                  static_cast<int>(filtered.size()), vf, sp, ctx.audio.isReady() ? "OK" : "OFF");
    top.drawCard(Rect{6, 168, 244, 19}, pal.surfaceAlt, pal.border);
    top.drawText(10, 171, foot, pal.textMuted, FontSize::Small12);
  }

  void renderBottom(AppContext& ctx, Canvas2D& bot) override {
    auto pal = ctx.palette();
    bot.clear(pal.canvas);

    bot.drawButton(Rect{4, 4, 80, 20}, "Play (8)", tab_ == DashTab::Play ? pal.teal : pal.surface,
                   pal.border, tab_ == DashTab::Play ? pal.white : pal.text);
    bot.drawButton(Rect{88, 4, 80, 20}, "Deck Filter", tab_ == DashTab::Deck ? pal.teal : pal.surface,
                   pal.border, tab_ == DashTab::Deck ? pal.white : pal.text);
    bot.drawButton(Rect{172, 4, 80, 20}, "Settings", tab_ == DashTab::Settings ? pal.teal : pal.surface,
                   pal.border, tab_ == DashTab::Settings ? pal.white : pal.text);

    if (tab_ == DashTab::Play) {
      struct Btn { Rect r; const char* title; const char* sub; uint16_t accent; };
      Btn btns[8] = {
          {{4, 30, 122, 36}, "01 Match & Write", "4-Choice / IME", pal.teal},
          {{130, 30, 122, 36}, "02 Sentences", "Tile Bank + [?]", pal.emerald},
          {{4, 70, 122, 36}, "03 Conjugation", "아/어/해요 Rules", pal.amber},
          {{130, 70, 122, 36}, "04 Numbers Lab", "Drag + Counters", pal.teal},
          {{4, 110, 122, 36}, "05 Flashcards", "Zero-Peek + Write", pal.amber},
          {{130, 110, 122, 36}, "06 3D Space", "HW 3D Prepositions", pal.teal},
          {{4, 150, 122, 36}, "07 Calendar", "Visual Drag + Dates", pal.amber},
          {{130, 150, 122, 36}, "08 Grammar", "6-Topic Guide", pal.emerald},
      };
      for (const auto& b : btns) {
        bot.drawCard(b.r, pal.surface, pal.border);
        bot.fillRect(b.r.x + 1, b.r.y + 1, 3, b.r.h - 2, b.accent);
        bot.drawText(b.r.x + 8, b.r.y + 5, b.title, pal.text, FontSize::Small12);
        bot.drawText(b.r.x + 8, b.r.y + 20, b.sub, pal.textMuted, FontSize::Small12);
      }
      return;
    }

    if (tab_ == DashTab::Deck) {
      static constexpr const char* kScopeLabels[6] = {"All", "Multi-Deck", "Learning", "New Only", "Unmastered", "Missed"};
      static constexpr FilterScope kScopes[6] = {
          FilterScope::All, FilterScope::Category, FilterScope::Learning,
          FilterScope::NewOnly, FilterScope::Unmastered, FilterScope::Missed,
      };
      for (int i = 0; i < 6; ++i) {
        bool act = ctx.progress.filter().scope == kScopes[i];
        Rect r{static_cast<int16_t>(4 + (i % 3) * 84), static_cast<int16_t>(30 + (i / 3) * 24), 80, 20};
        bot.drawButton(r, kScopeLabels[i], act ? pal.teal : pal.surface, pal.border, act ? pal.white : pal.text);
      }
      bot.drawText(6, 72, "Multi-Deck Categories (tap to combine):", pal.textMuted, FontSize::Small12);
      const auto& cats = ctx.vocab.categories();
      for (size_t i = 0; i < cats.size() && i < 10; ++i) {
        bool on = (ctx.progress.filter().categoryMask & (1u << i)) != 0;
        Rect r{static_cast<int16_t>(4 + (i % 2) * 126), static_cast<int16_t>(84 + (i / 2) * 20), 122, 18};
        std::string lbl = (on ? "✓ " : "+ ") + cats[i].substr(0, 14);
        bot.drawButton(r, lbl, on ? pal.tealBg : pal.surface, on ? pal.teal : pal.border, on ? pal.teal : pal.text);
      }
      return;
    }

    // Settings Tab
    const auto& s = ctx.progress.settings();
    bot.drawText(6, 34, "Verb Form:", pal.textMuted);
    static constexpr const char* kVf[3] = {"Basic", "Pres", "Past"};
    for (int i = 0; i < 3; ++i) {
      bool act = static_cast<int>(s.verbDisplayForm) == i;
      bot.drawButton(Rect{static_cast<int16_t>(78 + i * 58), 30, 54, 20}, kVf[i],
                     act ? pal.teal : pal.surface, pal.border, act ? pal.white : pal.text);
    }

    bot.drawText(6, 58, "TTS Speed:", pal.textMuted);
    static constexpr const char* kSp[3] = {"Ultra", "Slow", "Norm"};
    for (int i = 0; i < 3; ++i) {
      bool act = static_cast<int>(s.audioSpeed) == i;
      bot.drawButton(Rect{static_cast<int16_t>(78 + i * 58), 54, 54, 20}, kSp[i],
                     act ? pal.amber : pal.surface, pal.border, act ? pal.darkInk : pal.text);
    }

    bot.drawText(6, 82, "Reads:", pal.textMuted);
    static constexpr const char* kRd[3] = {"Word", "Sent", "Both"};
    for (int i = 0; i < 3; ++i) {
      bool act = static_cast<int>(s.audioReadMode) == i;
      bot.drawButton(Rect{static_cast<int16_t>(78 + i * 58), 78, 54, 20}, kRd[i],
                     act ? pal.teal : pal.surface, pal.border, act ? pal.white : pal.text);
    }

    bot.drawText(6, 106, "Cards:", pal.textMuted);
    static constexpr const char* kCnt[4] = {"10", "15", "20", "All"};
    static constexpr uint8_t kCntVal[4] = {10, 15, 20, 0};
    for (int i = 0; i < 4; ++i) {
      bool act = s.sessionCardCount == kCntVal[i];
      bot.drawButton(Rect{static_cast<int16_t>(78 + i * 44), 102, 40, 20}, kCnt[i],
                     act ? pal.teal : pal.surface, pal.border, act ? pal.white : pal.text);
    }

    bot.drawText(6, 130, "Order:", pal.textMuted);
    static constexpr const char* kOrd[3] = {"Adapt", "Bal", "Pure"};
    for (int i = 0; i < 3; ++i) {
      bool act = static_cast<int>(s.randomnessMode) == i;
      bot.drawButton(Rect{static_cast<int16_t>(78 + i * 58), 126, 54, 20}, kOrd[i],
                     act ? pal.amber : pal.surface, pal.border, act ? pal.darkInk : pal.text);
    }

    bot.drawButton(Rect{4, 154, 60, 28}, s.darkTheme ? "Dark" : "Light", pal.surface, pal.border, pal.text);
    bot.drawButton(Rect{68, 154, 60, 28}, s.showRomanization ? "[abc] ON" : "[abc]",
                   s.showRomanization ? pal.tealBg : pal.surface, s.showRomanization ? pal.teal : pal.border,
                   s.showRomanization ? pal.teal : pal.text);
    bot.drawButton(Rect{132, 154, 60, 28}, s.autoPlayAudio ? "Auto ON" : "Auto",
                   s.autoPlayAudio ? pal.tealBg : pal.surface, s.autoPlayAudio ? pal.teal : pal.border,
                   s.autoPlayAudio ? pal.teal : pal.text);
    bot.drawButton(Rect{196, 154, 56, 28}, s.sentenceMeaningHelp ? "Help ON" : "Help",
                   s.sentenceMeaningHelp ? pal.tealBg : pal.surface, s.sentenceMeaningHelp ? pal.teal : pal.border,
                   s.sentenceMeaningHelp ? pal.teal : pal.text);
  }

private:
  DashTab tab_ = DashTab::Play;
};

} // namespace

std::unique_ptr<Scene> createDashboardScene() {
  return std::make_unique<DashboardScene>();
}

} // namespace hangu

#include "scenes/all_scenes.hpp"
#include <cstdio>
#include <ctime>

namespace hangu {

namespace {

enum class DashTab : uint8_t { Play = 0, Deck = 1, Trouble = 2, Settings = 3 };

constexpr uint32_t kKeyL = 1u << 9;
constexpr uint32_t kKeyR = 1u << 8;

class DashboardScene final : public Scene {
public:
  void onEnter(AppContext& ctx) override {
    ctx.use3DOnTop = false;
    ctx.persistIfDirty();
    troubleScroll_ = 0;
  }

  void update(AppContext& ctx, const InputState& in) override {
    if (in.keysDown & kKeyL) tab_ = static_cast<DashTab>((static_cast<int>(tab_) + 3) % 4);
    if (in.keysDown & kKeyR) tab_ = static_cast<DashTab>((static_cast<int>(tab_) + 1) % 4);

    if (!in.touchDown) return;
    int x = in.touchX, y = in.touchY;

    // 4 Top tabs on bottom screen: Play | Deck | Trouble | Set
    if (Rect{4, 4, 58, 20}.contains(x, y)) { tab_ = DashTab::Play; return; }
    if (Rect{66, 4, 58, 20}.contains(x, y)) { tab_ = DashTab::Deck; return; }
    if (Rect{128, 4, 66, 20}.contains(x, y)) { tab_ = DashTab::Trouble; return; }
    if (Rect{198, 4, 54, 20}.contains(x, y)) { tab_ = DashTab::Settings; return; }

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
      static constexpr FilterScope kScopes[6] = {
          FilterScope::All, FilterScope::Due, FilterScope::Category,
          FilterScope::Learning, FilterScope::NewOnly, FilterScope::Leeches,
      };
      for (int i = 0; i < 6; ++i) {
        Rect r{static_cast<int16_t>(4 + (i % 3) * 84), static_cast<int16_t>(30 + (i / 3) * 24), 80, 20};
        if (r.contains(x, y)) {
          ctx.progress.filter().scope = kScopes[i];
          if (kScopes[i] == FilterScope::All || kScopes[i] == FilterScope::Due ||
              kScopes[i] == FilterScope::Leeches) {
            ctx.progress.filter().categoryMask = 0;
          }
          return;
        }
      }

      const auto& cats = ctx.vocab.categories();
      for (size_t i = 0; i < cats.size() && i < 10; ++i) {
        Rect r{static_cast<int16_t>(4 + (i % 2) * 126), static_cast<int16_t>(84 + (i / 2) * 20), 122, 18};
        if (r.contains(x, y)) {
          ctx.progress.filter().categoryMask ^= static_cast<uint16_t>(1u << i);
          if (ctx.progress.filter().scope == FilterScope::All ||
              ctx.progress.filter().scope == FilterScope::Due ||
              ctx.progress.filter().scope == FilterScope::Leeches) {
            ctx.progress.filter().scope = FilterScope::Category;
          }
          return;
        }
      }
      return;
    }

    if (tab_ == DashTab::Trouble) {
      auto leeches = ctx.progress.leechEntries(ctx.vocab.entries());
      // Practice Trouble Words button
      if (!leeches.empty() && Rect{4, 158, 168, 26}.contains(x, y)) {
        ctx.progress.filter().scope = FilterScope::Leeches;
        ctx.progress.filter().categoryMask = 0;
        ctx.navigateTo(SceneId::Match);
        return;
      }
      // Page prev/next
      if (Rect{176, 158, 36, 26}.contains(x, y) && troubleScroll_ > 0) {
        troubleScroll_--;
        return;
      }
      if (Rect{216, 158, 36, 26}.contains(x, y) && (troubleScroll_ + 1) * 5 < static_cast<int>(leeches.size())) {
        troubleScroll_++;
        return;
      }
      // Clear individual leech flag buttons
      int start = troubleScroll_ * 5;
      for (int i = 0; i < 5 && (start + i) < static_cast<int>(leeches.size()); ++i) {
        Rect clrBtn{204, static_cast<int16_t>(32 + i * 24), 48, 20};
        if (clrBtn.contains(x, y)) {
          ctx.progress.clearLeechFlag(leeches[start + i]->idHash);
          ctx.persistIfDirty();
          return;
        }
      }
      return;
    }

    if (tab_ == DashTab::Settings) {
      auto& s = ctx.progress.settings();
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 58), 30, 54, 20}.contains(x, y)) {
          s.verbDisplayForm = static_cast<VerbDisplayForm>(i);
          if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
          return;
        }
      }
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 58), 54, 54, 20}.contains(x, y)) {
          s.audioSpeed = static_cast<AudioSpeedMode>(i);
          ctx.audio.setSpeedMode(s.audioSpeed);
          ctx.audio.speak("안녕하세요");
          if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
          return;
        }
      }
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 58), 78, 54, 20}.contains(x, y)) {
          s.audioReadMode = static_cast<AudioReadMode>(i);
          if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
          return;
        }
      }
      static constexpr uint8_t kCounts[4] = {10, 15, 20, 0};
      for (int i = 0; i < 4; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 44), 102, 40, 20}.contains(x, y)) {
          s.sessionCardCount = kCounts[i];
          if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
          return;
        }
      }
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 58), 126, 54, 20}.contains(x, y)) {
          s.randomnessMode = static_cast<RandomnessMode>(i);
          if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
          return;
        }
      }
      if (Rect{4, 154, 60, 28}.contains(x, y)) { s.darkTheme = !s.darkTheme; }
      else if (Rect{68, 154, 60, 28}.contains(x, y)) { s.showRomanization = !s.showRomanization; }
      else if (Rect{132, 154, 60, 28}.contains(x, y)) { s.autoPlayAudio = !s.autoPlayAudio; }
      else if (Rect{196, 154, 56, 28}.contains(x, y)) { s.sentenceMeaningHelp = !s.sentenceMeaningHelp; }
      if (ctx.fatAvailable) ctx.progress.writeSave("fat:/hangu_save.bin");
    }
  }

  void renderTop(AppContext& ctx, Canvas2D& top) override {
    static bool firstRender = true;
    auto mark = [&](int idx) {
#ifdef ARM9
      if (!firstRender) return;
      uint16_t* subVram = reinterpret_cast<uint16_t*>(0x06200000);
      uint16_t col = rgb555(251, 191, 36); // amber bottom-row diagnostic tick
      int x0 = 10 + idx * 16;
      for (int y = 172; y < 182; ++y) {
        for (int x = x0; x < x0 + 10; ++x) subVram[y * 256 + x] = col;
      }
#else
      (void)idx;
#endif
    };

    auto pal = ctx.palette();
    uint32_t nowSec = static_cast<uint32_t>(std::time(nullptr));
    top.clear(pal.canvas);

    // Header
    top.fillRect(0, 0, kScreenW, 24, pal.surface);
    top.drawHLine(0, 23, kScreenW, pal.border);
    top.drawCard(Rect{6, 3, 18, 18}, pal.teal, pal.teal);
    mark(0);
    top.drawText(9, 6, "한", pal.white, FontSize::Small12);
    top.drawText(28, 6, "HANGU DS  Korean 1A Trainer", pal.text, FontSize::Small12);
    mark(1);

    // Mastery Stats
    auto verbs = ctx.progress.computeStats(ctx.vocab.entriesInCategory("Verb"), nowSec);
    auto adjs = ctx.progress.computeStats(ctx.vocab.entriesInCategory("Adjective"), nowSec);
    auto nums = ctx.progress.computeStats(ctx.vocab.entriesInCategory("Number & Counter"), nowSec);
    auto total = ctx.progress.computeStatsAll(ctx.vocab.entries(), nowSec);
    mark(2);

    top.drawCard(Rect{6, 30, 244, 62}, pal.surface, pal.border);
    top.drawText(14, 35, "VERBS MASTERY (LEARN+SRS)", pal.teal, FontSize::Small12);
    char vBuf[48];
    std::snprintf(vBuf, sizeof(vBuf), "%d / %d Learned", verbs.mastered, verbs.total);
    top.drawText(14, 50, vBuf, pal.text, FontSize::Large16);
    std::snprintf(vBuf, sizeof(vBuf), "Full:%d Knw:%d Fam:%d New:%d",
                  verbs.fullyMastered, verbs.known, verbs.familiar, verbs.fresh);
    top.drawText(14, 73, vBuf, pal.amber, FontSize::Small12);
    mark(3);

    top.drawRing(218, 61, 22, 5, verbs.percentage(), pal.teal, pal.surfaceAlt);
    std::snprintf(vBuf, sizeof(vBuf), "%d%%", verbs.percentage());
    top.drawTextCentered(Rect{196, 54, 44, 14}, vBuf, pal.text, FontSize::Small12);
    mark(4);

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

    // Bottom SRS & active deck strip on Top Screen
    auto filtered = ctx.progress.filterEntries(ctx.vocab.entries(), nowSec);
    char foot[64];
    std::snprintf(foot, sizeof(foot), "Due:%d | Leech:%d | Deck:%d | Aud:%s",
                  total.due, total.leeches, static_cast<int>(filtered.size()),
                  ctx.audio.isReady() ? "OK" : "OFF");
    top.drawCard(Rect{6, 168, 244, 19}, pal.surfaceAlt, pal.border);
    top.drawText(10, 171, foot, pal.textMuted, FontSize::Small12);
    mark(5);
    firstRender = false;
  }

  void renderBottom(AppContext& ctx, Canvas2D& bot) override {
    auto pal = ctx.palette();
    bot.clear(pal.canvas);

    int lCount = ctx.progress.leechCount(ctx.vocab.entries());
    char trLbl[20];
    std::snprintf(trLbl, sizeof(trLbl), "Trbl(%d)", lCount);

    bot.drawButton(Rect{4, 4, 58, 20}, "Play", tab_ == DashTab::Play ? pal.teal : pal.surface,
                   pal.border, tab_ == DashTab::Play ? pal.white : pal.text);
    bot.drawButton(Rect{66, 4, 58, 20}, "Deck", tab_ == DashTab::Deck ? pal.teal : pal.surface,
                   pal.border, tab_ == DashTab::Deck ? pal.white : pal.text);
    bot.drawButton(Rect{128, 4, 66, 20}, trLbl,
                   tab_ == DashTab::Trouble ? pal.red : (lCount > 0 ? pal.redBg : pal.surface),
                   lCount > 0 ? pal.red : pal.border,
                   tab_ == DashTab::Trouble ? pal.white : (lCount > 0 ? pal.red : pal.text));
    bot.drawButton(Rect{198, 4, 54, 20}, "Set", tab_ == DashTab::Settings ? pal.teal : pal.surface,
                   pal.border, tab_ == DashTab::Settings ? pal.white : pal.text);

    if (tab_ == DashTab::Play) {
      struct Btn { Rect r; const char* title; const char* sub; uint16_t accent; };
      Btn btns[8] = {
          {{4, 30, 122, 36}, "01 Learn Mode", "Pick→Write + SRS", pal.teal},
          {{130, 30, 122, 36}, "02 Sentences", "Practice · Tiles", pal.emerald},
          {{4, 70, 122, 36}, "03 Conjugation", "Practice · 아/어요", pal.amber},
          {{130, 70, 122, 36}, "04 Numbers Lab", "Practice · Count", pal.teal},
          {{4, 110, 122, 36}, "05 Flashcards", "Practice · Flip", pal.amber},
          {{130, 110, 122, 36}, "06 3D Space", "Practice · 3D", pal.teal},
          {{4, 150, 122, 36}, "07 Calendar", "Practice · Dates", pal.amber},
          {{130, 150, 122, 36}, "08 Grammar", "6-Topic Guide", pal.emerald},
      };
      for (int i = 0; i < 8; ++i) {
        const auto& b = btns[i];
        bot.drawCard(b.r, pal.surface, i == 0 ? pal.teal : pal.border);
        bot.fillRect(b.r.x + 1, b.r.y + 1, 3, b.r.h - 2, b.accent);
        bot.drawText(b.r.x + 8, b.r.y + 5, b.title, pal.text, FontSize::Small12);
        bot.drawText(b.r.x + 8, b.r.y + 20, b.sub, i == 0 ? pal.teal : pal.textMuted, FontSize::Small12);
      }
      return;
    }

    if (tab_ == DashTab::Deck) {
      static constexpr const char* kScopeLabels[6] = {"All", "SRS Due", "Multi-Deck", "Learning", "Unseen", "Trouble"};
      static constexpr FilterScope kScopes[6] = {
          FilterScope::All, FilterScope::Due, FilterScope::Category,
          FilterScope::Learning, FilterScope::NewOnly, FilterScope::Leeches,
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

    if (tab_ == DashTab::Trouble) {
      auto leeches = ctx.progress.leechEntries(ctx.vocab.entries());
      if (leeches.empty()) {
        bot.drawCard(Rect{10, 48, 236, 72}, pal.surface, pal.border);
        bot.drawTextCentered(Rect{14, 62, 228, 18}, "No Trouble Words Yet!", pal.emerald, FontSize::Large16);
        bot.drawTextCentered(Rect{14, 88, 228, 18}, "Words with 5+ lapses appear here.", pal.textMuted, FontSize::Small12);
        return;
      }

      int start = troubleScroll_ * 5;
      for (int i = 0; i < 5 && (start + i) < static_cast<int>(leeches.size()); ++i) {
        const VocabEntry* e = leeches[start + i];
        WordProgress wp = ctx.progress.getWordProgress(e->idHash);
        int y = 32 + i * 24;
        bot.drawCard(Rect{4, static_cast<int16_t>(y), 196, 20}, pal.surface, pal.border);
        bot.drawText(8, y + 4, ctx.progress.preferredKorean(*e), pal.text, FontSize::Small12);
        char info[32];
        std::snprintf(info, sizeof(info), "L:%u %.1fs", wp.lapses, wp.avgResponseMs / 1000.0f);
        bot.drawText(132, y + 4, info, pal.red, FontSize::Small12);
        bot.drawButton(Rect{204, static_cast<int16_t>(y), 48, 20}, "Clear", pal.surfaceAlt, pal.border, pal.text);
      }

      bot.drawButton(Rect{4, 158, 168, 26}, "Practice Trouble →", pal.teal, pal.teal, pal.white);
      bot.drawButton(Rect{176, 158, 36, 26}, "<", pal.surface, pal.border, pal.text);
      bot.drawButton(Rect{216, 158, 36, 26}, ">", pal.surface, pal.border, pal.text);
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
  int troubleScroll_ = 0;
};

} // namespace

std::unique_ptr<Scene> createDashboardScene() {
  return std::make_unique<DashboardScene>();
}

} // namespace hangu

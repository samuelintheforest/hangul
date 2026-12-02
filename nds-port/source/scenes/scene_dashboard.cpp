#include "scenes/all_scenes.hpp"
#include <cstdio>
#include <ctime>

namespace hangu {

namespace {

enum class DashTab : uint8_t { Play = 0, Deck = 1, Trouble = 2, Settings = 3 };

constexpr uint32_t kKeyL = 1u << 9;
constexpr uint32_t kKeyR = 1u << 8;

// Crisp 5x7 (3x7 for '1') pixel-aligned digits + '%' so 0%..100% sit dead-center inside the r=16 ring
// with zero glyph clipping and generous padding from the ring stroke.
void drawRingPercent(Canvas2D& c, int cx, int cy, int pct, uint16_t color) {
  struct MiniGlyph { uint8_t w; uint8_t rows[7]; };
  static constexpr MiniGlyph kGlyphs[11] = {
      {5, {0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110}}, // 0
      {3, {0b010,   0b110,   0b010,   0b010,   0b010,   0b010,   0b111}},   // 1
      {5, {0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111}}, // 2
      {5, {0b01110, 0b10001, 0b00001, 0b00110, 0b00001, 0b10001, 0b01110}}, // 3
      {5, {0b10010, 0b10010, 0b10010, 0b11111, 0b00010, 0b00010, 0b00010}}, // 4
      {5, {0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110}}, // 5
      {5, {0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110}}, // 6
      {5, {0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000}}, // 7
      {5, {0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110}}, // 8
      {5, {0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b10001, 0b01110}}, // 9
      {5, {0b11000, 0b11001, 0b00010, 0b00100, 0b01000, 0b10011, 0b00011}}, // %
  };

  char buf[8];
  std::snprintf(buf, sizeof(buf), "%d%%", pct);

  int totalW = 0;
  for (const char* p = buf; *p; ++p) {
    int idx = (*p == '%') ? 10 : (*p - '0');
    if (idx < 0 || idx > 10) continue;
    if (totalW > 0) totalW += 1;
    totalW += kGlyphs[idx].w;
  }

  int curX = cx - (totalW / 2);
  int topY = cy - 3; // 7px tall: rows [cy-3 .. cy+3], exact vertical center = cy
  for (const char* p = buf; *p; ++p) {
    int idx = (*p == '%') ? 10 : (*p - '0');
    if (idx < 0 || idx > 10) continue;
    const auto& g = kGlyphs[idx];
    for (int r = 0; r < 7; ++r) {
      uint8_t bits = g.rows[r];
      for (int col = 0; col < g.w; ++col) {
        if (bits & (1u << (g.w - 1 - col))) {
          c.fillRect(curX + col, topY + r, 1, 1, color);
        }
      }
    }
    curX += g.w + 1;
  }
}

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
          ctx.progress.markDirty();
          ctx.persistIfDirty();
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
          ctx.progress.markDirty();
          ctx.persistIfDirty();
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
        ctx.progress.markDirty();
        ctx.persistIfDirty();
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
          ctx.progress.markDirty();
          ctx.persistIfDirty();
          return;
        }
      }
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 58), 54, 54, 20}.contains(x, y)) {
          s.audioSpeed = static_cast<AudioSpeedMode>(i);
          ctx.audio.setSpeedMode(s.audioSpeed);
          ctx.audio.speak("안녕하세요");
          ctx.progress.markDirty();
          ctx.persistIfDirty();
          return;
        }
      }
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 58), 78, 54, 20}.contains(x, y)) {
          s.audioReadMode = static_cast<AudioReadMode>(i);
          ctx.progress.markDirty();
          ctx.persistIfDirty();
          return;
        }
      }
      static constexpr uint8_t kCounts[4] = {10, 15, 20, 0};
      for (int i = 0; i < 4; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 44), 102, 40, 20}.contains(x, y)) {
          s.sessionCardCount = kCounts[i];
          ctx.progress.markDirty();
          ctx.persistIfDirty();
          return;
        }
      }
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(78 + i * 58), 126, 54, 20}.contains(x, y)) {
          s.randomnessMode = static_cast<RandomnessMode>(i);
          ctx.progress.markDirty();
          ctx.persistIfDirty();
          return;
        }
      }
      bool toggled = false;
      if (Rect{4, 154, 60, 28}.contains(x, y)) { s.darkTheme = !s.darkTheme; toggled = true; }
      else if (Rect{68, 154, 60, 28}.contains(x, y)) { s.showRomanization = !s.showRomanization; toggled = true; }
      else if (Rect{132, 154, 60, 28}.contains(x, y)) { s.autoPlayAudio = !s.autoPlayAudio; toggled = true; }
      else if (Rect{196, 154, 56, 28}.contains(x, y)) { s.sentenceMeaningHelp = !s.sentenceMeaningHelp; toggled = true; }
      if (toggled) {
        ctx.progress.markDirty();
        ctx.persistIfDirty();
      }
    }
  }

  void renderTop(AppContext& ctx, Canvas2D& top) override {
    auto pal = ctx.palette();
    uint32_t nowSec = ctx.currentEpochSec();
    top.clear(pal.canvas);

    // Header (y=0..21)
    top.fillRect(0, 0, kScreenW, 22, pal.surface);
    top.drawHLine(0, 21, kScreenW, pal.border);
    top.drawCard(Rect{6, 2, 18, 17}, pal.teal, pal.teal);
    top.drawText(9, 5, "한", pal.white, FontSize::Small12);
    top.drawText(28, 5, "HANGU DS", pal.text, FontSize::Small12);

    int hh = 0, mm = 0, ss = 0;
    ctx.currentTimeHms(hh, mm, ss);
    char clkBuf[16];
    std::snprintf(clkBuf, sizeof(clkBuf), "%02d:%02d:%02d", hh, mm, ss);
    int clkW = ctx.font.measureWidth(clkBuf, FontSize::Small12);
    top.drawText(kScreenW - clkW - 8, 5, clkBuf, pal.teal, FontSize::Small12);

    // Compute ALL + 5 Subcategory stats (Nouns, Numbers, Verbs, Adjectives, Others)
    auto total = ctx.progress.computeStatsAll(ctx.vocab.entries(), nowSec);
    auto nouns = ctx.progress.computeStats(ctx.vocab.entriesInCategory("Noun"), nowSec);
    auto nums = ctx.progress.computeStats(ctx.vocab.entriesInCategory("Number & Counter"), nowSec);
    auto verbs = ctx.progress.computeStats(ctx.vocab.entriesInCategory("Verb"), nowSec);
    auto adjs = ctx.progress.computeStats(ctx.vocab.entriesInCategory("Adjective"), nowSec);

    std::vector<const VocabEntry*> otherPtrs;
    for (const auto& e : ctx.vocab.entries()) {
      if (e.category != "Noun" && e.category != "Number & Counter" &&
          e.category != "Verb" && e.category != "Adjective") {
        otherPtrs.push_back(&e);
      }
    }
    auto others = ctx.progress.computeStats(otherPtrs, nowSec);

    // Compact ALL Mastery Card (y=25..77, height 53px) with thick 9px 4-state bar
    top.drawCard(Rect{6, 25, 244, 53}, pal.surface, pal.border);
    top.drawText(12, 29, "ALL", pal.teal, FontSize::Small12);

    char vBuf[48];
    std::snprintf(vBuf, sizeof(vBuf), "%d/%d Learned", total.mastered, total.total);
    top.drawText(40, 29, vBuf, pal.text, FontSize::Small12);

    // Monochrome 4-state summary counts above the 4-color mastery bar
    std::snprintf(vBuf, sizeof(vBuf), "L:%d K:%d F:%d N:%d",
                  total.mastered, total.known, total.familiar, total.fresh);
    top.drawTextClipped(12, 45, 188, vBuf, pal.textMuted, FontSize::Small12);

    // Compact percentage ring on right of ALL card (r=16, thickness=2 -> 28px clear inner diameter)
    top.drawRing(226, 44, 16, 2, total.percentage(), pal.emerald, pal.surfaceAlt);
    drawRingPercent(top, 226, 44, total.percentage(), pal.text);

    // Thicker 9px 4-state ALL progress bar at bottom of ALL card (keeps vivid 4 colors)
    top.strokeRect(11, 62, 234, 11, pal.border);
    top.drawMasteryBar(12, 63, 232, 9,
                       total.mastered, total.known, total.familiar, total.total,
                       pal.barMastered, pal.barKnown, pal.barFamiliar, pal.barNew);

    // 5 Slim Subcategory Rows (y=81..164, 5 x 15px cards with 2px gap)
    struct RowStat { const char* lbl; CategoryStats st; };
    RowStat rows[5] = {
        {"Nouns", nouns},
        {"Numbers", nums},
        {"Verbs", verbs},
        {"Adjectives", adjs},
        {"Others", others},
    };
    for (int i = 0; i < 5; ++i) {
      int y = 81 + i * 17;
      top.drawCard(Rect{6, static_cast<int16_t>(y), 244, 15}, pal.surface, pal.border);
      top.drawTextClipped(10, y + 2, 72, rows[i].lbl, pal.text, FontSize::Small12);
      top.drawMasteryBar(84, y + 5, 112, 5,
                         rows[i].st.mastered, rows[i].st.known, rows[i].st.familiar, rows[i].st.total,
                         pal.barMastered, pal.barKnown, pal.barFamiliar, pal.barNew);
      std::snprintf(vBuf, sizeof(vBuf), "%d/%d", rows[i].st.mastered, rows[i].st.total);
      int nw = ctx.font.measureWidth(vBuf, FontSize::Small12);
      top.drawText(246 - nw, y + 2, vBuf, pal.textMuted, FontSize::Small12);
    }

    // Bottom SRS & active deck + Save status strip on Top Screen (y=169..187)
    auto filtered = ctx.progress.filterEntries(ctx.vocab.entries(), nowSec);
    char foot[72];
    std::snprintf(foot, sizeof(foot), "Due:%d | Lch:%d | Dk:%d | Sav:%s",
                  total.due, total.leeches, static_cast<int>(filtered.size()),
                  ctx.saveStatusLabel());
    top.drawCard(Rect{6, 169, 244, 19}, pal.surfaceAlt, pal.border);
    top.drawTextClipped(10, 172, 236, foot, pal.textMuted, FontSize::Small12);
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
          {{4, 30, 122, 36}, "01 Learn Mode", "Pick→Write · SRS", pal.teal},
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
        std::string lbl = (on ? "✓ " : "+ ") + cats[i];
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
        bot.drawTextClipped(8, y + 4, 120, ctx.progress.preferredKorean(*e), pal.text, FontSize::Small12);
        char info[32];
        std::snprintf(info, sizeof(info), "L:%u %.1fs", wp.lapses, wp.avgResponseMs / 1000.0f);
        bot.drawTextClipped(132, y + 4, 64, info, pal.red, FontSize::Small12);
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

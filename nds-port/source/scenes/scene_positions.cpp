#include "scenes/all_scenes.hpp"
#include <algorithm>
#include <cmath>

#ifdef ARM9
#include <nds.h>
#endif

namespace hangu {

namespace {

enum class PosTab : uint8_t { Explorer = 0, Spot = 1, Place = 2 };

struct PosSpec {
  const char* key;
  const char* english;
  const char* exampleKo;
  const char* exampleEn;
  const char* synonym; // nullptr if none
  float tx, ty, tz;    // 3D target cube coordinates
  bool dualBoxes;
  bool placeSupported;
};

constexpr PosSpec kPosSpecs[11] = {
    {"위", "on top", "책상 위에 컴퓨터가 있어요.", "Computer on top of desk.", nullptr, 0.0f, 1.35f, 0.0f, false, true},
    {"아래", "under", "의자 아래에 공이 있어요.", "Ball under the chair.", "밑", 0.0f, -0.70f, 0.0f, false, true},
    {"밑", "below", "책상 밑에 가방이 있어요.", "Bag under the desk.", "아래", 0.0f, -0.70f, 0.0f, false, true},
    {"앞", "in front", "도서관 앞에서 친구를 만나요.", "Meet in front of library.", nullptr, 0.0f, -0.65f, 1.75f, false, true},
    {"뒤", "behind", "학교 뒤에 공원이 있어요.", "Park behind the school.", nullptr, 0.0f, -0.65f, -1.75f, false, true},
    {"옆", "next to", "학교 옆에 편의점이 있어요.", "Store next to school.", nullptr, 1.10f, -0.65f, 0.0f, false, false},
    {"사이", "between", "가게하고 카페 사이에 식당이 있어요.", "Between store and cafe.", nullptr, 0.0f, -0.55f, 0.0f, true, true},
    {"안", "inside", "가방 안에 핸드폰이 있어요.", "Phone inside the bag.", nullptr, 0.0f, 0.25f, 0.0f, false, true},
    {"밖", "outside", "밖에 비가 와요.", "Raining outside.", nullptr, 1.70f, -0.65f, 1.55f, false, true},
    {"왼쪽", "left", "교실 왼쪽에 창문이 있어요.", "Window on the left.", nullptr, -1.75f, -0.65f, 0.0f, false, true},
    {"오른쪽", "right", "학교 오른쪽에 도서관이 있어요.", "Library on the right.", nullptr, 1.75f, -0.65f, 0.0f, false, true},
};

#ifdef ARM9
void drawSolidBox3D(float cx, float cy, float cz, float hx, float hy, float hz,
                    uint8_t r, uint8_t g, uint8_t b, int alpha, int polyId) {
  glPolyFmt(POLY_ALPHA(alpha) | POLY_CULL_NONE | POLY_ID(polyId));
  glBegin(GL_QUADS);
  // Front (+Z) slightly brighter
  glColor3b(std::min(255, r + 20), std::min(255, g + 20), std::min(255, b + 20));
  glVertex3f(cx - hx, cy - hy, cz + hz);
  glVertex3f(cx + hx, cy - hy, cz + hz);
  glVertex3f(cx + hx, cy + hy, cz + hz);
  glVertex3f(cx - hx, cy + hy, cz + hz);
  // Back (-Z) darker
  glColor3b(r * 3 / 4, g * 3 / 4, b * 3 / 4);
  glVertex3f(cx - hx, cy - hy, cz - hz);
  glVertex3f(cx - hx, cy + hy, cz - hz);
  glVertex3f(cx + hx, cy + hy, cz - hz);
  glVertex3f(cx + hx, cy - hy, cz - hz);
  // Left (-X)
  glColor3b(r * 7 / 8, g * 7 / 8, b * 7 / 8);
  glVertex3f(cx - hx, cy - hy, cz - hz);
  glVertex3f(cx - hx, cy - hy, cz + hz);
  glVertex3f(cx - hx, cy + hy, cz + hz);
  glVertex3f(cx - hx, cy + hy, cz - hz);
  // Right (+X)
  glColor3b(r * 7 / 8, g * 7 / 8, b * 7 / 8);
  glVertex3f(cx + hx, cy - hy, cz - hz);
  glVertex3f(cx + hx, cy + hy, cz - hz);
  glVertex3f(cx + hx, cy + hy, cz + hz);
  glVertex3f(cx + hx, cy - hy, cz + hz);
  // Top (+Y) brightest
  glColor3b(std::min(255, r + 35), std::min(255, g + 35), std::min(255, b + 35));
  glVertex3f(cx - hx, cy + hy, cz - hz);
  glVertex3f(cx - hx, cy + hy, cz + hz);
  glVertex3f(cx + hx, cy + hy, cz + hz);
  glVertex3f(cx + hx, cy + hy, cz - hz);
  // Bottom (-Y)
  glColor3b(r / 2, g / 2, b / 2);
  glVertex3f(cx - hx, cy - hy, cz - hz);
  glVertex3f(cx + hx, cy - hy, cz - hz);
  glVertex3f(cx + hx, cy - hy, cz + hz);
  glVertex3f(cx - hx, cy - hy, cz + hz);
  glEnd();
}
#endif

struct SpotQ {
  int specIdx = 0;
  std::vector<int> optionIndices;
};

class Positions3DScene final : public Scene {
public:
  void onEnter(AppContext& ctx) override {
    ctx.use3DOnTop = true;
    startRound(ctx);
  }

  void onExit(AppContext& ctx) override {
    ctx.use3DOnTop = false;
  }

  void update(AppContext& ctx, const InputState& in) override {
    if (showSummary_) {
      ctx.use3DOnTop = false;
      int act = updateAndDrawSessionSummaryBottom(*ctx.botCanvas, summary_, in, false, ctx.palette());
      if (act == 1) { ctx.use3DOnTop = true; startRound(ctx); }
      else if (act == 3) ctx.navigateTo(SceneId::Dashboard);
      return;
    }
    ctx.use3DOnTop = true;

    // D-Pad orbits the Hardware 3D camera smoothly!
    if (in.keysHeld & (1u << 5)) rotY_ -= 2.2f; // Left
    if (in.keysHeld & (1u << 4)) rotY_ += 2.2f; // Right
    if (in.keysHeld & (1u << 6)) rotX_ = std::max(8.0f, rotX_ - 1.6f);  // Up
    if (in.keysHeld & (1u << 7)) rotX_ = std::min(72.0f, rotX_ + 1.6f); // Down

    if (in.keysDown & (1u << 2)) { ctx.navigateTo(SceneId::Dashboard); return; }

    if (in.touchDown) {
      int x = in.touchX, y = in.touchY;
      if (Rect{4, 4, 24, 20}.contains(x, y)) { ctx.navigateTo(SceneId::Dashboard); return; }
      for (int i = 0; i < 3; ++i) {
        if (Rect{static_cast<int16_t>(30 + i * 62), 4, 60, 20}.contains(x, y)) {
          tab_ = static_cast<PosTab>(i);
          startRound(ctx);
          return;
        }
      }
      // Camera presets: Iso | Frt | Top (right side of row 1/2)
      if (Rect{220, 4, 32, 20}.contains(x, y)) {
        camPreset_ = (camPreset_ + 1) % 3;
        if (camPreset_ == 0) { rotX_ = 26.0f; rotY_ = -28.0f; }
        else if (camPreset_ == 1) { rotX_ = 12.0f; rotY_ = 0.0f; }
        else { rotX_ = 68.0f; rotY_ = -8.0f; }
        return;
      }
    }

    if (tab_ == PosTab::Explorer) {
      if (in.touchDown) {
        for (int i = 0; i < 11; ++i) {
          Rect r{static_cast<int16_t>(4 + (i % 4) * 63), static_cast<int16_t>(30 + (i / 4) * 34), 60, 30};
          if (r.contains(in.touchX, in.touchY)) {
            explorerIdx_ = i;
            if (ctx.progress.settings().autoPlayAudio) {
              ctx.audio.speakByMode(kPosSpecs[i].key, kPosSpecs[i].exampleKo, ctx.progress.settings().audioReadMode);
            }
            return;
          }
        }
        if (Rect{186, 146, 64, 36}.contains(in.touchX, in.touchY)) {
          const auto& sp = kPosSpecs[explorerIdx_];
          ctx.audio.speakByMode(sp.key, sp.exampleKo, ctx.progress.settings().audioReadMode);
        }
      }
      return;
    }

    if (tab_ == PosTab::Spot) {
      if (spotQs_.empty()) return;
      const SpotQ& q = spotQs_[curIdx_];
      if (answered_ && (in.keysDown & (1u << 0))) { nextQ(ctx); return; }
      if (in.touchDown) {
        if (Rect{182, 28, 70, 18}.contains(in.touchX, in.touchY)) {
          writeMode_ = !writeMode_;
          if (answered_) { nextQ(ctx); return; }
          syncSpotIme();
          return;
        }
        if (answered_) {
          if (Rect{16, 152, 224, 32}.contains(in.touchX, in.touchY)) { nextQ(ctx); return; }
        } else if (!writeMode_) {
          for (size_t i = 0; i < q.optionIndices.size() && i < 4; ++i) {
            Rect r{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(52 + (i / 2) * 46), 120, 40};
            if (r.contains(in.touchX, in.touchY)) {
              gradePos(ctx, q.specIdx, q.optionIndices[i] == q.specIdx);
              return;
            }
          }
        }
      }
      if (writeMode_ && !answered_) {
        auto res = ime_.update(in, 66, false);
        if (res.submitted) gradePos(ctx, q.specIdx, res.correct);
      }
      return;
    }

    // Tab 3: Place in 3D (tap 3D target slot buttons on Bottom Screen while inspecting Top 3D Scene!)
    if (placeQs_.empty()) return;
    int specIdx = placeQs_[curIdx_];
    if (answered_ && (in.keysDown & (1u << 0))) { nextQ(ctx); return; }
    if (in.touchDown) {
      if (answered_) {
        if (Rect{16, 152, 224, 32}.contains(in.touchX, in.touchY)) { nextQ(ctx); return; }
      } else {
        static constexpr int kPlaceSlots[9] = {0, 1, 7, 3, 4, 9, 10, 8, 6}; // Top,Under,Inside,Front,Behind,Left,Right,Outside,Between
        for (int i = 0; i < 9; ++i) {
          Rect r{static_cast<int16_t>(6 + (i % 3) * 83), static_cast<int16_t>(54 + (i / 3) * 32), 79, 28};
          if (r.contains(in.touchX, in.touchY)) {
            pickedPlaceSlot_ = kPlaceSlots[i];
            const auto& target = kPosSpecs[specIdx];
            const auto& picked = kPosSpecs[pickedPlaceSlot_];
            bool ok = (pickedPlaceSlot_ == specIdx) ||
                      (target.synonym != nullptr && std::string_view(target.synonym) == picked.key);
            gradePos(ctx, specIdx, ok);
            return;
          }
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

    // Clear 3D viewport area to TRANSPARENT (0x0000) so DS Hardware 3D on BG0 shines right through!
    top.clear(kTransparent);
    int total = tab_ == PosTab::Explorer ? 0 : (tab_ == PosTab::Spot ? static_cast<int>(spotQs_.size()) : static_cast<int>(placeQs_.size()));
    top.drawStudyHeader("3D Prepositions Lab", curIdx_, total, correct_, streak_, pal);

    // Compact bottom HUD banner over transparent 3D viewport (y=164..192)
    top.fillRect(0, 164, kScreenW, 28, pal.surface);
    top.drawHLine(0, 164, kScreenW, pal.border);

    int activeIdx = activeVisualSpecIdx();
    if (tab_ == PosTab::Explorer) {
      const auto& sp = kPosSpecs[activeIdx];
      top.drawTextClipped(6, 167, 244, std::string(sp.key) + " (" + sp.english + ")  ·  D-Pad: Rotate 3D", pal.teal);
      top.drawTextClipped(6, 179, 244, sp.exampleKo, pal.text);
    } else if (tab_ == PosTab::Spot) {
      if (answered_) {
        const auto& sp = kPosSpecs[activeIdx];
        top.drawTextClipped(6, 167, 244, (lastCorrect_ ? "Correct! " : "Answer: ") + std::string(sp.key) + " (" + sp.english + ")",
                            lastCorrect_ ? pal.emerald : pal.red);
        top.drawTextClipped(6, 179, 244, sp.exampleKo, pal.text);
      } else {
        top.drawTextClipped(6, 171, 244, "Where is the amber cube? (D-Pad: Orbit 3D)", pal.textMuted);
      }
    } else {
      const auto& sp = kPosSpecs[activeIdx];
      if (answered_) {
        top.drawTextClipped(6, 167, 244, (lastCorrect_ ? "Spot On! " : "Target: ") + std::string(sp.key) + " (" + sp.english + ")",
                            lastCorrect_ ? pal.emerald : pal.red);
        top.drawTextClipped(6, 179, 244, sp.exampleEn, pal.textMuted);
      } else {
        top.drawTextClipped(6, 167, 244, "Place cube: " + std::string(sp.key), pal.amber);
        top.drawTextClipped(6, 179, 244, sp.exampleKo, pal.text);
      }
    }
  }

  void render3D(AppContext& ctx) override {
    if (showSummary_) return;
#ifdef ARM9
    auto pal = ctx.palette();
    // Match DS clear color to theme canvas
    if (ctx.progress.settings().darkTheme) glClearColor(2, 2, 3, 31);
    else glClearColor(29, 29, 28, 31);

    glMatrixMode(GL_MODELVIEW);
    glLoadIdentity();
    glTranslatef(0.0f, -0.15f, -6.2f);
    glRotatef(rotX_, 1.0f, 0.0f, 0.0f);
    glRotatef(rotY_, 0.0f, 1.0f, 0.0f);

    // 1. Floor Grid Slab (y = -1.05)
    drawSolidBox3D(0.0f, -1.12f, 0.0f, 2.6f, 0.06f, 2.6f, 210, 205, 194, 31, 1);
    // Front edge teal stripe (+Z) so front/behind is unmistakable
    drawSolidBox3D(0.0f, -1.04f, 2.42f, 1.4f, 0.03f, 0.14f, 15, 130, 120, 31, 2);

    int activeIdx = activeVisualSpecIdx();
    const auto& sp = kPosSpecs[activeIdx];

    if (sp.dualBoxes) {
      // Twin reference boxes for 사이 (Between)
      drawSolidBox3D(-1.35f, -0.30f, 0.0f, 0.65f, 0.72f, 0.65f, 15, 118, 110, 31, 3);
      drawSolidBox3D(1.35f, -0.30f, 0.0f, 0.65f, 0.72f, 0.65f, 15, 118, 110, 31, 4);
    } else {
      float refX = (std::string_view(sp.key) == "옆" && tab_ != PosTab::Place) ? -0.65f : 0.0f;
      // 4 sturdy desk legs down to floor (creating clear open gap UNDERNEATH for 아래/밑)
      drawSolidBox3D(refX - 0.72f, -0.65f, 0.72f, 0.08f, 0.42f, 0.08f, 90, 90, 96, 31, 5);
      drawSolidBox3D(refX + 0.72f, -0.65f, 0.72f, 0.08f, 0.42f, 0.08f, 90, 90, 96, 31, 5);
      drawSolidBox3D(refX - 0.72f, -0.65f, -0.72f, 0.08f, 0.42f, 0.08f, 90, 90, 96, 31, 5);
      drawSolidBox3D(refX + 0.72f, -0.65f, -0.72f, 0.08f, 0.42f, 0.08f, 90, 90, 96, 31, 5);
      // Front door indicator on +Z face
      drawSolidBox3D(refX, 0.05f, 0.84f, 0.22f, 0.28f, 0.04f, 245, 240, 230, 31, 6);
    }

    // 2. Target Amber/Emerald Cube (drawn BEFORE translucent main box so hardware alpha blends!)
    bool showTarget = (tab_ != PosTab::Place) || answered_;
    if (showTarget) {
      uint8_t cr = (tab_ == PosTab::Place && lastCorrect_) ? 16 : 245;
      uint8_t cg = (tab_ == PosTab::Place && lastCorrect_) ? 185 : 165;
      uint8_t cb = (tab_ == PosTab::Place && lastCorrect_) ? 129 : 20;
      drawSolidBox3D(sp.tx, sp.ty, sp.tz, 0.36f, 0.36f, 0.36f, cr, cg, cb, 31, 7);
    }

    // 3. Main Reference Desk/House Box (translucent glass for 안/아래/밑/뒤/Place so interior & back are visible!)
    if (!sp.dualBoxes) {
      float refX = (std::string_view(sp.key) == "옆" && tab_ != PosTab::Place) ? -0.65f : 0.0f;
      bool glass = (tab_ == PosTab::Place) || std::string_view(sp.key) == "안" ||
                   std::string_view(sp.key) == "아래" || std::string_view(sp.key) == "밑" ||
                   std::string_view(sp.key) == "뒤";
      drawSolidBox3D(refX, 0.25f, 0.0f, 0.82f, 0.58f, 0.82f, 20, 140, 130, glass ? 14 : 31, 8);
    }
    (void)pal;
#else
    (void)ctx;
#endif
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
    static constexpr const char* kTabs[3] = {"1.Explore", "2.Spot 3D", "3.Place"};
    for (int i = 0; i < 3; ++i) {
      bool act = static_cast<int>(tab_) == i;
      bot.drawButton(Rect{static_cast<int16_t>(30 + i * 62), 4, 60, 20}, kTabs[i],
                     act ? pal.teal : pal.surface, pal.border, act ? pal.white : pal.text);
    }
    bot.drawButton(Rect{220, 4, 32, 20}, camPreset_ == 0 ? "Iso" : (camPreset_ == 1 ? "Frt" : "Top"),
                   pal.surfaceAlt, pal.border, pal.text);

    if (tab_ == PosTab::Explorer) {
      for (int i = 0; i < 11; ++i) {
        Rect r{static_cast<int16_t>(4 + (i % 4) * 63), static_cast<int16_t>(30 + (i / 4) * 34), 60, 30};
        bool act = (explorerIdx_ == i);
        bot.drawCard(r, act ? pal.teal : pal.surface, act ? pal.teal : pal.border);
        bot.drawTextCentered(Rect{r.x, r.y + 2, r.w, 14}, kPosSpecs[i].key, act ? pal.white : pal.text);
        bot.drawTextCentered(Rect{r.x, r.y + 16, r.w, 12}, std::string(kPosSpecs[i].english).substr(0, 8),
                             act ? pal.white : pal.textMuted);
      }
      bot.drawCard(Rect{4, 146, 178, 36}, pal.surfaceAlt, pal.border);
      bot.drawTextWrapped(10, 150, 166, 2, kPosSpecs[explorerIdx_].exampleEn, pal.text);
      bot.drawButton(Rect{186, 146, 64, 36}, "♪ Speak", pal.tealBg, pal.teal, pal.teal);
      return;
    }

    if (tab_ == PosTab::Spot) {
      if (spotQs_.empty()) return;
      const SpotQ& q = spotQs_[curIdx_];
      bot.drawText(6, 30, "Identify 3D position:", pal.textMuted);
      bot.drawButton(Rect{182, 28, 70, 18}, writeMode_ ? "4-Choice" : "Write", pal.amberBg, pal.amber, pal.amber);

      if (answered_) {
        bot.drawButton(Rect{16, 152, 224, 32},
                       curIdx_ + 1 >= static_cast<int>(spotQs_.size()) ? "See Results (A)" : "Continue (A)",
                       pal.teal, pal.teal, pal.white);
        return;
      }
      if (!writeMode_) {
        for (size_t i = 0; i < q.optionIndices.size() && i < 4; ++i) {
          Rect r{static_cast<int16_t>(6 + (i % 2) * 124), static_cast<int16_t>(52 + (i / 2) * 46), 120, 40};
          bot.drawButton(r, kPosSpecs[q.optionIndices[i]].key, pal.surface, pal.border, pal.text, FontSize::Large16);
        }
      } else {
        ime_.draw(bot, pal, 66, false);
      }
      return;
    }

    // Tab 3: Place in 3D slot buttons
    if (placeQs_.empty()) return;
    bot.drawText(6, 32, "Tap matching 3D zone for top prompt:", pal.textMuted);
    static constexpr const char* kZoneNames[9] = {
        "On Top", "Under", "Inside", "In Front", "Behind", "Left", "Right", "Outside", "Between",
    };
    static constexpr int kPlaceSlots[9] = {0, 1, 7, 3, 4, 9, 10, 8, 6};
    for (int i = 0; i < 9; ++i) {
      Rect r{static_cast<int16_t>(6 + (i % 3) * 83), static_cast<int16_t>(54 + (i / 3) * 32), 79, 28};
      uint16_t bg = pal.surface, br = pal.border, fg = pal.text;
      if (answered_) {
        int targetIdx = placeQs_[curIdx_];
        bool isTarget = (kPlaceSlots[i] == targetIdx) ||
                        (kPosSpecs[targetIdx].synonym && std::string_view(kPosSpecs[targetIdx].synonym) == kPosSpecs[kPlaceSlots[i]].key);
        if (isTarget) { bg = pal.emeraldBg; br = pal.emerald; fg = pal.emerald; }
        else if (kPlaceSlots[i] == pickedPlaceSlot_) { bg = pal.redBg; br = pal.red; fg = pal.red; }
      }
      bot.drawButton(r, kZoneNames[i], bg, br, fg);
    }
    if (answered_) {
      bot.drawButton(Rect{16, 152, 224, 32},
                     curIdx_ + 1 >= static_cast<int>(placeQs_.size()) ? "See Results (A)" : "Continue (A)",
                     pal.teal, pal.teal, pal.white);
    }
  }

private:
  PosTab tab_ = PosTab::Explorer;
  int explorerIdx_ = 0;
  int camPreset_ = 0;
  float rotX_ = 26.0f;
  float rotY_ = -28.0f;

  bool writeMode_ = false;
  std::vector<SpotQ> spotQs_;
  std::vector<int> placeQs_;
  int curIdx_ = 0;
  int pickedPlaceSlot_ = -1;
  bool answered_ = false;
  bool lastCorrect_ = false;
  int correct_ = 0;
  int wrong_ = 0;
  int streak_ = 0;
  int bestStreak_ = 0;
  bool showSummary_ = false;
  SessionSummary summary_{};
  HangulImeWidget ime_;

  int activeVisualSpecIdx() const {
    if (tab_ == PosTab::Explorer) return explorerIdx_;
    if (tab_ == PosTab::Spot && curIdx_ < static_cast<int>(spotQs_.size())) return spotQs_[curIdx_].specIdx;
    if (tab_ == PosTab::Place && curIdx_ < static_cast<int>(placeQs_.size())) return placeQs_[curIdx_];
    return 0;
  }

  void syncSpotIme() {
    ime_.reset();
    if (curIdx_ < static_cast<int>(spotQs_.size())) {
      const auto& sp = kPosSpecs[spotQs_[curIdx_].specIdx];
      std::vector<std::string> vars = {sp.key, std::string(sp.key) + "에", std::string(sp.key) + "에서"};
      if (sp.synonym) {
        vars.push_back(sp.synonym);
        vars.push_back(std::string(sp.synonym) + "에");
      }
      ime_.setExpected(sp.key, vars);
    }
  }

  void startRound(AppContext& ctx) {
    curIdx_ = 0;
    pickedPlaceSlot_ = -1;
    answered_ = false;
    correct_ = 0;
    wrong_ = 0;
    streak_ = 0;
    bestStreak_ = 0;
    showSummary_ = false;
    writeMode_ = false;

    if (tab_ == PosTab::Spot) {
      std::vector<int> all;
      for (int i = 0; i < 11; ++i) all.push_back(i);
      all = ctx.rng.shuffled(all);
      spotQs_.clear();
      for (int idx : all) {
        std::vector<int> cands;
        for (int j = 0; j < 11; ++j) {
          if (j == idx) continue;
          if (kPosSpecs[idx].synonym && std::string_view(kPosSpecs[idx].synonym) == kPosSpecs[j].key) continue;
          cands.push_back(j);
        }
        cands = ctx.rng.shuffled(cands);
        std::vector<int> opts = {idx, cands[0], cands[1], cands[2]};
        spotQs_.push_back({idx, ctx.rng.shuffled(opts)});
      }
      syncSpotIme();
    } else if (tab_ == PosTab::Place) {
      placeQs_.clear();
      for (int i = 0; i < 11; ++i) if (kPosSpecs[i].placeSupported) placeQs_.push_back(i);
      placeQs_ = ctx.rng.shuffled(placeQs_);
    }
  }

  void gradePos(AppContext& ctx, int specIdx, bool ok) {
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
    }
    if (ctx.progress.settings().autoPlayAudio) {
      ctx.audio.speakByMode(kPosSpecs[specIdx].key, kPosSpecs[specIdx].exampleKo,
                            ctx.progress.settings().audioReadMode);
    }
  }

  void nextQ(AppContext& ctx) {
    curIdx_++;
    int total = tab_ == PosTab::Spot ? static_cast<int>(spotQs_.size()) : static_cast<int>(placeQs_.size());
    if (curIdx_ >= total) {
      ctx.persistIfDirty();
      summary_ = SessionSummary{"3D Prepositions Lab", total, correct_, wrong_, bestStreak_, {}};
      showSummary_ = true;
      return;
    }
    pickedPlaceSlot_ = -1;
    answered_ = false;
    syncSpotIme();
  }
};

} // namespace

std::unique_ptr<Scene> createPositions3DScene() {
  return std::make_unique<Positions3DScene>();
}

} // namespace hangu

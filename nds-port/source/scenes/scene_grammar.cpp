#include "scenes/all_scenes.hpp"
#include "core/hangul_ime.hpp"
#include "core/utf8.hpp"

namespace hangu {

namespace {

struct GrammarCard {
  const char* topicTitle;
  const char* heading;
  const char* line1;
  const char* line2;
  const char* line3;
  const char* exampleKo;
  const char* exampleEn;
};

constexpr GrammarCard kTopics[6] = {
    {
        "1/6 · Batchim (받침) & Sounds",
        "Consonant vs. Vowel Endings",
        "Bottom consonant (책): 이에요 / 은 / 이 / 을 / 과",
        "Ends in vowel (친구):  예요 / 는 / 가 / 를 / 와",
        "Liaison: 맞아요→[마자요]  |  7 stops: ㅅ/ㅈ→[ㄷ]",
        "책이에요. 친구예요.",
        "It is a book. It is a friend.",
    },
    {
        "2/6 · Present & Past Tense",
        "3-Step Vowel Harmony Recipe",
        "ㅏ/ㅗ stem → -아요 / -았어요 (보다→봐요/봤어요)",
        "Other vowel → -어요 / -었어요 (먹다→먹어요)",
        "하다 → 해요/했어요 | ㅂ→우 (춥다→추워요/추웠어요)",
        "어제 책을 읽었어요.",
        "I read a book yesterday.",
    },
    {
        "3/6 · Key Particles (은/는·이/가·에/에서)",
        "Sentence Roles & Location",
        "은/는 Topic | 이/가 Subject + 이/가 아니에요",
        "을/를 Direct Object | 하고 = and/with (all nouns)",
        "에 Static/Goal/Time vs 에서 Action | No 에: 오늘/내일/어제",
        "도서관에서 책을 읽었어요.",
        "I read a book at the library.",
    },
    {
        "4/6 · Space, Requests & 안 Split",
        "이/그/저 · Positions · Negation",
        "이(near me) · 그(near you) · 저(far from both)",
        "Order: [Noun] + [위/밑/앞/뒤/사이/안/밖] + 에 있어요",
        "안 before verb | 하다 splits: 운동 안 해요 | -(으)세요",
        "운동 안 해요. 여기 앉으세요.",
        "I don't exercise. Please sit here.",
    },
    {
        "5/6 · Dual Numbers & Clock Time",
        "Native (하나) vs. Sino (일)",
        "Native: items, people, age, HOURS (하나→한, 둘→두)",
        "Sino: minutes, dates, money, floors (6월 유월, 10월 시월)",
        "Clock: [Native] 시 + [Sino] 분 (7:30 일곱 시 삼십 분)",
        "일곱 시 삼십 분이에요.",
        "It is 7:30.",
    },
    {
        "6/6 · Lessons 1-9 Quick Cheat Sheet",
        "Core Korean 1A Patterns",
        "이에요/예요 (is) · 이/가 아니에요 (not) · 은/는 · 이/가",
        "을/를 (obj) · 하고 (and/with) · 에/에서 · -(으)세요",
        "-아/어요 (now) · -았/었어요 (past) · 안 (negation)",
        "주말에 친구하고 같이 먹어요.",
        "On weekends I eat with friends.",
    },
};

constexpr const char* kBatchimSamples[6] = {"회사원", "친구", "책", "영화", "이름", "커피"};

class GrammarScene final : public Scene {
public:
  void onEnter(AppContext& ctx) override {
    ctx.use3DOnTop = false;
  }

  void update(AppContext& ctx, const InputState& in) override {
    if (in.keysDown & (1u << 2)) { ctx.navigateTo(SceneId::Dashboard); return; }
    if (in.keysDown & (1u << 5)) { topic_ = (topic_ + 5) % 6; bodyScroll_ = 0; return; } // Left
    if (in.keysDown & (1u << 4)) { topic_ = (topic_ + 1) % 6; bodyScroll_ = 0; return; } // Right
    if (in.keysDown & (1u << 6)) { if (bodyScroll_ > 0) bodyScroll_--; } // Up
    if (in.keysDown & (1u << 7)) { if (bodyScroll_ < bodyMaxScroll_) bodyScroll_++; } // Down
    if (in.keysDown & (1u << 10)) { ctx.audio.speak(kTopics[topic_].exampleKo); }

    if (!in.touchDown) return;
    int x = in.touchX, y = in.touchY;

    if (Rect{4, 4, 24, 20}.contains(x, y)) { ctx.navigateTo(SceneId::Dashboard); return; }
    for (int i = 0; i < 6; ++i) {
      if (Rect{static_cast<int16_t>(30 + i * 37), 4, 35, 20}.contains(x, y)) {
        topic_ = i;
        bodyScroll_ = 0;
        return;
      }
    }

    // Topic 1: Interactive Batchim samples
    if (topic_ == 0) {
      for (int i = 0; i < 6; ++i) {
        if (Rect{static_cast<int16_t>(6 + (i % 3) * 82), static_cast<int16_t>(48 + (i / 3) * 28), 78, 24}.contains(x, y)) {
          sampleIdx_ = i;
          ctx.audio.speak(kBatchimSamples[i]);
          return;
        }
      }
    }

    // Audio sample button + Prev/Next Topic footer
    if (Rect{6, 118, 244, 28}.contains(x, y)) {
      ctx.audio.speak(kTopics[topic_].exampleKo);
      return;
    }
    if (Rect{6, 154, 118, 30}.contains(x, y)) {
      topic_ = (topic_ + 5) % 6;
      bodyScroll_ = 0;
      return;
    }
    if (Rect{132, 154, 118, 30}.contains(x, y)) {
      topic_ = (topic_ + 1) % 6;
      bodyScroll_ = 0;
      return;
    }
  }

  void renderTop(AppContext& ctx, Canvas2D& top) override {
    auto pal = ctx.palette();
    top.clear(pal.canvas);
    top.drawStudyHeader("Visual Grammar Guide", topic_, 6, 0, 0, pal);

    const auto& t = kTopics[topic_];
    top.drawTextClipped(8, 24, 240, t.topicTitle, pal.teal);
    top.drawCard(Rect{6, 38, 244, 102}, pal.surface, pal.border);

    std::vector<StyledTextLine> lines;
    top.appendWrapped(lines, t.heading, 224, pal.amber, FontSize::Small12, false);
    top.appendWrapped(lines, t.line1, 224, pal.text, FontSize::Small12, false);
    top.appendWrapped(lines, t.line2, 224, pal.text, FontSize::Small12, false);
    top.appendWrapped(lines, t.line3, 224, pal.textMuted, FontSize::Small12, false);
    bodyMaxScroll_ = top.drawScrollableLines(Rect{12, 42, 232, 94}, lines, bodyScroll_, pal);

    top.drawCard(Rect{6, 145, 244, 41}, pal.tealBg, pal.teal);
    top.drawTextClipped(12, 149, 232, t.exampleKo, pal.text);
    top.drawTextClipped(12, 166, 232, t.exampleEn, pal.textMuted);
  }

  void renderBottom(AppContext& ctx, Canvas2D& bot) override {
    auto pal = ctx.palette();
    bot.clear(pal.canvas);
    bot.drawButton(Rect{4, 4, 24, 20}, "←", pal.surface, pal.border, pal.text);
    for (int i = 0; i < 6; ++i) {
      char num[4];
      num[0] = static_cast<char>('1' + i);
      num[1] = '\0';
      bool act = (topic_ == i);
      bot.drawButton(Rect{static_cast<int16_t>(30 + i * 37), 4, 35, 20}, num,
                     act ? pal.teal : pal.surface, pal.border, act ? pal.white : pal.text);
    }

    if (topic_ == 0) {
      bot.drawText(6, 30, "Batchim Tester (tap a noun):", pal.textMuted);
      for (int i = 0; i < 6; ++i) {
        bool act = (sampleIdx_ == i);
        Rect r{static_cast<int16_t>(6 + (i % 3) * 82), static_cast<int16_t>(48 + (i / 3) * 28), 78, 24};
        bot.drawButton(r, kBatchimSamples[i], act ? pal.teal : pal.surface, pal.border, act ? pal.white : pal.text);
      }
      auto cps = utf8ToCodepoints(kBatchimSamples[sampleIdx_]);
      auto parts = cps.empty() ? HangulParts{} : decomposeHangulCodepoint(cps.back());
      bool hasB = parts.valid && parts.finalIdx > 0;
      std::string w = kBatchimSamples[sampleIdx_];
      std::string res = w + (hasB ? "이에요 · " : "예요 · ") + w + (hasB ? "은 · " : "는 · ") + w + (hasB ? "을" : "를");
      bot.drawTextClipped(6, 102, 244, res, hasB ? pal.teal : pal.amber);
    } else {
      bot.drawCard(Rect{6, 34, 244, 74}, pal.surface, pal.border);
      bot.drawText(12, 42, "Study Tip:", pal.teal);
      bot.drawTextWrapped(12, 58, 232, 3,
                          "Use tabs 1-6 or D-Pad Left/Right for topics. D-Pad Up/Down scrolls long notes.", pal.textMuted);
    }

    bot.drawButton(Rect{6, 118, 244, 28}, "♪ Hear Topic Example (X)", pal.tealBg, pal.teal, pal.teal);
    bot.drawButton(Rect{6, 154, 118, 30}, "← Prev Topic", pal.surface, pal.border, pal.text);
    bot.drawButton(Rect{132, 154, 118, 30}, "Next Topic →", pal.teal, pal.teal, pal.white);
  }

private:
  int topic_ = 0;
  int sampleIdx_ = 0;
  int bodyScroll_ = 0;
  int bodyMaxScroll_ = 0;
};

} // namespace

std::unique_ptr<Scene> createGrammarScene() {
  return std::make_unique<GrammarScene>();
}

} // namespace hangu

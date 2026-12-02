#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace hangu {

// Nintendo DS 15-bit BGR555 with alpha bit 15 = 1 (opaque)
constexpr uint16_t rgb555(uint8_t r8, uint8_t g8, uint8_t b8) {
  return static_cast<uint16_t>(0x8000u | ((b8 >> 3) << 10) | ((g8 >> 3) << 5) | (r8 >> 3));
}

constexpr uint16_t kTransparent = 0x0000u;

struct ThemePalette {
  uint16_t canvas;
  uint16_t surface;
  uint16_t surfaceAlt;
  uint16_t border;
  uint16_t borderStrong;
  uint16_t text;
  uint16_t textMuted;
  uint16_t teal;
  uint16_t tealBg;
  uint16_t amber;
  uint16_t amberBg;
  uint16_t emerald;
  uint16_t emeraldBg;
  uint16_t red;
  uint16_t redBg;
  uint16_t white;
  uint16_t darkInk;
  // Preserved 4-state mastery indicator bar colors
  uint16_t barMastered;
  uint16_t barKnown;
  uint16_t barFamiliar;
  uint16_t barNew;
};

inline ThemePalette getPalette(bool dark) {
  if (dark) {
    // Monochrome Black & White UI (Dark) + 4-color mastery indicator bars
    return ThemePalette{
        rgb555(0, 0, 0),       // canvas #000000
        rgb555(16, 16, 16),    // surface #101010
        rgb555(40, 40, 40),    // surfaceAlt #282828
        rgb555(72, 72, 72),    // border #484848
        rgb555(136, 136, 136), // borderStrong #888888
        rgb555(255, 255, 255), // text #ffffff
        rgb555(152, 152, 152), // textMuted #989898
        rgb555(248, 248, 248), // primary accent (white)
        rgb555(36, 36, 36),    // primary accent tinted bg
        rgb555(208, 208, 208), // secondary accent (silver)
        rgb555(32, 32, 32),    // secondary accent tinted bg
        rgb555(52, 211, 153),  // emerald: answer-correct green
        rgb555(12, 48, 34),    // emeraldBg: answer-correct dark green fill
        rgb555(248, 113, 113), // red: answer-wrong coral red
        rgb555(64, 18, 20),    // redBg: answer-wrong dark red fill
        rgb555(0, 0, 0),       // inverted ink on solid primary/positive/alert buttons
        rgb555(0, 0, 0),       // inverted ink on solid secondary buttons
        rgb555(52, 211, 153),  // barMastered: Emerald (State 3)
        rgb555(56, 189, 248),  // barKnown: Sky Blue (State 2)
        rgb555(251, 191, 36),  // barFamiliar: Amber (State 1)
        rgb555(40, 40, 40),    // barNew: Neutral dark track (State 0)
    };
  }
  // Monochrome White & Black UI (Light) + 4-color mastery indicator bars
  return ThemePalette{
      rgb555(240, 240, 240), // canvas #f0f0f0
      rgb555(255, 255, 255), // surface #ffffff
      rgb555(224, 224, 224), // surfaceAlt #e0e0e0
      rgb555(176, 176, 176), // border #b0b0b0
      rgb555(96, 96, 96),    // borderStrong #606060
      rgb555(0, 0, 0),       // text #000000
      rgb555(104, 104, 104), // textMuted #686868
      rgb555(16, 16, 16),    // primary accent (black)
      rgb555(228, 228, 228), // primary accent tinted bg
      rgb555(56, 56, 56),    // secondary accent (dark gray)
      rgb555(232, 232, 232), // secondary accent tinted bg
      rgb555(4, 120, 87),    // emerald: answer-correct deep green
      rgb555(212, 248, 232), // emeraldBg: answer-correct soft mint tint
      rgb555(185, 28, 28),   // red: answer-wrong crimson red
      rgb555(254, 226, 226), // redBg: answer-wrong soft blush tint
      rgb555(255, 255, 255), // inverted ink on solid primary/positive/alert buttons
      rgb555(255, 255, 255), // inverted ink on solid secondary buttons
      rgb555(4, 120, 87),    // barMastered: Deep Emerald (State 3)
      rgb555(2, 132, 199),   // barKnown: Sky Blue (State 2)
      rgb555(180, 83, 9),    // barFamiliar: Deep Amber (State 1)
      rgb555(216, 216, 216), // barNew: Neutral light track (State 0)
  };
}

struct Rect {
  int x = 0;
  int y = 0;
  int w = 0;
  int h = 0;

  bool contains(int px, int py) const {
    return px >= x && px < (x + w) && py >= y && py < (y + h);
  }
};

enum class MasteryStatus : uint8_t { New = 0, Learning = 1, Mastered = 2 };
enum class PromptType : uint8_t { Pick = 0, Write = 1 };
enum class FilterScope : uint8_t {
  All = 0,
  Category = 1,
  Due = 2,
  Learning = 3,
  NewOnly = 4,
  Leeches = 5,
  Unmastered = 6,
  Missed = 7,
};
enum class StatusSubFilter : uint8_t { All = 0, Learning = 1, NewOnly = 2, Unmastered = 3 };
enum class AudioReadMode : uint8_t { Word = 0, Sentence = 1, Both = 2 };
enum class AudioSpeedMode : uint8_t { UltraSlow = 0, Slow = 1, Normal = 2 };
enum class RandomnessMode : uint8_t { Adaptive = 0, Balanced = 1, Pure = 2 };
enum class VerbDisplayForm : uint8_t { Basic = 0, Present = 1, Past = 2 };

struct AppSettings {
  bool darkTheme = true;
  bool showRomanization = false;
  bool autoPlayAudio = false;
  bool sentenceMeaningHelp = true;
  bool largeText = false;
  AudioReadMode audioReadMode = AudioReadMode::Both;
  AudioSpeedMode audioSpeed = AudioSpeedMode::Normal;
  RandomnessMode randomnessMode = RandomnessMode::Balanced;
  VerbDisplayForm verbDisplayForm = VerbDisplayForm::Basic;
  uint8_t sessionCardCount = 15; // 0 = All
};

struct SessionFilter {
  FilterScope scope = FilterScope::All;
  uint16_t categoryMask = 0; // bitmask of up to 16 categories
  StatusSubFilter statusFilter = StatusSubFilter::All;
};

struct WordProgress {
  uint32_t idHash = 0;
  uint8_t masteryState = 0;         // 0: Unseen, 1: Familiar/Relearning, 2: Known, 3: Mastered
  uint8_t streak = 0;               // Consecutive correct answers
  uint8_t lapses = 0;               // Times failed AFTER reaching state >= 2
  uint8_t isLeech = 0;              // 1 if lapses >= 5
  uint16_t easeFactorX100 = 250;    // SM-2 EF * 100 (default 250 = 2.50, floor 130 = 1.30)
  uint16_t intervalDays = 0;        // Days until next SRS review
  uint32_t nextReviewSec = 0;       // UTC epoch seconds (DS RTC) for next review
  uint32_t avgResponseMs = 0;       // EMA response latency in ms
  uint16_t distinctCorrectDays = 0; // Distinct calendar days answered correctly
  uint16_t lastCorrectDayNum = 0;   // epochDay (nowSec / 86400) of last correct answer
  uint32_t confusedIds[4] = {0, 0, 0, 0};
  uint16_t seenCount = 0;
  uint16_t correctCount = 0;
  uint16_t wrongCount = 0;
  MasteryStatus status = MasteryStatus::New;
  uint8_t _pad = 0;
};

struct LearnAttemptInput {
  uint32_t idHash = 0;
  PromptType promptType = PromptType::Pick;
  bool correct = false;
  uint32_t responseMs = 0;
  bool wasTypoTolerance = false;
  uint32_t confusedWithHash = 0;
  uint32_t nowSec = 0;
};

struct LearnAttemptOutcome {
  WordProgress previous{};
  WordProgress next{};
  bool hesitant = false;
  bool newlyFlaggedLeech = false;
  bool demotedToPick = false;
};

struct VocabEntry {
  uint16_t index = 0;
  uint32_t idHash = 0;
  uint16_t categoryId = 0;
  uint16_t subcategoryId = 0;
  std::string english;
  std::string korean;
  std::string baseKorean;
  std::string romanization;
  std::string presentPolite;
  std::string pastPolite;
  std::string exampleKo;
  std::string exampleEn;
  std::string category;
  std::string subcategory;
};

struct CategoryStats {
  int fullyMastered = 0; // state 3, intervalDays >= 21, distinctCorrectDays >= 3
  int learned = 0;       // state 3, not yet fully mastered
  int mastered = 0;      // learned + fullyMastered
  int known = 0;         // state 2
  int familiar = 0;      // state 1
  int learning = 0;      // state 1 + state 2
  int fresh = 0;         // state 0
  int due = 0;           // state 3 && nextReviewSec <= now
  int leeches = 0;       // isLeech != 0
  int total = 0;
  int percentage() const { return total > 0 ? (mastered * 100 + total / 2) / total : 0; }
};

struct SessionSummary {
  std::string gameTitle;
  int totalQuestions = 0;
  int correctCount = 0;
  int wrongCount = 0;
  int bestStreak = 0;
  std::vector<uint16_t> missedIndices;
};

} // namespace hangu

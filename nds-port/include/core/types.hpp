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
};

inline ThemePalette getPalette(bool dark) {
  if (dark) {
    return ThemePalette{
        rgb555(19, 21, 24),    // canvas #131518
        rgb555(27, 31, 36),    // surface #1b1f24
        rgb555(34, 39, 46),    // surfaceAlt #22272e
        rgb555(46, 52, 61),    // border #2e343d
        rgb555(68, 76, 88),    // borderStrong
        rgb555(245, 244, 240), // text
        rgb555(156, 163, 175), // textMuted
        rgb555(45, 212, 191),  // teal #2dd4bf
        rgb555(19, 54, 52),    // tealBg
        rgb555(251, 191, 36),  // amber
        rgb555(66, 42, 12),    // amberBg
        rgb555(52, 211, 153),  // emerald
        rgb555(14, 56, 40),    // emeraldBg
        rgb555(248, 113, 113), // red
        rgb555(72, 22, 24),    // redBg
        rgb555(255, 255, 255),
        rgb555(19, 21, 24),
    };
  }
  return ThemePalette{
      rgb555(244, 241, 234), // canvas #f4f1ea
      rgb555(253, 251, 247), // surface #fdfbf7
      rgb555(235, 230, 220), // surfaceAlt #ebe6dc
      rgb555(214, 208, 196), // border #d6d0c4
      rgb555(184, 176, 162), // borderStrong
      rgb555(28, 25, 23),    // text #1c1917
      rgb555(108, 102, 94),  // textMuted
      rgb555(15, 118, 110),  // teal #0f766e
      rgb555(225, 244, 241), // tealBg
      rgb555(180, 83, 9),    // amber #b45309
      rgb555(254, 243, 199), // amberBg
      rgb555(4, 120, 87),    // emerald
      rgb555(209, 250, 229), // emeraldBg
      rgb555(185, 28, 28),   // red
      rgb555(254, 226, 226), // redBg
      rgb555(255, 255, 255),
      rgb555(28, 25, 23),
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

#pragma once

#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace hangu {

struct HangulParts {
  bool valid = false;
  int initialIdx = -1; // 0..18
  int medialIdx = -1;  // 0..20
  int finalIdx = 0;    // 0..27 (0 = no batchim)
  const char* medialUtf8 = "";
  const char* finalUtf8 = "";
};

HangulParts decomposeHangulCodepoint(uint32_t cp);
uint32_t composeHangulCodepoint(int initialIdx, int medialIdx, int finalIdx);

struct WriteMatchResult {
  bool correct = false;
  bool typoWarning = false;
};

std::string normalizeKoreanAnswer(std::string_view text);
std::string normalizeKoreanForCompare(std::string_view text);
int levenshteinCodepoints(const std::vector<uint32_t>& a, const std::vector<uint32_t>& b);
WriteMatchResult evaluateKoreanWriteAnswer(std::string_view attempt,
                                           std::string_view expected,
                                           const std::vector<std::string>& acceptedVariants = {},
                                           bool allowTypoTolerance = true);
bool isKoreanWriteMatch(std::string_view attempt,
                        std::string_view expected,
                        const std::vector<std::string>& acceptedVariants = {});

/**
 * Full 2-bulsik (두벌식) Hangul composition engine for Nintendo DS touch keyboard.
 * Supports initial consonants, compound vowels (ㅘ, ㅙ, ㅚ, ㅝ, ㅞ, ㅟ, ㅢ),
 * compound final batchim (ㄳ, ㄵ, ㄶ, ㄺ, ㄻ, ㄼ, ㄽ, ㄾ, ㄿ, ㅀ, ㅄ),
 * automatic syllable re-splitting when typing a vowel after a batchim,
 * and jamo-by-jamo backspace!
 */
class HangulIme {
public:
  void clear();
  void setText(std::string_view utf8);
  void inputJamo(uint32_t compatJamo);
  void inputChar(uint32_t cp); // Space, digits, punctuation, Latin
  void backspace();
  void commit();
  void revealNextChar(std::string_view expected,
                      const std::vector<std::string>& acceptedVariants = {});

  std::string text() const;
  bool empty() const;

private:
  std::vector<uint32_t> committed_;
  int cho_ = -1;
  int jung_ = -1;
  int jong_ = 0;

  void flushComposing();
};

} // namespace hangu

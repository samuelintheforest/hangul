#include "core/hangul_ime.hpp"
#include "core/utf8.hpp"
#include <algorithm>
#include <cctype>

namespace hangu {

namespace {

constexpr uint32_t kHangulBase = 0xAC00u;
constexpr uint32_t kHangulEnd = 0xD7A3u;

constexpr const char* kMedials[21] = {
    "ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅘ", "ㅙ",
    "ㅚ", "ㅛ", "ㅜ", "ㅝ", "ㅞ", "ㅟ", "ㅠ", "ㅡ", "ㅢ", "ㅣ",
};

constexpr const char* kFinals[28] = {
    "", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ",
    "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
};

// Compatibility Jamo -> Initial (Choseong) index 0..18 (-1 if not an initial)
int jamoToCho(uint32_t cp) {
  static constexpr uint32_t kChoTable[19] = {
      0x3131, 0x3132, 0x3134, 0x3137, 0x3138, 0x3139, 0x3141, 0x3142, 0x3143, 0x3145,
      0x3146, 0x3147, 0x3148, 0x3149, 0x314A, 0x314B, 0x314C, 0x314D, 0x314E,
  };
  for (int i = 0; i < 19; ++i) {
    if (kChoTable[i] == cp) return i;
  }
  return -1;
}

uint32_t choToJamo(int cho) {
  static constexpr uint32_t kChoTable[19] = {
      0x3131, 0x3132, 0x3134, 0x3137, 0x3138, 0x3139, 0x3141, 0x3142, 0x3143, 0x3145,
      0x3146, 0x3147, 0x3148, 0x3149, 0x314A, 0x314B, 0x314C, 0x314D, 0x314E,
  };
  return (cho >= 0 && cho < 19) ? kChoTable[cho] : 0;
}

// Compatibility Jamo -> Medial (Jungseong) index 0..20 (-1 if not vowel)
int jamoToJung(uint32_t cp) {
  if (cp >= 0x314Fu && cp <= 0x3163u) {
    return static_cast<int>(cp - 0x314Fu);
  }
  return -1;
}

// Compatibility Jamo -> Single Final (Jongseong) index 1..27 (0 if invalid as single final)
int jamoToJong(uint32_t cp) {
  static constexpr uint32_t kJongTable[28] = {
      0,      0x3131, 0x3132, 0x3133, 0x3134, 0x3135, 0x3136, 0x3137, 0x3139, 0x313A,
      0x313B, 0x313C, 0x313D, 0x313E, 0x313F, 0x3140, 0x3141, 0x3142, 0x3144, 0x3145,
      0x3146, 0x3147, 0x3148, 0x314A, 0x314B, 0x314C, 0x314D, 0x314E,
  };
  for (int i = 1; i < 28; ++i) {
    if (kJongTable[i] == cp) return i;
  }
  return 0;
}

// Combine two vowels into a compound vowel (e.g. ㅗ + ㅏ -> ㅘ)
int combineJung(int first, int second) {
  if (first == 8) { // ㅗ
    if (second == 0) return 9;  // ㅘ
    if (second == 1) return 10; // ㅙ
    if (second == 20) return 11; // ㅚ
  } else if (first == 13) { // ㅜ
    if (second == 4) return 14;  // ㅝ
    if (second == 5) return 15;  // ㅞ
    if (second == 20) return 16; // ㅟ
  } else if (first == 18 && second == 20) { // ㅡ + ㅣ -> ㅢ
    return 19;
  }
  return -1;
}

// Split compound vowel back to base vowel on backspace (-1 if not compound)
int splitJungFirst(int jung) {
  switch (jung) {
    case 9: case 10: case 11: return 8;   // ㅗ
    case 14: case 15: case 16: return 13; // ㅜ
    case 19: return 18;                   // ㅡ
    default: return -1;
  }
}

// Combine two final consonants into a double batchim (0 if cannot combine)
int combineJong(int first, int second) {
  if (first == 1 && second == 19) return 3;   // ㄱ+ㅅ=ㄳ
  if (first == 4 && second == 22) return 5;   // ㄴ+ㅈ=ㄵ
  if (first == 4 && second == 27) return 6;   // ㄴ+ㅎ=ㄶ
  if (first == 8 && second == 1) return 9;    // ㄹ+ㄱ=ㄺ
  if (first == 8 && second == 16) return 10;  // ㄹ+ㅁ=ㄻ
  if (first == 8 && second == 17) return 11;  // ㄹ+ㅂ=ㄼ
  if (first == 8 && second == 19) return 12;  // ㄹ+ㅅ=ㄽ
  if (first == 8 && second == 25) return 13;  // ㄹ+ㅌ=ㄾ
  if (first == 8 && second == 26) return 14;  // ㄹ+ㅍ=ㄿ
  if (first == 8 && second == 27) return 15;  // ㄹ+ㅎ=ㅀ
  if (first == 17 && second == 19) return 18; // ㅂ+ㅅ=ㅄ
  return 0;
}

// Split double batchim -> {remainingJong, movedToNextCho}; if single batchim -> {0, movedCho}
std::pair<int, int> splitJongForVowel(int jong) {
  switch (jong) {
    case 3:  return {1, 9};   // ㄳ -> ㄱ, ㅅ
    case 5:  return {4, 12};  // ㄵ -> ㄴ, ㅈ
    case 6:  return {4, 18};  // ㄶ -> ㄴ, ㅎ
    case 9:  return {8, 0};   // ㄺ -> ㄹ, ㄱ
    case 10: return {8, 6};   // ㄻ -> ㄹ, ㅁ
    case 11: return {8, 7};   // ㄼ -> ㄹ, ㅂ
    case 12: return {8, 9};   // ㄽ -> ㄹ, ㅅ
    case 13: return {8, 16};  // ㄾ -> ㄹ, ㅌ
    case 14: return {8, 17};  // ㄿ -> ㄹ, ㅍ
    case 15: return {8, 18};  // ㅀ -> ㄹ, ㅎ
    case 18: return {17, 9};  // ㅄ -> ㅂ, ㅅ
    default: break;
  }
  // Single final -> map jong index to cho index
  static constexpr int kJongToCho[28] = {
      -1, 0, 1, -1, 2, -1, -1, 3, 5, -1, -1, -1, -1, -1,
      -1, -1, 6, 7, -1, 9, 10, 11, 12, 14, 15, 16, 17, 18,
  };
  return {0, (jong > 0 && jong < 28) ? kJongToCho[jong] : -1};
}

bool isTrailingPunct(char c) {
  return c == '.' || c == '?' || c == '!' || c == ',' || c == '\'' || c == '"';
}

} // namespace

HangulParts decomposeHangulCodepoint(uint32_t cp) {
  HangulParts p{};
  if (cp < kHangulBase || cp > kHangulEnd) return p;
  uint32_t off = cp - kHangulBase;
  p.valid = true;
  p.finalIdx = static_cast<int>(off % 28u);
  p.medialIdx = static_cast<int>(((off - p.finalIdx) / 28u) % 21u);
  p.initialIdx = static_cast<int>((off - p.finalIdx) / 28u / 21u);
  p.medialUtf8 = kMedials[p.medialIdx];
  p.finalUtf8 = kFinals[p.finalIdx];
  return p;
}

uint32_t composeHangulCodepoint(int initialIdx, int medialIdx, int finalIdx) {
  return kHangulBase + static_cast<uint32_t>((initialIdx * 21 + medialIdx) * 28 + finalIdx);
}

std::string normalizeKoreanAnswer(std::string_view text) {
  std::string out;
  out.reserve(text.size());
  bool prevSpace = true;
  for (char c : text) {
    if (c == ' ' || c == '\t' || c == '\r' || c == '\n') {
      if (!prevSpace) {
        out.push_back(' ');
        prevSpace = true;
      }
    } else {
      out.push_back(c);
      prevSpace = false;
    }
  }
  while (!out.empty() && (out.back() == ' ' || isTrailingPunct(out.back()))) {
    out.pop_back();
  }
  return out;
}

std::string normalizeKoreanForCompare(std::string_view text) {
  std::string norm = normalizeKoreanAnswer(text);
  std::string out;
  out.reserve(norm.size());
  for (unsigned char c : norm) {
    if (c == ',') continue;
    if (c >= 'A' && c <= 'Z') {
      out.push_back(static_cast<char>(c - 'A' + 'a'));
    } else {
      out.push_back(static_cast<char>(c));
    }
  }
  return out;
}

int levenshteinCodepoints(const std::vector<uint32_t>& a, const std::vector<uint32_t>& b) {
  const size_t m = a.size();
  const size_t n = b.size();
  if (m == 0) return static_cast<int>(n);
  if (n == 0) return static_cast<int>(m);

  std::vector<int> prev(n + 1), curr(n + 1);
  for (size_t j = 0; j <= n; ++j) prev[j] = static_cast<int>(j);

  for (size_t i = 1; i <= m; ++i) {
    curr[0] = static_cast<int>(i);
    for (size_t j = 1; j <= n; ++j) {
      int cost = (a[i - 1] == b[j - 1]) ? 0 : 1;
      curr[j] = std::min({prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost});
    }
    std::swap(prev, curr);
  }
  return prev[n];
}

WriteMatchResult evaluateKoreanWriteAnswer(std::string_view attempt,
                                           std::string_view expected,
                                           const std::vector<std::string>& acceptedVariants,
                                           bool allowTypoTolerance) {
  std::string normAttempt = normalizeKoreanForCompare(attempt);
  if (normAttempt.empty()) return {false, false};

  std::vector<std::string> targets;
  std::string normExp = normalizeKoreanForCompare(expected);
  if (!normExp.empty()) targets.push_back(normExp);
  for (const auto& v : acceptedVariants) {
    std::string nv = normalizeKoreanForCompare(v);
    if (!nv.empty()) targets.push_back(nv);
  }

  for (const auto& t : targets) {
    if (t == normAttempt) return {true, false};
  }

  if (allowTypoTolerance) {
    auto attCps = utf8ToCodepoints(normAttempt);
    for (const auto& t : targets) {
      auto tarCps = utf8ToCodepoints(t);
      if (tarCps.size() >= 5 && levenshteinCodepoints(attCps, tarCps) <= 1) {
        return {true, true};
      }
    }
  }

  return {false, false};
}

bool isKoreanWriteMatch(std::string_view attempt,
                        std::string_view expected,
                        const std::vector<std::string>& acceptedVariants) {
  return evaluateKoreanWriteAnswer(attempt, expected, acceptedVariants, false).correct;
}

void HangulIme::clear() {
  committed_.clear();
  cho_ = -1;
  jung_ = -1;
  jong_ = 0;
}

void HangulIme::setText(std::string_view utf8) {
  clear();
  committed_ = utf8ToCodepoints(utf8);
}

void HangulIme::flushComposing() {
  if (cho_ >= 0 && jung_ >= 0) {
    committed_.push_back(composeHangulCodepoint(cho_, jung_, jong_));
  } else if (cho_ >= 0) {
    committed_.push_back(choToJamo(cho_));
  } else if (jung_ >= 0) {
    committed_.push_back(static_cast<uint32_t>(0x314F + jung_));
  }
  cho_ = -1;
  jung_ = -1;
  jong_ = 0;
}

void HangulIme::commit() {
  flushComposing();
}

void HangulIme::inputChar(uint32_t cp) {
  flushComposing();
  committed_.push_back(cp);
}

void HangulIme::inputJamo(uint32_t jamo) {
  int asCho = jamoToCho(jamo);
  int asJung = jamoToJung(jamo);

  if (asJung >= 0) {
    // Vowel input
    if (cho_ < 0 && jung_ < 0) {
      jung_ = asJung;
    } else if (cho_ >= 0 && jung_ < 0) {
      jung_ = asJung;
    } else if (cho_ >= 0 && jung_ >= 0 && jong_ == 0) {
      int comb = combineJung(jung_, asJung);
      if (comb >= 0) {
        jung_ = comb;
      } else {
        flushComposing();
        jung_ = asJung;
      }
    } else if (cho_ >= 0 && jung_ >= 0 && jong_ > 0) {
      // Move final consonant (or 2nd part of double batchim) to next syllable's initial!
      auto [remainJong, nextCho] = splitJongForVowel(jong_);
      committed_.push_back(composeHangulCodepoint(cho_, jung_, remainJong));
      cho_ = nextCho;
      jung_ = asJung;
      jong_ = 0;
    } else {
      // Standalone vowel followed by vowel
      int comb = combineJung(jung_, asJung);
      if (comb >= 0) {
        jung_ = comb;
      } else {
        flushComposing();
        jung_ = asJung;
      }
    }
    return;
  }

  if (asCho >= 0) {
    // Consonant input
    if (cho_ < 0 && jung_ < 0) {
      cho_ = asCho;
    } else if (cho_ >= 0 && jung_ < 0) {
      flushComposing();
      cho_ = asCho;
    } else if (cho_ >= 0 && jung_ >= 0 && jong_ == 0) {
      int asJong = jamoToJong(jamo);
      if (asJong > 0) {
        jong_ = asJong;
      } else {
        flushComposing();
        cho_ = asCho;
      }
    } else if (cho_ >= 0 && jung_ >= 0 && jong_ > 0) {
      int asJong = jamoToJong(jamo);
      int comb = asJong > 0 ? combineJong(jong_, asJong) : 0;
      if (comb > 0) {
        jong_ = comb;
      } else {
        flushComposing();
        cho_ = asCho;
      }
    } else {
      flushComposing();
      cho_ = asCho;
    }
  }
}

void HangulIme::backspace() {
  if (jong_ > 0) {
    auto [remainJong, _] = splitJongForVowel(jong_);
    jong_ = remainJong;
    return;
  }
  if (jung_ >= 0) {
    int base = splitJungFirst(jung_);
    if (base >= 0) {
      jung_ = base;
    } else {
      jung_ = -1;
    }
    return;
  }
  if (cho_ >= 0) {
    cho_ = -1;
    return;
  }
  if (!committed_.empty()) {
    committed_.pop_back();
  }
}

void HangulIme::revealNextChar(std::string_view expected,
                               const std::vector<std::string>& acceptedVariants) {
  std::string current = normalizeKoreanAnswer(text());
  std::string primary = normalizeKoreanAnswer(expected);

  std::string chosen = primary;
  if (!current.empty()) {
    if (primary.rfind(current, 0) != 0) {
      for (const auto& v : acceptedVariants) {
        std::string nv = normalizeKoreanAnswer(v);
        if (!nv.empty() && nv.rfind(current, 0) == 0) {
          chosen = nv;
          break;
        }
      }
    }
  }

  auto curCps = utf8ToCodepoints(current);
  auto expCps = utf8ToCodepoints(chosen);
  size_t pref = 0;
  while (pref < curCps.size() && pref < expCps.size() && curCps[pref] == expCps[pref]) {
    pref++;
  }
  if (pref < expCps.size()) {
    std::vector<uint32_t> nextCps(expCps.begin(), expCps.begin() + pref + 1);
    setText(codepointsToUtf8(nextCps));
  }
}

std::string HangulIme::text() const {
  std::vector<uint32_t> cps = committed_;
  if (cho_ >= 0 && jung_ >= 0) {
    cps.push_back(composeHangulCodepoint(cho_, jung_, jong_));
  } else if (cho_ >= 0) {
    cps.push_back(choToJamo(cho_));
  } else if (jung_ >= 0) {
    cps.push_back(static_cast<uint32_t>(0x314F + jung_));
  }
  return codepointsToUtf8(cps);
}

bool HangulIme::empty() const {
  return committed_.empty() && cho_ < 0 && jung_ < 0;
}

} // namespace hangu

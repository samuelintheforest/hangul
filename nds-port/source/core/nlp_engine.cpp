#include "core/nlp_engine.hpp"
#include "core/hangul_ime.hpp"
#include "core/utf8.hpp"
#include <algorithm>
#include <set>
#include <unordered_set>

namespace hangu {

namespace {

bool endsWith(std::string_view s, std::string_view suffix) {
  return s.size() >= suffix.size() && s.substr(s.size() - suffix.size()) == suffix;
}

bool startsWith(std::string_view s, std::string_view prefix) {
  return s.size() >= prefix.size() && s.substr(0, prefix.size()) == prefix;
}

std::string replaceFirst(const std::string& s, std::string_view from, std::string_view to) {
  size_t pos = s.find(from);
  if (pos == std::string::npos) return s;
  return s.substr(0, pos) + std::string(to) + s.substr(pos + from.size());
}

std::string toLowerAscii(std::string_view s) {
  std::string out(s);
  for (char& c : out) {
    if (c >= 'A' && c <= 'Z') c = static_cast<char>(c - 'A' + 'a');
  }
  return out;
}

struct ParticleRule {
  const char* suffix;
  const char* meaning;
};

constexpr ParticleRule kParticleRules[] = {
    {"이에요", "is / am / are (after consonant)"},
    {"예요", "is / am / are (after vowel)"},
    {"에서", "at / in (action location) or from"},
    {"에게", "to / for (person)"},
    {"까지", "to / until"},
    {"부터", "from / starting at"},
    {"하고", "and / with"},
    {"으로", "toward / by means of (consonant)"},
    {"로", "toward / by means of (vowel/ㄹ)"},
    {"은", "topic marker (consonant)"},
    {"는", "topic marker (vowel)"},
    {"이", "subject marker (consonant)"},
    {"가", "subject marker (vowel)"},
    {"을", "object marker (consonant)"},
    {"를", "object marker (vowel)"},
    {"에", "at / in / to (time or static place)"},
    {"도", "also / too"},
    {"의", "possessive ('s)"},
    {"와", "and / with (vowel)"},
    {"과", "and / with (consonant)"},
    {"만", "only / just"},
    {"요", "polite sentence ending"},
};

struct SuppWord {
  const char* surface;
  const char* root;
  const char* meaning;
  const char* tense;
};

constexpr SuppWord kSuppWords[] = {
    {"가요", "가다", "go", "Present polite"},
    {"갔어요", "가다", "go", "Past polite"},
    {"많아요", "많다", "many / a lot", "Present polite"},
    {"아니에요", "아니다", "to not be", "Present polite"},
    {"보세요", "보다", "see / look", "Polite request"},
    {"오세요", "오다", "come", "Polite request"},
    {"주세요", "주다", "give (please give)", "Polite request"},
    {"한", "하나", "one (before counter)", ""},
    {"두", "둘", "two (before counter)", ""},
    {"세", "셋", "three (before counter)", ""},
    {"네", "넷", "four (before counter)", ""},
    {"스무", "스물", "twenty (before counter)", ""},
    {"열한", "열하나", "eleven (before counter)", ""},
    {"열두", "열둘", "twelve (before counter)", ""},
    {"개", "개", "general item counter", ""},
    {"천", "천", "thousand (1,000)", ""},
    {"아름다운", "아름답다", "beautiful", "Adjective modifier"},
    {"예쁜", "예쁘다", "pretty", "Adjective modifier"},
    {"맛있는", "맛있다", "delicious", "Adjective modifier"},
    {"재미있는", "재미있다", "fun / interesting", "Adjective modifier"},
};

bool lookupExactVocab(std::string_view token, const std::vector<VocabEntry>& vocab, MorphemeResolution& out) {
  for (const auto& e : vocab) {
    if (e.korean == token || e.baseKorean == token) {
      out.matched = true;
      out.rootKorean = e.baseKorean.empty() ? e.korean : e.baseKorean;
      out.rootMeaning = e.english;
      out.romanization = e.romanization;
      return true;
    }
    if (!e.presentPolite.empty() && e.presentPolite == token) {
      out.matched = true;
      out.rootKorean = e.baseKorean.empty() ? e.korean : e.baseKorean;
      out.rootMeaning = e.english;
      out.romanization = e.romanization;
      out.tenseNote = "Present polite";
      return true;
    }
    if (!e.pastPolite.empty() && e.pastPolite == token) {
      out.matched = true;
      out.rootKorean = e.baseKorean.empty() ? e.korean : e.baseKorean;
      out.rootMeaning = e.english;
      out.romanization = e.romanization;
      out.tenseNote = "Past polite";
      return true;
    }
  }
  for (const auto& sw : kSuppWords) {
    if (token == sw.surface) {
      out.matched = true;
      out.rootKorean = sw.root;
      out.rootMeaning = sw.meaning;
      out.tenseNote = sw.tense;
      return true;
    }
  }
  return false;
}

} // namespace

std::string sinoNumberToKorean(int n) {
  static constexpr const char* kDigits[10] = {
      "", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구",
  };
  if (n == 0) return "영";
  if (n < 0 || n > 9999) return std::to_string(n);
  int th = n / 1000;
  int hu = (n % 1000) / 100;
  int te = (n % 100) / 10;
  int on = n % 10;
  std::string out;
  if (th > 0) out += (th == 1 ? "" : std::string(kDigits[th])) + "천";
  if (hu > 0) out += (hu == 1 ? "" : std::string(kDigits[hu])) + "백";
  if (te > 0) out += (te == 1 ? "" : std::string(kDigits[te])) + "십";
  if (on > 0) out += kDigits[on];
  return out;
}

ConjugationAnalysis analyzeConjugation(const VocabEntry& entry) {
  ConjugationAnalysis res;
  res.dictionaryForm = entry.baseKorean.empty() ? entry.korean : entry.baseKorean;
  res.presentPolite = entry.presentPolite;
  res.pastPolite = entry.pastPolite;

  std::string stem = endsWith(res.dictionaryForm, "다")
                         ? res.dictionaryForm.substr(0, res.dictionaryForm.size() - 3)
                         : res.dictionaryForm;
  auto stemCps = utf8ToCodepoints(stem);
  HangulParts parts = stemCps.empty() ? HangulParts{} : decomposeHangulCodepoint(stemCps.back());

  res.ruleId = "regular-dark";
  res.ruleBadge = "Regular 어요";
  res.explanation = "Other stem vowel takes -어요 / -었어요.";

  if (endsWith(res.dictionaryForm, "하다")) {
    res.ruleId = "hada";
    res.ruleBadge = "하다 → 해요";
    res.explanation = "하다 contracts into 해요 (past: 했어요).";
  } else if (res.dictionaryForm == "어떻다") {
    res.ruleId = "hieut-irregular";
    res.ruleBadge = "ㅎ-irregular";
    res.explanation = "ㅎ drops before vowel: 어떻다 → 어때요.";
  } else if (endsWith(stem, "르") && res.presentPolite.find("라요") != std::string::npos) {
    res.ruleId = "reu-irregular";
    res.ruleBadge = "르-irregular";
    res.explanation = "ㅡ drops + extra ㄹ: 다르다 → 달라요.";
  } else if (parts.valid && std::string_view(parts.finalUtf8) == "ㅂ" &&
             (res.presentPolite.find("워요") != std::string::npos ||
              res.presentPolite.find("와요") != std::string::npos)) {
    res.ruleId = "bieup-irregular";
    res.ruleBadge = "ㅂ-irregular";
    res.explanation = "ㅂ → 우 + 어요 = 워요: " + res.dictionaryForm + " → " + res.presentPolite;
  } else if (parts.valid && std::string_view(parts.finalUtf8) == "ㄷ" &&
             res.presentPolite.find("어요") != std::string::npos && !startsWith(res.presentPolite, stem)) {
    res.ruleId = "digeut-irregular";
    res.ruleBadge = "ㄷ-irregular";
    res.explanation = "Final ㄷ changes to ㄹ before vowel: " + res.dictionaryForm + " → " + res.presentPolite;
  } else if (parts.valid && std::string_view(parts.medialUtf8) == "ㅡ" && parts.finalIdx == 0) {
    res.ruleId = "eu-drop";
    res.ruleBadge = "ㅡ-drop";
    res.explanation = "Vowel ㅡ drops before -아/어요: " + res.dictionaryForm + " → " + res.presentPolite;
  } else if (parts.valid && std::string_view(parts.finalUtf8) == "ㄹ") {
    res.ruleId = "rieul-stem";
    bool bright = std::string_view(parts.medialUtf8) == "ㅏ" || std::string_view(parts.medialUtf8) == "ㅗ";
    res.ruleBadge = bright ? "Regular 아요" : "Regular 어요";
    res.explanation = "ㄹ stays before -아요/-어요: " + res.dictionaryForm + " → " + res.presentPolite;
  } else if (parts.valid && parts.finalIdx == 0) {
    std::string_view m(parts.medialUtf8);
    if (m == "ㅏ" || m == "ㅗ" || m == "ㅜ" || m == "ㅣ" || m == "ㅕ" || m == "ㅐ") {
      res.ruleId = "vowel-contraction";
      if (m == "ㅏ") res.ruleBadge = "ㅏ contraction";
      else if (m == "ㅗ") res.ruleBadge = "ㅗ → 와요";
      else if (m == "ㅜ") res.ruleBadge = "ㅜ → 워요";
      else if (m == "ㅣ") res.ruleBadge = "ㅣ → 여요";
      else res.ruleBadge = "Vowel merge";
      res.explanation = "Open vowel merges smoothly: " + res.dictionaryForm + " → " + res.presentPolite;
    }
  } else if (parts.valid &&
             (std::string_view(parts.medialUtf8) == "ㅏ" || std::string_view(parts.medialUtf8) == "ㅗ")) {
    res.ruleId = "regular-bright";
    res.ruleBadge = "Regular 아요";
    res.explanation = "Bright vowel (ㅏ/ㅗ) takes -아요 / -았어요.";
  }

  return res;
}

std::vector<std::string> generateConjugationDistractors(
    const VocabEntry& entry,
    bool targetPast,
    const std::vector<const VocabEntry*>& allConjugatable,
    FastRng& rng) {
  const std::string& correct = targetPast ? entry.pastPolite : entry.presentPolite;
  const std::string& otherTense = targetPast ? entry.presentPolite : entry.pastPolite;
  std::string dict = entry.baseKorean.empty() ? entry.korean : entry.baseKorean;
  std::string stem = endsWith(dict, "다") ? dict.substr(0, dict.size() - 3) : dict;
  const char* suffix = targetPast ? "었어요" : "어요";
  const char* brightSuffix = targetPast ? "았어요" : "아요";

  std::set<std::string> cands;
  cands.insert(stem + suffix);
  cands.insert(stem + brightSuffix);
  if (!otherTense.empty() && otherTense != correct) cands.insert(otherTense);

  if (correct.find("워요") != std::string::npos) cands.insert(replaceFirst(correct, "워요", "와요"));
  if (correct.find("웠어요") != std::string::npos) cands.insert(replaceFirst(correct, "웠어요", "왔어요"));
  if (correct.find("와요") != std::string::npos) cands.insert(replaceFirst(correct, "와요", "워요"));
  if (correct.find("왔어요") != std::string::npos) cands.insert(replaceFirst(correct, "왔어요", "웠어요"));
  if (correct.find("해요") != std::string::npos) cands.insert(replaceFirst(correct, "해요", "하요"));
  if (correct.find("했어요") != std::string::npos) cands.insert(replaceFirst(correct, "했어요", "하었어요"));
  if (correct.find("라요") != std::string::npos) cands.insert(replaceFirst(correct, "라요", "르어요"));
  if (correct.find("랐어요") != std::string::npos) cands.insert(replaceFirst(correct, "랐어요", "르었어요"));
  if (correct.find("어요") != std::string::npos) cands.insert(replaceFirst(correct, "어요", "아요"));
  if (correct.find("아요") != std::string::npos) cands.insert(replaceFirst(correct, "아요", "어요"));
  if (correct.find("었어요") != std::string::npos) cands.insert(replaceFirst(correct, "었어요", "았어요"));
  if (correct.find("았어요") != std::string::npos) cands.insert(replaceFirst(correct, "았어요", "었어요"));

  cands.erase(correct);
  std::vector<std::string> picked;
  for (const auto& c : cands) {
    if (c.size() > 1 && c != correct) picked.push_back(c);
  }
  picked = rng.shuffled(picked);

  if (picked.size() < 3) {
    for (const VocabEntry* other : rng.shuffled(allConjugatable)) {
      const std::string& val = targetPast ? other->pastPolite : other->presentPolite;
      if (!val.empty() && val != correct &&
          std::find(picked.begin(), picked.end(), val) == picked.end()) {
        picked.push_back(val);
        if (picked.size() >= 3) break;
      }
    }
  }
  if (picked.size() > 3) picked.resize(3);
  return picked;
}

std::vector<const VocabEntry*> pickSmartDistractors(
    const VocabEntry& target,
    const std::vector<VocabEntry>& pool,
    int count,
    const std::function<std::string(const VocabEntry&)>& labelSelector,
    FastRng& rng,
    const uint32_t* confusedIds,
    size_t confusedCount) {
  std::string targetLbl = toLowerAscii(labelSelector(target));
  int targetLen = static_cast<int>(utf8ToCodepoints(targetLbl).size());
  std::unordered_set<std::string> used;
  used.insert(targetLbl);

  std::unordered_set<uint32_t> confusedSet;
  std::vector<const VocabEntry*> confusedPool;
  if (confusedIds && confusedCount > 0) {
    for (size_t i = 0; i < confusedCount; ++i) {
      if (confusedIds[i] == 0 || confusedIds[i] == target.idHash) continue;
      if (confusedSet.insert(confusedIds[i]).second) {
        for (const auto& e : pool) {
          if (e.idHash == confusedIds[i] && e.index != target.index) {
            confusedPool.push_back(&e);
            break;
          }
        }
      }
    }
  }

  std::vector<const VocabEntry*> sameSub, sameCat, rest;
  for (const auto& e : pool) {
    if (e.index == target.index || confusedSet.count(e.idHash)) continue;
    if (e.subcategoryId == target.subcategoryId) sameSub.push_back(&e);
    else if (e.categoryId == target.categoryId) sameCat.push_back(&e);
    else rest.push_back(&e);
  }

  auto sortBySimilarLen = [&](std::vector<const VocabEntry*>& list) {
    list = rng.shuffled(list);
    std::stable_sort(list.begin(), list.end(), [&](const VocabEntry* a, const VocabEntry* b) {
      int lenA = static_cast<int>(utf8ToCodepoints(labelSelector(*a)).size());
      int lenB = static_cast<int>(utf8ToCodepoints(labelSelector(*b)).size());
      int diffA = std::abs(lenA - targetLen) / 2;
      int diffB = std::abs(lenB - targetLen) / 2;
      return diffA < diffB;
    });
  };

  sortBySimilarLen(sameSub);
  sortBySimilarLen(sameCat);
  sortBySimilarLen(rest);

  std::vector<const VocabEntry*> picked;
  auto tryAdd = [&](const std::vector<const VocabEntry*>& list) {
    for (const VocabEntry* cand : list) {
      if (static_cast<int>(picked.size()) >= count) return;
      std::string lbl = toLowerAscii(labelSelector(*cand));
      if (lbl.empty() || used.count(lbl)) continue;
      used.insert(lbl);
      picked.push_back(cand);
    }
  };
  tryAdd(confusedPool);
  tryAdd(sameSub);
  tryAdd(sameCat);
  tryAdd(rest);
  return picked;
}

MorphemeResolution resolveToken(std::string_view surface, const std::vector<VocabEntry>& vocab) {
  MorphemeResolution res;
  res.surface = std::string(surface);

  // Strip surrounding ASCII punctuation
  size_t s = 0, e = surface.size();
  auto isPunct = [](char c) {
    return c == '.' || c == ',' || c == '?' || c == '!' || c == '\'' || c == '"' || c == '(' || c == ')';
  };
  while (s < e && isPunct(surface[s])) s++;
  while (e > s && isPunct(surface[e - 1])) e--;
  res.cleanToken = std::string(surface.substr(s, e - s));
  if (res.cleanToken.empty()) return res;

  if (lookupExactVocab(res.cleanToken, vocab, res)) return res;

  // Connective -고
  if (endsWith(res.cleanToken, "고") && res.cleanToken.size() > 3) {
    std::string dict = res.cleanToken.substr(0, res.cleanToken.size() - 3) + "다";
    if (lookupExactVocab(dict, vocab, res)) {
      res.particle = "-고";
      res.particleMeaning = "and / and then";
      return res;
    }
  }

  // Strip single particle (longest first)
  for (const auto& rule : kParticleRules) {
    std::string_view suf(rule.suffix);
    if (endsWith(res.cleanToken, suf) && res.cleanToken.size() > suf.size()) {
      std::string stem = res.cleanToken.substr(0, res.cleanToken.size() - suf.size());
      if (lookupExactVocab(stem, vocab, res)) {
        res.particle = std::string("-") + rule.suffix;
        res.particleMeaning = rule.meaning;
        return res;
      }
      if (endsWith(stem, "들") && stem.size() > 3) {
        std::string singular = stem.substr(0, stem.size() - 3);
        if (lookupExactVocab(singular, vocab, res)) {
          res.particle = std::string("-들-") + rule.suffix;
          res.particleMeaning = std::string("plural + ") + rule.meaning;
          return res;
        }
      }
    }
  }

  return res;
}

} // namespace hangu

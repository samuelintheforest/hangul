#pragma once

#include "core/types.hpp"
#include <cstdint>
#include <functional>
#include <string>
#include <string_view>
#include <vector>

namespace hangu {

struct MorphemeResolution {
  std::string surface;
  std::string cleanToken;
  bool matched = false;
  std::string rootKorean;
  std::string rootMeaning;
  std::string romanization;
  std::string tenseNote;
  std::string particle;
  std::string particleMeaning;
};

struct ConjugationAnalysis {
  std::string ruleId;
  std::string ruleBadge;
  std::string explanation;
  std::string dictionaryForm;
  std::string presentPolite;
  std::string pastPolite;
};

class FastRng {
public:
  explicit FastRng(uint32_t seed = 0x12345678u) : state_(seed ? seed : 0x12345678u) {}
  void reseed(uint32_t s) { state_ = s ? s : 0x12345678u; }
  uint32_t nextU32() {
    uint32_t x = state_;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    state_ = x;
    return x;
  }
  int nextInt(int maxExclusive) {
    return maxExclusive > 0 ? static_cast<int>(nextU32() % static_cast<uint32_t>(maxExclusive)) : 0;
  }
  float nextFloat01() {
    return static_cast<float>(nextU32() & 0xFFFFFFu) / static_cast<float>(0x1000000u);
  }

  template <typename T>
  std::vector<T> shuffled(const std::vector<T>& items) {
    std::vector<T> copy = items;
    for (int i = static_cast<int>(copy.size()) - 1; i > 0; --i) {
      int j = nextInt(i + 1);
      std::swap(copy[i], copy[j]);
    }
    return copy;
  }

private:
  uint32_t state_;
};

std::string sinoNumberToKorean(int n);

ConjugationAnalysis analyzeConjugation(const VocabEntry& entry);

std::vector<std::string> generateConjugationDistractors(
    const VocabEntry& entry,
    bool targetPast,
    const std::vector<const VocabEntry*>& allConjugatable,
    FastRng& rng);

std::vector<const VocabEntry*> pickSmartDistractors(
    const VocabEntry& target,
    const std::vector<VocabEntry>& pool,
    int count,
    const std::function<std::string(const VocabEntry&)>& labelSelector,
    FastRng& rng,
    const uint32_t* confusedIds = nullptr,
    size_t confusedCount = 0);

MorphemeResolution resolveToken(std::string_view surface, const std::vector<VocabEntry>& vocab);

} // namespace hangu

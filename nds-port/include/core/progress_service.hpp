#pragma once

#include "core/nlp_engine.hpp"
#include "core/types.hpp"
#include "core/vocab_store.hpp"
#include <unordered_map>
#include <vector>

namespace hangu {

MasteryStatus computeMasteryStatus(int seenCount, int correctCount, int streak);
const char* getStatusLabel(MasteryStatus status);
std::string getPreferredKoreanText(const VocabEntry& entry, VerbDisplayForm form);
std::string getPreferredSpeechText(const VocabEntry& entry, VerbDisplayForm form);

class ProgressService {
public:
  void loadSave(const char* path);
  bool writeSave(const char* path) const;

  AppSettings& settings() { return settings_; }
  const AppSettings& settings() const { return settings_; }

  SessionFilter& filter() { return filter_; }
  const SessionFilter& filter() const { return filter_; }

  WordProgress getWordProgress(uint32_t idHash) const;
  void recordResult(uint32_t idHash, bool correct);
  void resetProgress();

  std::string preferredKorean(const VocabEntry& entry) const {
    return getPreferredKoreanText(entry, settings_.verbDisplayForm);
  }
  std::string preferredSpeechText(const VocabEntry& entry) const {
    return getPreferredSpeechText(entry, settings_.verbDisplayForm);
  }

  std::vector<const VocabEntry*> filterEntries(const std::vector<VocabEntry>& entries) const;
  std::vector<const VocabEntry*> filterEntries(const std::vector<const VocabEntry*>& entries) const;

  std::vector<const VocabEntry*> selectSessionCards(
      const std::vector<const VocabEntry*>& pool,
      FastRng& rng,
      int overrideCount = -1) const;

  CategoryStats computeStats(const std::vector<const VocabEntry*>& subset) const;
  CategoryStats computeStatsAll(const std::vector<VocabEntry>& all) const;
  int stillLearningCount(const std::vector<VocabEntry>& all) const;
  int recentlyMissedCount(const std::vector<VocabEntry>& all) const;

  bool isDirty() const { return dirty_; }
  void clearDirty() { dirty_ = false; }

private:
  AppSettings settings_{};
  SessionFilter filter_{};
  std::unordered_map<uint32_t, WordProgress> map_;
  bool dirty_ = false;
};

} // namespace hangu

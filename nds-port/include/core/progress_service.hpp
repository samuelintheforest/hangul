#pragma once

#include "core/nlp_engine.hpp"
#include "core/types.hpp"
#include "core/vocab_store.hpp"
#include <unordered_map>
#include <unordered_set>
#include <vector>

namespace hangu {

constexpr uint16_t kDefaultEaseFactorX100 = 250;
constexpr uint16_t kMinEaseFactorX100 = 130;
constexpr uint16_t kMaxEaseFactorX100 = 350;
constexpr uint8_t kLeechLapseThreshold = 5;
constexpr uint32_t kPickHesitationMs = 8000;
constexpr uint32_t kWriteHesitationMs = 12000;
constexpr uint16_t kFullyMasteredIntervalDays = 21;
constexpr uint16_t kFullyMasteredDistinctDays = 3;
constexpr int kMicroRoundBatchSize = 6;
constexpr uint32_t kDaySeconds = 86400u;

MasteryStatus deriveMasteryStatus(uint8_t masteryState);
MasteryStatus computeMasteryStatus(int seenCount, int correctCount, int streak);
bool isFullyMastered(const WordProgress& wp);
bool isSrsDue(const WordProgress& wp, uint32_t nowSec);
const char* getStatusLabel(MasteryStatus status);
const char* getMasteryStateLabel(const WordProgress& wp);
std::string getPreferredKoreanText(const VocabEntry& entry, VerbDisplayForm form);
std::string getPreferredSpeechText(const VocabEntry& entry, VerbDisplayForm form);

LearnAttemptOutcome applyLearnAttempt(const WordProgress& existing, const LearnAttemptInput& input);

class ProgressService {
public:
  void loadSave(const char* path);
  bool writeSave(const char* path) const;

  std::vector<uint8_t> serializeSave() const;
  bool deserializeSave(const uint8_t* data, size_t len, uint32_t* outSaveSeq = nullptr);
  static bool peekSaveHeader(const uint8_t* data, size_t len, size_t* outTotalBytes, uint32_t* outSaveSeq);

  AppSettings& settings() { return settings_; }
  const AppSettings& settings() const { return settings_; }

  SessionFilter& filter() { return filter_; }
  const SessionFilter& filter() const { return filter_; }

  WordProgress getWordProgress(uint32_t idHash) const;

  // Exclusively called by Learn Mode (MatchScene) to drive Mastery State Machine + SM-2 SRS
  LearnAttemptOutcome recordLearnAttempt(const LearnAttemptInput& input);
  void restoreWordProgress(const WordProgress& snapshot);
  void clearLeechFlag(uint32_t idHash);
  void resetProgress();

  std::string preferredKorean(const VocabEntry& entry) const {
    return getPreferredKoreanText(entry, settings_.verbDisplayForm);
  }
  std::string preferredSpeechText(const VocabEntry& entry) const {
    return getPreferredSpeechText(entry, settings_.verbDisplayForm);
  }

  std::vector<const VocabEntry*> filterEntries(const std::vector<VocabEntry>& entries,
                                               uint32_t nowSec = 0) const;
  std::vector<const VocabEntry*> filterEntries(const std::vector<const VocabEntry*>& entries,
                                               uint32_t nowSec = 0) const;

  std::vector<const VocabEntry*> selectMicroRoundBatch(
      const std::vector<const VocabEntry*>& pool,
      FastRng& rng,
      uint32_t nowSec,
      const std::unordered_set<uint32_t>& excludeHashes,
      bool allowLeeches = false,
      int batchSize = kMicroRoundBatchSize) const;

  std::vector<const VocabEntry*> selectSessionCards(
      const std::vector<const VocabEntry*>& pool,
      FastRng& rng,
      int overrideCount = -1) const;

  CategoryStats computeStats(const std::vector<const VocabEntry*>& subset, uint32_t nowSec = 0) const;
  CategoryStats computeStatsAll(const std::vector<VocabEntry>& all, uint32_t nowSec = 0) const;
  int stillLearningCount(const std::vector<VocabEntry>& all) const;
  int recentlyMissedCount(const std::vector<VocabEntry>& all) const;
  int dueReviewsCount(const std::vector<VocabEntry>& all, uint32_t nowSec = 0) const;
  int leechCount(const std::vector<VocabEntry>& all) const;
  std::vector<const VocabEntry*> leechEntries(const std::vector<VocabEntry>& all) const;

  bool isDirty() const { return dirty_; }
  void markDirty() { dirty_ = true; }
  void clearDirty() { dirty_ = false; }
  uint32_t saveSeq() const { return saveSeq_; }
  void bumpSaveSeq() { ++saveSeq_; }

private:
  AppSettings settings_{};
  SessionFilter filter_{};
  std::unordered_map<uint32_t, WordProgress> map_;
  uint32_t saveSeq_ = 0;
  bool dirty_ = false;
};

} // namespace hangu

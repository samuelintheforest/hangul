#include "core/progress_service.hpp"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <ctime>

namespace hangu {

namespace {

constexpr uint32_t kSaveMagic = 0x56534E48u; // "HNSV"
constexpr uint16_t kSaveVersionV1 = 1;
constexpr uint16_t kSaveVersionV2 = 2;
constexpr uint16_t kSaveVersionV3 = 3;
constexpr uint16_t kMaxSaveRecords = 1024;

uint32_t currentEpochSec(uint32_t provided) {
  if (provided != 0) return provided;
  std::time_t t = std::time(nullptr);
  return t > 0 ? static_cast<uint32_t>(t) : 0u;
}

uint32_t crc32(const uint8_t* data, size_t len) {
  uint32_t crc = 0xFFFFFFFFu;
  for (size_t i = 0; i < len; ++i) {
    crc ^= data[i];
    for (int b = 0; b < 8; ++b) {
      crc = (crc >> 1) ^ (0xEDB88320u & static_cast<uint32_t>(-(static_cast<int32_t>(crc & 1u))));
    }
  }
  return ~crc;
}

struct SaveHeader {
  uint32_t magic;
  uint16_t version;
  uint16_t recordCount;
  uint32_t checksum;
  AppSettings settings;
};

struct SaveHeaderV3 {
  uint32_t magic;
  uint16_t version;
  uint16_t recordCount;
  uint32_t checksum;
  uint32_t saveSeq;
  AppSettings settings;
  SessionFilter filter;
};

struct WordProgressV1 {
  uint32_t idHash;
  uint16_t seenCount;
  uint16_t correctCount;
  uint16_t wrongCount;
  uint8_t streak;
  MasteryStatus status;
};

} // namespace

MasteryStatus deriveMasteryStatus(uint8_t masteryState) {
  if (masteryState >= 3) return MasteryStatus::Mastered;
  if (masteryState >= 1) return MasteryStatus::Learning;
  return MasteryStatus::New;
}

MasteryStatus computeMasteryStatus(int seenCount, int correctCount, int streak) {
  if (correctCount >= 3 && streak >= 2) return MasteryStatus::Mastered;
  if (seenCount > 0) return MasteryStatus::Learning;
  return MasteryStatus::New;
}

bool isFullyMastered(const WordProgress& wp) {
  return wp.masteryState == 3 &&
         wp.intervalDays >= kFullyMasteredIntervalDays &&
         wp.distinctCorrectDays >= kFullyMasteredDistinctDays;
}

bool isSrsDue(const WordProgress& wp, uint32_t nowSec) {
  if (wp.masteryState != 3) return false;
  if (wp.nextReviewSec == 0) return true;
  return wp.nextReviewSec <= nowSec;
}

const char* getStatusLabel(MasteryStatus status) {
  switch (status) {
    case MasteryStatus::Mastered: return "Learned";
    case MasteryStatus::Learning: return "Learning";
    case MasteryStatus::New:
    default: return "Unseen";
  }
}

const char* getMasteryStateLabel(const WordProgress& wp) {
  if (wp.masteryState == 0) return "Unseen";
  if (wp.masteryState == 1) return wp.lapses > 0 ? "Relearning" : "Familiar";
  if (wp.masteryState == 2) return "Known";
  return isFullyMastered(wp) ? "Full Master" : "Learned";
}

std::string getPreferredKoreanText(const VocabEntry& entry, VerbDisplayForm form) {
  if (form == VerbDisplayForm::Present && !entry.presentPolite.empty()) return entry.presentPolite;
  if (form == VerbDisplayForm::Past && !entry.pastPolite.empty()) return entry.pastPolite;
  return entry.korean;
}

std::string getPreferredSpeechText(const VocabEntry& entry, VerbDisplayForm form) {
  if (form == VerbDisplayForm::Present && !entry.presentPolite.empty()) return entry.presentPolite;
  if (form == VerbDisplayForm::Past && !entry.pastPolite.empty()) return entry.pastPolite;
  return entry.baseKorean.empty() ? entry.korean : entry.baseKorean;
}

LearnAttemptOutcome applyLearnAttempt(const WordProgress& existingIn, const LearnAttemptInput& input) {
  WordProgress prev = existingIn;
  prev.idHash = input.idHash;
  if (prev.easeFactorX100 < kMinEaseFactorX100) prev.easeFactorX100 = kDefaultEaseFactorX100;

  WordProgress next = prev;
  uint32_t nowSec = currentEpochSec(input.nowSec);

  uint32_t clampedMs = std::min<uint32_t>(input.responseMs, 60000u);
  next.avgResponseMs = prev.avgResponseMs > 0
                           ? (prev.avgResponseMs * 7u + clampedMs * 3u + 5u) / 10u
                           : clampedMs;

  bool hesitant = input.correct &&
                  ((input.promptType == PromptType::Pick && clampedMs > kPickHesitationMs) ||
                   (input.promptType == PromptType::Write && clampedMs > kWriteHesitationMs));

  bool wasLeech = prev.isLeech != 0;
  bool demotedToPick = false;

  if (next.seenCount < 65535u) next.seenCount++;

  if (input.correct) {
    if (next.correctCount < 65535u) next.correctCount++;
    if (next.streak < 255u) next.streak++;

    uint16_t todayDay = static_cast<uint16_t>(nowSec / kDaySeconds);
    if (todayDay == 0) todayDay = 1;
    if (next.lastCorrectDayNum != todayDay) {
      if (next.distinctCorrectDays < 65535u) next.distinctCorrectDays++;
      next.lastCorrectDayNum = todayDay;
    }

    if (prev.masteryState == 0) {
      next.masteryState = 1;
    } else if (prev.masteryState == 1) {
      next.masteryState = 2;
    } else if (prev.masteryState == 2) {
      next.masteryState = 3;
      next.intervalDays = 1;
      next.nextReviewSec = nowSec + kDaySeconds;
    } else {
      next.masteryState = 3;
      if (!hesitant && !input.wasTypoTolerance) {
        next.easeFactorX100 = std::min<uint16_t>(kMaxEaseFactorX100, static_cast<uint16_t>(next.easeFactorX100 + 10));
      }
      if (next.intervalDays == 0) {
        next.intervalDays = 1;
      } else if (next.intervalDays == 1) {
        next.intervalDays = 6;
      } else {
        uint32_t scaled = (static_cast<uint32_t>(next.intervalDays) * next.easeFactorX100 + 50u) / 100u;
        uint32_t minNext = static_cast<uint32_t>(next.intervalDays) + 1u;
        next.intervalDays = static_cast<uint16_t>(std::min<uint32_t>(3650u, std::max(scaled, minNext)));
      }
      next.nextReviewSec = nowSec + static_cast<uint32_t>(next.intervalDays) * kDaySeconds;
    }
  } else {
    if (next.wrongCount < 65535u) next.wrongCount++;
    next.streak = 0;

    if (input.confusedWithHash != 0 && input.confusedWithHash != input.idHash) {
      uint32_t updated[4] = {input.confusedWithHash, 0, 0, 0};
      int w = 1;
      for (int i = 0; i < 4 && w < 4; ++i) {
        if (prev.confusedIds[i] != 0 && prev.confusedIds[i] != input.confusedWithHash) {
          updated[w++] = prev.confusedIds[i];
        }
      }
      std::memcpy(next.confusedIds, updated, sizeof(updated));
    }

    if (prev.masteryState == 0) {
      next.masteryState = 0;
    } else if (prev.masteryState == 1) {
      next.masteryState = 0;
      demotedToPick = true;
    } else if (prev.masteryState == 2) {
      if (next.lapses < 255u) next.lapses++;
      next.easeFactorX100 = static_cast<uint16_t>(
          std::max<int>(kMinEaseFactorX100, static_cast<int>(next.easeFactorX100) - 15));
      if (next.lapses >= kLeechLapseThreshold) next.isLeech = 1;
      if (next.isLeech) {
        next.masteryState = 0;
        demotedToPick = true;
      } else {
        next.masteryState = 1;
      }
    } else {
      if (next.lapses < 255u) next.lapses++;
      next.easeFactorX100 = static_cast<uint16_t>(
          std::max<int>(kMinEaseFactorX100, static_cast<int>(next.easeFactorX100) - 20));
      next.intervalDays = 0;
      next.nextReviewSec = 0;
      if (next.lapses >= kLeechLapseThreshold) next.isLeech = 1;
      if (next.isLeech) {
        next.masteryState = 0;
        demotedToPick = true;
      } else {
        next.masteryState = 1;
      }
    }
  }

  next.status = deriveMasteryStatus(next.masteryState);

  LearnAttemptOutcome out{};
  out.previous = prev;
  out.next = next;
  out.hesitant = hesitant;
  out.newlyFlaggedLeech = !wasLeech && (next.isLeech != 0);
  out.demotedToPick = demotedToPick;
  return out;
}

bool ProgressService::peekSaveHeader(const uint8_t* data, size_t len, size_t* outTotalBytes, uint32_t* outSaveSeq) {
  if (!data || len < sizeof(SaveHeader)) return false;
  uint32_t magic = 0;
  uint16_t version = 0;
  uint16_t recordCount = 0;
  std::memcpy(&magic, data, 4);
  std::memcpy(&version, data + 4, 2);
  std::memcpy(&recordCount, data + 6, 2);
  if (magic != kSaveMagic || recordCount > kMaxSaveRecords) return false;

  if (version == kSaveVersionV3) {
    if (len < sizeof(SaveHeaderV3)) return false;
    SaveHeaderV3 hdr{};
    std::memcpy(&hdr, data, sizeof(hdr));
    if (outTotalBytes) *outTotalBytes = sizeof(SaveHeaderV3) + static_cast<size_t>(recordCount) * sizeof(WordProgress);
    if (outSaveSeq) *outSaveSeq = hdr.saveSeq;
    return true;
  }
  if (version == kSaveVersionV2) {
    if (outTotalBytes) *outTotalBytes = sizeof(SaveHeader) + static_cast<size_t>(recordCount) * sizeof(WordProgress);
    if (outSaveSeq) *outSaveSeq = 0;
    return true;
  }
  if (version == kSaveVersionV1) {
    if (outTotalBytes) *outTotalBytes = sizeof(SaveHeader) + static_cast<size_t>(recordCount) * sizeof(WordProgressV1);
    if (outSaveSeq) *outSaveSeq = 0;
    return true;
  }
  return false;
}

std::vector<uint8_t> ProgressService::serializeSave() const {
  std::vector<WordProgress> records;
  records.reserve(map_.size());
  for (const auto& [_, wp] : map_) {
    records.push_back(wp);
  }
  std::sort(records.begin(), records.end(),
            [](const WordProgress& a, const WordProgress& b) { return a.idHash < b.idHash; });

  SaveHeaderV3 hdr{};
  hdr.magic = kSaveMagic;
  hdr.version = kSaveVersionV3;
  hdr.recordCount = static_cast<uint16_t>(records.size());
  hdr.saveSeq = saveSeq_;
  hdr.settings = settings_;
  hdr.filter = filter_;

  uint32_t sum = crc32(reinterpret_cast<const uint8_t*>(&hdr.saveSeq), sizeof(hdr.saveSeq));
  sum ^= crc32(reinterpret_cast<const uint8_t*>(&hdr.settings), sizeof(AppSettings));
  sum ^= crc32(reinterpret_cast<const uint8_t*>(&hdr.filter), sizeof(SessionFilter));
  if (!records.empty()) {
    sum ^= crc32(reinterpret_cast<const uint8_t*>(records.data()),
                 records.size() * sizeof(WordProgress));
  }
  hdr.checksum = sum;

  std::vector<uint8_t> out(sizeof(SaveHeaderV3) + records.size() * sizeof(WordProgress));
  std::memcpy(out.data(), &hdr, sizeof(SaveHeaderV3));
  if (!records.empty()) {
    std::memcpy(out.data() + sizeof(SaveHeaderV3), records.data(), records.size() * sizeof(WordProgress));
  }
  return out;
}

bool ProgressService::deserializeSave(const uint8_t* data, size_t len, uint32_t* outSaveSeq) {
  size_t totalBytes = 0;
  uint32_t seq = 0;
  if (!peekSaveHeader(data, len, &totalBytes, &seq) || len < totalBytes) return false;

  uint16_t version = 0;
  uint16_t recordCount = 0;
  std::memcpy(&version, data + 4, 2);
  std::memcpy(&recordCount, data + 6, 2);

  if (version == kSaveVersionV3) {
    SaveHeaderV3 hdr{};
    std::memcpy(&hdr, data, sizeof(hdr));

    const uint8_t* recBytes = data + sizeof(SaveHeaderV3);
    size_t recLen = static_cast<size_t>(recordCount) * sizeof(WordProgress);
    uint32_t expected = crc32(reinterpret_cast<const uint8_t*>(&hdr.saveSeq), sizeof(hdr.saveSeq));
    expected ^= crc32(reinterpret_cast<const uint8_t*>(&hdr.settings), sizeof(AppSettings));
    expected ^= crc32(reinterpret_cast<const uint8_t*>(&hdr.filter), sizeof(SessionFilter));
    if (recLen > 0) {
      expected ^= crc32(recBytes, recLen);
    }
    if (expected != hdr.checksum) return false;

    settings_ = hdr.settings;
    filter_ = hdr.filter;
    saveSeq_ = hdr.saveSeq;
    map_.clear();
    for (uint16_t i = 0; i < recordCount; ++i) {
      WordProgress rec{};
      std::memcpy(&rec, recBytes + i * sizeof(WordProgress), sizeof(WordProgress));
      if (rec.easeFactorX100 < kMinEaseFactorX100) rec.easeFactorX100 = kDefaultEaseFactorX100;
      if (rec.masteryState > 3) rec.masteryState = 0;
      rec.status = deriveMasteryStatus(rec.masteryState);
      map_[rec.idHash] = rec;
    }
    dirty_ = false;
    if (outSaveSeq) *outSaveSeq = saveSeq_;
    return true;
  }

  if (version == kSaveVersionV2) {
    SaveHeader hdr{};
    std::memcpy(&hdr, data, sizeof(hdr));
    const uint8_t* recBytes = data + sizeof(SaveHeader);
    size_t recLen = static_cast<size_t>(recordCount) * sizeof(WordProgress);
    uint32_t expected = crc32(reinterpret_cast<const uint8_t*>(&hdr.settings), sizeof(AppSettings));
    if (recLen > 0) {
      expected ^= crc32(recBytes, recLen);
    }
    if (expected != hdr.checksum) return false;

    settings_ = hdr.settings;
    saveSeq_ = 0;
    map_.clear();
    for (uint16_t i = 0; i < recordCount; ++i) {
      WordProgress rec{};
      std::memcpy(&rec, recBytes + i * sizeof(WordProgress), sizeof(WordProgress));
      if (rec.easeFactorX100 < kMinEaseFactorX100) rec.easeFactorX100 = kDefaultEaseFactorX100;
      if (rec.masteryState > 3) rec.masteryState = 0;
      rec.status = deriveMasteryStatus(rec.masteryState);
      map_[rec.idHash] = rec;
    }
    dirty_ = false;
    if (outSaveSeq) *outSaveSeq = 0;
    return true;
  }

  if (version == kSaveVersionV1) {
    SaveHeader hdr{};
    std::memcpy(&hdr, data, sizeof(hdr));
    const uint8_t* recBytes = data + sizeof(SaveHeader);
    size_t recLen = static_cast<size_t>(recordCount) * sizeof(WordProgressV1);
    uint32_t expected = crc32(reinterpret_cast<const uint8_t*>(&hdr.settings), sizeof(AppSettings));
    if (recLen > 0) {
      expected ^= crc32(recBytes, recLen);
    }
    if (expected != hdr.checksum) return false;

    settings_ = hdr.settings;
    saveSeq_ = 0;
    map_.clear();
    for (uint16_t i = 0; i < recordCount; ++i) {
      WordProgressV1 old{};
      std::memcpy(&old, recBytes + i * sizeof(WordProgressV1), sizeof(WordProgressV1));
      WordProgress wp{};
      wp.idHash = old.idHash;
      wp.seenCount = old.seenCount;
      wp.correctCount = old.correctCount;
      wp.wrongCount = old.wrongCount;
      wp.streak = old.streak;
      wp.masteryState = old.status == MasteryStatus::Mastered ? 2 : (old.status == MasteryStatus::Learning ? 1 : 0);
      wp.status = deriveMasteryStatus(wp.masteryState);
      map_[wp.idHash] = wp;
    }
    dirty_ = true;
    if (outSaveSeq) *outSaveSeq = 0;
    return true;
  }

  return false;
}

void ProgressService::loadSave(const char* path) {
  std::FILE* f = std::fopen(path, "rb");
  if (!f) return;
  std::fseek(f, 0, SEEK_END);
  long sz = std::ftell(f);
  if (sz <= 0 || sz > 262144) {
    std::fclose(f);
    return;
  }
  std::fseek(f, 0, SEEK_SET);
  std::vector<uint8_t> buf(static_cast<size_t>(sz));
  size_t got = std::fread(buf.data(), 1, buf.size(), f);
  std::fclose(f);
  if (got != buf.size()) return;
  deserializeSave(buf.data(), buf.size());
}

bool ProgressService::writeSave(const char* path) const {
  auto bytes = serializeSave();
  std::FILE* f = std::fopen(path, "wb");
  if (!f) return false;
  bool ok = !bytes.empty() && std::fwrite(bytes.data(), 1, bytes.size(), f) == bytes.size();
  std::fclose(f);
  return ok;
}

WordProgress ProgressService::getWordProgress(uint32_t idHash) const {
  auto it = map_.find(idHash);
  if (it != map_.end()) return it->second;
  WordProgress wp{};
  wp.idHash = idHash;
  return wp;
}

LearnAttemptOutcome ProgressService::recordLearnAttempt(const LearnAttemptInput& input) {
  WordProgress existing = getWordProgress(input.idHash);
  LearnAttemptOutcome outcome = applyLearnAttempt(existing, input);
  map_[input.idHash] = outcome.next;
  dirty_ = true;
  return outcome;
}

void ProgressService::restoreWordProgress(const WordProgress& snapshot) {
  map_[snapshot.idHash] = snapshot;
  dirty_ = true;
}

void ProgressService::clearLeechFlag(uint32_t idHash) {
  auto it = map_.find(idHash);
  if (it != map_.end()) {
    it->second.isLeech = 0;
    dirty_ = true;
  }
}

void ProgressService::resetProgress() {
  map_.clear();
  dirty_ = true;
}

std::vector<const VocabEntry*> ProgressService::filterEntries(const std::vector<VocabEntry>& entries,
                                                              uint32_t nowSec) const {
  std::vector<const VocabEntry*> ptrs;
  ptrs.reserve(entries.size());
  for (const auto& e : entries) ptrs.push_back(&e);
  return filterEntries(ptrs, nowSec);
}

std::vector<const VocabEntry*> ProgressService::filterEntries(const std::vector<const VocabEntry*>& entries,
                                                              uint32_t nowSec) const {
  uint32_t now = currentEpochSec(nowSec);
  auto matchesCat = [&](const VocabEntry* e) {
    if (filter_.categoryMask == 0) return true;
    return e->categoryId < 16 && ((filter_.categoryMask & (1u << e->categoryId)) != 0);
  };
  auto getStat = [&](const VocabEntry* e) { return getWordProgress(e->idHash).status; };

  std::vector<const VocabEntry*> out;
  switch (filter_.scope) {
    case FilterScope::Category:
      for (const VocabEntry* e : entries) {
        if (!matchesCat(e)) continue;
        MasteryStatus st = getStat(e);
        if (filter_.statusFilter == StatusSubFilter::All ||
            (filter_.statusFilter == StatusSubFilter::NewOnly && st == MasteryStatus::New) ||
            (filter_.statusFilter == StatusSubFilter::Learning && st == MasteryStatus::Learning) ||
            (filter_.statusFilter == StatusSubFilter::Unmastered && st != MasteryStatus::Mastered)) {
          out.push_back(e);
        }
      }
      return out;
    case FilterScope::Due:
      for (const VocabEntry* e : entries) {
        if (matchesCat(e) && isSrsDue(getWordProgress(e->idHash), now)) out.push_back(e);
      }
      return out;
    case FilterScope::Leeches:
      for (const VocabEntry* e : entries) {
        if (matchesCat(e) && getWordProgress(e->idHash).isLeech != 0) out.push_back(e);
      }
      return out;
    case FilterScope::NewOnly:
      for (const VocabEntry* e : entries) {
        if (matchesCat(e) && getStat(e) == MasteryStatus::New) out.push_back(e);
      }
      return out;
    case FilterScope::Learning:
      for (const VocabEntry* e : entries) {
        if (matchesCat(e) && getStat(e) == MasteryStatus::Learning) out.push_back(e);
      }
      return out;
    case FilterScope::Unmastered:
      for (const VocabEntry* e : entries) {
        if (matchesCat(e) && getStat(e) != MasteryStatus::Mastered) out.push_back(e);
      }
      return out;
    case FilterScope::Missed: {
      for (const VocabEntry* e : entries) {
        WordProgress p = getWordProgress(e->idHash);
        if (p.wrongCount > 0 && p.streak == 0) out.push_back(e);
      }
      if (out.empty()) {
        for (const VocabEntry* e : entries) {
          if (getWordProgress(e->idHash).wrongCount > 0) out.push_back(e);
        }
      }
      return out;
    }
    case FilterScope::All:
    default:
      return entries;
  }
}

std::vector<const VocabEntry*> ProgressService::selectMicroRoundBatch(
    const std::vector<const VocabEntry*>& pool,
    FastRng& rng,
    uint32_t nowSec,
    const std::unordered_set<uint32_t>& excludeHashes,
    bool allowLeeches,
    int batchSize) const {
  if (pool.empty()) return {};
  uint32_t now = currentEpochSec(nowSec);
  size_t limit = static_cast<size_t>(std::max(1, std::min<int>(batchSize, static_cast<int>(pool.size()))));

  std::vector<const VocabEntry*> source;
  for (const VocabEntry* e : pool) {
    if (!excludeHashes.count(e->idHash)) source.push_back(e);
  }
  if (source.empty()) source = pool;

  std::vector<const VocabEntry*> dueMastered, familiar, known, unseen, leeches, futureMastered;
  for (const VocabEntry* e : source) {
    WordProgress wp = getWordProgress(e->idHash);
    if (wp.isLeech && !allowLeeches) {
      leeches.push_back(e);
      continue;
    }
    if (wp.masteryState == 0) unseen.push_back(e);
    else if (wp.masteryState == 1) familiar.push_back(e);
    else if (wp.masteryState == 2) known.push_back(e);
    else if (isSrsDue(wp, now)) dueMastered.push_back(e);
    else futureMastered.push_back(e);
  }

  std::sort(dueMastered.begin(), dueMastered.end(), [&](const VocabEntry* a, const VocabEntry* b) {
    return getWordProgress(a->idHash).nextReviewSec < getWordProgress(b->idHash).nextReviewSec;
  });

  std::vector<const VocabEntry*> batch;
  std::unordered_set<uint32_t> pickedHashes;
  auto pushUnique = [&](const VocabEntry* e) {
    if (batch.size() >= limit) return;
    if (pickedHashes.insert(e->idHash).second) batch.push_back(e);
  };

  size_t maxDue = limit >= 5 ? 2 : 1;
  for (size_t i = 0; i < dueMastered.size() && i < maxDue; ++i) {
    pushUnique(dueMastered[i]);
  }
  for (const VocabEntry* e : rng.shuffled(familiar)) pushUnique(e);
  for (const VocabEntry* e : rng.shuffled(known)) pushUnique(e);
  for (const VocabEntry* e : rng.shuffled(unseen)) pushUnique(e);
  for (size_t i = maxDue; i < dueMastered.size(); ++i) pushUnique(dueMastered[i]);
  for (const VocabEntry* e : rng.shuffled(leeches)) pushUnique(e);
  for (const VocabEntry* e : rng.shuffled(futureMastered)) pushUnique(e);

  return rng.shuffled(batch);
}

std::vector<const VocabEntry*> ProgressService::selectSessionCards(
    const std::vector<const VocabEntry*>& pool,
    FastRng& rng,
    int overrideCount) const {
  if (pool.empty()) return {};
  int count = overrideCount >= 0 ? overrideCount : static_cast<int>(settings_.sessionCardCount);
  size_t limit = count > 0 ? std::min<size_t>(static_cast<size_t>(count), pool.size()) : pool.size();

  if (settings_.randomnessMode == RandomnessMode::Pure) {
    auto shuf = rng.shuffled(pool);
    shuf.resize(limit);
    return shuf;
  }

  if (settings_.randomnessMode == RandomnessMode::Adaptive) {
    std::vector<const VocabEntry*> learning, fresh, mastered;
    for (const VocabEntry* e : pool) {
      MasteryStatus st = getWordProgress(e->idHash).status;
      if (st == MasteryStatus::Learning) learning.push_back(e);
      else if (st == MasteryStatus::New) fresh.push_back(e);
      else mastered.push_back(e);
    }
    learning = rng.shuffled(learning);
    std::stable_sort(learning.begin(), learning.end(), [&](const VocabEntry* a, const VocabEntry* b) {
      auto pa = getWordProgress(a->idHash);
      auto pb = getWordProgress(b->idHash);
      return (static_cast<int>(pa.streak) - static_cast<int>(pa.wrongCount)) <
             (static_cast<int>(pb.streak) - static_cast<int>(pb.wrongCount));
    });
    fresh = rng.shuffled(fresh);
    mastered = rng.shuffled(mastered);

    std::vector<const VocabEntry*> out;
    out.reserve(pool.size());
    out.insert(out.end(), learning.begin(), learning.end());
    out.insert(out.end(), fresh.begin(), fresh.end());
    out.insert(out.end(), mastered.begin(), mastered.end());
    out.resize(limit);
    return out;
  }

  struct Weighted {
    const VocabEntry* e;
    float key;
  };
  std::vector<Weighted> items;
  items.reserve(pool.size());
  for (const VocabEntry* e : rng.shuffled(pool)) {
    MasteryStatus st = getWordProgress(e->idHash).status;
    float w = st == MasteryStatus::Learning ? 4.0f : (st == MasteryStatus::New ? 2.5f : 1.0f);
    float u = std::max(0.0001f, rng.nextFloat01());
    items.push_back({e, std::pow(u, 1.0f / w)});
  }
  std::sort(items.begin(), items.end(), [](const Weighted& a, const Weighted& b) { return a.key > b.key; });
  std::vector<const VocabEntry*> out;
  out.reserve(limit);
  for (size_t i = 0; i < limit; ++i) out.push_back(items[i].e);
  return out;
}

CategoryStats ProgressService::computeStats(const std::vector<const VocabEntry*>& subset,
                                            uint32_t nowSec) const {
  uint32_t now = currentEpochSec(nowSec);
  CategoryStats st{};
  st.total = static_cast<int>(subset.size());
  for (const VocabEntry* e : subset) {
    WordProgress wp = getWordProgress(e->idHash);
    if (wp.isLeech) st.leeches++;
    if (wp.masteryState == 3) {
      if (isFullyMastered(wp)) st.fullyMastered++;
      else st.learned++;
      if (isSrsDue(wp, now)) st.due++;
    } else if (wp.masteryState == 2) {
      st.known++;
    } else if (wp.masteryState == 1) {
      st.familiar++;
    } else {
      st.fresh++;
    }
  }
  st.mastered = st.fullyMastered + st.learned;
  st.learning = st.familiar + st.known;
  return st;
}

CategoryStats ProgressService::computeStatsAll(const std::vector<VocabEntry>& all,
                                               uint32_t nowSec) const {
  std::vector<const VocabEntry*> ptrs;
  ptrs.reserve(all.size());
  for (const auto& e : all) ptrs.push_back(&e);
  return computeStats(ptrs, nowSec);
}

int ProgressService::stillLearningCount(const std::vector<VocabEntry>& all) const {
  int c = 0;
  for (const auto& e : all) {
    uint8_t st = getWordProgress(e.idHash).masteryState;
    if (st == 1 || st == 2) c++;
  }
  return c;
}

int ProgressService::recentlyMissedCount(const std::vector<VocabEntry>& all) const {
  int c = 0;
  for (const auto& e : all) {
    WordProgress p = getWordProgress(e.idHash);
    if (p.wrongCount > 0 && p.streak == 0) c++;
  }
  return c;
}

int ProgressService::dueReviewsCount(const std::vector<VocabEntry>& all, uint32_t nowSec) const {
  uint32_t now = currentEpochSec(nowSec);
  int c = 0;
  for (const auto& e : all) {
    if (isSrsDue(getWordProgress(e.idHash), now)) c++;
  }
  return c;
}

int ProgressService::leechCount(const std::vector<VocabEntry>& all) const {
  int c = 0;
  for (const auto& e : all) {
    if (getWordProgress(e.idHash).isLeech != 0) c++;
  }
  return c;
}

std::vector<const VocabEntry*> ProgressService::leechEntries(const std::vector<VocabEntry>& all) const {
  std::vector<const VocabEntry*> out;
  for (const auto& e : all) {
    if (getWordProgress(e.idHash).isLeech != 0) out.push_back(&e);
  }
  std::sort(out.begin(), out.end(), [&](const VocabEntry* a, const VocabEntry* b) {
    return getWordProgress(a->idHash).lapses > getWordProgress(b->idHash).lapses;
  });
  return out;
}

} // namespace hangu

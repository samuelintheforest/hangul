#include "core/progress_service.hpp"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>

namespace hangu {

namespace {

constexpr uint32_t kSaveMagic = 0x56534E48u; // "HNSV"
constexpr uint16_t kSaveVersion = 1;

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

} // namespace

MasteryStatus computeMasteryStatus(int seenCount, int correctCount, int streak) {
  if (correctCount >= 3 && streak >= 2) return MasteryStatus::Mastered;
  if (seenCount > 0) return MasteryStatus::Learning;
  return MasteryStatus::New;
}

const char* getStatusLabel(MasteryStatus status) {
  switch (status) {
    case MasteryStatus::Mastered: return "Mastered";
    case MasteryStatus::Learning: return "Learning";
    case MasteryStatus::New:
    default: return "New";
  }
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

void ProgressService::loadSave(const char* path) {
  std::FILE* f = std::fopen(path, "rb");
  if (!f) return;

  SaveHeader hdr{};
  if (std::fread(&hdr, sizeof(hdr), 1, f) != 1 || hdr.magic != kSaveMagic || hdr.version != kSaveVersion) {
    std::fclose(f);
    return;
  }

  std::vector<WordProgress> records(hdr.recordCount);
  if (hdr.recordCount > 0 && std::fread(records.data(), sizeof(WordProgress), hdr.recordCount, f) != hdr.recordCount) {
    std::fclose(f);
    return;
  }
  std::fclose(f);

  uint32_t expected = crc32(reinterpret_cast<const uint8_t*>(&hdr.settings), sizeof(AppSettings));
  if (!records.empty()) {
    expected ^= crc32(reinterpret_cast<const uint8_t*>(records.data()), records.size() * sizeof(WordProgress));
  }
  if (expected != hdr.checksum) return;

  settings_ = hdr.settings;
  map_.clear();
  for (const auto& rec : records) {
    map_[rec.idHash] = rec;
  }
  dirty_ = false;
}

bool ProgressService::writeSave(const char* path) const {
  std::vector<WordProgress> records;
  records.reserve(map_.size());
  for (const auto& [_, wp] : map_) {
    records.push_back(wp);
  }

  SaveHeader hdr{};
  hdr.magic = kSaveMagic;
  hdr.version = kSaveVersion;
  hdr.recordCount = static_cast<uint16_t>(records.size());
  hdr.settings = settings_;
  hdr.checksum = crc32(reinterpret_cast<const uint8_t*>(&hdr.settings), sizeof(AppSettings));
  if (!records.empty()) {
    hdr.checksum ^= crc32(reinterpret_cast<const uint8_t*>(records.data()), records.size() * sizeof(WordProgress));
  }

  std::FILE* f = std::fopen(path, "wb");
  if (!f) return false;
  bool ok = std::fwrite(&hdr, sizeof(hdr), 1, f) == 1;
  if (ok && !records.empty()) {
    ok = std::fwrite(records.data(), sizeof(WordProgress), records.size(), f) == records.size();
  }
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

void ProgressService::recordResult(uint32_t idHash, bool correct) {
  WordProgress wp = getWordProgress(idHash);
  wp.seenCount++;
  if (correct) {
    wp.correctCount++;
    if (wp.streak < 255) wp.streak++;
  } else {
    wp.wrongCount++;
    wp.streak = 0;
  }
  wp.status = computeMasteryStatus(wp.seenCount, wp.correctCount, wp.streak);
  map_[idHash] = wp;
  dirty_ = true;
}

void ProgressService::resetProgress() {
  map_.clear();
  dirty_ = true;
}

std::vector<const VocabEntry*> ProgressService::filterEntries(const std::vector<VocabEntry>& entries) const {
  std::vector<const VocabEntry*> ptrs;
  ptrs.reserve(entries.size());
  for (const auto& e : entries) ptrs.push_back(&e);
  return filterEntries(ptrs);
}

std::vector<const VocabEntry*> ProgressService::filterEntries(const std::vector<const VocabEntry*>& entries) const {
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

  // Balanced weighted draw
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

CategoryStats ProgressService::computeStats(const std::vector<const VocabEntry*>& subset) const {
  CategoryStats st{};
  st.total = static_cast<int>(subset.size());
  for (const VocabEntry* e : subset) {
    MasteryStatus ms = getWordProgress(e->idHash).status;
    if (ms == MasteryStatus::Mastered) st.mastered++;
    else if (ms == MasteryStatus::Learning) st.learning++;
    else st.fresh++;
  }
  return st;
}

CategoryStats ProgressService::computeStatsAll(const std::vector<VocabEntry>& all) const {
  std::vector<const VocabEntry*> ptrs;
  ptrs.reserve(all.size());
  for (const auto& e : all) ptrs.push_back(&e);
  return computeStats(ptrs);
}

int ProgressService::stillLearningCount(const std::vector<VocabEntry>& all) const {
  int c = 0;
  for (const auto& e : all) {
    if (getWordProgress(e.idHash).status == MasteryStatus::Learning) c++;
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

} // namespace hangu

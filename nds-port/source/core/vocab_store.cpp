#include "core/vocab_store.hpp"
#include <cstdio>
#include <cstring>

namespace hangu {

namespace {

uint16_t readU16(const uint8_t* p) {
  return static_cast<uint16_t>(p[0] | (static_cast<uint16_t>(p[1]) << 8));
}

uint32_t readU32(const uint8_t* p) {
  return static_cast<uint32_t>(p[0]) |
         (static_cast<uint32_t>(p[1]) << 8) |
         (static_cast<uint32_t>(p[2]) << 16) |
         (static_cast<uint32_t>(p[3]) << 24);
}

std::string readPoolStr(const uint8_t* pool, size_t poolSize, uint32_t off) {
  if (off >= poolSize) return {};
  return std::string(reinterpret_cast<const char*>(pool + off));
}

} // namespace

bool VocabStore::loadFromFile(const char* path) {
  std::FILE* f = std::fopen(path, "rb");
  if (!f) return false;
  std::fseek(f, 0, SEEK_END);
  long sz = std::ftell(f);
  if (sz <= 16) {
    std::fclose(f);
    return false;
  }
  std::fseek(f, 0, SEEK_SET);
  std::vector<uint8_t> buf(static_cast<size_t>(sz));
  size_t got = std::fread(buf.data(), 1, buf.size(), f);
  std::fclose(f);
  if (got != buf.size()) return false;
  return loadFromMemory(buf.data(), buf.size());
}

bool VocabStore::loadFromMemory(const uint8_t* data, size_t size) {
  if (size < 16 || std::memcmp(data, "HNVB", 4) != 0) return false;
  uint16_t version = readU16(data + 4);
  if (version != 1) return false;

  uint16_t entryCount = readU16(data + 6);
  uint16_t catCount = readU16(data + 8);
  uint16_t subCount = readU16(data + 10);
  uint32_t strPoolSize = readU32(data + 12);

  size_t catOff = 16;
  size_t subOff = catOff + static_cast<size_t>(catCount) * 4;
  size_t recOff = subOff + static_cast<size_t>(subCount) * 4;
  size_t poolOff = recOff + static_cast<size_t>(entryCount) * 40;
  if (poolOff + strPoolSize > size) return false;

  const uint8_t* pool = data + poolOff;

  categories_.clear();
  categories_.reserve(catCount);
  for (uint16_t i = 0; i < catCount; ++i) {
    categories_.push_back(readPoolStr(pool, strPoolSize, readU32(data + catOff + i * 4)));
  }

  subcategories_.clear();
  subcategories_.reserve(subCount);
  for (uint16_t i = 0; i < subCount; ++i) {
    subcategories_.push_back(readPoolStr(pool, strPoolSize, readU32(data + subOff + i * 4)));
  }

  entries_.clear();
  entries_.reserve(entryCount);
  for (uint16_t i = 0; i < entryCount; ++i) {
    const uint8_t* r = data + recOff + static_cast<size_t>(i) * 40;
    VocabEntry e;
    e.index = i;
    e.idHash = readU32(r + 0);
    e.categoryId = readU16(r + 4);
    e.subcategoryId = readU16(r + 6);
    e.english = readPoolStr(pool, strPoolSize, readU32(r + 8));
    e.korean = readPoolStr(pool, strPoolSize, readU32(r + 12));
    e.baseKorean = readPoolStr(pool, strPoolSize, readU32(r + 16));
    e.romanization = readPoolStr(pool, strPoolSize, readU32(r + 20));
    e.presentPolite = readPoolStr(pool, strPoolSize, readU32(r + 24));
    e.pastPolite = readPoolStr(pool, strPoolSize, readU32(r + 28));
    e.exampleKo = readPoolStr(pool, strPoolSize, readU32(r + 32));
    e.exampleEn = readPoolStr(pool, strPoolSize, readU32(r + 36));
    if (e.categoryId < categories_.size()) e.category = categories_[e.categoryId];
    if (e.subcategoryId < subcategories_.size()) e.subcategory = subcategories_[e.subcategoryId];
    entries_.push_back(std::move(e));
  }

  return true;
}

std::vector<const VocabEntry*> VocabStore::conjugatableEntries() const {
  std::vector<const VocabEntry*> out;
  for (const auto& e : entries_) {
    if (!e.presentPolite.empty() && !e.pastPolite.empty()) {
      out.push_back(&e);
    }
  }
  return out;
}

std::vector<const VocabEntry*> VocabStore::entriesInCategory(const std::string& catName) const {
  std::vector<const VocabEntry*> out;
  for (const auto& e : entries_) {
    if (e.category == catName) out.push_back(&e);
  }
  return out;
}

const VocabEntry* VocabStore::findByKorean(const std::string& korean) const {
  for (const auto& e : entries_) {
    if (e.baseKorean == korean || e.korean == korean) return &e;
  }
  return nullptr;
}

const VocabEntry* VocabStore::findByIndex(uint16_t idx) const {
  return idx < entries_.size() ? &entries_[idx] : nullptr;
}

int VocabStore::categoryCount(uint16_t catId) const {
  int c = 0;
  for (const auto& e : entries_) {
    if (e.categoryId == catId) c++;
  }
  return c;
}

} // namespace hangu

#pragma once

#include "core/types.hpp"
#include <cstdint>
#include <string>
#include <vector>

namespace hangu {

class VocabStore {
public:
  bool loadFromFile(const char* path);
  bool loadFromMemory(const uint8_t* data, size_t size);

  const std::vector<VocabEntry>& entries() const { return entries_; }
  const std::vector<std::string>& categories() const { return categories_; }
  const std::vector<std::string>& subcategories() const { return subcategories_; }

  std::vector<const VocabEntry*> conjugatableEntries() const;
  std::vector<const VocabEntry*> entriesInCategory(const std::string& catName) const;
  const VocabEntry* findByKorean(const std::string& korean) const;
  const VocabEntry* findByIndex(uint16_t idx) const;

  int categoryCount(uint16_t catId) const;

private:
  std::vector<VocabEntry> entries_;
  std::vector<std::string> categories_;
  std::vector<std::string> subcategories_;
};

} // namespace hangu

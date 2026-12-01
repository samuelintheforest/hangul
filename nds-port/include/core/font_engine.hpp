#pragma once

#include <cstdint>
#include <cstdio>
#include <string_view>
#include <vector>

namespace hangu {

enum class FontSize : uint8_t { Small12 = 0, Large16 = 1 };

struct CachedGlyph {
  uint32_t key = 0xFFFFFFFFu; // (codepoint << 1) | isLarge
  uint32_t lastUse = 0;
  uint8_t advance = 6;
  uint8_t bitmap[32]{}; // max 16x16 @ 1bpp = 32 bytes
};

class FontEngine {
public:
  ~FontEngine();
  bool open(const char* hbfPath);
  void close();
  bool isOpen() const { return !memBuf_.empty() || file_ != nullptr; }

  const CachedGlyph* getGlyph(uint32_t cp, FontSize size);
  int measureWidth(std::string_view utf8, FontSize size);
  int lineHeight(FontSize size) const { return size == FontSize::Large16 ? 17 : 13; }

private:
  static constexpr int kCacheSize = 256;

  std::FILE* file_ = nullptr;
  std::vector<uint8_t> memBuf_; // Full 621 KB font cached in RAM for instant zero-seek rendering
  uint32_t glyphCount_ = 0;
  uint32_t smallOff_ = 0;
  uint32_t largeOff_ = 0;
  std::vector<uint32_t> codepoints_; // sorted ascending (~45 KB)
  CachedGlyph cache_[kCacheSize]{};
  uint32_t tick_ = 1;

  int findGlyphIndex(uint32_t cp) const;
};

} // namespace hangu

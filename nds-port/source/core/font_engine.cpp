#include "core/font_engine.hpp"
#include "core/utf8.hpp"
#include <algorithm>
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

} // namespace

FontEngine::~FontEngine() {
  close();
}

bool FontEngine::open(const char* hbfPath) {
  close();
  file_ = std::fopen(hbfPath, "rb");
  if (!file_) return false;

  uint8_t hdr[24];
  if (std::fread(hdr, 1, 24, file_) != 24 || std::memcmp(hdr, "HNBF", 4) != 0) {
    close();
    return false;
  }
  uint16_t version = readU16(hdr + 4);
  if (version != 1) {
    close();
    return false;
  }

  glyphCount_ = readU32(hdr + 8);
  uint32_t tableOff = readU32(hdr + 12);
  smallOff_ = readU32(hdr + 16);
  largeOff_ = readU32(hdr + 20);

  codepoints_.resize(glyphCount_);
  std::fseek(file_, static_cast<long>(tableOff), SEEK_SET);
  if (std::fread(codepoints_.data(), 4, glyphCount_, file_) != glyphCount_) {
    close();
    return false;
  }

  for (auto& c : cache_) {
    c.key = 0xFFFFFFFFu;
    c.lastUse = 0;
  }
  tick_ = 1;
  return true;
}

void FontEngine::close() {
  if (file_) {
    std::fclose(file_);
    file_ = nullptr;
  }
  codepoints_.clear();
  glyphCount_ = 0;
}

int FontEngine::findGlyphIndex(uint32_t cp) const {
  auto it = std::lower_bound(codepoints_.begin(), codepoints_.end(), cp);
  if (it != codepoints_.end() && *it == cp) {
    return static_cast<int>(it - codepoints_.begin());
  }
  return -1;
}

const CachedGlyph* FontEngine::getGlyph(uint32_t cp, FontSize size) {
  if (!file_) return nullptr;
  bool isLarge = (size == FontSize::Large16);
  uint32_t key = (cp << 1) | (isLarge ? 1u : 0u);

  int lruIdx = 0;
  uint32_t minTick = 0xFFFFFFFFu;
  for (int i = 0; i < kCacheSize; ++i) {
    if (cache_[i].key == key) {
      cache_[i].lastUse = ++tick_;
      return &cache_[i];
    }
    if (cache_[i].lastUse < minTick) {
      minTick = cache_[i].lastUse;
      lruIdx = i;
    }
  }

  int gIdx = findGlyphIndex(cp);
  if (gIdx < 0) {
    gIdx = findGlyphIndex('?');
    if (gIdx < 0) return nullptr;
  }

  CachedGlyph& slot = cache_[lruIdx];
  slot.key = key;
  slot.lastUse = ++tick_;
  std::memset(slot.bitmap, 0, sizeof(slot.bitmap));

  uint32_t stride = isLarge ? 33u : 19u; // 1 byte advance + 32 or 18 bytes 1bpp bitmap
  uint32_t baseOff = isLarge ? largeOff_ : smallOff_;
  std::fseek(file_, static_cast<long>(baseOff + static_cast<uint32_t>(gIdx) * stride), SEEK_SET);
  uint8_t raw[33]{};
  if (std::fread(raw, 1, stride, file_) != stride) {
    slot.advance = isLarge ? 10 : 6;
    return &slot;
  }
  slot.advance = raw[0];
  std::memcpy(slot.bitmap, raw + 1, stride - 1);
  return &slot;
}

int FontEngine::measureWidth(std::string_view utf8, FontSize size) {
  auto cps = utf8ToCodepoints(utf8);
  int w = 0;
  for (uint32_t cp : cps) {
    if (const CachedGlyph* g = getGlyph(cp, size)) {
      w += g->advance;
    } else {
      w += (size == FontSize::Large16 ? 10 : 6);
    }
  }
  return w;
}

} // namespace hangu

#include "core/cart_save.hpp"
#include <algorithm>
#include <cstring>

#ifdef ARM9
#include <nds.h>
#endif

namespace hangu {

const char* CartSave::modeLabel() const {
  switch (mode_) {
    case CartSaveMode::FlashEraseProg:
    case CartSaveMode::FlashPageWrite: return "FLS";
    case CartSaveMode::Eeprom16: return "EEP";
    case CartSaveMode::Unknown: return "RDY";
    case CartSaveMode::Unavailable:
    default: return "OFF";
  }
}

#ifdef ARM9

namespace {

constexpr uint16_t kAuxSpiHold = CARD_ENABLE | CARD_SPI_ENABLE | CARD_SPI_HOLD; // 0xA040
constexpr uint16_t kAuxSpiIdle = 0x0040u;
constexpr uint32_t kMaxSaveBytes = 48u * 1024u; // 374 words is ~18 KB; cap safely inside 64 KB sector 0

inline void auxSpiWaitBusy() {
  for (uint32_t guard = 0; guard < 200000u; ++guard) {
    if ((REG_AUXSPICNT & CARD_SPI_BUSY) == 0) return;
  }
}

inline uint8_t auxSpiTransfer(uint8_t byte) {
  REG_AUXSPIDATA = byte;
  auxSpiWaitBusy();
  return REG_AUXSPIDATA;
}

inline void auxSpiRelease() {
  auxSpiWaitBusy();
  REG_AUXSPICNT = kAuxSpiIdle;
}

inline uint8_t auxSpiReadStatus() {
  REG_AUXSPICNT = kAuxSpiHold;
  auxSpiTransfer(0x05u); // RDSR
  uint8_t sr = auxSpiTransfer(0x00u);
  auxSpiRelease();
  return sr;
}

inline uint32_t auxSpiReadJedecId() {
  REG_AUXSPICNT = kAuxSpiHold;
  auxSpiTransfer(0x9Fu); // RDID
  uint32_t id = 0;
  id |= static_cast<uint32_t>(auxSpiTransfer(0x00u)) << 16;
  id |= static_cast<uint32_t>(auxSpiTransfer(0x00u)) << 8;
  id |= static_cast<uint32_t>(auxSpiTransfer(0x00u));
  auxSpiRelease();
  return id;
}

inline void auxSpiWriteEnable() {
  REG_AUXSPICNT = kAuxSpiHold;
  auxSpiTransfer(0x06u); // WREN
  auxSpiRelease();
}

inline bool auxSpiWaitWriteComplete() {
  for (uint32_t guard = 0; guard < 200000u; ++guard) {
    uint8_t sr = auxSpiReadStatus();
    if ((sr & 0x01u) == 0) return true;
  }
  return false;
}

void auxSpiReadBytes(uint32_t addr, uint8_t* dst, size_t len, bool addr24) {
  REG_AUXSPICNT = kAuxSpiHold;
  auxSpiTransfer(0x03u); // READ
  if (addr24) {
    auxSpiTransfer(static_cast<uint8_t>((addr >> 16) & 0xFFu));
  }
  auxSpiTransfer(static_cast<uint8_t>((addr >> 8) & 0xFFu));
  auxSpiTransfer(static_cast<uint8_t>(addr & 0xFFu));
  for (size_t i = 0; i < len; ++i) {
    dst[i] = auxSpiTransfer(0x00u);
  }
  auxSpiRelease();
}

void auxSpiFlashSectorErase(uint32_t addr) {
  auxSpiWriteEnable();
  REG_AUXSPICNT = kAuxSpiHold;
  auxSpiTransfer(0xD8u); // SE (64 KB Sector Erase)
  auxSpiTransfer(static_cast<uint8_t>((addr >> 16) & 0xFFu));
  auxSpiTransfer(static_cast<uint8_t>((addr >> 8) & 0xFFu));
  auxSpiTransfer(static_cast<uint8_t>(addr & 0xFFu));
  auxSpiRelease();
  auxSpiWaitWriteComplete();
}

void auxSpiWriteChunk(uint32_t addr, const uint8_t* src, size_t len, uint8_t opcode, bool addr24) {
  auxSpiWriteEnable();
  REG_AUXSPICNT = kAuxSpiHold;
  auxSpiTransfer(opcode);
  if (addr24) {
    auxSpiTransfer(static_cast<uint8_t>((addr >> 16) & 0xFFu));
  }
  auxSpiTransfer(static_cast<uint8_t>((addr >> 8) & 0xFFu));
  auxSpiTransfer(static_cast<uint8_t>(addr & 0xFFu));
  for (size_t i = 0; i < len; ++i) {
    auxSpiTransfer(src[i]);
  }
  auxSpiRelease();
  auxSpiWaitWriteComplete();
}

} // namespace

bool CartSave::tryReadSaveWithMode(CartSaveMode m, std::vector<uint8_t>& outBuf) {
  bool addr24 = (m == CartSaveMode::FlashEraseProg || m == CartSaveMode::FlashPageWrite);
  sysSetCardOwner(BUS_OWNER_ARM9);

  uint8_t hdrProbe[64]{};
  auxSpiReadBytes(0, hdrProbe, sizeof(hdrProbe), addr24);

  size_t totalBytes = 0;
  uint32_t seq = 0;
  if (!ProgressService::peekSaveHeader(hdrProbe, sizeof(hdrProbe), &totalBytes, &seq)) {
    REG_AUXSPICNT = 0;
    return false;
  }
  if (totalBytes == 0 || totalBytes > kMaxSaveBytes) {
    REG_AUXSPICNT = 0;
    return false;
  }

  outBuf.resize(totalBytes);
  auxSpiReadBytes(0, outBuf.data(), totalBytes, addr24);
  REG_AUXSPICNT = 0;
  return true;
}

bool CartSave::tryWriteAndVerify(CartSaveMode m, const std::vector<uint8_t>& bytes) {
  if (bytes.empty() || bytes.size() > kMaxSaveBytes) return false;

  bool addr24 = (m == CartSaveMode::FlashEraseProg || m == CartSaveMode::FlashPageWrite);
  size_t pageSize = addr24 ? 256u : 32u;
  uint8_t writeOpcode = (m == CartSaveMode::FlashPageWrite) ? 0x0Au : 0x02u;

  sysSetCardOwner(BUS_OWNER_ARM9);

  if (m == CartSaveMode::FlashEraseProg) {
    // Erase every 64 KB sector touched by our save payload (always just sector 0 for <=48 KB)
    for (uint32_t sec = 0; sec < bytes.size(); sec += 65536u) {
      auxSpiFlashSectorErase(sec);
    }
  }

  size_t offset = 0;
  while (offset < bytes.size()) {
    size_t pageRem = pageSize - (offset % pageSize);
    size_t chunk = std::min(pageRem, bytes.size() - offset);
    auxSpiWriteChunk(static_cast<uint32_t>(offset), bytes.data() + offset, chunk, writeOpcode, addr24);
    offset += chunk;
  }

  // Verify full bit-for-bit read-back!
  std::vector<uint8_t> verify(bytes.size(), 0);
  auxSpiReadBytes(0, verify.data(), verify.size(), addr24);
  REG_AUXSPICNT = 0;
  return std::memcmp(verify.data(), bytes.data(), bytes.size()) == 0;
}

bool CartSave::initAndLoad(ProgressService& progress, uint32_t* outSeq) {
  sysSetCardOwner(BUS_OWNER_ARM9);
  probed_ = true;
  jedecId_ = auxSpiReadJedecId();

  // Check if an existing valid Hangu save already exists in Flash (24-bit) or EEPROM (16-bit)
  std::vector<uint8_t> buf;
  if (tryReadSaveWithMode(CartSaveMode::FlashEraseProg, buf)) {
    uint32_t seq = 0;
    if (progress.deserializeSave(buf.data(), buf.size(), &seq)) {
      mode_ = CartSaveMode::FlashEraseProg;
      if (outSeq) *outSeq = seq;
      return true;
    }
  }
  if (tryReadSaveWithMode(CartSaveMode::Eeprom16, buf)) {
    uint32_t seq = 0;
    if (progress.deserializeSave(buf.data(), buf.size(), &seq)) {
      mode_ = CartSaveMode::Eeprom16;
      if (outSeq) *outSeq = seq;
      return true;
    }
  }

  // No existing save yet — stay in Unknown so first write probes & verifies the exact chip protocol!
  mode_ = CartSaveMode::Unknown;
  return false;
}

bool CartSave::write(const std::vector<uint8_t>& bytes) {
  if (bytes.empty() || bytes.size() > kMaxSaveBytes) return false;
  if (!probed_) {
    sysSetCardOwner(BUS_OWNER_ARM9);
    probed_ = true;
    jedecId_ = auxSpiReadJedecId();
  }

  // Fast path: try our already-verified mode first
  if (mode_ == CartSaveMode::FlashEraseProg ||
      mode_ == CartSaveMode::FlashPageWrite ||
      mode_ == CartSaveMode::Eeprom16) {
    if (tryWriteAndVerify(mode_, bytes)) return true;
  }

  // Self-healing fallback order:
  // 1. 24-bit Flash Sector Erase (0xD8) + Page Program (0x02) — DraStic / DeSmuME / melonDS / Macronix
  // 2. 24-bit Flash Page Write (0x0A) — ST M45PE40 / M25PE40
  // 3. 16-bit EEPROM Write (0x02, 32-byte pages) — 64KB / 8KB EEPROM carts
  static constexpr CartSaveMode kCandidates[3] = {
      CartSaveMode::FlashEraseProg,
      CartSaveMode::FlashPageWrite,
      CartSaveMode::Eeprom16,
  };
  for (CartSaveMode cand : kCandidates) {
    if (cand == mode_) continue;
    if (tryWriteAndVerify(cand, bytes)) {
      mode_ = cand;
      return true;
    }
  }

  mode_ = CartSaveMode::Unavailable;
  return false;
}

#else

bool CartSave::tryReadSaveWithMode(CartSaveMode, std::vector<uint8_t>&) { return false; }
bool CartSave::tryWriteAndVerify(CartSaveMode, const std::vector<uint8_t>&) { return false; }
bool CartSave::initAndLoad(ProgressService&, uint32_t*) {
  mode_ = CartSaveMode::Unavailable;
  return false;
}
bool CartSave::write(const std::vector<uint8_t>&) { return false; }

#endif

} // namespace hangu

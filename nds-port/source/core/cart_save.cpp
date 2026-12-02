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

// NDS Slot-1 AUXSPI control bits (0x040001A0):
//   Bit 15 (0x8000): Slot Enable
//   Bit 13 (0x2000): SPI Mode (1 = Backup SPI, 0 = ROM)
//   Bit 6  (0x0040): Hold Chip Select LOW after byte transfer (0 = release CS after transfer!)
constexpr uint16_t kAuxSpiHold = CARD_ENABLE | CARD_SPI_ENABLE | CARD_SPI_HOLD; // 0xA040
constexpr uint16_t kAuxSpiLast = CARD_ENABLE | CARD_SPI_ENABLE;                 // 0xA000 (releases CS!)
constexpr uint32_t kMaxSaveBytes = 48u * 1024u;

inline void auxSpiWaitBusy() {
  for (uint32_t guard = 0; guard < 200000u; ++guard) {
    if ((REG_AUXSPICNT & CARD_SPI_BUSY) == 0) return;
  }
}

inline uint8_t auxSpiTransferHold(uint8_t byte) {
  REG_AUXSPICNT = kAuxSpiHold;
  REG_AUXSPIDATA = byte;
  auxSpiWaitBusy();
  return REG_AUXSPIDATA;
}

inline uint8_t auxSpiTransferLast(uint8_t byte) {
  REG_AUXSPICNT = kAuxSpiLast;
  REG_AUXSPIDATA = byte;
  auxSpiWaitBusy();
  uint8_t val = REG_AUXSPIDATA;
  // Explicitly de-assert AUXSPI CS between commands so emulators (DeSmuME) always reset command state
  REG_AUXSPICNT = 0;
  return val;
}

inline void auxSpiFinish() {
  auxSpiWaitBusy();
  REG_AUXSPICNT = 0; // Return Slot-1 to ROM mode for NitroFS
}

inline uint8_t auxSpiReadStatus() {
  auxSpiTransferHold(0x05u);          // RDSR
  return auxSpiTransferLast(0x00u);   // Read status & release CS!
}

inline void auxSpiWriteEnable() {
  auxSpiTransferLast(0x06u); // WREN (1-byte command, release CS immediately!)
}

inline bool auxSpiWaitWriteComplete() {
  for (uint32_t guard = 0; guard < 200000u; ++guard) {
    uint8_t sr = auxSpiReadStatus();
    if ((sr & 0x01u) == 0) return true;
  }
  return false;
}

void auxSpiReadBytes(uint32_t addr, uint8_t* dst, size_t len, bool addr24) {
  if (len == 0) return;
  auxSpiTransferHold(0x03u); // READ
  if (addr24) {
    auxSpiTransferHold(static_cast<uint8_t>((addr >> 16) & 0xFFu));
  }
  auxSpiTransferHold(static_cast<uint8_t>((addr >> 8) & 0xFFu));
  auxSpiTransferHold(static_cast<uint8_t>(addr & 0xFFu));
  for (size_t i = 0; i + 1 < len; ++i) {
    dst[i] = auxSpiTransferHold(0x00u);
  }
  dst[len - 1] = auxSpiTransferLast(0x00u); // Release CS on final byte!
}

void auxSpiFlashSectorErase(uint32_t addr) {
  auxSpiWriteEnable();
  auxSpiTransferHold(0xD8u); // SE (64 KB Sector Erase)
  auxSpiTransferHold(static_cast<uint8_t>((addr >> 16) & 0xFFu));
  auxSpiTransferHold(static_cast<uint8_t>((addr >> 8) & 0xFFu));
  auxSpiTransferLast(static_cast<uint8_t>(addr & 0xFFu)); // Release CS on final addr byte!
  auxSpiWaitWriteComplete();
}

void auxSpiWriteChunk(uint32_t addr, const uint8_t* src, size_t len, uint8_t opcode, bool addr24) {
  if (len == 0) return;
  auxSpiWriteEnable();
  auxSpiTransferHold(opcode);
  if (addr24) {
    auxSpiTransferHold(static_cast<uint8_t>((addr >> 16) & 0xFFu));
  }
  auxSpiTransferHold(static_cast<uint8_t>((addr >> 8) & 0xFFu));
  auxSpiTransferHold(static_cast<uint8_t>(addr & 0xFFu));
  for (size_t i = 0; i + 1 < len; ++i) {
    auxSpiTransferHold(src[i]);
  }
  auxSpiTransferLast(src[len - 1]); // Release CS on final data byte!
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
  if (!ProgressService::peekSaveHeader(hdrProbe, sizeof(hdrProbe), &totalBytes, &seq) ||
      totalBytes == 0 || totalBytes > kMaxSaveBytes) {
    auxSpiFinish();
    return false;
  }

  outBuf.resize(totalBytes);
  auxSpiReadBytes(0, outBuf.data(), totalBytes, addr24);
  auxSpiFinish();
  return true;
}

bool CartSave::tryWriteAndVerify(CartSaveMode m, const std::vector<uint8_t>& bytes) {
  if (bytes.empty() || bytes.size() > kMaxSaveBytes) return false;

  bool addr24 = (m == CartSaveMode::FlashEraseProg || m == CartSaveMode::FlashPageWrite);
  size_t pageSize = addr24 ? 256u : 32u;
  uint8_t writeOpcode = (m == CartSaveMode::FlashPageWrite) ? 0x0Au : 0x02u;

  sysSetCardOwner(BUS_OWNER_ARM9);

  if (m == CartSaveMode::FlashEraseProg) {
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

  std::vector<uint8_t> verify(bytes.size(), 0);
  auxSpiReadBytes(0, verify.data(), verify.size(), addr24);
  auxSpiFinish();
  return std::memcmp(verify.data(), bytes.data(), bytes.size()) == 0;
}

bool CartSave::initAndLoad(ProgressService& progress, uint32_t* outSeq) {
  probed_ = true;
  jedecId_ = 0;

  // Prime 24-bit SPI Flash auto-detection on emulators (DeSmuME/melonDS/DraStic):
  // A single-byte 24-bit READ (0x03 + 3 addr bytes + 1 data byte = 4 bytes after cmd)
  // unambiguously signals 3-byte Flash addressing (256 KB / 512 KB) instead of 512B EEPROM!
  sysSetCardOwner(BUS_OWNER_ARM9);
  uint8_t primeByte = 0;
  auxSpiReadBytes(0, &primeByte, 1, true);
  auxSpiFinish();

  // Check if an existing valid Hangu save already exists in Flash (24-bit) or EEPROM (16-bit)
  std::vector<uint8_t> buf;
  if (tryReadSaveWithMode(CartSaveMode::FlashPageWrite, buf)) {
    uint32_t seq = 0;
    if (progress.deserializeSave(buf.data(), buf.size(), &seq)) {
      mode_ = CartSaveMode::FlashPageWrite;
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
  probed_ = true;

  // Fast path: try our already-verified mode first
  if (mode_ == CartSaveMode::FlashEraseProg ||
      mode_ == CartSaveMode::FlashPageWrite ||
      mode_ == CartSaveMode::Eeprom16) {
    if (tryWriteAndVerify(mode_, bytes)) return true;
  }

  // Self-healing fallback order:
  // 1. 24-bit Flash Page Write (0x0A) — ST M45PE40 / M25PE40 / DraStic / DeSmuME auto-detect Flash
  // 2. 24-bit Flash Sector Erase (0xD8) + Page Program (0x02) — Macronix / Sanyo / melonDS
  // 3. 16-bit EEPROM Write (0x02, 32-byte pages) — 64KB / 8KB EEPROM carts
  static constexpr CartSaveMode kCandidates[3] = {
      CartSaveMode::FlashPageWrite,
      CartSaveMode::FlashEraseProg,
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

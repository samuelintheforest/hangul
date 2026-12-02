#pragma once

#include "core/progress_service.hpp"
#include <cstdint>
#include <vector>

namespace hangu {

enum class CartSaveMode : uint8_t {
  Unknown = 0,
  FlashEraseProg = 1, // 24-bit SPI Flash: 0xD8 Sector Erase + 0x02 Page Program
  FlashPageWrite = 2, // 24-bit SPI Flash: 0x0A Page Write (ST M45PE40 / M25PE40)
  Eeprom16 = 3,       // 16-bit SPI EEPROM: 0x02 Page Write (8KB / 64KB)
  Unavailable = 4,
};

class CartSave {
public:
  // Detects Slot-1 AUXSPI backup chip and loads existing save if valid.
  // Returns true if a valid save was found and loaded into `progress`.
  bool initAndLoad(ProgressService& progress, uint32_t* outSeq = nullptr);

  // Writes serialized save bytes to Slot-1 backup chip and verifies full read-back.
  bool write(const std::vector<uint8_t>& bytes);

  // Short display label for Dashboard footer ("FLS", "EEP", or "OFF")
  const char* modeLabel() const;
  CartSaveMode mode() const { return mode_; }
  bool isVerifiedWritable() const {
    return mode_ == CartSaveMode::FlashEraseProg ||
           mode_ == CartSaveMode::FlashPageWrite ||
           mode_ == CartSaveMode::Eeprom16;
  }

private:
  CartSaveMode mode_ = CartSaveMode::Unknown;
  bool probed_ = false;
  uint32_t jedecId_ = 0;

  bool tryReadSaveWithMode(CartSaveMode m, std::vector<uint8_t>& outBuf);
  bool tryWriteAndVerify(CartSaveMode m, const std::vector<uint8_t>& bytes);
};

} // namespace hangu

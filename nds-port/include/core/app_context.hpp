#pragma once

#include "core/audio_engine.hpp"
#include "core/canvas_2d.hpp"
#include "core/cart_save.hpp"
#include "core/font_engine.hpp"
#include "core/ime_widget.hpp"
#include "core/nlp_engine.hpp"
#include "core/progress_service.hpp"
#include "core/shared_ipc.h"
#include "core/types.hpp"
#include "core/vocab_store.hpp"
#include <cstdio>
#include <ctime>

#ifdef ARM9
#include <nds.h>
#endif

namespace hangu {

enum class SceneId : uint8_t {
  Dashboard = 0,
  Match = 1,
  Sentences = 2,
  Conjugation = 3,
  Numbers = 4,
  Flashcards = 5,
  Positions3D = 6,
  Calendar = 7,
  Grammar = 8,
};

struct AppContext {
  VocabStore vocab;
  ProgressService progress;
  CartSave cartSave;
  FontEngine font;
  AudioEngine audio;
  FastRng rng{0x5A17C0DEu};

  Canvas2D* topCanvas = nullptr;
  Canvas2D* botCanvas = nullptr;

  bool fatAvailable = false;
  bool use3DOnTop = false; // Scenes set true when Hardware 3D GL is active on Top Screen

  SceneId requestedScene = SceneId::Dashboard;
  bool sceneChangePending = false;
  bool quitRequested = false;

  void navigateTo(SceneId id) {
    audio.stop();
    requestedScene = id;
    sceneChangePending = true;
  }

  // Loads saved progress + settings + deck filter from Slot-1 Cartridge Backup (DraStic/DeSmuME/melonDS/cart)
  // and/or FAT SD card (DSi/DLDI), automatically selecting whichever copy has the newer saveSeq.
  void loadPersistedSave() {
    uint32_t cartSeq = 0;
    bool cartOk = cartSave.initAndLoad(progress, &cartSeq);

    if (fatAvailable) {
      ProgressService fatProg;
      fatProg.loadSave("fat:/hangu_save.bin");
      bool fatHasData = (fatProg.saveSeq() > 0) || !fatProg.serializeSave().empty();
      // Check if fat file actually existed and parsed cleanly with a newer sequence
      std::FILE* f = std::fopen("fat:/hangu_save.bin", "rb");
      if (f) {
        std::fclose(f);
        if (!cartOk || (fatHasData && fatProg.saveSeq() > cartSeq)) {
          progress = std::move(fatProg);
        }
      }
    }
  }

  void persistIfDirty() {
    if (!progress.isDirty()) return;
    progress.bumpSaveSeq();
    auto bytes = progress.serializeSave();

    cartSave.write(bytes);
    if (fatAvailable) {
      progress.writeSave("fat:/hangu_save.bin");
    }
    progress.clearDirty();
  }

  const char* saveStatusLabel() const {
    if (cartSave.isVerifiedWritable()) return cartSave.modeLabel();
    if (fatAvailable) return "FAT";
    return cartSave.modeLabel(); // "RDY" before first write, "OFF" if verified unavailable
  }

  uint32_t currentEpochSec() const {
#ifdef ARM9
    HanguArm7To9* arm7In = HANGU_ARM7_TO_9;
    DC_InvalidateRange(arm7In, sizeof(HanguArm7To9));
    if (arm7In->magic == HANGU_IPC_MAGIC && arm7In->rtcUnixTime > 1000000000u) {
      return arm7In->rtcUnixTime;
    }
#endif
    std::time_t t = std::time(nullptr);
    return t > 0 ? static_cast<uint32_t>(t) : 1796083200u;
  }

  void currentDateYmd(int& y, int& m, int& d) const {
#ifdef ARM9
    HanguArm7To9* arm7In = HANGU_ARM7_TO_9;
    DC_InvalidateRange(arm7In, sizeof(HanguArm7To9));
    if (arm7In->magic == HANGU_IPC_MAGIC &&
        arm7In->rtcYear >= 2000 && arm7In->rtcMonth >= 1 && arm7In->rtcMonth <= 12 &&
        arm7In->rtcDay >= 1 && arm7In->rtcDay <= 31) {
      y = arm7In->rtcYear;
      m = arm7In->rtcMonth;
      d = arm7In->rtcDay;
      return;
    }
#endif
    y = 2026;
    m = 12;
    d = 1;
  }

  void currentTimeHms(int& hh, int& mm, int& ss) const {
#ifdef ARM9
    HanguArm7To9* arm7In = HANGU_ARM7_TO_9;
    DC_InvalidateRange(arm7In, sizeof(HanguArm7To9));
    if (arm7In->magic == HANGU_IPC_MAGIC && arm7In->rtcUnixTime > 1000000000u) {
      hh = arm7In->rtcHour;
      mm = arm7In->rtcMinute;
      ss = static_cast<int>(arm7In->rtcUnixTime % 60u);
      return;
    }
#endif
    uint32_t sec = currentEpochSec();
    hh = static_cast<int>((sec / 3600u) % 24u);
    mm = static_cast<int>((sec / 60u) % 60u);
    ss = static_cast<int>(sec % 60u);
  }

  ThemePalette palette() const { return getPalette(progress.settings().darkTheme); }
};

} // namespace hangu

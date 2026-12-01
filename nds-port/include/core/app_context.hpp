#pragma once

#include "core/audio_engine.hpp"
#include "core/canvas_2d.hpp"
#include "core/font_engine.hpp"
#include "core/ime_widget.hpp"
#include "core/nlp_engine.hpp"
#include "core/progress_service.hpp"
#include "core/types.hpp"
#include "core/vocab_store.hpp"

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

  void persistIfDirty() {
    if (fatAvailable && progress.isDirty()) {
      progress.writeSave("fat:/hangu_save.bin");
      progress.clearDirty();
    }
  }

  ThemePalette palette() const { return getPalette(progress.settings().darkTheme); }
};

} // namespace hangu

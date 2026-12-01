#include "core/app_context.hpp"
#include "scenes/all_scenes.hpp"
#include <fat.h>
#include <filesystem.h>
#include <nds.h>
#include <ctime>
#include <memory>

#ifdef __BLOCKSDS__
extern "C" void swiIntrWait(u32 clearOldFlags, uint32_t flags) {
  if (clearOldFlags) {
    int oldIme = enterCriticalSection();
    INTR_WAIT_FLAGS &= ~flags;
    leaveCriticalSection(oldIme);
  }
  // Keep REG_IME=1 across CP15_WaitForInterrupt() so aggressive dynamic recompilers
  // (DeSmuME JIT block size >= 12, DraStic) always service pending IRQs (VBlank,
  // FIFO sound replies, cothread_yield_irq) without deadlocking!
  REG_IME = 1;
  while (true) {
    uint32_t pending = INTR_WAIT_FLAGS & flags;
    if (pending) {
      int oldIme = enterCriticalSection();
      INTR_WAIT_FLAGS &= ~pending;
      leaveCriticalSection(oldIme);
      return;
    }
    CP15_WaitForInterrupt();
  }
}

extern "C" void swiWaitForVBlank(void) {
  swiIntrWait(1, IRQ_VBLANK);
}
#endif

namespace {

std::unique_ptr<hangu::Scene> makeScene(hangu::SceneId id) {
  switch (id) {
    case hangu::SceneId::Match: return hangu::createMatchScene();
    case hangu::SceneId::Sentences: return hangu::createSentencesScene();
    case hangu::SceneId::Conjugation: return hangu::createConjugationScene();
    case hangu::SceneId::Numbers: return hangu::createNumbersScene();
    case hangu::SceneId::Flashcards: return hangu::createFlashcardsScene();
    case hangu::SceneId::Positions3D: return hangu::createPositions3DScene();
    case hangu::SceneId::Calendar: return hangu::createCalendarScene();
    case hangu::SceneId::Grammar: return hangu::createGrammarScene();
    case hangu::SceneId::Dashboard:
    default: return hangu::createDashboardScene();
  }
}

void initHardware3D() {
  glInit();
  glEnable(GL_ANTIALIAS);
  glEnable(GL_BLEND);
  glClearColor(2, 2, 3, 31);
  glClearPolyID(63);
  glClearDepth(0x7FFF);
  glViewport(0, 0, 255, 191);
  glMatrixMode(GL_PROJECTION);
  glLoadIdentity();
  gluPerspective(48, 256.0f / 192.0f, 0.1f, 40.0f);
  glMatrixMode(GL_MODELVIEW);
}

} // namespace

int main(int argc, char** argv) {
  (void)argc;
  (void)argv;

  defaultExceptionHandler();

  // Main Engine (Hardware 3D + BG3 16-bit HUD) on Top Screen; Sub Engine (BG3) on Touch Screen
  lcdMainOnTop();
  videoSetMode(MODE_5_3D);
  videoSetModeSub(MODE_5_2D);

  vramSetBankA(VRAM_A_MAIN_BG_0x06000000);
  vramSetBankC(VRAM_C_SUB_BG_0x06200000);

  int bgMain = bgInit(3, BgType_Bmp16, BgSize_B16_256x256, 0, 0);
  int bgSub = bgInitSub(3, BgType_Bmp16, BgSize_B16_256x256, 0, 0);
  bgSetPriority(bgMain, 0);
  bgSetPriority(0, 1); // Hardware 3D on BG0 sits behind transparent BG3 regions!
  bgUpdate();

  initHardware3D();
  soundEnable();

  // Allocate large engine state and 96 KB framebuffers on heap (ARM9 DTCM stack is only 16 KB!)
  auto ctxPtr = std::make_unique<hangu::AppContext>();
  hangu::AppContext& ctx = *ctxPtr;
  ctx.rng.reseed(static_cast<uint32_t>(std::time(nullptr)) ^ 0xA5A55A5Au);

  bool nitroOk = nitroFSInit(nullptr);
  ctx.fatAvailable = fatInitDefault();

  if (nitroOk) {
    ctx.font.open("nitro:/fonts/hangul.hbf");
    ctx.vocab.loadFromFile("nitro:/data/vocab.bin");
    ctx.audio.open("nitro:/audio/audio_idx.bin", "nitro:/audio/audio.pak");
  }
  if (ctx.fatAvailable) {
    ctx.progress.loadSave("fat:/hangu_save.bin");
  }
  ctx.audio.setSpeedMode(ctx.progress.settings().audioSpeed);

  auto topCanvasPtr = std::make_unique<hangu::Canvas2D>(ctx.font);
  auto botCanvasPtr = std::make_unique<hangu::Canvas2D>(ctx.font);
  hangu::Canvas2D& topCanvas = *topCanvasPtr;
  hangu::Canvas2D& botCanvas = *botCanvasPtr;
  ctx.topCanvas = &topCanvas;
  ctx.botCanvas = &botCanvas;

  std::unique_ptr<hangu::Scene> currentScene = makeScene(hangu::SceneId::Dashboard);
  currentScene->onEnter(ctx);

  hangu::InputState in{};
  bool prevTouching = false;

#ifdef __BLOCKSDS__
  while (!ctx.quitRequested) {
#else
  while (pmMainLoop() && !ctx.quitRequested) {
#endif
    scanKeys();
    in.keysDown = keysDown();
    in.keysHeld = keysHeld();

    bool touching = (in.keysHeld & KEY_TOUCH) != 0;
    in.touchDown = touching && !prevTouching;
    in.touchHeld = touching;
    in.touchUp = !touching && prevTouching;
    in.prevTouchX = in.touchX;
    in.prevTouchY = in.touchY;

    if (touching) {
      touchPosition tp{};
      touchRead(&tp);
      in.touchX = tp.px;
      in.touchY = tp.py;
    }
    prevTouching = touching;

    ctx.audio.updateFrame();
    currentScene->update(ctx, in);

    if (ctx.sceneChangePending) {
      ctx.sceneChangePending = false;
      currentScene->onExit(ctx);
      currentScene = makeScene(ctx.requestedScene);
      currentScene->onEnter(ctx);
    }

    currentScene->renderTop(ctx, topCanvas);
    currentScene->renderBottom(ctx, botCanvas);
    if (ctx.use3DOnTop) {
      currentScene->render3D(ctx);
      glFlush(0);
    }

    swiWaitForVBlank();
    topCanvas.blitToVram(bgGetGfxPtr(bgMain));
    botCanvas.blitToVram(bgGetGfxPtr(bgSub));
  }

  ctx.persistIfDirty();
  return 0;
}

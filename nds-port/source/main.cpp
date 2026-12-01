#include "core/app_context.hpp"
#include "core/shared_ipc.h"
#include "scenes/all_scenes.hpp"
#include <fat.h>
#include <filesystem.h>
#include <nds.h>
#include <nds/arm9/dldi.h>
#include <ctime>
#include <memory>

#ifdef __BLOCKSDS__
extern "C" VoidFn irqTable[32];

static void pumpPendingIrqs() {
  if (REG_IPC_FIFO_CR & IPC_FIFO_ERROR) {
    REG_IPC_FIFO_CR |= IPC_FIFO_ERROR;
  }
  uint32_t pending = REG_IE & REG_IF;
  if ((REG_IPC_FIFO_CR & IPC_FIFO_RECV_EMPTY) == 0) {
    pending |= IRQ_RECV_FIFO;
  }
  while (pending) {
    int bit = __builtin_ctz(pending);
    uint32_t mask = 1u << bit;
    pending &= ~mask;
    REG_IF = mask;
    INTR_WAIT_FLAGS |= mask;
    if (irqTable[bit]) {
      int oldIme = enterCriticalSection();
      irqTable[bit]();
      leaveCriticalSection(oldIme);
    }
  }
}

extern "C" void swiIntrWait(u32 clearOldFlags, uint32_t flags) {
  if (clearOldFlags) {
    int oldIme = enterCriticalSection();
    INTR_WAIT_FLAGS &= ~flags;
    leaveCriticalSection(oldIme);
  }
  // Keep REG_IME=1, avoid CP15_WaitForInterrupt(), and pump any pending IRQs/FIFO
  // so DeSmuME JIT=100, melonDS, real DS, and DraStic (Anbernic RG DS) all work cleanly.
  REG_IME = 1;
  while (true) {
    pumpPendingIrqs();
    uint32_t pending = INTR_WAIT_FLAGS & flags;
    if (pending) {
      int oldIme = enterCriticalSection();
      INTR_WAIT_FLAGS &= ~pending;
      leaveCriticalSection(oldIme);
      return;
    }
    __asm__ volatile("nop\nnop\nnop\nnop" ::: "memory");
  }
}

extern "C" void swiWaitForVBlank(void) {
  REG_IME = 1;
  // Wait for hardware display scanline counter (REG_VCOUNT) to enter VBlank (192..262),
  // pumping ARM7->ARM9 FIFO (touchscreen, X/Y keys, sound replies) if hardware IRQs didn't fire.
  while (REG_VCOUNT >= 192) {
    pumpPendingIrqs();
    __asm__ volatile("nop" ::: "memory");
  }
  while (REG_VCOUNT < 192) {
    pumpPendingIrqs();
    __asm__ volatile("nop" ::: "memory");
  }
  pumpPendingIrqs();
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

// Draws a direct 16-bit boot step bar to VRAM (no NitroFS/font needed) so screens
// are never stuck purely black during initialization and any boot stall is visible.
void drawBootStage(uint16_t* vram, int stage, uint16_t color) {
  if (!vram) return;
  if (stage == 0) {
    const uint16_t bg = hangu::rgb555(19, 21, 24);
    for (int i = 0; i < 256 * 192; ++i) vram[i] = bg;
  }
  int x0 = 28 + stage * 32;
  int y0 = 90;
  for (int y = y0; y < y0 + 12; ++y) {
    uint16_t* row = vram + y * 256;
    for (int x = x0; x < x0 + 24; ++x) row[x] = color;
  }
}

bool hasPatchedDldiOrDsi() {
  if (isDSiMode()) return true;
  if (!io_dldi_data || !dldiIsValid(io_dldi_data)) return false;
  // Unpatched BlocksDS/devkitPro DLDI stub uses ioType "DION" (0x4E4F4944)
  return io_dldi_data->ioInterface.ioType != 0x4E4F4944u;
}

} // namespace

int main(int argc, char** argv) {
  (void)argc;
  (void)argv;

  defaultExceptionHandler();
  irqEnable(IRQ_VBLANK);
  REG_IME = 1;

  // Boot cleanly in pure 2D on both screens (MODE_5_3D is enabled lazily only for 3D Prepositions)
  lcdMainOnTop();
  videoSetMode(MODE_5_2D);
  videoSetModeSub(MODE_5_2D);

  vramSetBankA(VRAM_A_MAIN_BG_0x06000000);
  vramSetBankC(VRAM_C_SUB_BG_0x06200000);

  int bgMain = bgInit(3, BgType_Bmp16, BgSize_B16_256x256, 0, 0);
  int bgSub = bgInitSub(3, BgType_Bmp16, BgSize_B16_256x256, 0, 0);
  bgSetPriority(bgMain, 0);
  bgUpdate();

  uint16_t* mainGfx = bgGetGfxPtr(bgMain);
  uint16_t* subGfx = bgGetGfxPtr(bgSub);
  const uint16_t colTeal = hangu::rgb555(45, 212, 191);
  const uint16_t colRed = hangu::rgb555(248, 113, 113);
  const uint16_t colAmber = hangu::rgb555(251, 191, 36);

  drawBootStage(mainGfx, 0, colTeal); // Stage 0: 2D Video OK
  drawBootStage(subGfx, 0, colTeal);

  // Clear ARM9->ARM7 sound mailbox (ARM7 enables DS sound hardware directly at boot)
  HanguArm9To7* sndCmd = HANGU_ARM9_TO_7;
  sndCmd->seq = 0;
  sndCmd->action = HANGU_SND_NONE;
  sndCmd->dataAddr = 0;
  sndCmd->dataLen = 0;
  sndCmd->sampleRate = 0;
  sndCmd->volume = 0;
  sndCmd->pan = 64;
  DC_FlushRange(sndCmd, sizeof(HanguArm9To7));
  drawBootStage(mainGfx, 1, colTeal); // Stage 1: IPC Mailbox OK

  // Allocate large engine state and 96 KB framebuffers on heap (ARM9 DTCM stack is only 16 KB!)
  auto ctxPtr = std::make_unique<hangu::AppContext>();
  hangu::AppContext& ctx = *ctxPtr;
  ctx.rng.reseed(static_cast<uint32_t>(std::time(nullptr)) ^ 0xA5A55A5Au);

  bool nitroOk = nitroFSInit(nullptr);
  drawBootStage(mainGfx, 2, nitroOk ? colTeal : colRed); // Stage 2: NitroFS

  ctx.fatAvailable = hasPatchedDldiOrDsi() ? fatInitDefault() : false;
  drawBootStage(mainGfx, 3, ctx.fatAvailable ? colTeal : colAmber); // Stage 3: FAT (optional)

  if (nitroOk) {
    bool fOk = ctx.font.open("nitro:/fonts/hangul.hbf");
    bool vOk = ctx.vocab.loadFromFile("nitro:/data/vocab.bin");
    ctx.audio.open("nitro:/audio/audio_idx.bin", "nitro:/audio/audio.pak");
    drawBootStage(mainGfx, 4, (fOk && vOk) ? colTeal : colRed); // Stage 4: Assets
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
  drawBootStage(subGfx, 1, colTeal); // Sub 1: Canvases allocated

  std::unique_ptr<hangu::Scene> currentScene = makeScene(hangu::SceneId::Dashboard);
  currentScene->onEnter(ctx);
  drawBootStage(subGfx, 2, colTeal); // Sub 2: Dashboard entered

  bool is3DActive = false;
  bool is3DInited = false;
  auto syncVideoMode = [&]() {
    if (ctx.use3DOnTop && !is3DActive) {
      videoSetMode(MODE_5_3D | DISPLAY_BG3_ACTIVE);
      bgSetPriority(bgMain, 0);
      bgSetPriority(0, 1);
      bgUpdate();
      if (!is3DInited) {
        initHardware3D();
        is3DInited = true;
      }
      is3DActive = true;
    } else if (!ctx.use3DOnTop && is3DActive) {
      videoSetMode(MODE_5_2D | DISPLAY_BG3_ACTIVE);
      bgSetPriority(bgMain, 0);
      bgUpdate();
      is3DActive = false;
    }
  };

  // Render and blit initial frame immediately before first VBlank wait
  syncVideoMode();
  currentScene->renderTop(ctx, topCanvas);
  drawBootStage(subGfx, 3, colTeal); // Sub 3: renderTop done
  currentScene->renderBottom(ctx, botCanvas);
  drawBootStage(subGfx, 4, colTeal); // Sub 4: renderBottom done
  topCanvas.blitToVram(mainGfx);
  botCanvas.blitToVram(subGfx);

  hangu::InputState in{};
  bool prevTouching = false;
  uint32_t prevKeysHeld = 0;

#ifdef __BLOCKSDS__
  while (!ctx.quitRequested) {
    pumpPendingIrqs();
#else
  while (pmMainLoop() && !ctx.quitRequested) {
#endif
    scanKeys();

    // Read direct ARM7->ARM9 Main RAM mailbox (bypasses FIFO/IRQ quirks on NTR emulators)
    HanguArm7To9* arm7In = HANGU_ARM7_TO_9;
    DC_InvalidateRange(arm7In, sizeof(HanguArm7To9));

    uint32_t held = (~static_cast<uint32_t>(REG_KEYINPUT)) & 0x03FFu;
    bool touching = false;
    int tx = in.touchX;
    int ty = in.touchY;

    if (arm7In->magic == HANGU_IPC_MAGIC) {
      uint16_t kxy = arm7In->keyxy;
      if ((kxy & (1u << 0)) == 0) held |= KEY_X;
      if ((kxy & (1u << 1)) == 0) held |= KEY_Y;
      if (arm7In->penDown) {
        held |= KEY_TOUCH;
        touching = true;
        tx = arm7In->px;
        ty = arm7In->py;
      }
    } else {
      uint32_t libHeld = keysHeld();
      held |= (libHeld & (KEY_X | KEY_Y | KEY_TOUCH));
      touching = (held & KEY_TOUCH) != 0;
      if (touching) {
        touchPosition tp{};
        touchRead(&tp);
        tx = tp.px;
        ty = tp.py;
      }
    }

    in.keysDown = held & ~prevKeysHeld;
    in.keysHeld = held;
    prevKeysHeld = held;

    in.touchDown = touching && !prevTouching;
    in.touchHeld = touching;
    in.touchUp = !touching && prevTouching;
    in.prevTouchX = in.touchX;
    in.prevTouchY = in.touchY;
    if (touching) {
      in.touchX = tx;
      in.touchY = ty;
    }
    prevTouching = touching;

    ctx.audio.updateFrame();
    currentScene->update(ctx, in);

    if (ctx.sceneChangePending) {
      ctx.sceneChangePending = false;
      currentScene->onExit(ctx);
      currentScene = makeScene(ctx.requestedScene);
      currentScene->onEnter(ctx);
      syncVideoMode();
    }

    currentScene->renderTop(ctx, topCanvas);
    currentScene->renderBottom(ctx, botCanvas);
    if (ctx.use3DOnTop) {
      currentScene->render3D(ctx);
      glFlush(0);
    }

    swiWaitForVBlank();
    topCanvas.blitToVram(mainGfx);
    botCanvas.blitToVram(subGfx);
  }

  ctx.persistIfDirty();
  return 0;
}

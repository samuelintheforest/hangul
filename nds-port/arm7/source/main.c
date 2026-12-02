// Custom 32-bit ARM7 core for Hangu DS.
// Designed for 100% compatibility across real DS/DSi hardware, DeSmuME, melonDS,
// and NTR emulators like DraStic (Anbernic RG DS) by:
//  - Compiling in 32-bit ARM mode (-marm)
//  - Using real DS NTR hardware registers (matching commercial NTR ROMs)
//  - Polling REG_VCOUNT directly (zero reliance on ARM7 HLE BIOS swiIntrWait/svc 0x06)
//  - Reading TSC X/Y via standard SPI (0xD1 / 0x91 / 0x84) with safe calibration fallback
//  - Reading DS hardware RTC and publishing unix time + Y/M/D for SM-2 SRS & Calendar
//  - Publishing touch/X/Y/RTC and servicing ADPCM audio via cache-line-isolated Main RAM mailbox

#include <nds.h>
#include <nds/arm7/clock.h>
#include "core/shared_ipc.h"

#define REG_ARM7_VCOUNT  (*(volatile uint16_t*)0x04000006u)
#define REG_ARM7_KEYXY   (*(volatile uint16_t*)0x04000136u)
#define REG_ARM7_SPICNT  (*(volatile uint16_t*)0x040001C0u)
#define REG_ARM7_SPIDATA (*(volatile uint16_t*)0x040001C2u)

#define SPI_BUSY_BIT     0x0080u
#define SPI_TSC_HOLD     0x8A01u /* Enable | Continuous | Touch | 2MHz */
#define SPI_TSC_RELEASE  0x8201u /* Enable | Single     | Touch | 2MHz */

typedef struct {
  int32_t calX1, calX2, calX1px, calX2px;
  int32_t calY1, calY2, calY1px, calY2px;
  uint16_t valid;
  uint16_t source;
} TouchCal;

static TouchCal gCal;
static uint32_t gLastSoundSeq = 0;

static inline void spiWaitReady(void) {
  while (REG_ARM7_SPICNT & SPI_BUSY_BIT) {
    __asm__ volatile("nop" ::: "memory");
  }
}

static void tscArmPenIrq(void) {
  // Exact NTR SDK sequence (same as commercial NTR games) to arm PENIRQ
  spiWaitReady();
  REG_ARM7_SPICNT = SPI_TSC_HOLD;
  REG_ARM7_SPIDATA = 0x84u;
  spiWaitReady();
  REG_ARM7_SPIDATA = 0x00u;
  spiWaitReady();
  REG_ARM7_SPICNT = SPI_TSC_RELEASE;
  REG_ARM7_SPIDATA = 0x00u;
  spiWaitReady();
}

static uint16_t tscMeasureChannelMedian(uint8_t cmd) {
  uint16_t samples[5];

  spiWaitReady();
  REG_ARM7_SPICNT = SPI_TSC_HOLD;
  REG_ARM7_SPIDATA = cmd;
  spiWaitReady();

  // Discard first dummy conversion byte pair to settle ADC multiplexer
  REG_ARM7_SPIDATA = 0x00u;
  spiWaitReady();
  REG_ARM7_SPIDATA = cmd;
  spiWaitReady();

  for (int i = 0; i < 5; ++i) {
    REG_ARM7_SPIDATA = 0x00u;
    spiWaitReady();
    uint16_t hi = REG_ARM7_SPIDATA & 0xFFu;

    if (i == 4) {
      REG_ARM7_SPICNT = SPI_TSC_RELEASE;
      REG_ARM7_SPIDATA = 0x00u;
    } else {
      REG_ARM7_SPIDATA = cmd;
    }
    spiWaitReady();
    uint16_t lo = REG_ARM7_SPIDATA & 0xFFu;

    samples[i] = (uint16_t)((((hi << 8) | lo) & 0x7FF8u) >> 3);
  }

  // Insertion sort 5 elements and return median (index 2)
  for (int i = 1; i < 5; ++i) {
    uint16_t key = samples[i];
    int j = i - 1;
    while (j >= 0 && samples[j] > key) {
      samples[j + 1] = samples[j];
      --j;
    }
    samples[j + 1] = key;
  }
  return samples[2];
}

static int tryLoadCalFromAddr(uint32_t personalDataAddr, uint16_t sourceId) {
  const volatile PERSONAL_DATA* pd = (const volatile PERSONAL_DATA*)personalDataAddr;
  int32_t x1 = pd->calX1;
  int32_t x2 = pd->calX2;
  int32_t x1px = pd->calX1px;
  int32_t x2px = pd->calX2px;
  int32_t y1 = pd->calY1;
  int32_t y2 = pd->calY2;
  int32_t y1px = pd->calY1px;
  int32_t y2px = pd->calY2px;

  if (x2 > x1 + 256 && y2 > y1 + 256 &&
      x2px > x1px + 32 && y2px > y1px + 32 &&
      x1 >= 0 && x2 < 4096 && y1 >= 0 && y2 < 4096 &&
      x2px <= 255 && y2px <= 191) {
    gCal.calX1 = x1;
    gCal.calX2 = x2;
    gCal.calX1px = x1px;
    gCal.calX2px = x2px;
    gCal.calY1 = y1;
    gCal.calY2 = y2;
    gCal.calY1px = y1px;
    gCal.calY2px = y2px;
    gCal.valid = 1;
    gCal.source = sourceId;
    return 1;
  }
  return 0;
}

static void initTouchCalibration(void) {
  gCal.valid = 0;
  gCal.source = 3;

  // 1. Check NTR BIOS/emulator PersonalData at 0x027FFC80 first (commercial NTR standard)
  if (tryLoadCalFromAddr(0x027FFC80u, 1)) return;

  // 2. Check DSi/extended mirror at 0x02FFFC80
  if (tryLoadCalFromAddr(0x02FFFC80u, 2)) return;

  // 3. Fallback: linear 12-bit ADC mapping (never divides by zero!)
  gCal.valid = 0;
  gCal.source = 3;
}

static void calibrateTouch(uint16_t rawX, uint16_t rawY, uint16_t* outPx, uint16_t* outPy) {
  int32_t px, py;
  if (gCal.valid) {
    int32_t dx = gCal.calX2 - gCal.calX1;
    int32_t dy = gCal.calY2 - gCal.calY1;
    px = gCal.calX1px + (((int32_t)rawX - gCal.calX1) * (gCal.calX2px - gCal.calX1px)) / dx;
    py = gCal.calY1px + (((int32_t)rawY - gCal.calY1) * (gCal.calY2px - gCal.calY1px)) / dy;
  } else {
    px = ((int32_t)rawX * 256) >> 12;
    py = ((int32_t)rawY * 192) >> 12;
  }
  if (px < 0) px = 0;
  if (px > 255) px = 255;
  if (py < 0) py = 0;
  if (py > 191) py = 191;
  *outPx = (uint16_t)px;
  *outPy = (uint16_t)py;
}

static uint32_t gregorianToUnix(int y, int m, int d, int hh, int mm, int ss) {
  // Howard Hinnant civil-from-days formula (valid for all Gregorian years >= 1970)
  int adjY = y - (m <= 2 ? 1 : 0);
  int era = (adjY >= 0 ? adjY : adjY - 399) / 400;
  int yoe = adjY - era * 400;
  int doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
  int doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
  int32_t days = era * 146097 + doe - 719468;
  if (days < 0) days = 0;
  return (uint32_t)days * 86400u + (uint32_t)hh * 3600u + (uint32_t)mm * 60u + (uint32_t)ss;
}

static void refreshRtcToMailbox(void) {
  rtcTimeAndDate rtc;
  rtcTimeAndDateGet(&rtc);
  int year = 2000 + (int)rtc.year;
  int month = (int)rtc.month;
  int day = (int)rtc.day;
  int hour = (int)rtc.hours;
  int min = (int)rtc.minutes;
  int sec = (int)rtc.seconds;

  volatile HanguArm7To9* out = HANGU_ARM7_TO_9;
  if (year >= 2000 && year <= 2099 && month >= 1 && month <= 12 && day >= 1 && day <= 31 &&
      hour >= 0 && hour <= 23 && min >= 0 && min <= 59 && sec >= 0 && sec <= 59) {
    out->rtcYear = (uint16_t)year;
    out->rtcMonth = (uint8_t)month;
    out->rtcDay = (uint8_t)day;
    out->rtcHour = (uint8_t)hour;
    out->rtcMinute = (uint8_t)min;
    out->rtcUnixTime = gregorianToUnix(year, month, day, hour, min, sec);
  }
}

static void initSoundHardware(void) {
  powerOn(POWER_SOUND);
  writePowerManagement(PM_CONTROL_REG,
      (readPowerManagement(PM_CONTROL_REG) & ~PM_SOUND_MUTE) | PM_SOUND_AMP);
  REG_SOUNDCNT = SOUND_ENABLE | SOUND_VOL(127);
  for (int ch = 0; ch < 16; ++ch) {
    SCHANNEL_CR(ch) = 0;
  }
}

static void serviceSoundMailbox(void) {
  volatile HanguArm9To7* cmd = HANGU_ARM9_TO_7;
  uint32_t seq = cmd->seq;
  if (seq == gLastSoundSeq) return;
  gLastSoundSeq = seq;

  uint32_t action = cmd->action;
  if (action == HANGU_SND_STOP) {
    SCHANNEL_CR(0) = 0;
  } else if (action == HANGU_SND_PLAY_ADPCM) {
    uint32_t addr = cmd->dataAddr;
    uint32_t len = cmd->dataLen;
    uint16_t rate = cmd->sampleRate;
    uint8_t vol = cmd->volume;
    uint8_t pan = cmd->pan;

    SCHANNEL_CR(0) = 0;
    if (addr >= 0x02000000u && addr < 0x03000000u && len >= 8u && rate >= 1000u) {
      SCHANNEL_SOURCE(0) = addr;
      SCHANNEL_REPEAT_POINT(0) = 0;
      SCHANNEL_LENGTH(0) = len >> 2;
      SCHANNEL_TIMER(0) = SOUND_FREQ(rate);
      SCHANNEL_CR(0) = SCHANNEL_ENABLE | SOUND_ONE_SHOT | SOUND_FORMAT_ADPCM |
                       SOUND_VOL(vol) | SOUND_PAN(pan);
    }
  }
}

static void sampleInputAndPublish(uint32_t frame) {
  uint16_t keyxy = REG_ARM7_KEYXY;
  uint16_t penDown = ((keyxy & 0x0040u) == 0) ? 1u : 0u;
  uint16_t rawX = 0, rawY = 0, px = 0, py = 0;

  if (penDown) {
    rawX = tscMeasureChannelMedian(0xD1u);
    rawY = tscMeasureChannelMedian(0x91u);
    tscArmPenIrq();

    // Re-check pen bit after SPI read (prevents lift-off spikes on real DS hardware)
    keyxy = REG_ARM7_KEYXY;
    if ((keyxy & 0x0040u) != 0 || (rawX == 0 && rawY == 0)) {
      penDown = 0;
    } else {
      calibrateTouch(rawX, rawY, &px, &py);
    }
  }

  volatile HanguArm7To9* out = HANGU_ARM7_TO_9;
  out->keyxy = keyxy;
  out->penDown = penDown;
  if (penDown) {
    out->rawX = rawX;
    out->rawY = rawY;
    out->px = px;
    out->py = py;
  }
  out->calSource = gCal.source;
  out->frameCount = frame;
  out->magic = HANGU_IPC_MAGIC;
}

int main(void) {
  REG_IME = 0;

  initSoundHardware();
  ledBlink(0);
  initTouchCalibration();
  tscArmPenIrq();

  // Initialize libnds IRQ/FIFO too and mirror IRQ vector to 0x0380FFFC (NTR standard)
  irqInit();
  *(volatile uint32_t*)0x0380FFFCu = *(volatile uint32_t*)0x03FFFFFCu;
  fifoInit();
  installSoundFIFO();
  installSystemFIFO();

  // Clear mailboxes before publishing HANGU_IPC_MAGIC
  volatile HanguArm7To9* out = HANGU_ARM7_TO_9;
  out->magic = 0;
  out->frameCount = 0;
  out->keyxy = 0xFFFFu;
  out->penDown = 0;
  out->rawX = 0;
  out->rawY = 0;
  out->px = 0;
  out->py = 0;
  out->calSource = gCal.source;
  out->rtcYear = 2026;
  out->rtcMonth = 12;
  out->rtcDay = 1;
  out->rtcHour = 0;
  out->rtcMinute = 0;
  out->rtcUnixTime = 1796083200u; // 2026-12-01 fallback if RTC unavailable

  refreshRtcToMailbox();

  gLastSoundSeq = HANGU_ARM9_TO_7->seq;

  REG_IME = 1;

  uint32_t frame = 0;
  sampleInputAndPublish(frame);

  // VBlank-paced loop using ARM7 REG_VCOUNT directly (immune to HLE BIOS swiIntrWait quirks)
  while (1) {
    while (REG_ARM7_VCOUNT >= 192u) {
      serviceSoundMailbox();
      __asm__ volatile("nop\nnop\nnop\nnop" ::: "memory");
    }
    while (REG_ARM7_VCOUNT < 192u) {
      serviceSoundMailbox();
      __asm__ volatile("nop\nnop\nnop\nnop" ::: "memory");
    }
    ++frame;
    if ((frame % 30u) == 0u) {
      refreshRtcToMailbox();
    }
    sampleInputAndPublish(frame);
    serviceSoundMailbox();
  }

  return 0;
}

#pragma once

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// Shared Main RAM mailbox in upper NTR RAM (0x023FE000..0x023FE03F):
// - Above ARM9 EWRAM heap limit (0x02380000)
// - Above ARM7 EWRAM stub load area (0x02380000..0x02384000)
// - Below BIOS/TransferRegion/PersonalData/NDSHeader (0x023FF000..0x023FFFFF)
// Split into two 32-byte cache lines so ARM9 DC_InvalidateRange/DC_FlushRange never collide.

#define HANGU_IPC_MAGIC      0x484E4755u /* 'HNGU' */
#define HANGU_ARM7_TO_9_ADDR 0x023FE000u
#define HANGU_ARM9_TO_7_ADDR 0x023FE020u

#define HANGU_SND_NONE       0u
#define HANGU_SND_PLAY_ADPCM 1u
#define HANGU_SND_STOP       2u

typedef struct {
  volatile uint32_t magic;       // 0..3:  HANGU_IPC_MAGIC once ARM7 loop is live
  volatile uint32_t frameCount;  // 4..7:  increments every ARM7 VBlank
  volatile uint16_t keyxy;       // 8..9:  raw REG_KEYXY (0x04000136), active-low bits
  volatile uint16_t penDown;     // 10..11: 1 when touchscreen pressed, 0 otherwise
  volatile uint16_t rawX;        // 12..13: 12-bit TSC X (0..4095)
  volatile uint16_t rawY;        // 14..15: 12-bit TSC Y (0..4095)
  volatile uint16_t px;          // 16..17: calibrated screen X (0..255)
  volatile uint16_t py;          // 18..19: calibrated screen Y (0..191)
  volatile uint16_t calSource;   // 20..21: 1=0x027FFC80, 2=0x02FFFC80, 3=linear fallback
  volatile uint16_t rtcYear;     // 22..23: full year (e.g. 2026) from DS RTC
  volatile uint32_t rtcUnixTime; // 24..27: UTC epoch seconds from DS RTC
  volatile uint8_t  rtcMonth;    // 28: 1..12
  volatile uint8_t  rtcDay;      // 29: 1..31
  volatile uint8_t  rtcHour;     // 30: 0..23
  volatile uint8_t  rtcMinute;   // 31: 0..59
} HanguArm7To9;

typedef struct {
  volatile uint32_t seq;         // incremented by ARM9 to dispatch a command
  volatile uint32_t action;      // HANGU_SND_*
  volatile uint32_t dataAddr;    // physical Main RAM pointer to ADPCM buffer
  volatile uint32_t dataLen;     // byte length of ADPCM buffer
  volatile uint16_t sampleRate;  // playback Hz
  volatile uint8_t  volume;      // 0..127
  volatile uint8_t  pan;         // 0..127 (64 = center)
  volatile uint32_t pad[3];
} HanguArm9To7;

#define HANGU_ARM7_TO_9 ((HanguArm7To9*)HANGU_ARM7_TO_9_ADDR)
#define HANGU_ARM9_TO_7 ((HanguArm9To7*)HANGU_ARM9_TO_7_ADDR)

#ifdef __cplusplus
}
#endif

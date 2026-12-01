#pragma once

#include "core/types.hpp"
#include <cstdint>
#include <cstdio>
#include <string>
#include <string_view>
#include <vector>

namespace hangu {

struct AudioIndexRecord {
  uint32_t hash = 0;
  uint32_t normOff = 0;
  uint32_t normLen = 0;
  uint32_t slowOff = 0;
  uint32_t slowLen = 0;
};

int getPlaybackHzForSpeed(AudioSpeedMode speed, int baseSampleRate = 16000);

class AudioEngine {
public:
  ~AudioEngine();
  bool open(const char* idxPath, const char* pakPath);
  void close();
  bool isReady() const { return pakFile_ != nullptr && !index_.empty(); }

  void setSpeedMode(AudioSpeedMode speed) { speed_ = speed; }
  void speak(std::string_view text);
  void speakByMode(std::string_view wordText, std::string_view sentenceText, AudioReadMode mode);
  void speakSequence(const std::vector<std::string>& texts);
  void stop();
  void updateFrame(); // Call once per VBlank (60 Hz) to advance sequential clips

  bool isPlaying() const { return framesRemaining_ > 0 || !queue_.empty(); }

private:
  std::FILE* pakFile_ = nullptr;
  uint16_t sampleRate_ = 16000;
  std::vector<AudioIndexRecord> index_;
  AudioSpeedMode speed_ = AudioSpeedMode::Normal;

  // Single reusable sample buffer (~96 KB max for ~12s ADPCM sentence)
  std::vector<uint8_t> pcmBuf_;
  std::vector<std::string> queue_;
  int activeChannel_ = -1;
  int framesRemaining_ = 0;

  const AudioIndexRecord* findRecord(uint32_t hash) const;
  void startNextFromQueue();
};

} // namespace hangu

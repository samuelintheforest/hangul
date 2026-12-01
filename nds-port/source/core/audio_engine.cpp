#include "core/audio_engine.hpp"
#include "core/utf8.hpp"
#include <algorithm>
#include <cstring>

#ifdef ARM9
#include <nds.h>
#include "core/shared_ipc.h"
#endif

namespace hangu {

int getPlaybackHzForSpeed(AudioSpeedMode speed, int baseSampleRate) {
  switch (speed) {
    case AudioSpeedMode::UltraSlow:
      // Plays pre-stretched Slow (0.68x) stream at 80% Hz -> ~0.54x crisp ultra-slow!
      return (baseSampleRate * 4) / 5;
    case AudioSpeedMode::Slow:
    case AudioSpeedMode::Normal:
    default:
      return baseSampleRate;
  }
}

AudioEngine::~AudioEngine() {
  close();
}

bool AudioEngine::open(const char* idxPath, const char* pakPath) {
  close();
  std::FILE* idx = std::fopen(idxPath, "rb");
  if (!idx) return false;

  uint8_t hdr[12];
  if (std::fread(hdr, 1, 12, idx) != 12 || std::memcmp(hdr, "HNAI", 4) != 0) {
    std::fclose(idx);
    return false;
  }
  sampleRate_ = static_cast<uint16_t>(hdr[6] | (hdr[7] << 8));
  uint32_t count = static_cast<uint32_t>(hdr[8]) |
                   (static_cast<uint32_t>(hdr[9]) << 8) |
                   (static_cast<uint32_t>(hdr[10]) << 16) |
                   (static_cast<uint32_t>(hdr[11]) << 24);

  index_.resize(count);
  if (count > 0 && std::fread(index_.data(), sizeof(AudioIndexRecord), count, idx) != count) {
    index_.clear();
    std::fclose(idx);
    return false;
  }
  std::fclose(idx);

  pakFile_ = std::fopen(pakPath, "rb");
  if (!pakFile_) {
    index_.clear();
    return false;
  }

  pcmBuf_.reserve(65536);
  return true;
}

void AudioEngine::close() {
  stop();
  if (pakFile_) {
    std::fclose(pakFile_);
    pakFile_ = nullptr;
  }
  index_.clear();
}

const AudioIndexRecord* AudioEngine::findRecord(uint32_t hash) const {
  auto it = std::lower_bound(
      index_.begin(), index_.end(), hash,
      [](const AudioIndexRecord& rec, uint32_t h) { return rec.hash < h; });
  if (it != index_.end() && it->hash == hash) return &(*it);
  return nullptr;
}

void AudioEngine::stop() {
  queue_.clear();
  framesRemaining_ = 0;
#ifdef ARM9
  if (activeChannel_ >= 0) {
    HanguArm9To7* cmd = HANGU_ARM9_TO_7;
    cmd->action = HANGU_SND_STOP;
    cmd->seq = cmd->seq + 1;
    DC_FlushRange(cmd, sizeof(HanguArm9To7));
    activeChannel_ = -1;
  }
#endif
}

void AudioEngine::speak(std::string_view text) {
  std::string clean = stripParentheses(text);
  if (clean.empty()) return;
  speakSequence({clean});
}

void AudioEngine::speakByMode(std::string_view wordText, std::string_view sentenceText, AudioReadMode mode) {
  std::string w = stripParentheses(wordText);
  std::string s = stripParentheses(sentenceText);
  std::vector<std::string> seq;
  if (mode == AudioReadMode::Word) {
    if (!w.empty()) seq.push_back(w);
    else if (!s.empty()) seq.push_back(s);
  } else if (mode == AudioReadMode::Sentence) {
    if (!s.empty()) seq.push_back(s);
    else if (!w.empty()) seq.push_back(w);
  } else {
    if (!w.empty()) seq.push_back(w);
    if (!s.empty() && s != w) seq.push_back(s);
  }
  if (!seq.empty()) speakSequence(seq);
}

void AudioEngine::speakSequence(const std::vector<std::string>& texts) {
  stop();
  if (!isReady()) return;
  for (const auto& t : texts) {
    std::string c = stripParentheses(t);
    if (!c.empty()) queue_.push_back(std::move(c));
  }
  startNextFromQueue();
}

void AudioEngine::startNextFromQueue() {
  if (!pakFile_) return;
  while (!queue_.empty()) {
    std::string next = std::move(queue_.front());
    queue_.erase(queue_.begin());

    const AudioIndexRecord* rec = findRecord(fnv1a32(next));
    if (!rec) continue;

    bool useSlow = (speed_ == AudioSpeedMode::Slow || speed_ == AudioSpeedMode::UltraSlow);
    uint32_t off = useSlow ? rec->slowOff : rec->normOff;
    uint32_t len = useSlow ? rec->slowLen : rec->normLen;
    if (len < 8 || len > 196608u) continue;

    pcmBuf_.resize(len);
    std::fseek(pakFile_, static_cast<long>(off), SEEK_SET);
    if (std::fread(pcmBuf_.data(), 1, len, pakFile_) != len) continue;

    int hz = getPlaybackHzForSpeed(speed_, sampleRate_);
    // ADPCM = 2 samples per byte after 4-byte header
    uint32_t numSamples = (len - 4) * 2;
    framesRemaining_ = static_cast<int>((numSamples * 60ull) / static_cast<uint64_t>(hz)) + 8;

#ifdef ARM9
    DC_FlushRange(pcmBuf_.data(), len);
    HanguArm9To7* cmd = HANGU_ARM9_TO_7;
    cmd->action = HANGU_SND_PLAY_ADPCM;
    cmd->dataAddr = static_cast<uint32_t>(reinterpret_cast<uintptr_t>(pcmBuf_.data()));
    cmd->dataLen = len;
    cmd->sampleRate = static_cast<uint16_t>(hz);
    cmd->volume = 127;
    cmd->pan = 64;
    cmd->seq = cmd->seq + 1;
    DC_FlushRange(cmd, sizeof(HanguArm9To7));
    activeChannel_ = 0;
#endif
    return;
  }
}

void AudioEngine::updateFrame() {
  if (framesRemaining_ > 0) {
    framesRemaining_--;
    if (framesRemaining_ == 0) {
#ifdef ARM9
      if (activeChannel_ >= 0) {
        HanguArm9To7* cmd = HANGU_ARM9_TO_7;
        cmd->action = HANGU_SND_STOP;
        cmd->seq = cmd->seq + 1;
        DC_FlushRange(cmd, sizeof(HanguArm9To7));
        activeChannel_ = -1;
      }
#endif
      if (!queue_.empty()) {
        startNextFromQueue();
      }
    }
  }
}

} // namespace hangu

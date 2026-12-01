#include "core/audio_engine.hpp"
#include "core/font_engine.hpp"
#include "core/hangul_ime.hpp"
#include "core/nlp_engine.hpp"
#include "core/progress_service.hpp"
#include "core/vocab_store.hpp"
#include <cassert>
#include <cstdio>
#include <iostream>

using namespace hangu;

static void testHangulIme() {
  HangulIme ime;
  // Type "먹었어요" jamo by jamo: ㅁ ㅓ ㄱ ㅇ ㅓ ㅆ ㅇ ㅓ ㅇ ㅛ
  ime.inputJamo(0x3141); // ㅁ
  ime.inputJamo(0x3153); // ㅓ
  ime.inputJamo(0x3131); // ㄱ -> 먹
  ime.inputJamo(0x3147); // ㅇ
  ime.inputJamo(0x3153); // ㅓ -> 먹어
  ime.inputJamo(0x3146); // ㅆ -> 먹었
  ime.inputJamo(0x3147); // ㅇ
  ime.inputJamo(0x3153); // ㅓ -> 먹었어
  ime.inputJamo(0x3147); // ㅇ
  ime.inputJamo(0x315B); // ㅛ -> 먹었어요
  assert(ime.text() == "먹었어요");

  // Backspace jamo by jamo from 요 -> ㅇ -> 먹었어
  ime.backspace();
  ime.backspace();
  assert(ime.text() == "먹었어");

  // Syllable resplit: type ㅎ ㅏ ㄴ + ㅏ -> 하나!
  ime.clear();
  ime.inputJamo(0x314E); // ㅎ
  ime.inputJamo(0x314F); // ㅏ
  ime.inputJamo(0x3134); // ㄴ -> 한
  ime.inputJamo(0x314F); // ㅏ -> 하나
  assert(ime.text() == "하나");

  // Compound vowel ㅗ + ㅏ = ㅘ: ㅂ ㅗ ㅏ ㅇ ㅛ -> 봐요
  ime.clear();
  ime.inputJamo(0x3142); // ㅂ
  ime.inputJamo(0x3157); // ㅗ
  ime.inputJamo(0x314F); // ㅏ -> 봐
  ime.inputJamo(0x3147); // ㅇ
  ime.inputJamo(0x315B); // ㅛ -> 봐요
  assert(ime.text() == "봐요");

  // Normalization & match
  assert(isKoreanWriteMatch("네 그 말이 맞아요", "네, 그 말이 맞아요."));
  assert(isKoreanWriteMatch("k-pop", "케이팝", {"K-POP"}));
  assert(!isKoreanWriteMatch("먹어요", "마시다", {"마셔요"}));

  std::cout << "[PASS] testHangulIme\n";
}

static void testVocabAndNlp() {
  VocabStore store;
  bool ok = store.loadFromFile("nitrofiles/data/vocab.bin");
  assert(ok);
  assert(store.entries().size() == 374);
  assert(store.conjugatableEntries().size() == 61);

  const VocabEntry* fourteen = store.findByKorean("십사");
  assert(fourteen != nullptr);
  assert(fourteen->english == "fourteen");

  const VocabEntry* cold = store.findByKorean("춥다");
  assert(cold != nullptr);
  auto analysis = analyzeConjugation(*cold);
  assert(analysis.ruleId == "bieup-irregular");

  const VocabEntry* listen = store.findByKorean("듣다");
  assert(listen != nullptr);
  assert(analyzeConjugation(*listen).ruleId == "digeut-irregular");

  // Morpheme resolution
  auto res = resolveToken("공원에서", store.entries());
  assert(res.matched);
  assert(res.rootKorean == "공원");
  assert(res.particle == "-에서");

  // Sino Korean calendar numbers
  assert(sinoNumberToKorean(2026) == "이천이십육");
  assert(sinoNumberToKorean(15) == "십오");
  assert(sinoNumberToKorean(31) == "삼십일");

  std::cout << "[PASS] testVocabAndNlp (374 entries, 61 conjugatable)\n";
}

static void testProgressAndAudioAndFont() {
  assert(computeMasteryStatus(0, 0, 0) == MasteryStatus::New);
  assert(computeMasteryStatus(1, 1, 1) == MasteryStatus::Learning);
  assert(computeMasteryStatus(4, 3, 1) == MasteryStatus::Learning);
  assert(computeMasteryStatus(4, 3, 2) == MasteryStatus::Mastered);

  assert(getPlaybackHzForSpeed(AudioSpeedMode::UltraSlow, 16000) <
         getPlaybackHzForSpeed(AudioSpeedMode::Slow, 16000));

  FontEngine font;
  assert(font.open("nitrofiles/fonts/hangul.hbf"));
  int w16 = font.measureWidth("안녕하세요", FontSize::Large16);
  assert(w16 >= 70 && w16 <= 80); // Galmuri14 = 5 * 15px = 75px
  assert(font.getGlyph(0xAC00, FontSize::Small12) != nullptr);

  AudioEngine audio;
  assert(audio.open("nitrofiles/audio/audio_idx.bin", "nitrofiles/audio/audio.pak"));
  assert(audio.isReady());

  std::cout << "[PASS] testProgressAndAudioAndFont\n";
}

int main() {
  testHangulIme();
  testVocabAndNlp();
  testProgressAndAudioAndFont();
  std::cout << "ALL HOST TESTS PASSED!\n";
  return 0;
}

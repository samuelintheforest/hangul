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

  // Normalization, match & Levenshtein typo tolerance (5+ chars only)
  assert(isKoreanWriteMatch("네 그 말이 맞아요", "네, 그 말이 맞아요."));
  assert(isKoreanWriteMatch("k-pop", "케이팝", {"K-POP"}));
  assert(!isKoreanWriteMatch("먹어요", "마시다", {"마셔요"}));

  auto typoOk = evaluateKoreanWriteAnswer("안녕하세여", "안녕하세요", {}, true);
  assert(typoOk.correct && typoOk.typoWarning);
  auto exactOk = evaluateKoreanWriteAnswer("안녕하세요", "안녕하세요", {}, true);
  assert(exactOk.correct && !exactOk.typoWarning);
  auto shortStrict = evaluateKoreanWriteAnswer("자다", "사다", {}, true);
  assert(!shortStrict.correct);
  auto copyStrict = evaluateKoreanWriteAnswer("안녕하세여", "안녕하세요", {}, false);
  assert(!copyStrict.correct);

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

  // Coupled Mastery State Machine + SM-2 SRS + Leech + Latency tests
  ProgressService ps;
  const uint32_t kBaseTime = 1796115600u; // 2026-12-01
  const uint32_t kHash = 0x12345678u;

  // Pick wrong -> stay 0, record confusion
  auto r0 = ps.recordLearnAttempt({kHash, PromptType::Pick, false, 2000, false, 0xABCDEF01u, kBaseTime});
  assert(r0.next.masteryState == 0);
  assert(r0.next.confusedIds[0] == 0xABCDEF01u);
  assert(r0.next.lapses == 0);

  // Pick right -> 1 (Familiar)
  auto r1 = ps.recordLearnAttempt({kHash, PromptType::Pick, true, 1800, false, 0, kBaseTime + 10});
  assert(r1.next.masteryState == 1);

  // Familiar wrong -> demote to 0 (Pick)
  auto r2 = ps.recordLearnAttempt({kHash, PromptType::Write, false, 3000, false, 0, kBaseTime + 20});
  assert(r2.next.masteryState == 0 && r2.demotedToPick && r2.next.lapses == 0);

  // Climb 0 -> 1 -> 2 -> 3 (SRS Pass 1 = 1 day)
  ps.recordLearnAttempt({kHash, PromptType::Pick, true, 1500, false, 0, kBaseTime + 30});
  auto rKnown = ps.recordLearnAttempt({kHash, PromptType::Write, true, 2500, false, 0, kBaseTime + 40});
  assert(rKnown.next.masteryState == 2);
  auto rMast = ps.recordLearnAttempt({kHash, PromptType::Write, true, 2500, false, 0, kBaseTime + 50});
  assert(rMast.next.masteryState == 3);
  assert(rMast.next.intervalDays == 1);
  assert(!isFullyMastered(rMast.next));
  assert(!isSrsDue(rMast.next, kBaseTime + 60));
  assert(isSrsDue(rMast.next, kBaseTime + kDaySeconds + 60));

  // Day 1: slow SRS review (> 12s) -> interval = 6d, EF stays 250 (not bumped)
  auto rPass2 = ps.recordLearnAttempt({kHash, PromptType::Write, true, 14500, false, 0, kBaseTime + kDaySeconds + 100});
  assert(rPass2.hesitant);
  assert(rPass2.next.intervalDays == 6);
  assert(rPass2.next.easeFactorX100 == 250);
  assert(rPass2.next.distinctCorrectDays == 2);

  // Day 7: fast -> EF 260, interval = round(6 * 2.6) = 16d
  auto rPass3 = ps.recordLearnAttempt({kHash, PromptType::Write, true, 2200, false, 0, kBaseTime + 7 * kDaySeconds});
  assert(rPass3.next.easeFactorX100 == 260);
  assert(rPass3.next.intervalDays == 16);
  assert(rPass3.next.distinctCorrectDays == 3);
  assert(!isFullyMastered(rPass3.next));

  // Day 23: fast -> interval >= 21d & distinctDays >= 3 -> Fully Mastered!
  auto rPass4 = ps.recordLearnAttempt({kHash, PromptType::Write, true, 2000, false, 0, kBaseTime + 23 * kDaySeconds});
  assert(rPass4.next.intervalDays >= 21);
  assert(isFullyMastered(rPass4.next));

  // Override restore check + Leech detection
  WordProgress preFail = ps.getWordProgress(kHash);
  auto rFail = ps.recordLearnAttempt({kHash, PromptType::Write, false, 4000, false, 0, kBaseTime + 30 * kDaySeconds});
  assert(rFail.next.masteryState == 1 && rFail.next.lapses == 1);
  ps.restoreWordProgress(preFail);
  assert(ps.getWordProgress(kHash).masteryState == 3 && ps.getWordProgress(kHash).lapses == 0);

  // Trigger leech after 5 lapses
  WordProgress leechSeed{};
  leechSeed.idHash = 0xCAFEBABEu;
  leechSeed.masteryState = 3;
  leechSeed.lapses = 4;
  leechSeed.easeFactorX100 = 140;
  ps.restoreWordProgress(leechSeed);
  auto rLeech = ps.recordLearnAttempt({0xCAFEBABEu, PromptType::Write, false, 3000, false, 0, kBaseTime});
  assert(rLeech.newlyFlaggedLeech && rLeech.next.isLeech == 1 && rLeech.next.masteryState == 0);
  assert(rLeech.next.easeFactorX100 == kMinEaseFactorX100);

  // Save v2 round-trip verification
  assert(ps.writeSave("/tmp/hangu_test_save_v2.bin"));
  ProgressService psReload;
  psReload.loadSave("/tmp/hangu_test_save_v2.bin");
  assert(psReload.getWordProgress(kHash).masteryState == 3);
  assert(psReload.getWordProgress(kHash).intervalDays >= 21);
  assert(psReload.getWordProgress(0xCAFEBABEu).isLeech == 1);
  std::remove("/tmp/hangu_test_save_v2.bin");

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

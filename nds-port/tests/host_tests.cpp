#include "core/audio_engine.hpp"
#include "core/canvas_2d.hpp"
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

  // Save v3 round-trip verification (settings + deck filter + word mastery + CRC corruption guard)
  ps.settings().darkTheme = false;
  ps.settings().showRomanization = true;
  ps.settings().autoPlayAudio = true;
  ps.settings().audioSpeed = AudioSpeedMode::Slow;
  ps.settings().verbDisplayForm = VerbDisplayForm::Present;
  ps.filter().scope = FilterScope::Category;
  ps.filter().categoryMask = 0x0005u;
  ps.bumpSaveSeq();

  auto blob = ps.serializeSave();
  assert(blob.size() > 32 && blob.size() < 4096);
  size_t peekLen = 0;
  uint32_t peekSeq = 0;
  assert(ProgressService::peekSaveHeader(blob.data(), blob.size(), &peekLen, &peekSeq));
  assert(peekLen == blob.size() && peekSeq == 1);

  ProgressService psMemReload;
  uint32_t loadedSeq = 0;
  assert(psMemReload.deserializeSave(blob.data(), blob.size(), &loadedSeq));
  assert(loadedSeq == 1);
  assert(psMemReload.settings().darkTheme == false);
  assert(psMemReload.settings().showRomanization == true);
  assert(psMemReload.settings().autoPlayAudio == true);
  assert(psMemReload.settings().audioSpeed == AudioSpeedMode::Slow);
  assert(psMemReload.settings().verbDisplayForm == VerbDisplayForm::Present);
  assert(psMemReload.filter().scope == FilterScope::Category);
  assert(psMemReload.filter().categoryMask == 0x0005u);
  assert(psMemReload.getWordProgress(kHash).masteryState == 3);
  assert(psMemReload.getWordProgress(kHash).intervalDays >= 21);
  assert(psMemReload.getWordProgress(0xCAFEBABEu).isLeech == 1);

  // Corrupted byte must fail CRC32 check cleanly
  blob.back() ^= 0x55u;
  ProgressService psBad;
  assert(!psBad.deserializeSave(blob.data(), blob.size()));

  assert(ps.writeSave("/tmp/hangu_test_save_v3.bin"));
  ProgressService psReload;
  psReload.loadSave("/tmp/hangu_test_save_v3.bin");
  assert(psReload.getWordProgress(kHash).masteryState == 3);
  assert(psReload.settings().verbDisplayForm == VerbDisplayForm::Present);
  assert(psReload.filter().categoryMask == 0x0005u);
  std::remove("/tmp/hangu_test_save_v3.bin");

  assert(getPlaybackHzForSpeed(AudioSpeedMode::UltraSlow, 16000) <
         getPlaybackHzForSpeed(AudioSpeedMode::Slow, 16000));

  FontEngine font;
  assert(font.open("nitrofiles/fonts/hangul.hbf"));
  int w16 = font.measureWidth("안녕하세요", FontSize::Large16);
  assert(w16 >= 70 && w16 <= 80); // Galmuri14 = 5 * 15px = 75px
  assert(font.getGlyph(0xAC00, FontSize::Small12) != nullptr);

  // Verify Canvas2D wrapping, character-level breaking, clipping, and scrollable boxes
  Canvas2D canvas(font);
  auto pal = getPalette(true);
  const std::string longEn = "ui; a word used to indicate that the preceding noun modifies the following noun";
  auto wrappedEn = canvas.wrapLines(longEn, 110, FontSize::Small12);
  assert(wrappedEn.size() >= 3);
  for (const auto& ln : wrappedEn) {
    assert(font.measureWidth(ln, FontSize::Small12) <= 110);
  }
  const std::string longUnspacedKo = "가게하고카페사이에식당이있어요정말맛있어요";
  auto wrappedKo = canvas.wrapLines(longUnspacedKo, 100, FontSize::Small12);
  assert(wrappedKo.size() >= 2);
  for (const auto& ln : wrappedKo) {
    assert(font.measureWidth(ln, FontSize::Small12) <= 100);
  }
  int scroll = 0;
  int maxScroll = canvas.drawScrollableText(Rect{8, 8, 120, 30}, longEn, pal.text, FontSize::Small12, scroll, pal);
  assert(maxScroll >= 2 && scroll == 0);
  scroll = 999;
  canvas.drawScrollableText(Rect{8, 8, 120, 30}, longEn, pal.text, FontSize::Small12, scroll, pal);
  assert(scroll == maxScroll);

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

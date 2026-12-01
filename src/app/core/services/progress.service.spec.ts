import { describe, expect, it } from 'vitest';
import { sinoNumberToKorean } from '../../features/games/calendar-lab/calendar-data';
import {
  evaluateKoreanWriteAnswer,
  levenshteinDistance,
} from '../../shared/components/hangul-write-input.component';
import { MasteryState, WordProgress } from '../models/progress.model';
import { VocabEntry } from '../models/vocab.model';
import { KoreanNlpService } from './korean-nlp.service';
import {
  DEFAULT_EASE_FACTOR,
  LEECH_LAPSE_THRESHOLD,
  MIN_EASE_FACTOR,
  applyLearnAttempt,
  computeMasteryStatus,
  createDefaultWordProgress,
  filterVocabEntries,
  getMasteryStateLabel,
  getPreferredKoreanText,
  getPreferredSpeechText,
  getStatusLabel,
  isFullyMastered,
  isSrsDue,
  selectMicroRoundBatch,
  selectSessionCards,
} from './progress.service';
import { getSpeechRateForSpeed, resolveTextsForAudioMode } from './speech.service';

function makeEntry(
  id: string,
  category: string,
  subcategory = 'General',
  english = id,
  korean = id
): VocabEntry {
  return {
    id,
    english,
    koreanWithRomanization: `${korean} [${id}]`,
    korean,
    baseKorean: korean,
    romanization: id,
    exampleSentenceRaw: '',
    exampleKo: '',
    exampleEn: '',
    presentPolite: '',
    pastPolite: '',
    category,
    subcategory,
    pages: '1',
    quizletWord: english,
    quizletDefinition: korean,
  };
}

const DAY_MS = 86_400_000;
const BASE_TIME = Date.UTC(2026, 11, 1, 9, 0, 0);

describe('ProgressService Mastery State Machine, SM-2 SRS, Typo Tolerance & Distractors', () => {
  it('enforces Pick (0) -> Write (1) -> Write (2) -> Mastered SRS (3) progression and demotions', () => {
    let wp = createDefaultWordProgress('w1');
    expect(wp.masteryState).toBe(0);
    expect(getMasteryStateLabel(wp)).toBe('Unseen');

    // Wrong on Pick (0): stays 0, records confusion pair
    const missPick = applyLearnAttempt(wp, {
      vocabId: 'w1',
      promptType: 'pick',
      correct: false,
      responseMs: 2500,
      confusedWithId: 'w_conf',
      nowMs: BASE_TIME,
    });
    wp = missPick.next;
    expect(wp.masteryState).toBe(0);
    expect(wp.lapses).toBe(0);
    expect(wp.confusedWith).toEqual(['w_conf']);

    // Correct on Pick (0) -> Familiar (1)
    wp = applyLearnAttempt(wp, {
      vocabId: 'w1',
      promptType: 'pick',
      correct: true,
      responseMs: 2000,
      nowMs: BASE_TIME + 1000,
    }).next;
    expect(wp.masteryState).toBe(1);
    expect(getMasteryStateLabel(wp)).toBe('Familiar');

    // Wrong on Familiar (1) -> demotes back to 0 (Pick), no lapse yet (only lapses >= state 2)
    const missFamiliar = applyLearnAttempt(wp, {
      vocabId: 'w1',
      promptType: 'write',
      correct: false,
      responseMs: 4000,
      nowMs: BASE_TIME + 2000,
    });
    wp = missFamiliar.next;
    expect(wp.masteryState).toBe(0);
    expect(missFamiliar.demotedToPick).toBe(true);
    expect(wp.lapses).toBe(0);

    // Climb 0 -> 1 -> 2 -> 3
    wp = applyLearnAttempt(wp, { vocabId: 'w1', promptType: 'pick', correct: true, responseMs: 1800, nowMs: BASE_TIME + 3000 }).next;
    expect(wp.masteryState).toBe(1);
    wp = applyLearnAttempt(wp, { vocabId: 'w1', promptType: 'write', correct: true, responseMs: 3200, nowMs: BASE_TIME + 4000 }).next;
    expect(wp.masteryState).toBe(2);
    expect(getMasteryStateLabel(wp)).toBe('Known');

    // Wrong on Known (2) -> demotes to 1 (Familiar), increments lapses, resets streak
    wp = applyLearnAttempt(wp, { vocabId: 'w1', promptType: 'write', correct: false, responseMs: 3500, nowMs: BASE_TIME + 5000 }).next;
    expect(wp.masteryState).toBe(1);
    expect(wp.streak).toBe(0);
    expect(wp.lapses).toBe(1);
    expect(getMasteryStateLabel(wp)).toBe('Relearning');

    // Re-climb 1 -> 2 -> 3 (enters SRS Pass 1 = 1 day)
    wp = applyLearnAttempt(wp, { vocabId: 'w1', promptType: 'write', correct: true, responseMs: 2500, nowMs: BASE_TIME + 6000 }).next;
    expect(wp.masteryState).toBe(2);
    wp = applyLearnAttempt(wp, { vocabId: 'w1', promptType: 'write', correct: true, responseMs: 2500, nowMs: BASE_TIME + 7000 }).next;
    expect(wp.masteryState).toBe(3);
    expect(wp.intervalDays).toBe(1);
    expect(getMasteryStateLabel(wp)).toBe('Learned');
    expect(isFullyMastered(wp)).toBe(false);
    expect(isSrsDue(wp, BASE_TIME + 7000)).toBe(false);
    expect(isSrsDue(wp, BASE_TIME + DAY_MS + 8000)).toBe(true);
  });

  it('schedules SM-2 intervals (1d -> 6d -> I*EF), enforces True Mastery threshold & silent latency signal', () => {
    // Start at Known (2) on Day 0
    let wp: WordProgress = { ...createDefaultWordProgress('w2'), masteryState: 2 as MasteryState, distinctCorrectDays: 0 };

    // Day 0: Known -> Mastered (Pass 1 = 1 day, distinctCorrectDays = 1)
    wp = applyLearnAttempt(wp, { vocabId: 'w2', promptType: 'write', correct: true, responseMs: 2500, nowMs: BASE_TIME }).next;
    expect(wp.masteryState).toBe(3);
    expect(wp.intervalDays).toBe(1);
    expect(wp.distinctCorrectDays).toBe(1);
    expect(wp.easeFactor).toBe(DEFAULT_EASE_FACTOR);

    // Day 1: Pass 2 (slow response > 12s -> hesitant, easeFactor held steady, interval -> 6 days)
    const slowPass = applyLearnAttempt(wp, {
      vocabId: 'w2',
      promptType: 'write',
      correct: true,
      responseMs: 14_500,
      nowMs: BASE_TIME + 1 * DAY_MS,
    });
    expect(slowPass.hesitant).toBe(true);
    wp = slowPass.next;
    expect(wp.intervalDays).toBe(6);
    expect(wp.easeFactor).toBe(DEFAULT_EASE_FACTOR); // NOT bumped on slow recall
    expect(wp.distinctCorrectDays).toBe(2);
    expect(isFullyMastered(wp)).toBe(false);

    // Day 7: Pass 3 (fast -> EF bumps to 2.6, interval = round(6 * 2.6) = 16 days)
    wp = applyLearnAttempt(wp, {
      vocabId: 'w2',
      promptType: 'write',
      correct: true,
      responseMs: 2400,
      nowMs: BASE_TIME + 7 * DAY_MS,
    }).next;
    expect(wp.easeFactor).toBe(2.6);
    expect(wp.intervalDays).toBe(16);
    expect(wp.distinctCorrectDays).toBe(3);
    expect(isFullyMastered(wp)).toBe(false); // 16 < 21 days

    // Day 23: Pass 4 (fast -> EF bumps to 2.7, interval = round(16 * 2.7) = 43 days >= 21d & >= 3 distinct days)
    wp = applyLearnAttempt(wp, {
      vocabId: 'w2',
      promptType: 'write',
      correct: true,
      responseMs: 2200,
      nowMs: BASE_TIME + 23 * DAY_MS,
    }).next;
    expect(wp.intervalDays).toBeGreaterThanOrEqual(21);
    expect(isFullyMastered(wp)).toBe(true);
    expect(getMasteryStateLabel(wp)).toBe('Fully Mastered');

    // Lapse on Mastered -> demotes to Relearning (1), resets interval, lowers EF
    const lapse = applyLearnAttempt(wp, {
      vocabId: 'w2',
      promptType: 'write',
      correct: false,
      responseMs: 5000,
      nowMs: BASE_TIME + 30 * DAY_MS,
    }).next;
    expect(lapse.masteryState).toBe(1);
    expect(lapse.intervalDays).toBe(0);
    expect(lapse.nextReviewAt).toBeNull();
    expect(lapse.lapses).toBe(1);
    expect(lapse.easeFactor).toBeLessThan(wp.easeFactor);
  });

  it('detects leeches after 5 lapses and floors easeFactor at 1.3', () => {
    let wp = { ...createDefaultWordProgress('w3'), masteryState: 3 as const, easeFactor: 1.4, lapses: LEECH_LAPSE_THRESHOLD - 1 };
    const out = applyLearnAttempt(wp, {
      vocabId: 'w3',
      promptType: 'write',
      correct: false,
      responseMs: 4000,
      nowMs: BASE_TIME,
    });
    expect(out.newlyFlaggedLeech).toBe(true);
    expect(out.next.isLeech).toBe(true);
    expect(out.next.masteryState).toBe(0); // Drops back to Pick
    expect(out.next.easeFactor).toBe(MIN_EASE_FACTOR);
  });

  it('supports Levenshtein distance <= 1 typo tolerance for 5+ character answers only', () => {
    expect(levenshteinDistance('안녕하세요', '안녕하세여')).toBe(1);
    expect(evaluateKoreanWriteAnswer('안녕하세여', '안녕하세요', [], true)).toEqual({
      correct: true,
      typoWarning: true,
    });
    // Exact match has no typo warning
    expect(evaluateKoreanWriteAnswer('안녕하세요', '안녕하세요', [], true)).toEqual({
      correct: true,
      typoWarning: false,
    });
    // Short words (< 5 chars) do NOT accept distance-1 typos (e.g. 자다 vs 사다)
    expect(evaluateKoreanWriteAnswer('자다', '사다', [], true)).toEqual({
      correct: false,
      typoWarning: false,
    });
    // Copy-to-continue mode disables typo tolerance
    expect(evaluateKoreanWriteAnswer('안녕하세여', '안녕하세요', [], false)).toEqual({
      correct: false,
      typoWarning: false,
    });
  });

  it('builds micro-round batches mixing overdue reviews with learning/unseen and weights confused distractors', () => {
    const entries = [
      makeEntry('due1', 'Verb', 'Action', 'eat', '먹다'),
      makeEntry('fam1', 'Verb', 'Action', 'drink', '마시다'),
      makeEntry('kn1', 'Verb', 'Action', 'cook', '요리하다'),
      makeEntry('un1', 'Verb', 'Action', 'sleep', '자다'),
      makeEntry('un2', 'Verb', 'Action', 'buy', '사다'),
      makeEntry('un3', 'Verb', 'Action', 'clean', '청소하다'),
      makeEntry('leech1', 'Verb', 'Action', 'exercise', '운동하다'),
    ];
    const progressMap = {
      due1: {
        ...createDefaultWordProgress('due1'),
        masteryState: 3 as const,
        status: 'mastered' as const,
        intervalDays: 1,
        nextReviewAt: new Date(BASE_TIME - 1000).toISOString(),
      },
      fam1: { ...createDefaultWordProgress('fam1'), masteryState: 1 as const, status: 'learning' as const },
      kn1: { ...createDefaultWordProgress('kn1'), masteryState: 2 as const, status: 'learning' as const },
      leech1: { ...createDefaultWordProgress('leech1'), masteryState: 0 as const, lapses: 5, isLeech: true },
    };

    const identity = <T>(items: readonly T[]) => [...items];
    const batch = selectMicroRoundBatch(entries, progressMap, identity, {
      batchSize: 5,
      nowMs: BASE_TIME,
    });
    expect(batch).toHaveLength(5);
    expect(batch.some((e) => e.id === 'due1')).toBe(true);
    expect(batch.some((e) => e.id === 'fam1')).toBe(true);
    expect(batch.some((e) => e.id === 'leech1')).toBe(false); // Leech skipped when non-leech words exist

    // Smart distractors prioritize previously confused words first
    const nlp = new KoreanNlpService();
    const dist = nlp.pickSmartDistractors(entries[0], entries, 3, (e) => e.english, ['un2']);
    expect(dist).toHaveLength(3);
    expect(dist.some((d) => d.id === 'un2')).toBe(true);
  });

  it('filters by due, leeches, learning, new, and preserves legacy helpers', () => {
    expect(computeMasteryStatus(0, 0, 0)).toBe('new');
    expect(getStatusLabel('new')).toBe('Unseen');
    expect(computeMasteryStatus(4, 3, 2)).toBe('mastered');

    const entries = [
      makeEntry('v1', 'Verb', 'Action'),
      makeEntry('a1', 'Adjective', 'Weather'),
      makeEntry('n1', 'Noun', 'Food'),
      makeEntry('n2', 'Noun', 'Places'),
    ];
    const progressMap = {
      a1: {
        ...createDefaultWordProgress('a1'),
        masteryState: 3 as const,
        status: 'mastered' as const,
        nextReviewAt: new Date(BASE_TIME - 5000).toISOString(),
      },
      n1: {
        ...createDefaultWordProgress('n1'),
        masteryState: 1 as const,
        status: 'learning' as const,
        lapses: 5,
        isLeech: true,
      },
    };

    expect(
      filterVocabEntries(entries, { scope: 'due', categories: [], subcategories: [] }, progressMap, BASE_TIME).map(
        (e) => e.id
      )
    ).toEqual(['a1']);
    expect(
      filterVocabEntries(entries, { scope: 'leeches', categories: [], subcategories: [] }, progressMap, BASE_TIME).map(
        (e) => e.id
      )
    ).toEqual(['n1']);

    const identity = <T>(items: readonly T[]) => [...items];
    expect(selectSessionCards(entries, 2, 'adaptive', progressMap, identity)).toHaveLength(2);
  });

  it('resolves audio modes, verb forms, and Sino-Korean calendar helpers', () => {
    expect(resolveTextsForAudioMode('먹다', '점심에 비빔밥을 먹어요.', 'both')).toEqual([
      '먹다',
      '점심에 비빔밥을 먹어요.',
    ]);
    const verb: VocabEntry = {
      ...makeEntry('v_eat', 'Verb', 'Action', 'eat', '먹다'),
      presentPolite: '먹어요',
      pastPolite: '먹었어요',
    };
    expect(getPreferredKoreanText(verb, 'present')).toBe('먹어요');
    expect(getPreferredSpeechText(verb, 'past')).toBe('먹었어요');
    expect(getSpeechRateForSpeed('ultra-slow')).toBeLessThan(getSpeechRateForSpeed('normal'));
    expect(sinoNumberToKorean(2026)).toBe('이천이십육');
  });
});

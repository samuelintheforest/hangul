import { describe, expect, it } from 'vitest';
import { sinoNumberToKorean } from '../../features/games/calendar-lab/calendar-data';
import { VocabEntry } from '../models/vocab.model';
import {
  computeMasteryStatus,
  filterVocabEntries,
  getPreferredKoreanText,
  getPreferredSpeechText,
  getStatusLabel,
  selectSessionCards,
} from './progress.service';
import { getSpeechRateForSpeed, resolveTextsForAudioMode } from './speech.service';

function makeEntry(id: string, category: string, subcategory = 'General'): VocabEntry {
  return {
    id,
    english: id,
    koreanWithRomanization: `${id} [${id}]`,
    korean: id,
    baseKorean: id,
    romanization: id,
    exampleSentenceRaw: '',
    exampleKo: '',
    exampleEn: '',
    presentPolite: '',
    pastPolite: '',
    category,
    subcategory,
    pages: '1',
    quizletWord: id,
    quizletDefinition: id,
  };
}

describe('ProgressService mastery, Still Learning state, count/randomness & audio mode', () => {
  it('computes new, Still Learning, and mastered statuses accurately', () => {
    expect(computeMasteryStatus(0, 0, 0)).toBe('new');
    expect(getStatusLabel('new')).toBe('New');

    expect(computeMasteryStatus(1, 1, 1)).toBe('learning');
    expect(computeMasteryStatus(2, 2, 2)).toBe('learning');
    // 3 correct, but streak broken (only 1) -> still learning
    expect(computeMasteryStatus(4, 3, 1)).toBe('learning');
    expect(getStatusLabel('learning')).toBe('Still Learning');

    // 3 correct with >= 2 streak -> mastered
    expect(computeMasteryStatus(4, 3, 2)).toBe('mastered');
    expect(getStatusLabel('mastered')).toBe('Mastered');
  });

  it('filters by Still Learning, New Only, multiple categories, and subcategories', () => {
    const entries = [
      makeEntry('v1', 'Verb', 'Action'),
      makeEntry('a1', 'Adjective', 'Weather'),
      makeEntry('n1', 'Noun', 'Food'),
      makeEntry('n2', 'Noun', 'Places'),
    ];
    const progressMap = {
      a1: { vocabId: 'a1', seenCount: 3, correctCount: 3, wrongCount: 0, streak: 3, lastReviewed: 1, status: 'mastered' as const },
      n1: { vocabId: 'n1', seenCount: 2, correctCount: 1, wrongCount: 1, streak: 0, lastReviewed: 2, status: 'learning' as const },
    };

    const stillLearning = filterVocabEntries(
      entries,
      { scope: 'learning', categories: [], subcategories: [] },
      progressMap
    );
    expect(stillLearning.map((e) => e.id)).toEqual(['n1']);

    const newOnly = filterVocabEntries(
      entries,
      { scope: 'new', categories: ['Noun', 'Adjective'], subcategories: [] },
      progressMap
    );
    expect(newOnly.map((e) => e.id)).toEqual(['n2']);

    const categoryStillLearning = filterVocabEntries(
      entries,
      { scope: 'category', categories: ['Adjective', 'Noun'], subcategories: [], statusFilter: 'learning' },
      progressMap
    );
    expect(categoryStillLearning.map((e) => e.id)).toEqual(['n1']);
  });

  it('respects sessionCardCount and randomnessMode when selecting cards', () => {
    const entries = [
      makeEntry('m1', 'Verb'),
      makeEntry('n1', 'Verb'),
      makeEntry('l1', 'Verb'),
    ];
    const progressMap = {
      m1: { vocabId: 'm1', seenCount: 4, correctCount: 4, wrongCount: 0, streak: 4, lastReviewed: 1, status: 'mastered' as const },
      l1: { vocabId: 'l1', seenCount: 2, correctCount: 1, wrongCount: 1, streak: 0, lastReviewed: 2, status: 'learning' as const },
    };
    const identityShuffle = <T>(items: readonly T[]) => [...items];

    // Adaptive order: Still Learning -> New -> Mastered
    const adaptive = selectSessionCards(entries, 0, 'adaptive', progressMap, identityShuffle);
    expect(adaptive.map((e) => e.id)).toEqual(['l1', 'n1', 'm1']);

    // Count limit = 2
    const limited = selectSessionCards(entries, 2, 'adaptive', progressMap, identityShuffle);
    expect(limited).toHaveLength(2);
    expect(limited.map((e) => e.id)).toEqual(['l1', 'n1']);

    // Pure random with count = 0 returns all items
    const pureAll = selectSessionCards(entries, 0, 'pure', progressMap, identityShuffle);
    expect(pureAll).toHaveLength(3);
  });

  it('resolves audio playback text queue for word, sentence, and both modes', () => {
    expect(resolveTextsForAudioMode('먹다', '점심에 비빔밥을 먹어요.', 'word')).toEqual(['먹다']);
    expect(resolveTextsForAudioMode('먹다', '점심에 비빔밥을 먹어요.', 'sentence')).toEqual([
      '점심에 비빔밥을 먹어요.',
    ]);
    expect(resolveTextsForAudioMode('먹다', '점심에 비빔밥을 먹어요.', 'both')).toEqual([
      '먹다',
      '점심에 비빔밥을 먹어요.',
    ]);
    expect(resolveTextsForAudioMode('하나(한)', '', 'sentence')).toEqual(['하나']);
  });

  it('selects basic, present, or past Korean display/speech forms for verbs and adjectives', () => {
    const verb: VocabEntry = {
      ...makeEntry('v_eat', 'Verb', 'Action'),
      korean: '먹다',
      baseKorean: '먹다',
      presentPolite: '먹어요',
      pastPolite: '먹었어요',
    };
    const noun = makeEntry('n_book', 'Noun', 'Study');

    expect(getPreferredKoreanText(verb, 'basic')).toBe('먹다');
    expect(getPreferredKoreanText(verb, 'present')).toBe('먹어요');
    expect(getPreferredKoreanText(verb, 'past')).toBe('먹었어요');
    expect(getPreferredSpeechText(verb, 'present')).toBe('먹어요');
    expect(getPreferredSpeechText(verb, 'past')).toBe('먹었어요');

    // Nouns without conjugation gracefully fall back to base form
    expect(getPreferredKoreanText(noun, 'present')).toBe('n_book');
    expect(getPreferredKoreanText(noun, 'past')).toBe('n_book');
  });

  it('maps speaking speeds and formats Sino-Korean calendar years/days cleanly', () => {
    expect(getSpeechRateForSpeed('ultra-slow')).toBeLessThan(getSpeechRateForSpeed('slow'));
    expect(getSpeechRateForSpeed('slow')).toBeLessThan(getSpeechRateForSpeed('normal'));

    expect(sinoNumberToKorean(2026)).toBe('이천이십육');
    expect(sinoNumberToKorean(15)).toBe('십오');
    expect(sinoNumberToKorean(1)).toBe('일');
  });
});

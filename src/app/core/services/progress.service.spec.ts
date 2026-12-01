import { describe, expect, it } from 'vitest';
import { VocabEntry } from '../models/vocab.model';
import { computeMasteryStatus, filterVocabEntries } from './progress.service';
import { resolveTextsForAudioMode } from './speech.service';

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

describe('ProgressService mastery, multi-deck filter & audio mode', () => {
  it('computes new, learning, and mastered statuses accurately', () => {
    expect(computeMasteryStatus(0, 0, 0)).toBe('new');
    expect(computeMasteryStatus(1, 1, 1)).toBe('learning');
    expect(computeMasteryStatus(2, 2, 2)).toBe('learning');
    expect(computeMasteryStatus(4, 3, 1)).toBe('learning');
    expect(computeMasteryStatus(4, 3, 2)).toBe('mastered');
  });

  it('filters across multiple selected categories and optional unmasteredOnly flag', () => {
    const entries = [
      makeEntry('v1', 'Verb', 'Action'),
      makeEntry('a1', 'Adjective', 'Weather'),
      makeEntry('n1', 'Noun', 'Food'),
      makeEntry('n2', 'Noun', 'Places'),
    ];
    const progressMap = {
      a1: { vocabId: 'a1', seenCount: 3, correctCount: 3, wrongCount: 0, streak: 3, lastReviewed: 1, status: 'mastered' as const },
    };

    const adjAndNoun = filterVocabEntries(
      entries,
      { scope: 'category', categories: ['Adjective', 'Noun'], subcategories: [], unmasteredOnly: false },
      progressMap
    );
    expect(adjAndNoun.map((e) => e.id)).toEqual(['a1', 'n1', 'n2']);

    const adjAndNounUnmastered = filterVocabEntries(
      entries,
      { scope: 'category', categories: ['Adjective', 'Noun'], subcategories: [], unmasteredOnly: true },
      progressMap
    );
    expect(adjAndNounUnmastered.map((e) => e.id)).toEqual(['n1', 'n2']);

    const foodSubOnly = filterVocabEntries(
      entries,
      { scope: 'category', categories: ['Adjective', 'Noun'], subcategories: ['Food'], unmasteredOnly: false },
      progressMap
    );
    expect(foodSubOnly.map((e) => e.id)).toEqual(['n1']);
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
    // Falls back gracefully when sentence is empty
    expect(resolveTextsForAudioMode('하나(한)', '', 'sentence')).toEqual(['하나']);
  });
});

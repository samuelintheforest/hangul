import { describe, expect, it } from 'vitest';
import { VocabEntry } from '../models/vocab.model';
import { KoreanNlpService } from './korean-nlp.service';

function makeEntry(partial: Partial<VocabEntry>): VocabEntry {
  const korean = partial.korean ?? '공원';
  return {
    id: partial.id ?? `${korean}_id`,
    english: partial.english ?? 'park',
    koreanWithRomanization: partial.koreanWithRomanization ?? `${korean} [gongwon]`,
    korean,
    baseKorean: partial.baseKorean ?? korean,
    romanization: partial.romanization ?? 'gongwon',
    exampleSentenceRaw: '',
    exampleKo: '',
    exampleEn: '',
    presentPolite: partial.presentPolite ?? '',
    pastPolite: partial.pastPolite ?? '',
    category: partial.category ?? 'Noun',
    subcategory: partial.subcategory ?? 'Places',
    pages: '65',
    quizletWord: '',
    quizletDefinition: '',
  };
}

describe('KoreanNlpService', () => {
  const nlp = new KoreanNlpService();

  const sampleVocab: VocabEntry[] = [
    makeEntry({ korean: '공원', english: 'park', romanization: 'gongwon' }),
    makeEntry({
      korean: '마시다',
      english: 'drink',
      romanization: 'masida',
      presentPolite: '마셔요',
      pastPolite: '마셨어요',
      category: 'Verb',
    }),
    makeEntry({ korean: '친구', english: 'friend', romanization: 'chingu', category: 'Noun' }),
    makeEntry({ korean: '둘(두)', baseKorean: '둘', english: 'two', romanization: 'dul', category: 'Number & Counter' }),
    makeEntry({ korean: '우유', english: 'milk', romanization: 'uyu', category: 'Noun' }),
  ];

  it('strips particles and resolves root vocabulary for 공원에서 and 친구들이', () => {
    const res1 = nlp.resolveToken('공원에서', sampleVocab);
    expect(res1.matched).toBe(true);
    expect(res1.rootKorean).toBe('공원');
    expect(res1.rootMeaning).toBe('park');
    expect(res1.particle).toBe('-에서');
    expect(res1.particleMeaning).toContain('at / in');

    const res2 = nlp.resolveToken('친구들이', sampleVocab);
    expect(res2.matched).toBe(true);
    expect(res2.rootKorean).toBe('친구');
    expect(res2.particle).toBe('-들-이');
  });

  it('resolves conjugated polite verb forms like 마셔요', () => {
    const res = nlp.resolveToken('마셔요.', sampleVocab);
    expect(res.matched).toBe(true);
    expect(res.rootKorean).toBe('마시다');
    expect(res.rootMeaning).toBe('drink');
    expect(res.tenseNote).toBe('Present polite');
  });

  it('resolves shortened native numbers like 두', () => {
    const res = nlp.resolveToken('두', sampleVocab);
    expect(res.matched).toBe(true);
    expect(res.rootKorean).toBe('둘');
    expect(res.rootMeaning).toContain('two');
  });

  it('correctly tags Korean conjugation rules', () => {
    const hada = nlp.analyzeConjugation(
      makeEntry({ korean: '공부하다', presentPolite: '공부해요', pastPolite: '공부했어요', category: 'Verb' })
    );
    expect(hada.ruleId).toBe('hada');

    const bieup = nlp.analyzeConjugation(
      makeEntry({ korean: '춥다', presentPolite: '추워요', pastPolite: '추웠어요', category: 'Adjective' })
    );
    expect(bieup.ruleId).toBe('bieup-irregular');

    const digeut = nlp.analyzeConjugation(
      makeEntry({ korean: '듣다', presentPolite: '들어요', pastPolite: '들었어요', category: 'Verb' })
    );
    expect(digeut.ruleId).toBe('digeut-irregular');

    const eu = nlp.analyzeConjugation(
      makeEntry({ korean: '바쁘다', presentPolite: '바빠요', pastPolite: '바빴어요', category: 'Adjective' })
    );
    expect(eu.ruleId).toBe('eu-drop');

    const reu = nlp.analyzeConjugation(
      makeEntry({ korean: '다르다', presentPolite: '달라요', pastPolite: '달랐어요', category: 'Adjective' })
    );
    expect(reu.ruleId).toBe('reu-irregular');

    const hieut = nlp.analyzeConjugation(
      makeEntry({ korean: '어떻다', presentPolite: '어때요', pastPolite: '어땠어요', category: 'Question Word' })
    );
    expect(hieut.ruleId).toBe('hieut-irregular');

    const contraction = nlp.analyzeConjugation(
      makeEntry({ korean: '보다', presentPolite: '봐요', pastPolite: '봤어요', category: 'Verb' })
    );
    expect(contraction.ruleId).toBe('vowel-contraction');
  });

  it('generates 3 unique plausible conjugation distractors excluding the correct answer', () => {
    const entry = makeEntry({
      korean: '듣다',
      presentPolite: '들어요',
      pastPolite: '들었어요',
      category: 'Verb',
    });
    const distractors = nlp.generateConjugationDistractors(entry, 'present', [entry]);
    expect(distractors).toHaveLength(3);
    expect(distractors).not.toContain('들어요');
    expect(new Set(distractors).size).toBe(3);
  });
});

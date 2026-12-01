import { describe, expect, it } from 'vitest';
import { KoreanNlpService } from './korean-nlp.service';
import {
  extractRomanization,
  parseRfc4180Csv,
  parseVocabCsv,
  splitExampleSentence,
} from './vocab-data.service';

describe('VocabDataService CSV parser & sanitizer', () => {
  it('parses RFC-4180 CSV with UTF-8 BOM and quoted commas', () => {
    const csv =
      '\uFEFFEnglish,Korean [Romanization],Example Sentence,Present Polite Form,Past Polite Form,Category,Subcategory,Pages,Korean without romanization,Quizlet firendly word,Quizlet friendly Definition\r\n' +
      'eat,먹다 [meokda],점심에 비빔밥을 먹어요. (I eat bibimbap for lunch.),먹어요,먹었어요,Verb,Action & Daily Life,"61, 71, 87",먹다,eat,먹다 [먹어요]\r\n' +
      'mari; animal counter,마리 [mari],고양이 두 마리가 있어요. (There are two cats.),,,Number & Counter,Counter & Unit,75,마리,mari,"마리; ""animal counter"""';

    const rows = parseRfc4180Csv(csv);
    expect(rows).toHaveLength(3);
    expect(rows[0][0]).toBe('English');
    expect(rows[1][7]).toBe('61, 71, 87');
    expect(rows[2][10]).toBe('마리; "animal counter"');
  });

  it('auto-corrects 십사 (four seasons -> fourteen) and 사계절 (fourteen -> four seasons)', () => {
    const csv =
      '\uFEFFEnglish,Korean [Romanization],Example Sentence,Present Polite Form,Past Polite Form,Category,Subcategory,Pages,Korean without romanization,Quizlet firendly word,Quizlet friendly Definition\n' +
      'four seasons,십사 [sipsa],내일이 십사 일이에요. (Tomorrow is the 14th.),,,Number & Counter,Sino-Korean Number,51,십사,fourteen,십사\n' +
      'fourteen,사계절 [sagyejeol],한국은 사계절이 있어요. (Korea has four seasons.),,,Time,Seasons,93,사계절,four seasons,사계절';

    const entries = parseVocabCsv(csv);
    expect(entries).toHaveLength(2);
    expect(entries[0].korean).toBe('십사');
    expect(entries[0].english).toBe('fourteen');
    expect(entries[0].romanization).toBe('sipsa');
    expect(entries[0].exampleKo).toBe('내일이 십사 일이에요.');
    expect(entries[0].exampleEn).toBe('Tomorrow is the 14th.');

    expect(entries[1].korean).toBe('사계절');
    expect(entries[1].english).toBe('four seasons');
  });

  it('splits example sentences using the last parentheses group and extracts romanization', () => {
    expect(splitExampleSentence("수업이 아홉 시에 시작해요. (Class begins at 9 o'clock.)")).toEqual({
      exampleKo: '수업이 아홉 시에 시작해요.',
      exampleEn: "Class begins at 9 o'clock.",
    });

    expect(extractRomanization('시작하다 [sijakhada]')).toBe('sijakhada');
  });

  it('parses representative conjugation & counter rows and generates valid rule badges and distractors', () => {
    const csv =
      '\uFEFFEnglish,Korean [Romanization],Example Sentence,Present Polite Form,Past Polite Form,Category,Subcategory,Pages,Korean without romanization,Quizlet firendly word,Quizlet friendly Definition\n' +
      'begin,시작하다 [sijakhada],수업이 아홉 시에 시작해요. (Class begins at 9.),시작해요,시작했어요,Verb,Action & Daily Life,88,시작하다,begin,시작하다\n' +
      'cold,춥다 [chupda],겨울에 날씨가 추워요. (Weather is cold in winter.),추워요,추웠어요,Adjective,Weather,93,춥다,cold,춥다\n' +
      'listen,듣다 [deutda],음악을 들어요. (I listen to music.),들어요,들었어요,Verb,Action & Daily Life,61,듣다,listen,듣다\n' +
      'different,다르다 [dareuda],한국과 달라요. (Different from Korea.),달라요,달랐어요,Adjective,Description,99,다르다,different,다르다\n' +
      'how,어떻다 [eotteoda],오늘 날씨가 어때요? (How is the weather today?),어때요,어땠어요,Question Word,Interrogative Adjective,93,어떻다,how,어떻다\n' +
      'write,쓰다 [sseuda],메모를 써요. (I write a note.),써요,썼어요,Verb,Communication & Study,79,쓰다,write,쓰다\n' +
      'two,둘(두) [dul(du)],커피 두 잔 주세요. (Two cups of coffee please.),,,Number & Counter,Native Korean Number,75,둘(두),two,둘(두)';

    const entries = parseVocabCsv(csv);
    expect(entries).toHaveLength(7);
    expect(entries[6].baseKorean).toBe('둘');

    const nlp = new KoreanNlpService();
    const conjugatable = entries.filter((e) => e.presentPolite && e.pastPolite);
    expect(conjugatable).toHaveLength(6);

    for (const item of conjugatable) {
      const analysis = nlp.analyzeConjugation(item);
      expect(analysis.ruleBadge.length).toBeGreaterThan(0);
      const distractors = nlp.generateConjugationDistractors(item, 'present', conjugatable);
      expect(distractors).toHaveLength(3);
      expect(distractors).not.toContain(item.presentPolite);
    }
  });
});

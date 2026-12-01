import { describe, expect, it } from 'vitest';
import { isKoreanWriteMatch, normalizeKoreanAnswer } from './hangul-write-input.component';

describe('HangulWriteInput helpers', () => {
  it('normalizes trailing punctuation and extra spaces', () => {
    expect(normalizeKoreanAnswer('  아침에  우유를 마셔요.  ')).toBe('아침에 우유를 마셔요');
    expect(normalizeKoreanAnswer('지금 몇 시예요?')).toBe('지금 몇 시예요');
  });

  it('matches primary expected Korean or accepted variants (ignoring commas/case)', () => {
    expect(isKoreanWriteMatch('마시다', '마시다', ['마셔요', '마셨어요'])).toBe(true);
    expect(isKoreanWriteMatch('마셔요', '마시다', ['마셔요', '마셨어요'])).toBe(true);
    expect(isKoreanWriteMatch('오늘 날씨가 맑아요.', '오늘 날씨가 맑아요', ['오늘 날씨가 맑아요.'])).toBe(true);
    expect(isKoreanWriteMatch('네 그 말이 맞아요', '네, 그 말이 맞아요')).toBe(true);
    expect(isKoreanWriteMatch('k-pop', '케이팝', ['K-POP'])).toBe(true);
    expect(isKoreanWriteMatch('먹어요', '마시다', ['마셔요'])).toBe(false);
  });
});

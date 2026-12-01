import { describe, expect, it } from 'vitest';
import { computeMasteryStatus } from './progress.service';

describe('ProgressService mastery computation', () => {
  it('computes new, learning, and mastered statuses accurately', () => {
    expect(computeMasteryStatus(0, 0, 0)).toBe('new');
    expect(computeMasteryStatus(1, 1, 1)).toBe('learning');
    expect(computeMasteryStatus(2, 2, 2)).toBe('learning');
    // 3 correct, but streak broken (only 1) -> still learning
    expect(computeMasteryStatus(4, 3, 1)).toBe('learning');
    // 3 correct with >= 2 streak -> mastered
    expect(computeMasteryStatus(4, 3, 2)).toBe('mastered');
  });
});

export type GameModeId =
  | 'multiple-choice'
  | 'sentence-builder'
  | 'conjugation-forge'
  | 'numbers-counters'
  | 'flashcards';

export interface SessionSummaryData {
  gameTitle: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  bestStreak: number;
  missedIds: string[];
}

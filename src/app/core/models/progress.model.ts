export type MasteryStatus = 'new' | 'learning' | 'mastered';

export interface WordProgress {
  vocabId: string;
  seenCount: number;
  correctCount: number;
  wrongCount: number;
  streak: number;
  lastReviewed: number;
  status: MasteryStatus;
}

export type FilterScope = 'all' | 'category' | 'unmastered' | 'missed';

export interface SessionFilter {
  scope: FilterScope;
  category?: string;
  subcategory?: string;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  showRomanization: boolean;
  autoPlayAudio: boolean;
}

export interface CategoryMasteryStats {
  label: string;
  mastered: number;
  learning: number;
  total: number;
  percentage: number;
}

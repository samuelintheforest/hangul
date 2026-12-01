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
  categories: string[];
  subcategories: string[];
  unmasteredOnly?: boolean;
}

export type AudioReadMode = 'word' | 'sentence' | 'both';
export type TextSizeOption = 'sm' | 'md' | 'lg' | 'xl';

export interface AppSettings {
  theme: 'dark' | 'light';
  showRomanization: boolean;
  autoPlayAudio: boolean;
  audioReadMode: AudioReadMode;
  sentenceMeaningHelp: boolean;
  textSize: TextSizeOption;
}

export interface CategoryMasteryStats {
  label: string;
  mastered: number;
  learning: number;
  total: number;
  percentage: number;
}

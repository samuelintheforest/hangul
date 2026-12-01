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

export type FilterScope = 'all' | 'category' | 'new' | 'learning' | 'unmastered' | 'missed';
export type StatusSubFilter = 'all' | 'new' | 'learning' | 'unmastered';

export interface SessionFilter {
  scope: FilterScope;
  categories: string[];
  subcategories: string[];
  statusFilter?: StatusSubFilter;
  unmasteredOnly?: boolean;
}

export type AudioReadMode = 'word' | 'sentence' | 'both';
export type AudioSpeedMode = 'ultra-slow' | 'slow' | 'normal';
export type TextSizeOption = 'sm' | 'md' | 'lg' | 'xl';
export type RandomnessMode = 'adaptive' | 'balanced' | 'pure';
export type VerbDisplayForm = 'basic' | 'present' | 'past';

export interface AppSettings {
  theme: 'dark' | 'light';
  showRomanization: boolean;
  autoPlayAudio: boolean;
  audioReadMode: AudioReadMode;
  audioSpeed: AudioSpeedMode;
  sentenceMeaningHelp: boolean;
  textSize: TextSizeOption;
  sessionCardCount: number;
  randomnessMode: RandomnessMode;
  verbDisplayForm: VerbDisplayForm;
}

export interface CategoryMasteryStats {
  label: string;
  mastered: number;
  learning: number;
  fresh: number;
  total: number;
  percentage: number;
}

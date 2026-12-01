export type MasteryState = 0 | 1 | 2 | 3;
export type MasteryStatus = 'new' | 'learning' | 'mastered';
export type PromptType = 'pick' | 'write';

export interface WordProgress {
  vocabId: string;
  masteryState: MasteryState; // 0: Unseen, 1: Familiar/Relearning, 2: Known, 3: Mastered
  streak: number;             // Consecutive correct answers
  lapses: number;             // Times failed AFTER reaching state >= 2
  easeFactor: number;         // SRS multiplier (default 2.5, floor 1.3)
  intervalDays: number;       // Days until next review
  nextReviewAt: string | null;// ISO UTC timestamp for next review
  avgResponseMs: number;      // Exponential moving average response latency (ms)
  isLeech: boolean;           // Flagged if lapses >= 5
  distinctCorrectDays: number;// Distinct UTC calendar days answered correctly
  lastCorrectDay: string | null; // YYYY-MM-DD UTC of last correct answer
  confusedWith: string[];     // Previously confused vocabIds (up to 6) for smart distractors
  seenCount: number;
  correctCount: number;
  wrongCount: number;
  lastReviewed: number;
  status: MasteryStatus;
}

export interface LearnAttemptInput {
  vocabId: string;
  promptType: PromptType;
  correct: boolean;
  responseMs: number;
  wasTypoTolerance?: boolean;
  confusedWithId?: string;
  nowMs?: number;
}

export interface LearnAttemptOutcome {
  previous: WordProgress;
  next: WordProgress;
  hesitant: boolean;
  newlyFlaggedLeech: boolean;
  demotedToPick: boolean;
}

export type FilterScope =
  | 'all'
  | 'category'
  | 'due'
  | 'learning'
  | 'new'
  | 'unmastered'
  | 'missed'
  | 'leeches';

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
  fullyMastered: number; // state 3, intervalDays >= 21, distinctCorrectDays >= 3
  learned: number;       // state 3, not yet fully mastered ("Learned / Recently Mastered")
  mastered: number;      // total state 3 (learned + fullyMastered)
  known: number;         // state 2
  familiar: number;      // state 1 (including Relearning)
  learning: number;      // state 1 + state 2
  fresh: number;         // state 0 (Unseen)
  due: number;           // state 3 && nextReviewAt <= now
  leeches: number;       // isLeech === true
  total: number;
  percentage: number;
}

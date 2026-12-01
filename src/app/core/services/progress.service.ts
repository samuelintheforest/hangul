import { Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  AppSettings,
  AudioReadMode,
  AudioSpeedMode,
  CategoryMasteryStats,
  LearnAttemptInput,
  LearnAttemptOutcome,
  MasteryState,
  MasteryStatus,
  RandomnessMode,
  SessionFilter,
  StatusSubFilter,
  TextSizeOption,
  VerbDisplayForm,
  WordProgress,
} from '../models/progress.model';
import { VocabEntry } from '../models/vocab.model';
import { SpeechService } from './speech.service';
import { VocabDataService } from './vocab-data.service';

const PROGRESS_STORAGE_KEY_V2 = 'hangulflow_progress_v2';
const PROGRESS_STORAGE_KEY_V1 = 'hangulflow_progress_v1';
const SETTINGS_STORAGE_KEY = 'hangulflow_settings_v1';

export const DEFAULT_EASE_FACTOR = 2.5;
export const MIN_EASE_FACTOR = 1.3;
export const MAX_EASE_FACTOR = 3.5;
export const LEECH_LAPSE_THRESHOLD = 5;
export const PICK_HESITATION_MS = 8000;
export const WRITE_HESITATION_MS = 12000;
export const FULLY_MASTERED_INTERVAL_DAYS = 21;
export const FULLY_MASTERED_DISTINCT_DAYS = 3;
export const MICRO_ROUND_BATCH_SIZE = 6;
const DAY_MS = 86_400_000;

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  showRomanization: false,
  autoPlayAudio: false,
  audioReadMode: 'both',
  audioSpeed: 'normal',
  sentenceMeaningHelp: true,
  textSize: 'md',
  sessionCardCount: 15,
  randomnessMode: 'balanced',
  verbDisplayForm: 'basic',
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function utcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function deriveMasteryStatus(state: MasteryState): MasteryStatus {
  if (state >= 3) return 'mastered';
  if (state >= 1) return 'learning';
  return 'new';
}

export function createDefaultWordProgress(vocabId: string): WordProgress {
  return {
    vocabId,
    masteryState: 0,
    streak: 0,
    lapses: 0,
    easeFactor: DEFAULT_EASE_FACTOR,
    intervalDays: 0,
    nextReviewAt: null,
    avgResponseMs: 0,
    isLeech: false,
    distinctCorrectDays: 0,
    lastCorrectDay: null,
    confusedWith: [],
    seenCount: 0,
    correctCount: 0,
    wrongCount: 0,
    lastReviewed: 0,
    status: 'new',
  };
}

export function isFullyMastered(wp: WordProgress | undefined): boolean {
  if (!wp) return false;
  return (
    wp.masteryState === 3 &&
    wp.intervalDays >= FULLY_MASTERED_INTERVAL_DAYS &&
    wp.distinctCorrectDays >= FULLY_MASTERED_DISTINCT_DAYS
  );
}

export function isSrsDue(wp: WordProgress | undefined, nowMs: number = Date.now()): boolean {
  if (!wp || wp.masteryState !== 3) return false;
  if (!wp.nextReviewAt) return true;
  const dueAt = Date.parse(wp.nextReviewAt);
  return Number.isNaN(dueAt) || dueAt <= nowMs;
}

export function getMasteryStateLabel(wp: WordProgress | undefined): string {
  if (!wp || wp.masteryState === 0) return 'Unseen';
  if (wp.masteryState === 1) return wp.lapses > 0 ? 'Relearning' : 'Familiar';
  if (wp.masteryState === 2) return 'Known';
  return isFullyMastered(wp) ? 'Fully Mastered' : 'Learned';
}

export function getPreferredKoreanText(entry: VocabEntry, form: VerbDisplayForm): string {
  if (form === 'present' && entry.presentPolite) {
    return entry.presentPolite;
  }
  if (form === 'past' && entry.pastPolite) {
    return entry.pastPolite;
  }
  return entry.korean;
}

export function getPreferredSpeechText(entry: VocabEntry, form: VerbDisplayForm): string {
  if (form === 'present' && entry.presentPolite) {
    return entry.presentPolite;
  }
  if (form === 'past' && entry.pastPolite) {
    return entry.pastPolite;
  }
  return entry.baseKorean || entry.korean;
}

const TEXT_SIZE_PX: Record<TextSizeOption, string> = {
  sm: '14px',
  md: '16px',
  lg: '18px',
  xl: '20px',
};

export function computeMasteryStatus(seenCount: number, correctCount: number, streak: number): MasteryStatus {
  if (correctCount >= 3 && streak >= 2) {
    return 'mastered';
  }
  if (seenCount > 0) {
    return 'learning';
  }
  return 'new';
}

export function getStatusLabel(status: MasteryStatus): string {
  switch (status) {
    case 'mastered':
      return 'Learned';
    case 'learning':
      return 'Still Learning';
    case 'new':
    default:
      return 'Unseen';
  }
}

/**
 * Pure coupled Mastery State Machine + SM-2 SRS transition.
 *
 * State 0 (Unseen):    Pick  -> Correct: 1 (Familiar) | Wrong: stay 0
 * State 1 (Familiar):  Write -> Correct: 2 (Known)    | Wrong: demote to 0 (Pick)
 * State 2 (Known):     Write -> Correct: 3 (Mastered, SRS Pass 1 = 1d) | Wrong: demote to 1 (or 0 if leech), lapses++
 * State 3 (Mastered):  Write -> Correct: stay 3, SM-2 interval (1 -> 6 -> I*EF) | Wrong: demote to 1 (Relearning, or 0 if leech), lapses++
 */
export function applyLearnAttempt(
  existingInput: WordProgress | undefined,
  input: LearnAttemptInput
): LearnAttemptOutcome {
  const existing = existingInput
    ? { ...existingInput, confusedWith: [...existingInput.confusedWith] }
    : createDefaultWordProgress(input.vocabId);

  const nowMs = input.nowMs ?? Date.now();
  const clampedMs = Math.max(0, Math.min(60_000, Math.round(input.responseMs)));
  const avgResponseMs =
    existing.avgResponseMs > 0
      ? Math.round(existing.avgResponseMs * 0.7 + clampedMs * 0.3)
      : clampedMs;

  const hesitant =
    input.correct &&
    ((input.promptType === 'pick' && clampedMs > PICK_HESITATION_MS) ||
      (input.promptType === 'write' && clampedMs > WRITE_HESITATION_MS));

  let masteryState: MasteryState = existing.masteryState;
  let streak = existing.streak;
  let lapses = existing.lapses;
  let easeFactor = existing.easeFactor || DEFAULT_EASE_FACTOR;
  let intervalDays = existing.intervalDays;
  let nextReviewAt = existing.nextReviewAt;
  let isLeech = existing.isLeech;
  let distinctCorrectDays = existing.distinctCorrectDays;
  let lastCorrectDay = existing.lastCorrectDay;
  const confusedWith = [...existing.confusedWith];
  const seenCount = existing.seenCount + 1;
  let correctCount = existing.correctCount;
  let wrongCount = existing.wrongCount;

  const wasLeech = existing.isLeech;
  let demotedToPick = false;

  if (input.correct) {
    correctCount++;
    streak = existing.streak + 1;

    const today = utcDayKey(nowMs);
    if (lastCorrectDay !== today) {
      distinctCorrectDays = existing.distinctCorrectDays + 1;
      lastCorrectDay = today;
    }

    if (existing.masteryState === 0) {
      masteryState = 1;
    } else if (existing.masteryState === 1) {
      masteryState = 2;
    } else if (existing.masteryState === 2) {
      masteryState = 3;
      intervalDays = 1; // SM-2 Pass 1: review in 1 day
      nextReviewAt = new Date(nowMs + DAY_MS).toISOString();
    } else {
      // State 3: Mastered SRS Review
      masteryState = 3;
      if (!hesitant && !input.wasTypoTolerance) {
        easeFactor = Math.min(MAX_EASE_FACTOR, round2(easeFactor + 0.1));
      }
      if (intervalDays <= 0) {
        intervalDays = 1;
      } else if (intervalDays === 1) {
        intervalDays = 6; // SM-2 Pass 2: review in 6 days
      } else {
        intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * easeFactor));
      }
      nextReviewAt = new Date(nowMs + intervalDays * DAY_MS).toISOString();
    }
  } else {
    wrongCount++;
    streak = 0;

    if (input.confusedWithId && input.confusedWithId !== input.vocabId) {
      const filtered = confusedWith.filter((id) => id !== input.confusedWithId);
      filtered.unshift(input.confusedWithId);
      confusedWith.length = 0;
      confusedWith.push(...filtered.slice(0, 6));
    }

    if (existing.masteryState === 0) {
      masteryState = 0;
    } else if (existing.masteryState === 1) {
      masteryState = 0;
      demotedToPick = true;
    } else if (existing.masteryState === 2) {
      lapses = existing.lapses + 1;
      easeFactor = Math.max(MIN_EASE_FACTOR, round2(easeFactor - 0.15));
      if (lapses >= LEECH_LAPSE_THRESHOLD) {
        isLeech = true;
      }
      if (isLeech) {
        masteryState = 0;
        demotedToPick = true;
      } else {
        masteryState = 1;
      }
    } else {
      // Failed while Mastered (3) -> Demote to Relearning (1) + increment lapses
      lapses = existing.lapses + 1;
      easeFactor = Math.max(MIN_EASE_FACTOR, round2(easeFactor - 0.2));
      intervalDays = 0;
      nextReviewAt = null;
      if (lapses >= LEECH_LAPSE_THRESHOLD) {
        isLeech = true;
      }
      if (isLeech) {
        masteryState = 0;
        demotedToPick = true;
      } else {
        masteryState = 1;
      }
    }
  }

  const next: WordProgress = {
    vocabId: input.vocabId,
    masteryState,
    streak,
    lapses,
    easeFactor,
    intervalDays,
    nextReviewAt,
    avgResponseMs,
    isLeech,
    distinctCorrectDays,
    lastCorrectDay,
    confusedWith,
    seenCount,
    correctCount,
    wrongCount,
    lastReviewed: nowMs,
    status: deriveMasteryStatus(masteryState),
  };

  return {
    previous: existing,
    next,
    hesitant,
    newlyFlaggedLeech: !wasLeech && isLeech,
    demotedToPick,
  };
}

/**
 * Selects an active working micro-round batch of 5–7 words (default 6):
 * - Mixes up to 1–2 overdue MASTERED SRS reviews first
 * - Fills remaining slots prioritizing Familiar/Relearning (1) -> Known (2) -> Unseen (0)
 * - Avoids endlessly looping leeches unless the pool only contains leeches or allowLeeches is true
 */
export function selectMicroRoundBatch(
  pool: VocabEntry[],
  progressMap: Record<string, WordProgress>,
  shuffleFn: <T>(items: readonly T[]) => T[],
  options?: {
    batchSize?: number;
    nowMs?: number;
    excludeIds?: Set<string>;
    allowLeeches?: boolean;
  }
): VocabEntry[] {
  if (pool.length === 0) return [];
  const batchSize = Math.max(1, Math.min(options?.batchSize ?? MICRO_ROUND_BATCH_SIZE, pool.length));
  const nowMs = options?.nowMs ?? Date.now();
  const exclude = options?.excludeIds ?? new Set<string>();
  const allowLeeches = options?.allowLeeches ?? false;

  const eligible = pool.filter((e) => !exclude.has(e.id));
  const source = eligible.length > 0 ? eligible : pool;

  const dueMastered: VocabEntry[] = [];
  const familiar: VocabEntry[] = [];
  const known: VocabEntry[] = [];
  const unseen: VocabEntry[] = [];
  const leeches: VocabEntry[] = [];
  const futureMastered: VocabEntry[] = [];

  for (const entry of source) {
    const wp = progressMap[entry.id];
    if (wp?.isLeech && !allowLeeches) {
      leeches.push(entry);
      continue;
    }
    if (!wp || wp.masteryState === 0) {
      unseen.push(entry);
    } else if (wp.masteryState === 1) {
      familiar.push(entry);
    } else if (wp.masteryState === 2) {
      known.push(entry);
    } else if (isSrsDue(wp, nowMs)) {
      dueMastered.push(entry);
    } else {
      futureMastered.push(entry);
    }
  }

  // Sort overdue reviews oldest-due first
  dueMastered.sort((a, b) => {
    const da = Date.parse(progressMap[a.id]?.nextReviewAt ?? '') || 0;
    const db = Date.parse(progressMap[b.id]?.nextReviewAt ?? '') || 0;
    return da - db;
  });

  const batch: VocabEntry[] = [];
  const maxDue = batchSize >= 5 ? 2 : 1;
  for (const item of dueMastered.slice(0, maxDue)) {
    batch.push(item);
  }

  // Mix Familiar, Known, and Unseen cleanly
  const orderedLearning = [
    ...shuffleFn(familiar),
    ...shuffleFn(known),
    ...shuffleFn(unseen),
    ...dueMastered.slice(maxDue),
    ...shuffleFn(leeches),
    ...shuffleFn(futureMastered),
  ];

  for (const item of orderedLearning) {
    if (batch.length >= batchSize) break;
    if (!batch.some((b) => b.id === item.id)) {
      batch.push(item);
    }
  }

  return shuffleFn(batch);
}

export function filterVocabEntries(
  entries: VocabEntry[],
  filter: SessionFilter,
  progressMap: Record<string, WordProgress>,
  nowMs: number = Date.now()
): VocabEntry[] {
  const categories = filter.categories ?? [];
  const subcategories = filter.subcategories ?? [];

  const getProgress = (entry: VocabEntry): WordProgress | undefined => progressMap[entry.id];
  const getStatus = (entry: VocabEntry): MasteryStatus => getProgress(entry)?.status ?? 'new';

  const matchesCategorySelection = (entry: VocabEntry): boolean => {
    if (categories.length === 0 && subcategories.length === 0) return true;
    if (categories.length > 0 && !categories.includes(entry.category)) return false;
    if (subcategories.length > 0) {
      return subcategories.includes(entry.subcategory);
    }
    return true;
  };

  const matchesSubStatus = (entry: VocabEntry, subStatus: StatusSubFilter | undefined): boolean => {
    const status = getStatus(entry);
    if (!subStatus || subStatus === 'all') return true;
    if (subStatus === 'new') return status === 'new';
    if (subStatus === 'learning') return status === 'learning';
    return status !== 'mastered';
  };

  switch (filter.scope) {
    case 'category': {
      const effectiveSubStatus: StatusSubFilter =
        filter.statusFilter ?? (filter.unmasteredOnly ? 'unmastered' : 'all');
      return entries.filter((e) => matchesCategorySelection(e) && matchesSubStatus(e, effectiveSubStatus));
    }
    case 'due':
      return entries.filter((e) => matchesCategorySelection(e) && isSrsDue(getProgress(e), nowMs));
    case 'leeches':
      return entries.filter((e) => matchesCategorySelection(e) && Boolean(getProgress(e)?.isLeech));
    case 'new':
      return entries.filter((e) => matchesCategorySelection(e) && getStatus(e) === 'new');
    case 'learning':
      return entries.filter((e) => matchesCategorySelection(e) && getStatus(e) === 'learning');
    case 'unmastered':
      return entries.filter((e) => matchesCategorySelection(e) && getStatus(e) !== 'mastered');
    case 'missed': {
      const missed = entries.filter((e) => {
        const p = getProgress(e);
        return p && p.wrongCount > 0 && p.streak === 0;
      });
      return missed.length > 0 ? missed : entries.filter((e) => (getProgress(e)?.wrongCount ?? 0) > 0);
    }
    case 'all':
    default:
      return entries;
  }
}

export function selectSessionCards(
  pool: VocabEntry[],
  count: number,
  randomnessMode: RandomnessMode,
  progressMap: Record<string, WordProgress>,
  shuffleFn: <T>(items: readonly T[]) => T[]
): VocabEntry[] {
  if (pool.length === 0) return [];
  const limit = count > 0 ? Math.min(count, pool.length) : pool.length;

  if (randomnessMode === 'pure') {
    return shuffleFn(pool).slice(0, limit);
  }

  if (randomnessMode === 'adaptive') {
    const learning: VocabEntry[] = [];
    const fresh: VocabEntry[] = [];
    const mastered: VocabEntry[] = [];

    for (const item of pool) {
      const status = progressMap[item.id]?.status ?? 'new';
      if (status === 'learning') learning.push(item);
      else if (status === 'new') fresh.push(item);
      else mastered.push(item);
    }

    const orderedLearning = shuffleFn(learning).sort((a, b) => {
      const pa = progressMap[a.id];
      const pb = progressMap[b.id];
      const scoreA = (pa?.streak ?? 0) - (pa?.wrongCount ?? 0);
      const scoreB = (pb?.streak ?? 0) - (pb?.wrongCount ?? 0);
      return scoreA - scoreB;
    });

    return [...orderedLearning, ...shuffleFn(fresh), ...shuffleFn(mastered)].slice(0, limit);
  }

  const remaining = shuffleFn(pool).map((entry) => {
    const status = progressMap[entry.id]?.status ?? 'new';
    const weight = status === 'learning' ? 4 : status === 'new' ? 2.5 : 1;
    return { entry, key: Math.random() ** (1 / weight) };
  });

  remaining.sort((a, b) => b.key - a.key);
  return remaining.slice(0, limit).map((item) => item.entry);
}

@Injectable({ providedIn: 'root' })
export class ProgressService {
  private readonly vocabData = inject(VocabDataService);
  private readonly speech = inject(SpeechService);

  readonly progressMap = signal<Record<string, WordProgress>>(this.loadProgress());
  readonly settings = signal<AppSettings>(this.loadSettings());
  readonly activeFilter = signal<SessionFilter>({
    scope: 'all',
    categories: [],
    subcategories: [],
    statusFilter: 'all',
    unmasteredOnly: false,
  });

  readonly verbsStats = computed(() => this.computeStats('Verbs Learned', this.vocabData.verbEntries()));
  readonly adjectivesStats = computed(() =>
    this.computeStats('Adjectives', this.vocabData.adjectiveEntries())
  );
  readonly numbersStats = computed(() =>
    this.computeStats('Numbers & Counters', this.vocabData.numberCounterEntries())
  );
  readonly totalStats = computed(() => this.computeStats('Total Vocabulary', this.vocabData.entries()));

  readonly stillLearningCount = computed(() => {
    const map = this.progressMap();
    return this.vocabData.entries().filter((e) => {
      const st = map[e.id]?.masteryState ?? 0;
      return st === 1 || st === 2;
    }).length;
  });

  readonly newWordsCount = computed(() => {
    const map = this.progressMap();
    return this.vocabData.entries().filter((e) => !map[e.id] || map[e.id].masteryState === 0).length;
  });

  readonly dueReviewsCount = computed(() => {
    const map = this.progressMap();
    const now = Date.now();
    return this.vocabData.entries().filter((e) => isSrsDue(map[e.id], now)).length;
  });

  readonly leechEntries = computed(() => {
    const map = this.progressMap();
    return this.vocabData
      .entries()
      .filter((e) => Boolean(map[e.id]?.isLeech))
      .sort((a, b) => (map[b.id]?.lapses ?? 0) - (map[a.id]?.lapses ?? 0));
  });

  readonly leechCount = computed(() => this.leechEntries().length);

  readonly recentlyMissedCount = computed(() => {
    const map = this.progressMap();
    return this.vocabData.entries().filter((e) => {
      const p = map[e.id];
      return p && p.wrongCount > 0 && p.streak === 0;
    }).length;
  });

  constructor() {
    effect(() => {
      const current = this.settings();
      this.applyThemeToDom(current.theme);
      this.applyTextSizeToDom(current.textSize);
      this.speech.setSpeedMode(current.audioSpeed);
      this.saveJson(SETTINGS_STORAGE_KEY, current);
    });

    effect(() => {
      this.saveJson(PROGRESS_STORAGE_KEY_V2, this.progressMap());
    });
  }

  getWordProgress(vocabId: string): WordProgress {
    return this.progressMap()[vocabId] ?? createDefaultWordProgress(vocabId);
  }

  /**
   * Exclusively called by Learn Mode (Pick & Write) to drive the Mastery State Machine + SM-2 SRS.
   */
  recordLearnAttempt(input: LearnAttemptInput): LearnAttemptOutcome {
    const existing = this.progressMap()[input.vocabId];
    const outcome = applyLearnAttempt(existing, input);
    this.progressMap.update((prev) => ({
      ...prev,
      [input.vocabId]: outcome.next,
    }));
    return outcome;
  }

  /**
   * Restores a previous WordProgress snapshot (used by "Override: I was right").
   */
  restoreWordProgress(snapshot: WordProgress): void {
    this.progressMap.update((prev) => ({
      ...prev,
      [snapshot.vocabId]: {
        ...snapshot,
        confusedWith: [...snapshot.confusedWith],
      },
    }));
  }

  clearLeechFlag(vocabId: string): void {
    this.progressMap.update((prev) => {
      const wp = prev[vocabId];
      if (!wp) return prev;
      return {
        ...prev,
        [vocabId]: { ...wp, isLeech: false },
      };
    });
  }

  setFilter(filter: SessionFilter): void {
    this.activeFilter.set(filter);
  }

  filterEntries(entries: VocabEntry[], filter: SessionFilter = this.activeFilter()): VocabEntry[] {
    return filterVocabEntries(entries, filter, this.progressMap());
  }

  selectCardsForSession(
    pool: VocabEntry[],
    shuffleFn: <T>(items: readonly T[]) => T[],
    overrideCount?: number
  ): VocabEntry[] {
    const s = this.settings();
    return selectSessionCards(
      pool,
      overrideCount ?? s.sessionCardCount,
      s.randomnessMode,
      this.progressMap(),
      shuffleFn
    );
  }

  toggleTheme(): void {
    this.settings.update((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }));
  }

  toggleRomanization(): void {
    this.settings.update((s) => ({ ...s, showRomanization: !s.showRomanization }));
  }

  toggleAutoPlayAudio(): void {
    this.settings.update((s) => ({ ...s, autoPlayAudio: !s.autoPlayAudio }));
  }

  setAudioReadMode(audioReadMode: AudioReadMode): void {
    this.settings.update((s) => ({ ...s, audioReadMode }));
  }

  setAudioSpeed(audioSpeed: AudioSpeedMode): void {
    this.settings.update((s) => ({ ...s, audioSpeed }));
  }

  toggleSentenceMeaningHelp(): void {
    this.settings.update((s) => ({ ...s, sentenceMeaningHelp: !s.sentenceMeaningHelp }));
  }

  setTextSize(textSize: TextSizeOption): void {
    this.settings.update((s) => ({ ...s, textSize }));
  }

  setSessionCardCount(sessionCardCount: number): void {
    this.settings.update((s) => ({ ...s, sessionCardCount }));
  }

  setRandomnessMode(randomnessMode: RandomnessMode): void {
    this.settings.update((s) => ({ ...s, randomnessMode }));
  }

  setVerbDisplayForm(verbDisplayForm: VerbDisplayForm): void {
    this.settings.update((s) => ({ ...s, verbDisplayForm }));
  }

  preferredKorean(entry: VocabEntry): string {
    return getPreferredKoreanText(entry, this.settings().verbDisplayForm);
  }

  preferredSpeechText(entry: VocabEntry): string {
    return getPreferredSpeechText(entry, this.settings().verbDisplayForm);
  }

  resetProgress(): void {
    this.progressMap.set({});
  }

  private computeStats(label: string, subset: VocabEntry[]): CategoryMasteryStats {
    const map = this.progressMap();
    const now = Date.now();
    let fullyMastered = 0;
    let learned = 0;
    let known = 0;
    let familiar = 0;
    let fresh = 0;
    let due = 0;
    let leeches = 0;

    for (const item of subset) {
      const wp = map[item.id];
      if (wp?.isLeech) leeches++;
      const st = wp?.masteryState ?? 0;
      if (st === 3) {
        if (isFullyMastered(wp)) fullyMastered++;
        else learned++;
        if (isSrsDue(wp, now)) due++;
      } else if (st === 2) {
        known++;
      } else if (st === 1) {
        familiar++;
      } else {
        fresh++;
      }
    }

    const mastered = fullyMastered + learned;
    const learning = familiar + known;
    const total = subset.length;
    const percentage = total > 0 ? Math.round((mastered / total) * 100) : 0;
    return {
      label,
      fullyMastered,
      learned,
      mastered,
      known,
      familiar,
      learning,
      fresh,
      due,
      leeches,
      total,
      percentage,
    };
  }

  private applyThemeToDom(theme: 'dark' | 'light'): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }

  private applyTextSizeToDom(textSize: TextSizeOption): void {
    if (typeof document === 'undefined') return;
    document.documentElement.style.fontSize = TEXT_SIZE_PX[textSize] ?? '16px';
  }

  private loadProgress(): Record<string, WordProgress> {
    try {
      const rawV2 = localStorage.getItem(PROGRESS_STORAGE_KEY_V2);
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as Record<string, Partial<WordProgress>>;
        const normalized: Record<string, WordProgress> = {};
        for (const [id, wp] of Object.entries(parsed)) {
          const base = createDefaultWordProgress(id);
          const state =
            wp.masteryState === 0 || wp.masteryState === 1 || wp.masteryState === 2 || wp.masteryState === 3
              ? wp.masteryState
              : 0;
          normalized[id] = {
            ...base,
            ...wp,
            vocabId: id,
            masteryState: state,
            easeFactor:
              typeof wp.easeFactor === 'number' && wp.easeFactor >= MIN_EASE_FACTOR
                ? wp.easeFactor
                : DEFAULT_EASE_FACTOR,
            confusedWith: Array.isArray(wp.confusedWith) ? wp.confusedWith.slice(0, 6) : [],
            status: deriveMasteryStatus(state),
          };
        }
        return normalized;
      }

      // Migrate legacy v1 progress safely into v2 state machine
      const rawV1 = localStorage.getItem(PROGRESS_STORAGE_KEY_V1);
      if (rawV1) {
        const legacy = JSON.parse(rawV1) as Record<
          string,
          {
            vocabId?: string;
            seenCount?: number;
            correctCount?: number;
            wrongCount?: number;
            streak?: number;
            lastReviewed?: number;
            status?: MasteryStatus;
          }
        >;
        const migrated: Record<string, WordProgress> = {};
        for (const [id, old] of Object.entries(legacy)) {
          const base = createDefaultWordProgress(id);
          // Old 'mastered' starts at Known (2) so one active Write promotes it into SRS cleanly
          const state: MasteryState =
            old.status === 'mastered' ? 2 : old.status === 'learning' ? 1 : 0;
          migrated[id] = {
            ...base,
            masteryState: state,
            streak: old.streak ?? 0,
            seenCount: old.seenCount ?? 0,
            correctCount: old.correctCount ?? 0,
            wrongCount: old.wrongCount ?? 0,
            lastReviewed: old.lastReviewed ?? 0,
            status: deriveMasteryStatus(state),
          };
        }
        return migrated;
      }
      return {};
    } catch {
      return {};
    }
  }

  private loadSettings(): AppSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return DEFAULT_SETTINGS;
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        theme: parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : DEFAULT_SETTINGS.theme,
        showRomanization:
          typeof parsed.showRomanization === 'boolean'
            ? parsed.showRomanization
            : DEFAULT_SETTINGS.showRomanization,
        autoPlayAudio:
          typeof parsed.autoPlayAudio === 'boolean' ? parsed.autoPlayAudio : DEFAULT_SETTINGS.autoPlayAudio,
        audioReadMode:
          parsed.audioReadMode === 'word' ||
          parsed.audioReadMode === 'sentence' ||
          parsed.audioReadMode === 'both'
            ? parsed.audioReadMode
            : DEFAULT_SETTINGS.audioReadMode,
        audioSpeed:
          parsed.audioSpeed === 'ultra-slow' ||
          parsed.audioSpeed === 'slow' ||
          parsed.audioSpeed === 'normal'
            ? parsed.audioSpeed
            : DEFAULT_SETTINGS.audioSpeed,
        sentenceMeaningHelp:
          typeof parsed.sentenceMeaningHelp === 'boolean'
            ? parsed.sentenceMeaningHelp
            : DEFAULT_SETTINGS.sentenceMeaningHelp,
        textSize:
          parsed.textSize === 'sm' ||
          parsed.textSize === 'md' ||
          parsed.textSize === 'lg' ||
          parsed.textSize === 'xl'
            ? parsed.textSize
            : DEFAULT_SETTINGS.textSize,
        sessionCardCount:
          typeof parsed.sessionCardCount === 'number' &&
          Number.isFinite(parsed.sessionCardCount) &&
          parsed.sessionCardCount >= 0
            ? parsed.sessionCardCount
            : DEFAULT_SETTINGS.sessionCardCount,
        randomnessMode:
          parsed.randomnessMode === 'adaptive' ||
          parsed.randomnessMode === 'balanced' ||
          parsed.randomnessMode === 'pure'
            ? parsed.randomnessMode
            : DEFAULT_SETTINGS.randomnessMode,
        verbDisplayForm:
          parsed.verbDisplayForm === 'basic' ||
          parsed.verbDisplayForm === 'present' ||
          parsed.verbDisplayForm === 'past'
            ? parsed.verbDisplayForm
            : DEFAULT_SETTINGS.verbDisplayForm,
      };
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  private saveJson(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage errors
    }
  }
}

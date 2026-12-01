import { Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  AppSettings,
  AudioReadMode,
  AudioSpeedMode,
  CategoryMasteryStats,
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

const PROGRESS_STORAGE_KEY = 'hangulflow_progress_v1';
const SETTINGS_STORAGE_KEY = 'hangulflow_settings_v1';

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

/**
 * Returns the primary Korean display string for a vocab entry given the user's preferred verb/adjective tense form.
 */
export function getPreferredKoreanText(entry: VocabEntry, form: VerbDisplayForm): string {
  if (form === 'present' && entry.presentPolite) {
    return entry.presentPolite;
  }
  if (form === 'past' && entry.pastPolite) {
    return entry.pastPolite;
  }
  return entry.korean;
}

/**
 * Returns the clean Korean speech/write target for a vocab entry given the user's preferred verb/adjective tense form.
 */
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
      return 'Mastered';
    case 'learning':
      return 'Still Learning';
    case 'new':
    default:
      return 'New';
  }
}

export function filterVocabEntries(
  entries: VocabEntry[],
  filter: SessionFilter,
  progressMap: Record<string, WordProgress>
): VocabEntry[] {
  const categories = filter.categories ?? [];
  const subcategories = filter.subcategories ?? [];

  const getStatus = (entry: VocabEntry): MasteryStatus => progressMap[entry.id]?.status ?? 'new';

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
    case 'new':
      return entries.filter((e) => matchesCategorySelection(e) && getStatus(e) === 'new');
    case 'learning':
      return entries.filter((e) => matchesCategorySelection(e) && getStatus(e) === 'learning');
    case 'unmastered':
      return entries.filter((e) => matchesCategorySelection(e) && getStatus(e) !== 'mastered');
    case 'missed': {
      const missed = entries.filter((e) => {
        const p = progressMap[e.id];
        return p && p.wrongCount > 0 && p.streak === 0;
      });
      return missed.length > 0 ? missed : entries.filter((e) => (progressMap[e.id]?.wrongCount ?? 0) > 0);
    }
    case 'all':
    default:
      return entries;
  }
}

/**
 * Selects up to `count` cards (0 = all) from `pool` according to `randomnessMode`:
 * - 'adaptive': Still Learning (missed first) -> New -> Mastered (shuffled within tiers)
 * - 'balanced': Weighted random favoring Still Learning (3x) and New (2x) over Mastered (1x)
 * - 'pure': Uniform Fisher-Yates shuffle across the pool
 */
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

    // Within Still Learning, prioritize items with lower streak / more misses
    const orderedLearning = shuffleFn(learning).sort((a, b) => {
      const pa = progressMap[a.id];
      const pb = progressMap[b.id];
      const scoreA = (pa?.streak ?? 0) - (pa?.wrongCount ?? 0);
      const scoreB = (pb?.streak ?? 0) - (pb?.wrongCount ?? 0);
      return scoreA - scoreB;
    });

    return [...orderedLearning, ...shuffleFn(fresh), ...shuffleFn(mastered)].slice(0, limit);
  }

  // 'balanced': weighted random draw without replacement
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
    return this.vocabData.entries().filter((e) => map[e.id]?.status === 'learning').length;
  });

  readonly newWordsCount = computed(() => {
    const map = this.progressMap();
    return this.vocabData.entries().filter((e) => !map[e.id] || map[e.id].status === 'new').length;
  });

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
      this.saveJson(PROGRESS_STORAGE_KEY, this.progressMap());
    });
  }

  getWordProgress(vocabId: string): WordProgress {
    return (
      this.progressMap()[vocabId] ?? {
        vocabId,
        seenCount: 0,
        correctCount: 0,
        wrongCount: 0,
        streak: 0,
        lastReviewed: 0,
        status: 'new',
      }
    );
  }

  recordResult(vocabId: string, correct: boolean): void {
    this.progressMap.update((prev) => {
      const existing = prev[vocabId] ?? {
        vocabId,
        seenCount: 0,
        correctCount: 0,
        wrongCount: 0,
        streak: 0,
        lastReviewed: 0,
        status: 'new' as MasteryStatus,
      };

      const seenCount = existing.seenCount + 1;
      const correctCount = existing.correctCount + (correct ? 1 : 0);
      const wrongCount = existing.wrongCount + (correct ? 0 : 1);
      const streak = correct ? existing.streak + 1 : 0;
      const status = computeMasteryStatus(seenCount, correctCount, streak);

      return {
        ...prev,
        [vocabId]: {
          vocabId,
          seenCount,
          correctCount,
          wrongCount,
          streak,
          lastReviewed: Date.now(),
          status,
        },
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
    let mastered = 0;
    let learning = 0;
    let fresh = 0;

    for (const item of subset) {
      const status = map[item.id]?.status;
      if (status === 'mastered') mastered++;
      else if (status === 'learning') learning++;
      else fresh++;
    }

    const total = subset.length;
    const percentage = total > 0 ? Math.round((mastered / total) * 100) : 0;
    return { label, mastered, learning, fresh, total, percentage };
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
      const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, WordProgress>) : {};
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

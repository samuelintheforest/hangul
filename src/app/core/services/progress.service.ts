import { Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  AppSettings,
  AudioReadMode,
  CategoryMasteryStats,
  MasteryStatus,
  SessionFilter,
  TextSizeOption,
  WordProgress,
} from '../models/progress.model';
import { VocabEntry } from '../models/vocab.model';
import { VocabDataService } from './vocab-data.service';

const PROGRESS_STORAGE_KEY = 'hangulflow_progress_v1';
const SETTINGS_STORAGE_KEY = 'hangulflow_settings_v1';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  showRomanization: false,
  autoPlayAudio: false,
  audioReadMode: 'both',
  sentenceMeaningHelp: true,
  textSize: 'md',
};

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

export function filterVocabEntries(
  entries: VocabEntry[],
  filter: SessionFilter,
  progressMap: Record<string, WordProgress>
): VocabEntry[] {
  const categories = filter.categories ?? [];
  const subcategories = filter.subcategories ?? [];

  const matchesCategorySelection = (entry: VocabEntry): boolean => {
    if (categories.length === 0 && subcategories.length === 0) return true;
    if (categories.length > 0 && !categories.includes(entry.category)) return false;
    if (subcategories.length > 0) {
      // Only enforce subcategory match when at least one subcategory belongs to this entry's category,
      // or check directly against selected subcategories.
      return subcategories.includes(entry.subcategory);
    }
    return true;
  };

  switch (filter.scope) {
    case 'category':
      return entries.filter((e) => {
        if (!matchesCategorySelection(e)) return false;
        if (filter.unmasteredOnly && progressMap[e.id]?.status === 'mastered') return false;
        return true;
      });
    case 'unmastered':
      return entries.filter((e) => {
        if (!matchesCategorySelection(e)) return false;
        return progressMap[e.id]?.status !== 'mastered';
      });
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

@Injectable({ providedIn: 'root' })
export class ProgressService {
  private readonly vocabData = inject(VocabDataService);

  readonly progressMap = signal<Record<string, WordProgress>>(this.loadProgress());
  readonly settings = signal<AppSettings>(this.loadSettings());
  readonly activeFilter = signal<SessionFilter>({
    scope: 'all',
    categories: [],
    subcategories: [],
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

  readonly recentlyMissedCount = computed(() => {
    const map = this.progressMap();
    return Object.values(map).filter((p) => p.wrongCount > 0 && p.streak === 0).length;
  });

  constructor() {
    effect(() => {
      const current = this.settings();
      this.applyThemeToDom(current.theme);
      this.applyTextSizeToDom(current.textSize);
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

  toggleSentenceMeaningHelp(): void {
    this.settings.update((s) => ({ ...s, sentenceMeaningHelp: !s.sentenceMeaningHelp }));
  }

  setTextSize(textSize: TextSizeOption): void {
    this.settings.update((s) => ({ ...s, textSize }));
  }

  resetProgress(): void {
    this.progressMap.set({});
  }

  private computeStats(label: string, subset: VocabEntry[]): CategoryMasteryStats {
    const map = this.progressMap();
    let mastered = 0;
    let learning = 0;

    for (const item of subset) {
      const status = map[item.id]?.status;
      if (status === 'mastered') mastered++;
      else if (status === 'learning') learning++;
    }

    const total = subset.length;
    const percentage = total > 0 ? Math.round((mastered / total) * 100) : 0;
    return { label, mastered, learning, total, percentage };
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
      return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) } : DEFAULT_SETTINGS;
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

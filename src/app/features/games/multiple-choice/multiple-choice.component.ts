import { Component, HostListener, computed, effect, inject, signal } from '@angular/core';
import { SessionSummaryData } from '../../../core/models/game.model';
import { VocabEntry } from '../../../core/models/vocab.model';
import { KoreanNlpService } from '../../../core/services/korean-nlp.service';
import { ProgressService } from '../../../core/services/progress.service';
import { SpeechService } from '../../../core/services/speech.service';
import { VocabDataService } from '../../../core/services/vocab-data.service';
import { AudioButtonComponent } from '../../../shared/components/audio-button.component';
import { SessionSummaryComponent } from '../../../shared/components/session-summary.component';
import { StudyHeaderComponent } from '../../../shared/components/study-header.component';

type MatchDirection = 'kr-en' | 'en-kr' | 'mixed';

interface MatchQuestion {
  target: VocabEntry;
  direction: 'kr-en' | 'en-kr';
  options: VocabEntry[];
}

const ROUND_SIZE = 15;

@Component({
  selector: 'app-multiple-choice',
  standalone: true,
  imports: [StudyHeaderComponent, AudioButtonComponent, SessionSummaryComponent],
  template: `
    <div class="h-dvh max-h-dvh bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden">
      <app-study-header
        title="4-Option Quick Match"
        [currentIndex]="currentIndex()"
        [total]="questions().length"
        [score]="correctCount()"
        [streak]="streak()"
      />

      <main class="flex-1 min-h-0 overflow-y-auto overscroll-contain max-w-2xl w-full mx-auto px-3 sm:px-4 py-3 sm:py-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col">
        @if (summaryData(); as summary) {
          <app-session-summary
            [summary]="summary"
            (playAgain)="startRound()"
            (practiceMissed)="startRound(summary.missedIds)"
          />
        } @else if (currentQuestion(); as q) {
          <div class="my-auto w-full flex flex-col gap-3">
          <!-- Mode Direction Selector -->
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 p-1">
              @for (dir of directions; track dir.value) {
                <button
                  type="button"
                  (click)="setDirection(dir.value)"
                  [class]="
                    direction() === dir.value
                      ? 'px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-600 text-white transition cursor-pointer'
                      : 'px-3 py-1 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer'
                  "
                >
                  {{ dir.label }}
                </button>
              }
            </div>

            <div class="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
              <span>Keys: 1–4 choose · R audio · H hint</span>
            </div>
          </div>

          <!-- Prompt Card -->
          <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/90 p-4 sm:p-6 shadow-sm">
            <div class="flex items-center justify-between gap-2 mb-3 sm:mb-5">
              <span class="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300">
                {{ q.target.category }} · {{ q.target.subcategory }}
              </span>

              <div class="flex items-center gap-2">
                @if (!answered()) {
                  <button
                    type="button"
                    (click)="showHint.set(!showHint())"
                    class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition cursor-pointer"
                  >
                    Hint (H)
                  </button>
                }
                @if (q.direction === 'kr-en' || answered()) {
                  <app-audio-button
                    [text]="q.target.baseKorean || q.target.korean"
                    [sentenceText]="answered() ? q.target.exampleKo : ''"
                    [useAudioMode]="answered()"
                    size="sm"
                  />
                }
              </div>
            </div>

            <div class="text-center py-2 sm:py-3 space-y-1.5">
              @if (q.direction === 'kr-en') {
                <div class="hangul text-3xl sm:text-5xl font-bold text-slate-900 dark:text-white tracking-tight">
                  {{ q.target.korean }}
                </div>
                @if (progress.settings().showRomanization && q.target.romanization) {
                  <div class="text-sm font-mono text-slate-400 dark:text-slate-500">
                    [{{ q.target.romanization }}]
                  </div>
                }
                @if (q.target.presentPolite) {
                  <div class="hangul text-sm text-indigo-600 dark:text-indigo-400 font-medium">
                    Present: {{ q.target.presentPolite }}
                  </div>
                }
              } @else {
                <div class="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-snug">
                  {{ q.target.english }}
                </div>
              }

              @if (showHint() && !answered()) {
                <div class="mt-3 inline-block px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 animate-pop">
                  @if (q.direction === 'kr-en') {
                    Starts with "{{ q.target.english.charAt(0) }}" · {{ q.target.english.length }} chars
                  } @else {
                    Starts with "{{ (q.target.baseKorean || q.target.korean).charAt(0) }}"
                    @if (q.target.romanization) {
                      · [{{ q.target.romanization }}]
                    }
                  }
                </div>
              }
            </div>

            <!-- 4 Option Cards -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mt-4 sm:mt-6">
              @for (opt of q.options; track opt.id; let i = $index) {
                <button
                  type="button"
                  [disabled]="answered()"
                  (click)="selectOption(opt)"
                  [class]="optionCardClass(opt, q)"
                >
                  <span
                    class="inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-mono font-bold shrink-0 border"
                    [class]="optionBadgeClass(opt, q)"
                  >
                    {{ i + 1 }}
                  </span>

                  <div class="min-w-0 text-left">
                    @if (q.direction === 'kr-en') {
                      <div class="text-sm font-semibold leading-snug">{{ opt.english }}</div>
                    } @else {
                      <div class="hangul text-lg font-bold leading-snug">{{ opt.korean }}</div>
                      @if (progress.settings().showRomanization && opt.romanization) {
                        <div class="text-xs font-mono opacity-70">[{{ opt.romanization }}]</div>
                      }
                    }
                  </div>
                </button>
              }
            </div>

            <!-- Feedback + Example Sentence -->
            @if (answered()) {
              <div
                class="mt-6 rounded-xl border p-4 animate-pop"
                [class]="
                  isCorrect()
                    ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10'
                    : 'border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10'
                "
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="space-y-1 min-w-0">
                    <div
                      class="text-xs font-bold uppercase tracking-wider"
                      [class]="isCorrect() ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'"
                    >
                      {{ isCorrect() ? 'Correct!' : 'Incorrect' }}
                    </div>
                    @if (q.target.exampleKo) {
                      <p class="hangul text-base font-semibold text-slate-900 dark:text-white">
                        {{ q.target.exampleKo }}
                      </p>
                      <p class="text-xs text-slate-600 dark:text-slate-300">
                        {{ q.target.exampleEn }}
                      </p>
                    }
                  </div>

                  @if (q.target.exampleKo) {
                    <app-audio-button
                      [text]="q.target.baseKorean || q.target.korean"
                      [sentenceText]="q.target.exampleKo"
                      [useAudioMode]="true"
                      size="sm"
                    />
                  }
                </div>

                <div class="mt-3 sm:mt-4 flex justify-end">
                  <button
                    type="button"
                    (click)="nextQuestion()"
                    class="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition cursor-pointer"
                  >
                    {{ currentIndex() + 1 >= questions().length ? 'See Results' : 'Continue (Enter)' }}
                  </button>
                </div>
              </div>
            }
          </div>
          </div>
        } @else {
          <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 p-8 text-center text-sm text-slate-500">
            No vocabulary cards match your current filter. Try resetting the deck filter on the dashboard.
          </div>
        }
      </main>
    </div>
  `,
})
export class MultipleChoiceComponent {
  private readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
  private readonly nlp = inject(KoreanNlpService);
  private readonly speech = inject(SpeechService);

  protected readonly directions: { value: MatchDirection; label: string }[] = [
    { value: 'kr-en', label: 'KR → EN' },
    { value: 'en-kr', label: 'EN → KR' },
    { value: 'mixed', label: 'Mixed' },
  ];

  protected readonly direction = signal<MatchDirection>('kr-en');
  protected readonly questions = signal<MatchQuestion[]>([]);
  protected readonly currentIndex = signal<number>(0);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly showHint = signal<boolean>(false);
  protected readonly correctCount = signal<number>(0);
  protected readonly wrongCount = signal<number>(0);
  protected readonly streak = signal<number>(0);
  protected readonly bestStreak = signal<number>(0);
  protected readonly missedIds = signal<string[]>([]);
  protected readonly summaryData = signal<SessionSummaryData | null>(null);

  protected readonly currentQuestion = computed(() => this.questions()[this.currentIndex()] ?? null);
  protected readonly answered = computed(() => this.selectedId() !== null);
  protected readonly isCorrect = computed(() => {
    const q = this.currentQuestion();
    return q !== null && this.selectedId() === q.target.id;
  });

  private initialized = false;

  constructor() {
    effect(() => {
      const all = this.vocabData.entries();
      if (all.length > 0 && !this.initialized) {
        this.initialized = true;
        this.startRound();
      }
    });
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (this.summaryData()) return;
    const q = this.currentQuestion();
    if (!q) return;

    if (event.key >= '1' && event.key <= '4' && !this.answered()) {
      const idx = Number(event.key) - 1;
      const opt = q.options[idx];
      if (opt) {
        event.preventDefault();
        this.selectOption(opt);
      }
    } else if (event.key === 'Enter' && this.answered()) {
      event.preventDefault();
      this.nextQuestion();
    } else if (event.key.toLowerCase() === 'r') {
      event.preventDefault();
      this.speakQuestionAudio(q, this.answered());
    } else if (event.key.toLowerCase() === 'h' && !this.answered()) {
      event.preventDefault();
      this.showHint.update((v) => !v);
    }
  }

  setDirection(dir: MatchDirection): void {
    this.direction.set(dir);
    this.startRound();
  }

  startRound(onlyIds?: string[]): void {
    const all = this.vocabData.entries();
    if (all.length === 0) return;

    const basePool = onlyIds
      ? all.filter((e) => onlyIds.includes(e.id))
      : this.progress.filterEntries(all);

    const pool = basePool.length > 0 ? basePool : all;
    const targets = this.nlp.shuffle(pool).slice(0, ROUND_SIZE);
    const dirSetting = this.direction();

    const built: MatchQuestion[] = targets.map((target, idx) => {
      const qDir: 'kr-en' | 'en-kr' =
        dirSetting === 'mixed' ? (idx % 2 === 0 ? 'kr-en' : 'en-kr') : dirSetting;

      const distractors = this.nlp.pickSmartDistractors(target, all, 3, (e) =>
        qDir === 'kr-en' ? e.english : e.korean
      );

      return {
        target,
        direction: qDir,
        options: this.nlp.shuffle([target, ...distractors]),
      };
    });

    this.questions.set(built);
    this.currentIndex.set(0);
    this.selectedId.set(null);
    this.showHint.set(false);
    this.correctCount.set(0);
    this.wrongCount.set(0);
    this.streak.set(0);
    this.bestStreak.set(0);
    this.missedIds.set([]);
    this.summaryData.set(null);

    if (this.progress.settings().autoPlayAudio && built[0]?.direction === 'kr-en') {
      this.speakQuestionAudio(built[0], false);
    }
  }

  selectOption(option: VocabEntry): void {
    if (this.answered()) return;
    const q = this.currentQuestion();
    if (!q) return;

    this.selectedId.set(option.id);
    const correct = option.id === q.target.id;
    this.progress.recordResult(q.target.id, correct);

    if (correct) {
      this.correctCount.update((c) => c + 1);
      this.streak.update((s) => {
        const next = s + 1;
        if (next > this.bestStreak()) this.bestStreak.set(next);
        return next;
      });
    } else {
      this.wrongCount.update((w) => w + 1);
      this.streak.set(0);
      this.missedIds.update((ids) => (ids.includes(q.target.id) ? ids : [...ids, q.target.id]));
    }

    if (this.progress.settings().autoPlayAudio) {
      this.speakQuestionAudio(q, true);
    }
  }

  nextQuestion(): void {
    const nextIdx = this.currentIndex() + 1;
    if (nextIdx >= this.questions().length) {
      this.summaryData.set({
        gameTitle: '4-Option Quick Match',
        totalQuestions: this.questions().length,
        correctCount: this.correctCount(),
        wrongCount: this.wrongCount(),
        bestStreak: this.bestStreak(),
        missedIds: this.missedIds(),
      });
      return;
    }

    this.currentIndex.set(nextIdx);
    this.selectedId.set(null);
    this.showHint.set(false);

    const nextQ = this.questions()[nextIdx];
    if (this.progress.settings().autoPlayAudio && nextQ?.direction === 'kr-en') {
      this.speakQuestionAudio(nextQ, false);
    }
  }

  private speakQuestionAudio(q: MatchQuestion, includeSentence: boolean): void {
    const word = q.target.baseKorean || q.target.korean;
    if (!includeSentence) {
      if (q.direction === 'kr-en') {
        this.speech.speak(word);
      }
      return;
    }
    this.speech.speakByMode(word, q.target.exampleKo, this.progress.settings().audioReadMode);
  }

  optionCardClass(opt: VocabEntry, q: MatchQuestion): string {
    const base =
      'flex items-center gap-3 p-3 sm:p-4 min-h-[48px] rounded-xl border text-left transition cursor-pointer disabled:cursor-default ';
    if (!this.answered()) {
      return (
        base +
        'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10'
      );
    }
    if (opt.id === q.target.id) {
      return (
        base +
        'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-100'
      );
    }
    if (opt.id === this.selectedId()) {
      return (
        base +
        'border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-900 dark:text-rose-100 animate-shake'
      );
    }
    return base + 'border-slate-200 dark:border-slate-800 opacity-45';
  }

  optionBadgeClass(opt: VocabEntry, q: MatchQuestion): string {
    if (!this.answered()) {
      return 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400';
    }
    if (opt.id === q.target.id) {
      return 'border-emerald-500 bg-emerald-500 text-white';
    }
    if (opt.id === this.selectedId()) {
      return 'border-rose-500 bg-rose-500 text-white';
    }
    return 'border-slate-200 dark:border-slate-700 text-slate-400';
  }
}

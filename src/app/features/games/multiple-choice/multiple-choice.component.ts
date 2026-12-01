import { Component, HostListener, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { SessionSummaryData } from '../../../core/models/game.model';
import { VocabEntry } from '../../../core/models/vocab.model';
import { KoreanNlpService } from '../../../core/services/korean-nlp.service';
import { ProgressService, getStatusLabel } from '../../../core/services/progress.service';
import { SpeechService } from '../../../core/services/speech.service';
import { VocabDataService } from '../../../core/services/vocab-data.service';
import { AudioButtonComponent } from '../../../shared/components/audio-button.component';
import {
  HangulWriteInputComponent,
  WriteSubmitEvent,
} from '../../../shared/components/hangul-write-input.component';
import { SessionSummaryComponent } from '../../../shared/components/session-summary.component';
import { StudyHeaderComponent } from '../../../shared/components/study-header.component';

type MatchDirection = 'kr-en' | 'en-kr' | 'mixed';
type MatchInputMode = 'choice' | 'write';

interface MatchQuestion {
  target: VocabEntry;
  direction: 'kr-en' | 'en-kr';
  options: VocabEntry[];
}

@Component({
  selector: 'app-multiple-choice',
  standalone: true,
  imports: [StudyHeaderComponent, AudioButtonComponent, SessionSummaryComponent, HangulWriteInputComponent],
  template: `
    <div class="h-dvh max-h-dvh bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100 flex flex-col overflow-hidden">
      <app-study-header
        title="Quick Match & Write"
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
            <!-- Mode Direction & Input Style Selector -->
            <div class="flex flex-wrap items-center justify-between gap-2">
              @if (inputMode() === 'choice') {
                <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5">
                  @for (dir of directions; track dir.value) {
                    <button
                      type="button"
                      (click)="setDirection(dir.value)"
                      [class]="
                        direction() === dir.value
                          ? 'px-2.5 sm:px-3 py-1 rounded-xs text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white transition cursor-pointer'
                          : 'px-2.5 sm:px-3 py-1 rounded-xs text-xs font-semibold text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
                      "
                    >
                      {{ dir.label }}
                    </button>
                  }
                </div>
              } @else {
                <span class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-300">
                  EN → Write Korean
                </span>
              }

              <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5">
                <button
                  type="button"
                  (click)="setInputMode('choice')"
                  [class]="
                    inputMode() === 'choice'
                      ? 'px-2.5 py-1 rounded-xs text-xs font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 transition cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-xs font-semibold text-stone-500 dark:text-stone-400 transition cursor-pointer'
                  "
                >
                  4-Choice
                </button>
                <button
                  type="button"
                  (click)="setInputMode('write')"
                  [class]="
                    inputMode() === 'write'
                      ? 'px-2.5 py-1 rounded-xs text-xs font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 transition cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-xs font-semibold text-stone-500 dark:text-stone-400 transition cursor-pointer'
                  "
                >
                  Write Korean
                </button>
              </div>
            </div>

            <!-- Prompt Card -->
            <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6">
              <div class="flex items-center justify-between gap-2 mb-3 sm:mb-5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[11px] font-mono font-medium px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-stone-700 dark:text-stone-300">
                    {{ q.target.category }} · {{ q.target.subcategory }}
                  </span>
                  <span [class]="statusBadgeClass(q.target.id)">
                    {{ statusLabel(q.target.id) }}
                  </span>
                </div>

                <div class="flex items-center gap-2">
                  @if (!answered()) {
                    <button
                      type="button"
                      (click)="onHintClick()"
                      class="px-2.5 py-1 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-xs font-mono font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition cursor-pointer"
                    >
                      Hint (H)
                    </button>
                  }
                  @if ((inputMode() === 'choice' && q.direction === 'kr-en') || answered()) {
                    <app-audio-button
                      [text]="progress.preferredSpeechText(q.target)"
                      [sentenceText]="answered() ? q.target.exampleKo : ''"
                      [useAudioMode]="answered()"
                      size="sm"
                    />
                  }
                </div>
              </div>

              <div class="text-center py-2 sm:py-3 space-y-1.5">
                @if (inputMode() === 'choice' && q.direction === 'kr-en') {
                  <div class="hangul text-3xl sm:text-5xl font-bold text-stone-900 dark:text-stone-100 tracking-tight">
                    {{ progress.preferredKorean(q.target) }}
                  </div>
                  @if (progress.settings().showRomanization && q.target.romanization) {
                    <div class="text-sm font-mono text-stone-500 dark:text-stone-400">
                      [{{ q.target.romanization }}]
                    </div>
                  }
                  @if (q.target.presentPolite && q.target.pastPolite) {
                    @if (progress.settings().verbDisplayForm === 'basic') {
                      <div class="hangul text-sm text-teal-800 dark:text-teal-300 font-semibold">
                        Present: {{ q.target.presentPolite }}
                      </div>
                    } @else if (progress.settings().verbDisplayForm === 'present') {
                      <div class="hangul text-sm text-stone-500 dark:text-stone-400 font-semibold">
                        Basic: {{ q.target.korean }}
                      </div>
                    } @else {
                      <div class="hangul text-sm text-stone-500 dark:text-stone-400 font-semibold">
                        Basic: {{ q.target.korean }} · Present: {{ q.target.presentPolite }}
                      </div>
                    }
                  }
                } @else {
                  <div class="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100 leading-snug">
                    {{ q.target.english }}
                  </div>
                }

                @if (showHint() && !answered()) {
                  <div class="mt-3 inline-block px-3 py-1.5 rounded-sm bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 text-xs text-amber-800 dark:text-amber-300 animate-pop">
                    @if (inputMode() === 'choice' && q.direction === 'kr-en') {
                      Starts with "{{ q.target.english.charAt(0) }}" · {{ q.target.english.length }} chars
                    } @else {
                      Starts with "{{ progress.preferredSpeechText(q.target).charAt(0) }}"
                      @if (q.target.romanization) {
                        · [{{ q.target.romanization }}]
                      }
                    }
                  </div>
                }
              </div>

              @if (inputMode() === 'choice') {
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
                        class="inline-flex items-center justify-center w-6 h-6 rounded-xs text-xs font-mono font-bold shrink-0 border"
                        [class]="optionBadgeClass(opt, q)"
                      >
                        {{ i + 1 }}
                      </span>

                      <div class="min-w-0 text-left">
                        @if (q.direction === 'kr-en') {
                          <div class="text-sm font-semibold leading-snug">{{ opt.english }}</div>
                        } @else {
                          <div class="hangul text-lg font-bold leading-snug">{{ progress.preferredKorean(opt) }}</div>
                          @if (progress.settings().showRomanization && opt.romanization) {
                            <div class="text-xs font-mono opacity-70">[{{ opt.romanization }}]</div>
                          }
                        }
                      </div>
                    </button>
                  }
                </div>
              } @else {
                <!-- Write Korean Mode -->
                <div class="mt-5">
                  <app-hangul-write-input
                    #writeInput
                    [expected]="progress.preferredSpeechText(q.target)"
                    [acceptedVariants]="acceptedWriteVariants(q.target)"
                    placeholder="Write Korean word (dictionary or polite form)..."
                    [answered]="answered()"
                    (submitted)="onWriteSubmit($event)"
                  />
                </div>
              }

              <!-- Feedback + Example Sentence -->
              @if (answered()) {
                <div
                  class="mt-4 sm:mt-5 rounded-sm border p-4 animate-pop"
                  [class]="
                    isCorrect()
                      ? 'border-emerald-400 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/20'
                      : 'border-red-400 dark:border-red-500/40 bg-red-50/70 dark:bg-red-950/20'
                  "
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="space-y-1 min-w-0">
                      <div
                        class="text-xs font-mono font-bold uppercase tracking-wider"
                        [class]="isCorrect() ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-800 dark:text-red-300'"
                      >
                        {{ isCorrect() ? 'Correct' : 'Answer: ' + progress.preferredKorean(q.target) }}
                        @if (q.target.presentPolite && q.target.pastPolite) {
                          <span class="hangul font-normal ml-1">
                            ({{ q.target.korean }} · {{ q.target.presentPolite }} · {{ q.target.pastPolite }})
                          </span>
                        }
                      </div>
                      @if (q.target.exampleKo) {
                        <p class="hangul text-base font-semibold text-stone-900 dark:text-stone-100">
                          {{ q.target.exampleKo }}
                        </p>
                        <p class="text-xs text-stone-600 dark:text-stone-300">
                          {{ q.target.exampleEn }}
                        </p>
                      }
                    </div>

                    @if (q.target.exampleKo) {
                      <app-audio-button
                        [text]="progress.preferredSpeechText(q.target)"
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
                      class="w-full sm:w-auto px-5 py-2.5 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition cursor-pointer"
                    >
                      {{ currentIndex() + 1 >= questions().length ? 'See Results' : 'Continue (Enter)' }}
                    </button>
                  </div>
                </div>
              }
            </div>
          </div>
        } @else {
          <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-8 text-center text-sm text-stone-500">
            No vocabulary cards match your current filter. Try adjusting the deck filter on the dashboard.
          </div>
        }
      </main>
    </div>
  `,
})
export class MultipleChoiceComponent implements OnDestroy {
  private readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
  private readonly nlp = inject(KoreanNlpService);
  private readonly speech = inject(SpeechService);

  private readonly writeInput = viewChild<HangulWriteInputComponent>('writeInput');

  protected readonly directions: { value: MatchDirection; label: string }[] = [
    { value: 'kr-en', label: 'KR → EN' },
    { value: 'en-kr', label: 'EN → KR' },
    { value: 'mixed', label: 'Mixed' },
  ];

  protected readonly direction = signal<MatchDirection>('kr-en');
  protected readonly inputMode = signal<MatchInputMode>('choice');
  protected readonly questions = signal<MatchQuestion[]>([]);
  protected readonly currentIndex = signal<number>(0);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly writeResult = signal<boolean | null>(null);
  protected readonly showHint = signal<boolean>(false);
  protected readonly correctCount = signal<number>(0);
  protected readonly wrongCount = signal<number>(0);
  protected readonly streak = signal<number>(0);
  protected readonly bestStreak = signal<number>(0);
  protected readonly missedIds = signal<string[]>([]);
  protected readonly summaryData = signal<SessionSummaryData | null>(null);

  protected readonly currentQuestion = computed(() => this.questions()[this.currentIndex()] ?? null);
  protected readonly answered = computed(
    () => this.selectedId() !== null || this.writeResult() !== null
  );
  protected readonly isCorrect = computed(() => {
    const q = this.currentQuestion();
    if (!q) return false;
    if (this.inputMode() === 'write') return this.writeResult() === true;
    return this.selectedId() === q.target.id;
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

  ngOnDestroy(): void {
    this.speech.stop();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (this.summaryData()) return;
    const q = this.currentQuestion();
    if (!q) return;

    const isInputFocused = (event.target as HTMLElement | null)?.tagName === 'INPUT';

    if (this.inputMode() === 'choice' && event.key >= '1' && event.key <= '4' && !this.answered()) {
      const idx = Number(event.key) - 1;
      const opt = q.options[idx];
      if (opt) {
        event.preventDefault();
        this.selectOption(opt);
      }
    } else if (event.key === 'Enter' && this.answered()) {
      event.preventDefault();
      this.nextQuestion();
    } else if (!isInputFocused && event.key.toLowerCase() === 'r') {
      event.preventDefault();
      this.speakQuestionAudio(q, this.answered());
    } else if (!isInputFocused && event.key.toLowerCase() === 'h' && !this.answered()) {
      event.preventDefault();
      this.onHintClick();
    }
  }

  setDirection(dir: MatchDirection): void {
    if (dir === this.direction()) return;
    this.direction.set(dir);
    if (this.questions().length === 0) {
      this.startRound();
      return;
    }

    const all = this.vocabData.entries();
    const startFrom = this.answered() ? this.currentIndex() + 1 : this.currentIndex();
    this.questions.update((list) =>
      list.map((q, idx) => (idx < startFrom ? q : this.buildQuestion(q.target, idx, dir, all)))
    );

    if (!this.answered()) {
      this.showHint.set(false);
    }
  }

  setInputMode(mode: MatchInputMode): void {
    if (mode === this.inputMode()) return;
    const wasAnswered = this.answered();
    this.inputMode.set(mode);
    if (wasAnswered) {
      this.nextQuestion();
      return;
    }
    this.selectedId.set(null);
    this.writeResult.set(null);
    this.showHint.set(false);
    this.writeInput()?.reset(mode === 'write');
  }

  onHintClick(): void {
    if (this.inputMode() === 'write') {
      this.writeInput()?.revealNextChar();
      this.showHint.set(true);
      return;
    }
    this.showHint.update((v) => !v);
  }

  acceptedWriteVariants(entry: VocabEntry): string[] {
    return [entry.korean, entry.baseKorean, entry.presentPolite, entry.pastPolite].filter(Boolean);
  }

  startRound(onlyIds?: string[]): void {
    const all = this.vocabData.entries();
    if (all.length === 0) return;

    const basePool = onlyIds
      ? all.filter((e) => onlyIds.includes(e.id))
      : this.progress.filterEntries(all);

    const pool = basePool.length > 0 ? basePool : all;
    const targets = onlyIds
      ? this.nlp.shuffle(pool)
      : this.progress.selectCardsForSession(pool, (items) => this.nlp.shuffle(items));
    const dirSetting = this.direction();

    const built: MatchQuestion[] = targets.map((target, idx) =>
      this.buildQuestion(target, idx, dirSetting, all)
    );

    this.questions.set(built);
    this.currentIndex.set(0);
    this.selectedId.set(null);
    this.writeResult.set(null);
    this.showHint.set(false);
    this.correctCount.set(0);
    this.wrongCount.set(0);
    this.streak.set(0);
    this.bestStreak.set(0);
    this.missedIds.set([]);
    this.summaryData.set(null);
    this.writeInput()?.reset();

    if (
      this.progress.settings().autoPlayAudio &&
      this.inputMode() === 'choice' &&
      built[0]?.direction === 'kr-en'
    ) {
      this.speakQuestionAudio(built[0], false);
    }
  }

  selectOption(option: VocabEntry): void {
    if (this.answered()) return;
    const q = this.currentQuestion();
    if (!q) return;

    this.selectedId.set(option.id);
    this.recordOutcome(q, option.id === q.target.id);
  }

  onWriteSubmit(event: WriteSubmitEvent): void {
    if (this.answered()) return;
    const q = this.currentQuestion();
    if (!q) return;

    this.writeResult.set(event.correct);
    this.recordOutcome(q, event.correct);
  }

  nextQuestion(): void {
    const nextIdx = this.currentIndex() + 1;
    if (nextIdx >= this.questions().length) {
      this.summaryData.set({
        gameTitle: 'Quick Match & Write',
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
    this.writeResult.set(null);
    this.showHint.set(false);
    this.writeInput()?.reset(this.inputMode() === 'write');

    const nextQ = this.questions()[nextIdx];
    if (
      this.progress.settings().autoPlayAudio &&
      this.inputMode() === 'choice' &&
      nextQ?.direction === 'kr-en'
    ) {
      this.speakQuestionAudio(nextQ, false);
    }
  }

  statusLabel(vocabId: string): string {
    return getStatusLabel(this.progress.getWordProgress(vocabId).status);
  }

  statusBadgeClass(vocabId: string): string {
    const status = this.progress.getWordProgress(vocabId).status;
    const base = 'text-[11px] font-mono font-semibold px-2 py-0.5 rounded-sm border ';
    if (status === 'mastered') {
      return base + 'border-emerald-400 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300';
    }
    if (status === 'learning') {
      return base + 'border-amber-400 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300';
    }
    return base + 'border-[#d6d0c4] dark:border-[#343b46] text-stone-500 dark:text-stone-400';
  }

  private buildQuestion(
    target: VocabEntry,
    idx: number,
    dirSetting: MatchDirection,
    all: VocabEntry[]
  ): MatchQuestion {
    const qDir: 'kr-en' | 'en-kr' =
      dirSetting === 'mixed' ? (idx % 2 === 0 ? 'kr-en' : 'en-kr') : dirSetting;

    const distractors = this.nlp.pickSmartDistractors(target, all, 3, (e) =>
      qDir === 'kr-en' ? e.english : this.progress.preferredKorean(e)
    );

    return {
      target,
      direction: qDir,
      options: this.nlp.shuffle([target, ...distractors]),
    };
  }

  private recordOutcome(q: MatchQuestion, correct: boolean): void {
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

  private speakQuestionAudio(q: MatchQuestion, includeSentence: boolean): void {
    const word = this.progress.preferredSpeechText(q.target);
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
      'flex items-center gap-3 p-3 sm:p-4 min-h-[48px] rounded-sm border text-left transition cursor-pointer disabled:cursor-default ';
    if (!this.answered()) {
      return (
        base +
        'border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] hover:border-teal-700 dark:hover:border-teal-400 hover:bg-teal-50/40 dark:hover:bg-teal-950/20'
      );
    }
    if (opt.id === q.target.id) {
      return (
        base +
        'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100'
      );
    }
    if (opt.id === this.selectedId()) {
      return (
        base +
        'border-red-600 bg-red-50 dark:bg-red-950/30 text-red-950 dark:text-red-100 animate-shake'
      );
    }
    return base + 'border-[#e5dfd4] dark:border-[#262b33] opacity-45';
  }

  optionBadgeClass(opt: VocabEntry, q: MatchQuestion): string {
    if (!this.answered()) {
      return 'border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-400';
    }
    if (opt.id === q.target.id) {
      return 'border-emerald-600 bg-emerald-600 text-white';
    }
    if (opt.id === this.selectedId()) {
      return 'border-red-600 bg-red-600 text-white';
    }
    return 'border-[#d6d0c4] dark:border-[#343b46] text-stone-400';
  }
}

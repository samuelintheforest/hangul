import { Component, HostListener, computed, effect, inject, signal } from '@angular/core';
import { SessionSummaryData } from '../../../core/models/game.model';
import { ConjugationAnalysis, VocabEntry } from '../../../core/models/vocab.model';
import { KoreanNlpService } from '../../../core/services/korean-nlp.service';
import { ProgressService, getStatusLabel } from '../../../core/services/progress.service';
import { SpeechService } from '../../../core/services/speech.service';
import { VocabDataService } from '../../../core/services/vocab-data.service';
import { AudioButtonComponent } from '../../../shared/components/audio-button.component';
import { SessionSummaryComponent } from '../../../shared/components/session-summary.component';
import { StudyHeaderComponent } from '../../../shared/components/study-header.component';

type DrillDirection = 'dict-present' | 'dict-past' | 'tense-flip';
type InputStyle = 'choice' | 'typing';

interface ConjugationQuestion {
  entry: VocabEntry;
  analysis: ConjugationAnalysis;
  promptForm: string;
  promptLabel: string;
  targetLabel: string;
  expectedAnswer: string;
  targetTense: 'present' | 'past';
  options: string[];
}

interface DiffChar {
  char: string;
  match: boolean;
}

@Component({
  selector: 'app-conjugation-forge',
  standalone: true,
  imports: [StudyHeaderComponent, AudioButtonComponent, SessionSummaryComponent],
  template: `
    <div class="h-dvh max-h-dvh bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100 flex flex-col overflow-hidden">
      <app-study-header
        title="Conjugation Forge"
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
            <!-- Controls Bar: Drill Direction + Input Mode -->
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5">
                @for (dir of drillDirections; track dir.value) {
                  <button
                    type="button"
                    (click)="setDirection(dir.value)"
                    [class]="
                      drillDirection() === dir.value
                        ? 'px-2.5 py-1 rounded-xs text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white transition cursor-pointer'
                        : 'px-2.5 py-1 rounded-xs text-xs font-semibold text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
                    "
                  >
                    {{ dir.label }}
                  </button>
                }
              </div>

              <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5">
                <button
                  type="button"
                  (click)="setInputStyle('choice')"
                  [class]="
                    inputStyle() === 'choice'
                      ? 'px-2.5 py-1 rounded-xs text-xs font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 transition cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-xs font-semibold text-stone-500 dark:text-stone-400 transition cursor-pointer'
                  "
                >
                  4-Choice
                </button>
                <button
                  type="button"
                  (click)="setInputStyle('typing')"
                  [class]="
                    inputStyle() === 'typing'
                      ? 'px-2.5 py-1 rounded-xs text-xs font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 transition cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-xs font-semibold text-stone-500 dark:text-stone-400 transition cursor-pointer'
                  "
                >
                  Type Hangul
                </button>
              </div>
            </div>

            <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6">
              <!-- Badges & Hint -->
              <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[11px] font-mono font-medium px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-stone-700 dark:text-stone-300">
                    {{ q.entry.category }}
                  </span>
                  <span [class]="statusBadgeClass(q.entry.id)">
                    {{ statusLabel(q.entry.id) }}
                  </span>
                  @if (showHint() || answered()) {
                    <span class="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-sm bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 animate-pop">
                      {{ q.analysis.ruleBadge }}
                    </span>
                  }
                </div>

                <div class="flex items-center gap-2">
                  @if (!answered()) {
                    <button
                      type="button"
                      (click)="showHint.set(!showHint())"
                      class="px-2.5 py-1 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-xs font-mono font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition cursor-pointer"
                    >
                      Rule Hint (H)
                    </button>
                  }
                  <app-audio-button
                    [text]="q.promptForm"
                    [sentenceText]="q.entry.exampleKo"
                    [useAudioMode]="answered()"
                    size="sm"
                  />
                </div>
              </div>

              <!-- Prompt Display -->
              <div class="text-center space-y-1.5 py-2">
                <div class="text-xs font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400">
                  {{ q.promptLabel }} → {{ q.targetLabel }}
                </div>
                <div class="hangul text-3xl sm:text-5xl font-bold text-stone-900 dark:text-stone-100">
                  {{ q.promptForm }}
                </div>
                <div class="text-sm text-stone-600 dark:text-stone-400">
                  "{{ q.entry.english }}"
                  @if (progress.settings().showRomanization && q.entry.romanization) {
                    <span class="font-mono ml-1">[{{ q.entry.romanization }}]</span>
                  }
                </div>
              </div>

              @if (showHint() && !answered()) {
                <div class="mt-4 rounded-sm bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 text-center animate-pop">
                  {{ q.analysis.explanation }}
                </div>
              }

              <!-- Choice Mode -->
              @if (inputStyle() === 'choice') {
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mt-5">
                  @for (opt of q.options; track opt; let i = $index) {
                    <button
                      type="button"
                      [disabled]="answered()"
                      (click)="submitChoice(opt)"
                      [class]="choiceClass(opt, q)"
                    >
                      <span
                        class="inline-flex items-center justify-center w-6 h-6 rounded-xs text-xs font-mono font-bold shrink-0 border"
                        [class]="choiceBadgeClass(opt, q)"
                      >
                        {{ i + 1 }}
                      </span>
                      <span class="hangul text-xl font-bold">{{ opt }}</span>
                    </button>
                  }
                </div>
              } @else {
                <!-- Hangul Typing Mode -->
                <form (submit)="submitTyped($event)" class="mt-5 space-y-3">
                  <div class="flex gap-2">
                    <input
                      type="text"
                      [value]="typedInput()"
                      (input)="onTypedInput($event)"
                      [disabled]="answered()"
                      placeholder="Type conjugated Korean (e.g. 들어요)"
                      autocomplete="off"
                      autocapitalize="off"
                      spellcheck="false"
                      class="hangul flex-1 rounded-sm border border-[#c8c1b4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] px-4 py-3 text-xl font-bold text-stone-900 dark:text-stone-100 placeholder:text-sm placeholder:font-normal placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-70"
                    />
                    @if (!answered()) {
                      <button
                        type="submit"
                        [disabled]="typedInput().trim().length === 0"
                        class="px-5 py-3 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold disabled:opacity-40 transition cursor-pointer"
                      >
                        Check
                      </button>
                    }
                  </div>

                  @if (typedDiff().length > 0 && !answered()) {
                    <div class="flex items-center gap-2 text-xs font-mono text-stone-500 dark:text-stone-400 px-1">
                      <span>Match preview:</span>
                      <div class="hangul inline-flex gap-0.5 text-base font-bold">
                        @for (item of typedDiff(); track $index) {
                          <span
                            [class]="
                              item.match
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400 underline decoration-red-500'
                            "
                          >
                            {{ item.char }}
                          </span>
                        }
                      </div>
                    </div>
                  }
                </form>
              }

              <!-- Feedback Panel -->
              @if (answered()) {
                <div
                  class="mt-5 rounded-sm border p-4 animate-pop space-y-3"
                  [class]="
                    isCorrect()
                      ? 'border-emerald-400 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/20'
                      : 'border-red-400 dark:border-red-500/40 bg-red-50/70 dark:bg-red-950/20'
                  "
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="space-y-1">
                      <div
                        class="text-xs font-mono font-bold uppercase tracking-wider"
                        [class]="isCorrect() ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-800 dark:text-red-300'"
                      >
                        {{ isCorrect() ? 'Correct' : 'Expected: ' + q.expectedAnswer }}
                      </div>
                      <p class="text-xs text-stone-700 dark:text-stone-200 leading-relaxed">
                        {{ q.analysis.explanation }}
                      </p>
                      <div class="hangul text-xs text-stone-500 dark:text-stone-400 pt-1">
                        {{ q.analysis.dictionaryForm }} → {{ q.analysis.presentPolite }} (present) → {{ q.analysis.pastPolite }} (past)
                      </div>
                    </div>
                    <app-audio-button
                      [text]="q.expectedAnswer"
                      [sentenceText]="q.entry.exampleKo"
                      [useAudioMode]="true"
                      size="sm"
                    />
                  </div>

                  <div class="flex justify-end">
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
        }
      </main>
    </div>
  `,
})
export class ConjugationForgeComponent {
  private readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
  private readonly nlp = inject(KoreanNlpService);
  private readonly speech = inject(SpeechService);

  protected readonly drillDirections: { value: DrillDirection; label: string }[] = [
    { value: 'dict-present', label: 'Dict → Present' },
    { value: 'dict-past', label: 'Dict → Past' },
    { value: 'tense-flip', label: 'Present ↔ Past' },
  ];

  protected readonly drillDirection = signal<DrillDirection>('dict-present');
  protected readonly inputStyle = signal<InputStyle>('choice');
  protected readonly questions = signal<ConjugationQuestion[]>([]);
  protected readonly currentIndex = signal<number>(0);
  protected readonly selectedAnswer = signal<string | null>(null);
  protected readonly typedInput = signal<string>('');
  protected readonly showHint = signal<boolean>(false);

  protected readonly correctCount = signal<number>(0);
  protected readonly wrongCount = signal<number>(0);
  protected readonly streak = signal<number>(0);
  protected readonly bestStreak = signal<number>(0);
  protected readonly missedIds = signal<string[]>([]);
  protected readonly summaryData = signal<SessionSummaryData | null>(null);

  protected readonly currentQuestion = computed(() => this.questions()[this.currentIndex()] ?? null);
  protected readonly answered = computed(() => this.selectedAnswer() !== null);
  protected readonly isCorrect = computed(() => {
    const q = this.currentQuestion();
    return q !== null && this.selectedAnswer() === q.expectedAnswer;
  });

  protected readonly typedDiff = computed<DiffChar[]>(() => {
    const q = this.currentQuestion();
    const typed = this.typedInput().trim();
    if (!q || !typed) return [];
    const expected = q.expectedAnswer;
    return Array.from(typed).map((char, idx) => ({
      char,
      match: expected.charAt(idx) === char,
    }));
  });

  private initialized = false;

  constructor() {
    effect(() => {
      const list = this.vocabData.conjugatableEntries();
      if (list.length > 0 && !this.initialized) {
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

    const targetEl = event.target as HTMLElement | null;
    const isInputFocused = targetEl?.tagName === 'INPUT';

    if (this.inputStyle() === 'choice' && event.key >= '1' && event.key <= '4' && !this.answered()) {
      const opt = q.options[Number(event.key) - 1];
      if (opt) {
        event.preventDefault();
        this.submitChoice(opt);
      }
    } else if (event.key === 'Enter' && this.answered()) {
      event.preventDefault();
      this.nextQuestion();
    } else if (!isInputFocused && event.key.toLowerCase() === 'r') {
      event.preventDefault();
      if (this.answered()) {
        this.speech.speakByMode(
          q.expectedAnswer,
          q.entry.exampleKo,
          this.progress.settings().audioReadMode
        );
      } else {
        this.speech.speak(q.promptForm);
      }
    } else if (!isInputFocused && event.key.toLowerCase() === 'h' && !this.answered()) {
      event.preventDefault();
      this.showHint.update((v) => !v);
    }
  }

  setDirection(dir: DrillDirection): void {
    this.drillDirection.set(dir);
    this.startRound();
  }

  setInputStyle(style: InputStyle): void {
    this.inputStyle.set(style);
  }

  startRound(onlyIds?: string[]): void {
    const allConj = this.vocabData.conjugatableEntries();
    if (allConj.length === 0) return;

    const filtered = onlyIds
      ? allConj.filter((e) => onlyIds.includes(e.id))
      : this.progress.filterEntries(allConj);

    const pool = filtered.length > 0 ? filtered : allConj;
    const chosen = onlyIds
      ? this.nlp.shuffle(pool)
      : this.progress.selectCardsForSession(pool, (items) => this.nlp.shuffle(items));
    const dir = this.drillDirection();

    const built: ConjugationQuestion[] = chosen.map((entry, idx) => {
      const analysis = this.nlp.analyzeConjugation(entry);
      let promptForm = entry.baseKorean || entry.korean;
      let promptLabel = 'Dictionary Form';
      let targetLabel = 'Present Polite';
      let expectedAnswer = entry.presentPolite;
      let targetTense: 'present' | 'past' = 'present';

      if (dir === 'dict-past') {
        targetLabel = 'Past Polite';
        expectedAnswer = entry.pastPolite;
        targetTense = 'past';
      } else if (dir === 'tense-flip') {
        if (idx % 2 === 0) {
          promptForm = entry.presentPolite;
          promptLabel = 'Present Polite';
          targetLabel = 'Past Polite';
          expectedAnswer = entry.pastPolite;
          targetTense = 'past';
        } else {
          promptForm = entry.pastPolite;
          promptLabel = 'Past Polite';
          targetLabel = 'Present Polite';
          expectedAnswer = entry.presentPolite;
          targetTense = 'present';
        }
      }

      const distractors = this.nlp.generateConjugationDistractors(entry, targetTense, allConj);
      return {
        entry,
        analysis,
        promptForm,
        promptLabel,
        targetLabel,
        expectedAnswer,
        targetTense,
        options: this.nlp.shuffle([expectedAnswer, ...distractors]),
      };
    });

    this.questions.set(built);
    this.currentIndex.set(0);
    this.selectedAnswer.set(null);
    this.typedInput.set('');
    this.showHint.set(false);
    this.correctCount.set(0);
    this.wrongCount.set(0);
    this.streak.set(0);
    this.bestStreak.set(0);
    this.missedIds.set([]);
    this.summaryData.set(null);

    if (this.progress.settings().autoPlayAudio && built[0]) {
      this.speech.speak(built[0].promptForm);
    }
  }

  submitChoice(option: string): void {
    if (this.answered()) return;
    this.gradeAnswer(option);
  }

  onTypedInput(event: Event): void {
    this.typedInput.set((event.target as HTMLInputElement).value);
  }

  submitTyped(event: Event): void {
    event.preventDefault();
    if (this.answered()) return;
    const cleaned = this.typedInput().trim();
    if (!cleaned) return;
    this.gradeAnswer(cleaned);
  }

  nextQuestion(): void {
    const nextIdx = this.currentIndex() + 1;
    if (nextIdx >= this.questions().length) {
      this.summaryData.set({
        gameTitle: 'Conjugation Forge',
        totalQuestions: this.questions().length,
        correctCount: this.correctCount(),
        wrongCount: this.wrongCount(),
        bestStreak: this.bestStreak(),
        missedIds: this.missedIds(),
      });
      return;
    }

    this.currentIndex.set(nextIdx);
    this.selectedAnswer.set(null);
    this.typedInput.set('');
    this.showHint.set(false);

    if (this.progress.settings().autoPlayAudio) {
      this.speech.speak(this.questions()[nextIdx].promptForm);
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

  choiceClass(opt: string, q: ConjugationQuestion): string {
    const base =
      'flex items-center gap-3 p-3 sm:p-4 min-h-[48px] rounded-sm border text-left transition cursor-pointer disabled:cursor-default ';
    if (!this.answered()) {
      return (
        base +
        'border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] hover:border-teal-700 dark:hover:border-teal-400 hover:bg-teal-50/40 dark:hover:bg-teal-950/20'
      );
    }
    if (opt === q.expectedAnswer) {
      return (
        base +
        'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100'
      );
    }
    if (opt === this.selectedAnswer()) {
      return (
        base +
        'border-red-600 bg-red-50 dark:bg-red-950/30 text-red-950 dark:text-red-100 animate-shake'
      );
    }
    return base + 'border-[#e5dfd4] dark:border-[#262b33] opacity-45';
  }

  choiceBadgeClass(opt: string, q: ConjugationQuestion): string {
    if (!this.answered()) {
      return 'border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-400';
    }
    if (opt === q.expectedAnswer) return 'border-emerald-600 bg-emerald-600 text-white';
    if (opt === this.selectedAnswer()) return 'border-red-600 bg-red-600 text-white';
    return 'border-[#d6d0c4] dark:border-[#343b46] text-stone-400';
  }

  private gradeAnswer(answer: string): void {
    const q = this.currentQuestion();
    if (!q) return;

    this.selectedAnswer.set(answer);
    const correct = answer === q.expectedAnswer;
    this.progress.recordResult(q.entry.id, correct);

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
      this.missedIds.update((ids) => (ids.includes(q.entry.id) ? ids : [...ids, q.entry.id]));
    }

    if (this.progress.settings().autoPlayAudio) {
      this.speech.speakByMode(
        q.expectedAnswer,
        q.entry.exampleKo,
        this.progress.settings().audioReadMode
      );
    }
  }
}

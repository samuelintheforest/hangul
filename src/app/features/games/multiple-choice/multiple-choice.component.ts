import { Component, HostListener, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { SessionSummaryData } from '../../../core/models/game.model';
import {
  LearnAttemptOutcome,
  MasteryState,
  PromptType,
  WordProgress,
} from '../../../core/models/progress.model';
import { VocabEntry } from '../../../core/models/vocab.model';
import { KoreanNlpService } from '../../../core/services/korean-nlp.service';
import {
  MICRO_ROUND_BATCH_SIZE,
  ProgressService,
  getMasteryStateLabel,
  isFullyMastered,
  selectMicroRoundBatch,
} from '../../../core/services/progress.service';
import { SpeechService } from '../../../core/services/speech.service';
import { VocabDataService } from '../../../core/services/vocab-data.service';
import { AudioButtonComponent } from '../../../shared/components/audio-button.component';
import {
  HangulWriteInputComponent,
  WriteSubmitEvent,
} from '../../../shared/components/hangul-write-input.component';
import { SessionSummaryComponent } from '../../../shared/components/session-summary.component';
import { StudyHeaderComponent } from '../../../shared/components/study-header.component';

interface LearnCard {
  uid: number;
  target: VocabEntry;
  promptType: PromptType;
  stateAtBuild: MasteryState;
  blindRecall: boolean; // Known (2) & Mastered (3) hide live char diff & +Char hints
  options: VocabEntry[]; // Used when promptType === 'pick'
}

interface BatchWordTracker {
  entry: VocabEntry;
  initialState: MasteryState;
  currentState: MasteryState;
  advanced: boolean;
  pausedAsLeech: boolean;
}

@Component({
  selector: 'app-multiple-choice',
  standalone: true,
  imports: [StudyHeaderComponent, AudioButtonComponent, SessionSummaryComponent, HangulWriteInputComponent],
  template: `
    <div class="h-dvh max-h-dvh bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100 flex flex-col overflow-hidden">
      <app-study-header
        [title]="'Learn Mode · Round ' + roundNumber()"
        [currentIndex]="currentIndex()"
        [total]="queue().length"
        [score]="correctCount()"
        [streak]="streak()"
      />

      <main class="flex-1 min-h-0 overflow-y-auto overscroll-contain max-w-2xl w-full mx-auto px-3 sm:px-4 py-3 sm:py-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col">
        @if (summaryData(); as summary) {
          <app-session-summary
            [summary]="summary"
            (playAgain)="startNewSession()"
            (practiceMissed)="startNewSession(summary.missedIds)"
          />
        } @else if (showRoundComplete()) {
          <!-- Micro-Round Completion Checkpoint -->
          <div class="my-auto w-full rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-4 animate-pop">
            <div class="flex items-center justify-between gap-2">
              <div>
                <div class="text-xs font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400">
                  Micro-Round {{ roundNumber() }} Complete
                </div>
                <h2 class="text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                  Batch Progress Checkpoint
                </h2>
              </div>
              <span class="px-2.5 py-1 rounded-sm text-xs font-mono font-bold bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-400/50">
                {{ roundAdvancedCount() }}/{{ batchTrackers().length }} Advanced
              </span>
            </div>

            <div class="divide-y divide-[#e5dfd4] dark:divide-[#2e343d] rounded-sm border border-[#e5dfd4] dark:border-[#2e343d] bg-[#f4f1ea]/50 dark:bg-[#131518]">
              @for (item of batchTrackers(); track item.entry.id) {
                <div class="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="hangul text-base font-bold text-stone-900 dark:text-stone-100 truncate">
                      {{ progress.preferredKorean(item.entry) }}
                    </div>
                    <div class="text-xs text-stone-500 dark:text-stone-400 truncate">
                      {{ item.entry.english }}
                    </div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
                    @if (item.pausedAsLeech) {
                      <span class="px-2 py-0.5 rounded-xs border border-red-400/50 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 font-semibold">
                        Trouble Word (Paused)
                      </span>
                    } @else {
                      <span class="text-stone-500 dark:text-stone-400">{{ stateShortName(item.initialState) }}</span>
                      <span class="text-teal-700 dark:text-teal-400 font-bold">→</span>
                      <span [class]="stateBadgeClass(progress.getWordProgress(item.entry.id))">
                        {{ stateFullName(progress.getWordProgress(item.entry.id)) }}
                      </span>
                    }
                  </div>
                </div>
              }
            </div>

            <div class="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                (click)="startNextMicroRound()"
                class="flex-1 px-5 py-2.5 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition cursor-pointer"
              >
                Next Micro-Round (Enter) →
              </button>
              <button
                type="button"
                (click)="finishSession()"
                class="px-4 py-2.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] hover:border-teal-700 dark:hover:border-teal-400 text-stone-700 dark:text-stone-200 text-sm font-semibold transition cursor-pointer"
              >
                Finish Session
              </button>
            </div>
          </div>
        } @else if (currentCard(); as card) {
          <div class="my-auto w-full flex flex-col gap-3">
            <!-- Micro-round progress strip & prompt type indicator -->
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span
                  [class]="
                    card.promptType === 'pick'
                      ? 'px-2.5 py-1 rounded-xs text-xs font-mono font-bold bg-teal-700 dark:bg-teal-600 text-white'
                      : card.stateAtBuild === 3
                        ? 'px-2.5 py-1 rounded-xs text-xs font-mono font-bold bg-emerald-700 dark:bg-emerald-600 text-white'
                        : card.blindRecall
                          ? 'px-2.5 py-1 rounded-xs text-xs font-mono font-bold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900'
                          : 'px-2.5 py-1 rounded-xs text-xs font-mono font-bold bg-amber-700 dark:bg-amber-600 text-white'
                  "
                >
                  @if (card.promptType === 'pick') {
                    PICK · KR → EN
                  } @else if (card.stateAtBuild === 3) {
                    SRS REVIEW · WRITE KR
                  } @else if (card.blindRecall) {
                    BLIND RECALL · WRITE KR
                  } @else {
                    WRITE · EN → KR
                  }
                </span>

                <span class="text-[11px] font-mono text-stone-500 dark:text-stone-400">
                  Batch {{ roundAdvancedCount() }}/{{ batchTrackers().length }}
                </span>
              </div>

              <!-- 4-step Mastery Gate Visual Indicator -->
              <div class="inline-flex items-center gap-1" title="Mastery Gate: Pick (0) → Write (1) → Blind Write (2) → Mastered SRS (3)">
                @for (step of [0, 1, 2, 3]; track step) {
                  <span
                    class="h-2 w-5 rounded-xs transition-all"
                    [class]="
                      currentWordProgress().masteryState >= step && (step > 0 || currentWordProgress().seenCount > 0)
                        ? step === 3
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : 'bg-teal-600 dark:bg-teal-400'
                        : 'bg-[#dfd8cc] dark:bg-[#2a3038]'
                    "
                  ></span>
                }
              </div>
            </div>

            <!-- Prompt Card -->
            <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6">
              <div class="flex items-center justify-between gap-2 mb-3 sm:mb-4">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[11px] font-mono font-medium px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-stone-700 dark:text-stone-300">
                    {{ card.target.category }} · {{ card.target.subcategory }}
                  </span>
                  <span [class]="stateBadgeClass(currentWordProgress())">
                    {{ stateFullName(currentWordProgress()) }}
                  </span>
                  @if (currentWordProgress().isLeech) {
                    <span class="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-sm border border-red-400/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300">
                      Trouble Word
                    </span>
                  }
                </div>

                <div class="flex items-center gap-2">
                  @if (!answered() && (!card.blindRecall || currentWordProgress().isLeech)) {
                    <button
                      type="button"
                      (click)="onHintClick()"
                      class="px-2.5 py-1 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-xs font-mono font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition cursor-pointer"
                    >
                      Hint (H)
                    </button>
                  }
                  @if (card.promptType === 'pick' || answered()) {
                    <app-audio-button
                      [text]="progress.preferredSpeechText(card.target)"
                      [sentenceText]="answered() ? card.target.exampleKo : ''"
                      [useAudioMode]="answered()"
                      size="sm"
                    />
                  }
                </div>
              </div>

              <!-- Auto-Hint Banner for Trouble Words (Leeches) -->
              @if (currentWordProgress().isLeech && !answered()) {
                <div class="mb-3 px-3 py-2 rounded-sm bg-amber-50 dark:bg-amber-950/30 border border-amber-400/50 text-xs text-amber-900 dark:text-amber-200">
                  <span class="font-mono font-bold uppercase mr-1.5">Mnemonic Clue:</span>
                  @if (card.promptType === 'pick') {
                    Starts with "{{ card.target.english.charAt(0) }}"
                    @if (card.target.exampleEn) {
                      · Context: "{{ card.target.exampleEn }}"
                    }
                  } @else {
                    Starts with "{{ progress.preferredSpeechText(card.target).charAt(0) }}"
                    @if (card.target.romanization) {
                      · [{{ card.target.romanization }}]
                    }
                  }
                </div>
              }

              <div class="text-center py-2 sm:py-3 space-y-1.5">
                @if (card.promptType === 'pick') {
                  <div class="hangul text-3xl sm:text-5xl font-bold text-stone-900 dark:text-stone-100 tracking-tight">
                    {{ progress.preferredKorean(card.target) }}
                  </div>
                  @if (progress.settings().showRomanization && card.target.romanization) {
                    <div class="text-sm font-mono text-stone-500 dark:text-stone-400">
                      [{{ card.target.romanization }}]
                    </div>
                  }
                  @if (card.target.presentPolite && card.target.pastPolite) {
                    @if (progress.settings().verbDisplayForm === 'basic') {
                      <div class="hangul text-sm text-teal-800 dark:text-teal-300 font-semibold">
                        Present: {{ card.target.presentPolite }}
                      </div>
                    } @else if (progress.settings().verbDisplayForm === 'present') {
                      <div class="hangul text-sm text-stone-500 dark:text-stone-400 font-semibold">
                        Basic: {{ card.target.korean }}
                      </div>
                    } @else {
                      <div class="hangul text-sm text-stone-500 dark:text-stone-400 font-semibold">
                        Basic: {{ card.target.korean }} · Present: {{ card.target.presentPolite }}
                      </div>
                    }
                  }
                } @else {
                  <div class="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100 leading-snug">
                    {{ card.target.english }}
                  </div>
                  <div class="text-xs font-mono text-stone-500 dark:text-stone-400">
                    @if (card.stateAtBuild === 3) {
                      SRS Review · Recall the Korean word from memory
                    } @else if (card.blindRecall) {
                      Mastery Check · Write Korean without hints
                    } @else {
                      Type the Korean word (dictionary or polite form)
                    }
                  </div>
                }

                @if (showHint() && !answered()) {
                  <div class="mt-3 inline-block px-3 py-1.5 rounded-sm bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 text-xs text-amber-800 dark:text-amber-300 animate-pop">
                    @if (card.promptType === 'pick') {
                      Starts with "{{ card.target.english.charAt(0) }}" · {{ card.target.english.length }} chars
                    } @else {
                      Starts with "{{ progress.preferredSpeechText(card.target).charAt(0) }}"
                      @if (card.target.romanization) {
                        · [{{ card.target.romanization }}]
                      }
                    }
                  </div>
                }
              </div>

              @if (card.promptType === 'pick') {
                <!-- 4 Option Smart Distractor Cards -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mt-4 sm:mt-6">
                  @for (opt of card.options; track opt.id; let i = $index) {
                    <button
                      type="button"
                      [disabled]="answered()"
                      (click)="selectOption(opt)"
                      [class]="optionCardClass(opt, card)"
                    >
                      <span
                        class="inline-flex items-center justify-center w-6 h-6 rounded-xs text-xs font-mono font-bold shrink-0 border"
                        [class]="optionBadgeClass(opt, card)"
                      >
                        {{ i + 1 }}
                      </span>

                      <div class="min-w-0 text-left">
                        <div class="text-sm font-semibold leading-snug">{{ opt.english }}</div>
                      </div>
                    </button>
                  }
                </div>
              } @else {
                <!-- Write Korean Mode -->
                <div class="mt-5">
                  <app-hangul-write-input
                    #writeInput
                    [expected]="progress.preferredSpeechText(card.target)"
                    [acceptedVariants]="acceptedWriteVariants(card.target)"
                    placeholder="Write Korean word (dictionary or polite form)..."
                    [answered]="answered()"
                    [allowHint]="!card.blindRecall || currentWordProgress().isLeech"
                    [allowTypoTolerance]="true"
                    [showSlots]="!card.blindRecall"
                    [showLiveDiff]="!card.blindRecall"
                    (submitted)="onWriteSubmit($event)"
                  />
                </div>
              }

              <!-- Feedback + State Machine Transition + Copy-to-Continue Gate -->
              @if (answered()) {
                <div
                  class="mt-4 sm:mt-5 rounded-sm border p-4 animate-pop space-y-3"
                  [class]="
                    isCorrect()
                      ? 'border-emerald-400 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/20'
                      : 'border-red-400 dark:border-red-500/40 bg-red-50/70 dark:bg-red-950/20'
                  "
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="space-y-1 min-w-0">
                      <div class="flex flex-wrap items-center gap-2">
                        <span
                          class="text-xs font-mono font-bold uppercase tracking-wider"
                          [class]="isCorrect() ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-800 dark:text-red-300'"
                        >
                          @if (overriddenCorrect()) {
                            Overridden · Marked Correct
                          } @else if (isCorrect()) {
                            Correct
                          } @else {
                            Answer: {{ progress.preferredKorean(card.target) }}
                          }
                        </span>

                        @if (lastOutcome(); as out) {
                          <span class="text-[11px] font-mono px-2 py-0.5 rounded-xs border border-stone-300 dark:border-stone-600 bg-white/70 dark:bg-stone-900/60 text-stone-700 dark:text-stone-200">
                            {{ transitionSummary(out) }}
                          </span>
                        }
                      </div>

                      @if (typoWarning() && isCorrect()) {
                        <div class="text-xs font-semibold text-amber-800 dark:text-amber-300">
                          Close! Watch the spelling: <span class="hangul font-bold">{{ progress.preferredSpeechText(card.target) }}</span>
                        </div>
                      }

                      @if (lastOutcome()?.hesitant && isCorrect()) {
                        <div class="text-[11px] font-mono text-stone-500 dark:text-stone-400">
                          Slow recall — counted correct, SRS ease held steady.
                        </div>
                      }

                      @if (lastOutcome()?.newlyFlaggedLeech) {
                        <div class="text-xs font-semibold text-red-700 dark:text-red-300">
                          Flagged as Trouble Word (5+ lapses) — paused for this round and queued for Pick + hint next time.
                        </div>
                      }

                      @if (card.target.presentPolite && card.target.pastPolite) {
                        <div class="hangul text-xs text-stone-600 dark:text-stone-300">
                          {{ card.target.korean }} · {{ card.target.presentPolite }} · {{ card.target.pastPolite }}
                        </div>
                      }

                      @if (card.target.exampleKo) {
                        <p class="hangul text-base font-semibold text-stone-900 dark:text-stone-100 pt-1">
                          {{ card.target.exampleKo }}
                        </p>
                        <p class="text-xs text-stone-600 dark:text-stone-300">
                          {{ card.target.exampleEn }}
                        </p>
                      }
                    </div>

                    <app-audio-button
                      [text]="progress.preferredSpeechText(card.target)"
                      [sentenceText]="card.target.exampleKo"
                      [useAudioMode]="true"
                      size="sm"
                    />
                  </div>

                  <!-- Copy-to-Continue Requirement on Write Mistakes + Override Button -->
                  @if (needsCopyToContinue()) {
                    <div class="pt-2 border-t border-red-300/60 dark:border-red-500/30 space-y-2.5">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="text-xs font-semibold text-red-800 dark:text-red-200">
                          Copy the correct answer to continue (encoding practice — no points awarded):
                          <span class="hangul font-bold ml-1 px-1.5 py-0.5 rounded-xs bg-white/80 dark:bg-stone-900 text-stone-900 dark:text-stone-100">
                            {{ progress.preferredSpeechText(card.target) }}
                          </span>
                        </span>
                      </div>

                      <app-hangul-write-input
                        #copyInput
                        [expected]="progress.preferredSpeechText(card.target)"
                        [acceptedVariants]="acceptedWriteVariants(card.target)"
                        [placeholder]="'Type ' + progress.preferredSpeechText(card.target) + ' to continue...'"
                        submitLabel="Confirm Copy"
                        [answered]="false"
                        [allowHint]="false"
                        [allowTypoTolerance]="false"
                        [showSlots]="true"
                        [showLiveDiff]="true"
                        (submitted)="onCopySubmit($event)"
                      />

                      @if (copyError()) {
                        <div class="text-xs text-red-700 dark:text-red-300 font-medium">
                          Not quite an exact match yet — type <span class="hangul font-bold">{{ progress.preferredSpeechText(card.target) }}</span> carefully.
                        </div>
                      }

                      <div class="flex justify-end">
                        <button
                          type="button"
                          (click)="overrideWriteAsCorrect()"
                          class="px-3 py-1.5 rounded-sm border border-stone-400 dark:border-stone-500 text-xs font-mono font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-200/70 dark:hover:bg-stone-800 transition cursor-pointer"
                        >
                          Override: I was right
                        </button>
                      </div>
                    </div>
                  } @else {
                    <div class="pt-1 flex flex-wrap items-center justify-between gap-2">
                      @if (!isCorrect() && card.promptType === 'write' && !overriddenCorrect()) {
                        <button
                          type="button"
                          (click)="overrideWriteAsCorrect()"
                          class="px-3 py-1.5 rounded-sm border border-stone-400 dark:border-stone-500 text-xs font-mono font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-200/70 dark:hover:bg-stone-800 transition cursor-pointer"
                        >
                          Override: I was right
                        </button>
                      } @else {
                        <span></span>
                      }

                      <button
                        type="button"
                        (click)="nextCard()"
                        class="w-full sm:w-auto px-5 py-2.5 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition cursor-pointer"
                      >
                        {{ currentIndex() + 1 >= queue().length ? 'Finish Round (Enter)' : 'Continue (Enter)' }}
                      </button>
                    </div>
                  }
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
  private readonly copyInput = viewChild<HangulWriteInputComponent>('copyInput');

  protected readonly roundNumber = signal<number>(1);
  protected readonly queue = signal<LearnCard[]>([]);
  protected readonly batchTrackers = signal<BatchWordTracker[]>([]);
  protected readonly currentIndex = signal<number>(0);

  protected readonly selectedId = signal<string | null>(null);
  protected readonly writeResult = signal<boolean | null>(null);
  protected readonly typoWarning = signal<boolean>(false);
  protected readonly overriddenCorrect = signal<boolean>(false);
  protected readonly needsCopyToContinue = signal<boolean>(false);
  protected readonly copyError = signal<boolean>(false);
  protected readonly lastOutcome = signal<LearnAttemptOutcome | null>(null);

  protected readonly showHint = signal<boolean>(false);
  protected readonly showRoundComplete = signal<boolean>(false);
  protected readonly correctCount = signal<number>(0);
  protected readonly wrongCount = signal<number>(0);
  protected readonly totalAnswered = signal<number>(0);
  protected readonly streak = signal<number>(0);
  protected readonly bestStreak = signal<number>(0);
  protected readonly missedIds = signal<string[]>([]);
  protected readonly summaryData = signal<SessionSummaryData | null>(null);

  protected readonly currentCard = computed(() => this.queue()[this.currentIndex()] ?? null);
  protected readonly currentWordProgress = computed<WordProgress>(() => {
    const card = this.currentCard();
    return card
      ? this.progress.getWordProgress(card.target.id)
      : this.progress.getWordProgress('');
  });

  protected readonly answered = computed(
    () => this.selectedId() !== null || this.writeResult() !== null
  );

  protected readonly isCorrect = computed(() => {
    if (this.overriddenCorrect()) return true;
    const card = this.currentCard();
    if (!card) return false;
    if (card.promptType === 'write') return this.writeResult() === true;
    return this.selectedId() === card.target.id;
  });

  protected readonly roundAdvancedCount = computed(
    () => this.batchTrackers().filter((b) => b.advanced).length
  );

  private initialized = false;
  private cardShownAtMs = Date.now();
  private nextCardUid = 1;
  private sessionOnlyIds: string[] | undefined;
  private lastReinjectedUid: number | null = null;
  private lastResponseMs = 0;
  private previousBatchIds = new Set<string>();

  constructor() {
    effect(() => {
      const all = this.vocabData.entries();
      if (all.length > 0 && !this.initialized) {
        this.initialized = true;
        this.startNewSession();
      }
    });
  }

  ngOnDestroy(): void {
    this.speech.stop();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (this.summaryData()) return;

    if (this.showRoundComplete()) {
      if (event.key === 'Enter') {
        event.preventDefault();
        this.startNextMicroRound();
      }
      return;
    }

    const card = this.currentCard();
    if (!card) return;

    const isInputFocused = (event.target as HTMLElement | null)?.tagName === 'INPUT';

    if (card.promptType === 'pick' && event.key >= '1' && event.key <= '4' && !this.answered()) {
      const idx = Number(event.key) - 1;
      const opt = card.options[idx];
      if (opt) {
        event.preventDefault();
        this.selectOption(opt);
      }
    } else if (event.key === 'Enter' && this.answered() && !this.needsCopyToContinue()) {
      event.preventDefault();
      this.nextCard();
    } else if (!isInputFocused && event.key.toLowerCase() === 'r') {
      event.preventDefault();
      this.speakCardAudio(card, this.answered());
    } else if (
      !isInputFocused &&
      event.key.toLowerCase() === 'h' &&
      !this.answered() &&
      (!card.blindRecall || this.currentWordProgress().isLeech)
    ) {
      event.preventDefault();
      this.onHintClick();
    }
  }

  onHintClick(): void {
    const card = this.currentCard();
    if (!card || this.answered()) return;
    if (card.promptType === 'write' && (!card.blindRecall || this.currentWordProgress().isLeech)) {
      this.writeInput()?.revealNextChar();
      this.showHint.set(true);
      return;
    }
    this.showHint.update((v) => !v);
  }

  acceptedWriteVariants(entry: VocabEntry): string[] {
    const baseClean = (entry.baseKorean || entry.korean).replace(/\([^)]*\)/g, '').trim();
    return [entry.korean, entry.baseKorean, baseClean, entry.presentPolite, entry.pastPolite].filter(
      Boolean
    );
  }

  startNewSession(onlyIds?: string[]): void {
    this.sessionOnlyIds = onlyIds;
    this.roundNumber.set(1);
    this.correctCount.set(0);
    this.wrongCount.set(0);
    this.totalAnswered.set(0);
    this.streak.set(0);
    this.bestStreak.set(0);
    this.missedIds.set([]);
    this.summaryData.set(null);
    this.previousBatchIds.clear();
    this.startMicroRound();
  }

  startNextMicroRound(): void {
    this.roundNumber.update((r) => r + 1);
    this.startMicroRound();
  }

  finishSession(): void {
    this.showRoundComplete.set(false);
    this.summaryData.set({
      gameTitle: 'Learn Mode (Pick & Write)',
      totalQuestions: this.totalAnswered(),
      correctCount: this.correctCount(),
      wrongCount: this.wrongCount(),
      bestStreak: this.bestStreak(),
      missedIds: this.missedIds(),
    });
  }

  private startMicroRound(): void {
    const all = this.vocabData.entries();
    if (all.length === 0) return;

    const filter = this.progress.activeFilter();
    const basePool = this.sessionOnlyIds
      ? all.filter((e) => this.sessionOnlyIds!.includes(e.id))
      : this.progress.filterEntries(all);

    const pool = basePool.length > 0 ? basePool : all;
    const allowLeeches = filter.scope === 'leeches' || Boolean(this.sessionOnlyIds);

    // Pull 5-7 word active batch (prefer fresh rotation when pool > batch size)
    const batchSize = Math.min(MICRO_ROUND_BATCH_SIZE, pool.length);
    const exclude = pool.length > batchSize ? this.previousBatchIds : new Set<string>();
    const batch = selectMicroRoundBatch(
      pool,
      this.progress.progressMap(),
      (items) => this.nlp.shuffle(items),
      {
        batchSize,
        excludeIds: exclude,
        allowLeeches,
      }
    );

    this.previousBatchIds = new Set(batch.map((e) => e.id));

    const trackers: BatchWordTracker[] = batch.map((entry) => {
      const st = this.progress.getWordProgress(entry.id).masteryState;
      return {
        entry,
        initialState: st,
        currentState: st,
        advanced: false,
        pausedAsLeech: false,
      };
    });

    const cards: LearnCard[] = batch.map((entry) => this.buildCardForEntry(entry, all));

    this.batchTrackers.set(trackers);
    this.queue.set(cards);
    this.currentIndex.set(0);
    this.showRoundComplete.set(false);
    this.resetCardUiState(cards[0]);
  }

  private buildCardForEntry(target: VocabEntry, all: VocabEntry[]): LearnCard {
    const wp = this.progress.getWordProgress(target.id);
    const state = wp.masteryState;
    const promptType: PromptType = state === 0 ? 'pick' : 'write';
    const blindRecall = state >= 2;

    let options: VocabEntry[] = [];
    if (promptType === 'pick') {
      const distractors = this.nlp.pickSmartDistractors(
        target,
        all,
        3,
        (e) => e.english,
        wp.confusedWith
      );
      options = this.nlp.shuffle([target, ...distractors]);
    }

    return {
      uid: this.nextCardUid++,
      target,
      promptType,
      stateAtBuild: state,
      blindRecall,
      options,
    };
  }

  selectOption(option: VocabEntry): void {
    if (this.answered()) return;
    const card = this.currentCard();
    if (!card || card.promptType !== 'pick') return;

    this.selectedId.set(option.id);
    const correct = option.id === card.target.id;
    this.applyCardResult(card, correct, false, correct ? undefined : option.id);
  }

  onWriteSubmit(event: WriteSubmitEvent): void {
    if (this.answered()) return;
    const card = this.currentCard();
    if (!card || card.promptType !== 'write') return;

    this.writeResult.set(event.correct);
    this.typoWarning.set(Boolean(event.typoWarning));
    this.applyCardResult(card, event.correct, Boolean(event.typoWarning), undefined);

    if (!event.correct) {
      this.needsCopyToContinue.set(true);
      this.copyError.set(false);
      setTimeout(() => this.copyInput()?.focus(), 20);
    }
  }

  onCopySubmit(event: WriteSubmitEvent): void {
    if (!this.needsCopyToContinue()) return;
    if (event.correct) {
      // Strictly visual/motor encoding — awards NO mastery points!
      this.needsCopyToContinue.set(false);
      this.copyError.set(false);
    } else {
      this.copyError.set(true);
      this.copyInput()?.focus();
    }
  }

  overrideWriteAsCorrect(): void {
    const card = this.currentCard();
    const prevOutcome = this.lastOutcome();
    if (!card || !prevOutcome || card.promptType !== 'write' || this.overriddenCorrect()) return;

    // 1. Restore pre-attempt WordProgress snapshot and re-apply as Correct
    this.progress.restoreWordProgress(prevOutcome.previous);
    const fixedOutcome = this.progress.recordLearnAttempt({
      vocabId: card.target.id,
      promptType: 'write',
      correct: true,
      responseMs: this.lastResponseMs,
    });

    // 2. Remove dynamically re-injected card from queue if we added one
    if (this.lastReinjectedUid !== null) {
      const uidToRemove = this.lastReinjectedUid;
      this.queue.update((list) => list.filter((c) => c.uid !== uidToRemove));
      this.lastReinjectedUid = null;
    }

    // 3. Update local counters & batch tracker
    this.wrongCount.update((w) => Math.max(0, w - 1));
    this.correctCount.update((c) => c + 1);
    this.streak.update((s) => {
      const next = s + 1;
      if (next > this.bestStreak()) this.bestStreak.set(next);
      return next;
    });
    this.missedIds.update((ids) => ids.filter((id) => id !== card.target.id));

    this.batchTrackers.update((list) =>
      list.map((b) =>
        b.entry.id === card.target.id
          ? {
              ...b,
              currentState: fixedOutcome.next.masteryState,
              advanced: true,
              pausedAsLeech: false,
            }
          : b
      )
    );

    this.lastOutcome.set(fixedOutcome);
    this.overriddenCorrect.set(true);
    this.needsCopyToContinue.set(false);
    this.copyError.set(false);
  }

  nextCard(): void {
    if (this.needsCopyToContinue()) return;
    const nextIdx = this.currentIndex() + 1;
    if (nextIdx >= this.queue().length) {
      this.showRoundComplete.set(true);
      return;
    }
    this.currentIndex.set(nextIdx);
    this.resetCardUiState(this.queue()[nextIdx]);
  }

  private resetCardUiState(card: LearnCard | undefined): void {
    this.selectedId.set(null);
    this.writeResult.set(null);
    this.typoWarning.set(false);
    this.overriddenCorrect.set(false);
    this.needsCopyToContinue.set(false);
    this.copyError.set(false);
    this.lastOutcome.set(null);
    this.lastReinjectedUid = null;
    this.showHint.set(false);
    this.cardShownAtMs = Date.now();
    this.writeInput()?.reset(card?.promptType === 'write');

    if (card && this.progress.settings().autoPlayAudio && card.promptType === 'pick') {
      this.speakCardAudio(card, false);
    }
  }

  private applyCardResult(
    card: LearnCard,
    correct: boolean,
    wasTypoTolerance: boolean,
    confusedWithId?: string
  ): void {
    const responseMs = Math.max(0, Date.now() - this.cardShownAtMs);
    this.lastResponseMs = responseMs;
    this.lastReinjectedUid = null;

    const outcome = this.progress.recordLearnAttempt({
      vocabId: card.target.id,
      promptType: card.promptType,
      correct,
      responseMs,
      wasTypoTolerance,
      confusedWithId,
    });
    this.lastOutcome.set(outcome);
    this.totalAnswered.update((n) => n + 1);

    if (correct) {
      this.correctCount.update((c) => c + 1);
      this.streak.update((s) => {
        const next = s + 1;
        if (next > this.bestStreak()) this.bestStreak.set(next);
        return next;
      });

      // Mark this batch word as having advanced in this micro-round
      this.batchTrackers.update((list) =>
        list.map((b) =>
          b.entry.id === card.target.id
            ? { ...b, currentState: outcome.next.masteryState, advanced: true }
            : b
        )
      );
    } else {
      this.wrongCount.update((w) => w + 1);
      this.streak.set(0);
      this.missedIds.update((ids) => (ids.includes(card.target.id) ? ids : [...ids, card.target.id]));

      // Leech protection: stop endlessly looping trouble words in the same micro-round
      if (outcome.newlyFlaggedLeech || outcome.next.isLeech) {
        this.batchTrackers.update((list) =>
          list.map((b) =>
            b.entry.id === card.target.id
              ? { ...b, currentState: outcome.next.masteryState, pausedAsLeech: true }
              : b
          )
        );
      } else {
        // Dynamic re-injection at currentIndex + 2 or + 3 (using updated masteryState!)
        const reinjected = this.buildCardForEntry(card.target, this.vocabData.entries());
        this.lastReinjectedUid = reinjected.uid;
        const offset = Math.random() < 0.5 ? 2 : 3;
        this.queue.update((list) => {
          const insertPos = Math.min(list.length, this.currentIndex() + offset);
          return [...list.slice(0, insertPos), reinjected, ...list.slice(insertPos)];
        });
        this.batchTrackers.update((list) =>
          list.map((b) =>
            b.entry.id === card.target.id
              ? { ...b, currentState: outcome.next.masteryState }
              : b
          )
        );
      }
    }

    if (this.progress.settings().autoPlayAudio) {
      this.speakCardAudio(card, true);
    }
  }

  private speakCardAudio(card: LearnCard, includeSentence: boolean): void {
    const word = this.progress.preferredSpeechText(card.target);
    if (!includeSentence) {
      if (card.promptType === 'pick') {
        this.speech.speak(word);
      }
      return;
    }
    this.speech.speakByMode(word, card.target.exampleKo, this.progress.settings().audioReadMode);
  }

  stateShortName(state: MasteryState): string {
    if (state === 0) return 'Unseen';
    if (state === 1) return 'Familiar';
    if (state === 2) return 'Known';
    return 'Learned';
  }

  stateFullName(wp: WordProgress): string {
    return getMasteryStateLabel(wp);
  }

  transitionSummary(out: LearnAttemptOutcome): string {
    const from = getMasteryStateLabel(out.previous);
    const to = getMasteryStateLabel(out.next);
    if (out.next.masteryState === 3 && out.next.intervalDays > 0) {
      const tag = isFullyMastered(out.next) ? 'Fully Mastered' : to;
      return `${tag} · Next review in ${out.next.intervalDays}d`;
    }
    if (from === to) {
      return `${to} · Re-queued in 2–3 cards`;
    }
    return `${from} → ${to}`;
  }

  stateBadgeClass(wp: WordProgress): string {
    const base = 'text-[11px] font-mono font-semibold px-2 py-0.5 rounded-sm border ';
    if (wp.masteryState === 3) {
      if (isFullyMastered(wp)) {
        return (
          base +
          'border-emerald-500 bg-emerald-100 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
        );
      }
      return (
        base +
        'border-teal-500/60 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
      );
    }
    if (wp.masteryState === 2) {
      return (
        base +
        'border-sky-400 dark:border-sky-500/40 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300'
      );
    }
    if (wp.masteryState === 1) {
      return (
        base +
        'border-amber-400 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
      );
    }
    return base + 'border-[#d6d0c4] dark:border-[#343b46] text-stone-500 dark:text-stone-400';
  }

  optionCardClass(opt: VocabEntry, card: LearnCard): string {
    const base =
      'flex items-center gap-3 p-3 sm:p-4 min-h-[48px] rounded-sm border text-left transition cursor-pointer disabled:cursor-default ';
    if (!this.answered()) {
      return (
        base +
        'border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] hover:border-teal-700 dark:hover:border-teal-400 hover:bg-teal-50/40 dark:hover:bg-teal-950/20'
      );
    }
    if (opt.id === card.target.id) {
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

  optionBadgeClass(opt: VocabEntry, card: LearnCard): string {
    if (!this.answered()) {
      return 'border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-400';
    }
    if (opt.id === card.target.id) {
      return 'border-emerald-600 bg-emerald-600 text-white';
    }
    if (opt.id === this.selectedId()) {
      return 'border-red-600 bg-red-600 text-white';
    }
    return 'border-[#d6d0c4] dark:border-[#343b46] text-stone-400';
  }
}

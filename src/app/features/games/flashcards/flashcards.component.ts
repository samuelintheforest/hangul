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

@Component({
  selector: 'app-flashcards',
  standalone: true,
  imports: [StudyHeaderComponent, AudioButtonComponent, SessionSummaryComponent, HangulWriteInputComponent],
  template: `
    <div class="h-dvh max-h-dvh bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100 flex flex-col overflow-hidden">
      <app-study-header
        title="Classic Flashcards"
        [currentIndex]="currentIndex()"
        [total]="deck().length"
        [score]="knownCount()"
        [streak]="streak()"
      />

      <main class="flex-1 min-h-0 overflow-y-auto overscroll-contain max-w-2xl w-full mx-auto px-3 sm:px-4 py-3 sm:py-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col">
        @if (summaryData(); as summary) {
          <app-session-summary
            [summary]="summary"
            (playAgain)="startDeck()"
            (practiceMissed)="startDeck(summary.missedIds)"
          />
        } @else if (currentCard(); as card) {
          <div class="my-auto w-full flex flex-col gap-3 sm:gap-4">
            <!-- Deck Controls -->
            <div class="flex flex-wrap items-center justify-between gap-2">
              @if (!writePractice()) {
                <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5">
                  <button
                    type="button"
                    (click)="frontSide.set('kr'); isFlipped.set(false)"
                    [class]="
                      frontSide() === 'kr'
                        ? 'px-2.5 sm:px-3 py-1 rounded-xs text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white transition cursor-pointer'
                        : 'px-2.5 sm:px-3 py-1 rounded-xs text-xs font-semibold text-stone-500 dark:text-stone-400 transition cursor-pointer'
                    "
                  >
                    Korean Front
                  </button>
                  <button
                    type="button"
                    (click)="frontSide.set('en'); isFlipped.set(false)"
                    [class]="
                      frontSide() === 'en'
                        ? 'px-2.5 sm:px-3 py-1 rounded-xs text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white transition cursor-pointer'
                        : 'px-2.5 sm:px-3 py-1 rounded-xs text-xs font-semibold text-stone-500 dark:text-stone-400 transition cursor-pointer'
                    "
                  >
                    English Front
                  </button>
                </div>
              } @else {
                <span class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-300">
                  Write Korean to Flip
                </span>
              }

              <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5">
                <button
                  type="button"
                  (click)="setWritePractice(false)"
                  [class]="
                    !writePractice()
                      ? 'px-2.5 py-1 rounded-xs text-xs font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 transition cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-xs font-semibold text-stone-500 dark:text-stone-400 transition cursor-pointer'
                  "
                >
                  Flip Card
                </button>
                <button
                  type="button"
                  (click)="setWritePractice(true)"
                  [class]="
                    writePractice()
                      ? 'px-2.5 py-1 rounded-xs text-xs font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 transition cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-xs font-semibold text-stone-500 dark:text-stone-400 transition cursor-pointer'
                  "
                >
                  Write Mode
                </button>
              </div>
            </div>

            <!-- 3D Flip Card -->
            <div class="perspective-1000">
              <div
                (click)="onCardClick()"
                class="grid w-full transition-transform duration-300 preserve-3d select-none"
                [class.cursor-pointer]="!writePractice() || isFlipped()"
                [class.rotate-y-180]="isFlipped()"
              >
                <!-- Front Face -->
                <div class="[grid-area:1/1] backface-hidden rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6 min-h-[15rem] sm:min-h-[18rem] max-h-[54dvh] overflow-y-auto flex flex-col justify-between gap-3">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="text-[11px] font-mono font-medium px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-stone-700 dark:text-stone-300">
                        {{ card.category }} · {{ card.subcategory }}
                      </span>
                      <span [class]="statusBadgeClass(card.id)">
                        {{ statusLabel(card.id) }}
                      </span>
                    </div>
                    @if (!writePractice() && frontSide() === 'kr') {
                      <app-audio-button
                        [text]="progress.preferredSpeechText(card)"
                        [sentenceText]="card.exampleKo"
                        [useAudioMode]="true"
                        size="sm"
                      />
                    }
                  </div>

                  <div class="text-center space-y-3 my-auto">
                    @if (!writePractice() && frontSide() === 'kr') {
                      <div class="hangul text-3xl sm:text-5xl font-bold text-stone-900 dark:text-stone-100">
                        {{ progress.preferredKorean(card) }}
                      </div>
                      @if (progress.settings().showRomanization && card.romanization) {
                        <div class="text-sm font-mono text-stone-500 dark:text-stone-400">
                          [{{ card.romanization }}]
                        </div>
                      }
                    } @else {
                      <div class="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100">
                        {{ card.english }}
                      </div>
                    }

                    @if (writePractice() && !isFlipped()) {
                      <div class="text-left pt-2" (click)="$event.stopPropagation()">
                        <app-hangul-write-input
                          #writeInput
                          [expected]="progress.preferredSpeechText(card)"
                          [acceptedVariants]="acceptedWriteVariants(card)"
                          placeholder="Write Korean word to check & flip..."
                          [answered]="writeChecked()"
                          (submitted)="onWriteSubmit($event)"
                        />
                      </div>
                    }
                  </div>

                  <div class="text-center text-xs font-mono uppercase tracking-wider text-stone-400 dark:text-stone-500">
                    {{ writePractice() ? 'Submit Korean above or grade below' : 'Tap card to flip' }}
                  </div>
                </div>

                <!-- Back Face -->
                <div
                  class="[grid-area:1/1] backface-hidden rotate-y-180 rounded-md border border-teal-700/50 dark:border-teal-400/40 bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6 min-h-[15rem] sm:min-h-[18rem] max-h-[54dvh] overflow-y-auto flex flex-col justify-between gap-3"
                  [class.invisible]="hideBackContent()"
                >
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <span class="text-xs font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                        {{ card.category }}
                      </span>
                      @if (writePractice() && writeCorrect() !== null) {
                        <span
                          class="text-[11px] font-mono font-bold px-2 py-0.5 rounded-sm border"
                          [class]="
                            writeCorrect()
                              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                              : 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300'
                          "
                        >
                          {{ writeCorrect() ? 'Written Correct' : 'Check Answer' }}
                        </span>
                      }
                    </div>
                    <app-audio-button
                      [text]="progress.preferredSpeechText(card)"
                      [sentenceText]="card.exampleKo"
                      [useAudioMode]="true"
                      size="sm"
                    />
                  </div>

                  <div class="text-center space-y-2.5 my-auto">
                    @if (!writePractice() && frontSide() === 'kr') {
                      <div class="text-xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100">
                        {{ card.english }}
                      </div>
                    } @else {
                      <div class="hangul text-3xl sm:text-4xl font-bold text-stone-900 dark:text-stone-100">
                        {{ progress.preferredKorean(card) }}
                      </div>
                      @if (progress.settings().showRomanization && card.romanization) {
                        <div class="text-xs font-mono text-stone-500">[{{ card.romanization }}]</div>
                      }
                    }

                    @if (card.presentPolite && card.pastPolite) {
                      <div class="inline-flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-xs">
                        <span class="text-stone-500 dark:text-stone-400">Basic:</span>
                        <span class="hangul font-bold text-stone-800 dark:text-stone-200">{{ card.korean }}</span>
                        <span class="text-stone-300 dark:text-stone-600">|</span>
                        <span class="text-stone-500 dark:text-stone-400">Present:</span>
                        <span class="hangul font-bold text-teal-800 dark:text-teal-300">{{ card.presentPolite }}</span>
                        <span class="text-stone-300 dark:text-stone-600">|</span>
                        <span class="text-stone-500 dark:text-stone-400">Past:</span>
                        <span class="hangul font-bold text-teal-800 dark:text-teal-300">{{ card.pastPolite }}</span>
                      </div>
                    }

                    @if (card.exampleKo) {
                      <div class="pt-2.5 border-t border-[#e5dfd4] dark:border-[#2e343d] space-y-1">
                        <p class="hangul text-sm sm:text-base font-semibold text-stone-800 dark:text-stone-100">
                          {{ card.exampleKo }}
                        </p>
                        <p class="text-xs text-stone-500 dark:text-stone-400">
                          {{ card.exampleEn }}
                        </p>
                      </div>
                    }
                  </div>

                  <div class="text-center text-xs font-mono uppercase tracking-wider text-stone-400 dark:text-stone-500">
                    Grade yourself below
                  </div>
                </div>
              </div>
            </div>

            <!-- Grading Buttons -->
            <div class="grid grid-cols-2 gap-3">
              <button
                type="button"
                [disabled]="isAdvancing()"
                (click)="gradeCard(false)"
                class="flex items-center justify-center gap-2 min-h-[48px] py-3 px-4 rounded-sm border border-amber-400 dark:border-amber-500/40 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/50 font-semibold text-sm transition cursor-pointer disabled:opacity-60"
              >
                <span>←</span>
                <span>Still Learning</span>
              </button>

              <button
                type="button"
                [disabled]="isAdvancing()"
                (click)="gradeCard(true)"
                class="flex items-center justify-center gap-2 min-h-[48px] py-3 px-4 rounded-sm border border-emerald-500/50 dark:border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 font-semibold text-sm transition cursor-pointer disabled:opacity-60"
              >
                <span>Know It</span>
                <span>→</span>
              </button>
            </div>
          </div>
        }
      </main>
    </div>
  `,
})
export class FlashcardsComponent implements OnDestroy {
  private readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
  private readonly nlp = inject(KoreanNlpService);
  private readonly speech = inject(SpeechService);

  private readonly writeInput = viewChild<HangulWriteInputComponent>('writeInput');

  protected readonly frontSide = signal<'kr' | 'en'>('kr');
  protected readonly writePractice = signal<boolean>(false);
  protected readonly writeChecked = signal<boolean>(false);
  protected readonly writeCorrect = signal<boolean | null>(null);

  protected readonly deck = signal<VocabEntry[]>([]);
  protected readonly currentIndex = signal<number>(0);
  protected readonly isFlipped = signal<boolean>(false);
  protected readonly isAdvancing = signal<boolean>(false);
  protected readonly hideBackContent = signal<boolean>(false);

  protected readonly knownCount = signal<number>(0);
  protected readonly learningCount = signal<number>(0);
  protected readonly streak = signal<number>(0);
  protected readonly bestStreak = signal<number>(0);
  protected readonly missedIds = signal<string[]>([]);
  protected readonly summaryData = signal<SessionSummaryData | null>(null);

  protected readonly currentCard = computed(() => this.deck()[this.currentIndex()] ?? null);

  private initialized = false;
  private swapTimer: ReturnType<typeof setTimeout> | null = null;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const all = this.vocabData.entries();
      if (all.length > 0 && !this.initialized) {
        this.initialized = true;
        this.startDeck();
      }
    });
  }

  ngOnDestroy(): void {
    this.clearTimers();
    this.speech.stop();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (this.summaryData()) return;
    const card = this.currentCard();
    if (!card) return;

    const isInputFocused = (event.target as HTMLElement | null)?.tagName === 'INPUT';
    if (isInputFocused) return;

    if (event.code === 'Space') {
      event.preventDefault();
      this.toggleFlip();
    } else if (event.key === 'Enter' && this.writePractice() && this.writeChecked() && this.isFlipped()) {
      event.preventDefault();
      this.gradeCard(this.writeCorrect() === true);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.gradeCard(false);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.gradeCard(true);
    } else if (event.key.toLowerCase() === 'r') {
      event.preventDefault();
      this.speakCardAudio(card);
    } else if (event.key.toLowerCase() === 'h' && this.writePractice() && !this.isFlipped()) {
      event.preventDefault();
      this.writeInput()?.revealNextChar();
    }
  }

  setWritePractice(enabled: boolean): void {
    if (enabled === this.writePractice()) return;
    this.writePractice.set(enabled);
    this.writeChecked.set(false);
    this.writeCorrect.set(null);
    this.isFlipped.set(false);
    this.writeInput()?.reset(enabled);
  }

  acceptedWriteVariants(card: VocabEntry): string[] {
    return [card.korean, card.baseKorean, card.presentPolite, card.pastPolite].filter(Boolean);
  }

  onCardClick(): void {
    if (this.writePractice() && !this.isFlipped()) return;
    this.toggleFlip();
  }

  onWriteSubmit(event: WriteSubmitEvent): void {
    const card = this.currentCard();
    if (!card || this.isAdvancing()) return;
    this.writeChecked.set(true);
    this.writeCorrect.set(event.correct);
    this.hideBackContent.set(false);
    this.isFlipped.set(true);
    if (this.progress.settings().autoPlayAudio) {
      this.speakCardAudio(card);
    }
  }

  startDeck(onlyIds?: string[]): void {
    this.clearTimers();
    const all = this.vocabData.entries();
    if (all.length === 0) return;

    const filtered = onlyIds
      ? all.filter((e) => onlyIds.includes(e.id))
      : this.progress.filterEntries(all);

    const pool = filtered.length > 0 ? filtered : all;
    const chosen = onlyIds
      ? this.nlp.shuffle(pool)
      : this.progress.selectCardsForSession(pool, (items) => this.nlp.shuffle(items));

    this.deck.set(chosen);
    this.currentIndex.set(0);
    this.isFlipped.set(false);
    this.isAdvancing.set(false);
    this.hideBackContent.set(false);
    this.writeChecked.set(false);
    this.writeCorrect.set(null);
    this.knownCount.set(0);
    this.learningCount.set(0);
    this.streak.set(0);
    this.bestStreak.set(0);
    this.missedIds.set([]);
    this.summaryData.set(null);
    this.writeInput()?.reset();

    if (
      this.progress.settings().autoPlayAudio &&
      chosen[0] &&
      !this.writePractice() &&
      this.frontSide() === 'kr'
    ) {
      this.speakCardAudio(chosen[0]);
    }
  }

  toggleFlip(): void {
    if (this.isAdvancing()) return;
    this.hideBackContent.set(false);
    this.isFlipped.update((f) => {
      const next = !f;
      const card = this.currentCard();
      if (next && card && this.progress.settings().autoPlayAudio) {
        this.speakCardAudio(card);
      }
      return next;
    });
  }

  gradeCard(known: boolean): void {
    if (this.isAdvancing()) return;
    const card = this.currentCard();
    if (!card) return;

    // Practice-only mode: does not alter mastery or SRS progression

    if (known) {
      this.knownCount.update((c) => c + 1);
      this.streak.update((s) => {
        const next = s + 1;
        if (next > this.bestStreak()) this.bestStreak.set(next);
        return next;
      });
    } else {
      this.learningCount.update((c) => c + 1);
      this.streak.set(0);
      this.missedIds.update((ids) => (ids.includes(card.id) ? ids : [...ids, card.id]));
    }

    const nextIdx = this.currentIndex() + 1;
    if (nextIdx >= this.deck().length) {
      this.summaryData.set({
        gameTitle: 'Classic Flashcards',
        totalQuestions: this.deck().length,
        correctCount: this.knownCount(),
        wrongCount: this.learningCount(),
        bestStreak: this.bestStreak(),
        missedIds: this.missedIds(),
      });
      return;
    }

    const nextCard = this.deck()[nextIdx];

    if (!this.isFlipped()) {
      this.currentIndex.set(nextIdx);
      this.writeChecked.set(false);
      this.writeCorrect.set(null);
      this.writeInput()?.reset();
      if (
        this.progress.settings().autoPlayAudio &&
        nextCard &&
        !this.writePractice() &&
        this.frontSide() === 'kr'
      ) {
        this.speakCardAudio(nextCard);
      }
      return;
    }

    this.clearTimers();
    this.isAdvancing.set(true);
    this.isFlipped.set(false);

    this.swapTimer = setTimeout(() => {
      this.hideBackContent.set(true);
      this.currentIndex.set(nextIdx);
      this.writeChecked.set(false);
      this.writeCorrect.set(null);
      this.writeInput()?.reset();
    }, 150);

    this.settleTimer = setTimeout(() => {
      this.hideBackContent.set(false);
      this.isAdvancing.set(false);
      if (this.writePractice()) {
        this.writeInput()?.focus();
      }
      if (
        this.progress.settings().autoPlayAudio &&
        nextCard &&
        !this.writePractice() &&
        this.frontSide() === 'kr'
      ) {
        this.speakCardAudio(nextCard);
      }
    }, 310);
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

  private clearTimers(): void {
    if (this.swapTimer !== null) {
      clearTimeout(this.swapTimer);
      this.swapTimer = null;
    }
    if (this.settleTimer !== null) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
  }

  private speakCardAudio(card: VocabEntry): void {
    this.speech.speakByMode(
      this.progress.preferredSpeechText(card),
      card.exampleKo,
      this.progress.settings().audioReadMode
    );
  }
}

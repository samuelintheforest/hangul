import { Component, HostListener, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { SessionSummaryData } from '../../../core/models/game.model';
import { VocabEntry } from '../../../core/models/vocab.model';
import { KoreanNlpService } from '../../../core/services/korean-nlp.service';
import { ProgressService } from '../../../core/services/progress.service';
import { SpeechService } from '../../../core/services/speech.service';
import { VocabDataService } from '../../../core/services/vocab-data.service';
import { AudioButtonComponent } from '../../../shared/components/audio-button.component';
import { SessionSummaryComponent } from '../../../shared/components/session-summary.component';
import { StudyHeaderComponent } from '../../../shared/components/study-header.component';

const DECK_SIZE = 20;

@Component({
  selector: 'app-flashcards',
  standalone: true,
  imports: [StudyHeaderComponent, AudioButtonComponent, SessionSummaryComponent],
  template: `
    <div class="h-dvh max-h-dvh bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden">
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
            <div class="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 p-1">
              <button
                type="button"
                (click)="frontSide.set('kr'); isFlipped.set(false)"
                [class]="
                  frontSide() === 'kr'
                    ? 'px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-600 text-white transition cursor-pointer'
                    : 'px-3 py-1 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 transition cursor-pointer'
                "
              >
                Korean Front
              </button>
              <button
                type="button"
                (click)="frontSide.set('en'); isFlipped.set(false)"
                [class]="
                  frontSide() === 'en'
                    ? 'px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-600 text-white transition cursor-pointer'
                    : 'px-3 py-1 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 transition cursor-pointer'
                "
              >
                English Front
              </button>
            </div>

            <span class="hidden sm:inline text-xs text-slate-400 dark:text-slate-500">
              Space flip · ← Still Learning · → Know It · R audio
            </span>
          </div>

          <!-- 3D Flip Card (grid-stacked so height matches viewport without clipping) -->
          <div class="perspective-1000">
            <div
              (click)="toggleFlip()"
              class="grid w-full transition-transform duration-300 preserve-3d cursor-pointer select-none"
              [class.rotate-y-180]="isFlipped()"
            >
              <!-- Front Face -->
              <div class="[grid-area:1/1] backface-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/95 p-4 sm:p-7 min-h-[15rem] sm:min-h-[19rem] max-h-[54dvh] overflow-y-auto shadow-sm flex flex-col justify-between gap-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300">
                    {{ card.category }} · {{ card.subcategory }}
                  </span>
                  @if (frontSide() === 'kr') {
                    <app-audio-button
                      [text]="card.baseKorean || card.korean"
                      [sentenceText]="card.exampleKo"
                      [useAudioMode]="true"
                      size="sm"
                    />
                  }
                </div>

                <div class="text-center space-y-2 my-auto">
                  @if (frontSide() === 'kr') {
                    <div class="hangul text-3xl sm:text-5xl font-bold text-slate-900 dark:text-white">
                      {{ card.korean }}
                    </div>
                    @if (progress.settings().showRomanization && card.romanization) {
                      <div class="text-sm font-mono text-slate-400 dark:text-slate-500">
                        [{{ card.romanization }}]
                      </div>
                    }
                  } @else {
                    <div class="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                      {{ card.english }}
                    </div>
                  }
                </div>

                <div class="text-center text-xs text-slate-400 dark:text-slate-500">
                  Tap card to flip
                </div>
              </div>

              <!-- Back Face -->
              <div
                class="[grid-area:1/1] backface-hidden rotate-y-180 rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-slate-800/95 p-4 sm:p-7 min-h-[15rem] sm:min-h-[19rem] max-h-[54dvh] overflow-y-auto shadow-sm flex flex-col justify-between gap-3"
                [class.invisible]="hideBackContent()"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    {{ card.category }}
                  </span>
                  <app-audio-button
                    [text]="card.baseKorean || card.korean"
                    [sentenceText]="card.exampleKo"
                    [useAudioMode]="true"
                    size="sm"
                  />
                </div>

                <div class="text-center space-y-2.5 my-auto">
                  @if (frontSide() === 'kr') {
                    <div class="text-xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                      {{ card.english }}
                    </div>
                  } @else {
                    <div class="hangul text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
                      {{ card.korean }}
                    </div>
                    @if (progress.settings().showRomanization && card.romanization) {
                      <div class="text-xs font-mono text-slate-400">[{{ card.romanization }}]</div>
                    }
                  }

                  <!-- Optional Conjugation Preview for Verbs / Adjectives -->
                  @if (card.presentPolite && card.pastPolite) {
                    <div class="inline-flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-xs">
                      <span class="text-slate-500 dark:text-slate-400">Present:</span>
                      <span class="hangul font-bold text-indigo-700 dark:text-indigo-300">{{ card.presentPolite }}</span>
                      <span class="text-slate-300 dark:text-slate-600">·</span>
                      <span class="text-slate-500 dark:text-slate-400">Past:</span>
                      <span class="hangul font-bold text-indigo-700 dark:text-indigo-300">{{ card.pastPolite }}</span>
                    </div>
                  }

                  @if (card.exampleKo) {
                    <div class="pt-2.5 border-t border-slate-100 dark:border-slate-700/70 space-y-1">
                      <p class="hangul text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100">
                        {{ card.exampleKo }}
                      </p>
                      <p class="text-xs text-slate-500 dark:text-slate-400">
                        {{ card.exampleEn }}
                      </p>
                    </div>
                  }
                </div>

                <div class="text-center text-xs text-slate-400 dark:text-slate-500">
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
              class="flex items-center justify-center gap-2 min-h-[48px] py-3 px-4 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20 font-semibold text-sm transition cursor-pointer disabled:opacity-60"
            >
              <span>←</span>
              <span>Still Learning</span>
            </button>

            <button
              type="button"
              [disabled]="isAdvancing()"
              (click)="gradeCard(true)"
              class="flex items-center justify-center gap-2 min-h-[48px] py-3 px-4 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 font-semibold text-sm transition cursor-pointer disabled:opacity-60"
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

  protected readonly frontSide = signal<'kr' | 'en'>('kr');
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
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (this.summaryData()) return;
    const card = this.currentCard();
    if (!card) return;

    if (event.code === 'Space') {
      event.preventDefault();
      this.toggleFlip();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.gradeCard(false);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.gradeCard(true);
    } else if (event.key.toLowerCase() === 'r') {
      event.preventDefault();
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
    const chosen = this.nlp.shuffle(pool).slice(0, DECK_SIZE);

    this.deck.set(chosen);
    this.currentIndex.set(0);
    this.isFlipped.set(false);
    this.isAdvancing.set(false);
    this.hideBackContent.set(false);
    this.knownCount.set(0);
    this.learningCount.set(0);
    this.streak.set(0);
    this.bestStreak.set(0);
    this.missedIds.set([]);
    this.summaryData.set(null);

    if (this.progress.settings().autoPlayAudio && chosen[0] && this.frontSide() === 'kr') {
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

    this.progress.recordResult(card.id, known);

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
      if (this.progress.settings().autoPlayAudio && nextCard && this.frontSide() === 'kr') {
        this.speakCardAudio(nextCard);
      }
      return;
    }

    // Flip the current card back first, then swap to the next card at the 90deg midpoint
    // so the next card's answer is never visible during the flip animation.
    this.clearTimers();
    this.isAdvancing.set(true);
    this.isFlipped.set(false);

    this.swapTimer = setTimeout(() => {
      this.hideBackContent.set(true);
      this.currentIndex.set(nextIdx);
    }, 150);

    this.settleTimer = setTimeout(() => {
      this.hideBackContent.set(false);
      this.isAdvancing.set(false);
      if (this.progress.settings().autoPlayAudio && nextCard && this.frontSide() === 'kr') {
        this.speakCardAudio(nextCard);
      }
    }, 310);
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
      card.baseKorean || card.korean,
      card.exampleKo,
      this.progress.settings().audioReadMode
    );
  }
}

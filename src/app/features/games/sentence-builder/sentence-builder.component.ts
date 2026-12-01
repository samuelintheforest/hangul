import { Component, HostListener, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { SessionSummaryData } from '../../../core/models/game.model';
import { MorphemeResolution, VocabEntry } from '../../../core/models/vocab.model';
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
import { TooltipAnchor, WordTooltipComponent } from '../../../shared/components/word-tooltip.component';

interface SentenceTile {
  uid: number;
  text: string;
}

interface SentenceQuestion {
  entry: VocabEntry;
  expectedTokens: string[];
  trailingPunctuation: string;
  initialBank: SentenceTile[];
}

@Component({
  selector: 'app-sentence-builder',
  standalone: true,
  imports: [
    StudyHeaderComponent,
    AudioButtonComponent,
    SessionSummaryComponent,
    WordTooltipComponent,
    HangulWriteInputComponent,
  ],
  template: `
    <div class="h-dvh max-h-dvh bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100 flex flex-col overflow-hidden">
      <app-study-header
        title="Sentence Organizer"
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
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  (click)="toggleMeaningHelp()"
                  [class]="
                    progress.settings().sentenceMeaningHelp
                      ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-teal-700 dark:border-teal-400 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 font-semibold transition cursor-pointer'
                      : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-400 font-semibold transition cursor-pointer'
                  "
                >
                  <span
                    class="w-2 h-2"
                    [class]="progress.settings().sentenceMeaningHelp ? 'bg-teal-700 dark:bg-teal-400' : 'bg-stone-400'"
                  ></span>
                  Meaning Help: {{ progress.settings().sentenceMeaningHelp ? 'On' : 'Off' }}
                </button>
              </div>

              <!-- Tile Bank vs Write Sentence Mode -->
              <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5">
                <button
                  type="button"
                  (click)="setInputMode('tiles')"
                  [class]="
                    inputMode() === 'tiles'
                      ? 'px-2.5 py-1 rounded-xs text-xs font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 transition cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-xs font-semibold text-stone-500 dark:text-stone-400 transition cursor-pointer'
                  "
                >
                  Tile Bank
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
                  Write Sentence
                </button>
              </div>
            </div>

            <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6 space-y-4 sm:space-y-5">
              <!-- Prompt Header -->
              <div class="flex items-start justify-between gap-3">
                <div class="space-y-1.5">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-[11px] font-mono font-medium px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-stone-700 dark:text-stone-300">
                      {{ q.entry.category }} · {{ q.entry.subcategory }}
                    </span>
                    <span [class]="statusBadgeClass(q.entry.id)">
                      {{ statusLabel(q.entry.id) }}
                    </span>
                  </div>
                  <h2 class="text-lg sm:text-2xl font-bold text-stone-900 dark:text-stone-100 leading-snug">
                    {{ q.entry.exampleEn }}
                  </h2>
                  @if (inputMode() === 'write' && progress.settings().sentenceMeaningHelp) {
                    <p class="text-xs text-stone-500 dark:text-stone-400">
                      Key word: <span class="hangul font-semibold text-teal-800 dark:text-teal-300">{{ progress.preferredKorean(q.entry) }}</span>
                      ({{ q.entry.english }})
                    </p>
                  }
                </div>

                <app-audio-button
                  [text]="progress.preferredSpeechText(q.entry)"
                  [sentenceText]="q.entry.exampleKo"
                  [useAudioMode]="true"
                  size="sm"
                />
              </div>

              @if (inputMode() === 'tiles') {
                <!-- Answer Construction Zone -->
                <div
                  class="min-h-16 sm:min-h-20 rounded-sm border-2 border-dashed p-3 sm:p-4 flex flex-wrap items-center gap-2 transition"
                  [class]="answerZoneClass()"
                >
                  @if (placedTiles().length === 0) {
                    <span class="text-sm text-stone-400 dark:text-stone-500 select-none">
                      Tap Korean word tiles below to assemble the sentence...
                    </span>
                  } @else {
                    @for (tile of placedTiles(); track tile.uid) {
                      <div class="relative inline-flex items-center">
                        <button
                          type="button"
                          [disabled]="checked()"
                          (click)="removeTile(tile)"
                          (mouseenter)="onHoverTile(tile.text, $event)"
                          (mouseleave)="clearTooltip()"
                          class="hangul px-3 py-1.5 rounded-sm border border-teal-700/40 dark:border-teal-400/50 bg-teal-50 dark:bg-teal-950/50 text-teal-950 dark:text-teal-100 font-semibold text-base hover:bg-teal-100 dark:hover:bg-teal-900/50 transition cursor-pointer disabled:cursor-default"
                        >
                          {{ tile.text }}
                        </button>
                      </div>
                    }
                    @if (q.trailingPunctuation) {
                      <span class="hangul text-lg font-bold text-stone-400 dark:text-stone-500 pl-0.5">
                        {{ q.trailingPunctuation }}
                      </span>
                    }
                  }
                </div>

                <!-- Shuffled Word Bank -->
                <div class="space-y-2">
                  <div class="text-[11px] font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    {{
                      progress.settings().sentenceMeaningHelp
                        ? 'Word Bank (hover or tap ? for meaning)'
                        : 'Word Bank (meaning help off)'
                    }}
                  </div>
                  <div class="flex flex-wrap gap-2 min-h-14">
                    @for (tile of bankTiles(); track tile.uid) {
                      <div class="inline-flex items-center rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] hover:border-teal-700 dark:hover:border-teal-400 transition">
                        <button
                          type="button"
                          [disabled]="checked()"
                          (click)="placeTile(tile)"
                          (mouseenter)="onHoverTile(tile.text, $event)"
                          (mouseleave)="clearTooltip()"
                          class="hangul px-3 py-2 text-base font-semibold text-stone-800 dark:text-stone-100 cursor-pointer disabled:opacity-50 disabled:cursor-default"
                        >
                          {{ tile.text }}
                        </button>
                        @if (progress.settings().sentenceMeaningHelp) {
                          <button
                            type="button"
                            (click)="onTapInfo(tile.text, $event)"
                            class="pr-2.5 pl-1 py-2 text-[11px] font-mono font-bold text-stone-400 hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
                            title="Inspect word & particle"
                            aria-label="Inspect Korean word"
                          >
                            ?
                          </button>
                        }
                      </div>
                    }
                  </div>
                </div>

                <!-- Tile Action Controls -->
                @if (!checked()) {
                  <div class="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#e5dfd4] dark:border-[#2e343d]">
                    <div class="flex items-center gap-2">
                      <button
                        type="button"
                        (click)="clearPlaced()"
                        [disabled]="placedTiles().length === 0"
                        class="px-3 py-2 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-[#ebe6dc] dark:hover:bg-[#252a32] disabled:opacity-40 transition cursor-pointer"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        (click)="placeHintTile()"
                        [disabled]="bankTiles().length === 0"
                        class="px-3 py-2 rounded-sm border border-amber-400 dark:border-amber-500/40 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-40 transition cursor-pointer"
                      >
                        Hint Tile (H)
                      </button>
                    </div>

                    <button
                      type="button"
                      (click)="checkTileAnswer()"
                      [disabled]="bankTiles().length > 0"
                      class="px-5 py-2 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold disabled:opacity-40 transition cursor-pointer"
                    >
                      Check (Enter)
                    </button>
                  </div>
                }
              } @else {
                <!-- Write Sentence Mode -->
                <app-hangul-write-input
                  #writeInput
                  [expected]="q.expectedTokens.join(' ')"
                  [acceptedVariants]="[q.entry.exampleKo]"
                  placeholder="Write the full Korean sentence..."
                  [answered]="checked()"
                  (submitted)="onWriteSubmit($event)"
                />
              }

              @if (checked()) {
                <!-- Result Banner -->
                <div
                  class="rounded-sm border p-4 animate-pop"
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
                        {{ isCorrect() ? 'Perfect Sentence' : 'Correct Sentence:' }}
                      </div>
                      <p class="hangul text-lg font-bold text-stone-900 dark:text-stone-100">
                        {{ q.entry.exampleKo }}
                      </p>
                      <p class="text-xs text-stone-600 dark:text-stone-300">
                        Focus word: <span class="hangul font-semibold">{{ progress.preferredKorean(q.entry) }}</span> — {{ q.entry.english }}
                      </p>
                    </div>
                    <app-audio-button
                      [text]="progress.preferredSpeechText(q.entry)"
                      [sentenceText]="q.entry.exampleKo"
                      [useAudioMode]="true"
                      size="sm"
                    />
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
        }
      </main>

      <!-- Floating Morpheme Tooltip -->
      <app-word-tooltip
        [resolution]="tooltipResolution()"
        [anchor]="tooltipAnchor()"
        [showRomanization]="progress.settings().showRomanization"
      />
    </div>
  `,
})
export class SentenceBuilderComponent implements OnDestroy {
  private readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
  private readonly nlp = inject(KoreanNlpService);
  private readonly speech = inject(SpeechService);

  private readonly writeInput = viewChild<HangulWriteInputComponent>('writeInput');

  protected readonly inputMode = signal<'tiles' | 'write'>('tiles');
  protected readonly questions = signal<SentenceQuestion[]>([]);
  protected readonly currentIndex = signal<number>(0);
  protected readonly placedTiles = signal<SentenceTile[]>([]);
  protected readonly bankTiles = signal<SentenceTile[]>([]);
  protected readonly checked = signal<boolean>(false);
  protected readonly isCorrect = signal<boolean>(false);
  protected readonly usedHoverHelp = signal<boolean>(false);

  protected readonly correctCount = signal<number>(0);
  protected readonly wrongCount = signal<number>(0);
  protected readonly streak = signal<number>(0);
  protected readonly bestStreak = signal<number>(0);
  protected readonly missedIds = signal<string[]>([]);
  protected readonly summaryData = signal<SessionSummaryData | null>(null);

  protected readonly tooltipResolution = signal<MorphemeResolution | null>(null);
  protected readonly tooltipAnchor = signal<TooltipAnchor | null>(null);

  protected readonly currentQuestion = computed(() => this.questions()[this.currentIndex()] ?? null);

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

    if (event.key === 'Enter' && this.checked()) {
      event.preventDefault();
      this.nextQuestion();
    } else if (
      event.key === 'Enter' &&
      this.inputMode() === 'tiles' &&
      !this.checked() &&
      this.bankTiles().length === 0
    ) {
      event.preventDefault();
      this.checkTileAnswer();
    } else if (!isInputFocused && event.key.toLowerCase() === 'r') {
      event.preventDefault();
      this.speech.speakByMode(
        this.progress.preferredSpeechText(q.entry),
        q.entry.exampleKo,
        this.progress.settings().audioReadMode
      );
    } else if (!isInputFocused && event.key.toLowerCase() === 'h' && !this.checked()) {
      event.preventDefault();
      if (this.inputMode() === 'tiles') {
        this.placeHintTile();
      } else {
        this.writeInput()?.revealNextChar();
      }
    }
  }

  setInputMode(mode: 'tiles' | 'write'): void {
    if (mode === this.inputMode()) return;
    const wasChecked = this.checked();
    this.inputMode.set(mode);
    this.clearTooltip();
    if (wasChecked) {
      this.nextQuestion();
      return;
    }
    this.writeInput()?.reset(mode === 'write');
  }

  startRound(onlyIds?: string[]): void {
    const all = this.vocabData.entries().filter((e) => e.exampleKo && e.exampleEn);
    if (all.length === 0) return;

    const filtered = onlyIds
      ? all.filter((e) => onlyIds.includes(e.id))
      : this.progress.filterEntries(all);

    const pool = (filtered.length > 0 ? filtered : all).filter(
      (e) => e.exampleKo.trim().split(/\s+/).length >= 2
    );

    const chosen = onlyIds
      ? this.nlp.shuffle(pool)
      : this.progress.selectCardsForSession(pool, (items) => this.nlp.shuffle(items));
    let uidCounter = 1;

    const built: SentenceQuestion[] = chosen.map((entry) => {
      const raw = entry.exampleKo.trim();
      const punctMatch = raw.match(/([.?!]+)$/);
      const trailingPunctuation = punctMatch ? punctMatch[1] : '';
      const body = trailingPunctuation ? raw.slice(0, -trailingPunctuation.length).trim() : raw;
      const expectedTokens = body.split(/\s+/).filter(Boolean);

      const tiles: SentenceTile[] = expectedTokens.map((text) => ({
        uid: uidCounter++,
        text,
      }));

      let shuffled = this.nlp.shuffle(tiles);
      if (
        shuffled.length > 1 &&
        shuffled.every((t, i) => t.text === expectedTokens[i])
      ) {
        shuffled = [...shuffled.slice(1), shuffled[0]];
      }

      return {
        entry,
        expectedTokens,
        trailingPunctuation,
        initialBank: shuffled,
      };
    });

    this.questions.set(built);
    this.currentIndex.set(0);
    this.correctCount.set(0);
    this.wrongCount.set(0);
    this.streak.set(0);
    this.bestStreak.set(0);
    this.missedIds.set([]);
    this.summaryData.set(null);
    this.loadQuestionTiles(built[0]);
  }

  placeTile(tile: SentenceTile): void {
    if (this.checked()) return;
    this.clearTooltip();
    this.bankTiles.update((list) => list.filter((t) => t.uid !== tile.uid));
    this.placedTiles.update((list) => [...list, tile]);
  }

  removeTile(tile: SentenceTile): void {
    if (this.checked()) return;
    this.clearTooltip();
    this.placedTiles.update((list) => list.filter((t) => t.uid !== tile.uid));
    this.bankTiles.update((list) => [...list, tile]);
  }

  clearPlaced(): void {
    if (this.checked()) return;
    this.clearTooltip();
    const placed = this.placedTiles();
    if (placed.length === 0) return;
    this.bankTiles.update((list) => [...list, ...placed]);
    this.placedTiles.set([]);
  }

  placeHintTile(): void {
    if (this.checked()) return;
    const q = this.currentQuestion();
    if (!q) return;

    const placed = this.placedTiles();
    const mismatchIdx = placed.findIndex((t, i) => t.text !== q.expectedTokens[i]);
    if (mismatchIdx !== -1) {
      const keep = placed.slice(0, mismatchIdx);
      const returned = placed.slice(mismatchIdx);
      this.placedTiles.set(keep);
      this.bankTiles.update((b) => [...b, ...returned]);
    }

    const nextIdx = this.placedTiles().length;
    const neededText = q.expectedTokens[nextIdx];
    if (!neededText) return;

    const match = this.bankTiles().find((t) => t.text === neededText);
    if (match) {
      this.placeTile(match);
    }
  }

  checkTileAnswer(): void {
    const q = this.currentQuestion();
    if (!q || this.checked() || this.bankTiles().length > 0) return;

    const attempt = this.placedTiles().map((t) => t.text).join(' ');
    const expected = q.expectedTokens.join(' ');
    this.recordOutcome(q, attempt === expected);
  }

  onWriteSubmit(event: WriteSubmitEvent): void {
    const q = this.currentQuestion();
    if (!q || this.checked()) return;
    this.recordOutcome(q, event.correct);
  }

  nextQuestion(): void {
    const nextIdx = this.currentIndex() + 1;
    if (nextIdx >= this.questions().length) {
      this.summaryData.set({
        gameTitle: 'Sentence Organizer',
        totalQuestions: this.questions().length,
        correctCount: this.correctCount(),
        wrongCount: this.wrongCount(),
        bestStreak: this.bestStreak(),
        missedIds: this.missedIds(),
      });
      return;
    }

    this.currentIndex.set(nextIdx);
    this.loadQuestionTiles(this.questions()[nextIdx]);
  }

  toggleMeaningHelp(): void {
    this.progress.toggleSentenceMeaningHelp();
    if (!this.progress.settings().sentenceMeaningHelp) {
      this.clearTooltip();
    }
  }

  onHoverTile(token: string, event: MouseEvent): void {
    if (!this.progress.settings().sentenceMeaningHelp) return;
    const target = event.currentTarget as HTMLElement | null;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    this.showTooltipFor(token, rect);
  }

  onTapInfo(token: string, event: MouseEvent): void {
    event.stopPropagation();
    if (!this.progress.settings().sentenceMeaningHelp) return;
    const target = (event.currentTarget as HTMLElement | null)?.parentElement;
    if (!target) return;
    const rect = target.getBoundingClientRect();

    if (this.tooltipResolution()?.surface === token) {
      this.clearTooltip();
      return;
    }
    this.showTooltipFor(token, rect);
  }

  clearTooltip(): void {
    this.tooltipResolution.set(null);
    this.tooltipAnchor.set(null);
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

  answerZoneClass(): string {
    if (!this.checked()) {
      return 'border-[#c8c1b4] dark:border-[#343b46] bg-[#f4f1ea]/60 dark:bg-[#131518]';
    }
    return this.isCorrect()
      ? 'border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/20'
      : 'border-red-600 bg-red-50/40 dark:bg-red-950/20 animate-shake';
  }

  private recordOutcome(q: SentenceQuestion, correct: boolean): void {
    this.checked.set(true);
    this.isCorrect.set(correct);
    // Practice-only mode: does not alter mastery or SRS progression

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
        this.progress.preferredSpeechText(q.entry),
        q.entry.exampleKo,
        this.progress.settings().audioReadMode
      );
    }
  }

  private showTooltipFor(token: string, rect: DOMRect): void {
    const res = this.nlp.resolveToken(token, this.vocabData.entries());
    this.tooltipResolution.set(res);
    this.tooltipAnchor.set({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      bottom: rect.bottom,
    });
    this.usedHoverHelp.set(true);
  }

  private loadQuestionTiles(q: SentenceQuestion | undefined): void {
    this.clearTooltip();
    this.checked.set(false);
    this.isCorrect.set(false);
    this.usedHoverHelp.set(false);
    this.placedTiles.set([]);
    this.bankTiles.set(q ? [...q.initialBank] : []);
    this.writeInput()?.reset(this.inputMode() === 'write');
  }
}

import { Component, HostListener, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { SessionSummaryData } from '../../../core/models/game.model';
import { KoreanNlpService } from '../../../core/services/korean-nlp.service';
import { ProgressService } from '../../../core/services/progress.service';
import { SpeechService } from '../../../core/services/speech.service';
import { VocabDataService } from '../../../core/services/vocab-data.service';
import { AudioButtonComponent } from '../../../shared/components/audio-button.component';
import {
  HangulWriteInputComponent,
  WriteSubmitEvent,
} from '../../../shared/components/hangul-write-input.component';
import { SessionSummaryComponent } from '../../../shared/components/session-summary.component';
import { SpatialKey, SpatialScene3dComponent } from '../../../shared/components/spatial-scene-3d.component';
import { StudyHeaderComponent } from '../../../shared/components/study-header.component';

type PositionsTab = 'explore' | 'spot' | 'place';

interface PrepositionSpec {
  key: SpatialKey;
  english: string;
  formula: string;
  exampleKo: string;
  exampleEn: string;
  tip: string;
  synonyms?: SpatialKey[];
  placeSupported: boolean;
}

const PREPOSITION_SPECS: PrepositionSpec[] = [
  {
    key: '위',
    english: 'on top of / above',
    formula: '[Noun] + 위에',
    exampleKo: '책상 위에 컴퓨터가 있어요.',
    exampleEn: 'There is a computer on top of the desk.',
    tip: 'Used both for touching surfaces ("on the desk") and directly above.',
    placeSupported: true,
  },
  {
    key: '아래',
    english: 'under / below',
    formula: '[Noun] + 아래에',
    exampleKo: '의자 아래에 공이 있어요.',
    exampleEn: 'There is a ball under the chair.',
    tip: 'Interchangeable with 밑 for physical "under / below".',
    synonyms: ['밑'],
    placeSupported: true,
  },
  {
    key: '밑',
    english: 'under / underneath',
    formula: '[Noun] + 밑에',
    exampleKo: '책상 밑에 가방이 있어요.',
    exampleEn: 'There is a bag under the desk.',
    tip: 'Very common in speech for directly underneath (e.g. under a desk/chair).',
    synonyms: ['아래'],
    placeSupported: true,
  },
  {
    key: '앞',
    english: 'in front of',
    formula: '[Noun] + 앞에 / 앞에서',
    exampleKo: '도서관 앞에서 친구를 만나요.',
    exampleEn: 'I meet my friend in front of the library.',
    tip: 'Always sits on the facing side of a building, desk, or person.',
    placeSupported: true,
  },
  {
    key: '뒤',
    english: 'behind / in back of',
    formula: '[Noun] + 뒤에',
    exampleKo: '학교 뒤에 공원이 있어요.',
    exampleEn: 'There is a park behind the school.',
    tip: 'Hidden behind the reference object from the front view.',
    placeSupported: true,
  },
  {
    key: '옆',
    english: 'next to / beside',
    formula: '[Noun] + 옆에',
    exampleKo: '학교 옆에 편의점이 있어요.',
    exampleEn: 'There is a convenience store next to the school.',
    tip: 'Means right beside/adjacent without specifying left or right.',
    placeSupported: false,
  },
  {
    key: '사이',
    english: 'between (A and B)',
    formula: '[A]하고 [B] 사이에',
    exampleKo: '가게하고 카페 사이에 식당이 있어요.',
    exampleEn: 'There is a restaurant between the store and the café.',
    tip: 'Connect two landmarks with 하고 (or 와/과) + 사이에.',
    placeSupported: true,
  },
  {
    key: '안',
    english: 'inside / in',
    formula: '[Noun] + 안에',
    exampleKo: '가방 안에 핸드폰이 있어요.',
    exampleEn: 'There is a cell phone inside the bag.',
    tip: 'Inside an enclosed space, room, bag, or box.',
    placeSupported: true,
  },
  {
    key: '밖',
    english: 'outside',
    formula: '[Noun] + 밖에',
    exampleKo: '밖에 비가 와요.',
    exampleEn: 'It is raining outside.',
    tip: 'Outside the room/building boundary (noun + 밖에 or standalone 밖에).',
    placeSupported: true,
  },
  {
    key: '왼쪽',
    english: 'left side',
    formula: '[Noun] + 왼쪽에',
    exampleKo: '교실 왼쪽에 창문이 있어요.',
    exampleEn: 'There is a window on the left of the classroom.',
    tip: '왼 (left) + 쪽 (direction/side).',
    placeSupported: true,
  },
  {
    key: '오른쪽',
    english: 'right side',
    formula: '[Noun] + 오른쪽에',
    exampleKo: '학교 오른쪽에 도서관이 있어요.',
    exampleEn: 'There is a library to the right of the school.',
    tip: '오른 (right) + 쪽 (direction/side).',
    placeSupported: true,
  },
];

interface SpotQuestion {
  spec: PrepositionSpec;
  options: PrepositionSpec[];
}

@Component({
  selector: 'app-positions-lab',
  standalone: true,
  imports: [
    StudyHeaderComponent,
    AudioButtonComponent,
    SessionSummaryComponent,
    HangulWriteInputComponent,
    SpatialScene3dComponent,
  ],
  template: `
    <div class="h-dvh max-h-dvh bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100 flex flex-col overflow-hidden">
      <app-study-header
        title="3D Prepositions Lab"
        [currentIndex]="activeTab() === 'explore' ? 0 : currentIndex()"
        [total]="activeTab() === 'explore' ? 0 : activeQuestionsLength()"
        [score]="correctCount()"
        [streak]="streak()"
      />

      <main class="flex-1 min-h-0 overflow-y-auto overscroll-contain max-w-2xl w-full mx-auto px-3 sm:px-4 py-3 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col">
        <!-- Mode Switcher Tabs -->
        <div class="shrink-0 grid grid-cols-3 gap-1.5 sm:gap-2 mb-3">
          @for (tab of tabs; track tab.id) {
            <button
              type="button"
              (click)="selectTab(tab.id)"
              [class]="
                activeTab() === tab.id
                  ? 'px-2.5 py-2 rounded-sm text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white transition cursor-pointer'
                  : 'px-2.5 py-2 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-300 hover:border-teal-700 transition cursor-pointer'
              "
            >
              {{ tab.label }}
            </button>
          }
        </div>

        @if (activeTab() === 'explore') {
          <!-- TAB 1: INTERACTIVE 3D EXPLORER SANDBOX -->
          <div class="my-auto w-full rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-sm sm:text-base font-bold">
                  Tap any Korean preposition to inspect it in 3D
                </h2>
                <p class="text-xs text-stone-500 dark:text-stone-400">
                  Formula: <span class="hangul font-semibold text-teal-800 dark:text-teal-300">[Landmark] + [Position] + 에 있어요</span>
                </p>
              </div>
              <app-audio-button
                [text]="explorerSpec().key"
                [sentenceText]="explorerSpec().exampleKo"
                [useAudioMode]="true"
                size="sm"
              />
            </div>

            <!-- Live 3D Stage -->
            <app-spatial-scene-3d
              [activeKey]="explorerSpec().key"
              [showLabels]="true"
              [height]="255"
            />

            <!-- Selector Pills for all 11 CSV Prepositions -->
            <div class="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              @for (item of allSpecs; track item.key) {
                <button
                  type="button"
                  (click)="pickExplorerSpec(item)"
                  [class]="
                    explorerSpec().key === item.key
                      ? 'px-2 py-2 rounded-sm border border-teal-700 bg-teal-700 text-white text-center transition cursor-pointer'
                      : 'px-2 py-2 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] hover:border-teal-700 text-center transition cursor-pointer'
                  "
                >
                  <div class="hangul text-sm font-bold leading-tight">{{ item.key }}</div>
                  <div class="text-[10px] opacity-80 truncate">{{ item.english }}</div>
                </button>
              }
            </div>

            <!-- Explanation + CSV Example Card -->
            <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-3.5 space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-baseline gap-2">
                  <span class="hangul text-xl font-bold text-teal-800 dark:text-teal-300">{{ explorerSpec().key }}</span>
                  <span class="text-sm font-semibold">{{ explorerSpec().english }}</span>
                </div>
                <span class="text-[11px] font-mono px-2 py-0.5 rounded-xs bg-[#fdfbf7] dark:bg-[#1b1f24] border border-[#d6d0c4] dark:border-[#343b46]">
                  {{ explorerSpec().formula }}
                </span>
              </div>
              <p class="hangul text-sm font-semibold">{{ explorerSpec().exampleKo }}</p>
              <p class="text-xs text-stone-600 dark:text-stone-400">
                {{ explorerSpec().exampleEn }} · {{ explorerSpec().tip }}
              </p>
            </div>
          </div>
        } @else if (summaryData(); as summary) {
          <app-session-summary
            [summary]="summary"
            (playAgain)="startRound()"
            (practiceMissed)="startRound(summary.missedIds)"
          />
        } @else if (activeTab() === 'spot' && currentSpot(); as q) {
          <!-- TAB 2: SPOT IN 3D (VISUAL 3D -> KOREAN CHOICE OR WRITE) -->
          <div class="my-auto w-full rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-5 space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                Where is the amber cube?
              </span>

              <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-0.5">
                <button
                  type="button"
                  (click)="setSpotWriteMode(false)"
                  [class]="
                    !spotWriteMode()
                      ? 'px-2.5 py-1 rounded-xs text-[11px] font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-[11px] font-semibold text-stone-500 dark:text-stone-400 cursor-pointer'
                  "
                >
                  4-Choice
                </button>
                <button
                  type="button"
                  (click)="setSpotWriteMode(true)"
                  [class]="
                    spotWriteMode()
                      ? 'px-2.5 py-1 rounded-xs text-[11px] font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-[11px] font-semibold text-stone-500 dark:text-stone-400 cursor-pointer'
                  "
                >
                  Write Korean
                </button>
              </div>
            </div>

            <app-spatial-scene-3d
              [activeKey]="q.spec.key"
              [showLabels]="answered()"
              [height]="240"
            />

            @if (!spotWriteMode()) {
              <div class="grid grid-cols-2 gap-2.5">
                @for (opt of q.options; track opt.key; let i = $index) {
                  <button
                    type="button"
                    [disabled]="answered()"
                    (click)="selectSpotOption(opt)"
                    [class]="spotOptionClass(opt.key, q.spec)"
                  >
                    <span
                      class="inline-flex items-center justify-center w-6 h-6 rounded-xs text-xs font-mono font-bold shrink-0 border"
                      [class]="spotBadgeClass(opt.key, q.spec)"
                    >
                      {{ i + 1 }}
                    </span>
                    <div class="text-left min-w-0">
                      <div class="hangul text-lg font-bold leading-tight">{{ opt.key }}</div>
                      @if (answered()) {
                        <div class="text-[11px] opacity-80 truncate">{{ opt.english }}</div>
                      }
                    </div>
                  </button>
                }
              </div>
            } @else {
              <app-hangul-write-input
                #writeInput
                [expected]="q.spec.key"
                [acceptedVariants]="acceptedSpotVariants(q.spec)"
                placeholder="Write Korean position word (e.g. 위, 뒤, 사이)..."
                [answered]="answered()"
                (submitted)="onSpotWriteSubmit($event)"
              />
            }

            @if (answered()) {
              <div
                class="rounded-sm border p-3.5 animate-pop space-y-2"
                [class]="
                  isCorrect()
                    ? 'border-emerald-400 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/20'
                    : 'border-red-400 dark:border-red-500/40 bg-red-50/70 dark:bg-red-950/20'
                "
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="space-y-0.5">
                    <div
                      class="text-xs font-mono font-bold uppercase tracking-wider"
                      [class]="isCorrect() ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-800 dark:text-red-300'"
                    >
                      {{ isCorrect() ? 'Correct!' : 'Answer: ' + q.spec.key + ' (' + q.spec.english + ')' }}
                    </div>
                    <p class="hangul text-sm font-bold">{{ q.spec.exampleKo }}</p>
                    <p class="text-xs text-stone-600 dark:text-stone-300">{{ q.spec.exampleEn }}</p>
                  </div>
                  <app-audio-button
                    [text]="q.spec.key"
                    [sentenceText]="q.spec.exampleKo"
                    [useAudioMode]="true"
                    size="sm"
                  />
                </div>
                <div class="flex justify-end">
                  <button
                    type="button"
                    (click)="nextQuestion()"
                    class="w-full sm:w-auto px-5 py-2 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition cursor-pointer"
                  >
                    {{ currentIndex() + 1 >= spotQuestions().length ? 'See Results' : 'Continue (Enter)' }}
                  </button>
                </div>
              </div>
            }
          </div>
        } @else if (activeTab() === 'place' && currentPlace(); as spec) {
          <!-- TAB 3: PLACE IN 3D (KOREAN PROMPT -> TAP 3D TARGET SLOT) -->
          <div class="my-auto w-full rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-5 space-y-3.5">
            <div class="flex items-start justify-between gap-3">
              <div>
                <div class="text-[11px] font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                  Tap the matching 3D zone (+) · Rotate scene if needed
                </div>
                <div class="flex flex-wrap items-baseline gap-2.5 mt-1">
                  <span class="hangul text-2xl sm:text-3xl font-bold">{{ spec.key }}</span>
                  <span class="hangul text-xs sm:text-sm text-stone-500 dark:text-stone-400">{{ spec.exampleKo }}</span>
                </div>
              </div>
              <app-audio-button
                [text]="spec.key"
                [sentenceText]="spec.exampleKo"
                [useAudioMode]="true"
                size="sm"
              />
            </div>

            <app-spatial-scene-3d
              [interactive]="true"
              [interactiveLayout]="spec.key === '사이' ? 'dual' : 'single'"
              [pickedKey]="pickedSlot()"
              [revealedKey]="answered() ? spec.key : null"
              [showLabels]="answered()"
              [disabled]="answered()"
              [height]="265"
              (slotSelected)="onPlaceSlot($event)"
            />

            @if (answered()) {
              <div
                class="rounded-sm border p-3.5 animate-pop space-y-2"
                [class]="
                  isCorrect()
                    ? 'border-emerald-400 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/20'
                    : 'border-red-400 dark:border-red-500/40 bg-red-50/70 dark:bg-red-950/20'
                "
              >
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <div
                      class="text-xs font-mono font-bold uppercase tracking-wider"
                      [class]="isCorrect() ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-800 dark:text-red-300'"
                    >
                      {{ isCorrect() ? 'Spot On!' : spec.key + ' = ' + spec.english }}
                    </div>
                    <p class="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                      {{ spec.exampleEn }} · {{ spec.tip }}
                    </p>
                  </div>
                </div>
                <div class="flex justify-end">
                  <button
                    type="button"
                    (click)="nextQuestion()"
                    class="w-full sm:w-auto px-5 py-2 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition cursor-pointer"
                  >
                    {{ currentIndex() + 1 >= placeQuestions().length ? 'See Results' : 'Continue (Enter)' }}
                  </button>
                </div>
              </div>
            }
          </div>
        }
      </main>
    </div>
  `,
})
export class PositionsLabComponent implements OnDestroy {
  private readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
  private readonly nlp = inject(KoreanNlpService);
  private readonly speech = inject(SpeechService);

  private readonly writeInput = viewChild<HangulWriteInputComponent>('writeInput');

  protected readonly tabs: { id: PositionsTab; label: string }[] = [
    { id: 'explore', label: '1. 3D Explorer' },
    { id: 'spot', label: '2. Spot in 3D' },
    { id: 'place', label: '3. Place in 3D' },
  ];

  protected readonly allSpecs = PREPOSITION_SPECS;

  protected readonly activeTab = signal<PositionsTab>('explore');
  protected readonly explorerSpec = signal<PrepositionSpec>(PREPOSITION_SPECS[0]);

  protected readonly spotWriteMode = signal<boolean>(false);
  protected readonly spotQuestions = signal<SpotQuestion[]>([]);
  protected readonly placeQuestions = signal<PrepositionSpec[]>([]);

  protected readonly currentIndex = signal<number>(0);
  protected readonly selectedKey = signal<string | null>(null);
  protected readonly pickedSlot = signal<SpatialKey | null>(null);
  protected readonly gradeCorrect = signal<boolean | null>(null);

  protected readonly correctCount = signal<number>(0);
  protected readonly wrongCount = signal<number>(0);
  protected readonly streak = signal<number>(0);
  protected readonly bestStreak = signal<number>(0);
  protected readonly missedIds = signal<string[]>([]);
  protected readonly summaryData = signal<SessionSummaryData | null>(null);

  protected readonly currentSpot = computed(
    () => this.spotQuestions()[this.currentIndex()] ?? null
  );
  protected readonly currentPlace = computed(
    () => this.placeQuestions()[this.currentIndex()] ?? null
  );
  protected readonly activeQuestionsLength = computed(() =>
    this.activeTab() === 'spot' ? this.spotQuestions().length : this.placeQuestions().length
  );
  protected readonly answered = computed(() => this.gradeCorrect() !== null);
  protected readonly isCorrect = computed(() => this.gradeCorrect() === true);

  constructor() {
    this.startRound();
  }

  ngOnDestroy(): void {
    this.speech.stop();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (this.activeTab() === 'explore' || this.summaryData()) return;
    const isInputFocused = (event.target as HTMLElement | null)?.tagName === 'INPUT';

    if (
      this.activeTab() === 'spot' &&
      !this.spotWriteMode() &&
      !this.answered() &&
      event.key >= '1' &&
      event.key <= '4'
    ) {
      const q = this.currentSpot();
      const opt = q?.options[Number(event.key) - 1];
      if (opt) {
        event.preventDefault();
        this.selectSpotOption(opt);
      }
    } else if (event.key === 'Enter' && this.answered()) {
      event.preventDefault();
      this.nextQuestion();
    } else if (!isInputFocused && event.key.toLowerCase() === 'r') {
      const spec =
        this.activeTab() === 'spot' ? this.currentSpot()?.spec : this.currentPlace();
      if (spec) {
        event.preventDefault();
        this.speech.speakByMode(spec.key, spec.exampleKo, this.progress.settings().audioReadMode);
      }
    } else if (!isInputFocused && event.key.toLowerCase() === 'h' && this.activeTab() === 'spot' && this.spotWriteMode() && !this.answered()) {
      event.preventDefault();
      this.writeInput()?.revealNextChar();
    }
  }

  selectTab(tab: PositionsTab): void {
    this.activeTab.set(tab);
    this.startRound();
  }

  pickExplorerSpec(item: PrepositionSpec): void {
    this.explorerSpec.set(item);
    if (this.progress.settings().autoPlayAudio) {
      this.speech.speakByMode(item.key, item.exampleKo, this.progress.settings().audioReadMode);
    }
  }

  setSpotWriteMode(enabled: boolean): void {
    if (enabled === this.spotWriteMode()) return;
    const wasAnswered = this.answered();
    this.spotWriteMode.set(enabled);
    if (wasAnswered) {
      this.nextQuestion();
      return;
    }
    this.selectedKey.set(null);
    this.gradeCorrect.set(null);
    this.writeInput()?.reset(enabled);
  }

  startRound(onlyIds?: string[]): void {
    this.currentIndex.set(0);
    this.selectedKey.set(null);
    this.pickedSlot.set(null);
    this.gradeCorrect.set(null);
    this.correctCount.set(0);
    this.wrongCount.set(0);
    this.streak.set(0);
    this.bestStreak.set(0);
    this.missedIds.set([]);
    this.summaryData.set(null);
    this.writeInput()?.reset();

    if (this.activeTab() === 'explore') {
      this.spotQuestions.set([]);
      this.placeQuestions.set([]);
      return;
    }

    const filterSpecByIds = (specs: PrepositionSpec[]) => {
      if (!onlyIds || onlyIds.length === 0) return specs;
      const vocab = this.vocabData.entries();
      const allowedKeys = new Set(
        vocab.filter((e) => onlyIds.includes(e.id)).map((e) => e.baseKorean || e.korean)
      );
      const filtered = specs.filter((s) => allowedKeys.has(s.key));
      return filtered.length > 0 ? filtered : specs;
    };

    if (this.activeTab() === 'spot') {
      const pool = filterSpecByIds(PREPOSITION_SPECS);
      const chosen = this.nlp.shuffle(pool);
      const built: SpotQuestion[] = chosen.map((spec) => {
        const excluded = new Set<SpatialKey>([spec.key, ...(spec.synonyms ?? [])]);
        const distractors = this.nlp
          .shuffle(PREPOSITION_SPECS.filter((other) => !excluded.has(other.key)))
          .slice(0, 3);
        return {
          spec,
          options: this.nlp.shuffle([spec, ...distractors]),
        };
      });
      this.spotQuestions.set(built);
      this.placeQuestions.set([]);
      return;
    }

    const placePool = filterSpecByIds(PREPOSITION_SPECS.filter((s) => s.placeSupported));
    this.placeQuestions.set(this.nlp.shuffle(placePool));
    this.spotQuestions.set([]);
  }

  acceptedSpotVariants(spec: PrepositionSpec): string[] {
    const keys = [spec.key, ...(spec.synonyms ?? [])];
    return keys.flatMap((k) => [k, `${k}에`, `${k}에서`]);
  }

  selectSpotOption(opt: PrepositionSpec): void {
    const q = this.currentSpot();
    if (!q || this.answered()) return;
    const correct = opt.key === q.spec.key;
    this.selectedKey.set(opt.key);
    this.recordOutcome(q.spec, correct);
  }

  onSpotWriteSubmit(event: WriteSubmitEvent): void {
    const q = this.currentSpot();
    if (!q || this.answered()) return;
    this.selectedKey.set(event.value);
    this.recordOutcome(q.spec, event.correct);
  }

  onPlaceSlot(slotKey: SpatialKey): void {
    const spec = this.currentPlace();
    if (!spec || this.answered()) return;
    this.pickedSlot.set(slotKey);
    const correct = slotKey === spec.key || (spec.synonyms?.includes(slotKey) ?? false);
    this.recordOutcome(spec, correct);
  }

  nextQuestion(): void {
    const nextIdx = this.currentIndex() + 1;
    const total = this.activeQuestionsLength();
    if (nextIdx >= total) {
      this.summaryData.set({
        gameTitle:
          this.activeTab() === 'spot'
            ? '3D Prepositions · Spot in 3D'
            : '3D Prepositions · Place in 3D',
        totalQuestions: total,
        correctCount: this.correctCount(),
        wrongCount: this.wrongCount(),
        bestStreak: this.bestStreak(),
        missedIds: this.missedIds(),
      });
      return;
    }

    this.currentIndex.set(nextIdx);
    this.selectedKey.set(null);
    this.pickedSlot.set(null);
    this.gradeCorrect.set(null);
    this.writeInput()?.reset(this.activeTab() === 'spot' && this.spotWriteMode());
  }

  spotOptionClass(optKey: SpatialKey, target: PrepositionSpec): string {
    const base =
      'flex items-center gap-3 p-3 sm:p-3.5 min-h-[48px] rounded-sm border text-left transition cursor-pointer disabled:cursor-default ';
    if (!this.answered()) {
      return (
        base +
        'border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] hover:border-teal-700 dark:hover:border-teal-400'
      );
    }
    if (optKey === target.key) {
      return (
        base +
        'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100'
      );
    }
    if (optKey === this.selectedKey()) {
      return (
        base +
        'border-red-600 bg-red-50 dark:bg-red-950/30 text-red-950 dark:text-red-100 animate-shake'
      );
    }
    return base + 'border-[#e5dfd4] dark:border-[#262b33] opacity-45';
  }

  spotBadgeClass(optKey: SpatialKey, target: PrepositionSpec): string {
    if (!this.answered()) {
      return 'border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-400';
    }
    if (optKey === target.key) return 'border-emerald-600 bg-emerald-600 text-white';
    if (optKey === this.selectedKey()) return 'border-red-600 bg-red-600 text-white';
    return 'border-[#d6d0c4] dark:border-[#343b46] text-stone-400';
  }

  private recordOutcome(spec: PrepositionSpec, correct: boolean): void {
    this.gradeCorrect.set(correct);

    const matched = this.vocabData
      .entries()
      .find((e) => (e.baseKorean || e.korean) === spec.key);
    if (matched) {
      this.progress.recordResult(matched.id, correct);
    }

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
      if (matched) {
        this.missedIds.update((ids) => (ids.includes(matched.id) ? ids : [...ids, matched.id]));
      }
    }

    if (this.progress.settings().autoPlayAudio) {
      this.speech.speakByMode(spec.key, spec.exampleKo, this.progress.settings().audioReadMode);
    }
  }
}

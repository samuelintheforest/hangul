import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { SessionSummaryData } from '../../../core/models/game.model';
import { KoreanNlpService } from '../../../core/services/korean-nlp.service';
import { ProgressService } from '../../../core/services/progress.service';
import { SpeechService } from '../../../core/services/speech.service';
import { VocabDataService } from '../../../core/services/vocab-data.service';
import { AudioButtonComponent } from '../../../shared/components/audio-button.component';
import { SessionSummaryComponent } from '../../../shared/components/session-summary.component';
import { StudyHeaderComponent } from '../../../shared/components/study-header.component';

type LabTab = 'classifier' | 'counter' | 'shortened' | 'builder';

interface LabQuestion {
  promptTitle: string;
  promptSubtitle: string;
  koreanCue?: string;
  correctAnswer: string;
  options: string[];
  ruleNote: string;
  speakText: string;
  builderTokens?: string[];
  linkedKoreanKey?: string;
}

interface ClassifierSpec {
  unit: string;
  english: string;
  system: 'Native Korean (하나, 둘...)' | 'Sino-Korean (일, 이...)';
  rule: string;
  example: string;
}

const CLASSIFIER_SPECS: ClassifierSpec[] = [
  { unit: '잔', english: 'Counting cups of coffee/tea', system: 'Native Korean (하나, 둘...)', rule: 'Drink cups use Native Korean with shortened 한/두/세/네.', example: '커피 두 잔' },
  { unit: '병', english: 'Counting bottles', system: 'Native Korean (하나, 둘...)', rule: 'Bottles use Native Korean numbers.', example: '물 한 병' },
  { unit: '마리', english: 'Counting animals, fish, or bugs', system: 'Native Korean (하나, 둘...)', rule: 'Animal counter 마리 always uses Native Korean.', example: '고양이 두 마리' },
  { unit: '명', english: 'Counting people / students', system: 'Native Korean (하나, 둘...)', rule: 'People counter 명 pairs with Native Korean.', example: '학생 다섯 명' },
  { unit: '권', english: 'Counting books', system: 'Native Korean (하나, 둘...)', rule: 'Bound books (권) use Native Korean.', example: '책 두 권' },
  { unit: '장', english: 'Counting flat sheets or photos', system: 'Native Korean (하나, 둘...)', rule: 'Flat items/photos (장) use Native Korean.', example: '사진 세 장' },
  { unit: '개', english: 'Counting general objects (apples, chairs)', system: 'Native Korean (하나, 둘...)', rule: 'General item counter 개 uses Native Korean.', example: '사과 다섯 개' },
  { unit: '살', english: 'Saying someone’s age', system: 'Native Korean (하나, 둘...)', rule: 'Age in years (살) uses Native Korean (스물 → 스무 살).', example: '스무 살' },
  { unit: '시', english: 'Telling the hour on a clock', system: 'Native Korean (하나, 둘...)', rule: 'Clock hours (시) use Native Korean, while minutes (분) use Sino!', example: '아홉 시' },
  { unit: '분', english: 'Telling minutes on a clock', system: 'Sino-Korean (일, 이...)', rule: 'Minutes (분) always use Sino-Korean numbers.', example: '십오 분' },
  { unit: '층', english: 'Building floor numbers', system: 'Sino-Korean (일, 이...)', rule: 'Floor numbers (층) use Sino-Korean.', example: '삼 층' },
  { unit: '쪽', english: 'Book page numbers', system: 'Sino-Korean (일, 이...)', rule: 'Page numbers (쪽) use Sino-Korean.', example: '오십 쪽' },
  { unit: '원', english: 'Prices in Korean won', system: 'Sino-Korean (일, 이...)', rule: 'Money & prices (원) always use Sino-Korean.', example: '천 원' },
  { unit: '월', english: 'Calendar months', system: 'Sino-Korean (일, 이...)', rule: 'Months (월) use Sino-Korean (note irregular 6월 유월 & 10월 시월).', example: '사월 / 시월' },
  { unit: '일', english: 'Calendar dates (day of month)', system: 'Sino-Korean (일, 이...)', rule: 'Calendar dates (일) use Sino-Korean.', example: '십사 일' },
  { unit: '번', english: 'Bus numbers or order numbers', system: 'Sino-Korean (일, 이...)', rule: 'Bus/route/order numbers (번) use Sino-Korean.', example: '백 번 버스' },
  { unit: '호', english: 'Room or apartment numbers', system: 'Sino-Korean (일, 이...)', rule: 'Room numbers (호) use Sino-Korean.', example: '삼백이 호' },
];

const COUNTER_SPECS = [
  { counter: '권', concept: 'books / notebooks', example: '책 두 권' },
  { counter: '마리', concept: 'animals, fish, bugs', example: '고양이 두 마리' },
  { counter: '명', concept: 'people / students', example: '학생 다섯 명' },
  { counter: '장', concept: 'flat sheets, tickets, photos', example: '사진 세 장' },
  { counter: '병', concept: 'bottles (water, juice)', example: '물 한 병' },
  { counter: '잔', concept: 'cups / glasses of drink', example: '커피 한 잔' },
  { counter: '개', concept: 'general objects (apples, chairs)', example: '사과 다섯 개' },
  { counter: '층', concept: 'building floors', example: '삼 층' },
  { counter: '쪽', concept: 'book pages', example: '오십 쪽' },
  { counter: '원', concept: 'Korean currency (won)', example: '천 원' },
  { counter: '살', concept: 'years of age', example: '스무 살' },
  { counter: '번', concept: 'bus / sequence number', example: '백 번 버스' },
  { counter: '호', concept: 'room / suite number', example: '삼백이 호' },
];

const SHORTENED_SPECS = [
  { full: '하나', short: '한', phraseBefore: '물', counter: '병', en: '1 bottle of water', wrong: ['하나', '일', '두'] },
  { full: '하나', short: '한', phraseBefore: '커피', counter: '잔', en: '1 cup of coffee', wrong: ['하나', '일', '세'] },
  { full: '둘', short: '두', phraseBefore: '고양이', counter: '마리', en: '2 cats', wrong: ['둘', '이', '세'] },
  { full: '둘', short: '두', phraseBefore: '책', counter: '권', en: '2 books', wrong: ['둘', '이', '한'] },
  { full: '셋', short: '세', phraseBefore: '사진', counter: '장', en: '3 photos', wrong: ['셋', '삼', '네'] },
  { full: '셋', short: '세', phraseBefore: '오후', counter: '시', en: '3 o’clock PM', wrong: ['셋', '삼', '두'] },
  { full: '넷', short: '네', phraseBefore: '오후', counter: '시', en: '4 o’clock PM', wrong: ['넷', '사', '세'] },
  { full: '넷', short: '네', phraseBefore: '사과', counter: '개', en: '4 apples', wrong: ['넷', '사', '다섯'] },
  { full: '스물', short: '스무', phraseBefore: '제 동생은', counter: '살이에요', en: 'My sibling is 20 years old', wrong: ['스물', '이십', '열두'] },
  { full: '열하나', short: '열한', phraseBefore: '지금', counter: '시예요', en: 'It is 11 o’clock now', wrong: ['열하나', '십일', '열한'] },
  { full: '열둘', short: '열두', phraseBefore: '낮', counter: '시에 먹어요', en: 'I eat at 12 o’clock', wrong: ['열둘', '십이', '스무'] },
];

const BUILDER_PROMPTS: { en: string; ko: string; rule: string; distractors: string[] }[] = [
  { en: '3:15 (three fifteen)', ko: '세 시 십오 분', rule: 'Hours use Native Korean (세 시), minutes use Sino-Korean (십오 분).', distractors: ['셋 시 십오 분', '삼 시 열다섯 분', '세 시 열다섯 분'] },
  { en: '9:10 (nine ten)', ko: '아홉 시 십 분', rule: 'Hour = Native (아홉 시), Minute = Sino (십 분).', distractors: ['구 시 십 분', '아홉 시 열 분', '구 시 열 분'] },
  { en: '2:30 PM', ko: '오후 두 시 삼십 분', rule: '둘 shortens to 두 before 시; 30 minutes is Sino 삼십 분.', distractors: ['오후 둘 시 삼십 분', '오후 이 시 삼십 분', '오후 두 시 서른 분'] },
  { en: '2 cats', ko: '고양이 두 마리', rule: 'Animals use 마리 with Native Korean (둘 → 두).', distractors: ['고양이 둘 마리', '고양이 이 마리', '고양이 두 개'] },
  { en: '5th floor', ko: '오 층', rule: 'Floors (층) always use Sino-Korean numbers.', distractors: ['다섯 층', '다섯 번째 층', '오 호'] },
  { en: 'Page 50', ko: '오십 쪽', rule: 'Book pages (쪽) use Sino-Korean numbers.', distractors: ['쉰 쪽', '오십 번', '오십 층'] },
  { en: '1,000 won', ko: '천 원', rule: 'Prices in won (원) use Sino-Korean (천 = 1,000).', distractors: ['일천 살', '천 개', '백 원'] },
  { en: '1 bottle of water', ko: '물 한 병', rule: '하나 shortens to 한 before bottle counter 병.', distractors: ['물 하나 병', '물 일 병', '물 한 잔'] },
  { en: '3 photos', ko: '사진 세 장', rule: 'Flat sheets/photos use 장 with Native Korean (셋 → 세).', distractors: ['사진 셋 장', '사진 삼 장', '사진 세 권'] },
  { en: '20 years old', ko: '스무 살', rule: 'Age counter 살 uses Native Korean; 스물 shortens to 스무.', distractors: ['스물 살', '이십 살', '스무 번'] },
  { en: 'Room 302', ko: '삼백이 호', rule: 'Room numbers (호) use Sino-Korean.', distractors: ['삼백이 번', '셋백둘 호', '삼백이 층'] },
  { en: '5 students', ko: '학생 다섯 명', rule: 'People counter 명 uses Native Korean (다섯 stays unchanged).', distractors: ['학생 오 명', '학생 다섯 마리', '학생 다섯 개'] },
];

@Component({
  selector: 'app-numbers-counters',
  standalone: true,
  imports: [StudyHeaderComponent, AudioButtonComponent, SessionSummaryComponent],
  template: `
    <div class="h-dvh max-h-dvh bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100 flex flex-col overflow-hidden">
      <app-study-header
        title="Numbers & Counters Lab"
        [currentIndex]="currentIndex()"
        [total]="questions().length"
        [score]="correctCount()"
        [streak]="streak()"
      />

      <main class="flex-1 min-h-0 overflow-y-auto overscroll-contain max-w-2xl w-full mx-auto px-3 sm:px-4 py-3 sm:py-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col">
        <!-- 4 Mini-Drill Tabs -->
        <div class="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 mb-3 sm:mb-4">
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

        @if (summaryData(); as summary) {
          <app-session-summary
            [summary]="summary"
            [allowMissedRetry]="false"
            (playAgain)="startDrill()"
          />
        } @else if (currentQuestion(); as q) {
          <div class="my-auto w-full rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6">
            <!-- Top Row -->
            <div class="flex items-center justify-between gap-2 mb-4">
              <span class="text-[11px] font-mono font-medium px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-teal-800 dark:text-teal-300">
                {{ activeTabLabel() }}
              </span>

              <div class="flex items-center gap-2">
                @if (activeTab() === 'builder') {
                  <button
                    type="button"
                    (click)="toggleBuilderMode()"
                    class="px-2.5 py-1 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-xs font-medium text-stone-600 dark:text-stone-300 hover:border-teal-700 transition cursor-pointer"
                  >
                    {{ builderUseTiles() ? 'Switch to 4-Choice' : 'Switch to Tile Builder' }}
                  </button>
                }
                @if (answered()) {
                  <app-audio-button
                    [text]="q.linkedKoreanKey || q.correctAnswer"
                    [sentenceText]="q.speakText"
                    [useAudioMode]="true"
                    size="sm"
                  />
                }
              </div>
            </div>

            <!-- Prompt -->
            <div class="text-center space-y-2 py-2">
              <p class="text-xs font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                {{ q.promptSubtitle }}
              </p>
              <h2 class="hangul text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100">
                {{ q.promptTitle }}
              </h2>
              @if (q.koreanCue) {
                <div class="hangul text-lg text-teal-800 dark:text-teal-300 font-semibold">
                  {{ q.koreanCue }}
                </div>
              }
            </div>

            <!-- Builder Tile Mode -->
            @if (activeTab() === 'builder' && builderUseTiles()) {
              <div class="mt-5 space-y-4">
                <div class="min-h-16 rounded-sm border-2 border-dashed border-[#c8c1b4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] p-3 flex flex-wrap items-center justify-center gap-2">
                  @if (placedTokens().length === 0) {
                    <span class="text-xs text-stone-400">Tap Korean tiles in order...</span>
                  } @else {
                    @for (t of placedTokens(); track t.uid) {
                      <button
                        type="button"
                        [disabled]="answered()"
                        (click)="removeBuilderTile(t)"
                        class="hangul px-3 py-1.5 rounded-sm bg-teal-50 dark:bg-teal-950/50 border border-teal-700/40 dark:border-teal-400/50 text-teal-950 dark:text-teal-100 font-bold text-lg cursor-pointer"
                      >
                        {{ t.text }}
                      </button>
                    }
                  }
                </div>

                <div class="flex flex-wrap justify-center gap-2">
                  @for (t of bankTokens(); track t.uid) {
                    <button
                      type="button"
                      [disabled]="answered()"
                      (click)="placeBuilderTile(t)"
                      class="hangul px-3.5 py-2 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] font-bold text-lg hover:border-teal-700 transition cursor-pointer disabled:opacity-50"
                    >
                      {{ t.text }}
                    </button>
                  }
                </div>

                @if (!answered()) {
                  <div class="flex justify-center gap-3 pt-2">
                    <button
                      type="button"
                      (click)="resetBuilderTiles()"
                      [disabled]="placedTokens().length === 0"
                      class="px-4 py-2 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      (click)="submitBuilderTiles()"
                      [disabled]="bankTokens().length > 0"
                      class="px-5 py-2 rounded-sm bg-teal-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Check (Enter)
                    </button>
                  </div>
                }
              </div>
            } @else {
              <!-- Choice Buttons -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mt-5">
                @for (opt of q.options; track opt; let i = $index) {
                  <button
                    type="button"
                    [disabled]="answered()"
                    (click)="selectOption(opt)"
                    [class]="optionClass(opt, q)"
                  >
                    <span
                      class="inline-flex items-center justify-center w-6 h-6 rounded-xs text-xs font-mono font-bold shrink-0 border"
                      [class]="optionBadgeClass(opt, q)"
                    >
                      {{ i + 1 }}
                    </span>
                    <span class="hangul text-base sm:text-lg font-bold">{{ opt }}</span>
                  </button>
                }
              </div>
            }

            <!-- Feedback Rule Card -->
            @if (answered()) {
              <div
                class="mt-5 rounded-sm border p-4 animate-pop space-y-2"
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
                      {{ isCorrect() ? 'Correct' : 'Answer: ' + q.correctAnswer }}
                    </div>
                    <p class="text-xs text-stone-700 dark:text-stone-200 mt-1 leading-relaxed">
                      {{ q.ruleNote }}
                    </p>
                  </div>
                  <app-audio-button
                    [text]="q.linkedKoreanKey || q.correctAnswer"
                    [sentenceText]="q.speakText"
                    [useAudioMode]="true"
                    size="sm"
                  />
                </div>

                <div class="flex justify-end pt-2">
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
        }
      </main>
    </div>
  `,
})
export class NumbersCountersComponent {
  private readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
  private readonly nlp = inject(KoreanNlpService);
  private readonly speech = inject(SpeechService);

  protected readonly tabs: { id: LabTab; label: string }[] = [
    { id: 'classifier', label: '1. Native vs Sino' },
    { id: 'counter', label: '2. Counter Match' },
    { id: 'shortened', label: '3. 한/두/세/네/스무' },
    { id: 'builder', label: '4. Real-Life Builder' },
  ];

  protected readonly activeTab = signal<LabTab>('classifier');
  protected readonly builderUseTiles = signal<boolean>(false);

  protected readonly questions = signal<LabQuestion[]>([]);
  protected readonly currentIndex = signal<number>(0);
  protected readonly selectedAnswer = signal<string | null>(null);

  protected readonly placedTokens = signal<{ uid: number; text: string }[]>([]);
  protected readonly bankTokens = signal<{ uid: number; text: string }[]>([]);

  protected readonly correctCount = signal<number>(0);
  protected readonly wrongCount = signal<number>(0);
  protected readonly streak = signal<number>(0);
  protected readonly bestStreak = signal<number>(0);
  protected readonly summaryData = signal<SessionSummaryData | null>(null);

  protected readonly currentQuestion = computed(() => this.questions()[this.currentIndex()] ?? null);
  protected readonly answered = computed(() => this.selectedAnswer() !== null);
  protected readonly isCorrect = computed(() => {
    const q = this.currentQuestion();
    return q !== null && this.selectedAnswer() === q.correctAnswer;
  });

  protected readonly activeTabLabel = computed(
    () => this.tabs.find((t) => t.id === this.activeTab())?.label ?? ''
  );

  constructor() {
    this.startDrill();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (this.summaryData()) return;
    const q = this.currentQuestion();
    if (!q) return;

    const usingChoice = !(this.activeTab() === 'builder' && this.builderUseTiles());
    if (usingChoice && !this.answered() && event.key >= '1' && event.key <= '4') {
      const opt = q.options[Number(event.key) - 1];
      if (opt) {
        event.preventDefault();
        this.selectOption(opt);
      }
    } else if (event.key === 'Enter') {
      if (this.answered()) {
        event.preventDefault();
        this.nextQuestion();
      } else if (!usingChoice && this.bankTokens().length === 0) {
        event.preventDefault();
        this.submitBuilderTiles();
      }
    } else if (event.key.toLowerCase() === 'r' && this.answered()) {
      event.preventDefault();
      this.speech.speakByMode(
        q.linkedKoreanKey || q.correctAnswer,
        q.speakText,
        this.progress.settings().audioReadMode
      );
    }
  }

  selectTab(tab: LabTab): void {
    this.activeTab.set(tab);
    this.startDrill();
  }

  toggleBuilderMode(): void {
    this.builderUseTiles.update((v) => !v);
    this.setupBuilderTokensForCurrent();
  }

  startDrill(): void {
    const tab = this.activeTab();
    const prefCount = this.progress.settings().sessionCardCount;
    const limitFor = (maxLen: number) => (prefCount > 0 ? Math.min(prefCount, maxLen) : maxLen);
    let built: LabQuestion[] = [];

    if (tab === 'classifier') {
      built = this.nlp.shuffle(CLASSIFIER_SPECS).slice(0, limitFor(CLASSIFIER_SPECS.length)).map((spec) => ({
        promptTitle: spec.english,
        promptSubtitle: 'Which Korean number system pairs with this counter?',
        koreanCue: `Unit: ${spec.unit}`,
        correctAnswer: spec.system,
        options: ['Native Korean (하나, 둘...)', 'Sino-Korean (일, 이...)'],
        ruleNote: `${spec.rule} Example: ${spec.example}`,
        speakText: spec.example,
        linkedKoreanKey: spec.unit,
      }));
    } else if (tab === 'counter') {
      built = this.nlp.shuffle(COUNTER_SPECS).slice(0, limitFor(COUNTER_SPECS.length)).map((spec) => {
        const wrong = this.nlp
          .shuffle(COUNTER_SPECS.filter((c) => c.counter !== spec.counter))
          .slice(0, 3)
          .map((c) => c.counter);
        return {
          promptTitle: spec.concept,
          promptSubtitle: 'Pick the matching Korean counter',
          correctAnswer: spec.counter,
          options: this.nlp.shuffle([spec.counter, ...wrong]),
          ruleNote: `Counter ${spec.counter} is used for ${spec.concept}. Example: ${spec.example}`,
          speakText: spec.example,
          linkedKoreanKey: spec.counter,
        };
      });
    } else if (tab === 'shortened') {
      built = this.nlp.shuffle(SHORTENED_SPECS).slice(0, limitFor(SHORTENED_SPECS.length)).map((spec) => {
        const wrongChoices = spec.wrong.filter((w) => w !== spec.short).slice(0, 3);
        return {
          promptTitle: `${spec.phraseBefore} [ ___ ] ${spec.counter}`,
          promptSubtitle: `Shorten "${spec.full}" before a counter — "${spec.en}"`,
          correctAnswer: spec.short,
          options: this.nlp.shuffle([spec.short, ...wrongChoices]),
          ruleNote: `${spec.full} shortens to ${spec.short} directly before a counter → ${spec.phraseBefore} ${spec.short} ${spec.counter}`,
          speakText: `${spec.phraseBefore} ${spec.short} ${spec.counter}`,
        };
      });
    } else {
      built = this.nlp.shuffle(BUILDER_PROMPTS).slice(0, limitFor(BUILDER_PROMPTS.length)).map((spec) => ({
        promptTitle: spec.en,
        promptSubtitle: 'Build the Korean number + counter phrase',
        correctAnswer: spec.ko,
        options: this.nlp.shuffle([spec.ko, ...spec.distractors.slice(0, 3)]),
        ruleNote: spec.rule,
        speakText: spec.ko,
        builderTokens: spec.ko.split(/\s+/),
      }));
    }

    this.questions.set(built);
    this.currentIndex.set(0);
    this.selectedAnswer.set(null);
    this.correctCount.set(0);
    this.wrongCount.set(0);
    this.streak.set(0);
    this.bestStreak.set(0);
    this.summaryData.set(null);
    this.setupBuilderTokensForCurrent();
  }

  selectOption(option: string): void {
    if (this.answered()) return;
    this.gradeAnswer(option);
  }

  placeBuilderTile(tile: { uid: number; text: string }): void {
    if (this.answered()) return;
    this.bankTokens.update((list) => list.filter((t) => t.uid !== tile.uid));
    this.placedTokens.update((list) => [...list, tile]);
  }

  removeBuilderTile(tile: { uid: number; text: string }): void {
    if (this.answered()) return;
    this.placedTokens.update((list) => list.filter((t) => t.uid !== tile.uid));
    this.bankTokens.update((list) => [...list, tile]);
  }

  resetBuilderTiles(): void {
    if (this.answered()) return;
    this.bankTokens.update((list) => [...list, ...this.placedTokens()]);
    this.placedTokens.set([]);
  }

  submitBuilderTiles(): void {
    if (this.answered() || this.bankTokens().length > 0) return;
    const answer = this.placedTokens().map((t) => t.text).join(' ');
    this.gradeAnswer(answer);
  }

  nextQuestion(): void {
    const nextIdx = this.currentIndex() + 1;
    if (nextIdx >= this.questions().length) {
      this.summaryData.set({
        gameTitle: `Numbers & Counters Lab · ${this.activeTabLabel()}`,
        totalQuestions: this.questions().length,
        correctCount: this.correctCount(),
        wrongCount: this.wrongCount(),
        bestStreak: this.bestStreak(),
        missedIds: [],
      });
      return;
    }

    this.currentIndex.set(nextIdx);
    this.selectedAnswer.set(null);
    this.setupBuilderTokensForCurrent();
  }

  optionClass(opt: string, q: LabQuestion): string {
    const base =
      'flex items-center gap-3 p-3 sm:p-4 min-h-[48px] rounded-sm border text-left transition cursor-pointer disabled:cursor-default ';
    if (!this.answered()) {
      return (
        base +
        'border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] hover:border-teal-700 dark:hover:border-teal-400 hover:bg-teal-50/40 dark:hover:bg-teal-950/20'
      );
    }
    if (opt === q.correctAnswer) {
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

  optionBadgeClass(opt: string, q: LabQuestion): string {
    if (!this.answered()) {
      return 'border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-400';
    }
    if (opt === q.correctAnswer) return 'border-emerald-600 bg-emerald-600 text-white';
    if (opt === this.selectedAnswer()) return 'border-red-600 bg-red-600 text-white';
    return 'border-[#d6d0c4] dark:border-[#343b46] text-stone-400';
  }

  private setupBuilderTokensForCurrent(): void {
    const q = this.currentQuestion();
    this.placedTokens.set([]);
    if (!q?.builderTokens) {
      this.bankTokens.set([]);
      return;
    }
    let uid = 1;
    const tiles = q.builderTokens.map((text) => ({ uid: uid++, text }));
    this.bankTokens.set(this.nlp.shuffle(tiles));
  }

  private gradeAnswer(answer: string): void {
    const q = this.currentQuestion();
    if (!q) return;

    this.selectedAnswer.set(answer);
    const correct = answer === q.correctAnswer;

    if (q.linkedKoreanKey) {
      const matched = this.vocabData
        .entries()
        .find((e) => e.baseKorean === q.linkedKoreanKey || e.korean === q.linkedKoreanKey);
      if (matched) {
        this.progress.recordResult(matched.id, correct);
      }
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
    }

    if (this.progress.settings().autoPlayAudio) {
      this.speech.speakByMode(
        q.linkedKoreanKey || q.correctAnswer,
        q.speakText,
        this.progress.settings().audioReadMode
      );
    }
  }
}

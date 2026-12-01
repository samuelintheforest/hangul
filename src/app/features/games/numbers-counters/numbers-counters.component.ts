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
import { StudyHeaderComponent } from '../../../shared/components/study-header.component';

type LabTab = 'drag-match' | 'classifier' | 'shortened' | 'builder';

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

interface MatchPair {
  id: string;
  korean: string;
  meaning: string;
  hint: string;
  speakText: string;
}

interface DragBoard {
  title: string;
  subtitle: string;
  pairs: MatchPair[];
  shuffledTiles: MatchPair[];
}

interface ClassifierSpec {
  unit: string;
  english: string;
  system: 'Native Korean (하나, 둘...)' | 'Sino-Korean (일, 이...)';
  rule: string;
  example: string;
}

const MATCH_DECKS: { title: string; subtitle: string; items: Omit<MatchPair, 'id'>[] }[] = [
  {
    title: 'Native Korean Numbers ↔ Values',
    subtitle: 'Drag each Native Korean number onto its matching value (or tap tile → tap slot)',
    items: [
      { korean: '하나', meaning: '1 (Native)', hint: 'Used for counting & hours', speakText: '하나' },
      { korean: '둘', meaning: '2 (Native)', hint: 'Shortens to 두 before counters', speakText: '둘' },
      { korean: '셋', meaning: '3 (Native)', hint: 'Shortens to 세 before counters', speakText: '셋' },
      { korean: '넷', meaning: '4 (Native)', hint: 'Shortens to 네 before counters', speakText: '넷' },
      { korean: '다섯', meaning: '5 (Native)', hint: 'Stays 다섯 before counters', speakText: '다섯' },
      { korean: '여섯', meaning: '6 (Native)', hint: 'Stays 여섯 before counters', speakText: '여섯' },
      { korean: '일곱', meaning: '7 (Native)', hint: '7 o’clock = 일곱 시', speakText: '일곱' },
      { korean: '여덟', meaning: '8 (Native)', hint: '8 items = 여덟 개', speakText: '여덟' },
      { korean: '아홉', meaning: '9 (Native)', hint: '9 o’clock = 아홉 시', speakText: '아홉' },
      { korean: '열', meaning: '10 (Native)', hint: '10 chairs = 의자 열 개', speakText: '열' },
      { korean: '스물', meaning: '20 (Native)', hint: 'Shortens to 스무 before 살', speakText: '스물' },
    ],
  },
  {
    title: 'Sino-Korean Numbers ↔ Values',
    subtitle: 'Drag each Sino-Korean number onto its matching number',
    items: [
      { korean: '일', meaning: '1 (Sino)', hint: '1st floor = 일 층', speakText: '일' },
      { korean: '이', meaning: '2 (Sino)', hint: 'February = 이월', speakText: '이' },
      { korean: '삼', meaning: '3 (Sino)', hint: '3rd floor = 삼 층', speakText: '삼' },
      { korean: '사', meaning: '4 (Sino)', hint: 'April = 사월', speakText: '사' },
      { korean: '오', meaning: '5 (Sino)', hint: '5th floor = 오 층', speakText: '오' },
      { korean: '십', meaning: '10 (Sino)', hint: '10 minutes = 십 분', speakText: '십' },
      { korean: '십사', meaning: '14 (Sino)', hint: '14th day = 십사 일', speakText: '십사' },
      { korean: '오십', meaning: '50 (Sino)', hint: 'Page 50 = 오십 쪽', speakText: '오십' },
      { korean: '백', meaning: '100 (Sino)', hint: 'Bus 100 = 백 번', speakText: '백' },
      { korean: '천', meaning: '1,000 (Sino)', hint: '1,000 won = 천 원', speakText: '천' },
    ],
  },
  {
    title: 'Korean Counters ↔ Concepts',
    subtitle: 'Match each counter character to what it counts',
    items: [
      { korean: '권', meaning: 'Books / Notebooks', hint: '책 두 권', speakText: '책 두 권' },
      { korean: '마리', meaning: 'Animals / Cats / Fish', hint: '고양이 두 마리', speakText: '고양이 두 마리' },
      { korean: '명', meaning: 'People / Students', hint: '학생 다섯 명', speakText: '학생 다섯 명' },
      { korean: '장', meaning: 'Flat sheets / Photos', hint: '사진 세 장', speakText: '사진 세 장' },
      { korean: '병', meaning: 'Bottles (water, juice)', hint: '물 한 병', speakText: '물 한 병' },
      { korean: '잔', meaning: 'Cups / Glasses', hint: '커피 두 잔', speakText: '커피 두 잔' },
      { korean: '층', meaning: 'Building floors', hint: '삼 층', speakText: '삼 층' },
      { korean: '쪽', meaning: 'Book pages', hint: '오십 쪽', speakText: '오십 쪽' },
      { korean: '원', meaning: 'Korean won (money)', hint: '천 원', speakText: '천 원' },
      { korean: '살', meaning: 'Years of age', hint: '스무 살', speakText: '스무 살' },
    ],
  },
  {
    title: 'Short Pre-Counter Forms ↔ Phrases',
    subtitle: 'Drop the shortened Native Korean number into its matching phrase',
    items: [
      { korean: '한', meaning: '___ 병 (1 bottle)', hint: '하나 → 한', speakText: '물 한 병' },
      { korean: '두', meaning: '___ 마리 (2 cats)', hint: '둘 → 두', speakText: '고양이 두 마리' },
      { korean: '세', meaning: '___ 장 (3 photos)', hint: '셋 → 세', speakText: '사진 세 장' },
      { korean: '네', meaning: '___ 시 (4 o’clock)', hint: '넷 → 네', speakText: '네 시' },
      { korean: '스무', meaning: '___ 살 (20 yrs old)', hint: '스물 → 스무', speakText: '스무 살' },
      { korean: '열한', meaning: '___ 시 (11 o’clock)', hint: '열하나 → 열한', speakText: '열한 시' },
      { korean: '열두', meaning: '___ 시 (12 o’clock)', hint: '열둘 → 열두', speakText: '열두 시' },
    ],
  },
];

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
  { full: '열하나', short: '열한', phraseBefore: '지금', counter: '시예요', en: 'It is 11 o’clock now', wrong: ['열하나', '십일', '두'] },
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
  imports: [StudyHeaderComponent, AudioButtonComponent, SessionSummaryComponent, HangulWriteInputComponent],
  template: `
    <div class="h-dvh max-h-dvh bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100 flex flex-col overflow-hidden">
      <app-study-header
        title="Numbers & Counters Lab"
        [currentIndex]="currentIndex()"
        [total]="totalItems()"
        [score]="correctCount()"
        [streak]="streak()"
      />

      <main class="flex-1 min-h-0 overflow-y-auto overscroll-contain max-w-2xl w-full mx-auto px-3 sm:px-4 py-3 sm:py-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col">
        <!-- 4 Interactive Mini-Drill Tabs -->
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
        } @else if (activeTab() === 'drag-match' && currentBoard(); as board) {
          <!-- TAB 1: INTERACTIVE DRAG & DROP / TAP-TO-PAIR BOARD -->
          <div class="my-auto w-full rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-xs font-mono font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                  {{ board.title }}
                </div>
                <p class="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  {{ board.subtitle }}
                </p>
              </div>
              <span class="text-xs font-mono font-semibold px-2 py-1 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] tabular-nums">
                {{ matchedCount() }}/{{ board.pairs.length }} paired
              </span>
            </div>

            <!-- Draggable Korean Tiles Tray -->
            <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/80 dark:bg-[#131518] p-3">
              <div class="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-2">
                Korean Characters (drag to slot or tap to select)
              </div>
              <div class="flex flex-wrap gap-2 min-h-11">
                @for (tile of unmatchedTiles(); track tile.id) {
                  <button
                    type="button"
                    draggable="true"
                    (dragstart)="onTileDragStart(tile.id, $event)"
                    (dragend)="onDragEnd()"
                    (click)="selectDragTile(tile.id)"
                    [class]="dragTileClass(tile.id)"
                  >
                    <span class="hangul text-lg font-bold">{{ tile.korean }}</span>
                  </button>
                }
                @if (unmatchedTiles().length === 0) {
                  <span class="text-xs font-mono text-emerald-700 dark:text-emerald-400 py-2">
                    All pairs matched!
                  </span>
                }
              </div>
            </div>

            <!-- Target Drop Slots -->
            <div class="space-y-2">
              @for (slot of board.pairs; track slot.id) {
                <div
                  (dragover)="onSlotDragOver(slot.id, $event)"
                  (dragleave)="onSlotDragLeave(slot.id)"
                  (drop)="onSlotDrop(slot.id, $event)"
                  (click)="onSlotTap(slot.id)"
                  [class]="dropSlotClass(slot.id)"
                >
                  <div class="min-w-0 flex-1">
                    <div class="text-sm font-semibold text-stone-900 dark:text-stone-100">
                      {{ slot.meaning }}
                    </div>
                    @if (isSlotMatched(slot.id)) {
                      <div class="text-[11px] text-emerald-800 dark:text-emerald-300 mt-0.5">
                        {{ slot.hint }}
                      </div>
                    }
                  </div>

                  <div class="shrink-0 flex items-center gap-2">
                    @if (isSlotMatched(slot.id)) {
                      <span class="hangul px-3 py-1 rounded-sm bg-emerald-600 text-white font-bold text-base">
                        {{ slot.korean }}
                      </span>
                      <app-audio-button [text]="slot.speakText" size="sm" />
                    } @else {
                      <span class="px-3 py-1.5 rounded-sm border border-dashed border-[#b8b0a2] dark:border-[#434b57] text-xs font-mono text-stone-400 dark:text-stone-500">
                        {{ selectedTileId() ? 'Tap to drop here' : 'Drop here' }}
                      </span>
                    }
                  </div>
                </div>
              }
            </div>

            @if (boardComplete()) {
              <div class="pt-2 flex justify-end animate-pop">
                <button
                  type="button"
                  (click)="nextBoard()"
                  class="w-full sm:w-auto px-5 py-2.5 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition cursor-pointer"
                >
                  {{ currentIndex() + 1 >= dragBoards().length ? 'See Results' : 'Next Board (Enter)' }}
                </button>
              </div>
            }
          </div>
        } @else if (currentQuestion(); as q) {
          <!-- TABS 2, 3, 4 -->
          <div class="my-auto w-full rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6">
            <!-- Top Row -->
            <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
              <span class="text-[11px] font-mono font-medium px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-teal-800 dark:text-teal-300">
                {{ activeTabLabel() }}
              </span>

              <div class="flex items-center gap-2">
                @if (activeTab() === 'shortened') {
                  <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-0.5">
                    <button
                      type="button"
                      (click)="setWriteMode(false)"
                      [class]="
                        !writeMode()
                          ? 'px-2 py-0.5 rounded-xs text-[11px] font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                          : 'px-2 py-0.5 rounded-xs text-[11px] font-semibold text-stone-500 dark:text-stone-400 cursor-pointer'
                      "
                    >
                      Choice
                    </button>
                    <button
                      type="button"
                      (click)="setWriteMode(true)"
                      [class]="
                        writeMode()
                          ? 'px-2 py-0.5 rounded-xs text-[11px] font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                          : 'px-2 py-0.5 rounded-xs text-[11px] font-semibold text-stone-500 dark:text-stone-400 cursor-pointer'
                      "
                    >
                      Write
                    </button>
                  </div>
                }

                @if (activeTab() === 'builder') {
                  <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-0.5">
                    @for (bm of builderModes; track bm.value) {
                      <button
                        type="button"
                        (click)="setBuilderMode(bm.value)"
                        [class]="
                          builderMode() === bm.value
                            ? 'px-2 py-0.5 rounded-xs text-[11px] font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                            : 'px-2 py-0.5 rounded-xs text-[11px] font-semibold text-stone-500 dark:text-stone-400 cursor-pointer'
                        "
                      >
                        {{ bm.label }}
                      </button>
                    }
                  </div>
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

            <!-- Builder Tile / Drag Mode -->
            @if (activeTab() === 'builder' && builderMode() === 'tiles') {
              <div class="mt-5 space-y-4">
                <div
                  (dragover)="onBuilderZoneDragOver($event)"
                  (drop)="onBuilderZoneDrop($event)"
                  class="min-h-16 rounded-sm border-2 border-dashed border-[#c8c1b4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] p-3 flex flex-wrap items-center justify-center gap-2"
                >
                  @if (placedTokens().length === 0) {
                    <span class="text-xs text-stone-400">Drag or tap Korean tiles here in order...</span>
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
                      [draggable]="!answered()"
                      (dragstart)="onBuilderTileDragStart(t.uid, $event)"
                      [disabled]="answered()"
                      (click)="placeBuilderTile(t)"
                      class="hangul px-3.5 py-2 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] font-bold text-lg hover:border-teal-700 transition cursor-grab active:cursor-grabbing disabled:opacity-50"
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
            } @else if (
              (activeTab() === 'shortened' && writeMode()) ||
              (activeTab() === 'builder' && builderMode() === 'write')
            ) {
              <!-- Write Korean Mode -->
              <div class="mt-5">
                <app-hangul-write-input
                  #writeInput
                  [expected]="q.correctAnswer"
                  [placeholder]="
                    activeTab() === 'shortened'
                      ? 'Write shortened number (e.g. 한, 두, 스무)...'
                      : 'Write full Korean phrase...'
                  "
                  [answered]="answered()"
                  (submitted)="onWriteSubmit($event)"
                />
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
export class NumbersCountersComponent implements OnDestroy {
  private readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
  private readonly nlp = inject(KoreanNlpService);
  private readonly speech = inject(SpeechService);

  private readonly writeInput = viewChild<HangulWriteInputComponent>('writeInput');

  protected readonly tabs: { id: LabTab; label: string }[] = [
    { id: 'drag-match', label: '1. Drag & Match' },
    { id: 'classifier', label: '2. Native vs Sino' },
    { id: 'shortened', label: '3. 한/두/세/네/스무' },
    { id: 'builder', label: '4. Phrase Builder' },
  ];

  protected readonly builderModes: { value: 'choice' | 'tiles' | 'write'; label: string }[] = [
    { value: 'tiles', label: 'Drag Tiles' },
    { value: 'choice', label: '4-Choice' },
    { value: 'write', label: 'Write' },
  ];

  protected readonly activeTab = signal<LabTab>('drag-match');
  protected readonly builderMode = signal<'choice' | 'tiles' | 'write'>('tiles');
  protected readonly writeMode = signal<boolean>(false);

  // Drag & Match Board State
  protected readonly dragBoards = signal<DragBoard[]>([]);
  protected readonly matchedPairIds = signal<string[]>([]);
  protected readonly selectedTileId = signal<string | null>(null);
  protected readonly dragOverSlotId = signal<string | null>(null);
  protected readonly wrongShakeSlotId = signal<string | null>(null);
  private draggedTileId: string | null = null;
  private draggedBuilderUid: number | null = null;

  // Quiz Questions State (tabs 2-4)
  protected readonly questions = signal<LabQuestion[]>([]);
  protected readonly currentIndex = signal<number>(0);
  protected readonly selectedAnswer = signal<string | null>(null);
  protected readonly gradeCorrect = signal<boolean | null>(null);

  protected readonly placedTokens = signal<{ uid: number; text: string }[]>([]);
  protected readonly bankTokens = signal<{ uid: number; text: string }[]>([]);

  protected readonly correctCount = signal<number>(0);
  protected readonly wrongCount = signal<number>(0);
  protected readonly streak = signal<number>(0);
  protected readonly bestStreak = signal<number>(0);
  protected readonly summaryData = signal<SessionSummaryData | null>(null);

  protected readonly currentBoard = computed(() => this.dragBoards()[this.currentIndex()] ?? null);
  protected readonly unmatchedTiles = computed(() => {
    const board = this.currentBoard();
    if (!board) return [];
    const done = new Set(this.matchedPairIds());
    return board.shuffledTiles.filter((t) => !done.has(t.id));
  });
  protected readonly matchedCount = computed(() => this.matchedPairIds().length);
  protected readonly boardComplete = computed(() => {
    const board = this.currentBoard();
    return board !== null && this.matchedPairIds().length >= board.pairs.length;
  });

  protected readonly currentQuestion = computed(() => this.questions()[this.currentIndex()] ?? null);
  protected readonly totalItems = computed(() =>
    this.activeTab() === 'drag-match' ? this.dragBoards().length : this.questions().length
  );
  protected readonly answered = computed(() => this.selectedAnswer() !== null);
  protected readonly isCorrect = computed(() => this.gradeCorrect() === true);

  protected readonly activeTabLabel = computed(
    () => this.tabs.find((t) => t.id === this.activeTab())?.label ?? ''
  );

  constructor() {
    this.startDrill();
  }

  ngOnDestroy(): void {
    this.speech.stop();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (this.summaryData()) return;
    const isInputFocused = (event.target as HTMLElement | null)?.tagName === 'INPUT';

    if (this.activeTab() === 'drag-match') {
      if (event.key === 'Enter' && this.boardComplete()) {
        event.preventDefault();
        this.nextBoard();
      }
      return;
    }

    const q = this.currentQuestion();
    if (!q) return;

    const usingChoice =
      this.activeTab() === 'classifier' ||
      (this.activeTab() === 'shortened' && !this.writeMode()) ||
      (this.activeTab() === 'builder' && this.builderMode() === 'choice');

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
      } else if (
        this.activeTab() === 'builder' &&
        this.builderMode() === 'tiles' &&
        this.bankTokens().length === 0
      ) {
        event.preventDefault();
        this.submitBuilderTiles();
      }
    } else if (!isInputFocused && event.key.toLowerCase() === 'r' && this.answered()) {
      event.preventDefault();
      this.speech.speakByMode(
        q.linkedKoreanKey || q.correctAnswer,
        q.speakText,
        this.progress.settings().audioReadMode
      );
    } else if (!isInputFocused && event.key.toLowerCase() === 'h' && !this.answered()) {
      event.preventDefault();
      this.writeInput()?.revealNextChar();
    }
  }

  selectTab(tab: LabTab): void {
    this.activeTab.set(tab);
    this.startDrill();
  }

  setWriteMode(enabled: boolean): void {
    if (enabled === this.writeMode()) return;
    const wasAnswered = this.answered();
    this.writeMode.set(enabled);
    if (wasAnswered) {
      this.nextQuestion();
      return;
    }
    this.selectedAnswer.set(null);
    this.gradeCorrect.set(null);
    this.writeInput()?.reset(enabled);
  }

  setBuilderMode(mode: 'choice' | 'tiles' | 'write'): void {
    if (mode === this.builderMode()) return;
    const wasAnswered = this.answered();
    this.builderMode.set(mode);
    if (wasAnswered) {
      this.nextQuestion();
      return;
    }
    this.selectedAnswer.set(null);
    this.gradeCorrect.set(null);
    this.writeInput()?.reset(mode === 'write');
    this.setupBuilderTokensForCurrent();
  }

  startDrill(): void {
    const tab = this.activeTab();
    const prefCount = this.progress.settings().sessionCardCount;
    const limitFor = (maxLen: number) => (prefCount > 0 ? Math.min(prefCount, maxLen) : maxLen);

    this.currentIndex.set(0);
    this.selectedAnswer.set(null);
    this.gradeCorrect.set(null);
    this.correctCount.set(0);
    this.wrongCount.set(0);
    this.streak.set(0);
    this.bestStreak.set(0);
    this.summaryData.set(null);
    this.matchedPairIds.set([]);
    this.selectedTileId.set(null);
    this.dragOverSlotId.set(null);
    this.writeInput()?.reset();

    if (tab === 'drag-match') {
      const boards: DragBoard[] = this.nlp.shuffle(MATCH_DECKS).map((deck, dIdx) => {
        const picked = this.nlp.shuffle(deck.items).slice(0, 5);
        const pairs: MatchPair[] = picked.map((item, pIdx) => ({
          ...item,
          id: `b${dIdx}_p${pIdx}_${item.korean}`,
        }));
        return {
          title: deck.title,
          subtitle: deck.subtitle,
          pairs,
          shuffledTiles: this.nlp.shuffle(pairs),
        };
      });
      this.dragBoards.set(boards);
      this.questions.set([]);
      return;
    }

    this.dragBoards.set([]);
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
    this.setupBuilderTokensForCurrent();
  }

  // --- Drag & Drop / Tap-to-Pair Handlers ---
  onTileDragStart(tileId: string, event: DragEvent): void {
    this.draggedTileId = tileId;
    this.selectedTileId.set(tileId);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', tileId);
    }
  }

  onDragEnd(): void {
    this.draggedTileId = null;
    this.dragOverSlotId.set(null);
  }

  selectDragTile(tileId: string): void {
    this.selectedTileId.update((prev) => (prev === tileId ? null : tileId));
  }

  onSlotDragOver(slotId: string, event: DragEvent): void {
    if (this.isSlotMatched(slotId)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    this.dragOverSlotId.set(slotId);
  }

  onSlotDragLeave(slotId: string): void {
    if (this.dragOverSlotId() === slotId) {
      this.dragOverSlotId.set(null);
    }
  }

  onSlotDrop(slotId: string, event: DragEvent): void {
    event.preventDefault();
    this.dragOverSlotId.set(null);
    const tileId = event.dataTransfer?.getData('text/plain') || this.draggedTileId || this.selectedTileId();
    if (tileId) {
      this.attemptPairMatch(tileId, slotId);
    }
    this.draggedTileId = null;
  }

  onSlotTap(slotId: string): void {
    const tileId = this.selectedTileId();
    if (!tileId || this.isSlotMatched(slotId)) return;
    this.attemptPairMatch(tileId, slotId);
  }

  isSlotMatched(slotId: string): boolean {
    return this.matchedPairIds().includes(slotId);
  }

  dragTileClass(tileId: string): string {
    const selected = this.selectedTileId() === tileId;
    const base =
      'px-3.5 py-2 rounded-sm border transition cursor-grab active:cursor-grabbing select-none ';
    return selected
      ? base + 'border-teal-700 dark:border-teal-400 bg-teal-700 text-white shadow-xs'
      : base + 'border-[#c8c1b4] dark:border-[#3c4350] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-900 dark:text-stone-100 hover:border-teal-700';
  }

  dropSlotClass(slotId: string): string {
    const base = 'flex items-center justify-between gap-3 rounded-sm border px-3.5 py-2.5 transition ';
    if (this.isSlotMatched(slotId)) {
      return base + 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/25';
    }
    if (this.wrongShakeSlotId() === slotId) {
      return base + 'border-red-600 bg-red-50 dark:bg-red-950/30 animate-shake';
    }
    if (this.dragOverSlotId() === slotId) {
      return base + 'border-teal-700 dark:border-teal-400 bg-teal-50/60 dark:bg-teal-950/30';
    }
    if (this.selectedTileId()) {
      return base + 'border-[#c8c1b4] dark:border-[#3c4350] bg-[#f4f1ea]/50 dark:bg-[#131518] cursor-pointer hover:border-teal-700';
    }
    return base + 'border-[#d6d0c4] dark:border-[#2e343d] bg-[#f4f1ea]/50 dark:bg-[#131518]';
  }

  nextBoard(): void {
    const nextIdx = this.currentIndex() + 1;
    if (nextIdx >= this.dragBoards().length) {
      this.summaryData.set({
        gameTitle: 'Numbers & Counters · Drag & Match',
        totalQuestions: this.correctCount() + this.wrongCount(),
        correctCount: this.correctCount(),
        wrongCount: this.wrongCount(),
        bestStreak: this.bestStreak(),
        missedIds: [],
      });
      return;
    }
    this.currentIndex.set(nextIdx);
    this.matchedPairIds.set([]);
    this.selectedTileId.set(null);
  }

  private attemptPairMatch(tileId: string, slotId: string): void {
    if (this.isSlotMatched(slotId)) return;
    const board = this.currentBoard();
    if (!board) return;

    if (tileId === slotId) {
      this.matchedPairIds.update((ids) => [...ids, slotId]);
      this.selectedTileId.set(null);
      this.correctCount.update((c) => c + 1);
      this.streak.update((s) => {
        const next = s + 1;
        if (next > this.bestStreak()) this.bestStreak.set(next);
        return next;
      });
      const pair = board.pairs.find((p) => p.id === slotId);
      if (pair && this.progress.settings().autoPlayAudio) {
        this.speech.speakByMode(pair.korean, pair.speakText, this.progress.settings().audioReadMode);
      }
    } else {
      this.wrongCount.update((w) => w + 1);
      this.streak.set(0);
      this.wrongShakeSlotId.set(slotId);
      setTimeout(() => {
        if (this.wrongShakeSlotId() === slotId) {
          this.wrongShakeSlotId.set(null);
        }
      }, 320);
    }
  }

  // --- Builder Drag & Choice Handlers ---
  onBuilderTileDragStart(uid: number, event: DragEvent): void {
    this.draggedBuilderUid = uid;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(uid));
    }
  }

  onBuilderZoneDragOver(event: DragEvent): void {
    if (this.answered()) return;
    event.preventDefault();
  }

  onBuilderZoneDrop(event: DragEvent): void {
    if (this.answered()) return;
    event.preventDefault();
    const uid = Number(event.dataTransfer?.getData('text/plain')) || this.draggedBuilderUid;
    this.draggedBuilderUid = null;
    const tile = this.bankTokens().find((t) => t.uid === uid);
    if (tile) {
      this.placeBuilderTile(tile);
    }
  }

  selectOption(option: string): void {
    if (this.answered()) return;
    this.gradeAnswer(option, option === this.currentQuestion()?.correctAnswer);
  }

  onWriteSubmit(event: WriteSubmitEvent): void {
    if (this.answered()) return;
    this.gradeAnswer(event.value, event.correct);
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
    this.gradeAnswer(answer, answer === this.currentQuestion()?.correctAnswer);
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
    this.gradeCorrect.set(null);
    const shouldFocus =
      (this.activeTab() === 'shortened' && this.writeMode()) ||
      (this.activeTab() === 'builder' && this.builderMode() === 'write');
    this.writeInput()?.reset(shouldFocus);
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

  private gradeAnswer(answer: string, correct: boolean): void {
    const q = this.currentQuestion();
    if (!q) return;

    this.selectedAnswer.set(answer);
    this.gradeCorrect.set(correct);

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

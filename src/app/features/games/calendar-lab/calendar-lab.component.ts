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
import {
  CALENDAR_TIMELINE_TERMS,
  DATE_DRILL_BANK,
  DateDrillSpec,
  MONTHS_SPECS,
  WEEKDAYS_SPECS,
  sinoNumberToKorean,
} from './calendar-data';

type CalendarTab = 'visual' | 'drag' | 'drill';
type VisualRefSubTab = 'durations' | 'relative' | 'weekdays';

interface CalendarDragTile {
  id: string;
  korean: string;
  speakText: string;
}

interface CalendarDropSlot {
  id: string;
  label: string;
  subLabel?: string;
  korean: string;
  hint: string;
  speakText: string;
}

interface DateQuestion {
  spec: DateDrillSpec;
  options: string[];
}

@Component({
  selector: 'app-calendar-lab',
  standalone: true,
  imports: [StudyHeaderComponent, AudioButtonComponent, SessionSummaryComponent, HangulWriteInputComponent],
  template: `
    <div class="h-dvh max-h-dvh bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100 flex flex-col overflow-hidden">
      <app-study-header
        title="Calendar & Date Studio"
        [currentIndex]="activeTab() === 'visual' ? 0 : currentIndex()"
        [total]="activeTab() === 'visual' ? 0 : activeTab() === 'drag' ? 4 : drillQuestions().length"
        [score]="correctCount()"
        [streak]="streak()"
      />

      <main class="flex-1 min-h-0 overflow-y-auto overscroll-contain max-w-3xl w-full mx-auto px-3 sm:px-4 py-3 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col">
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

        <!-- =========================================================
             TAB 1: VISUAL CALENDAR EXPLORER
             ========================================================= -->
        @if (activeTab() === 'visual') {
          <div class="space-y-4 pb-4">
            <!-- Interactive Calendar Card -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-5 space-y-4">
              <!-- Year + Month Controls -->
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-1.5">
                  @for (yr of yearPresets; track yr.year) {
                    <button
                      type="button"
                      (click)="selectYear(yr.year)"
                      [class]="
                        selectedYear() === yr.year
                          ? 'px-2.5 py-1.5 rounded-sm text-xs font-mono font-bold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                          : 'px-2.5 py-1.5 rounded-sm text-xs font-mono font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-stone-600 dark:text-stone-300 hover:border-teal-700 cursor-pointer'
                      "
                    >
                      {{ yr.year }} <span class="hangul opacity-80">({{ yr.tag }})</span>
                    </button>
                  }
                </div>

                <div class="flex items-center gap-2 text-xs font-mono">
                  <span class="hangul font-bold text-teal-800 dark:text-teal-300">
                    {{ yearKoreanReading() }}
                  </span>
                  <app-audio-button [text]="yearKoreanReading()" size="sm" />
                </div>
              </div>

              <!-- 12-Month Strip (Highlights Irregular 6월 유월 & 10월 시월) -->
              <div class="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                @for (m of months; track m.num) {
                  <button
                    type="button"
                    (click)="selectMonth(m.num)"
                    [class]="monthButtonClass(m.num, !!m.irregular)"
                  >
                    <div class="flex items-center justify-between text-[10px] font-mono opacity-80">
                      <span>{{ m.num }}월</span>
                      <span>{{ m.shortEn }}</span>
                    </div>
                    <div class="hangul text-sm font-bold leading-tight">
                      {{ m.korean }}
                    </div>
                  </button>
                }
              </div>

              <!-- Authentic 7-Column Calendar Grid -->
              <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] overflow-hidden">
                <!-- Clickable Korean Days of the Week Header -->
                <div class="grid grid-cols-7 bg-[#ebe6dc] dark:bg-[#131518] border-b border-[#d6d0c4] dark:border-[#343b46]">
                  @for (wd of weekdays; track wd.indexSun0) {
                    <button
                      type="button"
                      (click)="speakText(wd.korean)"
                      class="py-2 px-1 text-center hover:bg-teal-700/10 transition cursor-pointer border-r last:border-r-0 border-[#d6d0c4] dark:border-[#2e343d]"
                      [title]="wd.english + ' (' + wd.element + ') — tap to hear'"
                    >
                      <div
                        class="text-[10px] font-mono uppercase"
                        [class]="wd.indexSun0 === 0 ? 'text-red-700 dark:text-red-400 font-bold' : wd.indexSun0 === 6 ? 'text-teal-800 dark:text-teal-300 font-bold' : 'text-stone-500'"
                      >
                        {{ wd.shortEn }}
                      </div>
                      <div class="hangul text-xs sm:text-sm font-bold leading-tight">
                        {{ wd.stem }}<span class="hidden sm:inline">요일</span>
                      </div>
                    </button>
                  }
                </div>

                <!-- Day Cells -->
                <div class="grid grid-cols-7 bg-[#fdfbf7] dark:bg-[#1b1f24]">
                  @for (cell of calendarCells(); track cell.key) {
                    @if (cell.day === null) {
                      <div class="h-10 sm:h-12 border-r border-b border-[#e5dfd4] dark:border-[#262b33] bg-[#f4f1ea]/50 dark:bg-[#131518]/40"></div>
                    } @else {
                      <button
                        type="button"
                        (click)="selectDay(cell.day)"
                        [class]="calendarCellClass(cell.day, cell.dayOfWeek)"
                      >
                        <span class="text-xs sm:text-sm font-mono font-bold">{{ cell.day }}</span>
                        @if (cell.day === selectedDay()) {
                          <span class="hangul text-[9px] font-bold leading-none">오늘</span>
                        } @else if (cell.day === selectedDay() - 1) {
                          <span class="hangul text-[9px] opacity-75 leading-none">어제</span>
                        } @else if (cell.day === selectedDay() + 1) {
                          <span class="hangul text-[9px] opacity-75 leading-none">내일</span>
                        }
                      </button>
                    }
                  }
                </div>
              </div>

              <!-- Live Full Spoken Korean Date Card -->
              <div class="rounded-sm border border-teal-700/40 bg-teal-50/50 dark:bg-teal-950/25 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="space-y-1">
                  <div class="text-[11px] font-mono font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                    Full Korean Date ({{ selectedYear() }}-{{ selectedMonth() }}-{{ selectedDay() }})
                  </div>
                  <div class="hangul text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100">
                    {{ fullDateReading() }}
                  </div>
                  <div class="text-xs text-stone-600 dark:text-stone-400">
                    Selected: <strong>{{ selectedMonthMeta().english }} {{ selectedDay() }}, {{ selectedYear() }} ({{ selectedWeekdayMeta().english }})</strong>
                    @if (selectedMonthMeta().irregular) {
                      · <span class="text-amber-800 dark:text-amber-300 font-semibold">Irregular month name: {{ selectedMonthMeta().korean }}</span>
                    }
                  </div>
                </div>
                <app-audio-button [text]="fullDateReading()" size="md" label="Speak Date" />
              </div>
            </section>

            <!-- Reference Sub-Panel: Number of Months vs Month Names / Relative / Weekdays -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-5 space-y-3">
              <div class="flex flex-wrap items-center gap-1.5">
                @for (sub of visualSubTabs; track sub.id) {
                  <button
                    type="button"
                    (click)="visualSubTab.set(sub.id)"
                    [class]="
                      visualSubTab() === sub.id
                        ? 'px-3 py-1.5 rounded-sm text-xs font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                        : 'px-3 py-1.5 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300 cursor-pointer'
                    "
                  >
                    {{ sub.label }}
                  </button>
                }
              </div>

              @if (visualSubTab() === 'durations') {
                <div class="space-y-2.5">
                  <p class="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                    <strong>Month name (<span class="hangul">월</span>)</strong> uses Sino numbers, while <strong>Number of months (<span class="hangul">달</span> / <span class="hangul">개월</span>)</strong> counts duration! Tap any card to listen:
                  </p>
                  <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                    @for (m of months; track m.num) {
                      <button
                        type="button"
                        (click)="speakText(m.korean + '. ' + m.durationNative)"
                        class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] hover:border-teal-700 p-2.5 text-left transition cursor-pointer"
                      >
                        <div class="flex items-center justify-between text-[10px] font-mono text-stone-500">
                          <span>{{ m.english }}</span>
                          <span>{{ m.num }} mo</span>
                        </div>
                        <div class="hangul font-bold text-sm text-teal-800 dark:text-teal-300 mt-0.5">
                          {{ m.num }}월 = {{ m.korean }}
                        </div>
                        <div class="hangul text-xs text-amber-800 dark:text-amber-300 font-semibold">
                          {{ m.durationNative }} · {{ m.durationSino }}
                        </div>
                      </button>
                    }
                  </div>
                </div>
              } @else if (visualSubTab() === 'relative') {
                <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  @for (term of timelineTerms; track term.id) {
                    <button
                      type="button"
                      (click)="speakText(term.korean)"
                      class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] hover:border-teal-700 p-3 text-left transition cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div class="min-w-0">
                        <div class="text-[10px] font-mono uppercase text-stone-500">{{ term.group }} · {{ term.english }}</div>
                        <div class="hangul font-bold text-base">{{ term.korean }}</div>
                        <div class="text-[11px] text-stone-500 dark:text-stone-400 truncate">{{ term.hint }}</div>
                      </div>
                      <span class="text-xs font-mono text-teal-700 dark:text-teal-300 shrink-0">♪</span>
                    </button>
                  }
                </div>
              } @else {
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  @for (wd of weekdays; track wd.indexSun0) {
                    <button
                      type="button"
                      (click)="speakText(wd.korean)"
                      class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] hover:border-teal-700 p-3 text-left transition cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div>
                        <div class="flex items-center gap-2">
                          <span class="hangul font-bold text-base text-teal-800 dark:text-teal-300">{{ wd.korean }}</span>
                          <span class="text-xs font-semibold">{{ wd.english }}</span>
                        </div>
                        <div class="text-xs text-stone-500 dark:text-stone-400">
                          Element: {{ wd.element }}
                          @if (wd.tip) { · {{ wd.tip }} }
                        </div>
                      </div>
                      <span class="text-xs font-mono text-teal-700 dark:text-teal-300">♪</span>
                    </button>
                  }
                </div>
              }
            </section>
          </div>
        } @else if (summaryData(); as summary) {
          <app-session-summary
            [summary]="summary"
            [allowMissedRetry]="false"
            (playAgain)="startRound()"
          />
        } @else if (activeTab() === 'drag') {
          <!-- =========================================================
               TAB 2: VISUAL CALENDAR DRAG & DROP PRACTICE
               ========================================================= -->
          <div class="my-auto w-full rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-xs font-mono font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                  {{ dragBoardTitle() }}
                </div>
                <p class="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  Drag tiles onto the matching spots in the visual calendar below (or tap tile → tap slot).
                </p>
              </div>
              <span class="text-xs font-mono font-semibold px-2 py-1 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] tabular-nums">
                {{ matchedIds().length }}/{{ currentBoardTotal() }} placed
              </span>
            </div>

            <!-- Shuffled Korean Tile Bank -->
            <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/80 dark:bg-[#131518] p-3">
              <div class="flex flex-wrap gap-2 min-h-10">
                @for (tile of unmatchedDragTiles(); track tile.id) {
                  <button
                    type="button"
                    draggable="true"
                    (dragstart)="onDragStart(tile.id, $event)"
                    (dragend)="onDragEnd()"
                    (click)="selectDragTile(tile.id)"
                    [class]="dragTileClass(tile.id)"
                  >
                    <span class="hangul text-sm sm:text-base font-bold">{{ tile.korean }}</span>
                  </button>
                }
                @if (unmatchedDragTiles().length === 0) {
                  <span class="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 py-1.5">
                    Visual calendar board complete!
                  </span>
                }
              </div>
            </div>

            <!-- BOARD 0: 7-Column Weekly Calendar Header Strip -->
            @if (currentIndex() === 0) {
              <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] overflow-hidden">
                <div class="bg-[#ebe6dc] dark:bg-[#131518] px-3 py-2 text-[11px] font-mono uppercase tracking-wider text-stone-500 border-b border-[#d6d0c4] dark:border-[#343b46]">
                  Visual Week Strip · Drop each Korean weekday into its column
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-7 gap-2 p-2.5 bg-[#f4f1ea]/40 dark:bg-[#131518]/40">
                  @for (wd of boardWeekdaySlots(); track wd.id) {
                    <div
                      (dragover)="onSlotDragOver(wd.id, $event)"
                      (dragleave)="onSlotDragLeave(wd.id)"
                      (drop)="onSlotDrop(wd.id, $event)"
                      (click)="onSlotTap(wd.id)"
                      [class]="calendarDropSlotClass(wd.id) + ' flex-col items-center text-center min-h-[82px] justify-center p-2'"
                    >
                      <div class="text-xs font-bold">{{ wd.label }}</div>
                      <div class="text-[10px] font-mono text-stone-500 mb-1.5">{{ wd.subLabel }}</div>
                      @if (isMatched(wd.id)) {
                        <span class="hangul px-2 py-0.5 rounded-xs bg-emerald-600 text-white text-xs font-bold">
                          {{ wd.korean }}
                        </span>
                      } @else {
                        <span class="px-2 py-0.5 rounded-xs border border-dashed border-[#b8b0a2] dark:border-[#434b57] text-[10px] font-mono text-stone-400">
                          Drop
                        </span>
                      }
                    </div>
                  }
                </div>
              </div>
            }

            <!-- BOARD 1: 12-Month Yearly Visual Calendar Grid -->
            @if (currentIndex() === 1) {
              <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] p-2.5 bg-[#f4f1ea]/40 dark:bg-[#131518]/40">
                <div class="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  @for (ms of boardMonthSlots(); track ms.id) {
                    <div
                      (dragover)="onSlotDragOver(ms.id, $event)"
                      (dragleave)="onSlotDragLeave(ms.id)"
                      (drop)="onSlotDrop(ms.id, $event)"
                      (click)="onSlotTap(ms.id)"
                      [class]="calendarDropSlotClass(ms.id) + ' flex-col items-stretch justify-between p-2.5 min-h-[72px]'"
                    >
                      <div class="flex items-center justify-between text-[11px] font-mono">
                        <span class="font-bold">{{ ms.label }}</span>
                        <span class="text-stone-500">{{ ms.subLabel }}</span>
                      </div>
                      <div class="mt-1.5 text-center">
                        @if (isMatched(ms.id)) {
                          <span class="hangul inline-block px-2 py-0.5 rounded-xs bg-emerald-600 text-white text-sm font-bold">
                            {{ ms.korean }}
                          </span>
                        } @else {
                          <span class="inline-block w-full py-1 rounded-xs border border-dashed border-[#b8b0a2] dark:border-[#434b57] text-[10px] font-mono text-stone-400">
                            Drop Month
                          </span>
                        }
                      </div>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- BOARD 2: Visual 3-Week Calendar with Highlighted Days & Week Bands -->
            @if (currentIndex() === 2) {
              <div class="space-y-3">
                <!-- 3-Week Visual Calendar Context -->
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] overflow-hidden text-xs">
                  <div class="grid grid-cols-7 bg-[#ebe6dc] dark:bg-[#131518] border-b border-[#d6d0c4] dark:border-[#343b46] text-center font-mono text-[10px] py-1 text-stone-500">
                    <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span>
                    <span class="text-teal-700 dark:text-teal-300 font-bold">Sat</span>
                    <span class="text-red-700 dark:text-red-400 font-bold">Sun</span>
                  </div>

                  <!-- Row 1: Last Week -->
                  <div class="flex items-center justify-between px-2.5 py-1.5 border-b border-[#e5dfd4] dark:border-[#262b33] bg-[#f4f1ea]/60 dark:bg-[#131518]/60">
                    <span class="font-mono text-[11px] text-stone-500">← Row 1: Past week band (1–7)</span>
                    <span class="text-[11px] font-semibold">Last week</span>
                  </div>

                  <!-- Row 2: This Week with Yesterday / Today / Tomorrow + Weekend -->
                  <div class="grid grid-cols-7 border-b border-[#e5dfd4] dark:border-[#262b33]">
                    <div class="p-1.5 text-center border-r border-[#e5dfd4] dark:border-[#262b33]">8<div class="text-[9px] text-stone-400">Mon</div></div>
                    <div class="p-1.5 text-center border-r border-[#e5dfd4] dark:border-[#262b33] bg-amber-50/70 dark:bg-amber-950/20">
                      9<div class="text-[9px] font-bold text-amber-800 dark:text-amber-300">Yesterday</div>
                    </div>
                    <div class="p-1.5 text-center border-r border-[#e5dfd4] dark:border-[#262b33] bg-teal-700 text-white">
                      10<div class="text-[9px] font-bold">TODAY</div>
                    </div>
                    <div class="p-1.5 text-center border-r border-[#e5dfd4] dark:border-[#262b33] bg-emerald-50/70 dark:bg-emerald-950/20">
                      11<div class="text-[9px] font-bold text-emerald-800 dark:text-emerald-300">Tomorrow</div>
                    </div>
                    <div class="p-1.5 text-center border-r border-[#e5dfd4] dark:border-[#262b33]">12<div class="text-[9px] text-stone-400">Fri</div></div>
                    <div class="p-1.5 text-center border-r border-[#e5dfd4] dark:border-[#262b33] bg-stone-200/70 dark:bg-stone-800/50">
                      13<div class="text-[9px] font-bold">Sat</div>
                    </div>
                    <div class="p-1.5 text-center bg-stone-200/70 dark:bg-stone-800/50">
                      14<div class="text-[9px] font-bold">Sun</div>
                    </div>
                  </div>

                  <!-- Row 3: Next Week -->
                  <div class="flex items-center justify-between px-2.5 py-1.5 bg-[#f4f1ea]/60 dark:bg-[#131518]/60">
                    <span class="font-mono text-[11px] text-stone-500">Row 3: Upcoming week band (15–21) →</span>
                    <span class="text-[11px] font-semibold">Next week</span>
                  </div>
                </div>

                <!-- Matching Calendar Timeline Drop Targets -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  @for (slot of boardTimelineSlots(); track slot.id) {
                    <div
                      (dragover)="onSlotDragOver(slot.id, $event)"
                      (dragleave)="onSlotDragLeave(slot.id)"
                      (drop)="onSlotDrop(slot.id, $event)"
                      (click)="onSlotTap(slot.id)"
                      [class]="calendarDropSlotClass(slot.id) + ' justify-between px-3 py-2.5'"
                    >
                      <div class="min-w-0">
                        <div class="text-xs sm:text-sm font-semibold">{{ slot.label }}</div>
                        @if (slot.subLabel) {
                          <div class="text-[10px] font-mono text-stone-500">{{ slot.subLabel }}</div>
                        }
                      </div>
                      <div class="shrink-0 flex items-center gap-1.5">
                        @if (isMatched(slot.id)) {
                          <span class="hangul px-2.5 py-1 rounded-xs bg-emerald-600 text-white text-xs font-bold">
                            {{ slot.korean }}
                          </span>
                          <app-audio-button [text]="slot.speakText" size="sm" />
                        } @else {
                          <span class="px-2.5 py-1 rounded-xs border border-dashed border-[#b8b0a2] dark:border-[#434b57] text-[10px] font-mono text-stone-400">
                            Drop
                          </span>
                        }
                      </div>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- BOARD 3: Years, Months & Number of Months Slots -->
            @if (currentIndex() === 3) {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                @for (slot of boardDurationSlots(); track slot.id) {
                  <div
                    (dragover)="onSlotDragOver(slot.id, $event)"
                    (dragleave)="onSlotDragLeave(slot.id)"
                    (drop)="onSlotDrop(slot.id, $event)"
                    (click)="onSlotTap(slot.id)"
                    [class]="calendarDropSlotClass(slot.id) + ' justify-between px-3 py-2.5'"
                  >
                    <div class="min-w-0">
                      <div class="text-xs sm:text-sm font-semibold">{{ slot.label }}</div>
                      @if (slot.subLabel) {
                        <div class="text-[10px] font-mono text-stone-500">{{ slot.subLabel }}</div>
                      }
                    </div>
                    <div class="shrink-0 flex items-center gap-1.5">
                      @if (isMatched(slot.id)) {
                        <span class="hangul px-2.5 py-1 rounded-xs bg-emerald-600 text-white text-xs font-bold">
                          {{ slot.korean }}
                        </span>
                        <app-audio-button [text]="slot.speakText" size="sm" />
                      } @else {
                        <span class="px-2.5 py-1 rounded-xs border border-dashed border-[#b8b0a2] dark:border-[#434b57] text-[10px] font-mono text-stone-400">
                          Drop
                        </span>
                      }
                    </div>
                  </div>
                }
              </div>
            }

            @if (isBoardComplete()) {
              <div class="pt-1 flex justify-end animate-pop">
                <button
                  type="button"
                  (click)="nextDragBoard()"
                  class="w-full sm:w-auto px-5 py-2.5 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition cursor-pointer"
                >
                  {{ currentIndex() + 1 >= 4 ? 'See Results' : 'Next Calendar Board (Enter)' }}
                </button>
              </div>
            }
          </div>
        } @else if (activeTab() === 'drill' && currentDrill(); as q) {
          <!-- =========================================================
               TAB 3: DATE & CALENDAR QUIZ (4-CHOICE OR WRITE KOREAN)
               ========================================================= -->
          <div class="my-auto w-full rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                Calendar &amp; Date Drill
              </span>

              <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-0.5">
                <button
                  type="button"
                  (click)="setDrillWriteMode(false)"
                  [class]="
                    !drillWriteMode()
                      ? 'px-2.5 py-1 rounded-xs text-[11px] font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-[11px] font-semibold text-stone-500 dark:text-stone-400 cursor-pointer'
                  "
                >
                  4-Choice
                </button>
                <button
                  type="button"
                  (click)="setDrillWriteMode(true)"
                  [class]="
                    drillWriteMode()
                      ? 'px-2.5 py-1 rounded-xs text-[11px] font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-[11px] font-semibold text-stone-500 dark:text-stone-400 cursor-pointer'
                  "
                >
                  Write Korean
                </button>
              </div>
            </div>

            <div class="text-center space-y-1.5 py-2">
              <p class="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400">
                {{ q.spec.subPrompt }}
              </p>
              <h2 class="text-2xl sm:text-3xl font-bold">{{ q.spec.prompt }}</h2>
            </div>

            @if (!drillWriteMode()) {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                @for (opt of q.options; track opt; let i = $index) {
                  <button
                    type="button"
                    [disabled]="answered()"
                    (click)="selectDrillOption(opt)"
                    [class]="drillOptionClass(opt, q.spec.correctKorean)"
                  >
                    <span
                      class="inline-flex items-center justify-center w-6 h-6 rounded-xs text-xs font-mono font-bold shrink-0 border"
                      [class]="drillBadgeClass(opt, q.spec.correctKorean)"
                    >
                      {{ i + 1 }}
                    </span>
                    <span class="hangul text-lg font-bold">{{ opt }}</span>
                  </button>
                }
              </div>
            } @else {
              <app-hangul-write-input
                #writeInput
                [expected]="q.spec.correctKorean"
                [acceptedVariants]="q.spec.acceptedVariants"
                placeholder="Write Korean date/day/month (e.g. 월요일, 유월, 세 달)..."
                [answered]="answered()"
                (submitted)="onDrillWriteSubmit($event)"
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
                  <div>
                    <div
                      class="text-xs font-mono font-bold uppercase tracking-wider"
                      [class]="isCorrect() ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-800 dark:text-red-300'"
                    >
                      {{ isCorrect() ? 'Correct!' : 'Answer: ' + q.spec.correctKorean }}
                    </div>
                    <p class="text-xs text-stone-700 dark:text-stone-200 mt-1">{{ q.spec.note }}</p>
                  </div>
                  <app-audio-button [text]="q.spec.speakText" size="sm" />
                </div>
                <div class="flex justify-end">
                  <button
                    type="button"
                    (click)="nextDrillQuestion()"
                    class="w-full sm:w-auto px-5 py-2 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition cursor-pointer"
                  >
                    {{ currentIndex() + 1 >= drillQuestions().length ? 'See Results' : 'Continue (Enter)' }}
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
export class CalendarLabComponent implements OnDestroy {
  private readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
  private readonly nlp = inject(KoreanNlpService);
  private readonly speech = inject(SpeechService);

  private readonly writeInput = viewChild<HangulWriteInputComponent>('writeInput');

  protected readonly tabs: { id: CalendarTab; label: string }[] = [
    { id: 'visual', label: '1. Visual Calendar' },
    { id: 'drag', label: '2. Calendar Drag & Drop' },
    { id: 'drill', label: '3. Date & Write Drill' },
  ];

  protected readonly visualSubTabs: { id: VisualRefSubTab; label: string }[] = [
    { id: 'durations', label: 'Months vs # of Months' },
    { id: 'relative', label: 'Years, Weeks & Relative' },
    { id: 'weekdays', label: 'All 7 Weekdays' },
  ];

  protected readonly weekdays = WEEKDAYS_SPECS;
  protected readonly months = MONTHS_SPECS;
  protected readonly timelineTerms = CALENDAR_TIMELINE_TERMS;

  protected readonly yearPresets = [
    { year: 2025, tag: '작년' },
    { year: 2026, tag: '올해' },
    { year: 2027, tag: '내년' },
  ];

  // Tab 1 State
  protected readonly activeTab = signal<CalendarTab>('visual');
  protected readonly visualSubTab = signal<VisualRefSubTab>('durations');
  protected readonly selectedYear = signal<number>(2026);
  protected readonly selectedMonth = signal<number>(12);
  protected readonly selectedDay = signal<number>(1);

  // Tab 2 Drag State
  protected readonly boardWeekdaySlots = signal<CalendarDropSlot[]>([]);
  protected readonly boardMonthSlots = signal<CalendarDropSlot[]>([]);
  protected readonly boardTimelineSlots = signal<CalendarDropSlot[]>([]);
  protected readonly boardDurationSlots = signal<CalendarDropSlot[]>([]);
  protected readonly dragTiles = signal<CalendarDragTile[]>([]);
  protected readonly matchedIds = signal<string[]>([]);
  protected readonly selectedTileId = signal<string | null>(null);
  protected readonly dragOverSlotId = signal<string | null>(null);
  protected readonly wrongShakeSlotId = signal<string | null>(null);
  private draggedTileId: string | null = null;

  // Tab 3 Drill State
  protected readonly drillWriteMode = signal<boolean>(false);
  protected readonly drillQuestions = signal<DateQuestion[]>([]);
  protected readonly selectedAnswer = signal<string | null>(null);
  protected readonly gradeCorrect = signal<boolean | null>(null);

  // Shared Progress/Score State
  protected readonly currentIndex = signal<number>(0);
  protected readonly correctCount = signal<number>(0);
  protected readonly wrongCount = signal<number>(0);
  protected readonly streak = signal<number>(0);
  protected readonly bestStreak = signal<number>(0);
  protected readonly summaryData = signal<SessionSummaryData | null>(null);

  // Tab 1 Computed Calendar Grid
  protected readonly selectedMonthMeta = computed(
    () => MONTHS_SPECS.find((m) => m.num === this.selectedMonth()) ?? MONTHS_SPECS[0]
  );

  protected readonly yearKoreanReading = computed(
    () => `${sinoNumberToKorean(this.selectedYear())} 년`
  );

  protected readonly selectedWeekdayMeta = computed(() => {
    const dow = new Date(this.selectedYear(), this.selectedMonth() - 1, this.selectedDay()).getDay();
    return WEEKDAYS_SPECS.find((w) => w.indexSun0 === dow) ?? WEEKDAYS_SPECS[0];
  });

  protected readonly fullDateReading = computed(() => {
    const y = this.yearKoreanReading();
    const m = this.selectedMonthMeta().korean;
    const d = `${sinoNumberToKorean(this.selectedDay())} 일`;
    const wd = this.selectedWeekdayMeta().korean;
    return `${y} ${m} ${d} ${wd}`;
  });

  protected readonly calendarCells = computed(() => {
    const y = this.selectedYear();
    const m = this.selectedMonth();
    const firstDow = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();
    const cells: { key: string; day: number | null; dayOfWeek: number }[] = [];

    for (let i = 0; i < firstDow; i++) {
      cells.push({ key: `pad_${i}`, day: null, dayOfWeek: i % 7 });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ key: `day_${d}`, day: d, dayOfWeek: (firstDow + d - 1) % 7 });
    }
    return cells;
  });

  // Tab 2 Computed
  protected readonly dragBoardTitle = computed(() => {
    switch (this.currentIndex()) {
      case 0:
        return 'Board 1/4 · All 7 Days of the Week';
      case 1:
        return 'Board 2/4 · All 12 Months Yearly Calendar';
      case 2:
        return 'Board 3/4 · Visual Calendar Relative Days & Weeks';
      default:
        return 'Board 4/4 · Years & Number of Months';
    }
  });

  protected readonly currentBoardTotal = computed(() => {
    switch (this.currentIndex()) {
      case 0:
        return this.boardWeekdaySlots().length;
      case 1:
        return this.boardMonthSlots().length;
      case 2:
        return this.boardTimelineSlots().length;
      default:
        return this.boardDurationSlots().length;
    }
  });

  protected readonly unmatchedDragTiles = computed(() => {
    const done = new Set(this.matchedIds());
    return this.dragTiles().filter((t) => !done.has(t.id));
  });

  protected readonly isBoardComplete = computed(
    () => this.currentBoardTotal() > 0 && this.matchedIds().length >= this.currentBoardTotal()
  );

  // Tab 3 Computed
  protected readonly currentDrill = computed(
    () => this.drillQuestions()[this.currentIndex()] ?? null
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
    if (this.activeTab() === 'visual' || this.summaryData()) return;
    const isInputFocused = (event.target as HTMLElement | null)?.tagName === 'INPUT';

    if (this.activeTab() === 'drag') {
      if (event.key === 'Enter' && this.isBoardComplete()) {
        event.preventDefault();
        this.nextDragBoard();
      }
      return;
    }

    const q = this.currentDrill();
    if (!q) return;

    if (!this.drillWriteMode() && !this.answered() && event.key >= '1' && event.key <= '4') {
      const opt = q.options[Number(event.key) - 1];
      if (opt) {
        event.preventDefault();
        this.selectDrillOption(opt);
      }
    } else if (event.key === 'Enter' && this.answered()) {
      event.preventDefault();
      this.nextDrillQuestion();
    } else if (!isInputFocused && event.key.toLowerCase() === 'r') {
      event.preventDefault();
      this.speech.speak(q.spec.speakText);
    } else if (!isInputFocused && event.key.toLowerCase() === 'h' && this.drillWriteMode() && !this.answered()) {
      event.preventDefault();
      this.writeInput()?.revealNextChar();
    }
  }

  selectTab(tab: CalendarTab): void {
    this.activeTab.set(tab);
    this.startRound();
  }

  // --- Tab 1 Handlers ---
  selectYear(year: number): void {
    this.selectedYear.set(year);
    const maxDays = new Date(year, this.selectedMonth(), 0).getDate();
    if (this.selectedDay() > maxDays) this.selectedDay.set(maxDays);
    if (this.progress.settings().autoPlayAudio) {
      this.speech.speak(this.yearKoreanReading());
    }
  }

  selectMonth(monthNum: number): void {
    this.selectedMonth.set(monthNum);
    const maxDays = new Date(this.selectedYear(), monthNum, 0).getDate();
    if (this.selectedDay() > maxDays) this.selectedDay.set(maxDays);
    if (this.progress.settings().autoPlayAudio) {
      this.speech.speak(this.selectedMonthMeta().korean);
    }
  }

  selectDay(day: number): void {
    this.selectedDay.set(day);
    if (this.progress.settings().autoPlayAudio) {
      this.speech.speak(`${this.selectedMonthMeta().korean} ${sinoNumberToKorean(day)} 일 ${this.selectedWeekdayMeta().korean}`);
    }
  }

  speakText(text: string): void {
    this.speech.speak(text);
  }

  monthButtonClass(num: number, irregular: boolean): string {
    const active = this.selectedMonth() === num;
    const base = 'px-2 py-1.5 rounded-sm border text-left transition cursor-pointer ';
    if (active) {
      return base + 'border-teal-700 bg-teal-700 text-white';
    }
    if (irregular) {
      return base + 'border-amber-500/60 bg-amber-50/60 dark:bg-amber-950/25 hover:border-amber-600';
    }
    return base + 'border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] hover:border-teal-700';
  }

  calendarCellClass(day: number, dow: number): string {
    const base =
      'h-10 sm:h-12 border-r border-b border-[#e5dfd4] dark:border-[#262b33] flex flex-col items-center justify-center transition cursor-pointer ';
    if (day === this.selectedDay()) {
      return base + 'bg-teal-700 text-white';
    }
    if (day === this.selectedDay() - 1) {
      return base + 'bg-amber-50/80 dark:bg-amber-950/25 text-amber-900 dark:text-amber-300';
    }
    if (day === this.selectedDay() + 1) {
      return base + 'bg-emerald-50/80 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-300';
    }
    if (dow === 0) {
      return base + 'text-red-700 dark:text-red-400 hover:bg-teal-700/10';
    }
    if (dow === 6) {
      return base + 'text-teal-800 dark:text-teal-300 hover:bg-teal-700/10';
    }
    return base + 'hover:bg-teal-700/10';
  }

  // --- Shared Start & Reset ---
  startRound(): void {
    this.currentIndex.set(0);
    this.selectedAnswer.set(null);
    this.gradeCorrect.set(null);
    this.correctCount.set(0);
    this.wrongCount.set(0);
    this.streak.set(0);
    this.bestStreak.set(0);
    this.summaryData.set(null);
    this.matchedIds.set([]);
    this.selectedTileId.set(null);
    this.dragOverSlotId.set(null);
    this.writeInput()?.reset();

    if (this.activeTab() === 'drag') {
      this.setupDragBoards();
      this.loadTilesForDragBoard(0);
      return;
    }

    if (this.activeTab() === 'drill') {
      const prefCount = this.progress.settings().sessionCardCount;
      const picked = this.nlp.shuffle(DATE_DRILL_BANK).slice(
        0,
        prefCount > 0 ? Math.min(prefCount, DATE_DRILL_BANK.length) : DATE_DRILL_BANK.length
      );
      this.drillQuestions.set(
        picked.map((spec) => ({
          spec,
          options: this.nlp.shuffle([spec.correctKorean, ...spec.wrongOptions.slice(0, 3)]),
        }))
      );
    }
  }

  // --- Tab 2 Drag Boards ---
  private setupDragBoards(): void {
    this.boardWeekdaySlots.set(
      WEEKDAYS_SPECS.map((wd) => ({
        id: `wd_${wd.indexSun0}`,
        label: wd.english,
        subLabel: wd.element,
        korean: wd.korean,
        hint: wd.tip ?? wd.english,
        speakText: wd.korean,
      }))
    );

    this.boardMonthSlots.set(
      MONTHS_SPECS.map((m) => ({
        id: `mo_${m.num}`,
        label: `${m.num} · ${m.shortEn}`,
        subLabel: m.irregular ? 'Irregular!' : m.season,
        korean: m.korean,
        hint: m.exampleEn,
        speakText: m.korean,
      }))
    );

    this.boardTimelineSlots.set([
      { id: 'tl_last_wk', label: 'Row 1 · Last week', subLabel: 'Days 1–7', korean: '지난주', hint: 'past + week', speakText: '지난주' },
      { id: 'tl_this_wk', label: 'Row 2 · This week', subLabel: 'Days 8–14', korean: '이번 주', hint: 'this + week', speakText: '이번 주' },
      { id: 'tl_next_wk', label: 'Row 3 · Next week', subLabel: 'Days 15–21', korean: '다음 주', hint: 'next + week', speakText: '다음 주' },
      { id: 'tl_yest', label: 'Day 9 · Yesterday', subLabel: '1 day before Today', korean: '어제', hint: 'yesterday', speakText: '어제' },
      { id: 'tl_today', label: 'Day 10 · TODAY', subLabel: 'Highlighted teal day', korean: '오늘', hint: 'today', speakText: '오늘' },
      { id: 'tl_tmrw', label: 'Day 11 · Tomorrow', subLabel: '1 day after Today', korean: '내일', hint: 'tomorrow', speakText: '내일' },
      { id: 'tl_wknd', label: 'Days 13–14 · Weekend', subLabel: 'Sat & Sun', korean: '주말', hint: 'weekend', speakText: '주말' },
    ]);

    this.boardDurationSlots.set([
      { id: 'dur_last_yr', label: 'Last year', subLabel: 'Relative year', korean: '작년', hint: '[장년]', speakText: '작년' },
      { id: 'dur_this_yr', label: 'This year', subLabel: 'Relative year', korean: '올해', hint: '올해', speakText: '올해' },
      { id: 'dur_next_yr', label: 'Next year', subLabel: 'Relative year', korean: '내년', hint: '내년', speakText: '내년' },
      { id: 'dur_last_mo', label: 'Last month', subLabel: 'Relative month', korean: '지난달', hint: '지난달', speakText: '지난달' },
      { id: 'dur_this_mo', label: 'This month', subLabel: 'Relative month', korean: '이번 달', hint: '이번 달', speakText: '이번 달' },
      { id: 'dur_1mo', label: '1 month (duration)', subLabel: 'How long?', korean: '한 달', hint: 'Native + 달', speakText: '한 달' },
      { id: 'dur_2mo', label: '2 months (duration)', subLabel: 'How long?', korean: '두 달', hint: '둘 → 두 달', speakText: '두 달' },
      { id: 'dur_3mo', label: '3 months (duration)', subLabel: 'How long?', korean: '세 달', hint: '셋 → 세 달', speakText: '세 달' },
    ]);
  }

  private loadTilesForDragBoard(boardIdx: number): void {
    const slots =
      boardIdx === 0
        ? this.boardWeekdaySlots()
        : boardIdx === 1
          ? this.boardMonthSlots()
          : boardIdx === 2
            ? this.boardTimelineSlots()
            : this.boardDurationSlots();

    this.matchedIds.set([]);
    this.selectedTileId.set(null);
    this.dragTiles.set(
      this.nlp.shuffle(slots).map((s) => ({ id: s.id, korean: s.korean, speakText: s.speakText }))
    );
  }

  onDragStart(tileId: string, event: DragEvent): void {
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
    if (this.isMatched(slotId)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    this.dragOverSlotId.set(slotId);
  }

  onSlotDragLeave(slotId: string): void {
    if (this.dragOverSlotId() === slotId) this.dragOverSlotId.set(null);
  }

  onSlotDrop(slotId: string, event: DragEvent): void {
    event.preventDefault();
    this.dragOverSlotId.set(null);
    const tileId = event.dataTransfer?.getData('text/plain') || this.draggedTileId || this.selectedTileId();
    if (tileId) this.attemptDrop(tileId, slotId);
    this.draggedTileId = null;
  }

  onSlotTap(slotId: string): void {
    const tileId = this.selectedTileId();
    if (!tileId || this.isMatched(slotId)) return;
    this.attemptDrop(tileId, slotId);
  }

  isMatched(slotId: string): boolean {
    return this.matchedIds().includes(slotId);
  }

  dragTileClass(tileId: string): string {
    const selected = this.selectedTileId() === tileId;
    const base = 'px-3 py-1.5 rounded-sm border transition cursor-grab active:cursor-grabbing select-none ';
    return selected
      ? base + 'border-teal-700 dark:border-teal-400 bg-teal-700 text-white'
      : base + 'border-[#c8c1b4] dark:border-[#3c4350] bg-[#fdfbf7] dark:bg-[#1b1f24] hover:border-teal-700';
  }

  calendarDropSlotClass(slotId: string): string {
    const base = 'flex rounded-sm border transition ';
    if (this.isMatched(slotId)) {
      return base + 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/25';
    }
    if (this.wrongShakeSlotId() === slotId) {
      return base + 'border-red-600 bg-red-50 dark:bg-red-950/30 animate-shake';
    }
    if (this.dragOverSlotId() === slotId) {
      return base + 'border-teal-700 dark:border-teal-400 bg-teal-50/60 dark:bg-teal-950/30';
    }
    if (this.selectedTileId()) {
      return base + 'border-[#c8c1b4] dark:border-[#3c4350] bg-[#fdfbf7] dark:bg-[#1b1f24] cursor-pointer hover:border-teal-700';
    }
    return base + 'border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24]';
  }

  nextDragBoard(): void {
    const nextIdx = this.currentIndex() + 1;
    if (nextIdx >= 4) {
      this.summaryData.set({
        gameTitle: 'Calendar & Date Studio · Drag & Drop',
        totalQuestions: this.correctCount() + this.wrongCount(),
        correctCount: this.correctCount(),
        wrongCount: this.wrongCount(),
        bestStreak: this.bestStreak(),
        missedIds: [],
      });
      return;
    }
    this.currentIndex.set(nextIdx);
    this.loadTilesForDragBoard(nextIdx);
  }

  private attemptDrop(tileId: string, slotId: string): void {
    if (this.isMatched(slotId)) return;
    if (tileId === slotId) {
      this.matchedIds.update((ids) => [...ids, slotId]);
      this.selectedTileId.set(null);
      this.correctCount.update((c) => c + 1);
      this.streak.update((s) => {
        const next = s + 1;
        if (next > this.bestStreak()) this.bestStreak.set(next);
        return next;
      });
      const tile = this.dragTiles().find((t) => t.id === tileId);
      if (tile && this.progress.settings().autoPlayAudio) {
        this.speech.speak(tile.speakText);
      }
    } else {
      this.wrongCount.update((w) => w + 1);
      this.streak.set(0);
      this.wrongShakeSlotId.set(slotId);
      setTimeout(() => {
        if (this.wrongShakeSlotId() === slotId) this.wrongShakeSlotId.set(null);
      }, 320);
    }
  }

  // --- Tab 3 Quiz Handlers ---
  setDrillWriteMode(enabled: boolean): void {
    if (enabled === this.drillWriteMode()) return;
    const wasAnswered = this.answered();
    this.drillWriteMode.set(enabled);
    if (wasAnswered) {
      this.nextDrillQuestion();
      return;
    }
    this.selectedAnswer.set(null);
    this.gradeCorrect.set(null);
    this.writeInput()?.reset(enabled);
  }

  selectDrillOption(opt: string): void {
    const q = this.currentDrill();
    if (!q || this.answered()) return;
    this.gradeDrill(opt, opt === q.spec.correctKorean);
  }

  onDrillWriteSubmit(event: WriteSubmitEvent): void {
    if (this.answered()) return;
    this.gradeDrill(event.value, event.correct);
  }

  nextDrillQuestion(): void {
    const nextIdx = this.currentIndex() + 1;
    if (nextIdx >= this.drillQuestions().length) {
      this.summaryData.set({
        gameTitle: 'Calendar & Date Studio · Quiz',
        totalQuestions: this.drillQuestions().length,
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
    this.writeInput()?.reset(this.drillWriteMode());
  }

  drillOptionClass(opt: string, expected: string): string {
    const base =
      'flex items-center gap-3 p-3 sm:p-4 min-h-[48px] rounded-sm border text-left transition cursor-pointer disabled:cursor-default ';
    if (!this.answered()) {
      return (
        base +
        'border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] hover:border-teal-700 dark:hover:border-teal-400'
      );
    }
    if (opt === expected) {
      return base + 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100';
    }
    if (opt === this.selectedAnswer()) {
      return base + 'border-red-600 bg-red-50 dark:bg-red-950/30 text-red-950 dark:text-red-100 animate-shake';
    }
    return base + 'border-[#e5dfd4] dark:border-[#262b33] opacity-45';
  }

  drillBadgeClass(opt: string, expected: string): string {
    if (!this.answered()) {
      return 'border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-400';
    }
    if (opt === expected) return 'border-emerald-600 bg-emerald-600 text-white';
    if (opt === this.selectedAnswer()) return 'border-red-600 bg-red-600 text-white';
    return 'border-[#d6d0c4] dark:border-[#343b46] text-stone-400';
  }

  private gradeDrill(answer: string, correct: boolean): void {
    const q = this.currentDrill();
    if (!q) return;

    this.selectedAnswer.set(answer);
    this.gradeCorrect.set(correct);

    if (q.spec.vocabLookupKey) {
      const matched = this.vocabData
        .entries()
        .find((e) => (e.baseKorean || e.korean) === q.spec.vocabLookupKey);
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
      this.speech.speak(q.spec.speakText);
    }
  }
}

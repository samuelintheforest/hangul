import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { decomposeHangulSyllable } from '../../core/services/korean-nlp.service';
import { ProgressService } from '../../core/services/progress.service';
import { AudioButtonComponent } from '../../shared/components/audio-button.component';

type GrammarSectionFilter = 'all' | 'rules' | 'l1-3' | 'l4-6' | 'l7-9' | 'cheatsheet';

interface ConjugationDemo {
  dict: string;
  meaning: string;
  stem: string;
  rule: string;
  ruleType: 'bright' | 'dark' | 'hada' | 'bieup';
  present: string;
  past: string;
  breakdown: string;
}

interface PositionWord {
  ko: string;
  en: string;
  example: string;
  exampleEn: string;
}

interface CheatRow {
  lesson: string;
  grammar: string;
  rule: string;
  functionEn: string;
  example: string;
  exampleEn: string;
}

@Component({
  selector: 'app-grammar-guide',
  standalone: true,
  imports: [RouterLink, AudioButtonComponent],
  template: `
    <div class="min-h-screen bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100">
      <!-- Top Bar -->
      <header class="sticky top-0 z-30 bg-[#f4f1ea]/95 dark:bg-[#131518]/95 backdrop-blur border-b border-[#d6d0c4] dark:border-[#2c313a]">
        <div class="max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <a
              routerLink="/"
              class="inline-flex items-center justify-center w-[34px] h-[34px] sm:w-9 sm:h-9 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-700 dark:text-stone-200 hover:border-teal-700 dark:hover:border-teal-400 transition shrink-0"
              title="Back to Dashboard"
              aria-label="Back to Dashboard"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </a>
            <div class="min-w-0">
              <h1 class="text-xs sm:text-sm font-bold uppercase tracking-wide text-stone-900 dark:text-stone-100 truncate">
                Korean 1A Grammar Guide
              </h1>
              <p class="text-[11px] font-mono text-stone-500 dark:text-stone-400 truncate">
                Lessons 1–9 · Visual Reference &amp; Interactive Sandbox
              </p>
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            <!-- Quick Text Size -->
            <div class="hidden sm:inline-flex items-center rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5">
              @for (sz of textSizes; track sz.value) {
                <button
                  type="button"
                  (click)="progress.setTextSize(sz.value)"
                  [class]="
                    progress.settings().textSize === sz.value
                      ? 'px-1.5 py-1 rounded-xs text-[11px] font-mono font-bold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                      : 'px-1.5 py-1 rounded-xs text-[11px] font-mono font-semibold text-stone-500 dark:text-stone-400 cursor-pointer'
                  "
                >
                  {{ sz.label }}
                </button>
              }
            </div>

            <button
              type="button"
              (click)="progress.toggleTheme()"
              class="inline-flex items-center justify-center w-[34px] h-[34px] sm:w-9 sm:h-9 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-300 hover:border-teal-700 dark:hover:border-teal-400 transition cursor-pointer"
              title="Toggle Light / Dark Mode"
            >
              @if (progress.settings().theme === 'dark') {
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" />
                </svg>
              } @else {
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                </svg>
              }
            </button>
          </div>
        </div>

        <!-- Mobile Quick Text Size -->
        <div class="sm:hidden border-t border-[#e5dfd4] dark:border-[#242931] px-3 py-1.5 flex items-center justify-between gap-2 bg-[#f4f1ea]/90 dark:bg-[#131518]/90">
          <span class="text-[11px] font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Text Size
          </span>
          <div class="inline-flex items-center rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5">
            @for (sz of textSizes; track sz.value) {
              <button
                type="button"
                (click)="progress.setTextSize(sz.value)"
                [class]="
                  progress.settings().textSize === sz.value
                    ? 'px-2 py-0.5 rounded-xs text-[11px] font-mono font-bold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                    : 'px-2 py-0.5 rounded-xs text-[11px] font-mono font-semibold text-stone-500 dark:text-stone-400 cursor-pointer'
                "
              >
                {{ sz.label }}
              </button>
            }
          </div>
        </div>

        <!-- Section Navigation Tabs -->
        <div class="border-t border-[#e5dfd4] dark:border-[#242931] bg-[#fdfbf7]/80 dark:bg-[#171a1f]/90">
          <div class="max-w-5xl mx-auto px-3 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto">
            @for (tab of sectionTabs; track tab.id) {
              <button
                type="button"
                (click)="activeSection.set(tab.id)"
                [class]="
                  activeSection() === tab.id
                    ? 'px-3 py-1.5 rounded-sm text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white whitespace-nowrap cursor-pointer'
                    : 'px-3 py-1.5 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-stone-600 dark:text-stone-300 hover:border-teal-700 whitespace-nowrap cursor-pointer'
                "
              >
                {{ tab.label }}
              </button>
            }
          </div>
        </div>
      </header>

      <main class="max-w-5xl mx-auto px-3 sm:px-6 py-6 space-y-6 pb-12">
        <!-- =========================================================
             SECTION 1: TWO GOLDEN MASTER RULES + INTERACTIVE LABS
             ========================================================= -->
        @if (showSection('rules')) {
          <section class="space-y-4">
            <div class="flex items-center justify-between">
              <div>
                <div class="text-[11px] font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400">
                  Foundation · Core System
                </div>
                <h2 class="text-xl font-bold text-stone-900 dark:text-stone-100">
                  The 2 Golden Rules of Korean 1A
                </h2>
              </div>
            </div>

            <!-- Golden Rule 1: Interactive Batchim Decision Machine -->
            <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6 space-y-5">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#e5dfd4] dark:border-[#2e343d]">
                <div>
                  <span class="text-xs font-mono font-bold uppercase px-2 py-0.5 rounded-sm bg-teal-700 text-white mr-2">
                    Rule 01
                  </span>
                  <span class="font-bold text-base sm:text-lg text-stone-900 dark:text-stone-100">
                    The Batchim (받침) Final Consonant Rule
                  </span>
                  <p class="text-xs sm:text-sm text-stone-600 dark:text-stone-400 mt-1">
                    Look at the <strong>last syllable</strong> of a noun. Does it have a consonant at the bottom (받침)? That single check picks the right particle every time.
                  </p>
                </div>
              </div>

              <!-- Visual 2-Branch Flowchart -->
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div
                  class="rounded-sm border p-4 transition"
                  [class]="
                    batchimInfo().hasBatchim === true
                      ? 'border-teal-700 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/30'
                      : 'border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/60 dark:bg-[#131518]'
                  "
                >
                  <div class="flex items-center justify-between mb-2">
                    <span class="text-xs font-mono font-bold uppercase text-teal-800 dark:text-teal-300">
                      Branch A · Ends in Consonant (받침 O)
                    </span>
                    <span class="text-[11px] font-mono text-stone-500">e.g. 책, 이름, 회사원</span>
                  </div>
                  <div class="grid grid-cols-3 gap-1.5 text-xs font-mono">
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">is / are</div>
                      <div class="hangul font-bold text-sm text-teal-800 dark:text-teal-300">이에요</div>
                    </div>
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">topic</div>
                      <div class="hangul font-bold text-sm text-teal-800 dark:text-teal-300">은</div>
                    </div>
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">subject</div>
                      <div class="hangul font-bold text-sm text-teal-800 dark:text-teal-300">이</div>
                    </div>
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">object</div>
                      <div class="hangul font-bold text-sm text-teal-800 dark:text-teal-300">을</div>
                    </div>
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">and (written)</div>
                      <div class="hangul font-bold text-sm text-teal-800 dark:text-teal-300">과</div>
                    </div>
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">please (verb)</div>
                      <div class="hangul font-bold text-sm text-teal-800 dark:text-teal-300">-으세요</div>
                    </div>
                  </div>
                </div>

                <div
                  class="rounded-sm border p-4 transition"
                  [class]="
                    batchimInfo().hasBatchim === false
                      ? 'border-amber-600 dark:border-amber-400 bg-amber-50/70 dark:bg-amber-950/30'
                      : 'border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/60 dark:bg-[#131518]'
                  "
                >
                  <div class="flex items-center justify-between mb-2">
                    <span class="text-xs font-mono font-bold uppercase text-amber-800 dark:text-amber-300">
                      Branch B · Ends in Vowel (받침 X)
                    </span>
                    <span class="text-[11px] font-mono text-stone-500">e.g. 친구, 의자, 영화</span>
                  </div>
                  <div class="grid grid-cols-3 gap-1.5 text-xs font-mono">
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">is / are</div>
                      <div class="hangul font-bold text-sm text-amber-800 dark:text-amber-300">예요</div>
                    </div>
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">topic</div>
                      <div class="hangul font-bold text-sm text-amber-800 dark:text-amber-300">는</div>
                    </div>
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">subject</div>
                      <div class="hangul font-bold text-sm text-amber-800 dark:text-amber-300">가</div>
                    </div>
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">object</div>
                      <div class="hangul font-bold text-sm text-amber-800 dark:text-amber-300">를</div>
                    </div>
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">and (written)</div>
                      <div class="hangul font-bold text-sm text-amber-800 dark:text-amber-300">와</div>
                    </div>
                    <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2 text-center">
                      <div class="text-stone-400 text-[10px]">please (verb)</div>
                      <div class="hangul font-bold text-sm text-amber-800 dark:text-amber-300">-세요</div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Interactive Batchim Tester -->
              <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-mono font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                    Interactive Batchim Tester — Click a noun or type any Korean word:
                  </span>
                  <div class="flex flex-wrap gap-1.5">
                    @for (sample of batchimSamples; track sample) {
                      <button
                        type="button"
                        (click)="batchimInput.set(sample)"
                        [class]="
                          batchimInput() === sample
                            ? 'hangul px-2.5 py-1 rounded-sm text-xs font-bold bg-teal-700 text-white cursor-pointer'
                            : 'hangul px-2.5 py-1 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] hover:border-teal-700 cursor-pointer'
                        "
                      >
                        {{ sample }}
                      </button>
                    }
                  </div>
                </div>

                <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <input
                    type="text"
                    [value]="batchimInput()"
                    (input)="onBatchimInput($event)"
                    placeholder="Type a Korean noun..."
                    class="hangul w-full sm:w-48 rounded-sm border border-[#c8c1b4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] px-3 py-2 text-lg font-bold focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />

                  @if (batchimInfo().valid) {
                    <div class="flex-1 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] px-3.5 py-2">
                      <div class="text-xs">
                        Last syllable:
                        <span class="hangul text-base font-bold mx-1">{{ batchimInfo().lastChar }}</span>
                        →
                        @if (batchimInfo().hasBatchim) {
                          <span class="font-mono font-bold text-teal-800 dark:text-teal-300">
                            Has Batchim [{{ batchimInfo().finalConsonant }}]
                          </span>
                        } @else {
                          <span class="font-mono font-bold text-amber-800 dark:text-amber-300">
                            No Batchim (Vowel ending)
                          </span>
                        }
                      </div>
                      <div class="flex flex-wrap items-center gap-2 text-xs font-bold hangul">
                        <span class="px-2 py-0.5 rounded-xs bg-teal-700/10 text-teal-800 dark:text-teal-300">
                          {{ batchimInfo().clean }}{{ batchimInfo().hasBatchim ? '이에요' : '예요' }}
                        </span>
                        <span class="px-2 py-0.5 rounded-xs bg-amber-700/10 text-amber-800 dark:text-amber-300">
                          {{ batchimInfo().clean }}{{ batchimInfo().hasBatchim ? '은' : '는' }}
                        </span>
                        <span class="px-2 py-0.5 rounded-xs bg-stone-500/10 text-stone-800 dark:text-stone-200">
                          {{ batchimInfo().clean }}{{ batchimInfo().hasBatchim ? '을' : '를' }}
                        </span>
                        <app-audio-button [text]="batchimInfo().clean + (batchimInfo().hasBatchim ? '이에요' : '예요')" size="sm" />
                      </div>
                    </div>
                  }
                </div>
              </div>
            </div>

            <!-- Golden Rule 2: Interactive Vowel Harmony & Conjugation Flow -->
            <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6 space-y-5">
              <div class="pb-3 border-b border-[#e5dfd4] dark:border-[#2e343d]">
                <span class="text-xs font-mono font-bold uppercase px-2 py-0.5 rounded-sm bg-amber-700 text-white mr-2">
                  Rule 02
                </span>
                <span class="font-bold text-base sm:text-lg text-stone-900 dark:text-stone-100">
                  Vowel Harmony (모음조화) — Present &amp; Past Polite Endings
                </span>
                <p class="text-xs sm:text-sm text-stone-600 dark:text-stone-400 mt-1">
                  Drop <span class="hangul font-bold">-다</span> from the dictionary form, then inspect the stem's <strong>last vowel</strong>.
                </p>
              </div>

              <!-- Visual 4-Path Matrix -->
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <div class="rounded-sm border border-teal-700/40 bg-teal-50/60 dark:bg-teal-950/25 p-3 space-y-1">
                  <div class="font-mono font-bold uppercase text-teal-800 dark:text-teal-300">1. Bright (ㅏ / ㅗ)</div>
                  <div class="hangul text-base font-bold">-아요 / -았어요</div>
                  <p class="text-stone-600 dark:text-stone-400">앉다 → 앉아요 / 앉았어요</p>
                  <p class="text-stone-600 dark:text-stone-400">보다 → 봐요 / 봤어요</p>
                </div>
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] p-3 space-y-1">
                  <div class="font-mono font-bold uppercase text-stone-700 dark:text-stone-300">2. Other Vowels</div>
                  <div class="hangul text-base font-bold">-어요 / -었어요</div>
                  <p class="text-stone-600 dark:text-stone-400">먹다 → 먹어요 / 먹었어요</p>
                  <p class="text-stone-600 dark:text-stone-400">읽다 → 읽어요 / 읽었어요</p>
                </div>
                <div class="rounded-sm border border-amber-500/40 bg-amber-50/60 dark:bg-amber-950/25 p-3 space-y-1">
                  <div class="font-mono font-bold uppercase text-amber-800 dark:text-amber-300">3. 하다 Verbs/Adj</div>
                  <div class="hangul text-base font-bold">해요 / 했어요</div>
                  <p class="text-stone-600 dark:text-stone-400">공부하다 → 공부해요</p>
                  <p class="text-stone-600 dark:text-stone-400">일하다 → 일했어요</p>
                </div>
                <div class="rounded-sm border border-red-500/40 bg-red-50/60 dark:bg-red-950/25 p-3 space-y-1">
                  <div class="font-mono font-bold uppercase text-red-800 dark:text-red-300">4. ㅂ-Irregular</div>
                  <div class="hangul text-base font-bold">ㅂ→우 = 워요 / 웠어요</div>
                  <p class="text-stone-600 dark:text-stone-400">춥다 → 추워요 / 추웠어요</p>
                  <p class="text-stone-600 dark:text-stone-400">덥다 → 더워요 / 더웠어요</p>
                </div>
              </div>

              <!-- Interactive Conjugation Stepper -->
              <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-4 space-y-3">
                <div class="text-xs font-mono font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                  Interactive Conjugation Breakdown — Click any verb/adjective:
                </div>
                <div class="flex flex-wrap gap-1.5">
                  @for (demo of conjugationDemos; track demo.dict) {
                    <button
                      type="button"
                      (click)="selectedDemo.set(demo)"
                      [class]="
                        selectedDemo().dict === demo.dict
                          ? 'hangul px-3 py-1.5 rounded-sm text-xs font-bold bg-teal-700 text-white cursor-pointer'
                          : 'hangul px-3 py-1.5 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] hover:border-teal-700 cursor-pointer'
                      "
                    >
                      {{ demo.dict }} ({{ demo.meaning }})
                    </button>
                  }
                </div>

                @if (selectedDemo(); as d) {
                  <div class="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1 items-center">
                    <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-3 text-center">
                      <div class="text-[10px] font-mono uppercase text-stone-400">Dictionary</div>
                      <div class="hangul text-xl font-bold">{{ d.dict }}</div>
                    </div>
                    <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-3 text-center">
                      <div class="text-[10px] font-mono uppercase text-amber-700 dark:text-amber-400">{{ d.rule }}</div>
                      <div class="hangul text-xs font-semibold mt-1 text-stone-700 dark:text-stone-300">{{ d.breakdown }}</div>
                    </div>
                    <div class="rounded-sm border border-teal-700/40 bg-teal-50/70 dark:bg-teal-950/30 p-3 text-center flex items-center justify-between gap-2">
                      <div class="text-left">
                        <div class="text-[10px] font-mono uppercase text-teal-800 dark:text-teal-300">Present</div>
                        <div class="hangul text-lg font-bold">{{ d.present }}</div>
                      </div>
                      <app-audio-button [text]="d.present" size="sm" />
                    </div>
                    <div class="rounded-sm border border-emerald-600/40 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-center flex items-center justify-between gap-2">
                      <div class="text-left">
                        <div class="text-[10px] font-mono uppercase text-emerald-800 dark:text-emerald-300">Past</div>
                        <div class="hangul text-lg font-bold">{{ d.past }}</div>
                      </div>
                      <app-audio-button [text]="d.past" size="sm" />
                    </div>
                  </div>
                }
              </div>
            </div>
          </section>
        }

        <!-- =========================================================
             SECTION 2: LESSONS 1–3
             ========================================================= -->
        @if (showSection('l1-3')) {
          <section class="space-y-4">
            <div class="text-[11px] font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400">
              Lessons 1 – 3 · Identity, Negation, Liaison &amp; Space
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Lesson 1 -->
              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="font-bold text-base">Lesson 1 · Introductions</h3>
                  <span class="text-[11px] font-mono px-2 py-0.5 rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46]">
                    이에요/예요 · 은/는 · 누구
                  </span>
                </div>
                <ul class="space-y-2 text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                  <li>
                    <strong>1.1 Noun + 이에요 / 예요</strong> ("am / is / are"): Attaches to nouns to identify people or objects. Questions keep the same form—only pitch rises at the end.
                  </li>
                  <li>
                    <strong>1.2 Topic Marker (은 / 는)</strong>: Marks what the sentence is about ("as for me..."), used for introductions and topic shifts.
                  </li>
                  <li>
                    <strong>1.3 Question "Who?" (누구)</strong>:
                    <span class="hangul font-semibold ml-1">누구예요? → 친구예요.</span>
                  </li>
                </ul>
                <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46] p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div class="hangul font-bold text-sm">저는 회사원이에요. 제 이름은 안나예요.</div>
                    <div class="text-stone-500">I am an office worker. My name is Anna.</div>
                  </div>
                  <app-audio-button text="저는 회사원이에요. 제 이름은 안나예요." size="sm" />
                </div>
              </div>

              <!-- Lesson 2 -->
              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="font-bold text-base">Lesson 2 · Subject, Negation &amp; Liaison</h3>
                  <span class="text-[11px] font-mono px-2 py-0.5 rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46]">
                    이/가 · 아니에요 · 연음
                  </span>
                </div>
                <ul class="space-y-2 text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                  <li>
                    <strong>2.1 Subject Marker (이 / 가)</strong>: Used with question words, new info, negation, and before <span class="hangul">있다/없다</span>.
                  </li>
                  <li>
                    <strong>Noun Negation (이/가 아니에요)</strong>: Attach 이/가 + space + 아니에요 ("is not").
                    <div class="hangul font-semibold mt-0.5">동생이 아니에요. (Not my younger sibling.)</div>
                  </li>
                  <li>
                    <strong>2.3 Pronunciation — Liaison (연음)</strong>: A final consonant (받침) slides into the silent ㅇ of the next syllable:
                    <div class="font-mono text-xs mt-1 text-teal-800 dark:text-teal-300">
                      맞아요 → [마자요] · 이름은 → [이르믄] · 회사원이에요 → [회사워니에요]
                    </div>
                  </li>
                </ul>
                <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46] p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div class="hangul font-bold text-sm">이름이 뭐예요? 전화번호가 뭐예요?</div>
                    <div class="text-stone-500">What is your name? What is your phone number?</div>
                  </div>
                  <app-audio-button text="이름이 뭐예요? 전화번호가 뭐예요?" size="sm" />
                </div>
              </div>
            </div>

            <!-- Lesson 3: Demonstratives + Interactive Spatial Position Diagram -->
            <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="font-bold text-base sm:text-lg">Lesson 3 · Demonstratives &amp; Spatial Position Words</h3>
                <span class="text-xs font-mono px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518]">
                  이 / 그 / 저 · N + Position + 에 있다/없다
                </span>
              </div>

              <!-- Demonstratives 3-step distance bar -->
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div class="rounded-sm border border-teal-700/40 bg-teal-50/50 dark:bg-teal-950/25 p-3">
                  <div class="hangul text-lg font-bold text-teal-800 dark:text-teal-300">이 (this)</div>
                  <div class="text-stone-600 dark:text-stone-400">Near the speaker · <span class="hangul font-semibold">이 사람</span></div>
                </div>
                <div class="rounded-sm border border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/25 p-3">
                  <div class="hangul text-lg font-bold text-amber-800 dark:text-amber-300">그 (that)</div>
                  <div class="text-stone-600 dark:text-stone-400">Near the listener · <span class="hangul font-semibold">그 책</span></div>
                </div>
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] p-3">
                  <div class="hangul text-lg font-bold">저 (that over there)</div>
                  <div class="text-stone-600 dark:text-stone-400">Far from both · <span class="hangul font-semibold">저 가방</span></div>
                </div>
              </div>

              <!-- Visual Position Compass around a Desk -->
              <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-4 space-y-3">
                <div class="text-xs font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Visual Position Map (Postpositions follow the noun: [Noun] + [Position] + 에 있어요/없어요)
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  @for (pos of positionWords; track pos.ko) {
                    <button
                      type="button"
                      (click)="selectedPos.set(pos)"
                      [class]="
                        selectedPos().ko === pos.ko
                          ? 'p-2.5 rounded-sm border border-teal-700 dark:border-teal-400 bg-teal-700 text-white text-left transition cursor-pointer'
                          : 'p-2.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] hover:border-teal-700 text-left transition cursor-pointer'
                      "
                    >
                      <div class="hangul font-bold text-base">{{ pos.ko }}</div>
                      <div class="text-[11px] opacity-85">{{ pos.en }}</div>
                    </button>
                  }
                </div>

                @if (selectedPos(); as p) {
                  <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-3 flex items-center justify-between gap-3">
                    <div>
                      <div class="hangul text-base font-bold text-teal-800 dark:text-teal-300">{{ p.example }}</div>
                      <div class="text-xs text-stone-600 dark:text-stone-400">{{ p.exampleEn }}</div>
                    </div>
                    <app-audio-button [text]="p.example" size="sm" />
                  </div>
                }
              </div>
            </div>
          </section>
        }

        <!-- =========================================================
             SECTION 3: LESSONS 4–6
             ========================================================= -->
        @if (showSection('l4-6')) {
          <section class="space-y-4">
            <div class="text-[11px] font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400">
              Lessons 4 – 6 · Objects, Connecting Nouns, Native Numbers &amp; Pronunciation
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Lesson 4 & 5 -->
              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <h3 class="font-bold text-base">Lesson 4 &amp; 5 · Object Marker, Destination &amp; "And / With"</h3>
                <ul class="space-y-2 text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                  <li>
                    <strong>4.2 Object Marker (을 / 를)</strong>: Consonant → <span class="hangul font-bold">책을 읽어요</span> | Vowel → <span class="hangul font-bold">영화를 봐요</span>. In speech, <span class="hangul">무엇을</span> shortens to <span class="hangul font-bold">뭘 / 뭐</span>.
                  </li>
                  <li>
                    <strong>Intonation (발음)</strong>: Questions rise <span class="font-mono">[↗]</span> (<span class="hangul">공부해요?</span>) while statements fall <span class="font-mono">[↘]</span> (<span class="hangul">공부해요.</span>).
                  </li>
                  <li>
                    <strong>5.1 Destination (에 가다)</strong>: <span class="hangul font-semibold">영화관에 가요.</span> (I go to the cinema.)
                  </li>
                  <li>
                    <strong>5.2 Connecting Nouns (하고 / 와 / 과)</strong>: <span class="hangul">하고</span> works after ANY noun for "and" (<span class="hangul">빵하고 우유</span>) or "with [person]" (<span class="hangul">친구들하고 같이</span>). Written Korean also uses <span class="hangul">와</span> (vowel) / <span class="hangul">과</span> (consonant).
                  </li>
                </ul>
              </div>

              <!-- Lesson 6.3 Pronunciation: 7 Final Coda Sounds + -(으)세요 -->
              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <h3 class="font-bold text-base">Lesson 6.3 · Polite Requests &amp; 7 Final Coda Sounds</h3>
                <p class="text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                  <strong>-(으)세요</strong> makes polite requests: consonant stem → <span class="hangul font-bold">-으세요</span> (<span class="hangul">여기 앉으세요</span>), vowel stem → <span class="hangul font-bold">-세요</span> (<span class="hangul">빵 두 개 주세요</span>).
                </p>
                <div class="rounded-sm border border-amber-500/40 bg-amber-50/60 dark:bg-amber-950/25 p-3 space-y-2 text-xs">
                  <div class="font-mono font-bold uppercase text-amber-800 dark:text-amber-300">
                    The 7 Final Syllable Sounds (받침 대표음: ㄱ, ㄴ, ㄷ, ㄹ, ㅁ, ㅂ, ㅇ)
                  </div>
                  <p class="text-stone-700 dark:text-stone-300">
                    At the end of a syllable, all Korean consonants simplify into just 7 sounds:
                  </p>
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-1.5 font-mono">
                    <div class="rounded-xs bg-[#fdfbf7] dark:bg-[#1b1f24] border border-[#d6d0c4] dark:border-[#343b46] p-2">
                      <div class="font-bold text-teal-800 dark:text-teal-300">ㅋ, ㄲ → [ㄱ]</div>
                      <div class="hangul text-stone-600 dark:text-stone-400">책, 밖, 부엌</div>
                    </div>
                    <div class="rounded-xs bg-[#fdfbf7] dark:bg-[#1b1f24] border border-[#d6d0c4] dark:border-[#343b46] p-2">
                      <div class="font-bold text-teal-800 dark:text-teal-300">ㅅ,ㅆ,ㅈ,ㅊ,ㅌ → [ㄷ]</div>
                      <div class="hangul text-stone-600 dark:text-stone-400">다섯 [다섣], 옷, 꽃</div>
                    </div>
                    <div class="rounded-xs bg-[#fdfbf7] dark:bg-[#1b1f24] border border-[#d6d0c4] dark:border-[#343b46] p-2">
                      <div class="font-bold text-teal-800 dark:text-teal-300">ㅍ → [ㅂ]</div>
                      <div class="hangul text-stone-600 dark:text-stone-400">밥, 앞, 옆</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Dual Number System Visual Comparator (Lesson 2.2 + 6.1 + 6.2) -->
            <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="font-bold text-base sm:text-lg">Dual Number Systems · Sino-Korean vs. Native Korean</h3>
                <a
                  routerLink="/play/numbers"
                  class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-300 hover:underline"
                >
                  Practice in Numbers Lab →
                </a>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <!-- Native Korean -->
                <div class="rounded-sm border border-teal-700/40 bg-teal-50/40 dark:bg-teal-950/20 p-4 space-y-2.5">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-mono font-bold uppercase text-teal-800 dark:text-teal-300">
                      Native Korean (고유어 수) · 1–99
                    </span>
                    <span class="text-[11px] font-mono text-stone-500">Counts · Age · Hours (시)</span>
                  </div>
                  <p class="text-xs text-stone-700 dark:text-stone-300">
                    Mandatory word order: <strong>[Noun] + [Native Number] + [Counter]</strong> (<span class="hangul">빵을 한 개 사요</span>).
                    <br />
                    <span class="text-amber-800 dark:text-amber-300 font-semibold">Shortens before counters:</span>
                    <span class="hangul font-bold ml-1">하나→한, 둘→두, 셋→세, 넷→네, 스물→스무</span>
                  </p>
                  <div class="grid grid-cols-4 gap-1.5 text-xs font-mono text-center">
                    @for (n of nativeShortList; track n.num) {
                      <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-1.5">
                        <div class="text-stone-400">{{ n.num }}</div>
                        <div class="hangul font-bold text-sm">{{ n.ko }}</div>
                      </div>
                    }
                  </div>
                </div>

                <!-- Sino-Korean -->
                <div class="rounded-sm border border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-2.5">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-mono font-bold uppercase text-amber-800 dark:text-amber-300">
                      Sino-Korean (한자어 수)
                    </span>
                    <span class="text-[11px] font-mono text-stone-500">Dates · Floors · Money · Minutes</span>
                  </div>
                  <p class="text-xs text-stone-700 dark:text-stone-300">
                    Used for phone numbers, floors (<span class="hangul">층</span>), dates (<span class="hangul">월/일</span>), pages (<span class="hangul">쪽</span>), bus/room numbers (<span class="hangul">번/호</span>), minutes (<span class="hangul">분</span>), and money (<span class="hangul">원</span>).
                    <br />
                    <span class="text-red-700 dark:text-red-400 font-semibold">Irregular months:</span>
                    <span class="hangul font-bold ml-1">6월 = 유월 · 10월 = 시월</span>
                  </p>
                  <div class="grid grid-cols-4 gap-1.5 text-xs font-mono text-center">
                    @for (n of sinoList; track n.num) {
                      <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-1.5">
                        <div class="text-stone-400">{{ n.num }}</div>
                        <div class="hangul font-bold text-sm">{{ n.ko }}</div>
                      </div>
                    }
                  </div>
                </div>
              </div>
            </div>
          </section>
        }

        <!-- =========================================================
             SECTION 4: LESSONS 7–9
             ========================================================= -->
        @if (showSection('l7-9')) {
          <section class="space-y-4">
            <div class="text-[11px] font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400">
              Lessons 7 – 9 · Time, Negation (안), 에 vs. 에서 &amp; Past Tense
            </div>

            <!-- Lesson 7: Clock Time Formula + NO-에 Exception Strip -->
            <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6 space-y-4">
              <h3 class="font-bold text-base sm:text-lg">Lesson 7 · Dates, Time Particle (에) &amp; Telling Time</h3>

              <!-- Visual Clock Formula -->
              <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-4 space-y-3">
                <div class="text-xs font-mono font-bold uppercase text-stone-500 dark:text-stone-400">
                  Exact Clock Time Formula
                </div>
                <div class="flex flex-wrap items-center gap-2 text-sm font-bold">
                  <span class="px-3 py-1.5 rounded-sm bg-teal-700 text-white hangul">[Native Number] + 시 (hour)</span>
                  <span class="font-mono text-stone-400">+</span>
                  <span class="px-3 py-1.5 rounded-sm bg-amber-700 text-white hangul">[Sino Number] + 분 (minute)</span>
                  <span class="font-mono text-stone-400">=</span>
                  <span class="hangul text-base text-stone-900 dark:text-stone-100">일곱 시 삼십 분이에요 (7:30)</span>
                  <app-audio-button text="일곱 시 삼십 분이에요." size="sm" />
                </div>
              </div>

              <!-- Time Particle 에 + Exception Strip -->
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] p-3.5 space-y-1.5">
                  <div class="font-bold">Time Particle <span class="hangul text-teal-800 dark:text-teal-300">-에</span></div>
                  <p class="text-stone-600 dark:text-stone-400">
                    Marks <em>when</em> something happens: <span class="hangul font-semibold">주말에 만나요</span> (on the weekend), <span class="hangul font-semibold">일곱 시에 먹어요</span> (at 7 o'clock).
                  </p>
                </div>
                <div class="rounded-sm border border-red-400/50 bg-red-50/60 dark:bg-red-950/25 p-3.5 space-y-1.5">
                  <div class="font-bold text-red-800 dark:text-red-300">Exception: NEVER add -에 after these 5 words!</div>
                  <div class="hangul font-bold text-base text-red-900 dark:text-red-200">
                    오늘 (today) · 내일 (tomorrow) · 어제 (yesterday) · 지금 (now) · 언제 (when)
                  </div>
                </div>
              </div>
            </div>

            <!-- Lesson 8 & 9: 안 Negation Split + 에 vs 에서 -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- 안 Negation Visual -->
              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <h3 class="font-bold text-base">Lesson 8 · Short Negation (안) &amp; 하다 Split</h3>
                <p class="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                  Place <span class="hangul font-bold">안</span> directly before the verb or adjective (with a space). For <span class="hangul font-bold">하다</span> verbs, <span class="hangul font-bold">안</span> goes <em>between</em> the noun and <span class="hangul">해요</span>!
                </p>
                <div class="space-y-2 text-xs">
                  <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-3 flex items-center justify-between">
                    <div>
                      <span class="font-mono text-stone-400">Standard:</span>
                      <span class="hangul font-bold ml-1.5 text-sm">안 좋아요 / 안 더워요</span>
                    </div>
                    <app-audio-button text="안 좋아요" size="sm" />
                  </div>
                  <div class="rounded-sm border border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/25 p-3 flex items-center justify-between">
                    <div>
                      <span class="font-mono text-amber-800 dark:text-amber-300">하다 Split:</span>
                      <span class="hangul font-bold ml-1.5 text-sm">운동하다 → 운동 <span class="underline">안</span> 해요</span>
                    </div>
                    <app-audio-button text="운동 안 해요" size="sm" />
                  </div>
                </div>
              </div>

              <!-- 에 vs 에서 Visual Comparison -->
              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <h3 class="font-bold text-base">Lesson 9 · Location Contrast: 에 vs. 에서</h3>
                <div class="space-y-2 text-xs sm:text-sm">
                  <div class="rounded-sm border border-teal-700/40 bg-teal-50/50 dark:bg-teal-950/25 p-3 flex items-center justify-between gap-2">
                    <div>
                      <div class="font-bold text-teal-800 dark:text-teal-300">에 — Static Existence or Destination</div>
                      <div class="text-xs text-stone-600 dark:text-stone-400">Verbs: <span class="hangul">있다, 없다, 가다, 오다</span></div>
                      <div class="hangul font-semibold mt-0.5">집에 있어요. / 회사에 가요.</div>
                    </div>
                    <app-audio-button text="집에 있어요. 회사에 가요." size="sm" />
                  </div>
                  <div class="rounded-sm border border-emerald-600/40 bg-emerald-50/50 dark:bg-emerald-950/25 p-3 flex items-center justify-between gap-2">
                    <div>
                      <div class="font-bold text-emerald-800 dark:text-emerald-300">에서 — Active Action Location ("at / in")</div>
                      <div class="text-xs text-stone-600 dark:text-stone-400">Verbs: <span class="hangul">청소하다, 일하다, 읽다, 먹다</span></div>
                      <div class="hangul font-semibold mt-0.5">도서관에서 책을 읽었어요.</div>
                    </div>
                    <app-audio-button text="도서관에서 책을 읽었어요." size="sm" />
                  </div>
                </div>
              </div>

              <!-- Lesson 9.2 Past Tense -->
              <div class="rounded-sm border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="text-lg font-bold tracking-tight">Lesson 9.2 · Past Tense (<span class="hangul">-았어요 / -었어요 / 했어요</span>)</h2>
                  <span class="px-2 py-0.5 rounded-xs bg-amber-700/10 text-amber-800 dark:text-amber-300 text-[11px] font-mono font-bold">
                    COMPLETED ACTION
                  </span>
                </div>
                <p class="text-sm text-stone-600 dark:text-stone-400">
                  Follow the exact same vowel harmony as present polite <span class="hangul font-semibold">-아요/-어요</span>, adding the past marker <span class="hangul font-semibold">ㅆ</span> under the syllable before <span class="hangul font-semibold">어요</span>:
                </p>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                  <div class="rounded-sm border border-[#e5dfd4] dark:border-[#2e343d] bg-[#f4f1ea] dark:bg-[#131518] p-3 flex items-center justify-between gap-2">
                    <div>
                      <div class="font-mono text-[11px] uppercase text-teal-800 dark:text-teal-300 font-bold">ㅏ / ㅗ → -았어요</div>
                      <div class="hangul font-bold mt-1">가다 → 갔어요</div>
                      <div class="hangul text-xs text-stone-600 dark:text-stone-400">오다 → 왔어요</div>
                    </div>
                    <app-audio-button text="갔어요. 왔어요." size="sm" />
                  </div>
                  <div class="rounded-sm border border-[#e5dfd4] dark:border-[#2e343d] bg-[#f4f1ea] dark:bg-[#131518] p-3 flex items-center justify-between gap-2">
                    <div>
                      <div class="font-mono text-[11px] uppercase text-amber-800 dark:text-amber-300 font-bold">Other Vowels → -었어요</div>
                      <div class="hangul font-bold mt-1">먹다 → 먹었어요</div>
                      <div class="hangul text-xs text-stone-600 dark:text-stone-400">마시다 → 마셨어요</div>
                    </div>
                    <app-audio-button text="먹었어요. 마셨어요." size="sm" />
                  </div>
                  <div class="rounded-sm border border-[#e5dfd4] dark:border-[#2e343d] bg-[#f4f1ea] dark:bg-[#131518] p-3 flex items-center justify-between gap-2">
                    <div>
                      <div class="font-mono text-[11px] uppercase text-emerald-800 dark:text-emerald-300 font-bold">하다 → 했어요</div>
                      <div class="hangul font-bold mt-1">공부하다 → 공부했어요</div>
                      <div class="hangul text-xs text-stone-600 dark:text-stone-400">운동하다 → 운동했어요</div>
                    </div>
                    <app-audio-button text="공부했어요. 운동했어요." size="sm" />
                  </div>
                </div>
              </div>
            </div>
          </section>
        }

        <!-- =========================================================
             SECTION 5: MASTER CHEAT SHEET (LESSONS 1–9)
             ========================================================= -->
        @if (showSection('cheatsheet')) {
          <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-6 space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div class="text-[11px] font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400">
                  Quick Reference
                </div>
                <h2 class="text-lg font-bold">Lessons 1–9 Master Cheat Sheet</h2>
              </div>
              <input
                type="text"
                [value]="cheatQuery()"
                (input)="onCheatQuery($event)"
                placeholder="Filter grammar (e.g. past, 에서, particle)..."
                class="w-full sm:w-64 rounded-sm border border-[#c8c1b4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr class="border-b border-[#d6d0c4] dark:border-[#343b46] font-mono text-[11px] uppercase text-stone-500 dark:text-stone-400">
                    <th class="py-2 pr-3">Lesson</th>
                    <th class="py-2 pr-3">Grammar</th>
                    <th class="py-2 pr-3">Rule</th>
                    <th class="py-2 pr-3">Function</th>
                    <th class="py-2">Key Example</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#e5dfd4] dark:divide-[#262b33]">
                  @for (row of filteredCheatRows(); track row.grammar) {
                    <tr class="hover:bg-[#f4f1ea]/60 dark:hover:bg-[#131518]/60">
                      <td class="py-2.5 pr-3 font-mono text-xs text-stone-500 whitespace-nowrap">{{ row.lesson }}</td>
                      <td class="py-2.5 pr-3 hangul font-bold text-teal-800 dark:text-teal-300 whitespace-nowrap">{{ row.grammar }}</td>
                      <td class="py-2.5 pr-3 text-xs text-stone-600 dark:text-stone-400">{{ row.rule }}</td>
                      <td class="py-2.5 pr-3 text-xs font-medium">{{ row.functionEn }}</td>
                      <td class="py-2.5">
                        <div class="flex items-center justify-between gap-2">
                          <div>
                            <div class="hangul font-semibold">{{ row.example }}</div>
                            <div class="text-[11px] text-stone-500">{{ row.exampleEn }}</div>
                          </div>
                          <app-audio-button [text]="row.example" size="sm" />
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
      </main>
    </div>
  `,
})
export class GrammarGuideComponent {
  protected readonly progress = inject(ProgressService);

  protected readonly activeSection = signal<GrammarSectionFilter>('all');
  protected readonly batchimInput = signal<string>('회사원');
  protected readonly cheatQuery = signal<string>('');

  protected readonly sectionTabs: { id: GrammarSectionFilter; label: string }[] = [
    { id: 'all', label: 'All Topics' },
    { id: 'rules', label: '2 Golden Rules' },
    { id: 'l1-3', label: 'Lessons 1–3' },
    { id: 'l4-6', label: 'Lessons 4–6' },
    { id: 'l7-9', label: 'Lessons 7–9' },
    { id: 'cheatsheet', label: 'Cheat Sheet' },
  ];

  protected readonly textSizes = [
    { value: 'sm' as const, label: 'S' },
    { value: 'md' as const, label: 'M' },
    { value: 'lg' as const, label: 'L' },
    { value: 'xl' as const, label: 'XL' },
  ];

  protected readonly batchimSamples = ['회사원', '친구', '책', '영화', '이름', '커피', '동생', '수업'];

  protected readonly conjugationDemos: ConjugationDemo[] = [
    { dict: '가다', meaning: 'go', stem: '가', rule: 'Bright ㅏ merge', ruleType: 'bright', present: '가요', past: '갔어요', breakdown: '가 + 아요 → 가요' },
    { dict: '보다', meaning: 'see', stem: '보', rule: 'Bright ㅗ + ㅏ', ruleType: 'bright', present: '봐요', past: '봤어요', breakdown: '보 + 아요 → 봐요' },
    { dict: '먹다', meaning: 'eat', stem: '먹', rule: 'Other vowel ㅓ', ruleType: 'dark', present: '먹어요', past: '먹었어요', breakdown: '먹 + 어요 → 먹어요' },
    { dict: '읽다', meaning: 'read', stem: '읽', rule: 'Other vowel ㅣ', ruleType: 'dark', present: '읽어요', past: '읽었어요', breakdown: '읽 + 어요 → 읽어요' },
    { dict: '공부하다', meaning: 'study', stem: '공부하', rule: '하다 → 해요', ruleType: 'hada', present: '공부해요', past: '공부했어요', breakdown: '하 + 여요 → 해요' },
    { dict: '춥다', meaning: 'cold', stem: '춥', rule: 'ㅂ-irregular', ruleType: 'bieup', present: '추워요', past: '추웠어요', breakdown: '춥 → 추우 + 어요 → 추워요' },
    { dict: '덥다', meaning: 'hot', stem: '덥', rule: 'ㅂ-irregular', ruleType: 'bieup', present: '더워요', past: '더웠어요', breakdown: '덥 → 더우 + 어요 → 더워요' },
    { dict: '마시다', meaning: 'drink', stem: '마시', rule: 'Vowel ㅣ + ㅓ', ruleType: 'dark', present: '마셔요', past: '마셨어요', breakdown: '마시 + 어요 → 마셔요' },
  ];

  protected readonly selectedDemo = signal<ConjugationDemo>(this.conjugationDemos[0]);

  protected readonly positionWords: PositionWord[] = [
    { ko: '위', en: 'on / above', example: '책이 책상 위에 있어요.', exampleEn: 'The book is on the desk.' },
    { ko: '아래 / 밑', en: 'under / below', example: '가방이 의자 밑에 있어요.', exampleEn: 'The bag is under the chair.' },
    { ko: '앞', en: 'in front of', example: '학생이 의자 앞에 있어요.', exampleEn: 'The student is in front of the chair.' },
    { ko: '뒤', en: 'behind', example: '나무가 집 뒤에 있어요.', exampleEn: 'The tree is behind the house.' },
    { ko: '옆', en: 'next to / beside', example: '가방이 책상 옆에 있어요.', exampleEn: 'The bag is next to the desk.' },
    { ko: '사이', en: 'between', example: '책상이 의자 사이에 있어요.', exampleEn: 'The desk is between the chairs.' },
    { ko: '안', en: 'inside', example: '펜이 가방 안에 있어요.', exampleEn: 'The pen is inside the bag.' },
    { ko: '밖', en: 'outside', example: '고양이가 집 밖에 있어요.', exampleEn: 'The cat is outside the house.' },
    { ko: '오른쪽', en: 'right side', example: '컴퓨터가 오른쪽에 있어요.', exampleEn: 'The computer is on the right.' },
    { ko: '왼쪽', en: 'left side', example: '의자가 왼쪽에 있어요.', exampleEn: 'The chair is on the left.' },
  ];

  protected readonly selectedPos = signal<PositionWord>(this.positionWords[0]);

  protected readonly nativeShortList = [
    { num: '1', ko: '하나 (한)' },
    { num: '2', ko: '둘 (두)' },
    { num: '3', ko: '셋 (세)' },
    { num: '4', ko: '넷 (네)' },
    { num: '5', ko: '다섯' },
    { num: '6', ko: '여섯' },
    { num: '7', ko: '일곱' },
    { num: '8', ko: '여덟' },
    { num: '9', ko: '아홉' },
    { num: '10', ko: '열' },
    { num: '20', ko: '스물 (스무)' },
    { num: '30', ko: '서른' },
  ];

  protected readonly sinoList = [
    { num: '0', ko: '영 / 공' },
    { num: '1', ko: '일' },
    { num: '2', ko: '이' },
    { num: '3', ko: '삼' },
    { num: '4', ko: '사' },
    { num: '5', ko: '오' },
    { num: '6', ko: '육' },
    { num: '7', ko: '칠' },
    { num: '8', ko: '팔' },
    { num: '9', ko: '구' },
    { num: '10', ko: '십' },
    { num: '100/1k', ko: '백 / 천' },
  ];

  protected readonly cheatRows: CheatRow[] = [
    { lesson: 'L1', grammar: '이에요 / 예요', rule: 'Consonant 이에요 / Vowel 예요', functionEn: 'Noun predicate ("am/is/are")', example: '회사원이에요. 친구예요.', exampleEn: 'I am an office worker. A friend.' },
    { lesson: 'L1', grammar: '은 / 는', rule: 'Consonant 은 / Vowel 는', functionEn: 'Topic marker', example: '저는 안나예요.', exampleEn: 'As for me, I am Anna.' },
    { lesson: 'L2', grammar: '이 / 가', rule: 'Consonant 이 / Vowel 가', functionEn: 'Subject marker', example: '이름이 뭐예요?', exampleEn: 'What is your name?' },
    { lesson: 'L2', grammar: '이/가 아니에요', rule: 'Consonant 이 / Vowel 가 + 아니에요', functionEn: 'Noun negation ("is not")', example: '동생이 아니에요.', exampleEn: 'Not my younger sibling.' },
    { lesson: 'L4', grammar: '을 / 를', rule: 'Consonant 을 / Vowel 를', functionEn: 'Direct object marker', example: '책을 읽어요.', exampleEn: 'I read a book.' },
    { lesson: 'L5/9', grammar: '에 / 에서', rule: '에 (place, time, goal) / 에서 (action)', functionEn: 'Location & time markers', example: '주말에 집에서 청소해요.', exampleEn: 'I clean at home on the weekend.' },
    { lesson: 'L5', grammar: '하고 (와/과)', rule: 'Noun + 하고', functionEn: '"and" / "with [someone]"', example: '친구들하고 같이 먹어요.', exampleEn: 'I eat together with friends.' },
    { lesson: 'L8', grammar: '안 + V/Adj', rule: '안 + verb (or N 안 해요)', functionEn: 'Negation ("not")', example: '안 좋아요. 운동 안 해요.', exampleEn: 'Not good. I don’t exercise.' },
    { lesson: 'L4', grammar: '-아요 / -어요', rule: 'ㅏ/ㅗ → -아요, else → -어요, 해요', functionEn: 'Polite present tense', example: '오늘 친구 만나요.', exampleEn: 'I meet a friend today.' },
    { lesson: 'L9', grammar: '-았어요 / -었어요', rule: 'ㅏ/ㅗ → -았어요, else → -었어요, 했어요', functionEn: 'Polite past tense', example: '어제 책을 읽었어요.', exampleEn: 'I read a book yesterday.' },
    { lesson: 'L6', grammar: '-(으)세요', rule: 'Consonant -으세요 / Vowel -세요', functionEn: 'Polite request / command', example: '여기 앉으세요. 주세요.', exampleEn: 'Please sit here. Please give me.' },
  ];

  protected readonly batchimInfo = computed(() => {
    const clean = this.batchimInput().trim().replace(/[.,?!'"()]+$/g, '');
    if (!clean) {
      return { valid: false, clean: '', lastChar: '', hasBatchim: null as boolean | null, finalConsonant: '' };
    }
    const lastChar = clean.charAt(clean.length - 1);
    const decomposed = decomposeHangulSyllable(lastChar);
    if (!decomposed) {
      return { valid: false, clean, lastChar, hasBatchim: null as boolean | null, finalConsonant: '' };
    }
    return {
      valid: true,
      clean,
      lastChar,
      hasBatchim: decomposed.finalIdx > 0,
      finalConsonant: decomposed.final,
    };
  });

  protected readonly filteredCheatRows = computed(() => {
    const q = this.cheatQuery().trim().toLowerCase();
    if (!q) return this.cheatRows;
    return this.cheatRows.filter(
      (r) =>
        r.grammar.toLowerCase().includes(q) ||
        r.rule.toLowerCase().includes(q) ||
        r.functionEn.toLowerCase().includes(q) ||
        r.example.toLowerCase().includes(q) ||
        r.exampleEn.toLowerCase().includes(q) ||
        r.lesson.toLowerCase().includes(q)
    );
  });

  showSection(section: Exclude<GrammarSectionFilter, 'all'>): boolean {
    const current = this.activeSection();
    return current === 'all' || current === section;
  }

  onBatchimInput(event: Event): void {
    this.batchimInput.set((event.target as HTMLInputElement).value);
  }

  onCheatQuery(event: Event): void {
    this.cheatQuery.set((event.target as HTMLInputElement).value);
  }
}

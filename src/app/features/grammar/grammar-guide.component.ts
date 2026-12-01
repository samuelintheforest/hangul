import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { decomposeHangulSyllable } from '../../core/services/korean-nlp.service';
import { ProgressService } from '../../core/services/progress.service';
import { AudioButtonComponent } from '../../shared/components/audio-button.component';
import { SpatialKey, SpatialScene3dComponent } from '../../shared/components/spatial-scene-3d.component';
import {
  BATCHIM_RULE_ROWS,
  BATCHIM_SAMPLES,
  CHEAT_ROWS,
  CONJUGATION_DEMOS,
  ConjugationDemo,
  GRAMMAR_TOPICS,
  GrammarTopicId,
  NATIVE_NUMBERS,
  POSITION_WORDS,
  PositionWord,
  SINO_NUMBERS,
} from './grammar-data';

type CheatLessonFilter = 'all' | 'L1-3' | 'L4-6' | 'L7-9';

@Component({
  selector: 'app-grammar-guide',
  standalone: true,
  imports: [RouterLink, AudioButtonComponent, SpatialScene3dComponent],
  template: `
    <div class="min-h-screen bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100">
      <!-- Top Bar -->
      <header class="sticky top-0 z-30 bg-[#f4f1ea]/95 dark:bg-[#131518]/95 backdrop-blur border-b border-[#d6d0c4] dark:border-[#2c313a]">
        <div class="max-w-4xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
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
              <div class="text-[11px] font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400">
                Korean 1A Reference
              </div>
              <h1 class="text-sm sm:text-base font-bold tracking-tight truncate">
                Visual Grammar Guide
              </h1>
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            <!-- Quick Text Size (Desktop) -->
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
              aria-label="Toggle Theme"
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

        <!-- Separated Topic Switcher -->
        <div class="border-t border-[#e5dfd4] dark:border-[#242931] bg-[#fdfbf7]/90 dark:bg-[#171a1f]/95">
          <div class="max-w-4xl mx-auto px-3 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto">
            @for (tab of topics; track tab.id) {
              <button
                type="button"
                (click)="selectTopic(tab.id)"
                [class]="
                  activeTopic() === tab.id
                    ? 'px-3 py-1.5 rounded-sm text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white whitespace-nowrap cursor-pointer transition'
                    : 'px-3 py-1.5 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-stone-600 dark:text-stone-300 hover:border-teal-700 whitespace-nowrap cursor-pointer transition'
                "
              >
                {{ tab.shortTitle }}
              </button>
            }
          </div>
        </div>
      </header>

      <main class="max-w-4xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-6 pb-14">
        <!-- Focused Topic Overview Card -->
        @if (currentTopicMeta(); as meta) {
          <div class="rounded-md border border-teal-700/35 dark:border-teal-500/30 bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6">
            <div class="text-[11px] font-mono font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400">
              {{ meta.eyebrow }}
            </div>
            <h2 class="text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 mt-1">
              {{ meta.title }}
            </h2>
            <p class="text-sm text-stone-600 dark:text-stone-400 mt-1.5 leading-relaxed">
              {{ meta.summary }}
            </p>
          </div>
        }

        <!-- =========================================================
             TOPIC 1: SOUNDS & BATCHIM
             ========================================================= -->
        @if (activeTopic() === 'batchim') {
          <div class="space-y-6">
            <!-- Card 1: The Big Idea Visual -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-5">
              <div class="space-y-1">
                <span class="inline-block text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-sm bg-teal-700 text-white">
                  Step 1 · How to Read the Last Block
                </span>
                <h3 class="text-lg font-bold">Does the final syllable have a bottom consonant?</h3>
                <p class="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Korean particles change spelling so they flow smoothly off your tongue. Look ONLY at the <strong>last character</strong> of the noun:
                </p>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <!-- Ends in Consonant -->
                <div class="rounded-sm border border-teal-700/40 bg-teal-50/50 dark:bg-teal-950/25 p-4 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-mono font-bold uppercase text-teal-800 dark:text-teal-300">
                      Ends in Consonant (받침 있음)
                    </span>
                    <span class="hangul text-2xl font-bold text-teal-900 dark:text-teal-200">책</span>
                  </div>
                  <div class="flex items-center gap-2 text-xs font-mono">
                    <span class="px-2 py-1 rounded-xs bg-[#fdfbf7] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46]">
                      ㅊ + ㅐ
                    </span>
                    <span>+</span>
                    <span class="px-2 py-1 rounded-xs bg-teal-700 text-white font-bold">
                      Bottom: ㄱ
                    </span>
                  </div>
                  <p class="text-xs text-stone-600 dark:text-stone-300">
                    The block has a consonant sitting on the bottom floor, so pick a particle starting with a vowel/ㅇ: <strong class="hangul text-teal-800 dark:text-teal-300">책을, 책이, 책은</strong>.
                  </p>
                </div>

                <!-- Ends in Vowel -->
                <div class="rounded-sm border border-amber-500/45 bg-amber-50/50 dark:bg-amber-950/25 p-4 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-mono font-bold uppercase text-amber-800 dark:text-amber-300">
                      Ends in Vowel (받침 없음)
                    </span>
                    <span class="hangul text-2xl font-bold text-amber-900 dark:text-amber-200">친구</span>
                  </div>
                  <div class="flex items-center gap-2 text-xs font-mono">
                    <span class="px-2 py-1 rounded-xs bg-[#fdfbf7] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46]">
                      구 = ㄱ + ㅜ
                    </span>
                    <span>+</span>
                    <span class="px-2 py-1 rounded-xs border border-dashed border-amber-600 text-amber-800 dark:text-amber-300 font-bold">
                      Bottom: Empty
                    </span>
                  </div>
                  <p class="text-xs text-stone-600 dark:text-stone-300">
                    The bottom is open and ends in vowel <span class="hangul font-bold">ㅜ</span>, so pick the smooth consonant-starting particle: <strong class="hangul text-amber-800 dark:text-amber-300">친구를, 친구가, 친구는</strong>.
                  </p>
                </div>
              </div>

              <!-- Clean Particle Comparison List -->
              <div class="overflow-x-auto pt-2">
                <table class="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr class="border-b border-[#d6d0c4] dark:border-[#343b46] text-[11px] font-mono uppercase text-stone-500 dark:text-stone-400">
                      <th class="py-2 pr-3">Meaning</th>
                      <th class="py-2 pr-3">With Batchim (책)</th>
                      <th class="py-2 pr-3">No Batchim (친구)</th>
                      <th class="py-2">Example</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#e5dfd4] dark:divide-[#262b33]">
                    @for (row of batchimRuleRows; track row.role) {
                      <tr>
                        <td class="py-2.5 pr-3 text-xs sm:text-sm font-medium text-stone-700 dark:text-stone-300">{{ row.role }}</td>
                        <td class="py-2.5 pr-3 hangul font-bold text-teal-800 dark:text-teal-300">{{ row.consonant }}</td>
                        <td class="py-2.5 pr-3 hangul font-bold text-amber-800 dark:text-amber-300">{{ row.vowel }}</td>
                        <td class="py-2.5">
                          <div class="flex items-center justify-between gap-2">
                            <span class="hangul text-xs sm:text-sm">{{ row.example }}</span>
                            <app-audio-button [text]="row.audio" size="sm" />
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </section>

            <!-- Card 2: Interactive Batchim Tester -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-4">
              <div class="space-y-1">
                <span class="inline-block text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-sm bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900">
                  Step 2 · Try It Yourself
                </span>
                <h3 class="text-lg font-bold">Interactive Batchim Checker</h3>
                <p class="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                  Pick a sample noun or type any Korean word to see its exact particles immediately.
                </p>
              </div>

              <div class="flex flex-wrap gap-1.5">
                @for (sample of batchimSamples; track sample) {
                  <button
                    type="button"
                    (click)="batchimInput.set(sample)"
                    [class]="
                      batchimInput() === sample
                        ? 'hangul px-3 py-1.5 rounded-sm text-xs font-bold bg-teal-700 text-white cursor-pointer'
                        : 'hangul px-3 py-1.5 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] hover:border-teal-700 cursor-pointer'
                    "
                  >
                    {{ sample }}
                  </button>
                }
              </div>

              <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <input
                  type="text"
                  [value]="batchimInput()"
                  (input)="onBatchimInput($event)"
                  placeholder="Type a Korean noun..."
                  class="hangul w-full sm:w-52 rounded-sm border border-[#c8c1b4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] px-3.5 py-2.5 text-lg font-bold focus:outline-none focus:ring-2 focus:ring-teal-600"
                />

                @if (batchimInfo().valid) {
                  <div class="flex-1 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] px-4 py-3">
                    <div class="text-xs sm:text-sm">
                      Last syllable <span class="hangul text-base font-bold mx-1">{{ batchimInfo().lastChar }}</span> →
                      @if (batchimInfo().hasBatchim) {
                        <span class="font-mono font-bold text-teal-800 dark:text-teal-300">
                          Has Bottom Consonant [{{ batchimInfo().finalConsonant }}]
                        </span>
                      } @else {
                        <span class="font-mono font-bold text-amber-800 dark:text-amber-300">
                          Ends in Vowel (No Batchim)
                        </span>
                      }
                    </div>
                    <div class="flex flex-wrap items-center gap-2 text-xs font-bold hangul">
                      <span class="px-2.5 py-1 rounded-xs bg-teal-700/10 text-teal-800 dark:text-teal-300">
                        {{ batchimInfo().clean }}{{ batchimInfo().hasBatchim ? '이에요' : '예요' }}
                      </span>
                      <span class="px-2.5 py-1 rounded-xs bg-amber-700/10 text-amber-800 dark:text-amber-300">
                        {{ batchimInfo().clean }}{{ batchimInfo().hasBatchim ? '은' : '는' }}
                      </span>
                      <span class="px-2.5 py-1 rounded-xs bg-stone-500/10 text-stone-800 dark:text-stone-200">
                        {{ batchimInfo().clean }}{{ batchimInfo().hasBatchim ? '을' : '를' }}
                      </span>
                      <app-audio-button [text]="batchimInfo().clean + (batchimInfo().hasBatchim ? '이에요' : '예요')" size="sm" />
                    </div>
                  </div>
                }
              </div>
            </section>

            <!-- Card 3: Pronunciation Shortcuts -->
            <section class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <span class="inline-block text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-sm border border-teal-700/40 text-teal-800 dark:text-teal-300">
                  Shortcut 1 · Sound Linking (연음)
                </span>
                <h3 class="text-base font-bold">Bottom Consonants Slide Into Empty ㅇ</h3>
                <p class="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Because initial <span class="hangul font-bold">ㅇ</span> is silent, a bottom consonant automatically hops over into the next syllable when speaking:
                </p>
                <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46] p-3.5 space-y-2 text-xs sm:text-sm font-mono">
                  <div class="flex items-center justify-between">
                    <span><span class="hangul font-bold">맞아요</span> → <span class="text-teal-800 dark:text-teal-300 font-bold">[마자요]</span></span>
                    <app-audio-button text="맞아요" size="sm" />
                  </div>
                  <div class="flex items-center justify-between">
                    <span><span class="hangul font-bold">이름은</span> → <span class="text-teal-800 dark:text-teal-300 font-bold">[이르믄]</span></span>
                    <app-audio-button text="이름은" size="sm" />
                  </div>
                  <div class="flex items-center justify-between">
                    <span><span class="hangul font-bold">회사원이에요</span> → <span class="text-teal-800 dark:text-teal-300 font-bold">[회사워니에요]</span></span>
                    <app-audio-button text="회사원이에요" size="sm" />
                  </div>
                </div>
              </div>

              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <span class="inline-block text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-sm border border-amber-500/40 text-amber-800 dark:text-amber-300">
                  Shortcut 2 · 7 Ending Sounds
                </span>
                <h3 class="text-base font-bold">Complex Bottoms Simplify at Rest</h3>
                <p class="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  If no vowel follows, bottom consonants never release an extra puff—they reduce to one of 7 soft stops:
                </p>
                <div class="space-y-2 text-xs sm:text-sm">
                  <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46] p-2.5 flex items-center justify-between">
                    <span class="font-mono font-bold text-teal-800 dark:text-teal-300">ㅋ, ㄲ → [ㄱ] sound</span>
                    <span class="hangul text-stone-600 dark:text-stone-300">밖 [박], 부엌 [부억]</span>
                  </div>
                  <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46] p-2.5 flex items-center justify-between">
                    <span class="font-mono font-bold text-teal-800 dark:text-teal-300">ㅅ, ㅆ, ㅈ, ㅊ, ㅌ → [ㄷ] sound</span>
                    <span class="hangul text-stone-600 dark:text-stone-300">다섯 [다섣], 옷 [옫]</span>
                  </div>
                  <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46] p-2.5 flex items-center justify-between">
                    <span class="font-mono font-bold text-teal-800 dark:text-teal-300">ㅍ → [ㅂ] sound</span>
                    <span class="hangul text-stone-600 dark:text-stone-300">앞 [압], 옆 [엽]</span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        }

        <!-- =========================================================
             TOPIC 2: PRESENT & PAST TENSE CONJUGATION
             ========================================================= -->
        @if (activeTopic() === 'tenses') {
          <div class="space-y-6">
            <!-- 3-Step Formula -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-5">
              <div class="space-y-1">
                <span class="inline-block text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-sm bg-amber-700 text-white">
                  3-Step Recipe
                </span>
                <h3 class="text-lg font-bold">How Every Korean Verb &amp; Adjective Conjugates</h3>
                <p class="text-sm text-stone-600 dark:text-stone-400">
                  Dictionary forms always end in <span class="hangul font-bold">-다</span> (e.g. <span class="hangul">먹다, 가다</span>). Past tense uses the <strong>exact same vowel rule</strong> as present tense—just swap <span class="hangul font-bold">-요</span> for <span class="hangul font-bold">-ㅆ어요</span>!
                </p>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-4">
                  <div class="text-xs font-mono font-bold uppercase text-stone-500">1. Drop -다</div>
                  <div class="hangul text-lg font-bold mt-1">먹다 → <span class="text-teal-800 dark:text-teal-300">먹</span></div>
                  <p class="text-xs text-stone-500 mt-1">What remains is the stem.</p>
                </div>
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-4">
                  <div class="text-xs font-mono font-bold uppercase text-stone-500">2. Check Last Vowel</div>
                  <div class="hangul text-lg font-bold mt-1">ㅏ / ㅗ vs. Others vs. 하</div>
                  <p class="text-xs text-stone-500 mt-1">Pick bright (-아), dark (-어), or 해.</p>
                </div>
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-4">
                  <div class="text-xs font-mono font-bold uppercase text-stone-500">3. Present or Past</div>
                  <div class="hangul text-lg font-bold mt-1">먹어요 / <span class="text-emerald-700 dark:text-emerald-400">먹었어요</span></div>
                  <p class="text-xs text-stone-500 mt-1">Add -요 (now) or -ㅆ어요 (past).</p>
                </div>
              </div>

              <!-- 3 Regular Paths Separated Clearly -->
              <div class="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                <div class="rounded-sm border border-teal-700/40 bg-teal-50/50 dark:bg-teal-950/25 p-4 space-y-2.5">
                  <div class="text-xs font-mono font-bold uppercase text-teal-800 dark:text-teal-300">
                    Path A · Vowel ㅏ or ㅗ
                  </div>
                  <div class="hangul text-base font-bold">Present: -아요 · Past: -았어요</div>
                  <div class="text-xs space-y-1 text-stone-700 dark:text-stone-300">
                    <div class="hangul">앉다 → 앉아요 / 앉았어요</div>
                    <div class="hangul">보다 → 봐요 / 봤어요 (ㅗ+ㅏ=ㅘ)</div>
                  </div>
                  <app-audio-button text="앉아요. 앉았어요." size="sm" />
                </div>

                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] p-4 space-y-2.5">
                  <div class="text-xs font-mono font-bold uppercase text-stone-700 dark:text-stone-300">
                    Path B · All Other Vowels
                  </div>
                  <div class="hangul text-base font-bold">Present: -어요 · Past: -었어요</div>
                  <div class="text-xs space-y-1 text-stone-700 dark:text-stone-300">
                    <div class="hangul">먹다 → 먹어요 / 먹었어요</div>
                    <div class="hangul">마시다 → 마셔요 / 마셨어요</div>
                  </div>
                  <app-audio-button text="먹어요. 먹었어요." size="sm" />
                </div>

                <div class="rounded-sm border border-amber-500/45 bg-amber-50/50 dark:bg-amber-950/25 p-4 space-y-2.5">
                  <div class="text-xs font-mono font-bold uppercase text-amber-800 dark:text-amber-300">
                    Path C · 하다 Verbs &amp; Adj
                  </div>
                  <div class="hangul text-base font-bold">Present: 해요 · Past: 했어요</div>
                  <div class="text-xs space-y-1 text-stone-700 dark:text-stone-300">
                    <div class="hangul">공부하다 → 공부해요 / 공부했어요</div>
                    <div class="hangul">따뜻하다 → 따뜻해요 / 따뜻했어요</div>
                  </div>
                  <app-audio-button text="공부해요. 공부했어요." size="sm" />
                </div>
              </div>
            </section>

            <!-- Irregular Patterns -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-4">
              <div class="space-y-1">
                <span class="inline-block text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-sm bg-red-700 text-white">
                  Watch Out · 4 Common Irregulars
                </span>
                <h3 class="text-lg font-bold">Irregular Stems You’ll See in Korean 1A</h3>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-3.5 space-y-1">
                  <div class="font-mono text-xs font-bold text-red-700 dark:text-red-400">1. ㅂ-Irregular (ㅂ → 우)</div>
                  <p class="text-xs text-stone-600 dark:text-stone-400">Bottom ㅂ becomes 우, forming 워요 / 웠어요.</p>
                  <div class="hangul font-bold pt-1">춥다 → 추워요 / 추웠어요</div>
                </div>
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-3.5 space-y-1">
                  <div class="font-mono text-xs font-bold text-red-700 dark:text-red-400">2. ㄷ-Irregular (ㄷ → ㄹ)</div>
                  <p class="text-xs text-stone-600 dark:text-stone-400">Bottom ㄷ turns into ㄹ before vowels.</p>
                  <div class="hangul font-bold pt-1">듣다 → 들어요 / 들었어요</div>
                </div>
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-3.5 space-y-1">
                  <div class="font-mono text-xs font-bold text-red-700 dark:text-red-400">3. ㅡ-Drop (ㅡ disappears)</div>
                  <p class="text-xs text-stone-600 dark:text-stone-400">ㅡ drops; check the vowel before it (or default ㅓ).</p>
                  <div class="hangul font-bold pt-1">바쁘다 → 바빠요 · 쓰다 → 써요</div>
                </div>
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-3.5 space-y-1">
                  <div class="font-mono text-xs font-bold text-red-700 dark:text-red-400">4. 르-Irregular (+ㄹ 라/러)</div>
                  <p class="text-xs text-stone-600 dark:text-stone-400">ㅡ drops and adds an extra ㄹ before -아요/어요.</p>
                  <div class="hangul font-bold pt-1">다르다 → 달라요 / 달랐어요</div>
                </div>
              </div>
            </section>

            <!-- Interactive Conjugation Explorer -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-lg font-bold">Interactive Conjugation Stepper</h3>
                  <p class="text-xs sm:text-sm text-stone-600 dark:text-stone-400">Click any word below to inspect its stem rule, present form, and past form.</p>
                </div>
                <a routerLink="/play/conjugation" class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-300 hover:underline">
                  Practice in Conjugation Forge →
                </a>
              </div>

              <div class="flex flex-wrap gap-1.5">
                @for (demo of conjugationDemos; track demo.dict) {
                  <button
                    type="button"
                    (click)="selectedDemo.set(demo)"
                    [class]="
                      selectedDemo().dict === demo.dict
                        ? 'hangul px-3 py-1.5 rounded-sm text-xs font-bold bg-teal-700 text-white cursor-pointer'
                        : 'hangul px-3 py-1.5 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] hover:border-teal-700 cursor-pointer'
                    "
                  >
                    {{ demo.dict }} ({{ demo.meaning }})
                  </button>
                }
              </div>

              @if (selectedDemo(); as d) {
                <div class="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-stretch">
                  <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-3.5 text-center">
                    <div class="text-[11px] font-mono uppercase text-stone-400">Dictionary</div>
                    <div class="hangul text-xl font-bold mt-1">{{ d.dict }}</div>
                  </div>
                  <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-3.5 text-center">
                    <div class="text-[11px] font-mono uppercase text-amber-700 dark:text-amber-400 font-semibold">{{ d.rule }}</div>
                    <div class="hangul text-xs font-semibold mt-1.5 text-stone-700 dark:text-stone-300">{{ d.breakdown }}</div>
                  </div>
                  <div class="rounded-sm border border-teal-700/40 bg-teal-50/70 dark:bg-teal-950/30 p-3.5 flex items-center justify-between gap-2">
                    <div>
                      <div class="text-[11px] font-mono uppercase text-teal-800 dark:text-teal-300">Present</div>
                      <div class="hangul text-lg font-bold">{{ d.present }}</div>
                    </div>
                    <app-audio-button [text]="d.present" size="sm" />
                  </div>
                  <div class="rounded-sm border border-emerald-600/40 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 flex items-center justify-between gap-2">
                    <div>
                      <div class="text-[11px] font-mono uppercase text-emerald-800 dark:text-emerald-300">Past</div>
                      <div class="hangul text-lg font-bold">{{ d.past }}</div>
                    </div>
                    <app-audio-button [text]="d.past" size="sm" />
                  </div>
                </div>
              }
            </section>
          </div>
        }

        <!-- =========================================================
             TOPIC 3: KEY PARTICLES (ONE CONCEPT PER CARD)
             ========================================================= -->
        @if (activeTopic() === 'particles') {
          <div class="space-y-6">
            <!-- Card 1: 은/는 vs 이/가 + 이/가 아니에요 -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-lg font-bold">1. Topic (<span class="hangul">은/는</span>) vs. Subject (<span class="hangul">이/가</span>)</h3>
                <span class="text-[11px] font-mono px-2 py-0.5 rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46]">
                  Lessons 1 &amp; 2
                </span>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div class="rounded-sm border border-teal-700/40 bg-teal-50/40 dark:bg-teal-950/20 p-4 space-y-2">
                  <div class="font-bold text-teal-800 dark:text-teal-300">은 / 는 — "As for..." (Topic / Contrast)</div>
                  <p class="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                    Sets the headline or introduces yourself ("As for me..."), or contrasts two things.
                  </p>
                  <div class="flex items-center justify-between gap-2 rounded-xs bg-[#fdfbf7] dark:bg-[#131518] p-2.5 border border-[#d6d0c4] dark:border-[#343b46]">
                    <div>
                      <div class="hangul font-bold">저는 회사원이에요.</div>
                      <div class="text-xs text-stone-500">As for me, I am an office worker.</div>
                    </div>
                    <app-audio-button text="저는 회사원이에요." size="sm" />
                  </div>
                </div>

                <div class="rounded-sm border border-amber-500/45 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-2">
                  <div class="font-bold text-amber-800 dark:text-amber-300">이 / 가 — Specific Subject &amp; Negation</div>
                  <p class="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                    Always pairs with question words (<span class="hangul font-semibold">뭐, 누구</span>), <span class="hangul font-semibold">있다/없다</span>, and <span class="hangul font-semibold">아니에요</span> ("is not").
                  </p>
                  <div class="flex items-center justify-between gap-2 rounded-xs bg-[#fdfbf7] dark:bg-[#131518] p-2.5 border border-[#d6d0c4] dark:border-[#343b46]">
                    <div>
                      <div class="hangul font-bold">동생이 아니에요. 이름이 뭐예요?</div>
                      <div class="text-xs text-stone-500">Not my sibling. What is your name?</div>
                    </div>
                    <app-audio-button text="동생이 아니에요. 이름이 뭐예요?" size="sm" />
                  </div>
                </div>
              </div>
            </section>

            <!-- Card 2: Object Marker + Connecting Nouns -->
            <section class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <h3 class="text-base font-bold">2. Direct Object (<span class="hangul">을 / 를</span>)</h3>
                <p class="text-sm text-stone-600 dark:text-stone-400">
                  Attaches to whatever noun receives an action (what you eat, read, or watch).
                </p>
                <div class="space-y-2 text-xs sm:text-sm">
                  <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] p-3 border border-[#d6d0c4] dark:border-[#343b46] flex items-center justify-between">
                    <div>
                      <div class="hangul font-bold">책을 읽어요 · 영화를 봐요</div>
                      <div class="text-stone-500 text-xs">I read a book · I watch a movie</div>
                    </div>
                    <app-audio-button text="책을 읽어요. 영화를 봐요." size="sm" />
                  </div>
                  <p class="text-xs text-stone-500 dark:text-stone-400">
                    Speech tip: <span class="hangul font-semibold">무엇을</span> ("what") shortens to <span class="hangul font-bold">뭘 / 뭐</span>. Questions rise <span class="font-mono">[↗]</span>; statements fall <span class="font-mono">[↘]</span>.
                  </p>
                </div>
              </div>

              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <h3 class="text-base font-bold">3. "And / With" (<span class="hangul">하고 · 와 / 과</span>)</h3>
                <p class="text-sm text-stone-600 dark:text-stone-400">
                  In everyday speech, <span class="hangul font-bold text-teal-800 dark:text-teal-300">하고</span> works after <strong>every</strong> noun (vowel or consonant)! Written style uses <span class="hangul font-bold">와</span> (vowel) / <span class="hangul font-bold">과</span> (consonant).
                </p>
                <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] p-3 border border-[#d6d0c4] dark:border-[#343b46] flex items-center justify-between text-xs sm:text-sm">
                  <div>
                    <div class="hangul font-bold">빵하고 우유 · 친구들하고 같이 먹어요.</div>
                    <div class="text-stone-500 text-xs">Bread and milk · Eat together with friends.</div>
                  </div>
                  <app-audio-button text="친구들하고 같이 먹어요." size="sm" />
                </div>
              </div>
            </section>

            <!-- Card 3: 에 vs 에서 + No-에 Time Exception -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-lg font-bold">4. Location &amp; Time Contrast: <span class="hangul">에</span> vs. <span class="hangul">에서</span></h3>
                <span class="text-[11px] font-mono px-2 py-0.5 rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#343b46]">
                  Lessons 5, 7 &amp; 9
                </span>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div class="rounded-sm border border-teal-700/40 bg-teal-50/40 dark:bg-teal-950/25 p-4 flex items-center justify-between gap-3">
                  <div class="space-y-1">
                    <div class="font-bold text-teal-800 dark:text-teal-300">에 — Destination, Static Place, or Time</div>
                    <div class="text-xs text-stone-600 dark:text-stone-400">Used with: <span class="hangul font-semibold">있다, 없다, 가다, 오다</span> &amp; clock/day times.</div>
                    <div class="hangul font-bold pt-1">주말에 회사에 가요. 집에 있어요.</div>
                  </div>
                  <app-audio-button text="주말에 회사에 가요. 집에 있어요." size="sm" />
                </div>

                <div class="rounded-sm border border-emerald-600/40 bg-emerald-50/40 dark:bg-emerald-950/25 p-4 flex items-center justify-between gap-3">
                  <div class="space-y-1">
                    <div class="font-bold text-emerald-800 dark:text-emerald-300">에서 — Where an Action Takes Place ("at / in")</div>
                    <div class="text-xs text-stone-600 dark:text-stone-400">Used with action verbs: <span class="hangul font-semibold">먹다, 읽다, 공부하다, 일하다</span>.</div>
                    <div class="hangul font-bold pt-1">도서관에서 책을 읽었어요.</div>
                  </div>
                  <app-audio-button text="도서관에서 책을 읽었어요." size="sm" />
                </div>
              </div>

              <div class="rounded-sm border border-red-400/50 bg-red-50/60 dark:bg-red-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div class="text-xs font-mono font-bold uppercase text-red-800 dark:text-red-300">
                    Golden Exception · Never add -에 after these 5 words:
                  </div>
                  <div class="hangul font-bold text-base text-red-900 dark:text-red-200 mt-1">
                    오늘 (today) · 내일 (tomorrow) · 어제 (yesterday) · 지금 (now) · 언제 (when)
                  </div>
                </div>
                <app-audio-button text="어제 도서관에서 공부했어요." size="sm" />
              </div>
            </section>
          </div>
        }

        <!-- =========================================================
             TOPIC 4: POINTING, SPACE, REQUESTS & NEGATION
             ========================================================= -->
        @if (activeTopic() === 'space') {
          <div class="space-y-6">
            <!-- Demonstratives -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-4">
              <div class="space-y-1">
                <h3 class="text-lg font-bold">1. Pointing Words (<span class="hangul">이 / 그 / 저</span>)</h3>
                <p class="text-sm text-stone-600 dark:text-stone-400">Always put the pointing word directly before the noun.</p>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div class="rounded-sm border border-teal-700/40 bg-teal-50/50 dark:bg-teal-950/25 p-4">
                  <div class="hangul text-2xl font-bold text-teal-800 dark:text-teal-300">이 (this)</div>
                  <div class="text-xs text-stone-600 dark:text-stone-400 mt-1">Near you (speaker)</div>
                  <div class="hangul font-bold mt-2">이 책 = this book</div>
                </div>
                <div class="rounded-sm border border-amber-500/45 bg-amber-50/50 dark:bg-amber-950/25 p-4">
                  <div class="hangul text-2xl font-bold text-amber-800 dark:text-amber-300">그 (that)</div>
                  <div class="text-xs text-stone-600 dark:text-stone-400 mt-1">Near your listener</div>
                  <div class="hangul font-bold mt-2">그 가방 = that bag</div>
                </div>
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-4">
                  <div class="hangul text-2xl font-bold">저 (that over there)</div>
                  <div class="text-xs text-stone-600 dark:text-stone-400 mt-1">Far from both of you</div>
                  <div class="hangul font-bold mt-2">저 건물 = that building</div>
                </div>
              </div>
            </section>

            <!-- Interactive Spatial Position Map + Live 3D Visual -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-lg font-bold">2. Where Something Is (Position Words)</h3>
                  <p class="text-xs sm:text-sm text-stone-600 dark:text-stone-400 mt-0.5">
                    Word order is reversed from English: <strong class="hangul">[Noun] + [Position] + 에 있어요 / 없어요</strong>
                  </p>
                </div>
                <a routerLink="/play/positions" class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-300 hover:underline">
                  Practice in 3D Lab →
                </a>
              </div>

              <app-spatial-scene-3d
                [activeKey]="selectedPos3dKey()"
                [showLabels]="true"
                [height]="225"
              />

              <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
                @for (pos of positionWords; track pos.ko) {
                  <button
                    type="button"
                    (click)="selectedPos.set(pos)"
                    [class]="
                      selectedPos().ko === pos.ko
                        ? 'p-3 rounded-sm border border-teal-700 dark:border-teal-400 bg-teal-700 text-white text-left transition cursor-pointer'
                        : 'p-3 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] hover:border-teal-700 text-left transition cursor-pointer'
                    "
                  >
                    <div class="hangul font-bold text-base">{{ pos.ko }}</div>
                    <div class="text-xs opacity-85">{{ pos.en }}</div>
                  </button>
                }
              </div>

              @if (selectedPos(); as p) {
                <div class="rounded-sm border border-teal-700/35 bg-[#f4f1ea] dark:bg-[#131518] p-4 flex items-center justify-between gap-3">
                  <div>
                    <div class="hangul text-lg font-bold text-teal-800 dark:text-teal-300">{{ p.example }}</div>
                    <div class="text-xs sm:text-sm text-stone-600 dark:text-stone-400 mt-0.5">{{ p.exampleEn }}</div>
                  </div>
                  <app-audio-button [text]="p.example" size="sm" />
                </div>
              }
            </section>

            <!-- Negation 안 & Polite Requests -(으)세요 -->
            <section class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <h3 class="text-base font-bold">3. Short Negation (<span class="hangul">안</span>) &amp; <span class="hangul">하다</span> Split</h3>
                <p class="text-sm text-stone-600 dark:text-stone-400">
                  Put <span class="hangul font-bold">안</span> right before the verb. Watch out for <span class="hangul font-bold">하다</span> verbs: <span class="hangul font-bold">안</span> goes <em>inside</em> between the noun and <span class="hangul">해요</span>!
                </p>
                <div class="space-y-2 text-xs sm:text-sm">
                  <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-3 flex items-center justify-between">
                    <span><span class="font-mono text-stone-400 mr-1.5">Normal:</span> <span class="hangul font-bold">안 좋아요 · 안 추워요</span></span>
                    <app-audio-button text="안 좋아요" size="sm" />
                  </div>
                  <div class="rounded-sm border border-amber-500/45 bg-amber-50/50 dark:bg-amber-950/25 p-3 flex items-center justify-between">
                    <span><span class="font-mono text-amber-800 dark:text-amber-300 mr-1.5">하다 Split:</span> <span class="hangul font-bold">운동하다 → 운동 <span class="underline">안</span> 해요</span></span>
                    <app-audio-button text="운동 안 해요" size="sm" />
                  </div>
                </div>
              </div>

              <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 space-y-3">
                <h3 class="text-base font-bold">4. Polite Requests (<span class="hangul">-(으)세요</span>)</h3>
                <p class="text-sm text-stone-600 dark:text-stone-400">
                  Means "Please [do verb]". Attach to the verb stem:
                </p>
                <div class="space-y-2 text-xs sm:text-sm">
                  <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-3 flex items-center justify-between">
                    <span>Consonant stem → <span class="hangul font-bold text-teal-800 dark:text-teal-300">-으세요</span> (<span class="hangul">여기 앉으세요</span>)</span>
                    <app-audio-button text="여기 앉으세요" size="sm" />
                  </div>
                  <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-3 flex items-center justify-between">
                    <span>Vowel stem → <span class="hangul font-bold text-amber-800 dark:text-amber-300">-세요</span> (<span class="hangul">커피 주세요</span>)</span>
                    <app-audio-button text="커피 주세요" size="sm" />
                  </div>
                </div>
              </div>
            </section>
          </div>
        }

        <!-- =========================================================
             TOPIC 5: NUMBERS & CLOCK TIME
             ========================================================= -->
        @if (activeTopic() === 'numbers') {
          <div class="space-y-6">
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-lg font-bold">Native Korean vs. Sino-Korean Numbers</h3>
                  <p class="text-xs sm:text-sm text-stone-600 dark:text-stone-400 mt-0.5">
                    Korean uses two number sets depending on what you are counting or measuring.
                  </p>
                </div>
                <a routerLink="/play/numbers" class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-300 hover:underline">
                  Practice in Numbers Lab →
                </a>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <!-- Native -->
                <div class="rounded-sm border border-teal-700/40 bg-teal-50/40 dark:bg-teal-950/20 p-4 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-mono font-bold uppercase text-teal-800 dark:text-teal-300">
                      Native Korean (1–99)
                    </span>
                    <span class="text-xs font-mono text-stone-500">Items · People · Age · Hours</span>
                  </div>
                  <p class="text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                    Shortens right before a counter: <span class="hangul font-bold text-amber-800 dark:text-amber-300">하나→한, 둘→두, 셋→세, 넷→네, 스물→스무</span>.
                  </p>
                  <div class="grid grid-cols-4 gap-1.5 text-xs font-mono text-center">
                    @for (n of nativeList; track n.num) {
                      <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2">
                        <div class="text-stone-400">{{ n.num }}</div>
                        <div class="hangul font-bold text-sm">{{ n.ko }}</div>
                      </div>
                    }
                  </div>
                </div>

                <!-- Sino -->
                <div class="rounded-sm border border-amber-500/45 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-mono font-bold uppercase text-amber-800 dark:text-amber-300">
                      Sino-Korean
                    </span>
                    <span class="text-xs font-mono text-stone-500">Minutes · Dates · Money · Floors</span>
                  </div>
                  <p class="text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                    Used for <span class="hangul">분, 월/일, 원, 층, 번, 호</span>. Irregular months: <strong class="hangul text-red-700 dark:text-red-400">6월 유월 · 10월 시월</strong>.
                  </p>
                  <div class="grid grid-cols-4 gap-1.5 text-xs font-mono text-center">
                    @for (n of sinoList; track n.num) {
                      <div class="rounded-xs border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-2">
                        <div class="text-stone-400">{{ n.num }}</div>
                        <div class="hangul font-bold text-sm">{{ n.ko }}</div>
                      </div>
                    }
                  </div>
                </div>
              </div>
            </section>

            <!-- Clock Time Equation -->
            <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-4">
              <h3 class="text-lg font-bold">How to Tell Time (<span class="hangul">시</span> = Hour, <span class="hangul">분</span> = Minute)</h3>
              <p class="text-sm text-stone-600 dark:text-stone-400">
                Always mix the two systems: <strong>Native</strong> for the hour (<span class="hangul">시</span>) + <strong>Sino</strong> for the minute (<span class="hangul">분</span>).
              </p>

              <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-4 flex flex-wrap items-center gap-2.5 text-sm font-bold">
                <span class="px-3 py-1.5 rounded-sm bg-teal-700 text-white hangul">[Native] + 시 (hour)</span>
                <span class="font-mono text-stone-400">+</span>
                <span class="px-3 py-1.5 rounded-sm bg-amber-700 text-white hangul">[Sino] + 분 (min)</span>
                <span class="font-mono text-stone-400">=</span>
                <span class="hangul text-base text-stone-900 dark:text-stone-100">일곱 시 삼십 분 (7:30) · 두 시 십오 분 (2:15)</span>
                <app-audio-button text="일곱 시 삼십 분이에요." size="sm" />
              </div>
            </section>
          </div>
        }

        <!-- =========================================================
             TOPIC 6: SEARCHABLE MASTER CHEAT SHEET
             ========================================================= -->
        @if (activeTopic() === 'cheatsheet') {
          <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-1.5">
                @for (lf of lessonFilters; track lf.id) {
                  <button
                    type="button"
                    (click)="cheatLessonFilter.set(lf.id)"
                    [class]="
                      cheatLessonFilter() === lf.id
                        ? 'px-3 py-1.5 rounded-sm text-xs font-mono font-bold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                        : 'px-3 py-1.5 rounded-sm text-xs font-mono font-semibold border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300 cursor-pointer'
                    "
                  >
                    {{ lf.label }}
                  </button>
                }
              </div>

              <input
                type="text"
                [value]="cheatQuery()"
                (input)="onCheatQuery($event)"
                placeholder="Search pattern (e.g. past, 에서, object)..."
                class="w-full sm:w-64 rounded-sm border border-[#c8c1b4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <!-- Mobile Cards -->
            <div class="md:hidden space-y-2.5">
              @for (row of filteredCheatRows(); track row.grammar) {
                <div class="rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea]/70 dark:bg-[#131518] p-3.5 space-y-1.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="hangul font-bold text-base text-teal-800 dark:text-teal-300">{{ row.grammar }}</span>
                    <span class="font-mono text-[11px] px-2 py-0.5 rounded-xs border border-[#d6d0c4] dark:border-[#343b46] text-stone-500">{{ row.lesson }}</span>
                  </div>
                  <div class="text-xs font-semibold text-stone-800 dark:text-stone-200">{{ row.functionEn }}</div>
                  <div class="text-xs text-stone-500 dark:text-stone-400">{{ row.rule }}</div>
                  <div class="pt-1.5 border-t border-[#e5dfd4] dark:border-[#262b33] flex items-center justify-between gap-2">
                    <div>
                      <div class="hangul text-sm font-semibold">{{ row.example }}</div>
                      <div class="text-[11px] text-stone-500">{{ row.exampleEn }}</div>
                    </div>
                    <app-audio-button [text]="row.example" size="sm" />
                  </div>
                </div>
              }
            </div>

            <!-- Desktop Table -->
            <div class="hidden md:block overflow-x-auto">
              <table class="w-full text-left border-collapse text-sm">
                <thead>
                  <tr class="border-b border-[#d6d0c4] dark:border-[#343b46] font-mono text-[11px] uppercase text-stone-500 dark:text-stone-400">
                    <th class="py-2.5 pr-3">Lesson</th>
                    <th class="py-2.5 pr-3">Pattern</th>
                    <th class="py-2.5 pr-3">How It Works</th>
                    <th class="py-2.5 pr-3">Meaning</th>
                    <th class="py-2.5">Example</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#e5dfd4] dark:divide-[#262b33]">
                  @for (row of filteredCheatRows(); track row.grammar) {
                    <tr class="hover:bg-[#f4f1ea]/60 dark:hover:bg-[#131518]/60">
                      <td class="py-3 pr-3 font-mono text-xs text-stone-500 whitespace-nowrap">{{ row.lesson }}</td>
                      <td class="py-3 pr-3 hangul font-bold text-teal-800 dark:text-teal-300 whitespace-nowrap">{{ row.grammar }}</td>
                      <td class="py-3 pr-3 text-xs text-stone-600 dark:text-stone-400">{{ row.rule }}</td>
                      <td class="py-3 pr-3 text-xs font-medium">{{ row.functionEn }}</td>
                      <td class="py-3">
                        <div class="flex items-center justify-between gap-2">
                          <div>
                            <div class="hangul font-semibold text-sm">{{ row.example }}</div>
                            <div class="text-xs text-stone-500">{{ row.exampleEn }}</div>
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

        <!-- Previous / Next Topic Navigation Footer -->
        <div class="flex items-center justify-between gap-3 pt-2 border-t border-[#d6d0c4] dark:border-[#2c313a]">
          @if (prevTopic(); as prev) {
            <button
              type="button"
              (click)="selectTopic(prev.id)"
              class="px-4 py-2.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] hover:border-teal-700 text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              ← {{ prev.shortTitle }}
            </button>
          } @else {
            <div></div>
          }

          @if (nextTopic(); as next) {
            <button
              type="button"
              (click)="selectTopic(next.id)"
              class="px-4 py-2.5 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              Next: {{ next.shortTitle }} →
            </button>
          } @else {
            <a
              routerLink="/"
              class="px-4 py-2.5 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition"
            >
              Back to Practice →
            </a>
          }
        </div>
      </main>
    </div>
  `,
})
export class GrammarGuideComponent {
  protected readonly progress = inject(ProgressService);

  protected readonly topics = GRAMMAR_TOPICS;
  protected readonly activeTopic = signal<GrammarTopicId>('batchim');
  protected readonly batchimInput = signal<string>('회사원');
  protected readonly cheatQuery = signal<string>('');
  protected readonly cheatLessonFilter = signal<CheatLessonFilter>('all');

  protected readonly textSizes = [
    { value: 'sm' as const, label: 'S' },
    { value: 'md' as const, label: 'M' },
    { value: 'lg' as const, label: 'L' },
    { value: 'xl' as const, label: 'XL' },
  ];

  protected readonly lessonFilters: { id: CheatLessonFilter; label: string }[] = [
    { id: 'all', label: 'All Lessons' },
    { id: 'L1-3', label: 'L1–3' },
    { id: 'L4-6', label: 'L4–6' },
    { id: 'L7-9', label: 'L7–9' },
  ];

  protected readonly batchimSamples = BATCHIM_SAMPLES;
  protected readonly batchimRuleRows = BATCHIM_RULE_ROWS;
  protected readonly conjugationDemos = CONJUGATION_DEMOS;
  protected readonly selectedDemo = signal<ConjugationDemo>(CONJUGATION_DEMOS[0]);
  protected readonly positionWords = POSITION_WORDS;
  protected readonly selectedPos = signal<PositionWord>(POSITION_WORDS[0]);
  protected readonly selectedPos3dKey = computed<SpatialKey>(() => {
    const ko = this.selectedPos().ko;
    return ko.startsWith('아래') ? '아래' : (ko as SpatialKey);
  });
  protected readonly nativeList = NATIVE_NUMBERS;
  protected readonly sinoList = SINO_NUMBERS;

  protected readonly currentTopicMeta = computed(
    () => this.topics.find((t) => t.id === this.activeTopic()) ?? this.topics[0]
  );

  protected readonly prevTopic = computed(() => {
    const idx = this.topics.findIndex((t) => t.id === this.activeTopic());
    return idx > 0 ? this.topics[idx - 1] : null;
  });

  protected readonly nextTopic = computed(() => {
    const idx = this.topics.findIndex((t) => t.id === this.activeTopic());
    return idx >= 0 && idx < this.topics.length - 1 ? this.topics[idx + 1] : null;
  });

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
    const lf = this.cheatLessonFilter();
    return CHEAT_ROWS.filter((r) => {
      if (lf !== 'all' && r.group !== lf) return false;
      if (!q) return true;
      return (
        r.grammar.toLowerCase().includes(q) ||
        r.rule.toLowerCase().includes(q) ||
        r.functionEn.toLowerCase().includes(q) ||
        r.example.toLowerCase().includes(q) ||
        r.exampleEn.toLowerCase().includes(q) ||
        r.lesson.toLowerCase().includes(q)
      );
    });
  });

  selectTopic(id: GrammarTopicId): void {
    this.activeTopic.set(id);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  onBatchimInput(event: Event): void {
    this.batchimInput.set((event.target as HTMLInputElement).value);
  }

  onCheatQuery(event: Event): void {
    this.cheatQuery.set((event.target as HTMLInputElement).value);
  }
}

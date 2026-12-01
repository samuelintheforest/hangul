import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FilterScope } from '../../core/models/progress.model';
import { ProgressService } from '../../core/services/progress.service';
import { VocabDataService } from '../../core/services/vocab-data.service';
import { ProgressRingComponent } from '../../shared/components/progress-ring.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, ProgressRingComponent],
  template: `
    <div class="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100">
      <!-- Top Bar -->
      <header class="sticky top-0 z-20 bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200/80 dark:border-slate-800">
        <div class="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold hangul text-lg shadow-sm">
              한
            </div>
            <div>
              <span class="font-bold text-base tracking-tight text-slate-900 dark:text-white">HangulFlow</span>
              <span class="hidden sm:inline-block ml-2 text-xs px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-medium">
                Korean 1A
              </span>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <!-- Romanization Toggle -->
            <button
              type="button"
              (click)="progress.toggleRomanization()"
              [class]="
                progress.settings().showRomanization
                  ? 'px-2.5 py-1.5 rounded-xl text-xs font-mono font-semibold border border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 transition cursor-pointer'
                  : 'px-2.5 py-1.5 rounded-xl text-xs font-mono font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer'
              "
              title="Show or hide romanization globally"
            >
              [abc]
            </button>

            <!-- Auto-play Audio Toggle -->
            <button
              type="button"
              (click)="progress.toggleAutoPlayAudio()"
              [class]="
                progress.settings().autoPlayAudio
                  ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 transition cursor-pointer'
                  : 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer'
              "
              title="Toggle auto-play Korean pronunciation"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
              <span class="hidden sm:inline">Auto Audio</span>
            </button>

            <!-- Theme Toggle -->
            <button
              type="button"
              (click)="progress.toggleTheme()"
              class="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-400 transition cursor-pointer"
              title="Toggle Light / Dark Mode"
              aria-label="Toggle Light / Dark Mode"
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

            <!-- Settings / CSV Import -->
            <button
              type="button"
              (click)="showSettings.set(true)"
              class="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-400 transition cursor-pointer"
              title="CSV Deck & Progress Settings"
              aria-label="Settings"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <main class="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        @if (vocabData.isLoading()) {
          <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading Korean 1A vocabulary dataset...
          </div>
        } @else if (vocabData.error()) {
          <div class="rounded-2xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 p-6 text-rose-700 dark:text-rose-300 text-sm">
            {{ vocabData.error() }}
          </div>
        } @else {
          <!-- Hero Mastery Section -->
          <section class="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <!-- Prominent Verbs Learned Hero Card -->
            <div class="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/90 p-6 shadow-sm flex flex-col justify-between gap-5">
              <div class="flex items-center justify-between gap-5">
                <div class="space-y-1.5">
                  <div class="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    <span class="w-2 h-2 rounded-full bg-indigo-500"></span>
                    Verbs Mastery Tracker
                  </div>
                  <h2 class="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {{ progress.verbsStats().mastered }}
                    <span class="text-slate-400 dark:text-slate-500 font-medium text-xl">
                      / {{ progress.verbsStats().total }} Verbs Mastered
                    </span>
                  </h2>
                  <p class="text-sm text-slate-500 dark:text-slate-400">
                    {{ progress.verbsStats().learning }} currently learning · Master a word with 3 correct answers &amp; 2+ streak.
                  </p>
                </div>

                <app-progress-ring [percentage]="progress.verbsStats().percentage" [size]="88" />
              </div>

              <div class="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-700/70">
                <button
                  type="button"
                  (click)="reviewUnmasteredVerbs('/play/match')"
                  class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition cursor-pointer"
                >
                  Review Unmastered Verbs
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                    <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
                  </svg>
                </button>
                <button
                  type="button"
                  (click)="reviewUnmasteredVerbs('/play/conjugation')"
                  class="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-slate-700 dark:text-slate-200 text-sm font-semibold transition cursor-pointer"
                >
                  Conjugate Verbs
                </button>
              </div>
            </div>

            <!-- Secondary Trackers -->
            <div class="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
              @for (stat of secondaryStats(); track stat.label) {
                <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/90 px-5 py-4 shadow-sm flex flex-col justify-center">
                  <div class="flex items-center justify-between text-sm mb-2">
                    <span class="font-semibold text-slate-700 dark:text-slate-200">{{ stat.label }}</span>
                    <span class="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {{ stat.mastered }} / {{ stat.total }}
                    </span>
                  </div>
                  <div class="h-2 rounded-full bg-slate-100 dark:bg-slate-700/70 overflow-hidden">
                    <div
                      class="h-full rounded-full bg-indigo-500 transition-all duration-500"
                      [style.width.%]="stat.percentage"
                    ></div>
                  </div>
                </div>
              }
            </div>
          </section>

          <!-- Deck Filter Bar -->
          <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/90 p-4 sm:p-5 shadow-sm">
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mr-1">
                  Study Deck
                </span>

                @for (opt of scopeOptions; track opt.value) {
                  <button
                    type="button"
                    (click)="setScope(opt.value)"
                    [class]="
                      progress.activeFilter().scope === opt.value
                        ? 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 text-white transition cursor-pointer'
                        : 'px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 hover:border-indigo-400 transition cursor-pointer'
                    "
                  >
                    {{ opt.label }}
                    @if (opt.value === 'missed' && progress.recentlyMissedCount() > 0) {
                      <span class="ml-1 px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px]">
                        {{ progress.recentlyMissedCount() }}
                      </span>
                    }
                  </button>
                }
              </div>

              <div class="text-xs font-medium text-slate-500 dark:text-slate-400">
                <span class="font-semibold text-indigo-600 dark:text-indigo-400">{{ filteredCount() }}</span>
                words selected
              </div>
            </div>

            @if (progress.activeFilter().scope === 'category') {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 pt-4 border-t border-slate-100 dark:border-slate-700/70">
                <div>
                  <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Category</label>
                  <select
                    [value]="progress.activeFilter().category ?? ''"
                    (change)="onCategoryChange($event)"
                    class="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">All Categories</option>
                    @for (cat of vocabData.categories(); track cat.name) {
                      <option [value]="cat.name">{{ cat.name }} ({{ cat.count }})</option>
                    }
                  </select>
                </div>

                <div>
                  <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Subcategory</label>
                  <select
                    [value]="progress.activeFilter().subcategory ?? ''"
                    (change)="onSubcategoryChange($event)"
                    [disabled]="!progress.activeFilter().category"
                    class="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                  >
                    <option value="">All Subcategories</option>
                    @for (sub of availableSubcategories(); track sub) {
                      <option [value]="sub">{{ sub }}</option>
                    }
                  </select>
                </div>
              </div>
            }
          </section>

          <!-- 5 Learning Modes -->
          <section class="space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Study Modes
              </h2>
              <span class="text-xs text-slate-400 dark:text-slate-500">Keyboard shortcuts enabled inside every mode</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <!-- Game 1: Quick Match -->
              <a
                routerLink="/play/match"
                class="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/90 p-6 shadow-sm hover:border-indigo-400 dark:hover:border-indigo-500 transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5">
                        <rect width="7" height="7" x="3" y="3" rx="1" />
                        <rect width="7" height="7" x="14" y="3" rx="1" />
                        <rect width="7" height="7" x="14" y="14" rx="1" />
                        <rect width="7" height="7" x="3" y="14" rx="1" />
                      </svg>
                    </span>
                    <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300">
                      Quizlet Learn
                    </span>
                  </div>
                  <h3 class="text-lg font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                    4-Option Quick Match
                  </h3>
                  <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Smart distractors from the same category, instant TTS audio, and KR↔EN direction toggle.
                  </p>
                </div>
                <div class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                  Start round <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>

              <!-- Game 2: Sentence Organizer -->
              <a
                routerLink="/play/sentences"
                class="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/90 p-6 shadow-sm hover:border-indigo-400 dark:hover:border-indigo-500 transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5">
                        <path d="M4 7h16" /><path d="M4 12h10" /><path d="M4 17h14" />
                      </svg>
                    </span>
                    <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Hover Help
                    </span>
                  </div>
                  <h3 class="text-lg font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                    Sentence Organizer
                  </h3>
                  <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Arrange Korean word tiles from English prompts. Hover any chip to decode roots &amp; particles.
                  </p>
                </div>
                <div class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                  Build sentences <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>

              <!-- Game 3: Conjugation Forge -->
              <a
                routerLink="/play/conjugation"
                class="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/90 p-6 shadow-sm hover:border-indigo-400 dark:hover:border-indigo-500 transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5">
                        <path d="m18 16 4-4-4-4" /><path d="m6 8-4 4 4 4" /><path d="m14.5 4-5 16" />
                      </svg>
                    </span>
                    <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      아/어요 · 았/었어요
                    </span>
                  </div>
                  <h3 class="text-lg font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                    Conjugation Forge
                  </h3>
                  <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Master all 61 verbs &amp; adjectives with irregular rule badges (ㅂ, ㄷ, ㅡ, 르, ㅎ) and Hangul typing.
                  </p>
                </div>
                <div class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                  Forge conjugations <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>

              <!-- Game 4: Numbers & Counters Lab -->
              <a
                routerLink="/play/numbers"
                class="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/90 p-6 shadow-sm hover:border-indigo-400 dark:hover:border-indigo-500 transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5">
                        <line x1="4" x2="20" y1="9" y2="9" /><line x1="4" x2="20" y1="15" y2="15" /><line x1="10" x2="8" y1="3" y2="21" /><line x1="16" x2="14" y1="3" y2="21" />
                      </svg>
                    </span>
                    <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      4 Mini-Drills
                    </span>
                  </div>
                  <h3 class="text-lg font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                    Numbers &amp; Counters Lab
                  </h3>
                  <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Native vs. Sino classifier, counter matching, 한/두/세/네/스무 shortened forms, and real-life phrases.
                  </p>
                </div>
                <div class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                  Enter lab <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>

              <!-- Game 5: Classic Flashcards -->
              <a
                routerLink="/play/flashcards"
                class="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/90 p-6 shadow-sm hover:border-indigo-400 dark:hover:border-indigo-500 transition flex flex-col justify-between gap-4 md:col-span-2 lg:col-span-2"
              >
                <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div class="flex items-center gap-2 mb-3">
                      <span class="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5">
                          <rect width="18" height="14" x="3" y="5" rx="2" />
                          <path d="M3 10h18" />
                        </svg>
                      </span>
                      <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300">
                        3D Flip · Space &amp; Arrows
                      </span>
                    </div>
                    <h3 class="text-lg font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                      Classic Quizlet Flashcards
                    </h3>
                    <p class="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
                      Distraction-free 3D flip cards with Spacebar flip, Left/Right self-grading, instant pronunciation, and present/past polite previews on verb &amp; adjective backs.
                    </p>
                  </div>
                </div>
                <div class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                  Open deck <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>
            </div>
          </section>
        }
      </main>

      <!-- Settings / CSV Import Modal -->
      @if (showSettings()) {
        <div
          class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          (click)="showSettings.set(false)"
        >
          <div
            class="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-6 shadow-2xl space-y-5 animate-pop"
            (click)="$event.stopPropagation()"
          >
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-bold text-slate-900 dark:text-white">Deck &amp; Progress Settings</h3>
              <button
                type="button"
                (click)="showSettings.set(false)"
                class="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div class="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 p-4 space-y-2 text-sm">
              <div class="flex justify-between">
                <span class="text-slate-500 dark:text-slate-400">Active Deck</span>
                <span class="font-semibold">{{ vocabData.entries().length }} words</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-500 dark:text-slate-400">Source</span>
                <span class="font-medium text-indigo-600 dark:text-indigo-400">
                  {{ vocabData.isCustomCsv() ? 'Custom Imported CSV' : 'Built-in Korean 1A CSV' }}
                </span>
              </div>
            </div>

            <div class="space-y-2">
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Import Updated CSV (saved locally)
              </label>
              <input
                type="file"
                accept=".csv,text/csv"
                (change)="onCsvFileSelected($event)"
                class="block w-full text-xs text-slate-500 dark:text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 dark:file:bg-indigo-500/20 file:text-indigo-700 dark:file:text-indigo-300 hover:file:bg-indigo-100 cursor-pointer"
              />
              @if (importFeedback()) {
                <p class="text-xs text-emerald-600 dark:text-emerald-400">{{ importFeedback() }}</p>
              }
              @if (importError()) {
                <p class="text-xs text-rose-600 dark:text-rose-400">{{ importError() }}</p>
              }
            </div>

            <div class="flex flex-col gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/70">
              @if (vocabData.isCustomCsv()) {
                <button
                  type="button"
                  (click)="onResetCsv()"
                  class="w-full py-2 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer"
                >
                  Restore Built-in Korean 1A CSV
                </button>
              }

              @if (!confirmResetProgress()) {
                <button
                  type="button"
                  (click)="confirmResetProgress.set(true)"
                  class="w-full py-2 px-4 rounded-xl border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                >
                  Reset Mastery Progress
                </button>
              } @else {
                <div class="flex gap-2">
                  <button
                    type="button"
                    (click)="onConfirmResetProgress()"
                    class="flex-1 py-2 px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    (click)="confirmResetProgress.set(false)"
                    class="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class DashboardComponent {
  protected readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
  private readonly router = inject(Router);

  protected readonly showSettings = signal(false);
  protected readonly importFeedback = signal<string | null>(null);
  protected readonly importError = signal<string | null>(null);
  protected readonly confirmResetProgress = signal(false);

  protected readonly scopeOptions: { value: FilterScope; label: string }[] = [
    { value: 'all', label: 'All (374)' },
    { value: 'category', label: 'By Category' },
    { value: 'unmastered', label: 'Unmastered Only' },
    { value: 'missed', label: 'Missed Recently' },
  ];

  protected readonly secondaryStats = computed(() => [
    this.progress.adjectivesStats(),
    this.progress.numbersStats(),
    this.progress.totalStats(),
  ]);

  protected readonly availableSubcategories = computed(() => {
    const cat = this.progress.activeFilter().category;
    if (!cat) return [];
    return this.vocabData.subcategoriesByCategory().get(cat) ?? [];
  });

  protected readonly filteredCount = computed(
    () => this.progress.filterEntries(this.vocabData.entries()).length
  );

  setScope(scope: FilterScope): void {
    const prev = this.progress.activeFilter();
    this.progress.setFilter({
      scope,
      category: scope === 'category' ? prev.category : undefined,
      subcategory: scope === 'category' ? prev.subcategory : undefined,
    });
  }

  onCategoryChange(event: Event): void {
    const category = (event.target as HTMLSelectElement).value || undefined;
    this.progress.setFilter({
      scope: 'category',
      category,
      subcategory: undefined,
    });
  }

  onSubcategoryChange(event: Event): void {
    const subcategory = (event.target as HTMLSelectElement).value || undefined;
    const prev = this.progress.activeFilter();
    this.progress.setFilter({
      scope: 'category',
      category: prev.category,
      subcategory,
    });
  }

  reviewUnmasteredVerbs(targetRoute: string): void {
    this.progress.setFilter({ scope: 'unmastered', category: 'Verb' });
    void this.router.navigateByUrl(targetRoute);
  }

  async onCsvFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.importFeedback.set(null);
    this.importError.set(null);

    try {
      const text = await file.text();
      const { count } = this.vocabData.importCustomCsv(text);
      this.importFeedback.set(`Imported ${count} vocabulary rows from ${file.name}.`);
    } catch (err) {
      this.importError.set(err instanceof Error ? err.message : 'Failed to parse CSV file.');
    } finally {
      input.value = '';
    }
  }

  async onResetCsv(): Promise<void> {
    this.importFeedback.set(null);
    this.importError.set(null);
    await this.vocabData.resetToDefaultCsv();
    this.importFeedback.set('Restored built-in Korean 1A CSV dataset.');
  }

  onConfirmResetProgress(): void {
    this.progress.resetProgress();
    this.confirmResetProgress.set(false);
  }
}

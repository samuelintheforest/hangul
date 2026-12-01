import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AudioReadMode,
  AudioSpeedMode,
  FilterScope,
  RandomnessMode,
  StatusSubFilter,
  TextSizeOption,
  VerbDisplayForm,
} from '../../core/models/progress.model';
import { ProgressService, getMasteryStateLabel } from '../../core/services/progress.service';
import { PwaInstallService } from '../../core/services/pwa-install.service';
import { VocabDataService } from '../../core/services/vocab-data.service';
import { ProgressRingComponent } from '../../shared/components/progress-ring.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, ProgressRingComponent],
  template: `
    <div class="min-h-screen bg-[#f4f1ea] dark:bg-[#131518] text-stone-900 dark:text-stone-100">
      <!-- Top Bar -->
      <header class="sticky top-0 z-20 bg-[#f4f1ea]/95 dark:bg-[#131518]/95 backdrop-blur border-b border-[#d6d0c4] dark:border-[#2c313a]">
        <div class="max-w-5xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 sm:gap-3 min-w-0">
            <div class="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-sm bg-teal-700 dark:bg-teal-600 text-[#faf7f0] border border-teal-900/30 flex items-center justify-center font-bold hangul text-base sm:text-lg">
              한
            </div>
            <div class="min-w-0 flex items-center">
              <span class="font-bold text-sm sm:text-base tracking-tight uppercase text-stone-900 dark:text-stone-100 truncate">
                Hangu
              </span>
              <span class="hidden sm:inline-block ml-2.5 text-[11px] font-mono px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-teal-800 dark:text-teal-300 font-semibold shrink-0">
                Korean Vocabulary &amp; Grammar Trainer
              </span>
            </div>
          </div>

          <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
            @if (pwaInstall.canInstall() && !pwaInstall.isStandalone()) {
              <button
                type="button"
                (click)="pwaInstall.promptInstall()"
                class="inline-flex items-center gap-1 px-2.5 h-[34px] sm:h-9 rounded-sm text-[12px] sm:text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition cursor-pointer"
                title="Install Hangu to your home screen"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" x2="12" y1="15" y2="3" />
                </svg>
                <span class="hidden sm:inline">Install App</span>
              </button>
            }

            <!-- Text Size Selector (tablet/desktop inline) -->
            <div
              class="hidden md:inline-flex items-center rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5"
              title="Set page text size"
            >
              @for (sz of textSizes; track sz.value) {
                <button
                  type="button"
                  (click)="progress.setTextSize(sz.value)"
                  [class]="
                    progress.settings().textSize === sz.value
                      ? 'px-2 py-1 rounded-xs text-xs font-mono font-bold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 transition cursor-pointer'
                      : 'px-2 py-1 rounded-xs text-xs font-mono font-semibold text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
                  "
                >
                  {{ sz.short }}
                </button>
              }
            </div>

            <!-- Mobile Quick Text & Audio Drawer Toggle -->
            <button
              type="button"
              (click)="showQuickControls.set(!showQuickControls())"
              [class]="
                showQuickControls()
                  ? 'md:hidden px-2 h-[34px] rounded-sm text-[12px] font-mono font-semibold border border-teal-700 dark:border-teal-400 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 transition cursor-pointer'
                  : 'md:hidden px-2 h-[34px] rounded-sm text-[12px] font-mono font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-300 transition cursor-pointer'
              "
              title="Text size & audio mode"
            >
              Aa
            </button>

            <!-- Audio Read Mode Selector -->
            <div
              class="hidden lg:inline-flex items-center rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5"
              title="Choose what Korean audio speaks"
            >
              @for (mode of audioModes; track mode.value) {
                <button
                  type="button"
                  (click)="progress.setAudioReadMode(mode.value)"
                  [class]="
                    progress.settings().audioReadMode === mode.value
                      ? 'px-2.5 py-1 rounded-xs text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white transition cursor-pointer'
                      : 'px-2.5 py-1 rounded-xs text-xs font-medium text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
                  "
                >
                  {{ mode.short }}
                </button>
              }
            </div>

            <!-- Romanization Toggle -->
            <button
              type="button"
              (click)="progress.toggleRomanization()"
              [class]="
                progress.settings().showRomanization
                  ? 'px-2 sm:px-2.5 h-[34px] sm:h-9 rounded-sm text-[12px] sm:text-xs font-mono font-semibold border border-teal-700 dark:border-teal-400 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 transition cursor-pointer'
                  : 'px-2 sm:px-2.5 h-[34px] sm:h-9 rounded-sm text-[12px] sm:text-xs font-mono font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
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
                  ? 'inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 h-[34px] sm:h-9 rounded-sm text-[12px] sm:text-xs font-medium border border-teal-700 dark:border-teal-400 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 transition cursor-pointer'
                  : 'inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 h-[34px] sm:h-9 rounded-sm text-[12px] sm:text-xs font-medium border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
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
              class="inline-flex items-center justify-center w-[34px] h-[34px] sm:w-9 sm:h-9 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-300 hover:border-teal-700 dark:hover:border-teal-400 transition cursor-pointer"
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
              class="inline-flex items-center justify-center w-[34px] h-[34px] sm:w-9 sm:h-9 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-300 hover:border-teal-700 dark:hover:border-teal-400 transition cursor-pointer"
              title="Study Preferences & CSV Settings"
              aria-label="Settings"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
          </div>
        </div>

        <!-- Mobile Quick Controls Drawer -->
        @if (showQuickControls()) {
          <div class="md:hidden border-t border-[#d6d0c4] dark:border-[#2c313a] px-3 py-2 bg-[#fdfbf7] dark:bg-[#181b20]">
            <div class="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-1.5">
                <span class="text-[11px] font-mono uppercase text-stone-500">Text:</span>
                <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] p-0.5">
                  @for (sz of textSizes; track sz.value) {
                    <button
                      type="button"
                      (click)="progress.setTextSize(sz.value)"
                      [class]="
                        progress.settings().textSize === sz.value
                          ? 'px-2 py-1 rounded-xs text-[11px] font-mono font-bold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                          : 'px-2 py-1 rounded-xs text-[11px] font-mono font-semibold text-stone-500 dark:text-stone-400 cursor-pointer'
                      "
                    >
                      {{ sz.short }}
                    </button>
                  }
                </div>
              </div>

              <div class="flex items-center gap-1.5">
                <span class="text-[11px] font-mono uppercase text-stone-500">Audio:</span>
                <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] p-0.5">
                  @for (mode of audioModes; track mode.value) {
                    <button
                      type="button"
                      (click)="progress.setAudioReadMode(mode.value)"
                      [class]="
                        progress.settings().audioReadMode === mode.value
                          ? 'px-2 py-1 rounded-xs text-[11px] font-semibold bg-teal-700 dark:bg-teal-600 text-white cursor-pointer'
                          : 'px-2 py-1 rounded-xs text-[11px] font-medium text-stone-500 dark:text-stone-400 cursor-pointer'
                      "
                    >
                      {{ mode.short }}
                    </button>
                  }
                </div>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="text-[11px] font-mono uppercase text-stone-500">Speed:</span>
                <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] p-0.5">
                  @for (sp of audioSpeedOptions; track sp.value) {
                    <button
                      type="button"
                      (click)="progress.setAudioSpeed(sp.value)"
                      [class]="
                        progress.settings().audioSpeed === sp.value
                          ? 'px-2 py-1 rounded-xs text-[11px] font-semibold bg-amber-700 dark:bg-amber-600 text-white cursor-pointer'
                          : 'px-2 py-1 rounded-xs text-[11px] font-medium text-stone-500 dark:text-stone-400 cursor-pointer'
                      "
                    >
                      {{ sp.short }}
                    </button>
                  }
                </div>
              </div>
            </div>
          </div>
        }
      </header>

      <main class="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        @if (vocabData.isLoading()) {
          <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-10 text-center text-sm font-mono text-stone-500 dark:text-stone-400">
            Loading Korean 1A vocabulary dataset...
          </div>
        } @else if (vocabData.error()) {
          <div class="rounded-md border border-red-400 dark:border-red-500/40 bg-red-50 dark:bg-red-950/20 p-6 text-red-800 dark:text-red-300 text-sm">
            {{ vocabData.error() }}
          </div>
        } @else {
          <!-- Hero Mastery Section -->
          <section class="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <!-- Prominent Verbs Learned Hero Card -->
            <div class="lg:col-span-7 rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div class="flex items-center justify-between gap-4">
                <div class="space-y-1.5">
                  <div class="inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400">
                    <span class="w-2 h-2 bg-teal-700 dark:bg-teal-400"></span>
                    Verbs Mastery Tracker
                  </div>
                  <h2 class="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100 tabular-nums">
                    {{ progress.verbsStats().mastered }}
                    <span class="text-stone-400 dark:text-stone-500 font-medium text-xl">
                      / {{ progress.verbsStats().total }} Learned
                    </span>
                  </h2>
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono">
                    <span class="text-emerald-700 dark:text-emerald-400 font-semibold">
                      ★ {{ progress.verbsStats().fullyMastered }} Fully Mastered
                    </span>
                    <span class="text-sky-700 dark:text-sky-400 font-semibold">
                      ◆ {{ progress.verbsStats().known }} Known
                    </span>
                    <span class="text-amber-700 dark:text-amber-400 font-semibold">
                      ● {{ progress.verbsStats().familiar }} Familiar
                    </span>
                    <span class="text-stone-500 dark:text-stone-400">
                      ○ {{ progress.verbsStats().fresh }} Unseen
                    </span>
                  </div>
                </div>

                <app-progress-ring [percentage]="progress.verbsStats().percentage" [size]="86" />
              </div>

              <div class="flex flex-wrap items-center gap-2 pt-3 border-t border-[#e5dfd4] dark:border-[#2e343d]">
                <button
                  type="button"
                  (click)="reviewUnmasteredVerbs('/play/match')"
                  class="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
                >
                  Learn Unmastered Verbs →
                </button>
                @if (progress.dueReviewsCount() > 0) {
                  <button
                    type="button"
                    (click)="launchScope('/play/match', 'due')"
                    class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
                  >
                    SRS Due ({{ progress.dueReviewsCount() }})
                  </button>
                }
                <button
                  type="button"
                  (click)="showTroubleWords.set(true)"
                  [class]="
                    progress.leechCount() > 0
                      ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-red-400 dark:border-red-500/50 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300 text-xs sm:text-sm font-semibold transition cursor-pointer'
                      : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] hover:border-teal-700 dark:hover:border-teal-400 text-stone-700 dark:text-stone-300 text-xs sm:text-sm font-semibold transition cursor-pointer'
                  "
                >
                  Trouble Words ({{ progress.leechCount() }})
                </button>
              </div>
            </div>

            <!-- Secondary Trackers (showing Mastered + Still Learning + New) -->
            <div class="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
              @for (stat of secondaryStats(); track stat.label) {
                <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] px-4 py-3.5 flex flex-col justify-center gap-1.5">
                  <div class="flex items-center justify-between text-sm">
                    <span class="font-semibold text-stone-800 dark:text-stone-200">{{ stat.label }}</span>
                    <span class="font-mono text-xs font-semibold text-stone-600 dark:text-stone-300 tabular-nums">
                      {{ stat.mastered }}/{{ stat.total }}
                    </span>
                  </div>
                  <!-- Dual-segment progress bar: Mastered (Teal) + Still Learning (Amber) -->
                  <div class="h-2 rounded-xs bg-[#e7e1d6] dark:bg-[#2a3038] overflow-hidden flex">
                    <div
                      class="h-full bg-teal-700 dark:bg-teal-500 transition-all duration-500"
                      [style.width.%]="stat.percentage"
                    ></div>
                    <div
                      class="h-full bg-amber-500 dark:bg-amber-400 transition-all duration-500"
                      [style.width.%]="learningPercent(stat.learning, stat.total)"
                    ></div>
                  </div>
                  <div class="flex items-center justify-between text-[11px] font-mono text-stone-500 dark:text-stone-400">
                    <span class="text-emerald-700 dark:text-emerald-400">{{ stat.fullyMastered }} full · {{ stat.learned }} learned</span>
                    <span class="text-amber-700 dark:text-amber-400">{{ stat.learning }} learning · {{ stat.fresh }} new</span>
                  </div>
                </div>
              }
            </div>
          </section>

          <!-- Study Deck, Progress State, Count & Randomness Bar -->
          <section class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-4 sm:p-5 space-y-4">
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[11px] font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mr-1.5">
                  Deck Scope
                </span>

                @for (opt of scopeOptions(); track opt.value) {
                  <button
                    type="button"
                    (click)="setScope(opt.value)"
                    [class]="
                      progress.activeFilter().scope === opt.value
                        ? 'px-2.5 py-1.5 rounded-sm text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white transition cursor-pointer'
                        : 'px-2.5 py-1.5 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-stone-700 dark:text-stone-300 hover:border-teal-700 dark:hover:border-teal-400 transition cursor-pointer'
                    "
                  >
                    {{ opt.label }}
                    @if (opt.value === 'due' && progress.dueReviewsCount() > 0) {
                      <span class="ml-1 px-1.5 py-0.2 rounded-xs bg-emerald-600 text-white text-[10px] font-mono">
                        {{ progress.dueReviewsCount() }}
                      </span>
                    }
                    @if (opt.value === 'learning' && progress.stillLearningCount() > 0) {
                      <span class="ml-1 px-1.5 py-0.2 rounded-xs bg-amber-600 text-white text-[10px] font-mono">
                        {{ progress.stillLearningCount() }}
                      </span>
                    }
                    @if (opt.value === 'leeches' && progress.leechCount() > 0) {
                      <span class="ml-1 px-1.5 py-0.2 rounded-xs bg-red-700 text-white text-[10px] font-mono">
                        {{ progress.leechCount() }}
                      </span>
                    }
                    @if (opt.value === 'missed' && progress.recentlyMissedCount() > 0) {
                      <span class="ml-1 px-1.5 py-0.2 rounded-xs bg-red-700 text-white text-[10px] font-mono">
                        {{ progress.recentlyMissedCount() }}
                      </span>
                    }
                  </button>
                }
              </div>

              <div class="text-xs font-mono text-stone-600 dark:text-stone-400 shrink-0 tabular-nums">
                <span class="font-bold text-teal-800 dark:text-teal-300">{{ filteredCount() }}</span>
                matching words
              </div>
            </div>

            <!-- Session Card Count & Randomness Controls -->
            <div class="pt-3 border-t border-[#e5dfd4] dark:border-[#2e343d] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[11px] font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Cards / Session
                </span>
                <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-0.5">
                  @for (cnt of cardCountOptions; track cnt.value) {
                    <button
                      type="button"
                      (click)="progress.setSessionCardCount(cnt.value)"
                      [class]="
                        progress.settings().sessionCardCount === cnt.value
                          ? 'px-2.5 py-1 rounded-xs text-xs font-mono font-bold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 transition cursor-pointer'
                          : 'px-2.5 py-1 rounded-xs text-xs font-mono font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
                      "
                    >
                      {{ cnt.label }}
                    </button>
                  }
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[11px] font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Randomness
                </span>
                <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-0.5">
                  @for (rm of randomnessOptions; track rm.value) {
                    <button
                      type="button"
                      (click)="progress.setRandomnessMode(rm.value)"
                      [title]="rm.description"
                      [class]="
                        progress.settings().randomnessMode === rm.value
                          ? 'px-2.5 py-1 rounded-xs text-xs font-semibold bg-amber-700 dark:bg-amber-600 text-white transition cursor-pointer'
                          : 'px-2.5 py-1 rounded-xs text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
                      "
                    >
                      {{ rm.label }}
                    </button>
                  }
                </div>
              </div>
            </div>

            @if (filteredCount() === 0 && progress.activeFilter().scope !== 'all') {
              <div class="rounded-sm border border-amber-500/50 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
                <span>0 words match this filter yet — games will fall back to the full deck until cards enter this state.</span>
                <button
                  type="button"
                  (click)="setScope('all')"
                  class="px-2 py-0.5 rounded-sm bg-amber-700 text-white font-semibold hover:bg-amber-800 transition cursor-pointer"
                >
                  Reset to All
                </button>
              </div>
            }

            <!-- Multi-Deck Category + Status Selector -->
            @if (showCategoryPicker()) {
              <div class="pt-3 border-t border-[#e5dfd4] dark:border-[#2e343d] space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-medium text-stone-600 dark:text-stone-400">
                    Combine one or more categories (e.g., Adjective + Noun):
                  </span>
                  <div class="flex flex-wrap items-center gap-2">
                    @if (progress.activeFilter().scope === 'category') {
                      <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] p-0.5">
                        @for (st of statusSubFilters; track st.value) {
                          <button
                            type="button"
                            (click)="setStatusSubFilter(st.value)"
                            [class]="
                              (progress.activeFilter().statusFilter ?? 'all') === st.value
                                ? 'px-2 py-0.5 rounded-xs text-[11px] font-semibold bg-teal-700 dark:bg-teal-600 text-white cursor-pointer'
                                : 'px-2 py-0.5 rounded-xs text-[11px] font-medium text-stone-600 dark:text-stone-400 cursor-pointer'
                            "
                          >
                            {{ st.label }}
                          </button>
                        }
                      </div>
                    }
                    @if (progress.activeFilter().categories.length > 0) {
                      <button
                        type="button"
                        (click)="clearCategorySelection()"
                        class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-300 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    }
                  </div>
                </div>

                <!-- Multi-Select Category Chips -->
                <div class="flex flex-wrap gap-1.5">
                  @for (cat of vocabData.categories(); track cat.name) {
                    <button
                      type="button"
                      (click)="toggleCategory(cat.name)"
                      [class]="
                        isCategorySelected(cat.name)
                          ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-semibold border border-teal-700 dark:border-teal-400 bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-200 transition cursor-pointer'
                          : 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-medium border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-stone-700 dark:text-stone-300 hover:border-teal-700 transition cursor-pointer'
                      "
                    >
                      <span class="font-mono">{{ isCategorySelected(cat.name) ? '✓' : '+' }}</span>
                      <span>{{ cat.name }}</span>
                      <span class="text-[11px] font-mono opacity-70">({{ cat.count }})</span>
                    </button>
                  }
                </div>

                @if (availableSubcategories().length > 0) {
                  <div class="pt-1 space-y-1.5">
                    <div class="text-[11px] font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Subcategories (optional)
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                      @for (sub of availableSubcategories(); track sub) {
                        <button
                          type="button"
                          (click)="toggleSubcategory(sub)"
                          [class]="
                            isSubcategorySelected(sub)
                              ? 'px-2.5 py-1 rounded-sm text-[11px] font-semibold border border-amber-700 dark:border-amber-400 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 transition cursor-pointer'
                              : 'px-2.5 py-1 rounded-sm text-[11px] font-medium border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#131518] text-stone-600 dark:text-stone-400 hover:border-amber-600 transition cursor-pointer'
                          "
                        >
                          {{ sub }}
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </section>

          <!-- 5 Learning Modes -->
          <section class="space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-xs font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Practice Modules
              </h2>
              <span class="text-xs font-mono text-stone-500 dark:text-stone-400">
                {{ effectiveCountLabel() }} · {{ activeRandomnessLabel() }}
              </span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <!-- Game 1: Learn Mode (ONLY mode driving Mastery & SM-2 SRS) -->
              <a
                routerLink="/play/match"
                class="group rounded-md border-2 border-teal-700/60 dark:border-teal-400/50 bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 hover:border-teal-700 dark:hover:border-teal-400 transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center justify-center w-9 h-9 rounded-sm border border-teal-700/40 bg-teal-700 text-white">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                        <rect width="7" height="7" x="3" y="3" rx="1" />
                        <rect width="7" height="7" x="14" y="3" rx="1" />
                        <rect width="7" height="7" x="14" y="14" rx="1" />
                        <rect width="7" height="7" x="3" y="14" rx="1" />
                      </svg>
                    </span>
                    <span class="text-[11px] font-mono uppercase px-2 py-0.5 rounded-sm border border-teal-700/40 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 font-semibold">
                      01 · Mastery + SRS
                    </span>
                  </div>
                  <h3 class="text-lg font-bold text-stone-900 dark:text-stone-100 group-hover:text-teal-800 dark:group-hover:text-teal-300 transition">
                    Learn Mode (Pick &amp; Write)
                  </h3>
                  <p class="text-sm text-stone-600 dark:text-stone-400 mt-1">
                    Pick → Write → Blind Write mastery gate with SM-2 spaced repetition, smart distractors &amp; copy-to-continue.
                  </p>
                </div>
                <div class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-400 flex items-center gap-1">
                  Start micro-round <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>

              <!-- Game 2: Sentence Organizer -->
              <a
                routerLink="/play/sentences"
                class="group rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 hover:border-teal-700 dark:hover:border-teal-400 transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center justify-center w-9 h-9 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-emerald-700 dark:text-emerald-400">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                        <path d="M4 7h16" /><path d="M4 12h10" /><path d="M4 17h14" />
                      </svg>
                    </span>
                    <span class="text-[11px] font-mono uppercase px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300">
                      02 · Syntax
                    </span>
                  </div>
                  <h3 class="text-lg font-bold text-stone-900 dark:text-stone-100 group-hover:text-teal-800 dark:group-hover:text-teal-300 transition">
                    Sentence Organizer
                  </h3>
                  <p class="text-sm text-stone-600 dark:text-stone-400 mt-1">
                    Assemble Korean sentences from word tiles or write them in Hangul, with toggleable hover help.
                  </p>
                </div>
                <div class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-400 flex items-center gap-1">
                  Build sentences <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>

              <!-- Game 3: Conjugation Forge -->
              <a
                routerLink="/play/conjugation"
                class="group rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 hover:border-teal-700 dark:hover:border-teal-400 transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center justify-center w-9 h-9 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-amber-700 dark:text-amber-400">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                        <path d="m18 16 4-4-4-4" /><path d="m6 8-4 4 4 4" /><path d="m14.5 4-5 16" />
                      </svg>
                    </span>
                    <span class="text-[11px] font-mono uppercase px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300">
                      03 · 아/어요
                    </span>
                  </div>
                  <h3 class="text-lg font-bold text-stone-900 dark:text-stone-100 group-hover:text-teal-800 dark:group-hover:text-teal-300 transition">
                    Conjugation Forge
                  </h3>
                  <p class="text-sm text-stone-600 dark:text-stone-400 mt-1">
                    Drill all 61 verbs &amp; adjectives with irregular rule tags (ㅂ, ㄷ, ㅡ, 르, ㅎ) and Hangul typing.
                  </p>
                </div>
                <div class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-400 flex items-center gap-1">
                  Forge forms <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>

              <!-- Game 4: Numbers & Counters Lab -->
              <a
                routerLink="/play/numbers"
                class="group rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 hover:border-teal-700 dark:hover:border-teal-400 transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center justify-center w-9 h-9 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-teal-800 dark:text-teal-400">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                        <line x1="4" x2="20" y1="9" y2="9" /><line x1="4" x2="20" y1="15" y2="15" /><line x1="10" x2="8" y1="3" y2="21" /><line x1="16" x2="14" y1="3" y2="21" />
                      </svg>
                    </span>
                    <span class="text-[11px] font-mono uppercase px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300">
                      04 · Numeracy
                    </span>
                  </div>
                  <h3 class="text-lg font-bold text-stone-900 dark:text-stone-100 group-hover:text-teal-800 dark:group-hover:text-teal-300 transition">
                    Numbers &amp; Counters Lab
                  </h3>
                  <p class="text-sm text-stone-600 dark:text-stone-400 mt-1">
                    Interactive Drag &amp; Drop matching boards, Native vs. Sino drills, shortened forms, and phrase writing.
                  </p>
                </div>
                <div class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-400 flex items-center gap-1">
                  Enter lab <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>

              <!-- Game 5: Classic Flashcards -->
              <a
                routerLink="/play/flashcards"
                class="group rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 hover:border-teal-700 dark:hover:border-teal-400 transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center justify-center w-9 h-9 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-amber-700 dark:text-amber-400">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                        <rect width="18" height="14" x="3" y="5" rx="2" />
                        <path d="M3 10h18" />
                      </svg>
                    </span>
                    <span class="text-[11px] font-mono uppercase px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300">
                      05 · Flip Deck
                    </span>
                  </div>
                  <h3 class="text-lg font-bold text-stone-900 dark:text-stone-100 group-hover:text-teal-800 dark:group-hover:text-teal-300 transition">
                    Classic Flashcards
                  </h3>
                  <p class="text-sm text-stone-600 dark:text-stone-400 mt-1">
                    3D flip cards with zero-peek advance, Write Mode practice, and Still Learning vs. Know It grading.
                  </p>
                </div>
                <div class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-400 flex items-center gap-1">
                  Open deck <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>

              <!-- Game 6: 3D Spatial Prepositions Lab -->
              <a
                routerLink="/play/positions"
                class="group rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 hover:border-teal-700 dark:hover:border-teal-400 transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center justify-center w-9 h-9 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-teal-800 dark:text-teal-400">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                        <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                        <path d="m3.3 7 8.7 5 8.7-5" />
                        <path d="M12 22V12" />
                      </svg>
                    </span>
                    <span class="text-[11px] font-mono uppercase px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300">
                      06 · 3D Space
                    </span>
                  </div>
                  <h3 class="text-lg font-bold text-stone-900 dark:text-stone-100 group-hover:text-teal-800 dark:group-hover:text-teal-300 transition">
                    3D Prepositions Lab
                  </h3>
                  <p class="text-sm text-stone-600 dark:text-stone-400 mt-1">
                    Rotatable 3D scenes for 위, 아래, 앞, 뒤, 사이, 안, 밖 &amp; directions — Spot or Place objects in 3D.
                  </p>
                </div>
                <div class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-400 flex items-center gap-1">
                  Explore 3D <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>

              <!-- Game 7: Calendar & Date Studio -->
              <a
                routerLink="/play/calendar"
                class="group rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 hover:border-teal-700 dark:hover:border-teal-400 transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center justify-center w-9 h-9 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] text-amber-700 dark:text-amber-400">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                        <path d="M8 2v4" /><path d="M16 2v4" />
                        <rect width="18" height="18" x="3" y="4" rx="2" />
                        <path d="M3 10h18" />
                      </svg>
                    </span>
                    <span class="text-[11px] font-mono uppercase px-2 py-0.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300">
                      07 · Calendar
                    </span>
                  </div>
                  <h3 class="text-lg font-bold text-stone-900 dark:text-stone-100 group-hover:text-teal-800 dark:group-hover:text-teal-300 transition">
                    Calendar &amp; Date Studio
                  </h3>
                  <p class="text-sm text-stone-600 dark:text-stone-400 mt-1">
                    Interactive visual calendar for all 7 weekdays, 12 months (유월/시월), years, durations (한 달/세 달) &amp; drag-and-drop.
                  </p>
                </div>
                <div class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-400 flex items-center gap-1">
                  Open calendar <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                </div>
              </a>

              <!-- Visual Grammar Guide (Lessons 1–9) -->
              <a
                routerLink="/grammar"
                class="group rounded-md border border-teal-700/40 dark:border-teal-400/30 bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 hover:border-teal-700 dark:hover:border-teal-400 transition flex flex-col justify-between gap-4 md:col-span-1 lg:col-span-2"
              >
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div class="space-y-1">
                    <div class="flex items-center gap-2">
                      <span class="inline-flex items-center justify-center w-8 h-8 rounded-sm border border-teal-700/30 bg-teal-700 text-white">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
                          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                          <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                        </svg>
                      </span>
                      <span class="text-[11px] font-mono uppercase px-2 py-0.5 rounded-sm border border-teal-700/30 text-teal-800 dark:text-teal-300 font-semibold">
                        Reference · Lessons 1–9
                      </span>
                    </div>
                    <h3 class="text-lg font-bold text-stone-900 dark:text-stone-100 group-hover:text-teal-800 dark:group-hover:text-teal-300 transition">
                      Visual Korean Grammar Guide
                    </h3>
                    <p class="text-sm text-stone-600 dark:text-stone-400">
                      Interactive Batchim tester, Vowel Harmony &amp; Conjugation breakdown, Spatial Position map, 에 vs. 에서 contrast, pronunciation rules, and Lessons 1–9 cheat sheet.
                    </p>
                  </div>
                  <div class="text-xs font-mono font-semibold text-teal-800 dark:text-teal-400 flex items-center gap-1 shrink-0">
                    Open Grammar Guide <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                  </div>
                </div>
              </a>
            </div>
          </section>
        }
      </main>

      <!-- Settings / Preferences & CSV Import Modal -->
      @if (showSettings()) {
        <div
          class="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          (click)="showSettings.set(false)"
        >
          <div
            class="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-md border border-[#c8c1b4] dark:border-[#3c4350] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 shadow-2xl space-y-5 animate-pop"
            (click)="$event.stopPropagation()"
          >
            <div class="flex items-center justify-between pb-2 border-b border-[#e5dfd4] dark:border-[#2e343d]">
              <h3 class="text-base font-bold uppercase tracking-wide text-stone-900 dark:text-stone-100">
                Study Preferences
              </h3>
              <button
                type="button"
                (click)="showSettings.set(false)"
                class="text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <!-- Cards Per Session -->
            <div class="space-y-2">
              <label class="block text-xs font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Cards Per Session
              </label>
              <div class="grid grid-cols-5 gap-1.5">
                @for (cnt of cardCountOptions; track cnt.value) {
                  <button
                    type="button"
                    (click)="progress.setSessionCardCount(cnt.value)"
                    [class]="
                      progress.settings().sessionCardCount === cnt.value
                        ? 'py-2 rounded-sm text-xs font-mono font-bold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                        : 'py-2 rounded-sm text-xs font-mono font-semibold border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300 cursor-pointer'
                    "
                  >
                    {{ cnt.label }}
                  </button>
                }
              </div>
            </div>

            <!-- Randomness Mode -->
            <div class="space-y-2">
              <label class="block text-xs font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Deck Order &amp; Randomness
              </label>
              <div class="grid grid-cols-3 gap-1.5">
                @for (rm of randomnessOptions; track rm.value) {
                  <button
                    type="button"
                    (click)="progress.setRandomnessMode(rm.value)"
                    [class]="
                      progress.settings().randomnessMode === rm.value
                        ? 'py-2 px-2 rounded-sm text-xs font-semibold bg-amber-700 dark:bg-amber-600 text-white cursor-pointer'
                        : 'py-2 px-2 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300 cursor-pointer'
                    "
                  >
                    {{ rm.label }}
                  </button>
                }
              </div>
              <p class="text-[11px] text-stone-500 dark:text-stone-400">
                {{ activeRandomnessDesc() }}
              </p>
            </div>

            <!-- Audio Read Mode -->
            <div class="space-y-2">
              <label class="block text-xs font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Korean Audio Reads
              </label>
              <div class="grid grid-cols-3 gap-1.5">
                @for (mode of audioModes; track mode.value) {
                  <button
                    type="button"
                    (click)="progress.setAudioReadMode(mode.value)"
                    [class]="
                      progress.settings().audioReadMode === mode.value
                        ? 'py-2 px-2 rounded-sm text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white cursor-pointer'
                        : 'py-2 px-2 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300 cursor-pointer'
                    "
                  >
                    {{ mode.label }}
                  </button>
                }
              </div>
            </div>

            <!-- Speaking Speed -->
            <div class="space-y-2">
              <label class="block text-xs font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Speaking Speed
              </label>
              <div class="grid grid-cols-3 gap-1.5">
                @for (sp of audioSpeedOptions; track sp.value) {
                  <button
                    type="button"
                    (click)="progress.setAudioSpeed(sp.value)"
                    [class]="
                      progress.settings().audioSpeed === sp.value
                        ? 'py-2 px-2 rounded-sm text-xs font-semibold bg-amber-700 dark:bg-amber-600 text-white cursor-pointer'
                        : 'py-2 px-2 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300 cursor-pointer'
                    "
                  >
                    {{ sp.label }}
                  </button>
                }
              </div>
            </div>

            <!-- Verb & Adjective Display Form -->
            <div class="space-y-2">
              <label class="block text-xs font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Verb &amp; Adjective Form
              </label>
              <div class="grid grid-cols-3 gap-1.5">
                @for (vf of verbFormOptions; track vf.value) {
                  <button
                    type="button"
                    (click)="progress.setVerbDisplayForm(vf.value)"
                    [class]="
                      progress.settings().verbDisplayForm === vf.value
                        ? 'py-2 px-2 rounded-sm text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white cursor-pointer'
                        : 'py-2 px-2 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300 cursor-pointer'
                    "
                  >
                    {{ vf.label }}
                  </button>
                }
              </div>
              <p class="text-[11px] text-stone-500 dark:text-stone-400">
                Choose whether verbs &amp; adjectives show in Basic (<span class="hangul">-다</span>), Present (<span class="hangul">-아요/어요</span>), or Past (<span class="hangul">-았/었어요</span>) across study modes.
              </p>
            </div>

            <!-- Page Text Size -->
            <div class="space-y-2">
              <label class="block text-xs font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Page Text Size
              </label>
              <div class="grid grid-cols-4 gap-1.5">
                @for (sz of textSizes; track sz.value) {
                  <button
                    type="button"
                    (click)="progress.setTextSize(sz.value)"
                    [class]="
                      progress.settings().textSize === sz.value
                        ? 'py-2 px-2 rounded-sm text-xs font-semibold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 cursor-pointer'
                        : 'py-2 px-2 rounded-sm text-xs font-semibold border border-[#d6d0c4] dark:border-[#343b46] text-stone-600 dark:text-stone-300 cursor-pointer'
                    "
                  >
                    {{ sz.label }}
                  </button>
                }
              </div>
            </div>

            <!-- Sentence Meaning Help Toggle -->
            <div class="flex items-center justify-between gap-3 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] px-3.5 py-3">
              <div>
                <div class="text-sm font-semibold text-stone-800 dark:text-stone-100">Sentence Meaning Help</div>
                <div class="text-xs text-stone-500 dark:text-stone-400">
                  Show hover/tap word &amp; particle tooltips in Sentence Organizer
                </div>
              </div>
              <button
                type="button"
                (click)="progress.toggleSentenceMeaningHelp()"
                [class]="
                  progress.settings().sentenceMeaningHelp
                    ? 'px-3 py-1.5 rounded-sm text-xs font-semibold bg-teal-700 text-white cursor-pointer shrink-0'
                    : 'px-3 py-1.5 rounded-sm text-xs font-semibold bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300 cursor-pointer shrink-0'
                "
              >
                {{ progress.settings().sentenceMeaningHelp ? 'On' : 'Off' }}
              </button>
            </div>

            <!-- Deck Info & CSV Import -->
            <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#2e343d] p-3.5 space-y-1.5 text-sm">
              <div class="flex justify-between">
                <span class="text-stone-500 dark:text-stone-400">Active Deck</span>
                <span class="font-mono font-semibold">{{ vocabData.entries().length }} words</span>
              </div>
              <div class="flex justify-between">
                <span class="text-stone-500 dark:text-stone-400">Source</span>
                <span class="font-medium text-teal-800 dark:text-teal-300">
                  {{ vocabData.isCustomCsv() ? 'Custom Imported CSV' : 'Built-in Korean 1A CSV' }}
                </span>
              </div>
            </div>

            <div class="space-y-2">
              <label class="block text-xs font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Import Updated CSV (saved locally)
              </label>
              <input
                type="file"
                accept=".csv,text/csv"
                (change)="onCsvFileSelected($event)"
                class="block w-full text-xs text-stone-500 dark:text-stone-400 file:mr-3 file:py-2 file:px-3 file:rounded-sm file:border-0 file:text-xs file:font-semibold file:bg-teal-700/10 file:text-teal-800 dark:file:text-teal-300 hover:file:bg-teal-700/20 cursor-pointer"
              />
              @if (importFeedback()) {
                <p class="text-xs text-emerald-700 dark:text-emerald-400">{{ importFeedback() }}</p>
              }
              @if (importError()) {
                <p class="text-xs text-red-700 dark:text-red-400">{{ importError() }}</p>
              }
            </div>

            <div class="flex flex-col gap-2 pt-2 border-t border-[#e5dfd4] dark:border-[#2e343d]">
              @if (vocabData.isCustomCsv()) {
                <button
                  type="button"
                  (click)="onResetCsv()"
                  class="w-full py-2 px-4 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-[#ebe6dc] dark:hover:bg-[#252a32] cursor-pointer"
                >
                  Restore Built-in Korean 1A CSV
                </button>
              }

              @if (!confirmResetProgress()) {
                <button
                  type="button"
                  (click)="confirmResetProgress.set(true)"
                  class="w-full py-2 px-4 rounded-sm border border-red-300 dark:border-red-500/30 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                >
                  Reset Mastery Progress
                </button>
              } @else {
                <div class="flex gap-2">
                  <button
                    type="button"
                    (click)="onConfirmResetProgress()"
                    class="flex-1 py-2 px-3 rounded-sm bg-red-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    (click)="confirmResetProgress.set(false)"
                    class="flex-1 py-2 px-3 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              }
            </div>
          </div>
        </div>
      }
      <!-- Trouble Words (Leeches) Analytics Modal -->
      @if (showTroubleWords()) {
        <div
          class="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          (click)="showTroubleWords.set(false)"
        >
          <div
            class="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-md border border-[#c8c1b4] dark:border-[#3c4350] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-6 shadow-2xl space-y-4 animate-pop"
            (click)="$event.stopPropagation()"
          >
            <div class="flex items-center justify-between pb-2 border-b border-[#e5dfd4] dark:border-[#2e343d]">
              <div>
                <h3 class="text-base font-bold uppercase tracking-wide text-stone-900 dark:text-stone-100">
                  Trouble Words (Leeches)
                </h3>
                <p class="text-xs text-stone-500 dark:text-stone-400">
                  Words with 5+ lapses after Known/Mastered. Automatically paused in loops and shown with clues.
                </p>
              </div>
              <button
                type="button"
                (click)="showTroubleWords.set(false)"
                class="text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            @if (progress.leechEntries().length === 0) {
              <div class="rounded-sm border border-[#e5dfd4] dark:border-[#2e343d] bg-[#f4f1ea]/50 dark:bg-[#131518] p-6 text-center text-sm text-stone-500 dark:text-stone-400">
                No trouble words flagged yet — great work!
              </div>
            } @else {
              <div class="divide-y divide-[#e5dfd4] dark:divide-[#2e343d] rounded-sm border border-[#e5dfd4] dark:border-[#2e343d]">
                @for (entry of progress.leechEntries(); track entry.id) {
                  <div class="p-3 flex items-center justify-between gap-3">
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="hangul text-base font-bold text-stone-900 dark:text-stone-100">
                          {{ progress.preferredKorean(entry) }}
                        </span>
                        <span class="text-xs text-stone-500 dark:text-stone-400 truncate">
                          {{ entry.english }}
                        </span>
                      </div>
                      <div class="text-[11px] font-mono text-stone-500 dark:text-stone-400 mt-0.5">
                        Lapses: <span class="text-red-700 dark:text-red-400 font-bold">{{ progress.getWordProgress(entry.id).lapses }}</span>
                        · Avg: {{ (progress.getWordProgress(entry.id).avgResponseMs / 1000).toFixed(1) }}s
                        · {{ wordStateLabel(entry.id) }}
                      </div>
                    </div>

                    <button
                      type="button"
                      (click)="progress.clearLeechFlag(entry.id)"
                      class="px-2.5 py-1 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-[11px] font-mono font-semibold text-stone-600 dark:text-stone-300 hover:border-teal-700 cursor-pointer shrink-0"
                    >
                      Clear Flag
                    </button>
                  </div>
                }
              </div>

              <div class="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="practiceTroubleWords()"
                  class="px-4 py-2 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Practice Trouble Words in Learn Mode →
                </button>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class DashboardComponent {
  protected readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
  protected readonly pwaInstall = inject(PwaInstallService);
  private readonly router = inject(Router);

  protected readonly showSettings = signal(false);
  protected readonly showTroubleWords = signal(false);
  protected readonly showQuickControls = signal(false);
  protected readonly importFeedback = signal<string | null>(null);
  protected readonly importError = signal<string | null>(null);
  protected readonly confirmResetProgress = signal(false);

  protected readonly scopeOptions = computed<{ value: FilterScope; label: string }[]>(() => [
    { value: 'all', label: `All (${this.vocabData.entries().length})` },
    { value: 'due', label: 'SRS Due' },
    { value: 'category', label: 'Multi-Deck' },
    { value: 'learning', label: 'Familiar & Known' },
    { value: 'new', label: 'Unseen' },
    { value: 'unmastered', label: 'Unmastered' },
    { value: 'leeches', label: 'Trouble Words' },
  ]);

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (this.showSettings()) {
      this.showSettings.set(false);
    }
    if (this.showTroubleWords()) {
      this.showTroubleWords.set(false);
    }
  }

  protected readonly statusSubFilters: { value: StatusSubFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'learning', label: 'Still Learning' },
    { value: 'new', label: 'New' },
    { value: 'unmastered', label: 'Unmastered' },
  ];

  protected readonly cardCountOptions: { value: number; label: string }[] = [
    { value: 10, label: '10' },
    { value: 15, label: '15' },
    { value: 20, label: '20' },
    { value: 30, label: '30' },
    { value: 0, label: 'All' },
  ];

  protected readonly randomnessOptions: { value: RandomnessMode; label: string; description: string }[] = [
    {
      value: 'adaptive',
      label: 'Adaptive',
      description: 'Prioritizes Still Learning & missed words first, then New, then Mastered.',
    },
    {
      value: 'balanced',
      label: 'Balanced',
      description: 'Weighted random mix favoring Still Learning & New cards.',
    },
    {
      value: 'pure',
      label: 'Pure Random',
      description: 'Uniform random shuffle across the entire selected deck.',
    },
  ];

  protected readonly audioModes: { value: AudioReadMode; label: string; short: string }[] = [
    { value: 'word', label: 'Word Only', short: 'Word' },
    { value: 'sentence', label: 'Sentence Only', short: 'Sentence' },
    { value: 'both', label: 'Word + Sentence', short: 'Both' },
  ];

  protected readonly audioSpeedOptions: { value: AudioSpeedMode; label: string; short: string }[] = [
    { value: 'ultra-slow', label: 'Ultra Slow', short: '0.5×' },
    { value: 'slow', label: 'Slow', short: '0.7×' },
    { value: 'normal', label: 'Normal', short: '1×' },
  ];

  protected readonly verbFormOptions: { value: VerbDisplayForm; label: string }[] = [
    { value: 'basic', label: 'Basic (-다)' },
    { value: 'present', label: 'Present (-아/어요)' },
    { value: 'past', label: 'Past (-았/었어요)' },
  ];

  protected readonly textSizes: { value: TextSizeOption; label: string; short: string }[] = [
    { value: 'sm', label: 'Small', short: 'A-' },
    { value: 'md', label: 'Normal', short: 'A' },
    { value: 'lg', label: 'Large', short: 'A+' },
    { value: 'xl', label: 'XL', short: 'A++' },
  ];

  protected readonly secondaryStats = computed(() => [
    this.progress.adjectivesStats(),
    this.progress.numbersStats(),
    this.progress.totalStats(),
  ]);

  protected readonly showCategoryPicker = computed(() => {
    const scope = this.progress.activeFilter().scope;
    return scope === 'category' || scope === 'learning' || scope === 'new' || scope === 'unmastered';
  });

  protected readonly availableSubcategories = computed(() => {
    const selectedCats = this.progress.activeFilter().categories;
    if (selectedCats.length === 0) return [];
    const map = this.vocabData.subcategoriesByCategory();
    const subs: string[] = [];
    for (const cat of selectedCats) {
      for (const sub of map.get(cat) ?? []) {
        if (!subs.includes(sub)) subs.push(sub);
      }
    }
    return subs;
  });

  protected readonly filteredCount = computed(
    () => this.progress.filterEntries(this.vocabData.entries()).length
  );

  protected readonly effectiveCountLabel = computed(() => {
    const cnt = this.progress.settings().sessionCardCount;
    return cnt > 0 ? `${cnt} cards` : 'All cards';
  });

  protected readonly activeRandomnessLabel = computed(() => {
    const mode = this.progress.settings().randomnessMode;
    return this.randomnessOptions.find((r) => r.value === mode)?.label ?? 'Balanced';
  });

  protected readonly activeRandomnessDesc = computed(() => {
    const mode = this.progress.settings().randomnessMode;
    return this.randomnessOptions.find((r) => r.value === mode)?.description ?? '';
  });

  learningPercent(learning: number, total: number): number {
    return total > 0 ? Math.round((learning / total) * 100) : 0;
  }

  setScope(scope: FilterScope): void {
    const prev = this.progress.activeFilter();
    const keepCats =
      scope === 'category' || scope === 'learning' || scope === 'new' || scope === 'unmastered';
    this.progress.setFilter({
      scope,
      categories: keepCats ? prev.categories : [],
      subcategories: keepCats ? prev.subcategories : [],
      statusFilter: scope === 'category' ? (prev.statusFilter ?? 'all') : 'all',
      unmasteredOnly: false,
    });
  }

  setStatusSubFilter(statusFilter: StatusSubFilter): void {
    const prev = this.progress.activeFilter();
    this.progress.setFilter({
      ...prev,
      statusFilter,
      unmasteredOnly: statusFilter === 'unmastered',
    });
  }

  isCategorySelected(cat: string): boolean {
    return this.progress.activeFilter().categories.includes(cat);
  }

  isSubcategorySelected(sub: string): boolean {
    return this.progress.activeFilter().subcategories.includes(sub);
  }

  toggleCategory(cat: string): void {
    const prev = this.progress.activeFilter();
    const exists = prev.categories.includes(cat);
    const categories = exists ? prev.categories.filter((c) => c !== cat) : [...prev.categories, cat];

    const map = this.vocabData.subcategoriesByCategory();
    const validSubs = new Set<string>();
    for (const c of categories) {
      for (const s of map.get(c) ?? []) validSubs.add(s);
    }
    const subcategories = prev.subcategories.filter((s) => validSubs.has(s));

    this.progress.setFilter({
      ...prev,
      categories,
      subcategories,
    });
  }

  toggleSubcategory(sub: string): void {
    const prev = this.progress.activeFilter();
    const exists = prev.subcategories.includes(sub);
    const subcategories = exists
      ? prev.subcategories.filter((s) => s !== sub)
      : [...prev.subcategories, sub];
    this.progress.setFilter({ ...prev, subcategories });
  }

  clearCategorySelection(): void {
    const prev = this.progress.activeFilter();
    this.progress.setFilter({ ...prev, categories: [], subcategories: [] });
  }

  reviewUnmasteredVerbs(targetRoute: string): void {
    this.progress.setFilter({
      scope: 'unmastered',
      categories: ['Verb'],
      subcategories: [],
      statusFilter: 'unmastered',
      unmasteredOnly: true,
    });
    void this.router.navigateByUrl(targetRoute);
  }

  launchScope(targetRoute: string, scope: FilterScope): void {
    this.setScope(scope);
    void this.router.navigateByUrl(targetRoute);
  }

  practiceTroubleWords(): void {
    this.showTroubleWords.set(false);
    this.launchScope('/play/match', 'leeches');
  }

  wordStateLabel(vocabId: string): string {
    return getMasteryStateLabel(this.progress.getWordProgress(vocabId));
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

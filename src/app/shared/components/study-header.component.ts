import { Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AudioReadMode, AudioSpeedMode, TextSizeOption, VerbDisplayForm } from '../../core/models/progress.model';
import { ProgressService } from '../../core/services/progress.service';

@Component({
  selector: 'app-study-header',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="shrink-0 sticky top-0 z-30 bg-[#f4f1ea]/95 dark:bg-[#131518]/95 backdrop-blur border-b border-[#d6d0c4] dark:border-[#2c313a]">
      <!-- Thin top progress bar -->
      <div class="h-1 w-full bg-[#e3ded3] dark:bg-[#252a32] overflow-hidden">
        <div
          class="h-full bg-teal-700 dark:bg-teal-400 transition-all duration-300 ease-out"
          [style.width.%]="progressPercent()"
        ></div>
      </div>

      <div class="max-w-4xl mx-auto px-3 sm:px-4 h-12 sm:h-14 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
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
            <h1 class="text-xs sm:text-sm font-semibold uppercase tracking-wide text-stone-900 dark:text-stone-100 truncate">
              {{ title() }}
            </h1>
            @if (total() > 0) {
              <p class="text-[11px] sm:text-xs font-mono text-stone-500 dark:text-stone-400 leading-tight tabular-nums">
                {{ currentDisplay() }}/{{ total() }}
                <span class="md:hidden ml-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                  · {{ score() }}✓
                </span>
                @if (streak() > 0) {
                  <span class="md:hidden text-amber-700 dark:text-amber-400 font-semibold">
                    · {{ streak() }}×
                  </span>
                }
              </p>
            }
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <!-- Session Score & Streak Pill (tablet/desktop) -->
          <div class="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-sm bg-[#fdfbf7] dark:bg-[#1b1f24] border border-[#d6d0c4] dark:border-[#343b46] text-xs font-mono tabular-nums">
            <span class="text-emerald-700 dark:text-emerald-400 font-semibold">{{ score() }} OK</span>
            @if (streak() > 0) {
              <span class="text-stone-300 dark:text-stone-600">|</span>
              <span class="text-amber-700 dark:text-amber-400 font-semibold">{{ streak() }} STRK</span>
            }
          </div>

          <!-- Audio Read Mode (desktop inline) -->
          <div
            class="hidden lg:inline-flex items-center rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5"
            title="Choose what Korean audio reads aloud"
          >
            @for (mode of audioModes; track mode.value) {
              <button
                type="button"
                (click)="progress.setAudioReadMode(mode.value)"
                [class]="
                  progress.settings().audioReadMode === mode.value
                    ? 'px-2 py-1 rounded-xs text-[11px] font-semibold bg-teal-700 dark:bg-teal-600 text-white transition cursor-pointer'
                    : 'px-2 py-1 rounded-xs text-[11px] font-medium text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
                "
              >
                {{ mode.label }}
              </button>
            }
          </div>

          <!-- Speaking Speed (desktop inline) -->
          <div
            class="hidden lg:inline-flex items-center rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5"
            title="Korean speaking speed"
          >
            @for (sp of audioSpeeds; track sp.value) {
              <button
                type="button"
                (click)="progress.setAudioSpeed(sp.value)"
                [class]="
                  progress.settings().audioSpeed === sp.value
                    ? 'px-1.5 py-1 rounded-xs text-[11px] font-semibold bg-amber-700 dark:bg-amber-600 text-white transition cursor-pointer'
                    : 'px-1.5 py-1 rounded-xs text-[11px] font-medium text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
                "
              >
                {{ sp.label }}
              </button>
            }
          </div>

          <!-- Text Size Control (desktop inline) -->
          <div
            class="hidden lg:inline-flex items-center rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] p-0.5"
            title="Page text size"
          >
            @for (sz of textSizes; track sz.value) {
              <button
                type="button"
                (click)="progress.setTextSize(sz.value)"
                [class]="
                  progress.settings().textSize === sz.value
                    ? 'px-1.5 py-1 rounded-xs text-[11px] font-mono font-bold bg-stone-800 dark:bg-stone-200 text-stone-50 dark:text-stone-900 transition cursor-pointer'
                    : 'px-1.5 py-1 rounded-xs text-[11px] font-mono font-semibold text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
                "
              >
                {{ sz.label }}
              </button>
            }
          </div>

          <!-- Compact Display & Audio Drawer Button (mobile/tablet) -->
          <button
            type="button"
            (click)="showQuickControls.set(!showQuickControls())"
            [class]="
              showQuickControls()
                ? 'lg:hidden px-2 h-[34px] sm:h-9 rounded-sm text-[12px] sm:text-xs font-mono font-semibold border border-teal-700 dark:border-teal-400 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 transition cursor-pointer'
                : 'lg:hidden px-2 h-[34px] sm:h-9 rounded-sm text-[12px] sm:text-xs font-mono font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-300 transition cursor-pointer'
            "
            title="Audio mode & text size"
          >
            Aa
          </button>

          <!-- Romanization Toggle -->
          <button
            type="button"
            (click)="progress.toggleRomanization()"
            [class]="
              progress.settings().showRomanization
                ? 'px-2 sm:px-2.5 h-[34px] sm:h-9 rounded-sm text-[12px] sm:text-xs font-mono font-semibold border border-teal-700 dark:border-teal-400 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 transition cursor-pointer'
                : 'px-2 sm:px-2.5 h-[34px] sm:h-9 rounded-sm text-[12px] sm:text-xs font-mono font-semibold border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
            "
            title="Toggle Romanization [abc]"
          >
            [abc]
          </button>

          <!-- Auto-play Audio Toggle -->
          <button
            type="button"
            (click)="progress.toggleAutoPlayAudio()"
            [class]="
              progress.settings().autoPlayAudio
                ? 'inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 h-[34px] sm:h-9 rounded-sm text-[12px] sm:text-xs font-medium border border-teal-700 dark:border-teal-400 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 transition cursor-pointer'
                : 'inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 h-[34px] sm:h-9 rounded-sm text-[12px] sm:text-xs font-medium border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition cursor-pointer'
            "
            title="Toggle Auto-Play Korean Audio"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            </svg>
            <span class="hidden sm:inline">Auto</span>
          </button>

          <!-- Theme Toggle -->
          <button
            type="button"
            (click)="progress.toggleTheme()"
            class="inline-flex items-center justify-center w-[34px] h-[34px] sm:w-9 sm:h-9 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#1b1f24] text-stone-600 dark:text-stone-300 hover:border-teal-700 dark:hover:border-teal-400 transition cursor-pointer"
            title="Toggle Light / Dark Theme"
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

      <!-- Expandable Quick Bar for Smartphones & Tablets -->
      @if (showQuickControls()) {
        <div class="lg:hidden border-t border-[#d6d0c4] dark:border-[#2c313a] px-3 py-2 bg-[#fdfbf7] dark:bg-[#181b20]">
          <div class="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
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
                    {{ mode.label }}
                  </button>
                }
              </div>
            </div>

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
                    {{ sz.label }}
                  </button>
                }
              </div>
            </div>

            <div class="flex items-center gap-1.5">
              <span class="text-[11px] font-mono uppercase text-stone-500">Speed:</span>
              <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] p-0.5">
                @for (sp of audioSpeeds; track sp.value) {
                  <button
                    type="button"
                    (click)="progress.setAudioSpeed(sp.value)"
                    [class]="
                      progress.settings().audioSpeed === sp.value
                        ? 'px-2 py-1 rounded-xs text-[11px] font-semibold bg-amber-700 dark:bg-amber-600 text-white cursor-pointer'
                        : 'px-2 py-1 rounded-xs text-[11px] font-medium text-stone-500 dark:text-stone-400 cursor-pointer'
                    "
                  >
                    {{ sp.label }}
                  </button>
                }
              </div>
            </div>

            <div class="flex items-center gap-1.5">
              <span class="text-[11px] font-mono uppercase text-stone-500">Verb/Adj:</span>
              <div class="inline-flex rounded-sm border border-[#d6d0c4] dark:border-[#343b46] p-0.5">
                @for (vf of verbForms; track vf.value) {
                  <button
                    type="button"
                    (click)="progress.setVerbDisplayForm(vf.value)"
                    [class]="
                      progress.settings().verbDisplayForm === vf.value
                        ? 'px-2 py-1 rounded-xs text-[11px] font-semibold bg-teal-700 dark:bg-teal-600 text-white cursor-pointer'
                        : 'px-2 py-1 rounded-xs text-[11px] font-medium text-stone-500 dark:text-stone-400 cursor-pointer'
                    "
                  >
                    {{ vf.label }}
                  </button>
                }
              </div>
            </div>
          </div>
        </div>
      }
    </header>
  `,
})
export class StudyHeaderComponent {
  protected readonly progress = inject(ProgressService);

  readonly title = input.required<string>();
  readonly currentIndex = input<number>(0);
  readonly total = input<number>(0);
  readonly score = input<number>(0);
  readonly streak = input<number>(0);

  readonly exitClicked = output<void>();
  protected readonly showQuickControls = signal<boolean>(false);

  protected readonly audioModes: { value: AudioReadMode; label: string }[] = [
    { value: 'word', label: 'Word' },
    { value: 'sentence', label: 'Sent' },
    { value: 'both', label: 'Both' },
  ];

  protected readonly audioSpeeds: { value: AudioSpeedMode; label: string }[] = [
    { value: 'ultra-slow', label: 'Ultra' },
    { value: 'slow', label: 'Slow' },
    { value: 'normal', label: 'Norm' },
  ];

  protected readonly textSizes: { value: TextSizeOption; label: string }[] = [
    { value: 'sm', label: 'S' },
    { value: 'md', label: 'M' },
    { value: 'lg', label: 'L' },
    { value: 'xl', label: 'XL' },
  ];

  protected readonly verbForms: { value: VerbDisplayForm; label: string }[] = [
    { value: 'basic', label: 'Basic' },
    { value: 'present', label: 'Pres' },
    { value: 'past', label: 'Past' },
  ];

  protected readonly currentDisplay = computed(() =>
    this.total() === 0 ? 0 : Math.min(this.currentIndex() + 1, this.total())
  );

  protected readonly progressPercent = computed(() => {
    const t = this.total();
    if (t <= 0) return 0;
    return Math.min(100, Math.round((this.currentIndex() / t) * 100));
  });
}

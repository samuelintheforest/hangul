import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionSummaryData } from '../../core/models/game.model';
import { ProgressService } from '../../core/services/progress.service';
import { VocabDataService } from '../../core/services/vocab-data.service';
import { AudioButtonComponent } from './audio-button.component';

@Component({
  selector: 'app-session-summary',
  standalone: true,
  imports: [RouterLink, AudioButtonComponent],
  template: `
    <div class="max-w-2xl w-full mx-auto py-2 sm:py-6 animate-pop">
      <div class="rounded-md border border-[#d6d0c4] dark:border-[#2e343d] bg-[#fdfbf7] dark:bg-[#1b1f24] p-5 sm:p-8 shadow-xs">
        <div class="text-center">
          <div class="inline-flex items-center justify-center w-12 h-12 rounded-sm border border-teal-700/30 dark:border-teal-500/30 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 mb-3">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-6 h-6">
              <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
              <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
              <path d="M4 22h16" />
              <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
              <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
              <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
            </svg>
          </div>
          <h2 class="text-xl sm:text-2xl font-bold uppercase tracking-wide text-stone-900 dark:text-stone-100">
            Session Complete
          </h2>
          <p class="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 mt-1">
            {{ summary().gameTitle }}
          </p>
        </div>

        <div class="grid grid-cols-3 gap-2.5 sm:gap-3 my-5">
          <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#2e343d] p-3.5 text-center">
            <div class="text-2xl font-mono font-bold text-teal-800 dark:text-teal-300 tabular-nums">{{ accuracy() }}%</div>
            <div class="text-[11px] font-mono uppercase text-stone-500 dark:text-stone-400 mt-1">Accuracy</div>
          </div>
          <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#2e343d] p-3.5 text-center">
            <div class="text-2xl font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {{ summary().correctCount }}/{{ summary().totalQuestions }}
            </div>
            <div class="text-[11px] font-mono uppercase text-stone-500 dark:text-stone-400 mt-1">Correct</div>
          </div>
          <div class="rounded-sm bg-[#f4f1ea] dark:bg-[#131518] border border-[#d6d0c4] dark:border-[#2e343d] p-3.5 text-center">
            <div class="text-2xl font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums">{{ summary().bestStreak }}</div>
            <div class="text-[11px] font-mono uppercase text-stone-500 dark:text-stone-400 mt-1">Best Streak</div>
          </div>
        </div>

        @if (missedEntries().length > 0) {
          <div class="mt-5">
            <h3 class="text-xs font-mono font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-2.5">
              Review Missed Items ({{ missedEntries().length }})
            </h3>
            <div class="space-y-2 max-h-56 overflow-y-auto pr-1">
              @for (item of missedEntries(); track item.id) {
                <div class="flex items-center justify-between gap-3 rounded-sm border border-red-300 dark:border-red-500/30 bg-red-50/70 dark:bg-red-950/20 px-3.5 py-2.5">
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="hangul font-semibold text-stone-900 dark:text-stone-100">{{ progress.preferredKorean(item) }}</span>
                      @if (item.presentPolite && progress.settings().verbDisplayForm === 'basic') {
                        <span class="hangul text-xs text-stone-500 dark:text-stone-400">[{{ item.presentPolite }}]</span>
                      } @else if (item.presentPolite && progress.preferredKorean(item) !== item.korean) {
                        <span class="hangul text-xs text-stone-500 dark:text-stone-400">[Basic: {{ item.korean }}]</span>
                      }
                    </div>
                    <p class="text-xs text-stone-600 dark:text-stone-300 truncate">{{ item.english }}</p>
                  </div>
                  <app-audio-button [text]="progress.preferredSpeechText(item)" size="sm" />
                </div>
              }
            </div>
          </div>
        }

        <div class="flex flex-col sm:flex-row gap-2.5 mt-6">
          <button
            type="button"
            (click)="playAgain.emit()"
            class="flex-1 py-2.5 px-4 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-sm transition cursor-pointer"
          >
            Play Another Round
          </button>
          @if (missedEntries().length > 0 && allowMissedRetry()) {
            <button
              type="button"
              (click)="practiceMissed.emit()"
              class="flex-1 py-2.5 px-4 rounded-sm border border-red-400 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/50 font-semibold text-sm transition cursor-pointer"
            >
              Retry Missed ({{ missedEntries().length }})
            </button>
          }
          <a
            routerLink="/"
            class="py-2.5 px-4 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] text-center text-sm font-semibold text-stone-700 dark:text-stone-200 hover:bg-[#ebe6dc] dark:hover:bg-[#252a32] transition"
          >
            Dashboard
          </a>
        </div>
      </div>
    </div>
  `,
})
export class SessionSummaryComponent {
  private readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);

  readonly summary = input.required<SessionSummaryData>();
  readonly allowMissedRetry = input<boolean>(true);

  readonly playAgain = output<void>();
  readonly practiceMissed = output<void>();

  protected readonly accuracy = computed(() => {
    const s = this.summary();
    return s.totalQuestions > 0 ? Math.round((s.correctCount / s.totalQuestions) * 100) : 0;
  });

  protected readonly missedEntries = computed(() => {
    const ids = new Set(this.summary().missedIds);
    return this.vocabData.entries().filter((e) => ids.has(e.id));
  });
}

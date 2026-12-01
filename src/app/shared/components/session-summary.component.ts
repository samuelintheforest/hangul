import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionSummaryData } from '../../core/models/game.model';
import { VocabDataService } from '../../core/services/vocab-data.service';
import { AudioButtonComponent } from './audio-button.component';

@Component({
  selector: 'app-session-summary',
  standalone: true,
  imports: [RouterLink, AudioButtonComponent],
  template: `
    <div class="max-w-2xl w-full mx-auto py-2 sm:py-6 animate-pop">
      <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/90 p-5 sm:p-8 shadow-sm">
        <div class="text-center">
          <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-7 h-7">
              <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
              <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
              <path d="M4 22h16" />
              <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
              <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
              <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
            </svg>
          </div>
          <h2 class="text-2xl font-bold text-slate-900 dark:text-white">Session Complete</h2>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">{{ summary().gameTitle }}</p>
        </div>

        <div class="grid grid-cols-3 gap-3 my-6">
          <div class="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70 p-4 text-center">
            <div class="text-2xl font-bold text-indigo-600 dark:text-indigo-400">{{ accuracy() }}%</div>
            <div class="text-xs text-slate-500 dark:text-slate-400 mt-1">Accuracy</div>
          </div>
          <div class="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70 p-4 text-center">
            <div class="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {{ summary().correctCount }}/{{ summary().totalQuestions }}
            </div>
            <div class="text-xs text-slate-500 dark:text-slate-400 mt-1">Correct</div>
          </div>
          <div class="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70 p-4 text-center">
            <div class="text-2xl font-bold text-amber-600 dark:text-amber-400">{{ summary().bestStreak }}</div>
            <div class="text-xs text-slate-500 dark:text-slate-400 mt-1">Best Streak</div>
          </div>
        </div>

        @if (missedEntries().length > 0) {
          <div class="mt-6">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              Review Missed Items ({{ missedEntries().length }})
            </h3>
            <div class="space-y-2 max-h-60 overflow-y-auto pr-1">
              @for (item of missedEntries(); track item.id) {
                <div class="flex items-center justify-between gap-3 rounded-xl border border-rose-200/70 dark:border-rose-500/20 bg-rose-50/50 dark:bg-rose-500/5 px-3.5 py-2.5">
                  <div class="min-w-0">
                    <div class="flex items-center gap-2">
                      <span class="hangul font-semibold text-slate-900 dark:text-white">{{ item.korean }}</span>
                      @if (item.presentPolite) {
                        <span class="hangul text-xs text-slate-500 dark:text-slate-400">[{{ item.presentPolite }}]</span>
                      }
                    </div>
                    <p class="text-xs text-slate-600 dark:text-slate-300 truncate">{{ item.english }}</p>
                  </div>
                  <app-audio-button [text]="item.baseKorean || item.korean" size="sm" />
                </div>
              }
            </div>
          </div>
        }

        <div class="flex flex-col sm:flex-row gap-3 mt-8">
          <button
            type="button"
            (click)="playAgain.emit()"
            class="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition cursor-pointer"
          >
            Play Another Round
          </button>
          @if (missedEntries().length > 0 && allowMissedRetry()) {
            <button
              type="button"
              (click)="practiceMissed.emit()"
              class="flex-1 py-2.5 px-4 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20 font-semibold text-sm transition cursor-pointer"
            >
              Retry Missed ({{ missedEntries().length }})
            </button>
          }
          <a
            routerLink="/"
            class="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-center text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition"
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

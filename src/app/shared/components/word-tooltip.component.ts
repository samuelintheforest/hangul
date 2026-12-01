import { Component, computed, input } from '@angular/core';
import { MorphemeResolution } from '../../core/models/vocab.model';

export interface TooltipAnchor {
  top: number;
  left: number;
  width: number;
  bottom: number;
}

@Component({
  selector: 'app-word-tooltip',
  standalone: true,
  template: `
    @if (resolution(); as res) {
      @if (anchor(); as rect) {
        <div
          class="fixed z-50 pointer-events-none animate-pop"
          [style.left.px]="clampedLeft()"
          [style.top.px]="computedTop()"
          [style.transform]="placeBelow() ? 'translate(-50%, 8px)' : 'translate(-50%, calc(-100% - 10px))'"
        >
          <div
            class="max-w-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 shadow-xl text-xs leading-relaxed"
          >
            @if (res.matched) {
              <div class="flex flex-wrap items-baseline gap-1.5">
                <span class="hangul text-sm font-bold text-indigo-600 dark:text-indigo-400">
                  {{ res.rootKorean }}
                </span>
                <span class="text-slate-700 dark:text-slate-200 font-medium">
                  = {{ res.rootMeaning }}
                </span>
              </div>

              @if (showRomanization() && res.romanization) {
                <div class="text-[11px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
                  [{{ res.romanization }}]
                </div>
              }

              @if (res.tenseNote) {
                <div class="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  {{ res.tenseNote }}
                </div>
              }

              @if (res.particle) {
                <div class="mt-1 pt-1 border-t border-slate-100 dark:border-slate-700/70 text-[11px] text-slate-600 dark:text-slate-300">
                  <span class="hangul font-semibold text-indigo-500 dark:text-indigo-300">{{ res.particle }}</span>
                  <span class="mx-1 text-slate-400">·</span>
                  <span>{{ res.particleMeaning }}</span>
                </div>
              }
            } @else {
              <div class="text-slate-600 dark:text-slate-300">
                <span class="hangul font-semibold">{{ res.cleanToken }}</span>
                <span class="text-slate-400 ml-1">· Korean phrase token</span>
              </div>
            }
          </div>
        </div>
      }
    }
  `,
})
export class WordTooltipComponent {
  readonly resolution = input<MorphemeResolution | null>(null);
  readonly anchor = input<TooltipAnchor | null>(null);
  readonly showRomanization = input<boolean>(false);

  protected readonly placeBelow = computed(() => {
    const rect = this.anchor();
    return rect ? rect.top < 110 : false;
  });

  protected readonly computedTop = computed(() => {
    const rect = this.anchor();
    if (!rect) return 0;
    return this.placeBelow() ? rect.bottom : rect.top;
  });

  protected readonly clampedLeft = computed(() => {
    const rect = this.anchor();
    if (!rect) return 0;
    const center = rect.left + rect.width / 2;
    if (typeof window === 'undefined') return center;
    const margin = 136;
    return Math.max(margin, Math.min(window.innerWidth - margin, center));
  });
}

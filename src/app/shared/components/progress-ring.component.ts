import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-progress-ring',
  standalone: true,
  template: `
    <div class="relative inline-flex items-center justify-center" [style.width.px]="size()" [style.height.px]="size()">
      <svg [attr.width]="size()" [attr.height]="size()" class="-rotate-90">
        <circle
          [attr.cx]="center()"
          [attr.cy]="center()"
          [attr.r]="radius()"
          fill="transparent"
          [attr.stroke-width]="strokeWidth()"
          class="stroke-slate-200 dark:stroke-slate-700/80"
        />
        <circle
          [attr.cx]="center()"
          [attr.cy]="center()"
          [attr.r]="radius()"
          fill="transparent"
          [attr.stroke-width]="strokeWidth()"
          stroke-linecap="round"
          [attr.stroke-dasharray]="circumference()"
          [attr.stroke-dashoffset]="dashOffset()"
          class="stroke-indigo-600 dark:stroke-indigo-400 transition-all duration-500 ease-out"
        />
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center">
        <span class="text-lg font-bold tracking-tight text-slate-900 dark:text-white">{{ percentage() }}%</span>
      </div>
    </div>
  `,
})
export class ProgressRingComponent {
  readonly percentage = input<number>(0);
  readonly size = input<number>(84);
  readonly strokeWidth = input<number>(7);

  protected readonly center = computed(() => this.size() / 2);
  protected readonly radius = computed(() => (this.size() - this.strokeWidth()) / 2);
  protected readonly circumference = computed(() => 2 * Math.PI * this.radius());
  protected readonly dashOffset = computed(() => {
    const pct = Math.max(0, Math.min(100, this.percentage()));
    return this.circumference() * (1 - pct / 100);
  });
}

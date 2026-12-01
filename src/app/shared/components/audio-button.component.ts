import { Component, inject, input } from '@angular/core';
import { SpeechService } from '../../core/services/speech.service';

@Component({
  selector: 'app-audio-button',
  standalone: true,
  template: `
    <button
      type="button"
      (click)="onSpeak($event)"
      [disabled]="!speech.isSupported() || !text()"
      [title]="speech.isSupported() ? 'Pronounce in Korean (R)' : 'Korean TTS unavailable in this browser'"
      [class]="
        size() === 'sm'
          ? 'inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400 dark:hover:border-indigo-500 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'
          : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400 dark:hover:border-indigo-500 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'
      "
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        [class]="size() === 'sm' ? 'w-4 h-4' : 'w-4 h-4'"
      >
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
      </svg>
      @if (size() !== 'sm' && label()) {
        <span>{{ label() }}</span>
      }
    </button>
  `,
})
export class AudioButtonComponent {
  protected readonly speech = inject(SpeechService);

  readonly text = input.required<string>();
  readonly size = input<'sm' | 'md'>('md');
  readonly label = input<string>('Listen');

  onSpeak(event: Event): void {
    event.stopPropagation();
    this.speech.speak(this.text());
  }
}

import { Component, computed, inject, input } from '@angular/core';
import { ProgressService } from '../../core/services/progress.service';
import { SpeechService } from '../../core/services/speech.service';

@Component({
  selector: 'app-audio-button',
  standalone: true,
  template: `
    <button
      type="button"
      (click)="onSpeak($event)"
      [disabled]="!speech.isSupported() || !hasPlayableText()"
      [title]="tooltip()"
      [class]="
        size() === 'sm'
          ? 'inline-flex items-center justify-center w-8 h-8 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#22272e] text-stone-700 dark:text-stone-300 hover:text-teal-700 dark:hover:text-teal-400 hover:border-teal-600 dark:hover:border-teal-500 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'
          : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#fdfbf7] dark:bg-[#22272e] text-sm font-medium text-stone-800 dark:text-stone-200 hover:text-teal-700 dark:hover:text-teal-400 hover:border-teal-600 dark:hover:border-teal-500 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'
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
        class="w-4 h-4"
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
  private readonly progress = inject(ProgressService);

  readonly text = input<string>('');
  readonly sentenceText = input<string>('');
  readonly useAudioMode = input<boolean>(false);
  readonly size = input<'sm' | 'md'>('md');
  readonly label = input<string>('Listen');

  protected readonly hasPlayableText = computed(
    () => this.text().trim().length > 0 || this.sentenceText().trim().length > 0
  );

  protected readonly tooltip = computed(() => {
    if (!this.speech.isSupported()) return 'Korean TTS unavailable in this browser';
    if (!this.useAudioMode()) return 'Pronounce in Korean (R)';
    const mode = this.progress.settings().audioReadMode;
    const modeLabel = mode === 'word' ? 'Word only' : mode === 'sentence' ? 'Sentence only' : 'Word + Sentence';
    return `Pronounce in Korean (${modeLabel}) (R)`;
  });

  onSpeak(event: Event): void {
    event.stopPropagation();
    if (this.useAudioMode()) {
      this.speech.speakByMode(this.text(), this.sentenceText(), this.progress.settings().audioReadMode);
      return;
    }
    this.speech.speak(this.text() || this.sentenceText());
  }
}

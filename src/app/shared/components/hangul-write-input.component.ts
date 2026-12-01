import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';

export interface WriteSubmitEvent {
  value: string;
  correct: boolean;
}

export function normalizeKoreanAnswer(text: string): string {
  return text
    .trim()
    .replace(/[.?!,'"]+$/g, '')
    .replace(/\s+/g, ' ');
}

export function normalizeKoreanForCompare(text: string): string {
  return normalizeKoreanAnswer(text)
    .replace(/,/g, '')
    .toLowerCase();
}

export function isKoreanWriteMatch(
  attempt: string,
  expected: string,
  acceptedVariants: string[] = []
): boolean {
  const normAttempt = normalizeKoreanForCompare(attempt);
  if (!normAttempt) return false;
  const targets = [expected, ...acceptedVariants]
    .map((t) => normalizeKoreanForCompare(t))
    .filter(Boolean);
  return targets.includes(normAttempt);
}

@Component({
  selector: 'app-hangul-write-input',
  standalone: true,
  template: `
    <form (submit)="onSubmit($event)" class="space-y-3">
      <div class="flex flex-col sm:flex-row gap-2">
        <input
          #inputEl
          type="text"
          [value]="value()"
          (input)="onInput($event)"
          [disabled]="answered()"
          [placeholder]="placeholder()"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          class="hangul flex-1 rounded-sm border border-[#c8c1b4] dark:border-[#343b46] bg-[#f4f1ea] dark:bg-[#131518] px-3.5 py-2.5 sm:py-3 text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100 placeholder:text-xs sm:placeholder:text-sm placeholder:font-normal placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-75"
        />

        @if (!answered()) {
          <div class="flex gap-2">
            <button
              type="button"
              (click)="revealNextChar()"
              class="px-3 py-2.5 rounded-sm border border-amber-400 dark:border-amber-500/40 text-xs font-mono font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition cursor-pointer shrink-0"
              title="Fill next Korean character (H)"
            >
              +Char (H)
            </button>
            <button
              type="submit"
              [disabled]="value().trim().length === 0"
              class="flex-1 sm:flex-none px-5 py-2.5 rounded-sm bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold disabled:opacity-40 transition cursor-pointer"
            >
              Check
            </button>
          </div>
        }
      </div>

      <!-- Syllable count slots + live character diff -->
      @if (!answered()) {
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-500 dark:text-stone-400 px-0.5">
          @if (diffChars().length > 0) {
            <div class="flex items-center gap-2">
              <span>Match:</span>
              <div class="hangul inline-flex gap-0.5 text-base font-bold">
                @for (item of diffChars(); track $index) {
                  <span
                    [class]="
                      item.match
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400 underline decoration-red-500'
                    "
                  >
                    {{ item.char === ' ' ? '␣' : item.char }}
                  </span>
                }
              </div>
            </div>
          } @else {
            <span>Length: {{ cleanExpected().length }} chars</span>
          }

          <span class="text-[11px] text-stone-400 dark:text-stone-500">
            {{ slotPreview() }}
          </span>
        </div>
      }
    </form>
  `,
})
export class HangulWriteInputComponent {
  private readonly inputEl = viewChild<ElementRef<HTMLInputElement>>('inputEl');

  readonly expected = input.required<string>();
  readonly acceptedVariants = input<string[]>([]);
  readonly placeholder = input<string>('Type Korean Hangul...');
  readonly answered = input<boolean>(false);

  readonly submitted = output<WriteSubmitEvent>();

  readonly value = signal<string>('');

  protected readonly cleanExpected = computed(() => normalizeKoreanAnswer(this.expected()));

  protected readonly slotPreview = computed(() => {
    const exp = this.cleanExpected();
    if (!exp) return '';
    if (exp.length > 18) return `${exp.split(/\s+/).length} words`;
    return Array.from(exp)
      .map((ch) => (ch === ' ' ? ' / ' : '□'))
      .join(' ');
  });

  protected readonly diffChars = computed(() => {
    const typed = normalizeKoreanForCompare(this.value());
    const exp = normalizeKoreanForCompare(this.expected());
    if (!typed) return [];
    return Array.from(typed).map((char, idx) => ({
      char,
      match: exp.charAt(idx) === char,
    }));
  });

  reset(focusAfter = false): void {
    this.value.set('');
    if (focusAfter) {
      this.focus();
    }
  }

  focus(): void {
    setTimeout(() => {
      this.inputEl()?.nativeElement?.focus();
    }, 0);
  }

  onInput(event: Event): void {
    this.value.set((event.target as HTMLInputElement).value);
  }

  revealNextChar(): void {
    if (this.answered()) return;
    const current = this.value().trimStart();
    const primary = this.cleanExpected();
    const candidates = [primary, ...this.acceptedVariants().map((v) => normalizeKoreanAnswer(v))].filter(
      Boolean
    );
    const matchingVariant =
      current.length > 0 ? candidates.find((c) => c.startsWith(current)) : undefined;
    const exp = matchingVariant ?? primary;

    let prefixLen = 0;
    while (prefixLen < current.length && prefixLen < exp.length && current[prefixLen] === exp[prefixLen]) {
      prefixLen++;
    }
    if (prefixLen < exp.length) {
      this.value.set(exp.slice(0, prefixLen + 1));
    }
    this.focus();
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (this.answered()) return;
    const raw = this.value().trim();
    if (!raw) return;
    this.inputEl()?.nativeElement?.blur();
    const correct = isKoreanWriteMatch(raw, this.expected(), this.acceptedVariants());
    this.submitted.emit({ value: raw, correct });
  }
}

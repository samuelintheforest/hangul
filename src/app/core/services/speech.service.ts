import { Injectable, signal } from '@angular/core';
import { AudioReadMode, AudioSpeedMode } from '../models/progress.model';

export const SPEECH_SPEED_RATES: Record<AudioSpeedMode, number> = {
  'ultra-slow': 0.5,
  slow: 0.72,
  normal: 0.94,
};

export function getSpeechRateForSpeed(speed: AudioSpeedMode): number {
  return SPEECH_SPEED_RATES[speed] ?? SPEECH_SPEED_RATES.normal;
}

export function resolveTextsForAudioMode(
  wordText: string | undefined,
  sentenceText: string | undefined,
  mode: AudioReadMode
): string[] {
  const cleanWord = (wordText ?? '').replace(/\([^)]*\)/g, '').trim();
  const cleanSentence = (sentenceText ?? '').replace(/\([^)]*\)/g, '').trim();

  if (mode === 'word') {
    if (cleanWord) return [cleanWord];
    return cleanSentence ? [cleanSentence] : [];
  }

  if (mode === 'sentence') {
    if (cleanSentence) return [cleanSentence];
    return cleanWord ? [cleanWord] : [];
  }

  // mode === 'both'
  const queue: string[] = [];
  if (cleanWord) queue.push(cleanWord);
  if (cleanSentence && cleanSentence !== cleanWord) queue.push(cleanSentence);
  return queue;
}

@Injectable({ providedIn: 'root' })
export class SpeechService {
  readonly isSupported = signal<boolean>(
    typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
  );
  readonly isSpeaking = signal<boolean>(false);
  readonly speedMode = signal<AudioSpeedMode>('normal');

  private koVoice: SpeechSynthesisVoice | null = null;
  private sequenceToken = 0;

  constructor() {
    if (this.isSupported()) {
      this.pickKoreanVoice();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this.pickKoreanVoice();
      });
    }
  }

  setSpeedMode(speed: AudioSpeedMode): void {
    this.speedMode.set(speed);
  }

  speak(text: string, rate?: number): void {
    const clean = text.replace(/\([^)]*\)/g, '').trim();
    if (!clean) return;
    this.speakSequence([clean], rate);
  }

  speakByMode(
    wordText: string | undefined,
    sentenceText: string | undefined,
    mode: AudioReadMode,
    rate?: number
  ): void {
    const texts = resolveTextsForAudioMode(wordText, sentenceText, mode);
    if (texts.length > 0) {
      this.speakSequence(texts, rate);
    }
  }

  speakSequence(texts: string[], rate?: number): void {
    const cleaned = texts.map((t) => t.replace(/\([^)]*\)/g, '').trim()).filter(Boolean);
    if (cleaned.length === 0 || !this.isSupported()) return;

    const effectiveRate = rate ?? getSpeechRateForSpeed(this.speedMode());
    try {
      const token = ++this.sequenceToken;
      window.speechSynthesis.cancel();
      this.speakNextInQueue(cleaned, 0, effectiveRate, token);
    } catch {
      this.isSpeaking.set(false);
    }
  }

  stop(): void {
    this.sequenceToken++;
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
    this.isSpeaking.set(false);
  }

  private speakNextInQueue(queue: string[], index: number, rate: number, token: number): void {
    if (token !== this.sequenceToken || index >= queue.length) {
      this.isSpeaking.set(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(queue[index]);
    utterance.lang = 'ko-KR';
    utterance.rate = rate;

    if (!this.koVoice) {
      this.pickKoreanVoice();
    }
    if (this.koVoice) {
      utterance.voice = this.koVoice;
    }

    utterance.onstart = () => {
      if (token === this.sequenceToken) {
        this.isSpeaking.set(true);
      }
    };
    utterance.onend = () => {
      if (token !== this.sequenceToken) return;
      if (index + 1 < queue.length) {
        this.speakNextInQueue(queue, index + 1, rate, token);
      } else {
        this.isSpeaking.set(false);
      }
    };
    utterance.onerror = () => {
      if (token === this.sequenceToken) {
        this.isSpeaking.set(false);
      }
    };

    window.speechSynthesis.speak(utterance);
  }

  private pickKoreanVoice(): void {
    try {
      const voices = window.speechSynthesis.getVoices();
      this.koVoice =
        voices.find((v) => v.lang.toLowerCase() === 'ko-kr') ??
        voices.find((v) => v.lang.toLowerCase().startsWith('ko')) ??
        null;
    } catch {
      this.koVoice = null;
    }
  }
}

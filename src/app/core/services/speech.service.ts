import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class SpeechService {
  readonly isSupported = signal<boolean>(
    typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
  );
  readonly isSpeaking = signal<boolean>(false);

  private koVoice: SpeechSynthesisVoice | null = null;

  constructor() {
    if (this.isSupported()) {
      this.pickKoreanVoice();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this.pickKoreanVoice();
      });
    }
  }

  speak(text: string, rate = 0.92): void {
    const clean = text.replace(/\([^)]*\)/g, '').trim();
    if (!clean || !this.isSupported()) return;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = 'ko-KR';
      utterance.rate = rate;

      if (!this.koVoice) {
        this.pickKoreanVoice();
      }
      if (this.koVoice) {
        utterance.voice = this.koVoice;
      }

      utterance.onstart = () => this.isSpeaking.set(true);
      utterance.onend = () => this.isSpeaking.set(false);
      utterance.onerror = () => this.isSpeaking.set(false);

      window.speechSynthesis.speak(utterance);
    } catch {
      this.isSpeaking.set(false);
    }
  }

  stop(): void {
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
    this.isSpeaking.set(false);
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

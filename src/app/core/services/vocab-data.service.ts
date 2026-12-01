import { Injectable, computed, signal } from '@angular/core';
import { VocabEntry } from '../models/vocab.model';

const CUSTOM_CSV_STORAGE_KEY = 'hangulflow_custom_csv_v1';
const DEFAULT_CSV_URL = 'data/korean_1a_vocabulary_categorized_with_past.csv';

export const EXPECTED_CSV_HEADERS = [
  'English',
  'Korean [Romanization]',
  'Example Sentence',
  'Present Polite Form',
  'Past Polite Form',
  'Category',
  'Subcategory',
  'Pages',
  'Korean without romanization',
  'Quizlet firendly word',
  'Quizlet friendly Definition',
] as const;

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 BOM, CRLF/LF line endings,
 * quoted fields with embedded commas/newlines, and escaped double quotes ("").
 */
export function parseRfc4180Csv(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i++;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

export function extractRomanization(koreanWithRomanization: string): string {
  const match = koreanWithRomanization.match(/\[([^\]]+)\]/);
  return match ? match[1].trim() : '';
}

export function splitExampleSentence(raw: string): { exampleKo: string; exampleEn: string } {
  const trimmed = raw.trim();
  const lastOpenParen = trimmed.lastIndexOf('(');
  const lastCloseParen = trimmed.lastIndexOf(')');

  if (lastOpenParen > 0 && lastCloseParen > lastOpenParen) {
    const exampleKo = trimmed.slice(0, lastOpenParen).trim();
    const exampleEn = trimmed.slice(lastOpenParen + 1, lastCloseParen).trim();
    return { exampleKo, exampleEn };
  }

  return { exampleKo: trimmed, exampleEn: '' };
}

export function stripKoreanAnnotations(korean: string): string {
  return korean.replace(/\([^)]*\)/g, '').trim();
}

export function parseVocabCsv(csvText: string): VocabEntry[] {
  const matrix = parseRfc4180Csv(csvText);
  if (matrix.length < 2) {
    throw new Error('CSV must contain a header row and at least one vocabulary row.');
  }

  const headers = matrix[0].map((h) => h.trim());
  const indexOf = (name: string): number => headers.indexOf(name);

  const idxEnglish = indexOf('English');
  const idxKorRom = indexOf('Korean [Romanization]');
  const idxExample = indexOf('Example Sentence');
  const idxPresent = indexOf('Present Polite Form');
  const idxPast = indexOf('Past Polite Form');
  const idxCategory = indexOf('Category');
  const idxSubcategory = indexOf('Subcategory');
  const idxPages = indexOf('Pages');
  const idxKorPlain = indexOf('Korean without romanization');
  const idxQuizletWord = indexOf('Quizlet firendly word');
  const idxQuizletDef = indexOf('Quizlet friendly Definition');

  if (idxEnglish === -1 || idxKorPlain === -1 || idxCategory === -1) {
    throw new Error(
      'CSV headers do not match the expected Korean 1A schema (missing English, Category, or Korean without romanization).'
    );
  }

  const entries: VocabEntry[] = [];

  for (let r = 1; r < matrix.length; r++) {
    const cols = matrix[r];
    const get = (idx: number): string => (idx >= 0 && idx < cols.length ? cols[idx].trim() : '');

    let english = get(idxEnglish);
    const koreanWithRomanization = get(idxKorRom);
    const exampleSentenceRaw = get(idxExample);
    const presentPolite = get(idxPresent);
    const pastPolite = get(idxPast);
    const category = get(idxCategory);
    const subcategory = get(idxSubcategory);
    const pages = get(idxPages);
    const korean = get(idxKorPlain) || koreanWithRomanization.replace(/\s*\[[^\]]*\]/, '').trim();
    const quizletWord = get(idxQuizletWord);
    const quizletDefinition = get(idxQuizletDef);

    // Auto-correct known CSV swap between 십사 (fourteen) and 사계절 (four seasons)
    if (korean === '십사' && english.toLowerCase() === 'four seasons') {
      english = 'fourteen';
    } else if (korean === '사계절' && english.toLowerCase() === 'fourteen') {
      english = 'four seasons';
    }

    const { exampleKo, exampleEn } = splitExampleSentence(exampleSentenceRaw);
    const romanization = extractRomanization(koreanWithRomanization);
    const baseKorean = stripKoreanAnnotations(korean);

    entries.push({
      id: `${r}_${korean}_${english}`.replace(/\s+/g, '_'),
      english,
      koreanWithRomanization,
      korean,
      baseKorean,
      romanization,
      exampleSentenceRaw,
      exampleKo,
      exampleEn,
      presentPolite,
      pastPolite,
      category,
      subcategory,
      pages,
      quizletWord,
      quizletDefinition,
    });
  }

  return entries;
}

@Injectable({ providedIn: 'root' })
export class VocabDataService {
  readonly entries = signal<VocabEntry[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly error = signal<string | null>(null);
  readonly isCustomCsv = signal<boolean>(false);

  readonly categories = computed(() => {
    const counts = new Map<string, number>();
    for (const entry of this.entries()) {
      counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  });

  readonly subcategoriesByCategory = computed(() => {
    const map = new Map<string, string[]>();
    for (const entry of this.entries()) {
      const list = map.get(entry.category) ?? [];
      if (entry.subcategory && !list.includes(entry.subcategory)) {
        list.push(entry.subcategory);
      }
      map.set(entry.category, list);
    }
    return map;
  });

  readonly conjugatableEntries = computed(() =>
    this.entries().filter((e) => e.presentPolite.length > 0 && e.pastPolite.length > 0)
  );

  readonly verbEntries = computed(() => this.entries().filter((e) => e.category === 'Verb'));
  readonly adjectiveEntries = computed(() => this.entries().filter((e) => e.category === 'Adjective'));
  readonly numberCounterEntries = computed(() =>
    this.entries().filter((e) => e.category === 'Number & Counter')
  );

  constructor() {
    void this.loadInitialData();
  }

  async loadInitialData(): Promise<void> {
    this.isLoading.set(true);
    this.error.set(null);

    try {
      const customCsv = this.readCustomCsvFromStorage();
      if (customCsv) {
        this.entries.set(parseVocabCsv(customCsv));
        this.isCustomCsv.set(true);
        this.isLoading.set(false);
        return;
      }

      const csvUrl =
        typeof document !== 'undefined' && document.baseURI
          ? new URL(DEFAULT_CSV_URL, document.baseURI).toString()
          : DEFAULT_CSV_URL;
      const response = await fetch(csvUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch vocabulary CSV (${response.status})`);
      }
      const csvText = await response.text();
      this.entries.set(parseVocabCsv(csvText));
      this.isCustomCsv.set(false);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Unable to load vocabulary dataset.');
    } finally {
      this.isLoading.set(false);
    }
  }

  importCustomCsv(csvText: string): { count: number } {
    const parsed = parseVocabCsv(csvText);
    try {
      localStorage.setItem(CUSTOM_CSV_STORAGE_KEY, csvText);
    } catch {
      // Ignore storage quota issues while keeping in-memory dataset active
    }
    this.entries.set(parsed);
    this.isCustomCsv.set(true);
    this.error.set(null);
    return { count: parsed.length };
  }

  async resetToDefaultCsv(): Promise<void> {
    try {
      localStorage.removeItem(CUSTOM_CSV_STORAGE_KEY);
    } catch {
      // Ignore storage access issues
    }
    this.isCustomCsv.set(false);
    await this.loadInitialData();
  }

  private readCustomCsvFromStorage(): string | null {
    try {
      return localStorage.getItem(CUSTOM_CSV_STORAGE_KEY);
    } catch {
      return null;
    }
  }
}

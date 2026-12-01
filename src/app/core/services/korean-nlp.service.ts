import { Injectable } from '@angular/core';
import {
  ConjugationAnalysis,
  ConjugationRuleId,
  MorphemeResolution,
  VocabEntry,
} from '../models/vocab.model';

interface ParticleRule {
  suffix: string;
  meaning: string;
}

const PARTICLE_RULES: ParticleRule[] = [
  { suffix: '이에요', meaning: 'is / am / are (polite copula after consonant)' },
  { suffix: '예요', meaning: 'is / am / are (polite copula after vowel)' },
  { suffix: '에서', meaning: 'at / in (action location) or from' },
  { suffix: '에게', meaning: 'to / for (a person)' },
  { suffix: '까지', meaning: 'to / until / as far as' },
  { suffix: '부터', meaning: 'from / starting at' },
  { suffix: '하고', meaning: 'and / with' },
  { suffix: '으로', meaning: 'toward / by means of (after consonant)' },
  { suffix: '로', meaning: 'toward / by means of (after vowel or ㄹ)' },
  { suffix: '은', meaning: 'topic marker (after consonant)' },
  { suffix: '는', meaning: 'topic marker (after vowel)' },
  { suffix: '이', meaning: 'subject marker (after consonant)' },
  { suffix: '가', meaning: 'subject marker (after vowel)' },
  { suffix: '을', meaning: 'object marker (after consonant)' },
  { suffix: '를', meaning: 'object marker (after vowel)' },
  { suffix: '에', meaning: 'at / in / to (time or static location)' },
  { suffix: '도', meaning: 'also / too' },
  { suffix: '의', meaning: "possessive ('s)" },
  { suffix: '와', meaning: 'and / with (after vowel)' },
  { suffix: '과', meaning: 'and / with (after consonant)' },
  { suffix: '만', meaning: 'only / just' },
  { suffix: '요', meaning: 'polite sentence ending' },
];

const SHORT_NATIVE_NUMBERS: Record<string, { full: string; meaning: string; rom: string }> = {
  한: { full: '하나', meaning: 'one (shortened before counter)', rom: 'han' },
  두: { full: '둘', meaning: 'two (shortened before counter)', rom: 'du' },
  세: { full: '셋', meaning: 'three (shortened before counter)', rom: 'se' },
  네: { full: '넷', meaning: 'four (shortened before counter)', rom: 'ne' },
  스무: { full: '스물', meaning: 'twenty (shortened before counter)', rom: 'seumu' },
  열한: { full: '열하나', meaning: 'eleven (shortened before counter)', rom: 'yeolhan' },
  열두: { full: '열둘', meaning: 'twelve (shortened before counter)', rom: 'yeoldu' },
};

const SUPPLEMENTAL_LEXICON: Record<string, { root: string; meaning: string; rom?: string; tense?: string }> = {
  가요: { root: '가다', meaning: 'go', rom: 'gayo', tense: 'Present polite' },
  갔어요: { root: '가다', meaning: 'go', rom: 'gasseoyo', tense: 'Past polite' },
  많아요: { root: '많다', meaning: 'many / a lot', rom: 'manayo', tense: 'Present polite' },
  아니에요: { root: '아니다', meaning: 'to not be', rom: 'anieyo', tense: 'Present polite' },
  보세요: { root: '보다', meaning: 'see / look', rom: 'boseyo', tense: 'Polite request (-(으)세요)' },
  오세요: { root: '오다', meaning: 'come', rom: 'oseyo', tense: 'Polite request (-(으)세요)' },
  주세요: { root: '주다', meaning: 'give (please give me)', rom: 'juseyo', tense: 'Polite request (-(으)세요)' },
  개: { root: '개', meaning: 'counter for general items/things', rom: 'gae' },
  천: { root: '천', meaning: 'thousand (1,000)', rom: 'cheon' },
  삼백이: { root: '삼백이', meaning: '302 (Sino-Korean)', rom: 'sambaegi' },
  공일공: { root: '공일공', meaning: '010 (Korean mobile prefix)', rom: 'gongilgong' },
  이것: { root: '이것', meaning: 'this thing', rom: 'igeot' },
  날: { root: '날', meaning: 'day', rom: 'nal' },
  말: { root: '말', meaning: 'word / speech', rom: 'mal' },
  이야기: { root: '이야기', meaning: 'story / talk', rom: 'iyagi' },
  어느: { root: '어느', meaning: 'which', rom: 'eoneu' },
  민수: { root: '민수', meaning: 'Minsu (Korean name)', rom: 'Minsu' },
  수진: { root: '수진', meaning: 'Sujin (Korean name)', rom: 'Sujin' },
  'K-POP': { root: '케이팝(K-POP)', meaning: 'K-POP', rom: 'keipap' },
};

const IRREGULAR_MODIFIER_MAP: Record<string, { dict: string; note: string }> = {
  아름다운: { dict: '아름답다', note: 'Adjective modifier (ㅂ → 우 + ㄴ)' },
  예쁜: { dict: '예쁘다', note: 'Adjective modifier (-ㄴ)' },
  맛있는: { dict: '맛있다', note: 'Adjective modifier (-는)' },
  재미있는: { dict: '재미있다', note: 'Adjective modifier (-는)' },
};

const HANGUL_BASE = 0xac00;
const HANGUL_END = 0xd7a3;
const MEDIALS = [
  'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ',
  'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ',
] as const;
const FINALS = [
  '', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ',
  'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ',
  'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
] as const;

export function decomposeHangulSyllable(ch: string): {
  initialIdx: number;
  medial: string;
  medialIdx: number;
  final: string;
  finalIdx: number;
} | null {
  if (!ch || ch.length === 0) return null;
  const code = ch.charCodeAt(0);
  if (code < HANGUL_BASE || code > HANGUL_END) return null;
  const offset = code - HANGUL_BASE;
  const finalIdx = offset % 28;
  const medialIdx = ((offset - finalIdx) / 28) % 21;
  const initialIdx = Math.floor((offset - finalIdx) / 28 / 21);
  return {
    initialIdx,
    medial: MEDIALS[medialIdx],
    medialIdx,
    final: FINALS[finalIdx],
    finalIdx,
  };
}

export function composeHangulSyllable(initialIdx: number, medialIdx: number, finalIdx: number): string {
  return String.fromCharCode(HANGUL_BASE + (initialIdx * 21 + medialIdx) * 28 + finalIdx);
}

@Injectable({ providedIn: 'root' })
export class KoreanNlpService {
  /**
   * Resolves any Korean token from an example sentence into root word + attached particle/ending.
   */
  resolveToken(surface: string, vocab: VocabEntry[]): MorphemeResolution {
    const cleanToken = surface.replace(/^[.,?!'"()]+|[.,?!'"()]+$/g, '');
    if (!cleanToken) {
      return { surface, cleanToken, matched: false };
    }

    const index = this.buildLookupIndex(vocab);

    // 1. Direct lookup in vocabulary or supplemental lexicon
    const direct = this.lookupExact(cleanToken, index);
    if (direct) {
      return { surface, cleanToken, matched: true, ...direct };
    }

    // 2. Irregular adjective modifiers (e.g. 아름다운, 맛있는)
    const modInfo = IRREGULAR_MODIFIER_MAP[cleanToken];
    if (modInfo) {
      const entry = index.byPlain.get(modInfo.dict);
      if (entry) {
        return {
          surface,
          cleanToken,
          matched: true,
          rootKorean: entry.baseKorean,
          rootMeaning: entry.english,
          romanization: entry.romanization,
          tenseNote: modInfo.note,
          vocabId: entry.id,
        };
      }
    }

    // 3. Regular adjective modifier -(으)ㄴ (e.g. 따뜻한, 시원한, 특별한)
    if (cleanToken.endsWith('한')) {
      const candidate = cleanToken.slice(0, -1) + '하다';
      const entry = index.byPlain.get(candidate);
      if (entry) {
        return {
          surface,
          cleanToken,
          matched: true,
          rootKorean: entry.baseKorean,
          rootMeaning: entry.english,
          romanization: entry.romanization,
          tenseNote: 'Adjective modifier (-ㄴ)',
          vocabId: entry.id,
        };
      }
    }

    // 4. Connective -고 (e.g. 따뜻하고, 춥고, 타고)
    if (cleanToken.endsWith('고') && cleanToken.length >= 2) {
      const stem = cleanToken.slice(0, -1);
      const entry = index.byPlain.get(stem + '다');
      if (entry) {
        return {
          surface,
          cleanToken,
          matched: true,
          rootKorean: entry.baseKorean,
          rootMeaning: entry.english,
          romanization: entry.romanization,
          particle: '-고',
          particleMeaning: 'and / and then (connective)',
          vocabId: entry.id,
        };
      }
    }

    // 5. Causal -아서/-어서 (e.g. 맑아서)
    if ((cleanToken.endsWith('아서') || cleanToken.endsWith('어서')) && cleanToken.length >= 3) {
      const stem = cleanToken.slice(0, -2);
      const entry = index.byPlain.get(stem + '다');
      if (entry) {
        return {
          surface,
          cleanToken,
          matched: true,
          rootKorean: entry.baseKorean,
          rootMeaning: entry.english,
          romanization: entry.romanization,
          particle: cleanToken.slice(-2),
          particleMeaning: 'because / so',
          vocabId: entry.id,
        };
      }
    }

    // 6. Strip single particle or ending (longest-first)
    for (const rule of PARTICLE_RULES) {
      if (cleanToken.endsWith(rule.suffix) && cleanToken.length > rule.suffix.length) {
        const stem = cleanToken.slice(0, -rule.suffix.length);

        const stemMatch = this.lookupExact(stem, index);
        if (stemMatch) {
          return {
            surface,
            cleanToken,
            matched: true,
            ...stemMatch,
            particle: `-${rule.suffix}`,
            particleMeaning: rule.meaning,
          };
        }

        // Handle plural -들 + particle (e.g. 친구들이 -> 친구 + -들 + -이)
        if (stem.endsWith('들') && stem.length > 1) {
          const singular = stem.slice(0, -1);
          const singularMatch = this.lookupExact(singular, index);
          if (singularMatch) {
            return {
              surface,
              cleanToken,
              matched: true,
              ...singularMatch,
              particle: `-들-${rule.suffix}`,
              particleMeaning: `plural + ${rule.meaning}`,
            };
          }
        }
      }
    }

    // 7. Standalone plural -들
    if (cleanToken.endsWith('들') && cleanToken.length > 1) {
      const singular = cleanToken.slice(0, -1);
      const singularMatch = this.lookupExact(singular, index);
      if (singularMatch) {
        return {
          surface,
          cleanToken,
          matched: true,
          ...singularMatch,
          particle: '-들',
          particleMeaning: 'plural marker',
        };
      }
    }

    return { surface, cleanToken, matched: false };
  }

  /**
   * Classifies a verb/adjective entry by its Korean conjugation rule.
   */
  analyzeConjugation(entry: VocabEntry): ConjugationAnalysis {
    const dict = entry.baseKorean || entry.korean;
    const present = entry.presentPolite;
    const past = entry.pastPolite;
    const stem = dict.endsWith('다') ? dict.slice(0, -1) : dict;
    const lastChar = stem.charAt(stem.length - 1);
    const parts = decomposeHangulSyllable(lastChar);

    let ruleId: ConjugationRuleId = 'regular-dark';
    let ruleBadge = 'Regular 어요';
    let explanation = `Stem vowel is not ㅏ/ㅗ, so add -어요 / -었어요.`;

    if (dict.endsWith('하다')) {
      ruleId = 'hada';
      ruleBadge = '하다 → 해요';
      explanation = `All 하다 verbs/adjectives contract 하 + 여요 into 해요 (past: 했어요).`;
    } else if (dict === '어떻다') {
      ruleId = 'hieut-irregular';
      ruleBadge = 'ㅎ-irregular';
      explanation = `ㅎ drops before vowels and combines with 어 to become 애: 어떻다 → 어때요.`;
    } else if (stem.endsWith('르') && present.includes('라요')) {
      ruleId = 'reu-irregular';
      ruleBadge = '르-irregular';
      explanation = `ㅡ drops and an extra ㄹ attaches to the preceding syllable: 다르다 → 달라요.`;
    } else if (parts?.final === 'ㅂ' && (present.includes('워요') || present.includes('와요'))) {
      ruleId = 'bieup-irregular';
      ruleBadge = 'ㅂ-irregular';
      explanation = `Final ㅂ changes to 우 before vowels and contracts with 어요 into 워요: ${dict} → ${present}.`;
    } else if (parts?.final === 'ㄷ' && present.includes('어요') && !present.startsWith(stem)) {
      ruleId = 'digeut-irregular';
      ruleBadge = 'ㄷ-irregular';
      explanation = `Final ㄷ changes to ㄹ before a vowel ending: ${dict} → ${present}.`;
    } else if (parts?.medial === 'ㅡ' && parts.final === '') {
      ruleId = 'eu-drop';
      ruleBadge = 'ㅡ-drop';
      explanation = `Vowel ㅡ drops before -아/어요; the previous syllable's vowel (or default 어) decides ㅏ vs ㅓ: ${dict} → ${present}.`;
    } else if (parts?.final === 'ㄹ') {
      ruleId = 'rieul-stem';
      const vowelHint = parts.medial === 'ㅏ' || parts.medial === 'ㅗ' ? '아요' : '어요';
      ruleBadge = `Regular ${vowelHint}`;
      explanation = `ㄹ stays before -아요/-어요: ${dict} → ${present}.`;
    } else if (parts && parts.final === '') {
      // Open syllable contractions
      if (['ㅏ', 'ㅗ', 'ㅜ', 'ㅣ', 'ㅕ', 'ㅐ', 'ㅟ'].includes(parts.medial)) {
        ruleId = 'vowel-contraction';
        if (parts.medial === 'ㅏ') {
          ruleBadge = 'ㅏ contraction';
          explanation = `Stem already ends in ㅏ, so -아요 merges cleanly without doubling: ${dict} → ${present}.`;
        } else if (parts.medial === 'ㅗ') {
          ruleBadge = 'ㅗ → 와요';
          explanation = `Stem vowel ㅗ combines with -아요 into 와: ${dict} → ${present}.`;
        } else if (parts.medial === 'ㅜ') {
          ruleBadge = 'ㅜ → 워요';
          explanation = `Stem vowel ㅜ combines with -어요 into 워: ${dict} → ${present}.`;
        } else if (parts.medial === 'ㅣ') {
          ruleBadge = 'ㅣ → 여요';
          explanation = `Stem vowel ㅣ combines with -어요 into 여: ${dict} → ${present}.`;
        } else if (parts.medial === 'ㅕ' || parts.medial === 'ㅐ') {
          ruleBadge = 'Vowel merge';
          explanation = `Stem ends in ${parts.medial}, which absorbs the vowel of -어요: ${dict} → ${present}.`;
        } else {
          ruleBadge = 'Regular 어요';
          explanation = `Stem ends in ${parts.medial}, taking -어요 / -었어요: ${dict} → ${present}.`;
        }
      }
    } else if (parts && (parts.medial === 'ㅏ' || parts.medial === 'ㅗ')) {
      ruleId = 'regular-bright';
      ruleBadge = 'Regular 아요';
      explanation = `Bright stem vowel (ㅏ/ㅗ) takes -아요 / -았어요: ${dict} → ${present}.`;
    } else {
      ruleId = 'regular-dark';
      ruleBadge = 'Regular 어요';
      explanation = `Dark/neutral stem vowel takes -어요 / -었어요: ${dict} → ${present}.`;
    }

    return {
      ruleId,
      ruleBadge,
      explanation,
      dictionaryForm: dict,
      presentPolite: present,
      pastPolite: past,
    };
  }

  /**
   * Generates 3 plausible wrong conjugation choices for a target verb/adjective.
   */
  generateConjugationDistractors(
    entry: VocabEntry,
    targetTense: 'present' | 'past',
    allConjugatable: VocabEntry[]
  ): string[] {
    const correct = targetTense === 'present' ? entry.presentPolite : entry.pastPolite;
    const otherTense = targetTense === 'present' ? entry.pastPolite : entry.presentPolite;
    const dict = entry.baseKorean || entry.korean;
    const stem = dict.endsWith('다') ? dict.slice(0, -1) : dict;
    const suffix = targetTense === 'present' ? '어요' : '었어요';
    const brightSuffix = targetTense === 'present' ? '아요' : '았어요';

    const candidates = new Set<string>();

    // Plausible over-regularized forms (e.g. 듣어요, 춥어요, 쓰어요, 하아요)
    candidates.add(`${stem}${suffix}`);
    candidates.add(`${stem}${brightSuffix}`);

    // Wrong tense of the same verb
    if (otherTense && otherTense !== correct) {
      candidates.add(otherTense);
    }

    // Swap 아/어 in the correct answer
    if (correct.includes('워요')) candidates.add(correct.replace('워요', '와요'));
    if (correct.includes('웠어요')) candidates.add(correct.replace('웠어요', '왔어요'));
    if (correct.includes('와요')) candidates.add(correct.replace('와요', '워요'));
    if (correct.includes('왔어요')) candidates.add(correct.replace('왔어요', '웠어요'));
    if (correct.includes('해요')) candidates.add(correct.replace('해요', '하요'));
    if (correct.includes('했어요')) candidates.add(correct.replace('했어요', '하었어요'));
    if (correct.includes('라요')) candidates.add(correct.replace('라요', '르어요'));
    if (correct.includes('랐어요')) candidates.add(correct.replace('랐어요', '르었어요'));
    if (correct.includes('어요')) candidates.add(correct.replace('어요', '아요'));
    if (correct.includes('아요')) candidates.add(correct.replace('아요', '어요'));
    if (correct.includes('었어요')) candidates.add(correct.replace('었어요', '았어요'));
    if (correct.includes('았어요')) candidates.add(correct.replace('았어요', '었어요'));

    // Specific ㅂ-irregular distractor: e.g. 추워요 -> 추어요
    const lastChar = stem.charAt(stem.length - 1);
    const parts = decomposeHangulSyllable(lastChar);
    if (parts?.final === 'ㅂ') {
      const noB = stem.slice(0, -1) + composeHangulSyllable(parts.initialIdx, parts.medialIdx, 0);
      candidates.add(`${noB}${suffix}`);
    }

    // Specific ㄷ-irregular distractor: e.g. 들어요 -> 듣아요
    if (parts?.final === 'ㄷ') {
      const withR = stem.slice(0, -1) + composeHangulSyllable(parts.initialIdx, parts.medialIdx, 8);
      candidates.add(`${withR}${brightSuffix}`);
    }

    candidates.delete(correct);

    const picked = Array.from(candidates).filter((c) => c.length > 1 && c !== correct);
    const shuffled = this.shuffle(picked);

    // Fallback to other verbs' forms if somehow < 3
    if (shuffled.length < 3) {
      for (const other of this.shuffle(allConjugatable)) {
        const val = targetTense === 'present' ? other.presentPolite : other.pastPolite;
        if (val && val !== correct && !shuffled.includes(val)) {
          shuffled.push(val);
        }
        if (shuffled.length >= 3) break;
      }
    }

    return shuffled.slice(0, 3);
  }

  /**
   * Selects smart distractors prioritizing:
   * 1) Previously confused words for this target
   * 2) Same Subcategory (same unit & POS), preferring similar character length
   * 3) Same Category (same POS), preferring similar character length
   * 4) Fallback pool
   */
  pickSmartDistractors(
    target: VocabEntry,
    pool: VocabEntry[],
    count: number,
    labelSelector: (entry: VocabEntry) => string,
    confusedIds: readonly string[] = []
  ): VocabEntry[] {
    const targetLabel = labelSelector(target).toLowerCase();
    const targetLen = Array.from(targetLabel).length;
    const usedLabels = new Set<string>([targetLabel]);
    const picked: VocabEntry[] = [];

    const sortBySimilarLength = (items: VocabEntry[]): VocabEntry[] => {
      return this.shuffle(items).sort((a, b) => {
        const diffA = Math.abs(Array.from(labelSelector(a)).length - targetLen);
        const diffB = Math.abs(Array.from(labelSelector(b)).length - targetLen);
        // Bucket by length proximity (0..2 chars diff treated similarly so options stay varied)
        return Math.floor(diffA / 2) - Math.floor(diffB / 2);
      });
    };

    const confusedSet = new Set(confusedIds);
    const confusedPool = confusedIds
      .map((id) => pool.find((e) => e.id === id && e.id !== target.id))
      .filter((e): e is VocabEntry => Boolean(e));

    const sameSub = sortBySimilarLength(
      pool.filter((e) => e.id !== target.id && !confusedSet.has(e.id) && e.subcategory === target.subcategory)
    );
    const sameCat = sortBySimilarLength(
      pool.filter(
        (e) =>
          e.id !== target.id &&
          !confusedSet.has(e.id) &&
          e.category === target.category &&
          e.subcategory !== target.subcategory
      )
    );
    const rest = sortBySimilarLength(
      pool.filter((e) => e.id !== target.id && !confusedSet.has(e.id) && e.category !== target.category)
    );

    for (const candidate of [...confusedPool, ...sameSub, ...sameCat, ...rest]) {
      const label = labelSelector(candidate).toLowerCase();
      if (!label || usedLabels.has(label)) continue;
      usedLabels.add(label);
      picked.push(candidate);
      if (picked.length >= count) break;
    }

    return picked;
  }

  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  private buildLookupIndex(vocab: VocabEntry[]) {
    const byPlain = new Map<string, VocabEntry>();
    const byPresent = new Map<string, VocabEntry>();
    const byPast = new Map<string, VocabEntry>();

    for (const entry of vocab) {
      if (entry.korean && !byPlain.has(entry.korean)) {
        byPlain.set(entry.korean, entry);
      }
      if (entry.baseKorean && !byPlain.has(entry.baseKorean)) {
        byPlain.set(entry.baseKorean, entry);
      }
      if (entry.presentPolite && !byPresent.has(entry.presentPolite)) {
        byPresent.set(entry.presentPolite, entry);
      }
      if (entry.pastPolite && !byPast.has(entry.pastPolite)) {
        byPast.set(entry.pastPolite, entry);
      }
    }

    return { byPlain, byPresent, byPast };
  }

  private lookupExact(
    token: string,
    index: {
      byPlain: Map<string, VocabEntry>;
      byPresent: Map<string, VocabEntry>;
      byPast: Map<string, VocabEntry>;
    }
  ): Omit<MorphemeResolution, 'surface' | 'cleanToken' | 'matched'> | null {
    const plain = index.byPlain.get(token);
    if (plain) {
      return {
        rootKorean: plain.baseKorean || plain.korean,
        rootMeaning: plain.english,
        romanization: plain.romanization,
        vocabId: plain.id,
      };
    }

    const pres = index.byPresent.get(token);
    if (pres) {
      return {
        rootKorean: pres.baseKorean || pres.korean,
        rootMeaning: pres.english,
        romanization: pres.romanization,
        tenseNote: 'Present polite',
        vocabId: pres.id,
      };
    }

    const past = index.byPast.get(token);
    if (past) {
      return {
        rootKorean: past.baseKorean || past.korean,
        rootMeaning: past.english,
        romanization: past.romanization,
        tenseNote: 'Past polite',
        vocabId: past.id,
      };
    }

    const shortNum = SHORT_NATIVE_NUMBERS[token];
    if (shortNum) {
      const numEntry = index.byPlain.get(shortNum.full);
      return {
        rootKorean: shortNum.full,
        rootMeaning: shortNum.meaning,
        romanization: shortNum.rom,
        vocabId: numEntry?.id,
      };
    }

    const supp = SUPPLEMENTAL_LEXICON[token];
    if (supp) {
      return {
        rootKorean: supp.root,
        rootMeaning: supp.meaning,
        romanization: supp.rom,
        tenseNote: supp.tense,
      };
    }

    return null;
  }
}

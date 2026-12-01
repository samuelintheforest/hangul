export type VocabCategory =
  | 'Verb'
  | 'Adjective'
  | 'Noun'
  | 'Number & Counter'
  | 'Time'
  | 'Question Word'
  | 'Adverb'
  | 'Pronoun & Determiner'
  | 'Conjunction & Expression'
  | 'Particle & Grammar'
  | string;

export interface VocabEntry {
  id: string;
  english: string;
  koreanWithRomanization: string;
  korean: string;
  /** Korean without parenthetical annotations like (1), (한), (K-POP) */
  baseKorean: string;
  romanization: string;
  exampleSentenceRaw: string;
  exampleKo: string;
  exampleEn: string;
  presentPolite: string;
  pastPolite: string;
  category: VocabCategory;
  subcategory: string;
  pages: string;
  quizletWord: string;
  quizletDefinition: string;
}

export interface MorphemeResolution {
  surface: string;
  cleanToken: string;
  matched: boolean;
  rootKorean?: string;
  rootMeaning?: string;
  romanization?: string;
  tenseNote?: string;
  particle?: string;
  particleMeaning?: string;
  vocabId?: string;
}

export type ConjugationRuleId =
  | 'hada'
  | 'bieup-irregular'
  | 'digeut-irregular'
  | 'eu-drop'
  | 'reu-irregular'
  | 'hieut-irregular'
  | 'rieul-stem'
  | 'vowel-contraction'
  | 'regular-bright'
  | 'regular-dark';

export interface ConjugationAnalysis {
  ruleId: ConjugationRuleId;
  ruleBadge: string;
  explanation: string;
  dictionaryForm: string;
  presentPolite: string;
  pastPolite: string;
}

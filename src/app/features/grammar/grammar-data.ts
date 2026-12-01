export type GrammarTopicId =
  | 'batchim'
  | 'tenses'
  | 'particles'
  | 'space'
  | 'numbers'
  | 'cheatsheet';

export interface GrammarTopicTab {
  id: GrammarTopicId;
  shortTitle: string;
  eyebrow: string;
  title: string;
  summary: string;
}

export interface BatchimRuleRow {
  role: string;
  consonant: string;
  vowel: string;
  example: string;
  audio: string;
}

export interface ConjugationDemo {
  dict: string;
  meaning: string;
  stem: string;
  rule: string;
  present: string;
  past: string;
  breakdown: string;
}

export interface PositionWord {
  ko: string;
  en: string;
  example: string;
  exampleEn: string;
}

export interface CheatRow {
  lesson: string;
  group: 'L1-3' | 'L4-6' | 'L7-9';
  grammar: string;
  rule: string;
  functionEn: string;
  example: string;
  exampleEn: string;
}

export const GRAMMAR_TOPICS: GrammarTopicTab[] = [
  {
    id: 'batchim',
    shortTitle: '1. Sounds & 받침',
    eyebrow: 'Topic 1 of 6 · Foundation',
    title: 'Batchim (받침) & Pronunciation Rules',
    summary: 'Learn how the last consonant of a word chooses every particle and smooths spoken Korean.',
  },
  {
    id: 'tenses',
    shortTitle: '2. Present & Past',
    eyebrow: 'Topic 2 of 6 · Verbs & Adjectives',
    title: 'Present (-아요/어요) & Past (-았/었어요)',
    summary: 'One 3-step vowel check powers both present and past polite endings, plus 4 common irregular patterns.',
  },
  {
    id: 'particles',
    shortTitle: '3. Key Particles',
    eyebrow: 'Topic 3 of 6 · Sentence Roles',
    title: '은/는, 이/가, 을/를 & 에 vs. 에서',
    summary: 'Spot topic, subject, object, connecting nouns, and when to use 에 vs. 에서 without guesswork.',
  },
  {
    id: 'space',
    shortTitle: '4. Space & Negation',
    eyebrow: 'Topic 4 of 6 · Position & Politeness',
    title: 'Pointing (이/그/저), Positions, Requests & 안',
    summary: 'Describe where objects sit, ask politely with -(으)세요, and negate verbs (including 하다 splits).',
  },
  {
    id: 'numbers',
    shortTitle: '5. Numbers & Clock',
    eyebrow: 'Topic 5 of 6 · Dual Number Systems',
    title: 'Native Korean vs. Sino-Korean Numbers & Time',
    summary: 'Know when to count with 하나/둘/셋 vs. 일/이/삼, shortened pre-counter forms, and clock hours vs. minutes.',
  },
  {
    id: 'cheatsheet',
    shortTitle: '6. Cheat Sheet',
    eyebrow: 'Topic 6 of 6 · Quick Lookup',
    title: 'Lessons 1–9 Master Cheat Sheet',
    summary: 'Search or filter every core pattern from Lessons 1–9 with instant audio playback.',
  },
];

export const BATCHIM_SAMPLES = ['회사원', '친구', '책', '영화', '이름', '커피', '동생', '수업'];

export const BATCHIM_RULE_ROWS: BatchimRuleRow[] = [
  { role: 'is / am / are', consonant: '이에요', vowel: '예요', example: '책이에요 · 친구예요', audio: '책이에요. 친구예요.' },
  { role: 'Topic ("as for")', consonant: '은', vowel: '는', example: '이름은 · 저는', audio: '이름은. 저는.' },
  { role: 'Subject', consonant: '이', vowel: '가', example: '책이 · 친구가', audio: '책이. 친구가.' },
  { role: 'Direct Object', consonant: '을', vowel: '를', example: '빵을 · 영화를', audio: '빵을. 영화를.' },
  { role: 'And (written)', consonant: '과', vowel: '와', example: '책과 · 커피와', audio: '책과. 커피와.' },
  { role: 'Polite Request', consonant: '-으세요', vowel: '-세요', example: '앉으세요 · 주세요', audio: '앉으세요. 주세요.' },
];

export const CONJUGATION_DEMOS: ConjugationDemo[] = [
  { dict: '가다', meaning: 'go', stem: '가', rule: 'Bright ㅏ merge', present: '가요', past: '갔어요', breakdown: '가 + 아요 → 가요' },
  { dict: '보다', meaning: 'see', stem: '보', rule: 'Bright ㅗ + ㅏ', present: '봐요', past: '봤어요', breakdown: '보 + 아요 → 봐요' },
  { dict: '먹다', meaning: 'eat', stem: '먹', rule: 'Dark/other vowel', present: '먹어요', past: '먹었어요', breakdown: '먹 + 어요 → 먹어요' },
  { dict: '읽다', meaning: 'read', stem: '읽', rule: 'Dark/other vowel', present: '읽어요', past: '읽었어요', breakdown: '읽 + 어요 → 읽어요' },
  { dict: '공부하다', meaning: 'study', stem: '공부하', rule: '하다 → 해요', present: '공부해요', past: '공부했어요', breakdown: '하 + 여요 → 해요' },
  { dict: '춥다', meaning: 'cold', stem: '춥', rule: 'ㅂ-irregular', present: '추워요', past: '추웠어요', breakdown: '춥 → 추우 + 어요 → 추워요' },
  { dict: '바쁘다', meaning: 'busy', stem: '바쁘', rule: 'ㅡ-drop (ㅏ)', present: '바빠요', past: '바빴어요', breakdown: 'ㅡ drops, ㅂㅏ takes 아요' },
  { dict: '다르다', meaning: 'different', stem: '다르', rule: '르-irregular', present: '달라요', past: '달랐어요', breakdown: 'ㅡ drops + extra ㄹ + 아요' },
  { dict: '마시다', meaning: 'drink', stem: '마시', rule: 'Vowel ㅣ + ㅓ', present: '마셔요', past: '마셨어요', breakdown: '마시 + 어요 → 마셔요' },
];

export const POSITION_WORDS: PositionWord[] = [
  { ko: '위', en: 'on / above', example: '책이 책상 위에 있어요.', exampleEn: 'The book is on the desk.' },
  { ko: '아래 / 밑', en: 'under / below', example: '가방이 의자 밑에 있어요.', exampleEn: 'The bag is under the chair.' },
  { ko: '앞', en: 'in front of', example: '학생이 의자 앞에 있어요.', exampleEn: 'The student is in front of the chair.' },
  { ko: '뒤', en: 'behind', example: '나무가 집 뒤에 있어요.', exampleEn: 'The tree is behind the house.' },
  { ko: '옆', en: 'next to / beside', example: '가방이 책상 옆에 있어요.', exampleEn: 'The bag is next to the desk.' },
  { ko: '사이', en: 'between', example: '책상이 의자 사이에 있어요.', exampleEn: 'The desk is between the chairs.' },
  { ko: '안', en: 'inside', example: '펜이 가방 안에 있어요.', exampleEn: 'The pen is inside the bag.' },
  { ko: '밖', en: 'outside', example: '고양이가 집 밖에 있어요.', exampleEn: 'The cat is outside the house.' },
  { ko: '오른쪽', en: 'right side', example: '컴퓨터가 오른쪽에 있어요.', exampleEn: 'The computer is on the right.' },
  { ko: '왼쪽', en: 'left side', example: '의자가 왼쪽에 있어요.', exampleEn: 'The chair is on the left.' },
];

export const NATIVE_NUMBERS = [
  { num: '1', ko: '하나 (한)' },
  { num: '2', ko: '둘 (두)' },
  { num: '3', ko: '셋 (세)' },
  { num: '4', ko: '넷 (네)' },
  { num: '5', ko: '다섯' },
  { num: '6', ko: '여섯' },
  { num: '7', ko: '일곱' },
  { num: '8', ko: '여덟' },
  { num: '9', ko: '아홉' },
  { num: '10', ko: '열' },
  { num: '20', ko: '스물 (스무)' },
  { num: '30', ko: '서른' },
];

export const SINO_NUMBERS = [
  { num: '0', ko: '영 / 공' },
  { num: '1', ko: '일' },
  { num: '2', ko: '이' },
  { num: '3', ko: '삼' },
  { num: '4', ko: '사' },
  { num: '5', ko: '오' },
  { num: '6', ko: '육' },
  { num: '7', ko: '칠' },
  { num: '8', ko: '팔' },
  { num: '9', ko: '구' },
  { num: '10', ko: '십' },
  { num: '100/1k', ko: '백 / 천' },
];

export const CHEAT_ROWS: CheatRow[] = [
  { lesson: 'L1', group: 'L1-3', grammar: '이에요 / 예요', rule: 'Consonant 이에요 / Vowel 예요', functionEn: 'Noun predicate ("am / is / are")', example: '회사원이에요. 친구예요.', exampleEn: 'I am an office worker. A friend.' },
  { lesson: 'L1', group: 'L1-3', grammar: '은 / 는', rule: 'Consonant 은 / Vowel 는', functionEn: 'Topic marker ("as for...")', example: '저는 안나예요.', exampleEn: 'As for me, I am Anna.' },
  { lesson: 'L2', group: 'L1-3', grammar: '이 / 가', rule: 'Consonant 이 / Vowel 가', functionEn: 'Subject marker (who/what)', example: '이름이 뭐예요?', exampleEn: 'What is your name?' },
  { lesson: 'L2', group: 'L1-3', grammar: '이/가 아니에요', rule: 'Consonant 이 / Vowel 가 + 아니에요', functionEn: 'Noun negation ("is not")', example: '동생이 아니에요.', exampleEn: 'Not my younger sibling.' },
  { lesson: 'L3', group: 'L1-3', grammar: '이 / 그 / 저', rule: 'Near me / Near you / Far away', functionEn: 'Demonstratives ("this / that")', example: '이 책, 그 가방, 저 나무', exampleEn: 'this book, that bag, that tree' },
  { lesson: 'L4', group: 'L4-6', grammar: '을 / 를', rule: 'Consonant 을 / Vowel 를', functionEn: 'Direct object marker', example: '책을 읽어요.', exampleEn: 'I read a book.' },
  { lesson: 'L4', group: 'L4-6', grammar: '-아요 / -어요 / 해요', rule: 'ㅏ/ㅗ → -아요, else → -어요, 하다 → 해요', functionEn: 'Polite present tense', example: '오늘 친구 만나요.', exampleEn: 'I meet a friend today.' },
  { lesson: 'L5', group: 'L4-6', grammar: '하고 (와/과)', rule: 'Noun + 하고 (spoken) / 와·과 (written)', functionEn: '"and" / "with [someone]"', example: '친구들하고 같이 먹어요.', exampleEn: 'I eat together with friends.' },
  { lesson: 'L6', group: 'L4-6', grammar: '-(으)세요', rule: 'Consonant -으세요 / Vowel -세요', functionEn: 'Polite request ("please...")', example: '여기 앉으세요. 주세요.', exampleEn: 'Please sit here. Please give me.' },
  { lesson: 'L5/7/9', group: 'L7-9', grammar: '에 / 에서', rule: '에 (place, time, goal) / 에서 (action)', functionEn: 'Location & time markers', example: '주말에 집에서 청소해요.', exampleEn: 'I clean at home on the weekend.' },
  { lesson: 'L8', group: 'L7-9', grammar: '안 + V/Adj', rule: '안 + verb (or N 안 해요)', functionEn: 'Short negation ("not")', example: '안 좋아요. 운동 안 해요.', exampleEn: 'Not good. I do not exercise.' },
  { lesson: 'L9', group: 'L7-9', grammar: '-았어요 / -었어요 / 했어요', rule: 'ㅏ/ㅗ → -았어요, else → -었어요, 했어요', functionEn: 'Polite past tense', example: '어제 책을 읽었어요.', exampleEn: 'I read a book yesterday.' },
];

export interface WeekdaySpec {
  indexSun0: number; // 0 = Sun ... 6 = Sat
  shortEn: string;
  english: string;
  korean: string;
  stem: string;
  element: string;
  tip?: string;
}

export interface MonthSpec {
  num: number; // 1..12
  shortEn: string;
  english: string;
  korean: string;
  durationNative: string;
  durationSino: string;
  season: string;
  irregular?: boolean;
  exampleKo: string;
  exampleEn: string;
}

export interface CalendarTimelineTerm {
  id: string;
  english: string;
  korean: string;
  group: 'year' | 'month' | 'week' | 'day' | 'duration';
  hint: string;
}

export interface DateDrillSpec {
  prompt: string;
  subPrompt: string;
  correctKorean: string;
  acceptedVariants: string[];
  wrongOptions: string[];
  note: string;
  speakText: string;
  vocabLookupKey?: string;
}

const SINO_DIGITS = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'] as const;

/**
 * Converts a positive integer (1..9999) into spoken Sino-Korean (e.g. 2026 -> 이천이십육, 15 -> 십오).
 */
export function sinoNumberToKorean(n: number): string {
  if (n === 0) return '영';
  if (n < 0 || n > 9999 || !Number.isInteger(n)) return String(n);

  const thousands = Math.floor(n / 1000);
  const hundreds = Math.floor((n % 1000) / 100);
  const tens = Math.floor((n % 100) / 10);
  const ones = n % 10;

  let out = '';
  if (thousands > 0) out += (thousands === 1 ? '' : SINO_DIGITS[thousands]) + '천';
  if (hundreds > 0) out += (hundreds === 1 ? '' : SINO_DIGITS[hundreds]) + '백';
  if (tens > 0) out += (tens === 1 ? '' : SINO_DIGITS[tens]) + '십';
  if (ones > 0) out += SINO_DIGITS[ones];
  return out;
}

export const WEEKDAYS_SPECS: WeekdaySpec[] = [
  { indexSun0: 0, shortEn: 'Sun', english: 'Sunday', korean: '일요일', stem: '일', element: 'Sun (日)' },
  { indexSun0: 1, shortEn: 'Mon', english: 'Monday', korean: '월요일', stem: '월', element: 'Moon (月)' },
  { indexSun0: 2, shortEn: 'Tue', english: 'Tuesday', korean: '화요일', stem: '화', element: 'Fire (火)' },
  { indexSun0: 3, shortEn: 'Wed', english: 'Wednesday', korean: '수요일', stem: '수', element: 'Water (水)' },
  { indexSun0: 4, shortEn: 'Thu', english: 'Thursday', korean: '목요일', stem: '목', element: 'Wood (木)' },
  {
    indexSun0: 5,
    shortEn: 'Fri',
    english: 'Friday',
    korean: '금요일',
    stem: '금',
    element: 'Gold (金)',
    tip: 'Pronounced [그묘일]',
  },
  { indexSun0: 6, shortEn: 'Sat', english: 'Saturday', korean: '토요일', stem: '토', element: 'Earth (土)' },
];

export const MONTHS_SPECS: MonthSpec[] = [
  { num: 1, shortEn: 'Jan', english: 'January', korean: '일월', durationNative: '한 달', durationSino: '일 개월', season: 'Winter', exampleKo: '일월은 겨울이에요.', exampleEn: 'January is winter.' },
  { num: 2, shortEn: 'Feb', english: 'February', korean: '이월', durationNative: '두 달', durationSino: '이 개월', season: 'Winter', exampleKo: '이월에 날씨가 추워요.', exampleEn: 'It is cold in February.' },
  { num: 3, shortEn: 'Mar', english: 'March', korean: '삼월', durationNative: '세 달', durationSino: '삼 개월', season: 'Spring', exampleKo: '삼월에 학교 수업이 시작해요.', exampleEn: 'Classes begin in March.' },
  { num: 4, shortEn: 'Apr', english: 'April', korean: '사월', durationNative: '네 달', durationSino: '사 개월', season: 'Spring', exampleKo: '사월에 봄이 와요.', exampleEn: 'Spring comes in April.' },
  { num: 5, shortEn: 'May', english: 'May', korean: '오월', durationNative: '다섯 달', durationSino: '오 개월', season: 'Spring', exampleKo: '오월에 날씨가 따뜻해요.', exampleEn: 'Weather is warm in May.' },
  { num: 6, shortEn: 'Jun', english: 'June', korean: '유월', durationNative: '여섯 달', durationSino: '육 개월', season: 'Summer', irregular: true, exampleKo: '유월에 비가 자주 와요.', exampleEn: 'Irregular: 육 drops ㄱ -> 유월!' },
  { num: 7, shortEn: 'Jul', english: 'July', korean: '칠월', durationNative: '일곱 달', durationSino: '칠 개월', season: 'Summer', exampleKo: '칠월에 학교 방학이 시작해요.', exampleEn: 'School break begins in July.' },
  { num: 8, shortEn: 'Aug', english: 'August', korean: '팔월', durationNative: '여덟 달', durationSino: '팔 개월', season: 'Summer', exampleKo: '팔월에 날씨가 더워요.', exampleEn: 'Weather is hot in August.' },
  { num: 9, shortEn: 'Sep', english: 'September', korean: '구월', durationNative: '아홉 달', durationSino: '구 개월', season: 'Fall', exampleKo: '구월에 날씨가 시원해요.', exampleEn: 'Weather is cool in September.' },
  { num: 10, shortEn: 'Oct', english: 'October', korean: '시월', durationNative: '열 달', durationSino: '십 개월', season: 'Fall', irregular: true, exampleKo: '시월에 단풍이 아주 예뻐요.', exampleEn: 'Irregular: 십 drops ㅂ -> 시월!' },
  { num: 11, shortEn: 'Nov', english: 'November', korean: '십일월', durationNative: '열한 달', durationSino: '십일 개월', season: 'Fall', exampleKo: '십일월에 날씨가 쌀쌀해요.', exampleEn: 'Weather is chilly in November.' },
  { num: 12, shortEn: 'Dec', english: 'December', korean: '십이월', durationNative: '열두 달', durationSino: '십이 개월', season: 'Winter', exampleKo: '십이월에 눈이 와요.', exampleEn: 'It snows in December.' },
];

export const CALENDAR_TIMELINE_TERMS: CalendarTimelineTerm[] = [
  { id: 'last_year', english: 'Last year', korean: '작년', group: 'year', hint: 'Pronounced [장년]' },
  { id: 'this_year', english: 'This year', korean: '올해', group: 'year', hint: 'Same as 금년 (올해 is everyday speech)' },
  { id: 'next_year', english: 'Next year', korean: '내년', group: 'year', hint: '내년에 한국에 가요.' },
  { id: 'year_unit', english: 'Year counter (e.g. 2026)', korean: '년', group: 'year', hint: 'Sino number + 년 (이천이십육 년)' },
  { id: 'last_month', english: 'Last month', korean: '지난달', group: 'month', hint: '지난 (past) + 달 (month)' },
  { id: 'this_month', english: 'This month', korean: '이번 달', group: 'month', hint: '이번 (this) + 달 (month)' },
  { id: 'next_month', english: 'Next month', korean: '다음 달', group: 'month', hint: '다음 (next) + 달 (month)' },
  { id: 'last_week', english: 'Last week', korean: '지난주', group: 'week', hint: '지난 (past) + 주 (week)' },
  { id: 'this_week', english: 'This week', korean: '이번 주', group: 'week', hint: '이번 주에 수업이 있어요.' },
  { id: 'next_week', english: 'Next week', korean: '다음 주', group: 'week', hint: '다음 (next) + 주 (week)' },
  { id: 'weekend', english: 'Weekend', korean: '주말', group: 'week', hint: '주 (week) + 말 (end)' },
  { id: 'day_before', english: 'Day before yesterday', korean: '그저께 / 그제', group: 'day', hint: 'Two days ago' },
  { id: 'yesterday', english: 'Yesterday', korean: '어제', group: 'day', hint: 'Never add -에 after 어제!' },
  { id: 'today', english: 'Today', korean: '오늘', group: 'day', hint: 'Never add -에 after 오늘!' },
  { id: 'tomorrow', english: 'Tomorrow', korean: '내일', group: 'day', hint: 'Never add -에 after 내일!' },
  { id: 'day_after', english: 'Day after tomorrow', korean: '모레', group: 'day', hint: 'Two days from today' },
  { id: 'what_date', english: 'What date?', korean: '며칠', group: 'day', hint: '오늘 며칠이에요? (What is today’s date?)' },
  { id: 'one_mo', english: '1 month (duration)', korean: '한 달', group: 'duration', hint: 'Native number + 달 (or 일 개월)' },
  { id: 'two_mo', english: '2 months (duration)', korean: '두 달', group: 'duration', hint: '둘 → 두 달 (or 이 개월)' },
  { id: 'three_mo', english: '3 months (duration)', korean: '세 달', group: 'duration', hint: '셋 → 세 달 (or 삼 개월)' },
  { id: 'one_day_dur', english: '1 day (duration)', korean: '하루', group: 'duration', hint: 'Native duration word for 1 day (2 days = 이틀)' },
];

export const DATE_DRILL_BANK: DateDrillSpec[] = [
  // All 7 Days of the Week
  { prompt: 'Monday', subPrompt: 'Day of the week (Moon)', correctKorean: '월요일', acceptedVariants: ['월요일'], wrongOptions: ['화요일', '목요일', '일요일'], note: '월 (Moon) + 요일 (day of the week).', speakText: '월요일' },
  { prompt: 'Tuesday', subPrompt: 'Day of the week (Fire)', correctKorean: '화요일', acceptedVariants: ['화요일'], wrongOptions: ['수요일', '금요일', '월요일'], note: '화 (Fire) + 요일.', speakText: '화요일' },
  { prompt: 'Wednesday', subPrompt: 'Day of the week (Water)', correctKorean: '수요일', acceptedVariants: ['수요일'], wrongOptions: ['화요일', '목요일', '토요일'], note: '수 (Water) + 요일.', speakText: '수요일' },
  { prompt: 'Thursday', subPrompt: 'Day of the week (Wood)', correctKorean: '목요일', acceptedVariants: ['목요일'], wrongOptions: ['금요일', '월요일', '수요일'], note: '목 (Wood) + 요일 → pronounced [모교일].', speakText: '목요일' },
  { prompt: 'Friday', subPrompt: 'Day of the week (Gold)', correctKorean: '금요일', acceptedVariants: ['금요일'], wrongOptions: ['목요일', '토요일', '일요일'], note: '금 (Gold) + 요일 → pronounced [그묘일].', speakText: '금요일' },
  { prompt: 'Saturday', subPrompt: 'Day of the week (Earth)', correctKorean: '토요일', acceptedVariants: ['토요일'], wrongOptions: ['일요일', '금요일', '수요일'], note: '토 (Earth) + 요일.', speakText: '토요일' },
  { prompt: 'Sunday', subPrompt: 'Day of the week (Sun)', correctKorean: '일요일', acceptedVariants: ['일요일'], wrongOptions: ['월요일', '토요일', '화요일'], note: '일 (Sun) + 요일 → pronounced [이료일].', speakText: '일요일' },
  // Irregular & Key Months
  { prompt: 'June (6th month)', subPrompt: 'Calendar month (careful: irregular!)', correctKorean: '유월', acceptedVariants: ['유월', '6월'], wrongOptions: ['육월', '구월', '시월'], note: '6 is 육, but June drops the final ㄱ and becomes 유월!', speakText: '유월', vocabLookupKey: '유월' },
  { prompt: 'October (10th month)', subPrompt: 'Calendar month (careful: irregular!)', correctKorean: '시월', acceptedVariants: ['시월', '10월'], wrongOptions: ['십월', '사월', '십일월'], note: '10 is 십, but October drops ㅂ and becomes 시월!', speakText: '시월', vocabLookupKey: '시월' },
  { prompt: 'January', subPrompt: 'Calendar month (1st month)', correctKorean: '일월', acceptedVariants: ['일월', '1월'], wrongOptions: ['이월', '한 달', '일요일'], note: 'Sino 1 (일) + 월.', speakText: '일월', vocabLookupKey: '일월' },
  { prompt: 'March', subPrompt: 'Calendar month (3rd month)', correctKorean: '삼월', acceptedVariants: ['삼월', '3월'], wrongOptions: ['사월', '세 달', '십삼월'], note: 'Sino 3 (삼) + 월.', speakText: '삼월', vocabLookupKey: '삼월' },
  { prompt: 'November', subPrompt: 'Calendar month (11th month)', correctKorean: '십일월', acceptedVariants: ['십일월', '11월'], wrongOptions: ['십이월', '시월', '열한 달'], note: '11 (십일) + 월.', speakText: '십일월', vocabLookupKey: '십일월' },
  { prompt: 'December', subPrompt: 'Calendar month (12th month)', correctKorean: '십이월', acceptedVariants: ['십이월', '12월'], wrongOptions: ['십일월', '이월', '열두 달'], note: '12 (십이) + 월.', speakText: '십이월', vocabLookupKey: '십이월' },
  // Number of Months (Duration)
  { prompt: '1 month (duration)', subPrompt: 'Counting how many months (Native + 달)', correctKorean: '한 달', acceptedVariants: ['한 달', '일 개월', '1개월'], wrongOptions: ['일월', '일 달', '하나 달'], note: 'Use Native shortened number + 달 (한 달), OR Sino + 개월 (일 개월)!', speakText: '한 달' },
  { prompt: '2 months (duration)', subPrompt: 'Counting how many months', correctKorean: '두 달', acceptedVariants: ['두 달', '이 개월', '2개월'], wrongOptions: ['이월', '둘 달', '이 달'], note: '둘 shortens to 두 before 달 → 두 달 (or 이 개월).', speakText: '두 달' },
  { prompt: '3 months (duration)', subPrompt: 'Counting how many months', correctKorean: '세 달', acceptedVariants: ['세 달', '삼 개월', '3개월'], wrongOptions: ['삼월', '셋 달', '삼 달'], note: '셋 shortens to 세 before 달 → 세 달 (or 삼 개월).', speakText: '세 달' },
  { prompt: '6 months (duration)', subPrompt: 'Sino counter 개월 (or 여섯 달)', correctKorean: '육 개월', acceptedVariants: ['육 개월', '여섯 달', '6개월'], wrongOptions: ['유월', '육 달', '유 개월'], note: 'Notice: month #6 drops ㄱ (유월), while 6 months keeps ㄱ (육 개월) or uses 여섯 달!', speakText: '육 개월' },
  // Years & Relative Time
  { prompt: 'Last year', subPrompt: 'Relative year', correctKorean: '작년', acceptedVariants: ['작년'], wrongOptions: ['올해', '내년', '지난해'], note: '작년 [장년] = last year.', speakText: '작년' },
  { prompt: 'This year', subPrompt: 'Relative year', correctKorean: '올해', acceptedVariants: ['올해', '금년'], wrongOptions: ['작년', '내년', '이번 년'], note: '올해 = this year (everyday Korean).', speakText: '올해' },
  { prompt: 'Next year', subPrompt: 'Relative year', correctKorean: '내년', acceptedVariants: ['내년'], wrongOptions: ['작년', '올해', '다음 년'], note: '내년 = next year.', speakText: '내년' },
  { prompt: 'This week', subPrompt: 'Relative week', correctKorean: '이번 주', acceptedVariants: ['이번 주', '이번주'], wrongOptions: ['지난주', '다음 주', '주말'], note: '이번 (this) + 주 (week).', speakText: '이번 주', vocabLookupKey: '주' },
  { prompt: 'Last week', subPrompt: 'Relative week', correctKorean: '지난주', acceptedVariants: ['지난주', '지난 주'], wrongOptions: ['이번 주', '다음 주', '작년'], note: '지난 (past) + 주 (week).', speakText: '지난주' },
  { prompt: 'Next month', subPrompt: 'Relative month', correctKorean: '다음 달', acceptedVariants: ['다음 달', '다음달'], wrongOptions: ['지난달', '이번 달', '내년'], note: '다음 (next) + 달 (month).', speakText: '다음 달' },
  // Full Dates & Questions
  { prompt: 'What date is today?', subPrompt: 'Ask the calendar date', correctKorean: '며칠', acceptedVariants: ['며칠', '오늘 며칠이에요', '몇 일'], wrongOptions: ['몇 월', '무슨 요일', '언제'], note: 'Always spelled 며칠 (never 몇 일)! E.g. 오늘 며칠이에요?', speakText: '오늘 며칠이에요?' },
  { prompt: 'May 15th (5월 15일)', subPrompt: 'Write or choose the Sino-Korean date', correctKorean: '오월 십오 일', acceptedVariants: ['오월 십오 일', '오월 십오일'], wrongOptions: ['다섯월 열다섯 일', '오월 열다섯 일', '유월 십오 일'], note: 'Dates always use Sino-Korean: 오월 (5) + 십오 (15) + 일.', speakText: '오월 십오 일' },
  { prompt: 'October 3rd (10월 3일)', subPrompt: 'Irregular month 10 + Sino day 3', correctKorean: '시월 삼 일', acceptedVariants: ['시월 삼 일', '시월 삼일'], wrongOptions: ['십월 삼 일', '시월 세 일', '십월 세 일'], note: '10월 is irregular 시월 + Sino 3 (삼 일).', speakText: '시월 삼 일' },
];

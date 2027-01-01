/** 저장 형식(YYYY-MM-DD)의 날짜 계산과 한국어 표시. */
const DAY = 86_400_000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

const pad = (value: number): string => String(value).padStart(2, '0');

function toIso(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad(month)}-${pad(day)}`;
}

/** 기기 시간대의 오늘. */
export function today(): string {
  const now = new Date();
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function parseIso(iso: string): { year: number; month: number; day: number; weekday: number } {
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month, day, weekday: new Date(Date.parse(iso)).getUTCDay() };
}

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * DAY).toISOString().slice(0, 10);
}

/** a가 b보다 며칠 뒤인지. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(a) - Date.parse(b)) / DAY);
}

/** 그 달의 날수. */
export function getDayCount(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 일요일부터 적는 달력에서 그 달의 1일 앞에 비는 칸의 수. */
export function getLeadingBlanks(year: number, month: number): number {
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
}

/** 지난 해들의 이맘때(앞뒤 7일)인지. */
export function isThisTime(iso: string, now: string): boolean {
  if (daysBetween(now, iso) <= 300) {
    return false;
  }
  const { month, day } = parseIso(iso);
  const { year } = parseIso(now);
  // 해가 바뀌는 때에는 지난해나 다음 해의 같은 날이 더 가깝다.
  return [year - 1, year, year + 1].some((near) => (
    Math.abs(daysBetween(now, toIso(near, month, Math.min(day, getDayCount(near, month))))) <= 7));
}

/** createdAt처럼 시각까지 적힌 값의 기기 시간대 날짜. */
export function toLocalDate(timestamp: string): string {
  const date = new Date(timestamp);
  return toIso(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/** 올해면 '12월 24일', 다른 해면 '2025년 12월 24일'. omitsYear면 해를 적지 않는다. */
export function formatDate(iso: string, omitsYear = false): string {
  const { year, month, day } = parseIso(iso);
  const text = `${month}월 ${day}일`;
  return omitsYear || year === new Date().getFullYear() ? text : `${year}년 ${text}`;
}

export function formatFullDate(iso: string): string {
  const { year, month, day, weekday } = parseIso(iso);
  return `${year}년 ${month}월 ${day}일 ${WEEKDAYS[weekday]}요일`;
}

/** 오늘, 어제, 3일 전, 2주 전, 5개월 전, 3년 전, 1년 3개월 전. */
export function formatAgo(iso: string): string {
  const now = today();
  const days = daysBetween(now, iso);
  if (days < 0) {
    return `${-days}일 뒤`;
  }
  if (days < 2) {
    return days === 0 ? '오늘' : '어제';
  }
  const from = parseIso(iso);
  const to = parseIso(now);
  const months = (to.year - from.year) * 12 + to.month - from.month - (to.day < from.day ? 1 : 0);
  if (months < 1) {
    return days < 14 ? `${days}일 전` : `${Math.floor(days / 7)}주 전`;
  }
  const parts = [months >= 12 && `${Math.floor(months / 12)}년`, months % 12 > 0 && `${months % 12}개월`];
  return `${parts.filter(Boolean).join(' ')} 전`;
}

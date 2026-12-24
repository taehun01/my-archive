/** 저장 형식(YYYY-MM-DD)의 날짜 계산과 한국어 표시. */
const DAY = 86_400_000;
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

const pad = (value: number): string => String(value).padStart(2, '0');

export function toIso(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad(month)}-${pad(day)}`;
}

/** 기기 시간대의 오늘. */
export function today(): string {
  const now = new Date();
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function parseIso(iso: string): { year: number; month: number; day: number; weekday: number } {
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

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 올해면 '12월 24일', 다른 해면 '2025년 12월 24일'. */
export function formatDate(iso: string): string {
  const { year, month, day } = parseIso(iso);
  const text = `${month}월 ${day}일`;
  return year === new Date().getFullYear() ? text : `${year}년 ${text}`;
}

export function formatFullDate(iso: string): string {
  const { year, month, day, weekday } = parseIso(iso);
  return `${year}년 ${month}월 ${day}일 ${WEEKDAYS[weekday]}요일`;
}

/** 오늘, 어제, 3일 전, 2주 전, 5개월 전, 3년 전. */
export function formatAgo(iso: string): string {
  const days = daysBetween(today(), iso);
  if (days < 0) {
    return `${-days}일 뒤`;
  }
  if (days < 2) {
    return days === 0 ? '오늘' : '어제';
  }
  if (days < 14) {
    return `${days}일 전`;
  }
  if (days < 60) {
    return `${Math.floor(days / 7)}주 전`;
  }
  return days < 365 ? `${Math.floor(days / 30.4)}개월 전` : `${Math.floor(days / 365.25) || 1}년 전`;
}

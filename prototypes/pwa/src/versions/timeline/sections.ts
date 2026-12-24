/** 기록을 달(또는 점수)마다 나눈다. 목록, 시간 이동 바, 달력 이동표가 같은 구역을 쓴다. */
import { addDays, parseIso, today } from '../../shared/dates';
import { sortRecords } from '../../services/recordSort';
import type { ArchiveRecord, SortOrder } from '../../types/record';

export interface Section {
  /** '2026-12', '날짜 없음'은 'none', 점수는 'score-5' */
  key: string;
  label: string;
  records: readonly ArchiveRecord[];
}

export const NO_DATE = 'none';

export function getMonthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function formatMonth(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return `${year}년 ${month}월`;
}

export function createSections(records: readonly ArchiveRecord[], order: SortOrder): Section[] {
  const sections = new Map<string, ArchiveRecord[]>();
  for (const record of sortRecords(records, order)) {
    const key = order === 'rating' ? `score-${record.rating}` : record.watchedDate ? getMonthKey(record.watchedDate) : NO_DATE;
    const group = sections.get(key);
    if (group) {
      group.push(record);
    } else {
      sections.set(key, [record]);
    }
  }
  return [...sections].map(([key, group]) => ({
    key,
    label: key === NO_DATE ? '날짜 없음' : key.startsWith('score-') ? `${key.slice(6)}점` : formatMonth(key),
    records: group,
  }));
}

/** 그 달에 기록이 없으면 그보다 앞선 가장 가까운 달을 돌려준다. */
export function findMonth(sections: readonly Section[], key: string): Section | undefined {
  return sections.find((section) => /^\d/.test(section.key) && section.key <= key);
}

/** 몇 해 전이든 오늘과 날짜가 일주일 안쪽으로 가까운 기록 하나. */
export function findYearAgo(records: readonly ArchiveRecord[]): { record: ArchiveRecord; years: number } | undefined {
  const now = today();
  const { year } = parseIso(now);
  for (let years = 1; years <= 10; years += 1) {
    const center = `${year - years}${now.slice(4)}`.replace('-02-29', '-02-28');
    const [from, to] = [addDays(center, -7), addDays(center, 7)];
    const found = records
      .filter(({ watchedDate }) => watchedDate !== null && watchedDate >= from && watchedDate <= to)
      .sort((a, b) => b.rating - a.rating)[0];
    if (found) {
      return { record: found, years };
    }
  }
  return undefined;
}

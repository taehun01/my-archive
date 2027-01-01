/** 진열장에서 별점, 상태, 본 해로 기록을 골라 보는 조건. */
import type { ArchiveRecord, RecordStatus } from '../types/record';
import { getDateMode, readPeriod } from './recordFields';

/** 이 점수부터 다음 정수 점수 앞까지. 4이면 4점과 4.5점. */
export type RatingFilter = 0 | 1 | 2 | 3 | 4 | 5 | 'unrated';
export const RATING_FILTERS: readonly RatingFilter[] = [5, 4, 3, 2, 1, 0, 'unrated'];

export interface RecordFilter {
  readonly rating?: RatingFilter;
  readonly status?: RecordStatus;
  /** YYYY */
  readonly year?: string;
}

export function isEmptyFilter({ rating, status, year }: RecordFilter): boolean {
  return rating === undefined && status === undefined && year === undefined;
}

/** 상태 없이 저장한 예전 게임은 끝냈는지 알 수 없어 어떤 상태에도 맞지 않는다. */
export function getFilterStatus(record: ArchiveRecord): RecordStatus | null {
  return !record.status && getDateMode(record.categoryId) === 'ending' ? null : readPeriod(record).status;
}

export function filterRecords(records: readonly ArchiveRecord[], { rating, status, year }: RecordFilter): readonly ArchiveRecord[] {
  return records.filter((record) => (
    (rating === undefined || (record.rating === 0 ? rating === 'unrated' : Math.floor(record.rating) === rating))
    && (status === undefined || getFilterStatus(record) === status)
    && (year === undefined || (record.watchedDate?.startsWith(year) ?? false))));
}

/** 본 해를 최근 것부터. */
export function getWatchedYears(records: readonly ArchiveRecord[]): string[] {
  return [...new Set(records.flatMap(({ watchedDate }) => (watchedDate ? [watchedDate.slice(0, 4)] : [])))].sort().reverse();
}

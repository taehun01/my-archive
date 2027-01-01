/** 진열장을 단으로 나누는 기준과 맨 위에 적는 통계. */
import { getMeanRating, pickWorks } from '../shared/works';
import type { ArchiveRecord, Rating, SortOrder } from '../types/record';
import { getMovieMinutes, getPages } from './recap';

/** 평점순이면 점수마다, 본 날짜순이면 해마다 한 단이고, 아니면 전체가 한 단이다. 날짜가 없는 기록의 해는 null. */
export type WallHeading = { readonly rating: Rating } | { readonly year: string | null } | null;

export interface WallGroup {
  readonly heading: WallHeading;
  readonly records: ArchiveRecord[];
}

/** 이미 order로 정렬한 기록을 나눈다. */
export function groupRecords(records: readonly ArchiveRecord[], order: SortOrder, splitsYears: boolean): WallGroup[] {
  const getHeading = ({ rating, watchedDate }: ArchiveRecord): WallHeading => (
    order === 'rating' ? { rating } : splitsYears && (order === 'recent' || order === 'oldest') ? { year: watchedDate?.slice(0, 4) ?? null } : null);
  const groups = new Map<string, WallGroup>();
  for (const record of records) {
    const heading = getHeading(record);
    const key = JSON.stringify(heading);
    const group = groups.get(key) ?? { heading, records: [] };
    group.records.push(record);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** [이름, 값] 목록. 값이 없는 것은 뺀다. */
export function getWallFacts(records: readonly ArchiveRecord[], now: string): [string, string][] {
  const countWorks = (items: readonly ArchiveRecord[]): string => {
    const { length } = pickWorks(items);
    return length > 0 ? `${length.toLocaleString('ko-KR')}개` : '';
  };
  const seenIn = (period: string): string => countWorks(records.filter(({ watchedDate }) => watchedDate?.startsWith(period)));
  const average = getMeanRating(records);
  const pages = getPages(records);
  // 분은 버리고 시간으로만 적는다.
  const hours = Math.floor(getMovieMinutes(records) / 60);
  return ([
    ['이번 달', seenIn(now.slice(0, 7))],
    ['올해', seenIn(now.slice(0, 4))],
    ['별 다섯 개', countWorks(records.filter(({ rating }) => rating === 5))],
    ['평균 별점', average === null ? '' : `${average.toFixed(1)}점`],
    ['다 읽은 쪽수', pages > 0 ? `${pages.toLocaleString('ko-KR')}쪽` : ''],
    ['영화를 본 시간', hours > 0 ? `${hours.toLocaleString('ko-KR')}시간` : ''],
  ] as [string, string][]).filter(([, value]) => value);
}

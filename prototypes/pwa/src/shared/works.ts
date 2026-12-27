/** 같은 작품의 기록을 하나로 묶는 기준과 대표 별점. */
import type { ArchiveRecord, Rating } from '../types/record';

/** 검색으로 고른 작품은 작품 번호로, 직접 입력한 작품은 카테고리와 제목으로 구분한다. */
export function getWorkKey({ movie, categoryId, title }: ArchiveRecord): string {
  const id = movie?.externalId ?? movie?.tmdbId;
  return id !== undefined
    ? `${movie?.mediaType ?? 'movie'}:${id}`
    : `${categoryId}:${title.toLowerCase().replace(/\s+/g, '')}`;
}

/** 작품마다 앞에 있는 기록 하나만 남긴다. */
export function pickWorks(records: readonly ArchiveRecord[]): ArchiveRecord[] {
  const works = new Map<string, ArchiveRecord>();
  for (const record of records) {
    const key = getWorkKey(record);
    if (!works.has(key)) {
      works.set(key, record);
    }
  }
  return [...works.values()];
}

/** 별점을 매긴 기록의 평균을 0.5점 단위로 맞춘다. */
export function getAverageRating(records: readonly ArchiveRecord[]): Rating {
  const rated = records.filter(({ rating }) => rating > 0);
  const sum = rated.reduce((total, { rating }) => total + rating, 0);
  return (rated.length > 0 ? Math.round((sum / rated.length) * 2) / 2 : 0) as Rating;
}

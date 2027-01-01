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

/** 별점을 매긴 기록의 평균. 매긴 것이 없으면 null. */
export function getMeanRating(records: readonly ArchiveRecord[]): number | null {
  const rated = records.filter(({ rating }) => rating > 0);
  return rated.length > 0 ? rated.reduce((total, { rating }) => total + rating, 0) / rated.length : null;
}

/** 별점을 매긴 기록의 평균을 0.5점 단위로 맞춘다. */
export function getAverageRating(records: readonly ArchiveRecord[]): Rating {
  return Math.round((getMeanRating(records) ?? 0) * 2) / 2 as Rating;
}

/** 0점은 매기지 않은 것이다. */
export function formatRating(rating: Rating): string {
  return rating === 0 ? '별점 없음' : `${rating}점`;
}

/** 목록에 적는 만든 사람 한 명. */
export function getCreator({ movie, movieMetadata }: ArchiveRecord): string | undefined {
  const { directors, authors, developers, cast } = movieMetadata ?? {};
  return [directors, authors, developers, movie?.mediaType === 'performance' ? cast : undefined].find((names) => names?.[0])?.[0];
}

/** 목록에 적는 짧은 글. 직접 적은 감상평이나 명대사, 없으면 줄거리. */
export function getExcerpt({ notes, movieMetadata }: ArchiveRecord): string | undefined {
  return [notes?.review, notes?.quote, movieMetadata?.overview].find((text) => text?.trim())?.trim().replace(/\s+/g, ' ');
}

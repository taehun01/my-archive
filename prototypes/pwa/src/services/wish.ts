/** 보고 싶은 작품은 별점과 날짜가 없는 기록의 모습으로 담는다. 기록을 시작할 때 작품 정보를 그대로 옮긴다. */
import type { MovieSearchResult } from '../types/movie';
import type { ArchiveRecord, CategoryId } from '../types/record';
import { createRecordId } from './id';
import { getMetadataFieldsFor } from './workDetails';

/** 검색에서 고른 작품이나 적은 제목으로 만든다. */
export function createWish(work: MovieSearchResult | string, categoryId: CategoryId): ArchiveRecord {
  const base = { id: createRecordId(), categoryId, rating: 0, watchedDate: null, createdAt: new Date().toISOString() } as const;
  if (typeof work === 'string') {
    return { ...base, title: work.trim() };
  }
  const { title, mediaType, tmdbId, externalId, yes24Id, releaseYear, posterUrl, metadata = {} } = work;
  return {
    ...base,
    title,
    posterUrl,
    movie: { mediaType, tmdbId, externalId, yes24Id, releaseYear, posterUrl },
    movieMetadata: Object.fromEntries(getMetadataFieldsFor(mediaType)
      .filter((field) => metadata[field] !== undefined).map((field) => [field, metadata[field]])),
  };
}

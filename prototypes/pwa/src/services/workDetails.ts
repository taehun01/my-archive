/** 작품 유형별 정보 항목과 상세 정보 요청. */
import type { MediaType, MovieDetails, MovieMetadata, MovieReference } from '../types/movie';

export const ALL_METADATA_FIELDS = [
  'genres',
  'runtime',
  'overview',
  'directors',
  'cast',
  'authors',
  'publisher',
  'translators',
  'developers',
  'publishers',
] as const;

export type MetadataFieldName = typeof ALL_METADATA_FIELDS[number];

export function getMetadataFieldsFor(mediaType?: MediaType): readonly MetadataFieldName[] {
  if (mediaType === 'book') {
    return ['authors', 'publisher', 'translators', 'overview'];
  }
  if (mediaType === 'game') {
    return ['genres', 'developers', 'publishers', 'overview'];
  }
  return ['genres', 'runtime', 'overview', 'directors', 'cast'];
}

export function getDetailEndpoint(reference: MovieReference): string | null {
  if (reference.mediaType === 'book') {
    return null;
  }
  if (reference.mediaType === 'game') {
    return reference.externalId ? '/api/games/' + encodeURIComponent(reference.externalId) : null;
  }
  if (!reference.tmdbId) {
    return null;
  }
  return (reference.mediaType === 'tv' ? '/api/tv/' : '/api/movies/') + reference.tmdbId;
}

export function getOverviewHeading(mediaType?: MediaType): string {
  if (mediaType === 'book') {
    return '책 소개';
  }
  if (mediaType === 'game') {
    return '게임 소개';
  }
  return '줄거리';
}

/** 직접 저장한 값을 우선하고, 저장하지 않은 항목만 불러온 정보로 채운다. */
export function mergeMetadata(
  saved: Partial<MovieMetadata> | undefined,
  details: Partial<MovieMetadata>,
): Partial<MovieMetadata> {
  return Object.fromEntries(
    ALL_METADATA_FIELDS.map((field) => [field, saved?.[field] === undefined ? details[field] : saved[field]]),
  );
}

const cache = new Map<string, Promise<MovieDetails>>();

export function getWorkDetails(reference: MovieReference): Promise<MovieDetails> {
  const url = getDetailEndpoint(reference);
  if (!url) {
    return Promise.reject(new Error('Details endpoint unavailable'));
  }
  const cached = cache.get(url);
  if (cached) {
    return cached;
  }
  const request = fetch(url)
    .then((response) => {
      if (!response.ok) {
        throw new Error('Movie details unavailable');
      }
      return response.json() as Promise<MovieDetails>;
    })
    .catch((error) => {
      cache.delete(url);
      throw error;
    });
  cache.set(url, request);
  return request;
}

/** 작품 유형별 정보 항목과 상세 정보 요청. */
import type { ArchiveRecord } from '../types/record';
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
  'episodes',
  'pages',
] as const;

export type MetadataFieldName = typeof ALL_METADATA_FIELDS[number];

export function getMetadataFieldsFor(mediaType?: MediaType): readonly MetadataFieldName[] {
  if (mediaType === 'book') {
    return ['authors', 'publisher', 'translators', 'pages', 'overview'];
  }
  if (mediaType === 'game') {
    return ['genres', 'developers', 'publishers', 'overview'];
  }
  if (mediaType === 'performance') {
    return ['genres', 'runtime', 'cast', 'overview'];
  }
  return ['genres', 'runtime', ...(mediaType === 'tv' ? ['episodes'] as const : []), 'overview', 'directors', 'cast'];
}

export function getDetailEndpoint(reference: MovieReference): string | null {
  if (reference.mediaType === 'book') {
    return null;
  }
  if (reference.mediaType === 'game') {
    return reference.externalId ? '/api/games/' + encodeURIComponent(reference.externalId) : null;
  }
  if (reference.mediaType === 'performance') {
    return reference.externalId ? '/api/performances/' + encodeURIComponent(reference.externalId) : null;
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
  if (mediaType === 'performance') {
    return '공연 소개';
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

/** 상세 화면에 보여 줄 [이름, 값] 목록. 값이 없는 항목도 들어 있다. */
export function getWorkFacts(metadata?: Partial<MovieMetadata>, mediaType?: MediaType): [string, string | undefined][] {
  if (mediaType === 'book') {
    return [
      ['저자', metadata?.authors?.join(', ')],
      ['출판사', metadata?.publisher],
      ['번역', metadata?.translators?.join(', ')],
      ['쪽수', metadata?.pages ? metadata.pages + '쪽' : ''],
    ];
  }
  if (mediaType === 'game') {
    return [
      ['장르', metadata?.genres?.join(', ')],
      ['개발사', metadata?.developers?.join(', ')],
      ['배급사', metadata?.publishers?.join(', ')],
    ];
  }
  if (mediaType === 'performance') {
    return [
      ['장르', metadata?.genres?.join(', ')],
      ['공연 시간', metadata?.runtime ? metadata.runtime + '분' : ''],
      ['출연진', metadata?.cast?.join(', ')],
    ];
  }
  return [
    ['장르', metadata?.genres?.join(', ')],
    [mediaType === 'tv' ? '회당 시간' : '상영시간', metadata?.runtime ? metadata.runtime + '분' : ''],
    ['회차', metadata?.episodes ? metadata.episodes + '화' : ''],
    ['감독', metadata?.directors?.join(', ')],
    ['주요 출연진', metadata?.cast?.join(', ')],
  ];
}

/** null은 사용자가 포스터를 뺀 것이고, undefined는 아직 확인하지 않은 것이다. */
export function getRecordPosterUrl(record: ArchiveRecord): string | null | undefined {
  return record.posterUrl !== undefined ? record.posterUrl : record.movie?.posterUrl;
}

/** 저장하지 않은 작품 정보가 있고 서버에서 불러올 수 있는지. 회차만 없는 예전 기록은 다시 불러오지 않는다. */
export function hasMissingDetails({ movie, movieMetadata }: ArchiveRecord): boolean {
  return movie !== undefined
    && getDetailEndpoint(movie) !== null
    && getMetadataFieldsFor(movie.mediaType).some((field) => field !== 'episodes' && movieMetadata?.[field] === undefined);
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

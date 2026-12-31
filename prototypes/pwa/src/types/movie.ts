export const TMDB_POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w154';
export const TMDB_POSTER_PATH_PATTERN = /^\/[\w-]+\.(?:jpe?g|png|webp)$/i;
export const STEAM_LIBRARY_COVER_URL = (appId: string | number): string =>
  `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900.jpg`;

export type MediaType = 'movie' | 'tv' | 'book' | 'game' | 'performance';

export interface MovieReference {
  readonly mediaType?: MediaType;
  readonly tmdbId?: number;
  readonly externalId?: string;
  /** 예스24에서 찾은 책의 상품번호. 출처와 상품 링크를 보여 줄 때 쓴다. */
  readonly yes24Id?: number;
  readonly releaseYear: string | null;
  readonly posterUrl?: string | null;
}

export interface MovieMetadata {
  readonly genres: readonly string[];
  readonly runtime: number | null;
  readonly overview: string;
  readonly directors: readonly string[];
  readonly cast: readonly string[];
  readonly authors?: readonly string[];
  readonly publisher?: string;
  readonly translators?: readonly string[];
  readonly developers?: readonly string[];
  readonly publishers?: readonly string[];
  readonly episodes?: number | null;
  readonly pages?: number | null;
}

export interface MovieSearchResult extends MovieReference {
  readonly title: string;
  readonly originalTitle: string | null;
  readonly subtitle?: string | null;
  /** 공연장. 새 기록의 장소에 미리 적는다. */
  readonly venue?: string | null;
  readonly posterUrl: string | null;
  readonly metadata?: Partial<MovieMetadata>;
}

export interface WorkSeason {
  readonly name: string;
  readonly posterUrl: string | null;
  readonly episodes: number | null;
}

export interface MovieDetails extends MovieSearchResult, MovieMetadata {
  readonly seasons?: readonly WorkSeason[];
}

const DATA_IMAGE_URL_PATTERN = /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
const MAX_DATA_IMAGE_LENGTH = 350_000;

export function isAllowedPosterUrl(url: string): boolean {
  if (
    url.startsWith(TMDB_POSTER_BASE_URL)
    && TMDB_POSTER_PATH_PATTERN.test(url.slice(TMDB_POSTER_BASE_URL.length))
  ) {
    return true;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return host === 'image.yes24.com'
      || host === 'kopis.or.kr'
      || host === 'steamstatic.com'
      || host.endsWith('.steamstatic.com');
  } catch {
    return false;
  }
}

export function isValidCustomPosterUrl(url: string): boolean {
  if (url.length <= MAX_DATA_IMAGE_LENGTH && DATA_IMAGE_URL_PATTERN.test(url)) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

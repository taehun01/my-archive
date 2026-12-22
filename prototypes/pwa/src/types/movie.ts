export const TMDB_POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w154';
export const TMDB_POSTER_PATH_PATTERN = /^\/[\w-]+\.(?:jpe?g|png|webp)$/i;

export interface MovieReference {
  readonly mediaType?: 'tv' | 'movie';
  readonly tmdbId: number;
  readonly releaseYear: string | null;
  readonly posterUrl?: string | null;
}

export interface MovieSearchResult extends MovieReference {
  readonly title: string;
  readonly originalTitle: string | null;
  readonly posterUrl: string | null;
}

export interface MovieMetadata {
  readonly genres: readonly string[];
  readonly runtime: number | null;
  readonly overview: string;
  readonly directors: readonly string[];
  readonly cast: readonly string[];
}

export interface MovieDetails extends MovieSearchResult, MovieMetadata {}

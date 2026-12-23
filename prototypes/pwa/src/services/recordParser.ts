import type { ArchiveRecord } from '../types/record';
import type { MovieMetadata, MovieReference } from '../types/movie';
import { isValidCustomPosterUrl } from '../types/movie';
import { isValidCalendarDate, isValidRating } from './validation';

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseMovieReference(value: unknown): MovieReference | undefined {
  if (!isRecordObject(value)) {
    return undefined;
  }

  const { mediaType, tmdbId, externalId, releaseYear, posterUrl } = value;
  const normalizedYear = typeof releaseYear === 'string' && /^\d{4}$/.test(releaseYear)
    ? releaseYear
    : null;
  const normalizedPoster = posterUrl === null || (typeof posterUrl === 'string' && isValidCustomPosterUrl(posterUrl))
    ? { posterUrl }
    : {};

  if (mediaType === 'book' || mediaType === 'game') {
    if (typeof externalId !== 'string' || externalId.trim().length === 0) {
      return undefined;
    }
    return {
      mediaType,
      externalId: externalId.trim(),
      releaseYear: normalizedYear,
      ...normalizedPoster,
    };
  }

  if (typeof tmdbId !== 'number' || !Number.isSafeInteger(tmdbId) || tmdbId < 1) {
    return undefined;
  }

  return {
    ...(mediaType === 'tv' ? { mediaType: 'tv' as const } : {}),
    tmdbId,
    releaseYear: normalizedYear,
    ...normalizedPoster,
  };
}

/** localStorage에서 읽은 값 하나를 검사한다. 필수값이 잘못되면 null. */
export function parseStoredRecord(item: unknown): ArchiveRecord | null {
  if (!isRecordObject(item)) {
    return null;
  }

  const { id, categoryId, title, rating, watchedDate, createdAt } = item;
  if (typeof id !== 'string' || id.trim().length === 0) {
    return null;
  }
  if (typeof categoryId !== 'string' || !categoryId.trim()) {
    return null;
  }
  if (typeof title !== 'string' || title.trim().length === 0) {
    return null;
  }
  if (!isValidRating(rating)) {
    return null;
  }

  let normalizedDate: string | null = null;
  if (typeof watchedDate === 'string' && watchedDate.trim().length > 0) {
    const trimmedDate = watchedDate.trim();
    if (!isValidCalendarDate(trimmedDate)) {
      return null;
    }
    normalizedDate = trimmedDate;
  } else if (watchedDate !== null && watchedDate !== undefined && watchedDate !== '') {
    return null;
  }

  const normalizedCreatedAt =
    typeof createdAt === 'string' && createdAt.length > 0
      ? createdAt
      : new Date(0).toISOString();

  const normalizedPosterUrl = item.posterUrl === null
    || (typeof item.posterUrl === 'string' && isValidCustomPosterUrl(item.posterUrl))
    ? item.posterUrl
    : undefined;

  return {
    id,
    categoryId,
    title: title.trim(),
    rating,
    watchedDate: normalizedDate,
    createdAt: normalizedCreatedAt,
    ...(normalizedPosterUrl !== undefined ? { posterUrl: normalizedPosterUrl } : {}),
    movie: parseMovieReference(item.movie),
    movieMetadata: parseMovieMetadata(item.movieMetadata),
  };
}

function parseNames(value: unknown): string[] | undefined {
  return Array.isArray(value) && value.every((name) => typeof name === 'string') ? value : undefined;
}

function parseMovieMetadata(value: unknown): Partial<MovieMetadata> | undefined {
  if (!isRecordObject(value)) {
    return undefined;
  }
  const {
    genres,
    runtime,
    overview,
    directors,
    cast,
    authors,
    publisher,
    translators,
    developers,
    publishers,
  } = value;
  return {
    genres: parseNames(genres),
    runtime: runtime === null || (typeof runtime === 'number' && Number.isSafeInteger(runtime) && runtime > 0)
      ? runtime
      : undefined,
    overview: typeof overview === 'string' ? overview : undefined,
    directors: parseNames(directors),
    cast: parseNames(cast),
    authors: parseNames(authors),
    publisher: typeof publisher === 'string' ? publisher : undefined,
    translators: parseNames(translators),
    developers: parseNames(developers),
    publishers: parseNames(publishers),
  };
}

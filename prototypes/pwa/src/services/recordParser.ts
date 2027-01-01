import type { ArchiveRecord, RecordNotes, RecordStatus } from '../types/record';
import type { MovieMetadata, MovieReference } from '../types/movie';
import { isValidCustomPosterUrl } from '../types/movie';
import { linkBook } from './books';
import { isValidCalendarDate, isValidRating } from './validation';

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseMovieReference(value: unknown): MovieReference | undefined {
  if (!isRecordObject(value)) {
    return undefined;
  }

  const { mediaType, tmdbId, externalId, yes24Id, releaseYear, posterUrl } = value;
  const normalizedYear = typeof releaseYear === 'string' && /^\d{4}$/.test(releaseYear)
    ? releaseYear
    : null;
  const normalizedPoster = posterUrl === null || (typeof posterUrl === 'string' && isValidCustomPosterUrl(posterUrl))
    ? { posterUrl }
    : {};

  if (mediaType === 'book' || mediaType === 'game' || mediaType === 'performance') {
    if (typeof externalId !== 'string' || externalId.trim().length === 0) {
      return undefined;
    }
    return {
      mediaType,
      externalId: externalId.trim(),
      ...(typeof yes24Id === 'number' && Number.isSafeInteger(yes24Id) && yes24Id > 0 ? { yes24Id } : {}),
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
  const movie = parseMovieReference(item.movie);
  // 예스24의 책은 제목을 저장하지 않는다.
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  if (!trimmedTitle && movie?.yes24Id === undefined) {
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

  const record: ArchiveRecord = {
    id,
    categoryId,
    title: trimmedTitle,
    rating,
    watchedDate: normalizedDate,
    createdAt: normalizedCreatedAt,
    ...parsePeriod(item),
    ...parseNotes(item.notes),
    ...(normalizedPosterUrl !== undefined ? { posterUrl: normalizedPosterUrl } : {}),
    movie,
    movieMetadata: parseMovieMetadata(item.movieMetadata),
  };
  // 책의 정보까지 저장하던 때의 기록은 제목이 있다.
  return movie?.yes24Id !== undefined && record.title ? linkBook(record, movie.yes24Id) : record;
}

const STATUSES: readonly unknown[] = ['watching', 'done', 'dropped'] satisfies RecordStatus[];

function parsePeriod({ status, startDate, endDate }: Record<string, unknown>): Pick<ArchiveRecord, 'status' | 'startDate' | 'endDate'> {
  if (!STATUSES.includes(status)) {
    return {};
  }
  const parseDate = (value: unknown): string | null => (typeof value === 'string' && isValidCalendarDate(value) ? value : null);
  return { status: status as RecordStatus, startDate: parseDate(startDate), endDate: parseDate(endDate) };
}

function parseNotes(value: unknown): Pick<ArchiveRecord, 'notes'> {
  if (!isRecordObject(value)) {
    return {};
  }
  const texts = (['season', 'watchedOn', 'place', 'seat', 'quote', 'setlist', 'review'] as const)
    .map((field) => [field, value[field]] as const)
    .filter(([, text]) => typeof text === 'string' && text.length > 0);
  const { price } = value;
  const notes: RecordNotes = {
    ...Object.fromEntries(texts),
    ...(typeof price === 'number' && Number.isSafeInteger(price) && price >= 0 ? { price } : {}),
  };
  return Object.keys(notes).length > 0 ? { notes } : {};
}

function parseCount(value: unknown): number | null | undefined {
  return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) ? value : undefined;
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
    episodes,
    pages,
  } = value;
  return {
    genres: parseNames(genres),
    runtime: parseCount(runtime),
    overview: typeof overview === 'string' ? overview : undefined,
    directors: parseNames(directors),
    cast: parseNames(cast),
    authors: parseNames(authors),
    publisher: typeof publisher === 'string' ? publisher : undefined,
    translators: parseNames(translators),
    developers: parseNames(developers),
    publishers: parseNames(publishers),
    episodes: parseCount(episodes),
    pages: parseCount(pages),
  };
}

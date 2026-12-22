import type { ArchiveRecord, CategoryId, NewRecordPayload } from '../types/record';
import type { MovieMetadata, MovieReference } from '../types/movie';
import { TMDB_POSTER_BASE_URL, TMDB_POSTER_PATH_PATTERN } from '../types/movie';
import { createUniqueRecordId } from './id';
import { isValidCalendarDate, isValidRating } from './validation';

const STORAGE_KEY = 'my-archive:records:v1';

export type StorageErrorKind = 'corrupted' | 'security' | 'unknown';

export type StorageLoadResult =
  | { ok: true; records: ArchiveRecord[] }
  | { ok: false; records: ArchiveRecord[]; error: string; errorKind: StorageErrorKind };

export type StorageSaveResult =
  | { ok: true; record: ArchiveRecord; records: ArchiveRecord[] }
  | { ok: false; error: string };

export interface RecordStore {
  loadAll(): StorageLoadResult;
  add(payload: NewRecordPayload): StorageSaveResult;
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseMovieReference(value: unknown): MovieReference | undefined {
  if (!isRecordObject(value)) {
    return undefined;
  }

  const { tmdbId, releaseYear, posterUrl } = value;
  if (typeof tmdbId !== 'number' || !Number.isSafeInteger(tmdbId) || tmdbId < 1) {
    return undefined;
  }

  const reference = {
    tmdbId,
    releaseYear: typeof releaseYear === 'string' && /^\d{4}$/.test(releaseYear)
      ? releaseYear
      : null,
  };
  if (posterUrl === null || (
    typeof posterUrl === 'string'
    && posterUrl.startsWith(TMDB_POSTER_BASE_URL)
    && TMDB_POSTER_PATH_PATTERN.test(posterUrl.slice(TMDB_POSTER_BASE_URL.length))
  )) {
    return { ...reference, posterUrl };
  }
  return reference;
}

function parseStoredRecord(item: unknown): ArchiveRecord | null {
  if (!isRecordObject(item)) {
    return null;
  }

  const { id, categoryId, title, rating, watchedDate, createdAt } = item;
  if (typeof id !== 'string' || id.trim().length === 0) {
    return null;
  }
  if (categoryId !== 'movie') {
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

  return {
    id,
    categoryId,
    title: title.trim(),
    rating,
    watchedDate: normalizedDate,
    createdAt: normalizedCreatedAt,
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
  const { genres, runtime, overview, directors, cast } = value;
  return {
    genres: parseNames(genres),
    runtime: runtime === null || (typeof runtime === 'number' && Number.isSafeInteger(runtime) && runtime > 0)
      ? runtime
      : undefined,
    overview: typeof overview === 'string' ? overview : undefined,
    directors: parseNames(directors),
    cast: parseNames(cast),
  };
}

function getErrorName(error: unknown): string {
  if (
    error instanceof Error ||
    (typeof error === 'object' && error !== null && 'name' in error)
  ) {
    return String((error as { name: unknown }).name);
  }
  return '';
}

function formatStorageError(error: unknown, action: 'read' | 'write'): string {
  const errName = getErrorName(error);

  if (
    errName === 'QuotaExceededError' ||
    errName === 'NS_ERROR_DOM_QUOTA_REACHED'
  ) {
    return '저장 공간이 부족해 기록을 저장할 수 없습니다. 브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요.';
  }

  if (errName === 'SecurityError') {
    return action === 'read'
      ? '브라우저 설정으로 인해 저장된 기록을 불러올 수 없습니다.'
      : '브라우저 설정으로 인해 이 기기에 기록을 저장할 수 없습니다.';
  }

  return action === 'read'
    ? '저장된 기록을 불러오는 중 문제가 발생했습니다.'
    : '기록을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

export class LocalStorageRecordStore implements RecordStore {
  private readonly storageKey: string;

  constructor(storageKey: string = STORAGE_KEY) {
    this.storageKey = storageKey;
  }

  loadAll(): StorageLoadResult {
    let raw: string | null;
    try {
      raw = window.localStorage.getItem(this.storageKey);
    } catch (error) {
      const errorKind: StorageErrorKind =
        getErrorName(error) === 'SecurityError' ? 'security' : 'unknown';
      return {
        ok: false,
        records: [],
        error: formatStorageError(error, 'read'),
        errorKind,
      };
    }

    if (raw === null || raw.trim().length === 0) {
      return { ok: true, records: [] };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {
        ok: false,
        records: [],
        error: '저장된 기록 데이터 형식이 손상되어 불러올 수 없습니다.',
        errorKind: 'corrupted',
      };
    }

    if (!Array.isArray(parsed)) {
      return {
        ok: false,
        records: [],
        error: '저장된 기록 데이터 형식이 올바르지 않아 불러올 수 없습니다.',
        errorKind: 'corrupted',
      };
    }

    const records: ArchiveRecord[] = [];
    let skippedCount = 0;

    for (const item of parsed) {
      const valid = parseStoredRecord(item);
      if (valid !== null) {
        records.push(valid);
      } else {
        skippedCount += 1;
      }
    }

    if (skippedCount > 0) {
      return {
        ok: false,
        records,
        error: '일부 손상된 기록이 포함되어 있어 기존 데이터를 보호하기 위해 쓰기가 제한됩니다.',
        errorKind: 'corrupted',
      };
    }

    return { ok: true, records };
  }

  add(payload: NewRecordPayload): StorageSaveResult {
    const existing = this.loadAll();
    if (!existing.ok) {
      // Never overwrite raw storage when any load error or partial corruption exists.
      const errorMessage =
        existing.errorKind === 'corrupted'
          ? '기존 저장 데이터에 손상된 항목이 있어 데이터 유실을 막기 위해 새 기록을 저장할 수 없습니다.'
          : existing.error;
      return { ok: false, error: errorMessage };
    }

    const existingIds = new Set(existing.records.map((item) => item.id));
    const record: ArchiveRecord = {
      id: createUniqueRecordId(existingIds),
      categoryId: payload.categoryId,
      title: payload.title,
      rating: payload.rating,
      watchedDate: payload.watchedDate,
      createdAt: new Date().toISOString(),
      movie: payload.movie,
      movieMetadata: payload.movieMetadata,
    };

    const nextRecords = [...existing.records, record];

    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(nextRecords));
    } catch (error) {
      return {
        ok: false,
        error: formatStorageError(error, 'write'),
      };
    }

    return { ok: true, record, records: nextRecords };
  }
}

/**
 * Returns records for a category in reverse addition order (newest added first).
 */
export function getCategoryRecordsNewestFirst(
  records: readonly ArchiveRecord[],
  categoryId: CategoryId,
): ArchiveRecord[] {
  const filtered: ArchiveRecord[] = [];
  for (let index = records.length - 1; index >= 0; index -= 1) {
    const record = records[index];
    if (record.categoryId === categoryId) {
      filtered.push(record);
    }
  }
  return filtered;
}

import type { ArchiveRecord, CategoryId, NewRecordPayload, SortOrder } from '../types/record';
import type { MovieMetadata, MovieReference } from '../types/movie';
import { TMDB_POSTER_BASE_URL, isValidCustomPosterUrl } from '../types/movie';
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

export type StorageDeleteResult =
  | { ok: true; records: ArchiveRecord[] }
  | { ok: false; error: string };

export interface RecordStore {
  loadAll(): StorageLoadResult;
  add(payload: NewRecordPayload): StorageSaveResult;
  update(id: string, payload: NewRecordPayload): StorageSaveResult;
  remove(id: string): StorageDeleteResult;
}

const SAMPLE_MOVIE_RECORDS: readonly ArchiveRecord[] = [
  {
    id: 'sample-movie-1',
    categoryId: 'movie',
    title: '범죄도시',
    rating: 3,
    watchedDate: '2026-10-05',
    createdAt: '2026-10-05T12:00:00.000Z',
    movie: {
      tmdbId: 479718,
      releaseYear: '2017',
      posterUrl: `${TMDB_POSTER_BASE_URL}/sVwbHA4nhw389PwpDzkJam4WMoB.jpg`,
    },
    movieMetadata: {
      genres: ['액션', '범죄'],
      runtime: 121,
      directors: ['강윤성'],
      cast: ['마동석', '윤계상'],
      overview: '하얼빈에서 넘어와 순식간에 도시를 장악한 신흥 범죄 조직을 일망타진하기 위해 강력반 형사들이 나선다.',
    },
  },
  {
    id: 'sample-movie-2',
    categoryId: 'movie',
    title: '센과 치히로의 행방불명',
    rating: 4,
    watchedDate: null,
    createdAt: '2026-11-10T12:00:00.000Z',
    movie: {
      tmdbId: 129,
      releaseYear: '2001',
      posterUrl: `${TMDB_POSTER_BASE_URL}/u1L4qxIu5sC2P082uMHYt7Ifvnj.jpg`,
    },
    movieMetadata: {
      genres: ['애니메이션', '판타지'],
      runtime: 125,
      directors: ['미야자키 하야오'],
      cast: ['히이라기 루미', '이리노 미유'],
      overview: '이사 가던 날 이상한 터널을 지나 신들의 세계에 발을 들인 치히로가 부모를 되찾기 위해 온천장에서 일하며 성장하는 이야기.',
    },
  },
  {
    id: 'sample-movie-3',
    categoryId: 'movie',
    title: '인터스텔라',
    rating: 5,
    watchedDate: '2026-11-22',
    createdAt: '2026-11-22T12:00:00.000Z',
    movie: {
      tmdbId: 157336,
      releaseYear: '2014',
      posterUrl: `${TMDB_POSTER_BASE_URL}/gDN2NWtHbs8ZWEBQM8Dh5OVXdb4.jpg`,
    },
    movieMetadata: {
      genres: ['SF', '모험', '드라마'],
      runtime: 169,
      directors: ['크리스토퍼 놀란'],
      cast: ['매슈 매코너헤이', '앤 해서웨이'],
      overview: '황폐해진 지구를 떠나 인류의 새로운 보금자리를 찾기 위해 웜홀 너머 우주로 떠나는 탐사대의 여정.',
    },
  },
  {
    id: 'sample-movie-4',
    categoryId: 'movie',
    title: '기생충',
    rating: 5,
    watchedDate: '2026-12-10',
    createdAt: '2026-12-10T12:00:00.000Z',
    movie: {
      tmdbId: 496243,
      releaseYear: '2019',
      posterUrl: `${TMDB_POSTER_BASE_URL}/jjHccoFjbqlfr4VGLVLT7yek0Xn.jpg`,
    },
    movieMetadata: {
      genres: ['드라마', '스릴러'],
      runtime: 132,
      directors: ['봉준호'],
      cast: ['송강호', '이선균', '조여정', '최우식', '박소담'],
      overview: '전원 백수인 기택네 가족이 고액 과외를 계기로 박 사장네 저택에 발을 들이며 벌어지는 예기치 못한 사건들.',
    },
  },
  {
    id: 'sample-movie-5',
    categoryId: 'movie',
    title: '라라랜드',
    rating: 4,
    watchedDate: '2026-12-18',
    createdAt: '2026-12-18T12:00:00.000Z',
    movie: {
      tmdbId: 313369,
      releaseYear: '2016',
      posterUrl: `${TMDB_POSTER_BASE_URL}/ad9ndytwOckyShSc0A6tx1rZRkW.jpg`,
    },
    movieMetadata: {
      genres: ['로맨스', '드라마', '음악'],
      runtime: 128,
      directors: ['데이미언 셔젤'],
      cast: ['라이언 고슬링', '엠마 스톤'],
      overview: '꿈을 좇는 재즈 피아니스트와 배우 지망생이 로스앤젤레스에서 만나 사랑과 꿈 사이에서 흔들리는 사계절의 기록.',
    },
  },
];

const SAMPLE_MOVIE_MAP = new Map(
  SAMPLE_MOVIE_RECORDS.map((sample) => [sample.id, sample]),
);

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

function parseStoredRecord(item: unknown): ArchiveRecord | null {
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

    if (raw === null) {
      const seeded = [...SAMPLE_MOVIE_RECORDS];
      try {
        window.localStorage.setItem(this.storageKey, JSON.stringify(seeded));
      } catch {
        // Return sample records in memory even if initial seeding cannot be persisted.
      }
      return { ok: true, records: seeded };
    }

    if (raw.trim().length === 0) {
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
    let upgradedSampleMovie = false;

    for (const item of parsed) {
      const valid = parseStoredRecord(item);
      if (valid !== null) {
        const sample = valid.movie === undefined ? SAMPLE_MOVIE_MAP.get(valid.id) : undefined;
        if (sample?.movie && sample.title === valid.title) {
          records.push({ ...valid, movie: sample.movie });
          upgradedSampleMovie = true;
        } else {
          records.push(valid);
        }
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

    if (upgradedSampleMovie) {
      try {
        window.localStorage.setItem(this.storageKey, JSON.stringify(records));
      } catch {
        // Keep upgraded sample records in memory even if persistence fails.
      }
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
      ...(payload.posterUrl !== undefined ? { posterUrl: payload.posterUrl } : {}),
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

  update(id: string, payload: NewRecordPayload): StorageSaveResult {
    const existing = this.loadAll();
    if (!existing.ok) {
      const errorMessage =
        existing.errorKind === 'corrupted'
          ? '기존 저장 데이터에 손상된 항목이 있어 데이터 유실을 막기 위해 기록을 수정할 수 없습니다.'
          : existing.error;
      return { ok: false, error: errorMessage };
    }

    const index = existing.records.findIndex((item) => item.id === id);
    if (index === -1) {
      return { ok: false, error: '수정할 기록을 찾을 수 없습니다.' };
    }

    const current = existing.records[index];
    const updatedRecord: ArchiveRecord = {
      id: current.id,
      categoryId: payload.categoryId,
      title: payload.title,
      rating: payload.rating,
      watchedDate: payload.watchedDate,
      createdAt: current.createdAt,
      ...(payload.posterUrl !== undefined ? { posterUrl: payload.posterUrl } : {}),
      movie: payload.movie,
      movieMetadata: payload.movieMetadata,
    };

    const nextRecords = [...existing.records];
    nextRecords[index] = updatedRecord;

    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(nextRecords));
    } catch (error) {
      return {
        ok: false,
        error: formatStorageError(error, 'write'),
      };
    }

    return { ok: true, record: updatedRecord, records: nextRecords };
  }

  remove(id: string): StorageDeleteResult {
    const existing = this.loadAll();
    if (!existing.ok) {
      const errorMessage =
        existing.errorKind === 'corrupted'
          ? '기존 저장 데이터에 손상된 항목이 있어 데이터 유실을 막기 위해 기록을 삭제할 수 없습니다.'
          : existing.error;
      return { ok: false, error: errorMessage };
    }

    const nextRecords = existing.records.filter((item) => item.id !== id);
    if (nextRecords.length === existing.records.length) {
      return { ok: false, error: '삭제할 기록을 찾을 수 없습니다.' };
    }

    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(nextRecords));
    } catch (error) {
      return {
        ok: false,
        error: formatStorageError(error, 'write'),
      };
    }

    return { ok: true, records: nextRecords };
  }
}

function compareByRecent(
  a: { record: ArchiveRecord; index: number },
  b: { record: ArchiveRecord; index: number },
): number {
  const dateA = a.record.watchedDate;
  const dateB = b.record.watchedDate;

  if (dateA !== null && dateB !== null) {
    const dateDiff = dateB.localeCompare(dateA);
    if (dateDiff !== 0) {
      return dateDiff;
    }
  } else if (dateA !== null) {
    return -1;
  } else if (dateB !== null) {
    return 1;
  }

  return b.index - a.index;
}

/**
 * Returns records for a category sorted by recent date or rating.
 */
export function getCategoryRecordsSorted(
  records: readonly ArchiveRecord[],
  categoryId: CategoryId,
  sortOrder: SortOrder,
): ArchiveRecord[] {
  const indexed: { record: ArchiveRecord; index: number }[] = [];
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    if (record.categoryId === categoryId) {
      indexed.push({ record, index });
    }
  }

  indexed.sort((a, b) => {
    if (sortOrder === 'rating') {
      const ratingDiff = b.record.rating - a.record.rating;
      if (ratingDiff !== 0) {
        return ratingDiff;
      }
    }
    return compareByRecent(a, b);
  });

  return indexed.map((entry) => entry.record);
}

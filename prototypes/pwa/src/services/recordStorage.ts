import type { ArchiveRecord, NewRecordPayload } from '../types/record';
import { createUniqueRecordId } from './id';
import { parseStoredRecord } from './recordParser';
import { SAMPLE_MOVIE_RECORDS } from './sampleRecords';

const RECORDS_KEY = 'my-archive:records:v1';
export const WISHES_KEY = 'my-archive:wishes:v1';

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

const SAMPLE_MOVIE_MAP = new Map(
  SAMPLE_MOVIE_RECORDS.map((sample) => [sample.id, sample]),
);

/** 첫 실행 때 넣은 그대로인 예시 기록인지. */
export function isUntouchedSample(record: ArchiveRecord): boolean {
  const sample = SAMPLE_MOVIE_MAP.get(record.id);
  return sample !== undefined && JSON.stringify(parseStoredRecord(sample)) === JSON.stringify(parseStoredRecord(record));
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

/** 기록이나 보고 싶은 작품의 목록 하나를 localStorage에 저장한다. */
export class RecordStore {
  private readonly storageKey: string;

  constructor(storageKey: string = RECORDS_KEY) {
    this.storageKey = storageKey;
  }

  /** 한 번도 저장한 적이 없는지. */
  get isNew(): boolean {
    try {
      return window.localStorage.getItem(this.storageKey) === null;
    } catch {
      return false;
    }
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
      return { ok: true, records: [] };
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
    return this.insert({ ...payload, id: createUniqueRecordId(existingIds), createdAt: new Date().toISOString() });
  }

  /** id까지 정해진 기록을 넣는다. 지운 기록을 되돌릴 때는 있던 자리에 넣는다. */
  insert(record: ArchiveRecord, index = Infinity): StorageSaveResult {
    const existing = this.loadAll();
    if (!existing.ok) {
      return { ok: false, error: existing.error };
    }
    const nextRecords = existing.records.filter((item) => item.id !== record.id);
    nextRecords.splice(index, 0, record);
    const error = this.write(nextRecords);
    return error ?? { ok: true, record, records: nextRecords };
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
    const updatedRecord: ArchiveRecord = { ...payload, id: current.id, createdAt: current.createdAt };

    const nextRecords = [...existing.records];
    nextRecords[index] = updatedRecord;

    const error = this.write(nextRecords);
    return error ?? { ok: true, record: updatedRecord, records: nextRecords };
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

    const error = this.write(nextRecords);
    return error ?? { ok: true, records: nextRecords };
  }

  /** 동기화한 목록으로 바꾼다. 저장하지 못하면 오류를 돌려준다. */
  replaceAll(records: readonly ArchiveRecord[]): { ok: false; error: string } | null {
    return this.write(records);
  }

  private write(records: readonly ArchiveRecord[]): { ok: false; error: string } | null {
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(records));
      return null;
    } catch (error) {
      return { ok: false, error: formatStorageError(error, 'write') };
    }
  }
}

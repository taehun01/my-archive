/** 모든 기록을 파일로 내보내고, 내보낸 파일을 이 기기와 견준다. 아이폰 앱의 Backup.swift와 같은 형식이라 두 앱이 서로의 파일을 읽는다. */
import { addDays } from '../shared/dates';
import { type Archive, CATEGORIES, RECORD_PREFIX, WISH_PREFIX } from '../shared/archive';
import type { ArchiveRecord } from '../types/record';
import { getUnlinkedIsbn, linkBook, withoutBook } from './books';
import { fillRecord } from './missingDetails';
import { parseStoredRecord } from './recordParser';
import { getDetailEndpoint, getRecordPosterUrl } from './workDetails';

const APP = 'my-archive';
/** 형식을 바꾸면 아이폰 앱과 함께 올린다. 이보다 높은 번호의 파일은 읽지 않는다. */
const VERSION = 4;
const LAST_EXPORT_KEY = 'my-archive:last-export:v1';

interface BackupItem {
  readonly key: string;
  readonly data: string;
}

/** 불러오기 전에 보여 줄, 파일과 이 기기의 차이. */
export interface RestorePlan {
  /** 파일에 든 기록의 수. */
  readonly totalCount: number;
  /** 형식이 잘못돼 읽지 못한 기록의 수. */
  readonly unreadableCount: number;
  readonly newRecords: readonly ArchiveRecord[];
  /** 이 기기에도 있지만 내용이 다른 기록. */
  readonly changedRecords: readonly ArchiveRecord[];
  /** 이 기기에서 담거나 기록하지 않은, 보고 싶은 작품. */
  readonly newWishes: readonly ArchiveRecord[];
  readonly categories: string | undefined;
}

export function createBackup(archive: Archive): string {
  const keys = [
    ...archive.allRecords.map(({ id }) => RECORD_PREFIX + id),
    ...archive.allWishes.map(({ id }) => WISH_PREFIX + id),
    CATEGORIES,
  ];
  const items = keys.map((key) => ({ key, data: archive.serialize(key) })).filter((item): item is BackupItem => item.data !== null);
  return JSON.stringify({ app: APP, version: VERSION, exportedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), items });
}

/** 읽을 수 없으면 까닭을 돌려준다. 아직 저장하지는 않는다. */
export function planRestore(archive: Archive, text: string): RestorePlan | 'not-backup' | 'newer' {
  let file: { app?: unknown; version?: unknown; items?: unknown } | null;
  try {
    file = JSON.parse(text);
  } catch {
    return 'not-backup';
  }
  if (file?.app !== APP || typeof file.version !== 'number') {
    return 'not-backup';
  }
  if (file.version > VERSION) {
    return 'newer';
  }
  if (!Array.isArray(file.items) || !file.items.every((item) => typeof item?.key === 'string' && typeof item.data === 'string')) {
    return 'not-backup';
  }
  const items = file.items as BackupItem[];
  const read = (prefix: string): (ArchiveRecord | null)[] => items.filter(({ key }) => key.startsWith(prefix)).map(({ key, data }) => {
    try {
      const record = parseStoredRecord(JSON.parse(data));
      return record && prefix + record.id === key ? withoutBook(record) : null;
    } catch {
      return null;
    }
  });
  const filed = read(RECORD_PREFIX);
  const records = filed.filter((record) => record !== null);
  const mine = new Map(archive.allRecords.map((record) => [record.id, withoutBook(record)]));
  const newRecords = records.filter(({ id }) => !mine.has(id));
  return {
    totalCount: filed.length,
    unreadableCount: filed.length - records.length,
    newRecords,
    changedRecords: records.flatMap((record) => {
      const known = mine.get(record.id);
      const next = known && matchKnown(record, known);
      return next && toComparable(next) !== toComparable(known) ? [next] : [];
    }),
    newWishes: read(WISH_PREFIX).filter((wish) => wish !== null)
      .filter((wish) => !archive.allWishes.some(({ id }) => id === wish.id) && !archive.findWishLike(wish) && !archive.hasRecordLike(wish)),
    categories: items.find(({ key }) => key === CATEGORIES)?.data,
  };
}

/** 내보낸 뒤에 앱이 채우거나 바꾼 것은 다른 내용으로 보지 않게, 파일의 기록을 이 기기의 모습으로 맞춘다. */
function matchKnown(record: ArchiveRecord, known: ArchiveRecord): ArchiveRecord {
  const { movie } = known;
  if (movie?.yes24Id !== undefined) {
    const isbn = getUnlinkedIsbn(record);
    return isbn !== null && isbn === movie.externalId ? linkBook(record, movie.yes24Id) : record;
  }
  const isSameWork = movie && record.movie && getDetailEndpoint(movie) === getDetailEndpoint(record.movie);
  return isSameWork ? fillRecord(record, known.movieMetadata, getRecordPosterUrl(known)) : record;
}

/** 항목의 순서와 비어 있는 항목은 견주지 않는다. */
function toComparable(value: unknown): string {
  return JSON.stringify(value, (_, item: unknown) => (item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).filter(([, part]) => part !== undefined && part !== null).sort(([a], [b]) => (a < b ? -1 : 1)))
    : item));
}

/** 마지막으로 내보낸 날(YYYY-MM-DD). 없으면 null. */
export function readLastExport(): string | null {
  try {
    const date = localStorage.getItem(LAST_EXPORT_KEY);
    return date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  } catch {
    return null;
  }
}

export function saveLastExport(date: string): void {
  try {
    localStorage.setItem(LAST_EXPORT_KEY, date);
  } catch {
    // 적지 못하면 다음에 한 번 더 알릴 뿐이다.
  }
}

/** 아직 파일로 내보내지 않은 새 기록의 수. 마지막으로 내보낸 지 30일이 지나고 10개가 쌓여야 알린다. 알릴 때가 아니면 0. */
export function countUnexported(records: readonly ArchiveRecord[], lastExport: string | null, now: string): number {
  if (lastExport && addDays(lastExport, 30) > now) {
    return 0;
  }
  const count = lastExport ? records.filter(({ createdAt }) => createdAt.slice(0, 10) > lastExport).length : records.length;
  return count >= 10 ? count : 0;
}

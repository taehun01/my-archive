/** 새 버전들이 쓰는 기록·카테고리 창구. 저장한 뒤 화면을 다시 그리도록 알린다. */
import { CategoryStore } from '../services/categoryStore';
import { LocalStorageRecordStore, type StorageDeleteResult, type StorageSaveResult } from '../services/recordStorage';
import type { ArchiveRecord, Category, NewRecordPayload } from '../types/record';

export class Archive {
  records: readonly ArchiveRecord[] = [];
  /** 저장된 기록을 온전히 읽지 못했을 때 보여 줄 문구. */
  warning: string | null = null;
  private readonly store = new LocalStorageRecordStore();
  readonly categories = new CategoryStore(this.store);
  private readonly listeners = new Set<() => void>();

  constructor() {
    const loaded = this.store.loadAll();
    this.records = loaded.records;
    this.warning = loaded.ok ? null : loaded.error;
  }

  /** 기록이나 카테고리가 바뀔 때마다 부른다. */
  onChange(listener: () => void): void {
    this.listeners.add(listener);
  }

  notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  find(id: string): ArchiveRecord | undefined {
    return this.records.find((record) => record.id === id);
  }

  getCategory(id: string): Category {
    return this.categories.items.find((category) => category.id === id) ?? { id, label: '기타', icon: '⭐' };
  }

  save(payload: NewRecordPayload, editing: ArchiveRecord | null): StorageSaveResult {
    if (!this.categories.canSaveRecord(payload.categoryId)) {
      return { ok: false, error: '카테고리를 찾을 수 없어요. 새로고침 후 다시 저장해 주세요.' };
    }
    const result = editing ? this.store.update(editing.id, payload) : this.store.add(payload);
    if (result.ok) {
      this.records = result.records;
      this.notify();
    }
    return result;
  }

  remove(id: string): StorageDeleteResult {
    const result = this.store.remove(id);
    if (result.ok) {
      this.records = result.records;
      this.notify();
    }
    return result;
  }

  /** 같은 작품의 기록을 최근 것부터 돌려준다. 자신도 들어 있다. */
  getSameWork(target: ArchiveRecord): ArchiveRecord[] {
    const key = getWorkKey(target);
    return this.records
      .filter((record) => getWorkKey(record) === key)
      .sort((a, b) => (b.watchedDate ?? '').localeCompare(a.watchedDate ?? ''));
  }
}

/** 검색으로 고른 작품은 작품 번호로, 직접 입력한 작품은 카테고리와 제목으로 구분한다. */
export function getWorkKey({ movie, categoryId, title }: ArchiveRecord): string {
  const id = movie?.externalId ?? movie?.tmdbId;
  return id !== undefined
    ? `${movie?.mediaType ?? 'movie'}:${id}`
    : `${categoryId}:${title.toLowerCase().replace(/\s+/g, '')}`;
}

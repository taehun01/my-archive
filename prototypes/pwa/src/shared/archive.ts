/** 화면이 쓰는 기록·카테고리 창구. 저장한 뒤 화면을 다시 그리도록 알린다. */
import { keepBook, refreshBooks, withBook, withoutBook } from '../services/books';
import { CategoryStore } from '../services/categoryStore';
import { parseStoredRecord } from '../services/recordParser';
import { isUntouchedSample, LocalStorageRecordStore, type StorageDeleteResult, type StorageSaveResult } from '../services/recordStorage';
import type { ArchiveRecord, Category, NewRecordPayload } from '../types/record';
import type { SyncItem } from '../types/sync';
import { getWorkKey } from './works';

const RECORD_PREFIX = 'record:';
const CATEGORIES = 'categories';

export class Archive {
  private current: readonly ArchiveRecord[] = [];
  private byId = new Map<string, ArchiveRecord>();
  private byWork = new Map<string, ArchiveRecord[]>();
  /** 저장된 기록을 온전히 읽지 못했을 때 보여 줄 문구. */
  warning: string | null = null;
  private readonly store = new LocalStorageRecordStore();
  readonly categories = new CategoryStore(this.store, () => this.onEdit?.(CATEGORIES));
  /** 이 기기에서 기록이나 카테고리를 고치면 동기화 항목의 이름으로 부른다. */
  onEdit: ((key: string) => void) | undefined;
  private isRefreshing = false;
  private readonly listeners = new Set<() => void>();

  constructor() {
    const loaded = this.store.loadAll();
    this.setRecords(loaded.records);
    this.warning = loaded.ok ? null : loaded.error;
  }

  get records(): readonly ArchiveRecord[] {
    return this.current;
  }

  /** 저장된 기록에 책의 정보를 채운다. 내용이 같은 기록은 앞의 객체를 그대로 둔다. 화면은 객체가 바뀐 작품만 다시 만든다. */
  private setRecords(records: readonly ArchiveRecord[]): void {
    this.current = records.map(withBook).map((record) => {
      const before = this.byId.get(record.id);
      return before && JSON.stringify(before) === JSON.stringify(record) ? before : record;
    });
    this.byId = new Map(this.current.map((record) => [record.id, record]));
    this.byWork = new Map();
    for (const record of this.current) {
      const key = getWorkKey(record);
      this.byWork.set(key, [...this.byWork.get(key) ?? [], record]);
    }
    for (const same of this.byWork.values()) {
      same.sort((a, b) => (b.watchedDate ?? '').localeCompare(a.watchedDate ?? ''));
    }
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
    return this.byId.get(id);
  }

  getCategory(id: string): Category {
    return this.categories.items.find((category) => category.id === id) ?? { id, label: '기타', icon: '⭐' };
  }

  save(payload: NewRecordPayload, editing: ArchiveRecord | null): StorageSaveResult {
    if (!this.categories.canSaveRecord(payload.categoryId)) {
      return { ok: false, error: '카테고리를 찾을 수 없어요. 새로고침 후 다시 저장해 주세요.' };
    }
    const stored = withoutBook(payload);
    const result = editing ? this.store.update(editing.id, stored) : this.store.add(stored);
    if (result.ok) {
      keepBook(stored);
      this.setRecords(result.records);
      this.notify();
      this.onEdit?.(RECORD_PREFIX + result.record.id);
    }
    return result;
  }

  remove(id: string): StorageDeleteResult {
    const result = this.store.remove(id);
    if (result.ok) {
      this.setRecords(result.records);
      this.notify();
      this.onEdit?.(RECORD_PREFIX + id);
    }
    return result;
  }

  /** 손대지 않은 예시 기록을 빼고 처음 올릴 항목을 돌려준다. 기록을 온전히 읽지 못하면 null. */
  prepareFirstUpload(): string[] | null {
    const loaded = this.store.loadAll();
    if (!loaded.ok || this.categories.isBroken) {
      return null;
    }
    const records = loaded.records.filter((record) => !isUntouchedSample(record));
    if (this.store.replaceAll(records)) {
      return null;
    }
    this.setRecords(records);
    this.notify();
    return [...(this.categories.serialize() ? [CATEGORIES] : []), ...records.map(({ id }) => RECORD_PREFIX + id)];
  }

  /** 서버에 올릴 내용. 지운 기록은 null. */
  serialize(key: string): string | null {
    if (key === CATEGORIES) {
      return this.categories.serialize();
    }
    const record = this.find(key.slice(RECORD_PREFIX.length));
    return record ? JSON.stringify(withoutBook(record)) : null;
  }

  /** 예전 책을 예스24의 책으로 바꾸고 책의 정보를 새로 받는다. 앱을 열 때, 다시 돌아올 때, 인터넷이 이어질 때 부른다. */
  async refreshBooks(): Promise<void> {
    if (this.isRefreshing || !this.store.loadAll().ok) {
      return;
    }
    this.isRefreshing = true;
    const before = this.byId;
    const { linked, hasNews } = await refreshBooks(this.current);
    this.isRefreshing = false;
    // 받는 동안 고치거나 지운 기록은 다음에 바꾼다.
    const loaded = this.store.loadAll();
    const isSame = (record: ArchiveRecord): boolean => JSON.stringify(record) === JSON.stringify(before.get(record.id));
    const same = new Set(loaded.records.filter(isSame).map(({ id }) => id));
    const changed = new Map(linked.filter(({ id }) => same.has(id)).map((record) => [record.id, record]));
    if (!loaded.ok || (changed.size === 0 && !hasNews)) {
      return;
    }
    const next = loaded.records.map((record) => changed.get(record.id) ?? record);
    if (changed.size > 0 && this.store.replaceAll(next)) {
      return;
    }
    this.setRecords(next);
    this.notify();
    for (const id of changed.keys()) {
      this.onEdit?.(RECORD_PREFIX + id);
    }
  }

  /** 다른 기기에서 고친 내용을 이 기기에 저장한다. 저장하지 못하면 false. */
  applyRemote(items: readonly SyncItem[]): boolean {
    if (items.length === 0) {
      return true;
    }
    const loaded = this.store.loadAll();
    if (!loaded.ok) {
      return false;
    }
    const records = new Map(loaded.records.map((record) => [record.id, record]));
    let hasRecordChange = false;
    let hasCategoryChange = false;
    for (const { key, data } of items) {
      if (key === CATEGORIES) {
        if (data !== null && data !== this.categories.serialize()) {
          if (this.categories.replace(data)) {
            return false;
          }
          hasCategoryChange = true;
        }
        continue;
      }
      const id = key.slice(RECORD_PREFIX.length);
      if (data === null) {
        hasRecordChange = records.delete(id) || hasRecordChange;
        continue;
      }
      const record = parseStoredRecord(JSON.parse(data));
      if (record?.id === id && JSON.stringify(record) !== JSON.stringify(records.get(id))) {
        records.set(id, record);
        hasRecordChange = true;
      }
    }
    if (hasRecordChange) {
      const next = [...records.values()];
      if (this.store.replaceAll(next)) {
        return false;
      }
      this.setRecords(next);
    }
    if (hasRecordChange || hasCategoryChange) {
      this.notify();
    }
    return true;
  }

  /** 같은 작품의 기록을 최근 것부터 돌려준다. 자신도 들어 있다. */
  getSameWork(target: ArchiveRecord): readonly ArchiveRecord[] {
    return this.byWork.get(getWorkKey(target)) ?? [target];
  }
}

/** 화면이 쓰는 기록·보고 싶은 작품·카테고리 창구. 저장한 뒤 화면을 다시 그리도록 알린다. */
import { keepBook, refreshBooks, withBook, withoutBook } from '../services/books';
import { CategoryStore } from '../services/categoryStore';
import { readHiddenCategories, writeHiddenCategories } from '../services/hiddenCategories';
import { fetchMissingDetails } from '../services/missingDetails';
import { parseStoredRecord } from '../services/recordParser';
import { isUntouchedSample, RecordStore, type StorageDeleteResult, type StorageSaveResult, WISHES_KEY } from '../services/recordStorage';
import { readSyncState } from '../services/syncState';
import type { ArchiveRecord, Category, CategoryId, NewRecordPayload } from '../types/record';
import type { SyncItem } from '../types/sync';
import { getWorkKey } from './works';

export const RECORD_PREFIX = 'record:';
export const WISH_PREFIX = 'wish:';
export const CATEGORIES = 'categories';

export class Archive {
  /** 숨긴 카테고리까지 모두. 기록을 지키는 일(동기화, 기록 파일, 책 정보)에 쓴다. */
  allRecords: readonly ArchiveRecord[] = [];
  allWishes: readonly ArchiveRecord[] = [];
  /** 화면에 보이는 기록. */
  records: readonly ArchiveRecord[] = [];
  /** 보고 싶어서 담아 둔 작품. 나중에 담은 것부터. 이미 기록한 작품은 넣지 않는다. */
  wishes: readonly ArchiveRecord[] = [];
  private byId = new Map<string, ArchiveRecord>();
  private byWork = new Map<string, ArchiveRecord[]>();
  /** 저장된 기록을 온전히 읽지 못했을 때 보여 줄 문구. */
  warning: string | null = null;
  private readonly store = new RecordStore();
  private readonly wishStore = new RecordStore(WISHES_KEY);
  private hidden = readHiddenCategories();
  readonly categories = new CategoryStore(this.store, () => this.onEdit?.([CATEGORIES]));
  /** 이 기기에서 기록이나 카테고리를 고치면 동기화 항목의 이름으로 부른다. */
  onEdit: ((keys: readonly string[]) => void) | undefined;
  private isRefreshing = false;
  private readonly listeners = new Set<() => void>();

  constructor() {
    const loaded = this.store.loadAll();
    const wishes = this.wishStore.loadAll();
    this.setRecords(loaded.records, wishes.records);
    this.warning = loaded.ok ? wishes.ok ? null : wishes.error : loaded.error;
  }

  /** 저장된 기록에 책의 정보를 채운다. 내용이 같은 기록은 앞의 객체를 그대로 둔다. 화면은 객체가 바뀐 작품만 다시 만든다. */
  private setRecords(records: readonly ArchiveRecord[] = this.allRecords, wishes: readonly ArchiveRecord[] = this.allWishes): void {
    const before = new Map([...this.allRecords, ...this.allWishes].map((record) => [record.id, record]));
    const complete = (record: ArchiveRecord): ArchiveRecord => {
      const next = withBook(record);
      const known = before.get(record.id);
      return known && JSON.stringify(known) === JSON.stringify(next) ? known : next;
    };
    this.allRecords = records.map(complete);
    this.allWishes = wishes.map(complete);
    this.byWork = new Map();
    for (const record of this.allRecords) {
      const key = getWorkKey(record);
      this.byWork.set(key, [...this.byWork.get(key) ?? [], record]);
    }
    for (const same of this.byWork.values()) {
      same.sort((a, b) => (b.watchedDate ?? '').localeCompare(a.watchedDate ?? ''));
    }
    this.show();
  }

  /** 숨긴 카테고리를 뺀다. */
  private show(): void {
    const isVisible = ({ categoryId }: ArchiveRecord): boolean => !this.isHidden(categoryId);
    this.records = this.allRecords.filter(isVisible);
    this.byId = new Map(this.records.map((record) => [record.id, record]));
    // 파일이나 다른 기기에서 받은 기록과 겹칠 수 있다.
    this.wishes = this.allWishes.filter((wish) => isVisible(wish) && !this.byWork.has(getWorkKey(wish)))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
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

  /** 숨기지 않은 카테고리. */
  get shownCategories(): readonly Category[] {
    return this.categories.items.filter(({ id }) => !this.isHidden(id));
  }

  /** 목록이 바뀌어 남는 카테고리가 없으면 모두 보여 준다. */
  isHidden(id: CategoryId): boolean {
    return (this.hidden?.includes(id) ?? false) && this.categories.items.some((item) => !this.hidden!.includes(item.id));
  }

  /** 앱을 처음 열어 보여 줄 카테고리를 아직 고르지 않았는지. 이미 쓰던 서재에는 묻지 않는다. */
  get needsCategoryChoice(): boolean {
    return this.hidden === null && this.store.isNew && this.allWishes.length === 0 && !readSyncState();
  }

  /** 저장하지 못하면 false. 기록을 꽂을 칸이 하나는 있어야 하므로 모두 숨기지는 못한다. */
  hideCategories(ids: readonly CategoryId[]): boolean {
    if (this.categories.items.every(({ id }) => ids.includes(id)) || !writeHiddenCategories(ids)) {
      return false;
    }
    this.hidden = [...ids];
    this.show();
    this.notify();
    return true;
  }

  setShown(id: CategoryId, isShown: boolean): boolean {
    const others = (this.hidden ?? []).filter((item) => item !== id);
    return this.hideCategories(isShown ? others : [...others, id]);
  }

  /** 빈 서재에 쓰던 기록을 가져왔을 때 부른다. 처음에 고르지 않은 카테고리의 기록도 바로 보이게 한다. */
  showFilledCategories(): void {
    const filled = new Set([...this.allRecords, ...this.allWishes].map(({ categoryId }) => categoryId));
    if (this.hidden?.some((id) => filled.has(id))) {
      this.hideCategories(this.hidden.filter((id) => !filled.has(id)));
    }
  }

  get isEmpty(): boolean {
    return this.allRecords.length === 0 && this.allWishes.length === 0;
  }

  /** 기록한 작품은 보고 싶은 작품에서 뺀다. wish는 이 기록을 시작한 보고 싶은 작품으로, 카테고리를 바꿔 다른 작품으로 묶여도 뺀다. */
  save(payload: NewRecordPayload, editing: ArchiveRecord | null, wish?: ArchiveRecord): StorageSaveResult {
    if (!this.categories.canSaveRecord(payload.categoryId)) {
      return { ok: false, error: '카테고리를 찾을 수 없어요. 새로고침 후 다시 저장해 주세요.' };
    }
    const stored = withoutBook(payload);
    const result = editing ? this.store.update(editing.id, stored) : this.store.add(stored);
    if (result.ok) {
      keepBook(stored);
      const key = getWorkKey(result.record);
      const done = this.allWishes.filter((item) => item.id === wish?.id || getWorkKey(item) === key);
      for (const { id } of done) {
        this.wishStore.remove(id);
      }
      this.finishEdit([RECORD_PREFIX + result.record.id, ...done.map(({ id }) => WISH_PREFIX + id)]);
    }
    return result;
  }

  remove(id: string): StorageDeleteResult {
    const result = this.store.remove(id);
    if (result.ok) {
      this.finishEdit([RECORD_PREFIX + id]);
    }
    return result;
  }

  /** 지운 기록을 있던 자리에 되돌린다. */
  restore(record: ArchiveRecord, index: number): StorageSaveResult {
    const result = this.store.insert(withoutBook(record), index);
    if (result.ok) {
      this.finishEdit([RECORD_PREFIX + record.id]);
    }
    return result;
  }

  /** 담아 둔 같은 작품. */
  findWishLike(record: ArchiveRecord): ArchiveRecord | undefined {
    const key = getWorkKey(record);
    return this.allWishes.find((wish) => getWorkKey(wish) === key);
  }

  /** 같은 작품의 기록이 이미 있는지. */
  hasRecordLike(record: ArchiveRecord): boolean {
    return this.byWork.has(getWorkKey(record));
  }

  /** 이미 담았거나 기록한 작품이면 그대로 둔다. 저장하지 못하면 오류 문구를 돌려준다. */
  addWish(wish: ArchiveRecord): string | undefined {
    if (this.findWishLike(wish) || this.hasRecordLike(wish)) {
      return undefined;
    }
    const stored = withoutBook(wish);
    const result = this.wishStore.insert(stored);
    if (!result.ok) {
      return result.error;
    }
    keepBook(stored);
    this.finishEdit([WISH_PREFIX + wish.id]);
    return undefined;
  }

  removeWish(id: string): string | undefined {
    const result = this.wishStore.remove(id);
    if (!result.ok) {
      return result.error;
    }
    this.finishEdit([WISH_PREFIX + id]);
    return undefined;
  }

  /** 저장한 것을 다시 읽어 화면과 동기화에 알린다. */
  private finishEdit(keys: readonly string[]): void {
    this.setRecords(this.store.loadAll().records, this.wishStore.loadAll().records);
    this.notify();
    this.onEdit?.(keys);
  }

  /** 기록 파일의 내용을 넣는다. id가 같으면 바꾼다. 저장하지 못하면 아무것도 바꾸지 않고 오류 문구를 돌려준다. */
  importItems(records: readonly ArchiveRecord[], wishes: readonly ArchiveRecord[], categories: string | undefined): string | undefined {
    const error = (categories && this.categories.merge(categories)) || this.putAll(records, wishes);
    if (!error) {
      this.finishEdit([...records.map(({ id }) => RECORD_PREFIX + id), ...wishes.map(({ id }) => WISH_PREFIX + id)]);
    }
    return error || undefined;
  }

  private putAll(records: readonly ArchiveRecord[], wishes: readonly ArchiveRecord[], goneKeys: readonly string[] = []): string | undefined {
    const merge = (store: RecordStore, prefix: string, items: readonly ArchiveRecord[]): { before: ArchiveRecord[]; error?: string } => {
      const loaded = store.loadAll();
      if (!loaded.ok) {
        return { before: [], error: loaded.error };
      }
      const next = new Map([...loaded.records, ...items].map((record) => [record.id, record]));
      const isChanged = goneKeys.filter((key) => key.startsWith(prefix) && next.delete(key.slice(prefix.length))).length > 0 || items.length > 0;
      return { before: loaded.records, error: isChanged ? store.replaceAll([...next.values()])?.error : undefined };
    };
    const saved = merge(this.store, RECORD_PREFIX, records);
    if (saved.error) {
      return saved.error;
    }
    const { error } = merge(this.wishStore, WISH_PREFIX, wishes);
    if (error) {
      this.store.replaceAll(saved.before);
    }
    return error;
  }

  /** 손대지 않은 예시 기록을 빼고 처음 올릴 항목을 돌려준다. 기록을 온전히 읽지 못하면 null. */
  prepareFirstUpload(): string[] | null {
    const loaded = this.store.loadAll();
    const wishes = this.wishStore.loadAll();
    if (!loaded.ok || !wishes.ok || this.categories.isBroken) {
      return null;
    }
    const records = loaded.records.filter((record) => !isUntouchedSample(record));
    if (this.store.replaceAll(records)) {
      return null;
    }
    this.setRecords(records);
    this.notify();
    return [
      ...(this.categories.serialize() ? [CATEGORIES] : []),
      ...records.map(({ id }) => RECORD_PREFIX + id),
      ...wishes.records.map(({ id }) => WISH_PREFIX + id),
    ];
  }

  /** 서버에 올리거나 파일에 담을 내용. 지운 기록은 null. */
  serialize(key: string): string | null {
    if (key === CATEGORIES) {
      return this.categories.serialize();
    }
    const record = key.startsWith(WISH_PREFIX)
      ? this.allWishes.find(({ id }) => id === key.slice(WISH_PREFIX.length))
      : this.allRecords.find(({ id }) => id === key.slice(RECORD_PREFIX.length));
    return record ? JSON.stringify(withoutBook(record)) : null;
  }

  /** 예전 책을 예스24의 책으로 바꾸고, 책의 정보와 빠진 작품 정보를 받는다. 앱을 열 때, 다시 돌아올 때, 인터넷이 이어질 때 부른다. */
  async refreshWorks(): Promise<void> {
    if (this.isRefreshing || !this.store.loadAll().ok || !this.wishStore.loadAll().ok) {
      return;
    }
    this.isRefreshing = true;
    const read = (): ArchiveRecord[] => [...this.store.loadAll().records, ...this.wishStore.loadAll().records];
    const before = read();
    const { linked, hasNews } = await refreshBooks(before);
    this.replaceUnedited(before, linked, hasNews, true);
    for (;;) {
      const records = read();
      const filled = await fetchMissingDetails(records);
      if (filled.length === 0) {
        break;
      }
      // 사용자가 고친 것이 아니므로 올리지 않는다. 다른 기기에서 고친 내용을 덮지 않는다.
      this.replaceUnedited(records, filled, false, false);
    }
    this.isRefreshing = false;
  }

  /** 받는 동안 고치거나 지운 기록은 그대로 두고 다음에 바꾼다. */
  private replaceUnedited(before: readonly ArchiveRecord[], changed: readonly ArchiveRecord[], hasNews: boolean, isUploaded: boolean): void {
    const known = new Map(before.map((record) => [record.id, JSON.stringify(record)]));
    const pick = (store: RecordStore): ArchiveRecord[] => {
      const same = new Set(store.loadAll().records.filter((record) => known.get(record.id) === JSON.stringify(record)).map(({ id }) => id));
      return changed.filter(({ id }) => same.has(id));
    };
    const [records, wishes] = [pick(this.store), pick(this.wishStore)];
    const hasChange = records.length + wishes.length > 0;
    if ((!hasChange && !hasNews) || (hasChange && this.putAll(records, wishes))) {
      return;
    }
    this.setRecords(this.store.loadAll().records, this.wishStore.loadAll().records);
    this.notify();
    if (isUploaded && hasChange) {
      this.onEdit?.([...records.map(({ id }) => RECORD_PREFIX + id), ...wishes.map(({ id }) => WISH_PREFIX + id)]);
    }
  }

  /** 다른 기기에서 고친 내용을 이 기기에 저장한다. 저장하지 못하면 false. */
  applyRemote(items: readonly SyncItem[]): boolean {
    const changed: Record<typeof RECORD_PREFIX | typeof WISH_PREFIX, ArchiveRecord[]> = { [RECORD_PREFIX]: [], [WISH_PREFIX]: [] };
    const gone: string[] = [];
    let hasCategoryChange = false;
    for (const { key, data } of items) {
      if (key === CATEGORIES) {
        if (data !== null && data !== this.categories.serialize()) {
          if (this.categories.replace(data)) {
            return false;
          }
          hasCategoryChange = true;
        }
      } else if (data === null) {
        gone.push(key);
      } else {
        const prefix = key.startsWith(WISH_PREFIX) ? WISH_PREFIX : RECORD_PREFIX;
        const record = parseStoredRecord(JSON.parse(data));
        if (record && prefix + record.id === key) {
          changed[prefix].push(record);
        }
      }
    }
    if (items.length > 0 && this.putAll(changed[RECORD_PREFIX], changed[WISH_PREFIX], gone)) {
      return false;
    }
    if (hasCategoryChange || gone.length + changed[RECORD_PREFIX].length + changed[WISH_PREFIX].length > 0) {
      this.setRecords(this.store.loadAll().records, this.wishStore.loadAll().records);
      this.notify();
    }
    return true;
  }

  /** 같은 작품의 기록을 최근 것부터 돌려준다. 자신도 들어 있다. 숨긴 카테고리의 기록은 뺀다. */
  getSameWork(target: ArchiveRecord): readonly ArchiveRecord[] {
    const same = (this.byWork.get(getWorkKey(target)) ?? []).filter(({ id }) => this.byId.has(id));
    return same.length > 0 ? same : [target];
  }
}

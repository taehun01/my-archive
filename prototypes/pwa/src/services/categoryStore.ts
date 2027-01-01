/** 카테고리 목록을 읽고 저장한다. 이름 중복, 삭제 조건, 다른 창에서 바꾼 목록도 여기서 검사한다. */
import type { Category } from '../types/record';
import { CATEGORIES_KEY, defaultCategories, readCategories } from './categoryData';
import type { RecordStore } from './recordStorage';

/** 저장하지 못하면 표시할 오류 문구를, 저장하면 undefined를 돌려준다. */
type SaveError = string | undefined;

export class CategoryStore {
  items: readonly Category[] = defaultCategories;
  /** 저장된 목록이 손상돼 기본 목록만 보여 주는 상태. 이때는 편집을 막는다. */
  readonly isBroken: boolean = false;
  private snapshot: string | null = null;
  private readonly records: RecordStore;
  private readonly onEdit: () => void;

  constructor(records: RecordStore, onEdit: () => void) {
    this.records = records;
    this.onEdit = onEdit;
    try {
      this.snapshot = localStorage.getItem(CATEGORIES_KEY);
      this.items = readCategories(this.snapshot);
    } catch {
      this.isBroken = true;
    }
  }

  canSaveRecord(id: string): boolean {
    if (!id.startsWith('custom-')) return true;
    try {
      return readCategories(localStorage.getItem(CATEGORIES_KEY)).some((item) => item.id === id);
    } catch {
      return false;
    }
  }

  hasRecords(id: string): boolean {
    return this.records.loadAll().records.some((record) => record.categoryId === id);
  }

  /** id가 같은 카테고리가 있으면 고치고 없으면 끝에 추가한다. */
  save(category: Category): SaveError {
    const { id, label } = category;
    if (!label) {
      return '이름을 입력해 주세요.';
    }
    if (this.items.some((item) => item.id !== id && item.label.toLowerCase() === label.toLowerCase())) {
      return '이미 사용 중인 이름이에요.';
    }
    const exists = this.items.some((item) => item.id === id);
    return this.persist(exists
      ? this.items.map((item) => (item.id === id ? category : item))
      : [...this.items, category]);
  }

  remove({ id }: Category): SaveError {
    const { ok, records } = this.records.loadAll();
    if (!id.startsWith('custom-') || !ok || records.some((record) => record.categoryId === id)) {
      return '기록이 없는 사용자 카테고리만 삭제할 수 있어요.';
    }
    return this.persist(this.items.filter((item) => item.id !== id));
  }

  /** 같은 카테고리들의 새 순서로 저장한다. */
  reorder(next: readonly Category[]): SaveError {
    return next.every((item, index) => item === this.items[index]) ? undefined : this.persist(next);
  }

  /** 이 기기의 목록에 없는 카테고리만 뒤에 붙인다. 목록을 고친 적이 없으면 순서까지 그대로 따른다. */
  merge(raw: string): SaveError {
    let others: readonly Category[];
    try {
      others = readCategories(raw);
    } catch {
      return undefined;
    }
    const added = others.filter(({ id }) => !this.items.some((item) => item.id === id));
    return this.snapshot === null ? this.persist(others) : added.length > 0 ? this.persist([...this.items, ...added]) : undefined;
  }

  /** 저장된 목록 그대로. 기본 목록을 고친 적이 없으면 null. */
  serialize(): string | null {
    return this.snapshot;
  }

  /** 다른 기기에서 고친 목록으로 바꾼다. */
  replace(raw: string): SaveError {
    try {
      const items = readCategories(raw);
      localStorage.setItem(CATEGORIES_KEY, raw);
      this.snapshot = raw;
      this.items = items;
    } catch {
      return '카테고리를 저장하지 못했어요.';
    }
    return undefined;
  }

  private persist(next: readonly Category[]): SaveError {
    try {
      if (localStorage.getItem(CATEGORIES_KEY) !== this.snapshot) {
        return '다른 창에서 목록이 변경됐어요. 새로고침해 주세요.';
      }
      const raw = JSON.stringify(next);
      localStorage.setItem(CATEGORIES_KEY, raw);
      this.snapshot = raw;
      this.items = next;
      this.onEdit();
    } catch {
      return '카테고리를 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.';
    }
    return undefined;
  }
}

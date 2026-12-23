/** 화면들을 연결하고, 기록 저장·삭제 뒤 어느 화면으로 갈지 정한다. */
import type { ArchiveRecord, CategoryId, NewRecordPayload } from '../types/record';
import type { RecordStore } from '../services/recordStorage';
import { Categories } from './categories';
import { requireElement, setError, showView } from './dom';
import { RecordForm } from './form/recordForm';
import { RecordDetail } from './recordDetail';
import { RecordList } from './recordList';

export class App {
  private readonly store: RecordStore;
  private readonly categories: Categories;
  private readonly list = new RecordList((openRecord) => this.detail.open(openRecord));
  private readonly detail = new RecordDetail({
    onBack: (closed) => {
      showView('list');
      if (closed) {
        window.scrollTo(0, closed.scrollY);
        closed.button?.focus({ preventScroll: true });
      }
    },
    onEdit: (record) => this.form.openEdit(record),
    onDelete: (record) => this.remove(record),
  });
  private readonly form = new RecordForm({
    onCancel: (wasEditing) => showView(wasEditing && this.detail.openRecord ? 'detail' : 'list'),
    onSave: (payload, editing) => this.save(payload, editing),
  });
  private categoryId: CategoryId = 'movie';

  constructor(store: RecordStore) {
    this.store = store;
    this.categories = new Categories(store, (id) => {
      this.categoryId = id;
      this.form.setCategory(id);
      this.load();
      showView('list');
    });
    requireElement('back-to-home-btn').addEventListener('click', () => showView('home'));
    requireElement('open-add-form-btn').addEventListener('click', () => this.form.openNew());
    requireElement('empty-add-btn').addEventListener('click', () => this.form.openNew());
  }

  init(): void {
    this.load();
    showView('home');
  }

  private load(): void {
    const result = this.store.loadAll();
    this.render(result.records, result.ok ? null : result.error);
  }

  private render(records: ArchiveRecord[], storageWarning: string | null = null): void {
    this.categories.render(records);
    setError(requireElement('home-storage-warning'), storageWarning);
    setError(requireElement('list-storage-warning'), storageWarning);
    this.list.render(records, this.categoryId);
  }

  private save(payload: NewRecordPayload, editing: ArchiveRecord | null): string | null {
    if (!this.categories.canSaveRecord(payload.categoryId)) {
      return '카테고리를 찾을 수 없어요. 새로고침 후 목록을 확인해 주세요.';
    }
    const saved = editing !== null
      ? this.store.update(editing.id, payload)
      : this.store.add(payload);
    if (!saved.ok) {
      return saved.error;
    }

    this.render(saved.records);
    this.form.reset();
    if (editing !== null) {
      this.detail.open({
        record: saved.record,
        button: null,
        poster: null,
        title: null,
        scrollY: this.detail.openRecord?.scrollY ?? 0,
      });
    } else {
      showView('list');
    }
    return null;
  }

  private remove(record: ArchiveRecord): string | null {
    const result = this.store.remove(record.id);
    if (!result.ok) {
      return result.error;
    }
    this.render(result.records);
    showView('list');
    return null;
  }
}

/** 화면들을 연결하고, 기록 저장·삭제 뒤 어느 화면으로 갈지 정한다. */
import type { ArchiveRecord, CategoryId, NewRecordPayload } from '../../../types/record';
import type { RecordStore } from '../../../services/recordStorage';
import { Categories } from './categories';
import { requireElement, setError } from './dom';
import { RecordForm } from './form/recordForm';
import { applyMesh } from './meshGradient';
import { showView } from './navigation';
import { RecordDetail } from './recordDetail';
import { RecordList } from './recordList';

export class App {
  private readonly store: RecordStore;
  private readonly categories: Categories;
  private readonly list = new RecordList((openRecord) => this.detail.open(openRecord));
  private readonly detail = new RecordDetail({
    onBack: (closed) => {
      void showView('list', closed?.scrollY)
        .then(() => closed?.button?.focus({ preventScroll: true }));
    },
    onEdit: (record, source) => this.form.openEdit(record, source),
    onDelete: (record) => this.remove(record),
  });
  private readonly form = new RecordForm({
    onSave: (payload, editing) => this.save(payload, editing),
  });
  private categoryId: CategoryId = 'movie';

  constructor(store: RecordStore) {
    this.store = store;
    this.categories = new Categories(store, (id) => {
      this.categoryId = id;
      this.form.setCategory(id);
      this.load();
      for (const view of ['movie-list-view', 'record-detail-view']) {
        applyMesh(requireElement(view), this.categories.getColors(id));
      }
      void showView('list');
    });
    requireElement('back-to-home-btn').addEventListener('click', () => void showView('home'));
    for (const id of ['open-add-form-btn', 'empty-add-btn']) {
      const button = requireElement(id);
      button.addEventListener('click', () => this.form.openNew(button));
    }
  }

  init(): void {
    this.load();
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
    if (editing !== null) {
      this.detail.open({
        record: saved.record,
        button: null,
        poster: null,
        title: null,
        scrollY: this.detail.openRecord?.scrollY ?? 0,
      });
    }
    return null;
  }

  private remove(record: ArchiveRecord): string | null {
    const result = this.store.remove(record.id);
    if (!result.ok) {
      return result.error;
    }
    this.render(result.records);
    void showView('list');
    return null;
  }
}

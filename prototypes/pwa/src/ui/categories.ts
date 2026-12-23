import Sortable from 'sortablejs';
import { addCategoryIcon } from './themes';
import type { ArchiveRecord, Category } from '../types/record';
import type { RecordStore } from '../services/recordStorage';
import { createRecordId } from '../services/id';

const defaults: Category[] = [
  { id: 'movie', label: '영화', icon: '🎬' },
  { id: 'drama', label: '드라마', icon: '📺' },
  { id: 'animation', label: '애니메이션', icon: '🎨' },
  { id: 'book', label: '책', icon: '📚' },
  { id: 'game', label: '게임', icon: '🎮' },
  { id: 'program', label: 'TV 프로그램', icon: '📡' },
];
const icons = [...defaults.map(item => item.icon), '🎵', '🎭', '🏆', '📷', '✈️', '⭐'];
const key = 'my-archive:categories:v1';
export const catalogs = new Map([
  ['movie', 'movies'],
  ['drama', 'tv'],
  ['animation', 'animation'],
  ['program', 'tv'],
  ['book', 'books'],
  ['game', 'games'],
]);

function readCategories(raw: string | null): Category[] {
  if (raw === null) return defaults;
  const items: unknown = JSON.parse(raw);
  if (!Array.isArray(items) || !items.every(item => item && typeof item.id === 'string'
    && (defaults.some(d => d.id === item.id) || item.id.startsWith('custom-'))
    && typeof item.label === 'string' && item.label.trim() && icons.includes(item.icon))
    || new Set(items.map(item => item.id)).size !== items.length
    || defaults.some(d => !items.some(item => item.id === d.id))) {
    throw new Error('Invalid category data');
  }
  return items;
}

export class Categories {
  private items = defaults;
  private snapshot: string | null = null;
  private managing = false;
  private editing?: Category;
  private readonly dialog = document.querySelector<HTMLDialogElement>('#category-dialog')!;
  private readonly name = document.querySelector<HTMLInputElement>('#category-name')!;
  private readonly error = document.querySelector<HTMLElement>('#category-error')!;
  private readonly remove = document.querySelector<HTMLButtonElement>('#remove-category')!;
  private readonly list = document.querySelector<HTMLUListElement>('#categories')!;
  private readonly warning = document.querySelector<HTMLElement>('#category-warning')!;
  private readonly store: RecordStore;
  private readonly open: (id: string) => void;

  constructor(store: RecordStore, open: (id: string) => void) {
    this.store = store;
    this.open = open;
    const manage = document.querySelector<HTMLButtonElement>('#manage-categories')!;
    const add = document.querySelector<HTMLButtonElement>('#add-category')!;
    try {
      this.snapshot = localStorage.getItem(key);
      this.items = readCategories(this.snapshot);
      this.enableReordering();
    } catch {
      manage.disabled = add.disabled = true;
      this.warning.textContent = '카테고리를 불러오지 못해 기본 목록만 표시합니다.';
      this.warning.hidden = false;
    }
    manage.onclick = () => {
      this.managing = !this.managing;
      manage.textContent = this.managing ? '완료' : '편집';
      manage.setAttribute('aria-pressed', String(this.managing));
      this.render(store.loadAll().records);
    };
    add.onclick = () => this.edit();
    document.querySelector<HTMLButtonElement>('#cancel-category')!.onclick = () => this.dialog.close();
    this.remove.onclick = () => {
      if (this.editing && confirm('‘' + this.editing.label + '’ 카테고리를 삭제할까요?')) this.save(true);
    };
    document.querySelector<HTMLFormElement>('#category-form')!.onsubmit = event => {
      event.preventDefault();
      this.save(false);
    };
  }

  private enableReordering(): void {
    // Releasing a long press without moving can still generate a click.
    let held = false;
    this.list.addEventListener('pointerdown', () => { held = false; });
    this.list.addEventListener('click', event => {
      if (held && event.detail > 0) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);

    new Sortable(this.list, {
      delay: 400,
      touchStartThreshold: 8,
      forceFallback: true,
      fallbackOnBody: true,
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160,
      onChoose: () => { held = true; },
      onEnd: ({ oldIndex, newIndex }) => {
        if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) return;
        const next = [...this.items];
        next.splice(newIndex, 0, ...next.splice(oldIndex, 1));
        const error = this.persist(next);
        if (error) {
          this.render(this.store.loadAll().records);
          this.warning.textContent = error;
          this.warning.hidden = false;
        }
      },
    });
  }

  canSaveRecord(id: string): boolean {
    if (!id.startsWith('custom-')) return true;
    try {
      return readCategories(localStorage.getItem(key)).some(item => item.id === id);
    } catch {
      return false;
    }
  }

  render(records: readonly ArchiveRecord[]): void {
    this.list.replaceChildren();
    document.querySelector('#archive-summary')!.textContent =
      `카테고리 ${this.items.length}개  ·  기록 ${records.length.toLocaleString('ko-KR')}건`;
    const counts = new Map<string, number>();
    for (const record of records) counts.set(record.categoryId, (counts.get(record.categoryId) ?? 0) + 1);
    for (const item of this.items) {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.className = 'category-card';
      button.innerHTML = '<span class="category-icon" aria-hidden="true"></span>'
        + '<span class="category-text"><span class="category-name"></span><span class="category-count"></span></span>'
        + '<span class="category-chevron"></span>';
      addCategoryIcon(button.querySelector('.category-icon')!, item.icon);
      button.querySelector('.category-name')!.textContent = item.label;
      button.querySelector('.category-count')!.textContent = '기록 ' + (counts.get(item.id) ?? 0) + '건';
      button.querySelector('.category-chevron')!.textContent = this.managing ? '편집' : '›';
      button.querySelector('.category-chevron')!.classList.toggle('editing', this.managing);
      button.onclick = () => {
        if (this.managing) return this.edit(item);
        document.querySelector('#movie-list-heading')!.textContent = item.label;
        this.open(item.id);
      };
      row.append(button);
      this.list.append(row);
    }
  }

  private edit(item?: Category): void {
    this.editing = item;
    this.error.textContent = '';
    this.name.value = item?.label ?? '';
    document.querySelector('#category-heading')!.textContent = item ? '카테고리 편집' : '카테고리 추가';
    const picker = document.querySelector('#category-icons')!;
    picker.replaceChildren();
    for (const icon of icons) {
      const label = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'icon';
      radio.value = icon;
      radio.setAttribute('aria-label', icon);
      radio.checked = icon === (item?.icon ?? '⭐');
      const span = document.createElement('span');
      addCategoryIcon(span, icon);
      label.append(radio, span);
      picker.append(label);
    }
    const custom = item?.id.startsWith('custom-');
    this.remove.hidden = !custom;
    this.remove.disabled = !!custom && this.store.loadAll().records.some(r => r.categoryId === item?.id);
    document.querySelector('#category-hint')!.textContent = this.remove.disabled
      ? '기록이 있는 카테고리는 삭제할 수 없어요.'
      : item && catalogs.has(item.id)
        ? '이름을 바꿔도 기존 작품 검색 방식은 유지돼요.'
        : '작품 제목을 직접 입력해 기록할 수 있어요.';
    this.dialog.showModal();
    this.name.focus();
  }

  private save(remove: boolean): void {
    const label = this.name.value.trim();
    const id = this.editing?.id ?? 'custom-' + createRecordId();
    const icon = this.dialog.querySelector<HTMLInputElement>('input:checked')!.value;
    const data = this.store.loadAll();
    if (!remove && (!label || this.items.some(c => c.id !== id && c.label.toLowerCase() === label.toLowerCase()))) {
      this.error.textContent = label ? '이미 사용 중인 이름이에요.' : '이름을 입력해 주세요.';
      return;
    }
    if (remove && (!id.startsWith('custom-') || !data.ok || data.records.some(r => r.categoryId === id))) {
      this.error.textContent = '기록이 없는 사용자 카테고리만 삭제할 수 있어요.';
      return;
    }
    const next = remove ? this.items.filter(c => c.id !== id)
      : this.editing ? this.items.map(c => c.id === id ? { id, label, icon } : c)
      : [...this.items, { id, label, icon }];
    const error = this.persist(next);
    if (error) {
      this.error.textContent = error;
      return;
    }
    this.dialog.close();
    this.render(data.records);
  }

  private persist(next: Category[]): string | undefined {
    try {
      if (localStorage.getItem(key) !== this.snapshot) {
        return '다른 창에서 목록이 변경됐어요. 새로고침해 주세요.';
      }
      const raw = JSON.stringify(next);
      localStorage.setItem(key, raw);
      this.snapshot = raw;
      this.items = next;
    } catch {
      return '카테고리를 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.';
    }
    this.warning.hidden = true;
  }
}

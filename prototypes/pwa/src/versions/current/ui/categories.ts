/** 홈의 카테고리: 목록, 순서 변경, 편집 모드. */
import Sortable from 'sortablejs';
import { CategoryEditor } from './categoryEditor';
import { addCategoryIcon, createUiIcon, setIconColor } from './icons';
import type { ArchiveRecord } from '../../../types/record';
import type { RecordStore } from '../../../services/recordStorage';
import { type ColorPair, getCategoryColors, getIconColor } from '../../../services/backgroundData';
import { CategoryStore } from '../../../services/categoryStore';

export class Categories {
  private managing = false;
  private readonly editor = new CategoryEditor({
    hasRecords: (id) => this.categories.hasRecords(id),
    onSave: (category) => this.applyChange(this.categories.save(category)),
    onRemove: (category) => this.applyChange(this.categories.remove(category)),
    onSaved: () => this.render(this.store.loadAll().records),
  });
  private readonly list = document.querySelector<HTMLUListElement>('#categories')!;
  private readonly warning = document.querySelector<HTMLElement>('#category-warning')!;
  private readonly store: RecordStore;
  private readonly categories: CategoryStore;
  private readonly open: (id: string) => void;

  constructor(store: RecordStore, open: (id: string) => void) {
    this.store = store;
    this.categories = new CategoryStore(store);
    this.open = open;
    const manage = document.querySelector<HTMLButtonElement>('#manage-categories')!;
    const add = document.querySelector<HTMLButtonElement>('#add-category')!;
    if (!this.categories.isBroken) {
      this.enableReordering();
    } else {
      manage.disabled = add.disabled = true;
      this.warning.textContent = '카테고리를 불러오지 못해 기본 목록만 표시합니다.';
      this.warning.hidden = false;
    }
    const menuButton = document.querySelector<HTMLButtonElement>('#home-menu-btn')!;
    const finish = document.querySelector<HTMLButtonElement>('#finish-managing')!;
    const setManaging = (managing: boolean): void => {
      this.managing = managing;
      menuButton.hidden = managing;
      finish.hidden = !managing;
      this.render(store.loadAll().records);
      (managing ? finish : menuButton).focus();
    };
    manage.onclick = () => setManaging(true);
    finish.onclick = () => setManaging(false);
    add.onclick = () => this.editor.open(menuButton);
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
        const error = this.applyChange(this.categories.move(oldIndex, newIndex));
        if (error) {
          this.render(this.store.loadAll().records);
          this.warning.textContent = error;
          this.warning.hidden = false;
        }
      },
    });
  }

  getColors(id: string): ColorPair {
    return getCategoryColors(this.categories.items.find((item) => item.id === id) ?? { icon: '⭐' });
  }

  canSaveRecord(id: string): boolean {
    return this.categories.canSaveRecord(id);
  }

  render(records: readonly ArchiveRecord[]): void {
    this.list.replaceChildren();
    document.querySelector('#archive-summary')!.textContent =
      `카테고리 ${this.categories.items.length}개  ·  기록 ${records.length.toLocaleString('ko-KR')}건`;
    const counts = new Map<string, number>();
    for (const record of records) counts.set(record.categoryId, (counts.get(record.categoryId) ?? 0) + 1);
    for (const item of this.categories.items) {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.className = 'glass glass-card category-card';
      button.innerHTML = '<span class="category-icon" aria-hidden="true"></span>'
        + '<span class="category-text"><span class="category-name"></span><span class="category-count"></span></span>'
        + '<span class="category-chevron"></span>';
      addCategoryIcon(button.querySelector('.category-icon')!, item.icon);
      setIconColor(button, getIconColor(item.icon, item.color));
      button.querySelector('.category-name')!.textContent = item.label;
      button.querySelector('.category-count')!.textContent = '기록 ' + (counts.get(item.id) ?? 0) + '건';
      button.querySelector('.category-chevron')!.append(createUiIcon(this.managing ? 'edit' : 'forward'));
      if (this.managing) button.setAttribute('aria-label', item.label + ' 편집');
      button.onclick = () => {
        if (this.managing) return this.editor.open(button, item);
        for (const id of ['#movie-list-heading', '#movie-list-bar-title']) document.querySelector(id)!.textContent = item.label;
        this.open(item.id);
      };
      row.append(button);
      this.list.append(row);
    }
  }

  /** 저장했으면 앞서 띄운 경고를 지운다. */
  private applyChange(error: string | undefined): string | undefined {
    if (!error) this.warning.hidden = true;
    return error;
  }
}

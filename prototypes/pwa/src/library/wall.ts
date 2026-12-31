/** 진열장: 한 카테고리나 전체의 기록을 포스터로 하나씩 펼쳐 보고, 찾고, 정렬한다. */
import type { Archive } from '../shared/archive';
import { formatDate } from '../shared/dates';
import { h } from '../shared/dom';
import { icon } from '../shared/icons';
import { createBookCredit } from '../shared/ui/bookCredit';
import { createStars } from '../shared/ui/stars';
import { pickWorks } from '../shared/works';
import { sortRecords } from '../services/recordSort';
import { type ArchiveRecord, type CategoryId, type Rating, RATINGS, type SortOrder } from '../types/record';
import { createLibraryPoster } from './cover';
import { readPrefs, savePrefs } from './prefs';
import { getStatusNote } from './recordEntries';

interface WallHandlers {
  onBack(): void;
  onOpen(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement): void;
  onCategory(categoryId: CategoryId | 'all'): void;
  onAdd(categoryId?: CategoryId): void;
}

export class Wall {
  readonly element = h('main', { class: 'lib-wall' });
  private readonly archive: Archive;
  private readonly handlers: WallHandlers;
  private readonly prefs = readPrefs();
  private readonly title = h('h1', {});
  private readonly count = h('span', { class: 'lib-wall-count', role: 'status' });
  private readonly tabs = h('div', { class: 'lib-tabs', role: 'group', 'aria-label': '카테고리' });
  private readonly grid = h('div', { class: 'lib-wall-grid' });
  private readonly credit = createBookCredit();
  private readonly search = h('input', {
    type: 'search', class: 'lib-search-input', placeholder: '서재에서 찾기', 'aria-label': '내 기록에서 찾기',
    enterkeyhint: 'search', autocomplete: 'off', oninput: () => this.renderGrid(),
    onkeydown: (event: KeyboardEvent) => { if (event.key === 'Enter') this.search.blur(); },
  });
  private readonly clearBtn = h('button', {
    class: 'lib-search-clear', 'aria-label': '검색어 지우기', hidden: true,
    onclick: () => { this.search.value = ''; this.renderGrid(); this.search.focus(); },
  }, icon('close'));
  private readonly sortBtns = (['recent', 'rating'] as const).map((order) => [order, h('button', {
    onclick: () => this.setSort(order),
  }, order === 'recent' ? '최근순' : '평점순')] as const);
  private readonly sizeBtn = h('button', { class: 'round-btn', onclick: () => this.toggleSize() }, icon('grid'));
  private categoryId: CategoryId | 'all' = 'all';
  /** 기록이 바뀌어 다시 그려야 하는지. */
  private isStale = true;
  /** 만들어 둔 작품 칸. 찾거나 정렬할 때 포스터를 다시 만들지 않는다. */
  private readonly items = new Map<ArchiveRecord, HTMLElement>();
  private itemsKey = '';
  private shown: readonly ArchiveRecord[] = [];

  constructor(archive: Archive, handlers: WallHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    this.element.append(
      h('header', { class: 'lib-bar' },
        h('button', { class: 'round-btn', 'aria-label': '뒤로', onclick: () => handlers.onBack() }, icon('back')),
        h('div', { class: 'lib-bar-title' }, this.title, this.count),
        this.sizeBtn),
      h('div', { class: 'lib-wall-tools' },
        h('label', { class: 'lib-search' }, icon('search'), this.search, this.clearBtn),
        h('div', { class: 'lib-segment', role: 'group', 'aria-label': '정렬' }, ...this.sortBtns.map(([, button]) => button)),
        this.tabs),
      this.grid, this.credit);
    archive.onChange(() => {
      this.isStale = true;
      for (const record of this.items.keys()) {
        if (archive.find(record.id) !== record) {
          this.items.delete(record);
        }
      }
    });
  }

  show(categoryId: CategoryId | 'all'): void {
    // 상세 화면에서 돌아올 때는 그려 둔 포스터를 그대로 쓴다.
    if (categoryId === this.categoryId && !this.isStale) {
      return;
    }
    if (categoryId !== this.categoryId) {
      this.search.value = '';
    }
    this.categoryId = categoryId;
    this.render();
    this.tabs.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  focusSearch(): void {
    this.search.focus();
  }

  render(): void {
    this.isStale = false;
    const { categories } = this.archive;
    this.title.textContent = this.categoryId === 'all' ? '모든 작품' : this.archive.getCategory(this.categoryId).label;
    this.tabs.replaceChildren(...[{ id: 'all', label: '전체' }, ...categories.items].map(({ id, label }) => h('button', {
      class: 'lib-tab', 'aria-pressed': id === this.categoryId, onclick: () => this.handlers.onCategory(id),
    }, label)));
    for (const [order, button] of this.sortBtns) {
      button.setAttribute('aria-pressed', String(order === this.prefs.sort));
    }
    this.sizeBtn.setAttribute('aria-label', this.prefs.isLarge ? '작게 보기' : '크게 보기');
    this.renderGrid();
  }

  findPoster(id: string): HTMLElement | null {
    return this.grid.querySelector<HTMLElement>(`.poster[data-id="${CSS.escape(id)}"]`);
  }

  private setSort(order: SortOrder): void {
    this.prefs.sort = order;
    savePrefs({ sort: order });
    this.render();
  }

  private toggleSize(): void {
    this.prefs.isLarge = !this.prefs.isLarge;
    savePrefs({ isLarge: this.prefs.isLarge });
    this.render();
  }

  private renderGrid(): void {
    const query = this.search.value.trim().toLowerCase().replace(/\s+/g, '');
    this.clearBtn.hidden = !query;
    const { sort, isLarge } = this.prefs;
    const inCategory = this.archive.records.filter(({ categoryId }) => this.categoryId === 'all' || categoryId === this.categoryId);
    const records = sortRecords(inCategory.filter(({ title, notes }) => (title + (notes?.season ?? '')).toLowerCase().replace(/\s+/g, '').includes(query)), sort);
    this.shown = records;
    this.credit.hidden = !records.some(({ movie }) => movie?.yes24Id !== undefined);
    const key = JSON.stringify([isLarge, sort, this.archive.categories.items]);
    if (key !== this.itemsKey) {
      this.itemsKey = key;
      this.items.clear();
    }
    const workCount = pickWorks(records).length;
    this.count.textContent = workCount === records.length ? String(records.length) : `작품 ${workCount} · 기록 ${records.length}`;
    this.element.classList.toggle('is-large', isLarge);
    if (records.length === 0) {
      const isEmpty = inCategory.length === 0;
      this.grid.replaceChildren(h('div', { class: 'lib-wall-empty' },
        h('p', {}, isEmpty ? '아직 비어 있는 칸이에요' : `‘${this.search.value.trim()}’ 작품은 서재에 없어요`),
        h('button', { class: 'btn btn-quiet', onclick: () => this.handlers.onAdd(this.categoryId === 'all' ? undefined : this.categoryId) },
          icon('plus'), '작품 꽂기')));
      return;
    }
    // 평점순은 점수마다 묶어 한 단으로 보여 준다.
    const groups: [Rating | null, ArchiveRecord[]][] = sort === 'recent' ? [[null, records]]
      : RATINGS.map((rating) => [rating, records.filter((record) => record.rating === rating)]);
    this.grid.replaceChildren(...groups.filter(([, items]) => items.length > 0).map(([rating, items]) => h('section', { class: 'lib-wall-group' },
      rating !== null && h('h2', { class: 'lib-wall-score' }, createStars(rating), h('span', {}, `${items.length}개`)),
      h('ul', {}, ...items.map((record) => this.getItem(record))))));
  }

  private getItem(record: ArchiveRecord): HTMLElement {
    const item = this.items.get(record) ?? this.createItem(record);
    this.items.set(record, item);
    return item;
  }

  private createItem(record: ArchiveRecord): HTMLElement {
    const { isLarge, sort } = this.prefs;
    const { title, rating, watchedDate, notes } = record;
    const poster = createLibraryPoster(this.archive, record, isLarge ? 180 : 120);
    poster.dataset.id = record.id;
    return h('li', {}, h('button', {
      class: 'lib-wall-item', 'aria-label': [title, notes?.season, `${rating}점`].filter(Boolean).join(', '), onclick: () => this.handlers.onOpen(record, this.shown, poster),
    }, poster,
    isLarge && h('span', { class: 'lib-wall-name' }, title),
    notes?.season && h('span', { class: 'lib-wall-season' }, notes.season),
    isLarge && watchedDate && h('span', { class: 'lib-wall-date' }, [getStatusNote(record), formatDate(watchedDate)].filter(Boolean).join(' · ')),
    sort === 'recent' && createStars(rating)));
  }
}

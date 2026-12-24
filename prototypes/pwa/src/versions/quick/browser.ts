/** 전체 기록: 찾기, 카테고리, 최근순·평점순. 아이폰에서는 따로 여는 화면이고 넓은 화면에서는 오른쪽에 늘 있다. */
import type { Archive } from '../../shared/archive';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import { createStars } from '../../shared/ui/stars';
import { sortRecords } from '../../services/recordSort';
import type { ArchiveRecord, CategoryId, SortOrder } from '../../types/record';
import { createThumb } from './thumb';

interface BrowserHandlers {
  onBack(): void;
  onOpen(record: ArchiveRecord): void;
  onAgain(record: ArchiveRecord): void;
}

const normalize = (text: string): string => text.toLowerCase().replace(/\s+/g, '');

export class Browser {
  readonly element = h('section', { class: 'qk-all', 'aria-label': '전체 기록' });
  private readonly archive: Archive;
  private readonly handlers: BrowserHandlers;
  private readonly count = h('span', { class: 'qk-all-count', role: 'status' });
  private readonly list = h('div', { class: 'qk-all-list' });
  private readonly chips = h('div', { class: 'qk-chips', role: 'group', 'aria-label': '카테고리' });
  private readonly input = h('input', {
    type: 'search', placeholder: '내 기록에서 찾기', 'aria-label': '내 기록에서 찾기', autocomplete: 'off', enterkeyhint: 'search',
    oninput: () => this.renderList(), onkeydown: (event: KeyboardEvent) => { if (event.key === 'Enter') this.input.blur(); },
  });
  private readonly sortBtn = h('button', { class: 'qk-sort', onclick: () => this.toggleSort() });
  private categoryId: CategoryId | undefined;
  private order: SortOrder = 'recent';

  constructor(archive: Archive, handlers: BrowserHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    this.element.append(
      h('header', { class: 'qk-all-head' },
        h('button', { class: 'round-btn qk-all-back', 'aria-label': '뒤로', onclick: () => handlers.onBack() }, icon('back')),
        h('h2', {}, '전체 기록 ', this.count)),
      this.list,
      h('div', { class: 'qk-all-tools' }, this.chips,
        h('div', { class: 'qk-all-find' }, h('label', { class: 'qk-find' }, icon('search'), this.input), this.sortBtn)));
  }

  render(): void {
    this.sortBtn.replaceChildren(icon('sort'), this.order === 'recent' ? '최근순' : '평점순');
    this.sortBtn.setAttribute('aria-label', this.order === 'recent' ? '최근순, 평점순으로 바꾸기' : '평점순, 최근순으로 바꾸기');
    const { scrollLeft } = this.chips;
    this.chips.replaceChildren(...[{ id: undefined, label: '전체' }, ...this.archive.categories.items].map(({ id, label }) => h('button', {
      class: 'qk-chip', 'aria-pressed': id === this.categoryId,
      onclick: () => {
        this.categoryId = id;
        this.render();
        this.list.scrollTop = 0;
      },
    }, label)));
    this.chips.scrollLeft = scrollLeft;
    this.renderList();
  }

  private toggleSort(): void {
    this.order = this.order === 'recent' ? 'rating' : 'recent';
    this.render();
    this.list.scrollTop = 0;
  }

  private renderList(): void {
    const query = normalize(this.input.value);
    const records = sortRecords(this.archive.records.filter(({ categoryId, title }) => (
      (this.categoryId === undefined || categoryId === this.categoryId) && normalize(title).includes(query))), this.order);
    this.count.textContent = records.length.toLocaleString('ko-KR');
    this.list.replaceChildren(records.length > 0
      ? h('ul', {}, ...records.map((record) => this.createRow(record)))
      : h('p', { class: 'qk-all-empty' }, this.archive.records.length > 0 ? '맞는 기록이 없어요' : '저장한 기록이 여기에 모여요'));
  }

  private createRow(record: ArchiveRecord): HTMLElement {
    return h('li', { class: 'qk-row', 'data-id': record.id },
      h('button', { class: 'qk-row-main', onclick: () => this.handlers.onOpen(record) },
        createThumb(this.archive, record, 44),
        h('span', { class: 'qk-row-text' },
          h('span', { class: 'qk-row-title' }, record.title),
          h('span', { class: 'qk-row-meta' }, createStars(record.rating),
            h('span', { class: 'qk-row-kind' }, this.archive.getCategory(record.categoryId).label),
            h('span', { class: 'qk-row-date' }, record.watchedDate?.replaceAll('-', '.') ?? '날짜 없음')))),
      h('button', { class: 'round-btn', 'aria-label': `${record.title} 한 번 더 기록`, onclick: () => this.handlers.onAgain(record) }, icon('again')));
  }
}

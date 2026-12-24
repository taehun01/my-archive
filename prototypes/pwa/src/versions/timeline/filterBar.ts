/** 위에 붙어 다니는 거르기 줄: 찾기, 날짜순·평점순, 카테고리. */
import type { Archive } from '../../shared/archive';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import type { ArchiveRecord, CategoryId, SortOrder } from '../../types/record';

const normalize = (text: string): string => text.toLowerCase().replace(/\s+/g, '');

export class FilterBar {
  readonly element = h('div', { class: 'tl-filter' });
  categoryId: CategoryId | undefined;
  order: SortOrder = 'recent';
  private readonly archive: Archive;
  private readonly onChange: () => void;
  private readonly chips = h('div', { class: 'tl-chips', role: 'group', 'aria-label': '카테고리' });
  private readonly orderBtn = h('button', { class: 'tl-order', onclick: () => this.toggleOrder() });
  private readonly input = h('input', {
    type: 'search', placeholder: '작품 제목으로 찾기', 'aria-label': '내 기록에서 찾기', autocomplete: 'off', enterkeyhint: 'search',
    oninput: () => this.onChange(),
    onkeydown: (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        this.input.blur();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        this.closeSearch();
      }
    },
  });
  private readonly searchBtn = h('button', { class: 'round-btn', 'aria-label': '기록 찾기', onclick: () => this.openSearch() }, icon('search'));
  private readonly search = h('div', { class: 'tl-search', hidden: true }, icon('search'), this.input,
    h('button', { class: 'text-btn', onclick: () => this.closeSearch() }, '취소'));

  constructor(archive: Archive, onChange: () => void) {
    this.archive = archive;
    this.onChange = onChange;
    this.element.append(this.searchBtn, this.orderBtn, this.chips, this.search);
  }

  get isActive(): boolean {
    return this.categoryId !== undefined || this.order === 'rating' || this.input.value.trim() !== '';
  }

  get isStuck(): boolean {
    return this.element.getBoundingClientRect().top <= 1;
  }

  matches({ categoryId, title }: ArchiveRecord): boolean {
    return (this.categoryId === undefined || categoryId === this.categoryId)
      && normalize(title).includes(normalize(this.input.value));
  }

  reset(): void {
    this.categoryId = undefined;
    this.input.value = '';
    this.search.hidden = true;
    this.element.classList.remove('is-searching');
    this.onChange();
  }

  render(): void {
    this.orderBtn.replaceChildren(icon('sort'), this.order === 'recent' ? '날짜순' : '평점순');
    this.orderBtn.setAttribute('aria-label', this.order === 'recent' ? '날짜순으로 보는 중, 평점순으로 바꾸기' : '평점순으로 보는 중, 날짜순으로 바꾸기');
    const scrollLeft = this.chips.scrollLeft;
    this.chips.replaceChildren(...[{ id: undefined, label: '전체' }, ...this.archive.categories.items].map(({ id, label }) => h('button', {
      class: 'tl-chip', 'aria-pressed': id === this.categoryId,
      onclick: () => {
        this.categoryId = id;
        this.onChange();
      },
    }, label)));
    this.chips.scrollLeft = scrollLeft;
  }

  private toggleOrder(): void {
    this.order = this.order === 'recent' ? 'rating' : 'recent';
    this.onChange();
  }

  private openSearch(): void {
    this.search.hidden = false;
    this.element.classList.add('is-searching');
    this.input.focus();
  }

  private closeSearch(): void {
    const hadQuery = this.input.value !== '';
    this.input.value = '';
    this.search.hidden = true;
    this.element.classList.remove('is-searching');
    this.searchBtn.focus({ preventScroll: true });
    if (hadQuery) {
      this.onChange();
    }
  }
}

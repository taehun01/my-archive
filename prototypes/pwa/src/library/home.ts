/** 서재 홈: 큰 포스터를 넘겨 보고, 보는 중인 작품, 카테고리마다 한 칸씩 이어진 선반, 보고 싶은 작품을 지나 리캡에 닿는다. 이 칸들의 순서는 설정에서 바꾼다. 시즌이나 다시 본 기록은 작품 하나로 묶는다. */
import type { Archive } from '../shared/archive';
import { h } from '../shared/dom';
import { categoryIcon, icon } from '../shared/icons';
import { formatRating, getAverageRating, pickWorks } from '../shared/works';
import { getHomeSections, type HomeExtra } from '../services/homeOrder';
import type { RecapPeriod } from '../services/recap';
import { getCategoryRecordsSorted } from '../services/recordSort';
import type { ArchiveRecord, Category, CategoryId } from '../types/record';
import { createLibraryPoster } from './cover';
import { Hero } from './hero';
import { attachPosterMenu, type OpenDraft } from './posterMenu';
import { readPrefs } from './prefs';
import { RecapCards } from './recapCards';
import { Watching } from './watching';
import { WishShelf } from './wishShelf';

const SHELF_COUNT = 16;

interface HomeHandlers {
  onOpen(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement | null): void;
  onWall(categoryId: CategoryId | 'all'): void;
  onAdd(categoryId?: CategoryId): void;
  onDraft: OpenDraft;
  onWishes(): void;
  onWish(wish: ArchiveRecord): void;
  onAddWish(): void;
  onRecap(period: RecapPeriod): void;
  onImport(): void;
}

interface Shelf {
  readonly element: HTMLElement;
  readonly row: HTMLElement;
  readonly count: HTMLElement;
  records?: readonly ArchiveRecord[];
  books: Map<ArchiveRecord, HTMLElement>;
}

export class Home {
  readonly element = h('main', { class: 'lib-home' });
  readonly hero: Hero;
  private readonly archive: Archive;
  private readonly handlers: HomeHandlers;
  private readonly summary = h('p', { class: 'lib-home-summary' });
  private readonly notice = h('p', { class: 'notice', role: 'alert', hidden: true });
  private readonly sections = h('div', { class: 'lib-shelves' });
  private readonly watching: Watching;
  private readonly wishes: WishShelf;
  private readonly recap: RecapCards;
  private categoriesKey = '';
  private readonly shelfCache = new Map<CategoryId, Shelf>();
  /** 마지막으로 누른 포스터. 같은 작품이 위와 선반에 모두 있어도 누른 자리로 돌아간다. */
  private opened: HTMLElement | null = null;

  constructor(archive: Archive, handlers: HomeHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    const onOpen: HomeHandlers['onOpen'] = (record, context, source) => this.open(record, context, source);
    this.hero = new Hero(archive, { onOpen, onDraft: handlers.onDraft, onAdd: () => handlers.onAdd(), onImport: handlers.onImport });
    this.watching = new Watching(archive, { onOpen, onDraft: handlers.onDraft });
    this.wishes = new WishShelf(archive, { onOpenAll: handlers.onWishes, onOpen: handlers.onWish, onDraft: handlers.onDraft, onAdd: handlers.onAddWish });
    this.recap = new RecapCards(archive, handlers.onRecap);
    this.element.append(this.hero.glow.element,
      h('header', { class: 'lib-home-intro' }, h('h1', {}, '내 서재'), this.summary),
      this.notice, this.hero.element, this.sections);
  }

  render(): void {
    const { records, warning, categories } = this.archive;
    this.summary.textContent = records.length > 0
      ? `작품 ${pickWorks(records).length.toLocaleString('ko-KR')}개를 꽂아 두었어요`
      : '아직 비어 있는 서재예요';
    this.notice.hidden = !warning;
    this.notice.textContent = warning;
    // 카테고리의 색과 이름은 표지에도 쓰이므로 바뀌면 모두 다시 만든다.
    const categoriesKey = JSON.stringify(categories.items);
    const isFresh = categoriesKey !== this.categoriesKey;
    this.categoriesKey = categoriesKey;
    if (isFresh) {
      this.shelfCache.clear();
    }
    this.hero.render(isFresh);
    this.watching.render('all');
    this.wishes.render();
    this.recap.render();
    const extras: Record<HomeExtra, HTMLElement> = { watching: this.watching.element, wishes: this.wishes.element, recap: this.recap.element };
    const sections = getHomeSections(categories.items, readPrefs().homeOrder)
      .filter((section) => typeof section === 'string' || !this.archive.isHidden(section.id))
      .map((section) => (typeof section === 'string' ? extras[section] : this.getShelf(section)));
    if (!isSameList(sections, [...this.sections.children])) {
      this.sections.replaceChildren(...sections);
    }
  }

  /** 상세 화면에서 돌아올 때 이어질 포스터를 찾는다. */
  findPoster(id: string): HTMLElement | null {
    if (this.opened?.isConnected && this.opened.dataset.id === id) {
      return this.opened;
    }
    return this.sections.querySelector<HTMLElement>(`.poster[data-id="${CSS.escape(id)}"]`);
  }

  private open(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement | null): void {
    this.opened = source;
    this.handlers.onOpen(record, context, source);
  }

  /** 선반과 그대로인 작품은 다시 만들지 않아 밀어 둔 자리가 남는다. */
  private getShelf(category: Category): HTMLElement {
    const records = pickWorks(getCategoryRecordsSorted(this.archive.records, category.id, 'recent'));
    const shelf = this.shelfCache.get(category.id) ?? this.createShelf(category);
    this.shelfCache.set(category.id, shelf);
    for (const [record, book] of shelf.books) {
      this.labelBook(record, book);
    }
    if (shelf.records && isSameList(shelf.records, records)) {
      return shelf.element;
    }
    shelf.records = records;
    shelf.count.textContent = String(records.length);
    shelf.books = new Map(records.slice(0, SHELF_COUNT).map((record) => [record, shelf.books.get(record) ?? this.createBook(record, shelf)]));
    shelf.row.replaceChildren(...[
      ...shelf.books.values(),
      records.length > SHELF_COUNT && h('button', { class: 'lib-shelf-more', onclick: () => this.handlers.onWall(category.id) },
        `+${records.length - SHELF_COUNT}`, h('span', {}, '모두 보기')),
      records.length === 0 && h('button', { class: 'lib-shelf-empty', 'aria-label': `${category.label}에 첫 작품 꽂기`, onclick: () => this.handlers.onAdd(category.id) },
        icon('plus')),
    ].filter((item) => item !== false));
    return shelf.element;
  }

  private createShelf(category: Category): Shelf {
    const row = h('div', { class: 'lib-shelf-row' });
    const count = h('span', { class: 'lib-shelf-count' });
    const heading = h('button', { class: 'lib-shelf-head', onclick: () => this.handlers.onWall(category.id) },
      categoryIcon(category.icon), h('span', { class: 'lib-shelf-name' }, category.label), count, icon('right'));
    return { element: h('section', { class: 'lib-shelf' }, h('h2', {}, heading), row), row, count, books: new Map() };
  }

  private createBook(record: ArchiveRecord, shelf: Shelf): HTMLElement {
    const poster = createLibraryPoster(this.archive, record, 110);
    poster.dataset.id = record.id;
    const book = h('button', {
      class: 'lib-book',
      onclick: () => this.open(record, shelf.records ?? [], poster),
    }, poster, h('span', { class: 'lib-book-mirror', 'aria-hidden': 'true' }, createLibraryPoster(this.archive, record, 110)));
    this.labelBook(record, book);
    attachPosterMenu(this.archive, book, record.title, () => this.archive.getSameWork(record), this.handlers.onDraft);
    return book;
  }

  private labelBook(record: ArchiveRecord, book: HTMLElement): void {
    book.setAttribute('aria-label', `${record.title}, ${formatRating(getAverageRating(this.archive.getSameWork(record)))}`);
  }
}

function isSameList(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

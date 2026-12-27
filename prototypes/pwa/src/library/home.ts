/** 서재 홈: 새로 꽂은 작품을 크게 넘겨 보고, 카테고리마다 한 칸씩 선반이 이어진다. 시즌이나 다시 본 기록은 작품 하나로 묶는다. */
import type { Archive } from '../shared/archive';
import { formatAgo } from '../shared/dates';
import { h } from '../shared/dom';
import { categoryIcon, icon } from '../shared/icons';
import { createStars, setStars } from '../shared/ui/stars';
import { getAverageRating, pickWorks } from '../shared/works';
import { getCategoryRecordsSorted, sortRecords } from '../services/recordSort';
import type { ArchiveRecord, Category, CategoryId, Rating } from '../types/record';
import { createLibraryPoster } from './cover';
import { Coverflow } from './coverflow';
import { PosterGlow, preloadGlow } from './posterGlow';

const HERO_COUNT = 12;
const SHELF_COUNT = 16;

interface HomeHandlers {
  onOpen(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement | null): void;
  onWall(categoryId: CategoryId | 'all'): void;
  onAdd(categoryId?: CategoryId): void;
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
  private readonly archive: Archive;
  private readonly handlers: HomeHandlers;
  private readonly glow: PosterGlow;
  private readonly summary = h('p', { class: 'lib-home-summary' });
  private readonly notice = h('p', { class: 'notice', role: 'alert', hidden: true });
  private readonly hero = h('section', { class: 'lib-hero', 'aria-label': '큰 포스터로 보기' });
  private readonly heroTitle = h('h2', { class: 'lib-hero-label' });
  private readonly heroName = h('p', { class: 'lib-hero-name' });
  private readonly heroDate = h('span', {});
  private readonly heroStars = createStars(0);
  private readonly caption = h('div', { class: 'lib-hero-caption', 'aria-live': 'polite' },
    this.heroName, h('p', { class: 'lib-hero-meta' }, this.heroStars, this.heroDate));
  private readonly shelves = h('div', { class: 'lib-shelves' });
  private readonly flow = new Coverflow({
    label: '큰 포스터',
    createPoster: (record) => {
      const poster = createLibraryPoster(this.archive, record, 250, true);
      poster.dataset.id = record.id;
      preloadGlow(record);
      return poster;
    },
    onChange: (record) => this.showCaption(record),
    onSettle: (record, neighbors) => void this.glow.show(record, neighbors, () => this.flow.isMoving),
    onOpen: (record) => this.open(record, this.heroRecords, this.flow.activePoster),
  });
  private heroRecords: readonly ArchiveRecord[] = [];
  private captioned: ArchiveRecord | undefined;
  private newest: readonly ArchiveRecord[] = [];
  private categoriesKey = '';
  private readonly shelfCache = new Map<CategoryId, Shelf>();
  /** 마지막으로 누른 포스터. 같은 작품이 위와 선반에 모두 있어도 누른 자리로 돌아간다. */
  private opened: HTMLElement | null = null;

  constructor(archive: Archive, handlers: HomeHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    this.glow = new PosterGlow(archive);
    this.element.append(this.glow.element,
      h('header', { class: 'lib-home-intro' }, h('h1', {}, '내 서재'), this.summary),
      this.notice, this.hero, this.shelves);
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
    const newest = pickWorks([...records].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))).slice(0, HERO_COUNT);
    const isHeroSame = !isFresh && isSameList(newest, this.newest)
      && this.heroRecords.every((record) => this.archive.find(record.id) === record);
    this.newest = newest;
    if (isHeroSame && records.length > 0) {
      // 보던 자리와 포스터를 그대로 둔다. 평균 별점은 다른 시즌을 고쳐도 바뀐다.
      if (this.captioned) {
        this.showCaption(this.captioned);
      }
    } else if (records.length > 0) {
      this.hero.replaceChildren(
        h('div', { class: 'lib-hero-head' }, this.heroTitle,
          records.length > 3 && h('button', { class: 'lib-shuffle', onclick: () => this.shuffle() }, icon('shuffle'), '아무거나 꺼내기')),
        this.flow.element, this.caption);
      this.showNewest(isFresh);
    } else {
      this.glow.clear();
      this.hero.replaceChildren(h('div', { class: 'lib-hero-empty' },
        h('div', { class: 'lib-empty-frame', 'aria-hidden': 'true' }, icon('library')),
        h('p', {}, '첫 작품을 꽂아 보세요'),
        h('button', { class: 'btn btn-primary', onclick: () => this.handlers.onAdd() }, '작품 꽂기')));
    }
    const shelves = categories.items.map((category) => this.getShelf(category));
    if (!isSameList(shelves, [...this.shelves.children])) {
      this.shelves.replaceChildren(...shelves);
    }
  }

  /** 상세 화면에서 돌아올 때 이어질 포스터를 찾는다. */
  findPoster(id: string): HTMLElement | null {
    if (this.opened?.isConnected && this.opened.dataset.id === id) {
      return this.opened;
    }
    return this.shelves.querySelector<HTMLElement>(`.poster[data-id="${CSS.escape(id)}"]`);
  }

  private open(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement | null): void {
    this.opened = source;
    this.handlers.onOpen(record, context, source);
  }

  private shuffle(): void {
    const pool = pickWorks(sortRecords(this.archive.records, 'recent'));
    for (let index = pool.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));
      [pool[index], pool[other]] = [pool[other], pool[index]];
    }
    const picked = pool.slice(0, HERO_COUNT);
    // 양옆에도 작품이 보이도록 가운데에서 시작한다.
    this.heroTitle.replaceChildren(h('button', {
      class: 'lib-hero-back', 'aria-label': '새로 꽂은 작품으로 돌아가기',
      onclick: () => {
        this.showNewest();
        this.deal();
      },
    }, icon('back'), '새로 꽂은 작품'));
    this.showHero(picked, Math.floor(picked.length / 2));
    this.deal();
  }

  private showNewest(isFresh = false): void {
    this.heroTitle.textContent = '새로 꽂은 작품';
    this.showHero(...placeInCenter(this.newest), isFresh);
  }

  /** 포스터를 새로 펼쳐 놓는 움직임. */
  private deal(): void {
    this.flow.element.classList.remove('is-dealt');
    void this.flow.element.offsetWidth;
    this.flow.element.classList.add('is-dealt');
  }

  private showHero(records: readonly ArchiveRecord[], index = 0, isFresh = false): void {
    this.heroRecords = records;
    this.flow.setRecords(records, index, isFresh);
  }

  private showCaption(record: ArchiveRecord): void {
    this.captioned = record;
    // 넘기는 동안 계속 불리므로 요소를 다시 만들지 않고 값만 바꾼다.
    this.heroName.textContent = record.title;
    setStars(this.heroStars, this.getRating(record));
    this.heroDate.hidden = !record.watchedDate;
    this.heroDate.textContent = record.watchedDate ? formatAgo(record.watchedDate) : '';
  }

  private getRating(record: ArchiveRecord): Rating {
    return getAverageRating(this.archive.getSameWork(record));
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
    return book;
  }

  private labelBook(record: ArchiveRecord, book: HTMLElement): void {
    book.setAttribute('aria-label', `${record.title}, ${this.getRating(record)}점`);
  }
}

function isSameList(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

/** 첫 작품을 가운데 두고 나머지를 오른쪽, 왼쪽 차례로 놓아 양옆이 비지 않게 한다. */
function placeInCenter(records: readonly ArchiveRecord[]): [ArchiveRecord[], number] {
  const left = records.filter((_, index) => index > 0 && index % 2 === 0).reverse();
  const right = records.filter((_, index) => index % 2 === 1);
  return [[...left, ...records.slice(0, 1), ...right], left.length];
}

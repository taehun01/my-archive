/** 서재 홈: 새로 꽂은 작품을 크게 넘겨 보고, 카테고리마다 한 칸씩 선반이 이어진다. */
import type { Archive } from '../shared/archive';
import { formatDate } from '../shared/dates';
import { h } from '../shared/dom';
import { categoryIcon, icon } from '../shared/icons';
import { createStars } from '../shared/ui/stars';
import { getCategoryRecordsSorted } from '../services/recordSort';
import { getIconColor } from '../services/iconColors';
import { getRecordPosterUrl } from '../services/workDetails';
import type { ArchiveRecord, Category, CategoryId } from '../types/record';
import { preloadBackdrop } from './backdrop';
import { createLibraryPoster } from './cover';
import { Coverflow } from './coverflow';
import { createLookPicker } from './lookPicker';

const HERO_COUNT = 12;
const SHELF_COUNT = 16;

interface HomeHandlers {
  onOpen(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement | null): void;
  onWall(categoryId: CategoryId | 'all'): void;
  onAdd(categoryId?: CategoryId): void;
  /** 크게 보이는 작품이 바뀌었을 때 부른다. */
  onFeature(): void;
  onLook(): void;
}

export class Home {
  readonly element = h('main', { class: 'lib-home' });
  private readonly archive: Archive;
  private readonly handlers: HomeHandlers;
  /** 가운데 작품의 색이 뒤로 번지는 빛. 잔광 스타일에서만 보인다. */
  private readonly glow = h('div', { class: 'lib-home-glow', 'aria-hidden': 'true' });
  private readonly summary = h('p', { class: 'lib-home-summary' });
  private readonly notice = h('p', { class: 'notice', role: 'alert', hidden: true });
  private readonly hero = h('section', { class: 'lib-hero', 'aria-label': '새로 꽂은 작품' });
  private readonly heroTitle = h('h2', { class: 'lib-hero-label' });
  private readonly caption = h('div', { class: 'lib-hero-caption', 'aria-live': 'polite' });
  private readonly shelves = h('div', { class: 'lib-shelves' });
  private readonly flow = new Coverflow({
    label: '큰 포스터',
    createPoster: (record) => {
      const poster = createLibraryPoster(this.archive, record, 250, true);
      poster.dataset.id = record.id;
      preloadBackdrop(record);
      return poster;
    },
    onChange: (record) => this.showCaption(record),
    onOpen: (record) => this.open(record, this.heroRecords, this.flow.activePoster),
  });
  private heroRecords: readonly ArchiveRecord[] = [];
  /** 마지막으로 누른 포스터. 같은 작품이 위와 선반에 모두 있어도 누른 자리로 돌아간다. */
  private opened: HTMLElement | null = null;
  /** 지금 가운데에 크게 보이는 작품. */
  featured: ArchiveRecord | undefined;

  constructor(archive: Archive, handlers: HomeHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    this.element.append(this.glow,
      h('header', { class: 'lib-home-intro' }, h('h1', {}, '내 서재'), this.summary, createLookPicker(() => handlers.onLook())),
      this.notice, this.hero, this.shelves);
  }

  render(): void {
    const { records, warning, categories } = this.archive;
    this.summary.textContent = records.length > 0
      ? `작품 ${records.length.toLocaleString('ko-KR')}개를 꽂아 두었어요`
      : '아직 비어 있는 서재예요';
    this.notice.hidden = !warning;
    this.notice.textContent = warning;
    if (records.length > 0) {
      this.hero.replaceChildren(
        h('div', { class: 'lib-hero-head' }, this.heroTitle,
          records.length > 3 && h('button', { class: 'lib-shuffle', onclick: () => this.shuffle() }, icon('shuffle'), '아무거나 꺼내기')),
        this.flow.element, this.caption);
      this.showNewest();
    } else {
      this.glow.replaceChildren();
      this.featured = undefined;
      this.handlers.onFeature();
      this.hero.replaceChildren(h('div', { class: 'lib-hero-empty' },
        h('div', { class: 'lib-empty-frame', 'aria-hidden': 'true' }, icon('library')),
        h('p', {}, '첫 작품을 꽂아 보세요'),
        h('button', { class: 'btn btn-primary', onclick: () => this.handlers.onAdd() }, '작품 꽂기')));
    }
    this.shelves.replaceChildren(...categories.items.map((category) => this.createShelf(category)));
  }

  /** 상세 화면에서 돌아올 때 이어질 포스터를 찾는다. */
  findPoster(id: string): HTMLElement | null {
    if (this.opened?.isConnected && this.opened.dataset.id === id) {
      return this.opened;
    }
    return this.shelves.querySelector<HTMLElement>(`.poster[data-id="${CSS.escape(id)}"]`);
  }

  showNewest(): void {
    const newest = [...this.archive.records]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, HERO_COUNT);
    this.showHero('새로 꽂은 작품', ...placeInCenter(newest));
  }

  private open(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement | null): void {
    this.opened = source;
    this.handlers.onOpen(record, context, source);
  }

  private shuffle(): void {
    const pool = [...this.archive.records];
    for (let index = pool.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));
      [pool[index], pool[other]] = [pool[other], pool[index]];
    }
    const picked = pool.slice(0, HERO_COUNT);
    // 양옆에도 작품이 보이도록 가운데에서 시작한다.
    this.showHero('이 작품, 기억나세요?', picked, Math.floor(picked.length / 2));
    this.flow.element.classList.remove('is-dealt');
    void this.flow.element.offsetWidth;
    this.flow.element.classList.add('is-dealt');
  }

  private showHero(title: string, records: readonly ArchiveRecord[], index = 0): void {
    this.heroRecords = records;
    this.heroTitle.textContent = title;
    this.flow.setRecords(records, index);
  }

  private showCaption(record: ArchiveRecord): void {
    this.featured = record;
    this.handlers.onFeature();
    const url = getRecordPosterUrl(record);
    const light = h('div', {});
    const { icon: categoryEmoji, color } = this.archive.getCategory(record.categoryId);
    light.style.background = url ? `center / cover url("${url}")` : getIconColor(categoryEmoji, color).color;
    // 앞의 빛 위로 새 빛이 스며든 뒤 앞의 것을 지운다.
    this.glow.replaceChildren(...[this.glow.lastElementChild, light].filter((item) => item !== null));
    this.caption.replaceChildren(
      h('p', { class: 'lib-hero-name' }, record.title),
      h('p', { class: 'lib-hero-meta' }, createStars(record.rating),
        record.watchedDate && h('span', {}, formatDate(record.watchedDate))));
  }

  private createShelf(category: Category): HTMLElement {
    const records = getCategoryRecordsSorted(this.archive.records, category.id, 'recent');
    const shown = records.slice(0, SHELF_COUNT);
    const row = h('div', { class: 'lib-shelf-row' },
      ...shown.map((record) => {
        const poster = createLibraryPoster(this.archive, record, 110);
        poster.dataset.id = record.id;
        const book = h('button', {
          class: 'lib-book', 'aria-label': `${record.title}, ${record.rating}점`,
          onclick: () => this.open(record, records, poster),
        }, poster);
        book.style.setProperty('--tall', String(getTallness(record.title)));
        return book;
      }),
      records.length > SHELF_COUNT && h('button', { class: 'lib-shelf-more', onclick: () => this.handlers.onWall(category.id) },
        `+${records.length - SHELF_COUNT}`, h('span', {}, '모두 보기')),
      records.length === 0 && h('button', { class: 'lib-shelf-empty', 'aria-label': `${category.label}에 첫 작품 꽂기`, onclick: () => this.handlers.onAdd(category.id) },
        icon('plus')));
    const heading = h('button', { class: 'lib-shelf-head', onclick: () => this.handlers.onWall(category.id) },
      categoryIcon(category.icon), h('span', { class: 'lib-shelf-name' }, category.label),
      h('span', { class: 'lib-shelf-count' }, String(records.length)), icon('right'));
    return h('section', { class: 'lib-shelf' }, h('h2', {}, heading), row);
  }
}

/** 첫 작품을 가운데 두고 나머지를 오른쪽, 왼쪽 차례로 놓아 양옆이 비지 않게 한다. */
function placeInCenter(records: readonly ArchiveRecord[]): [ArchiveRecord[], number] {
  const left = records.filter((_, index) => index > 0 && index % 2 === 0).reverse();
  const right = records.filter((_, index) => index % 2 === 1);
  return [[...left, ...records.slice(0, 1), ...right], left.length];
}

/** 책장처럼 보이게 작품마다 키를 조금씩 다르게 한다. */
function getTallness(title: string): number {
  let hash = 7;
  for (const char of title) {
    hash = (hash * 31 + char.charCodeAt(0)) % 997;
  }
  return 0.9 + (hash % 5) * 0.025;
}

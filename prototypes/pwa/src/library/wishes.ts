/** 보고 싶은 작품을 모두 펼쳐 보고 카테고리로 골라 보는 화면과, 담아 둔 작품 하나를 읽어 보고 기록하는 시트. */
import type { Archive } from '../shared/archive';
import { formatAgo, today, toLocalDate } from '../shared/dates';
import { h } from '../shared/dom';
import { icon } from '../shared/icons';
import { RecordDraft } from '../shared/recordDraft';
import { createBookCredit } from '../shared/ui/bookCredit';
import { Sheet } from '../shared/ui/sheet';
import { createWorkInfo } from '../shared/ui/workInfo';
import type { ArchiveRecord, CategoryId } from '../types/record';
import { createLibraryPoster } from './cover';
import { attachWishMenu, type OpenDraft } from './posterMenu';
import { removeWish } from './removeRecord';

interface WishesHandlers {
  onBack(): void;
  onOpen(wish: ArchiveRecord): void;
  onDraft: OpenDraft;
  onAdd(categoryId?: CategoryId): void;
}

export class Wishes {
  readonly element = h('main', { class: 'lib-wall lib-wishes' });
  private readonly archive: Archive;
  private readonly handlers: WishesHandlers;
  private readonly count = h('span', { class: 'lib-wall-count', role: 'status' });
  private readonly tabs = h('div', { class: 'lib-tabs', role: 'group', 'aria-label': '카테고리' });
  private readonly list = h('div', { class: 'lib-wall-grid' });
  private readonly credit = createBookCredit();
  private categoryId: CategoryId | 'all' = 'all';

  constructor(archive: Archive, handlers: WishesHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    this.element.append(
      h('header', { class: 'lib-bar' },
        h('button', { class: 'round-btn', 'aria-label': '뒤로', onclick: () => handlers.onBack() }, icon('back')),
        h('div', { class: 'lib-bar-title' }, h('h1', {}, '보고 싶은 작품'), this.count), h('span', {})),
      h('div', { class: 'lib-wishes-tools' }, this.tabs), this.list, this.credit);
  }

  /** 이 화면의 카테고리. 새로 담을 때 여기서 찾기 시작한다. */
  get shownCategory(): CategoryId | undefined {
    return this.categoryId === 'all' ? undefined : this.categoryId;
  }

  render(): void {
    // 담은 작품이 있는 카테고리만 고를 수 있게 한다.
    const categories = this.archive.shownCategories.filter(({ id }) => this.archive.wishes.some((wish) => wish.categoryId === id));
    if (!categories.some(({ id }) => id === this.categoryId)) {
      this.categoryId = 'all';
    }
    const wishes = this.archive.wishes.filter((wish) => this.categoryId === 'all' || wish.categoryId === this.categoryId);
    this.count.textContent = wishes.length.toLocaleString('ko-KR');
    this.credit.hidden = !wishes.some(({ movie }) => movie?.yes24Id !== undefined);
    this.tabs.replaceChildren(...(categories.length < 2 ? [] : [{ id: 'all', label: '전체' }, ...categories]).map(({ id, label }) => h('button', {
      class: 'lib-tab', 'aria-pressed': id === this.categoryId,
      onclick: () => {
        this.categoryId = id;
        this.render();
      },
    }, label)));
    this.list.replaceChildren(wishes.length === 0
      ? h('div', { class: 'lib-wall-empty' }, h('p', {}, '담아 둔 작품이 없어요'),
        h('button', { class: 'btn btn-quiet', onclick: () => this.handlers.onAdd(this.shownCategory) }, icon('plus'), '작품 담기'))
      : h('ul', { class: 'lib-wall-items' }, ...wishes.map((wish) => this.createItem(wish))));
  }

  private createItem(wish: ArchiveRecord): HTMLElement {
    const note = [this.categoryId === 'all' && this.archive.getCategory(wish.categoryId).label, wish.movie?.releaseYear].filter(Boolean).join(' · ');
    const button = h('button', { class: 'lib-wall-item', onclick: () => this.handlers.onOpen(wish) },
      createLibraryPoster(this.archive, wish, 120), h('span', { class: 'lib-wall-name' }, wish.title), note && h('span', { class: 'lib-wall-note' }, note));
    attachWishMenu(this.archive, button, wish, this.handlers.onDraft);
    return h('li', {}, button);
  }
}

export function openWish(archive: Archive, wish: ArchiveRecord, onDraft: OpenDraft): void {
  const sheet = new Sheet({ class: 'lib-wish', label: wish.title });
  sheet.heading.textContent = '보고 싶은 작품';
  sheet.lead.replaceChildren(h('button', {
    class: 'round-btn', 'aria-label': '담은 작품에서 빼기',
    onclick: () => {
      removeWish(archive, wish);
      void sheet.close();
    },
  }, icon('unbookmark')));
  sheet.body.replaceChildren(
    h('div', { class: 'lib-wish-head' }, createLibraryPoster(archive, wish, 180, true),
      h('p', { class: 'hint' }, [archive.getCategory(wish.categoryId).label, wish.movie?.releaseYear].filter(Boolean).join(' · ')),
      h('h2', {}, wish.title),
      h('p', { class: 'hint' }, `${formatAgo(toLocalDate(wish.createdAt))} 담았어요`)),
    createWorkInfo(wish));
  sheet.foot.replaceChildren(h('button', {
    class: 'btn btn-primary',
    // 두 시트가 겹치지 않게 닫고 나서 연다.
    onclick: () => void sheet.close().then(() => onDraft(RecordDraft.fromWish(wish, today()))),
  }, icon('plus'), '기록하기'));
  sheet.open();
}

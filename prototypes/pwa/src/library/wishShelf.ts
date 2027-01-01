/** 홈의 보고 싶은 작품: 담아 둔 작품을 나중에 담은 것부터 늘어놓는다. 비어 있으면 담는 자리를 보여 준다. */
import type { Archive } from '../shared/archive';
import { h } from '../shared/dom';
import { icon } from '../shared/icons';
import type { ArchiveRecord } from '../types/record';
import { createLibraryPoster } from './cover';
import { attachWishMenu, type OpenDraft } from './posterMenu';

const COUNT = 16;

interface WishShelfHandlers {
  onOpenAll(): void;
  onOpen(wish: ArchiveRecord): void;
  onDraft: OpenDraft;
  onAdd(): void;
}

export class WishShelf {
  readonly element = h('section', { class: 'lib-wishes-shelf' });
  private readonly archive: Archive;
  private readonly handlers: WishShelfHandlers;
  private shown: readonly ArchiveRecord[] | undefined;
  private shownKey = '';

  constructor(archive: Archive, handlers: WishShelfHandlers) {
    this.archive = archive;
    this.handlers = handlers;
  }

  render(): void {
    const { wishes, categories } = this.archive;
    const key = JSON.stringify(categories.items);
    if (key === this.shownKey && this.shown?.length === wishes.length && wishes.every((wish, index) => wish === this.shown![index])) {
      return;
    }
    this.shown = wishes;
    this.shownKey = key;
    const isEmpty = wishes.length === 0;
    this.element.replaceChildren(
      h('h2', {}, h('button', { class: 'lib-shelf-head', onclick: () => (isEmpty ? this.handlers.onAdd() : this.handlers.onOpenAll()) },
        icon('bookmark'), h('span', { class: 'lib-shelf-name' }, '보고 싶은 작품'),
        !isEmpty && h('span', { class: 'lib-shelf-count' }, wishes.length.toLocaleString('ko-KR')), isEmpty ? null : icon('right'))),
      isEmpty
        ? h('button', { class: 'lib-wish-first', onclick: () => this.handlers.onAdd() }, icon('plus'), '나중에 볼 작품을 담아 두세요')
        : h('div', { class: 'lib-wish-row' },
          ...wishes.slice(0, COUNT).map((wish) => this.createItem(wish)),
          h('button', { class: 'lib-wish-add', 'aria-label': '보고 싶은 작품 담기', onclick: () => this.handlers.onAdd() }, icon('plus'))));
  }

  private createItem(wish: ArchiveRecord): HTMLElement {
    const button = h('button', { class: 'lib-wish-item', 'aria-label': wish.title, onclick: () => this.handlers.onOpen(wish) },
      createLibraryPoster(this.archive, wish, 90));
    attachWishMenu(this.archive, button, wish, this.handlers.onDraft);
    return button;
  }
}

/** 폼에서 고른 작품. 카테고리, 사진, 작품을 바꿀 수 있다. */
import type { Archive } from '../../../shared/archive';
import { h } from '../../../shared/dom';
import { categoryIcon } from '../../../shared/icons';
import type { RecordDraft } from '../../../shared/recordDraft';
import { enablePhotoDrop, pickPhoto } from '../../../shared/ui/photo';
import { createPoster, setPoster, type PosterOptions } from '../../../shared/ui/poster';
import { createTile } from '../entry';

export class WorkCard {
  readonly element = h('div', { class: 'tl-work' });
  private readonly archive: Archive;
  private readonly draft: RecordDraft;
  private readonly title = h('p', { class: 'tl-work-title', tabindex: -1 });
  private readonly removePhotoBtn = h('button', { class: 'text-btn', onclick: () => this.draft.setPoster(null) }, '사진 빼기');
  private readonly chips = h('div', { class: 'tl-chips is-wrapped', role: 'group', 'aria-label': '카테고리' });
  private readonly posterOptions: PosterOptions;
  private readonly poster: HTMLElement;
  private shown: string | undefined;

  constructor(archive: Archive, draft: RecordDraft, onChangeWork: () => void, onError: (message: string) => void) {
    this.archive = archive;
    this.draft = draft;
    this.posterOptions = { width: 72, eager: true, cover: () => createTile(archive.getCategory(draft.categoryId)) };
    this.poster = createPoster(null, { ...this.posterOptions, class: 'tl-poster' });
    const photo = { onPick: (url: string) => draft.setPoster(url), onError };
    enablePhotoDrop(this.element, photo);
    this.element.append(
      h('div', { class: 'tl-work-card' }, this.poster,
        h('div', {}, this.title, h('div', { class: 'tl-work-actions' },
          h('button', { class: 'text-btn', onclick: onChangeWork }, '작품 바꾸기'),
          h('button', { class: 'text-btn', onclick: () => pickPhoto(photo) }, '내 사진'), this.removePhotoBtn))),
      this.chips);
  }

  focus(): void {
    this.title.focus({ preventScroll: true });
  }

  update(): void {
    const { title, reference, posterUrl, categoryId } = this.draft;
    this.title.textContent = reference?.releaseYear ? `${title} (${reference.releaseYear})` : title;
    this.removePhotoBtn.hidden = !posterUrl;
    const key = posterUrl ?? categoryId;
    if (key !== this.shown) {
      this.shown = key;
      setPoster(this.poster, posterUrl, this.posterOptions);
    }
    this.chips.replaceChildren(...this.archive.categories.items.map(({ id, label, icon }) => h('button', {
      class: 'tl-chip', 'aria-pressed': id === categoryId, onclick: () => this.draft.set({ categoryId: id }),
    }, categoryIcon(icon), label)));
  }
}

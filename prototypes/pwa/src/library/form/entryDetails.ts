/** 고른 표지 아래에 별점, 날짜, 카테고리와 더 적을 내용을 적는 단계. */
import type { Archive } from '../../shared/archive';
import { h } from '../../shared/dom';
import { categoryIcon, icon } from '../../shared/icons';
import type { RecordDraft } from '../../shared/recordDraft';
import { enablePhotoDrop, pickPhoto } from '../../shared/ui/photo';
import { createPoster, type PosterOptions, setPoster } from '../../shared/ui/poster';
import { StarInput } from '../../shared/ui/stars';
import { WorkInfoFields } from '../../shared/ui/workInfo';
import { formatRating } from '../../shared/works';
import { createCover } from '../cover';
import { DateFields } from './dateFields';
import { NoteFields } from './noteFields';

interface EntryDetailsHandlers {
  onChangeWork(): void;
  onError(message: string): void;
}

export class EntryDetails {
  readonly element = h('div', { class: 'lib-entry' });
  private readonly archive: Archive;
  private readonly draft: RecordDraft;
  private readonly posterOptions: PosterOptions;
  private readonly poster: HTMLElement;
  private readonly removePhotoBtn = h('button', { class: 'text-btn', onclick: () => this.draft.setPoster(null) }, '표지 빼기');
  private readonly title = h('p', { class: 'lib-entry-title' });
  private readonly year = h('p', { class: 'lib-entry-year' });
  private readonly stars: StarInput;
  private readonly score = h('span', { class: 'lib-entry-score', 'aria-live': 'polite' });
  private readonly tabs = h('div', { class: 'lib-tabs is-wrapped', role: 'group', 'aria-label': '카테고리' });
  private readonly dates: DateFields;
  private readonly notes: NoteFields;
  private readonly info: WorkInfoFields;
  private shownPoster: string | undefined;
  private shownTabs: string | undefined;

  constructor(archive: Archive, draft: RecordDraft, handlers: EntryDetailsHandlers) {
    this.archive = archive;
    this.draft = draft;
    this.posterOptions = {
      width: 180, eager: true, cover: () => createCover(draft.title, archive.getCategory(draft.categoryId)),
    };
    this.poster = createPoster(null, { ...this.posterOptions, class: 'lib-poster' });
    this.dates = new DateFields(draft);
    this.notes = new NoteFields(draft);
    this.info = new WorkInfoFields(draft);
    this.stars = new StarInput({ value: draft.rating, onChange: (rating) => draft.setRating(rating) });
    const photo = { onPick: (url: string) => draft.setPoster(url), onError: handlers.onError };
    const stage = h('div', { class: 'lib-entry-stage' }, this.poster,
      h('div', { class: 'lib-entry-photo' },
        h('button', { class: 'text-btn', onclick: () => pickPhoto(photo) }, '내 사진으로'), this.removePhotoBtn));
    enablePhotoDrop(stage, photo);
    this.element.append(stage,
      h('div', { class: 'lib-entry-fields' },
        h('div', { class: 'lib-entry-work' }, h('div', {}, this.title, this.year),
          h('button', { class: 'round-btn', 'aria-label': '작품이나 제목 바꾸기', onclick: handlers.onChangeWork }, icon('edit'))),
        h('div', { class: 'lib-entry-stars' }, this.stars.element, this.score),
        this.dates.element,
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, '꽂을 칸'), this.tabs),
        this.notes.element,
        this.info.element));
  }

  update(): void {
    const { title, posterUrl, reference, rating, categoryId } = this.draft;
    this.title.textContent = title;
    this.year.textContent = reference?.releaseYear ?? '';
    this.score.textContent = formatRating(rating);
    this.removePhotoBtn.hidden = !posterUrl;
    const key = posterUrl ?? `${title}:${categoryId}`;
    if (key !== this.shownPoster) {
      this.shownPoster = key;
      setPoster(this.poster, posterUrl, this.posterOptions);
    }
    // 별을 미는 동안에도 불리므로 바뀌었을 때만 만든다.
    const items = this.archive.shownCategories;
    const tabs = JSON.stringify([categoryId, items]);
    if (tabs !== this.shownTabs) {
      this.shownTabs = tabs;
      this.tabs.replaceChildren(...items.map(({ id, label, icon: emoji }) => h('button', {
        class: 'lib-tab', 'aria-pressed': id === categoryId, onclick: () => this.draft.setCategory(id),
      }, categoryIcon(emoji), label)));
    }
    this.dates.update();
    this.notes.update();
    this.info.update();
  }
}

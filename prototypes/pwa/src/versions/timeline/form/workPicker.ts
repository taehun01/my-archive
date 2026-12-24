/** 카테고리를 고르지 않고 모든 작품을 한꺼번에 찾는 입력란. 고른 작품의 카테고리는 저절로 정해진다. */
import type { Archive } from '../../../shared/archive';
import { h, isPlainEnter } from '../../../shared/dom';
import { icon } from '../../../shared/icons';
import { LiveSearch, type SearchHit, type SearchState } from '../../../shared/liveSearch';
import type { RecordDraft } from '../../../shared/recordDraft';
import { createPoster } from '../../../shared/ui/poster';
import { createTile } from '../entry';

const MAX_RESULTS = 20;

export class WorkPicker {
  readonly element = h('div', { class: 'tl-picker' });
  private readonly archive: Archive;
  private readonly draft: RecordDraft;
  private readonly onPick: () => void;
  private readonly search = new LiveSearch((state) => this.render(state));
  private readonly input: HTMLInputElement;
  /** 결과가 많아도 스크롤하지 않고 적은 제목을 그대로 쓸 수 있게 입력란 끝에 둔다. */
  private readonly directBtn = h('button', { class: 'text-btn tl-direct-btn', hidden: true, onclick: () => this.pickTitle() }, '그대로 적기');
  private readonly status = h('p', { class: 'tl-picker-status', role: 'status' });
  private readonly list = h('ul', { class: 'tl-picker-list' });

  constructor(archive: Archive, draft: RecordDraft, onInput: () => void, onPick: () => void) {
    this.archive = archive;
    this.draft = draft;
    this.onPick = onPick;
    this.input = h('input', {
      type: 'search', placeholder: '영화, 드라마, 책, 게임 제목', 'aria-label': '작품 제목', autocomplete: 'off', enterkeyhint: 'search',
      maxLength: 200,
      oninput: () => {
        onInput();
        this.run();
      },
      onkeydown: (event: KeyboardEvent) => {
        if (isPlainEnter(event)) {
          event.preventDefault();
          this.run(true);
          this.input.blur();
        }
      },
    });
    this.element.append(h('div', { class: 'tl-search' }, icon('search'), this.input, this.directBtn), this.status, this.list);
  }

  start(): void {
    if (this.draft.title && this.input.value !== this.draft.title) {
      this.input.value = this.draft.title;
      this.run(true);
    }
    this.input.focus();
  }

  private run(isImmediate = false): void {
    this.search.setQuery(this.input.value, this.archive.categories.items.map(({ id }) => id), isImmediate);
  }

  private render({ status, query, hits, message }: SearchState): void {
    const title = this.input.value.trim();
    this.directBtn.hidden = !title || hits.length === 0;
    this.list.classList.toggle('is-stale', status === 'loading' && hits.length > 0);
    this.status.replaceChildren(...(status === 'failed'
      ? [message ?? '', ' ', h('button', { class: 'text-btn', onclick: () => this.search.retry() }, '다시 찾기')]
      : status === 'done' && hits.length === 0 ? [`‘${query}’ 검색 결과가 없어요.`] : []));
    this.status.classList.toggle('sr-only', !this.status.hasChildNodes());
    this.list.replaceChildren(...[
      ...(status === 'loading' && hits.length === 0 ? Array.from({ length: 3 }, () => h('li', { class: 'tl-picker-wait', 'aria-hidden': 'true' })) : []),
      ...hits.slice(0, MAX_RESULTS).map((hit) => this.createHit(hit)),
      title && hits.length === 0 && h('li', {}, h('button', { class: 'tl-picker-direct', onclick: () => this.pickTitle() }, icon('edit'), h('span', {}, `‘${title}’ 그대로 적기`))),
    ].filter((item): item is HTMLLIElement => Boolean(item)));
  }

  private pickTitle(): void {
    this.draft.setTitle(this.input.value.trim());
    this.onPick();
  }

  private createHit({ categoryId, result }: SearchHit): HTMLElement {
    const category = this.archive.getCategory(categoryId);
    const note = [category.label, result.releaseYear, result.mediaType === 'book' ? result.subtitle : null].filter(Boolean).join(' · ');
    return h('li', {}, h('button', {
      class: 'tl-picker-hit',
      onclick: () => {
        this.draft.categoryId = categoryId;
        this.draft.selectWork(result);
        this.onPick();
      },
    }, createPoster(result.posterUrl, { width: 40, class: 'tl-poster', cover: () => createTile(category) }),
    h('span', {}, h('span', { class: 'tl-picker-title' }, result.title), h('span', { class: 'tl-picker-note' }, note))));
  }
}

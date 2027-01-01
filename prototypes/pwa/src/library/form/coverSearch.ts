/** 제목을 적으면 표지를 펼쳐 보여 준다. 첫 칸은 적은 제목으로 바로 만드는 표지다. 표지마다 보고 싶은 작품에 담는 버튼이 있다. */
import type { Archive } from '../../shared/archive';
import { h, isPlainEnter } from '../../shared/dom';
import { categoryIcon, icon } from '../../shared/icons';
import { LiveSearch, type SearchState } from '../../shared/liveSearch';
import type { RecordDraft } from '../../shared/recordDraft';
import { createBookCredit } from '../../shared/ui/bookCredit';
import { DateChips } from '../../shared/ui/dateChips';
import { createPoster } from '../../shared/ui/poster';
import { showToast } from '../../shared/ui/toast';
import { catalogs, isDatedCategory } from '../../services/categoryData';
import { createWish } from '../../services/wish';
import { getRecordPosterUrl } from '../../services/workDetails';
import type { MovieSearchResult } from '../../types/movie';
import type { ArchiveRecord } from '../../types/record';
import { createCover } from '../cover';

interface CoverSearchHandlers {
  /** 기록할 작품을 고르는 대신, 누르는 작품을 보고 싶은 작품에 담는다. */
  isWishing?: boolean;
  onInput(): void;
  /** 작품을 골라 draft를 채운 뒤 부른다. */
  onPick(): void;
}

export class CoverSearch {
  readonly element = h('div', { class: 'lib-pick' });
  private readonly archive: Archive;
  private readonly draft: RecordDraft;
  private readonly handlers: CoverSearchHandlers;
  private readonly search = new LiveSearch((state) => this.render(state));
  private readonly input = h('input', {
    type: 'search', class: 'lib-search-input', 'aria-label': '작품 제목', autocomplete: 'off', enterkeyhint: 'search',
    maxLength: 200,
    oninput: () => {
      this.handlers.onInput();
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
  private readonly tabs = h('div', { class: 'lib-tabs', role: 'group', 'aria-label': '카테고리' });
  private readonly dates = h('div', { class: 'lib-pick-dates' });
  private readonly hint = h('p', { class: 'hint' });
  private readonly status = h('p', { class: 'lib-pick-status', role: 'status' });
  private readonly results = h('ul', { class: 'lib-pick-grid' });
  private readonly credit = createBookCredit();
  /** 글자를 적는 동안 앞선 결과의 표지를 다시 만들지 않는다. */
  private items = new Map<MovieSearchResult, HTMLElement>();

  constructor(archive: Archive, draft: RecordDraft, handlers: CoverSearchHandlers) {
    this.archive = archive;
    this.draft = draft;
    this.handlers = handlers;
    this.element.append(h('div', { class: 'lib-pick-top' },
      h('label', { class: 'lib-search' }, icon('search'), this.input), this.tabs), this.dates, this.status, this.results, this.credit);
  }

  start(): void {
    this.renderTabs();
    if (this.input.value !== this.draft.title && this.draft.title) {
      this.input.value = this.draft.title;
      this.run(true);
    } else {
      this.render(this.search.state);
    }
  }

  /** 시트를 연 뒤에 부른다. */
  focus(): void {
    this.input.focus();
    this.revealTab();
  }

  private revealTab(): void {
    this.tabs.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  private get canSearch(): boolean {
    return catalogs.has(this.draft.categoryId);
  }

  private run(isImmediate = false): void {
    // 담을 때는 아직 보지 않은 작품이라 날짜가 없다.
    this.search.date = this.handlers.isWishing ? null : this.draft.dates.build().watchedDate;
    this.search.setQuery(this.input.value, this.draft.categoryId, isImmediate);
  }

  private renderTabs(): void {
    this.input.placeholder = this.canSearch ? '어떤 작품인가요?' : '작품 제목을 적어 주세요';
    this.tabs.replaceChildren(...this.archive.shownCategories.map(({ id, label, icon: emoji }) => h('button', {
      class: 'lib-tab', 'aria-pressed': id === this.draft.categoryId,
      onclick: () => {
        const { isDirty } = this.draft;
        this.draft.setCategory(id);
        // 찾는 칸만 바꾼 것은 고친 것으로 보지 않는다.
        this.draft.isDirty = isDirty;
        this.search.state = { ...this.search.state, results: [] };
        this.renderTabs();
        this.run(true);
      },
    }, categoryIcon(emoji), label)));
    this.renderDates();
    this.revealTab();
  }

  /** 공연은 날짜의 앞뒤에서 찾으므로 본 날부터 고른다. 고른 날은 그대로 기록의 날짜가 된다. */
  private renderDates(): void {
    const isDated = isDatedCategory(this.draft.categoryId);
    this.dates.replaceChildren(...(isDated && this.handlers.isWishing ? [this.hint] : isDated ? [
      new DateChips('언제 만났나요?', this.draft.dates.endDate, (date) => {
        this.draft.setDate('endDate', date);
        this.renderHint();
        this.run(true);
      }).element,
      this.hint,
    ] : []));
    this.renderHint();
  }

  private renderHint(): void {
    this.hint.textContent = this.draft.dates.endDate && !this.handlers.isWishing ? '이날의 앞뒤 15일에 하는 공연을 찾아요.' : '오늘부터 넉 달 안에 하는 공연을 찾아요.';
  }

  private render({ status, query, results, message }: SearchState): void {
    const title = this.input.value.trim();
    const { isWishing } = this.handlers;
    // 담아 둔 작품은 찾지 않고 바로 기록한다.
    const wishes = title || isWishing ? [] : this.archive.wishes.filter(({ categoryId }) => categoryId === this.draft.categoryId);
    const isWaiting = status === 'loading' && results.length === 0;
    this.results.classList.toggle('is-stale', status === 'loading' && results.length > 0);
    this.status.replaceChildren(...(status === 'failed' ? [message ?? '', ' ',
      h('button', { class: 'text-btn', onclick: () => this.search.retry() }, '다시 찾기')]
      : wishes.length > 0 ? ['담아 둔 작품에서 고르거나 제목으로 찾아보세요.']
      : !title ? [this.canSearch ? '제목을 적으면 표지를 찾아 드려요.' : '이 카테고리는 적은 제목으로 표지를 만들어 드려요.']
        : status === 'loading' ? ['표지를 찾고 있어요']
          : status === 'done' && results.length === 0 ? [`‘${query}’ 표지를 찾지 못했어요. 적은 제목 그대로 ${isWishing ? '담을' : '꽂을'} 수 있어요.`]
            : []));
    this.credit.hidden = !results.some(({ yes24Id }) => yes24Id);
    this.items = new Map(results.map((result) => [result, this.items.get(result) ?? this.createResult(result)]));
    this.results.replaceChildren(...[
      title && this.createDirect(title),
      ...this.items.values(),
      ...wishes.map((wish) => this.createWished(wish)),
      ...(isWaiting ? Array.from({ length: 5 }, () => h('li', { class: 'lib-pick-wait', 'aria-hidden': 'true' })) : []),
    ].filter((item): item is HTMLElement => Boolean(item)));
  }

  private createDirect(title: string): HTMLElement {
    return this.createTile(createWish(title, this.draft.categoryId), '이 제목 그대로', undefined, () => this.draft.setTitle(title));
  }

  private createResult(result: MovieSearchResult): HTMLElement {
    const { title, releaseYear, subtitle, mediaType } = result;
    const note = mediaType === 'book' || mediaType === 'performance' ? subtitle : releaseYear;
    return this.createTile(createWish(result, this.draft.categoryId), title, note, () => this.draft.selectWork(result));
  }

  private createWished(wish: ArchiveRecord): HTMLElement {
    return this.createTile(wish, wish.title, wish.movie?.releaseYear, () => this.draft.takeWish(wish));
  }

  /** wish는 이 작품을 담을 때의 모습이다. */
  private createTile(wish: ArchiveRecord, name: string, note: string | null | undefined, pick: () => void): HTMLElement {
    const { isWishing } = this.handlers;
    const isOwned = this.archive.hasRecordLike(wish);
    const bookmark = h('button', { class: 'lib-pick-wish', onclick: () => this.toggleWish(wish, bookmark) });
    this.markWish(wish, bookmark);
    return h('li', {}, h('button', {
      class: 'lib-pick-item', disabled: isWishing && isOwned,
      onclick: () => {
        if (isWishing) {
          this.toggleWish(wish, bookmark);
          return;
        }
        pick();
        this.handlers.onPick();
      },
    }, createPoster(getRecordPosterUrl(wish), { width: 110, class: 'lib-poster', cover: () => createCover(wish.title, this.archive.getCategory(wish.categoryId)) }),
    h('span', { class: 'lib-pick-name' }, name), note && h('span', { class: 'lib-pick-note' }, note),
    isOwned && h('span', { class: 'lib-pick-owned' }, icon('check'), '서재에 있어요')), !isOwned && bookmark);
  }

  private markWish(wish: ArchiveRecord, bookmark: HTMLElement): void {
    const isWished = this.archive.findWishLike(wish) !== undefined;
    bookmark.setAttribute('aria-pressed', String(isWished));
    bookmark.setAttribute('aria-label', `${wish.title}, 보고 싶은 작품에 담기`);
    bookmark.replaceChildren(icon(isWished ? 'bookmarked' : 'bookmark'));
  }

  /** 담지 않았으면 담고, 담았으면 뺀다. */
  private toggleWish(wish: ArchiveRecord, bookmark: HTMLElement): void {
    const known = this.archive.findWishLike(wish);
    const error = known ? this.archive.removeWish(known.id) : this.archive.addWish(wish);
    if (error) {
      showToast(error, { isError: true });
    }
    this.markWish(wish, bookmark);
  }
}

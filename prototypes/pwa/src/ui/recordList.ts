/** 카테고리 기록 목록 화면: 정렬, 빈 목록, 기록 카드, 포스터 지연 로딩. */
import type { ArchiveRecord, CategoryId, SortOrder } from '../types/record';
import type { MediaType, MovieReference } from '../types/movie';
import { getCategoryRecordsSorted } from '../services/recordSort';
import { getDetailEndpoint, getWorkDetails } from '../services/workDetails';
import { requireElement } from './dom';
import { buildRecordMeta, getRecordPosterUrl, setMoviePoster, setRecordTitle } from './recordView';

/** 상세 화면에 열린 기록과, 돌아갈 목록 카드. 수정 직후에는 카드 요소가 null이다. */
export interface OpenRecord {
  record: ArchiveRecord;
  button: HTMLButtonElement | null;
  poster: HTMLElement | null;
  title: HTMLElement | null;
  scrollY: number;
}

export class RecordList {
  private readonly toolbar = requireElement('list-toolbar');
  private readonly recentBtn = requireElement('sort-recent-btn');
  private readonly ratingBtn = requireElement('sort-rating-btn');
  private readonly emptyState = requireElement('empty-state');
  private readonly list = requireElement('record-list');
  private readonly sortOrders = new Map<CategoryId, SortOrder>();
  private records: readonly ArchiveRecord[] = [];
  private categoryId: CategoryId = 'movie';
  private readonly onOpen: (openRecord: OpenRecord) => void;

  private readonly posterObserver = new IntersectionObserver((entries, observer) => {
    for (const { isIntersecting, target } of entries) {
      if (isIntersecting && target instanceof HTMLElement) {
        observer.unobserve(target);
        const mediaType = target.dataset.mediaType as MediaType | undefined;
        const reference: MovieReference = mediaType === 'game'
          ? { mediaType: 'game', externalId: target.dataset.externalId, releaseYear: null }
          : { mediaType, tmdbId: Number(target.dataset.tmdbId), releaseYear: null };
        void getWorkDetails(reference)
          .then((details) => setMoviePoster(target, details.posterUrl))
          .catch(() => {
            // The title and record remain usable when an older poster cannot be loaded.
          });
      }
    }
  });

  constructor(onOpen: (openRecord: OpenRecord) => void) {
    this.onOpen = onOpen;
    this.recentBtn.addEventListener('click', () => this.setSortOrder('recent'));
    this.ratingBtn.addEventListener('click', () => this.setSortOrder('rating'));
  }

  render(records: readonly ArchiveRecord[], categoryId: CategoryId): void {
    this.records = records;
    this.categoryId = categoryId;
    const sortOrder = this.sortOrder;
    for (const [button, order] of [[this.recentBtn, 'recent'], [this.ratingBtn, 'rating']] as const) {
      button.classList.toggle('is-active', sortOrder === order);
      button.setAttribute('aria-pressed', String(sortOrder === order));
    }

    const sorted = getCategoryRecordsSorted(records, categoryId, sortOrder);
    const isEmpty = sorted.length === 0;
    this.toolbar.hidden = isEmpty;
    this.emptyState.hidden = !isEmpty;
    this.list.hidden = isEmpty;
    this.posterObserver.disconnect();
    this.list.replaceChildren(...sorted.map((record) => this.buildCard(record)));
  }

  private get sortOrder(): SortOrder {
    return this.sortOrders.get(this.categoryId) ?? 'recent';
  }

  private setSortOrder(order: SortOrder): void {
    if (this.sortOrder !== order) {
      this.sortOrders.set(this.categoryId, order);
      this.render(this.records, this.categoryId);
    }
  }

  private buildCard(record: ArchiveRecord): HTMLLIElement {
    const item = document.createElement('li');
    item.dataset.recordId = record.id;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'record-card';

    const poster = document.createElement('span');
    poster.className = 'movie-poster';
    poster.setAttribute('aria-hidden', 'true');
    const posterUrl = getRecordPosterUrl(record);
    setMoviePoster(poster, posterUrl);
    if (record.movie && posterUrl === undefined && getDetailEndpoint(record.movie)) {
      poster.dataset.mediaType = record.movie.mediaType ?? 'movie';
      if (record.movie.tmdbId !== undefined) {
        poster.dataset.tmdbId = String(record.movie.tmdbId);
      }
      if (record.movie.externalId !== undefined) {
        poster.dataset.externalId = record.movie.externalId;
      }
      this.posterObserver.observe(poster);
    }

    const text = document.createElement('span');
    text.className = 'record-card-text';
    const title = document.createElement('span');
    title.className = 'record-title';
    setRecordTitle(title, record.title, record.movie?.releaseYear);
    text.append(title, buildRecordMeta(record));

    const chevron = document.createElement('span');
    chevron.className = 'record-card-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.textContent = '›';
    button.append(poster, text, chevron);
    button.addEventListener('click', () => {
      this.onOpen({ record, button, poster, title, scrollY: window.scrollY });
    });
    item.appendChild(button);
    return item;
  }
}

import type { ArchiveRecord, Rating } from '../types/record';
import { DEFAULT_MOVIE_CATEGORY } from '../types/record';
import type { RecordStore } from '../services/recordStorage';
import { getCategoryRecordsNewestFirst } from '../services/recordStorage';
import { validateNewRecord } from '../services/validation';

type ViewName = 'home' | 'movie-list' | 'record-form';

interface AppElements {
  homeView: HTMLElement;
  movieListView: HTMLElement;
  recordFormView: HTMLElement;
  homeStorageWarning: HTMLElement;
  listStorageWarning: HTMLElement;
  openMoviesBtn: HTMLButtonElement;
  movieCount: HTMLElement;
  backToHomeBtn: HTMLButtonElement;
  openAddFormBtn: HTMLButtonElement;
  emptyAddBtn: HTMLButtonElement;
  emptyState: HTMLElement;
  recordList: HTMLUListElement;
  cancelFormBtn: HTMLButtonElement;
  recordForm: HTMLFormElement;
  titleInput: HTMLInputElement;
  titleError: HTMLElement;
  ratingStatus: HTMLElement;
  ratingError: HTMLElement;
  starButtons: HTMLButtonElement[];
  watchedDateInput: HTMLInputElement;
  watchedDateError: HTMLElement;
  clearDateBtn: HTMLButtonElement;
  formError: HTMLElement;
}

function queryRequiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`필수 화면 요소를 찾을 수 없습니다: #${id}`);
  }
  return element as T;
}

function collectElements(): AppElements {
  const starButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#rating-group .star-btn'),
  );

  return {
    homeView: queryRequiredElement<HTMLElement>('home-view'),
    movieListView: queryRequiredElement<HTMLElement>('movie-list-view'),
    recordFormView: queryRequiredElement<HTMLElement>('record-form-view'),
    homeStorageWarning: queryRequiredElement<HTMLElement>('home-storage-warning'),
    listStorageWarning: queryRequiredElement<HTMLElement>('list-storage-warning'),
    openMoviesBtn: queryRequiredElement<HTMLButtonElement>('open-movies-btn'),
    movieCount: queryRequiredElement<HTMLElement>('movie-count'),
    backToHomeBtn: queryRequiredElement<HTMLButtonElement>('back-to-home-btn'),
    openAddFormBtn: queryRequiredElement<HTMLButtonElement>('open-add-form-btn'),
    emptyAddBtn: queryRequiredElement<HTMLButtonElement>('empty-add-btn'),
    emptyState: queryRequiredElement<HTMLElement>('empty-state'),
    recordList: queryRequiredElement<HTMLUListElement>('record-list'),
    cancelFormBtn: queryRequiredElement<HTMLButtonElement>('cancel-form-btn'),
    recordForm: queryRequiredElement<HTMLFormElement>('record-form'),
    titleInput: queryRequiredElement<HTMLInputElement>('title-input'),
    titleError: queryRequiredElement<HTMLElement>('title-error'),
    ratingStatus: queryRequiredElement<HTMLElement>('rating-status'),
    ratingError: queryRequiredElement<HTMLElement>('rating-error'),
    starButtons,
    watchedDateInput: queryRequiredElement<HTMLInputElement>('watched-date-input'),
    watchedDateError: queryRequiredElement<HTMLElement>('watched-date-error'),
    clearDateBtn: queryRequiredElement<HTMLButtonElement>('clear-date-btn'),
    formError: queryRequiredElement<HTMLElement>('form-error'),
  };
}

function formatWatchedDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (match === null) {
    return isoDate;
  }
  return `${match[1]}.${match[2]}.${match[3]}`;
}

function buildRecordMeta(record: ArchiveRecord): HTMLElement {
  const meta = document.createElement('span');
  meta.className = 'record-meta';

  const rating = document.createElement('span');
  rating.className = 'record-rating';
  rating.setAttribute('aria-label', `별점 5점 만점에 ${record.rating}점`);

  const stars = document.createElement('span');
  stars.className = 'record-stars';
  stars.setAttribute('aria-hidden', 'true');

  for (let score = 1; score <= 5; score += 1) {
    const star = document.createElement('span');
    star.className =
      score <= record.rating
        ? 'record-star is-filled'
        : 'record-star is-empty';
    star.textContent = '★';
    stars.appendChild(star);
  }

  const ratingText = document.createElement('span');
  ratingText.className = 'record-rating-text';
  ratingText.textContent = `${record.rating}점`;

  rating.append(stars, ratingText);
  meta.appendChild(rating);

  if (record.watchedDate !== null) {
    const date = document.createElement('span');
    date.className = 'record-date';
    const time = document.createElement('time');
    time.dateTime = record.watchedDate;
    time.textContent = formatWatchedDate(record.watchedDate);
    date.appendChild(time);
    meta.appendChild(date);
  }

  return meta;
}

export class AppController {
  private readonly store: RecordStore;
  private readonly el: AppElements;
  private records: ArchiveRecord[] = [];
  private storageWarning: string | null = null;
  private selectedRating: Rating | null = null;

  constructor(store: RecordStore) {
    this.store = store;
    this.el = collectElements();
  }

  init(): void {
    this.bindEvents();
    this.loadInitialRecords();
    this.renderAll();
    this.showView('home');
  }

  private bindEvents(): void {
    this.el.openMoviesBtn.addEventListener('click', () => {
      this.showView('movie-list');
    });

    this.el.backToHomeBtn.addEventListener('click', () => {
      this.showView('home');
    });

    const openAddForm = (): void => {
      this.resetForm();
      this.showView('record-form');
    };

    this.el.openAddFormBtn.addEventListener('click', openAddForm);
    this.el.emptyAddBtn.addEventListener('click', openAddForm);

    this.el.cancelFormBtn.addEventListener('click', () => {
      this.showView('movie-list');
    });

    this.el.titleInput.addEventListener('input', () => {
      if (this.el.titleInput.value.trim().length > 0) {
        this.setFieldError(this.el.titleError, this.el.titleInput, null);
      }
      this.setFormError(null);
    });

    for (const button of this.el.starButtons) {
      button.addEventListener('click', () => {
        const value = Number(button.dataset.rating);
        if (value >= 1 && value <= 5) {
          this.setRating(value as Rating);
        }
      });

      button.addEventListener('keydown', (event) => {
        this.handleRatingKeydown(event, button);
      });
    }

    const syncDateClearButton = (): void => {
      this.el.clearDateBtn.disabled = this.el.watchedDateInput.value.trim().length === 0;
      this.setFieldError(this.el.watchedDateError, this.el.watchedDateInput, null);
      this.setFormError(null);
    };

    this.el.watchedDateInput.addEventListener('input', syncDateClearButton);
    this.el.watchedDateInput.addEventListener('change', syncDateClearButton);

    this.el.clearDateBtn.addEventListener('click', () => {
      this.el.watchedDateInput.value = '';
      this.el.clearDateBtn.disabled = true;
      this.setFieldError(this.el.watchedDateError, this.el.watchedDateInput, null);
      this.setFormError(null);
    });

    this.el.recordForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.handleSubmit();
    });
  }

  private loadInitialRecords(): void {
    const result = this.store.loadAll();
    this.records = result.records;
    this.storageWarning = result.ok ? null : result.error;
  }

  private showView(view: ViewName): void {
    this.el.homeView.hidden = view !== 'home';
    this.el.movieListView.hidden = view !== 'movie-list';
    this.el.recordFormView.hidden = view !== 'record-form';
    window.scrollTo(0, 0);
  }

  private renderAll(): void {
    const movieRecords = getCategoryRecordsNewestFirst(
      this.records,
      DEFAULT_MOVIE_CATEGORY.id,
    );

    this.el.movieCount.textContent = `기록 ${movieRecords.length}편`;
    this.renderStorageWarning(this.el.homeStorageWarning);
    this.renderStorageWarning(this.el.listStorageWarning);
    this.renderMovieList(movieRecords);
  }

  private renderStorageWarning(banner: HTMLElement): void {
    if (this.storageWarning === null) {
      banner.hidden = true;
      banner.textContent = '';
    } else {
      banner.hidden = false;
      banner.textContent = this.storageWarning;
    }
  }

  private renderMovieList(movieRecords: readonly ArchiveRecord[]): void {
    this.el.recordList.replaceChildren();

    if (movieRecords.length === 0) {
      this.el.emptyState.hidden = false;
      this.el.recordList.hidden = true;
      return;
    }

    this.el.emptyState.hidden = true;
    this.el.recordList.hidden = false;

    const fragment = document.createDocumentFragment();
    for (const record of movieRecords) {
      const item = document.createElement('li');
      item.dataset.recordId = record.id;
      const card = document.createElement('div');
      card.className = 'record-card';

      const text = document.createElement('span');
      text.className = 'record-card-text';
      const title = document.createElement('span');
      title.className = 'record-title';
      title.textContent = record.title;
      text.append(title, buildRecordMeta(record));

      card.append(text);
      item.appendChild(card);
      fragment.appendChild(item);
    }
    this.el.recordList.appendChild(fragment);
  }

  private resetForm(): void {
    this.el.titleInput.value = '';
    this.el.watchedDateInput.value = '';
    this.el.clearDateBtn.disabled = true;
    this.setRating(null);
    this.setFieldError(this.el.titleError, this.el.titleInput, null);
    this.setFieldError(this.el.ratingError, null, null);
    this.setFieldError(this.el.watchedDateError, this.el.watchedDateInput, null);
    this.setFormError(null);
  }

  private setRating(rating: Rating | null): void {
    this.selectedRating = rating;
    const tabbableRating = rating ?? 1;

    for (const button of this.el.starButtons) {
      const value = Number(button.dataset.rating);
      const isFilled = rating !== null && value <= rating;
      const isSelected = rating !== null && value === rating;

      button.classList.toggle('is-filled', isFilled);
      button.classList.toggle('is-selected', isSelected);
      button.setAttribute('aria-checked', String(isSelected));
      button.tabIndex = value === tabbableRating ? 0 : -1;
    }

    this.el.ratingStatus.textContent =
      rating === null ? '선택해 주세요' : `${rating}점`;

    if (rating !== null) {
      this.setFieldError(this.el.ratingError, null, null);
      this.setFormError(null);
    }
  }

  private handleRatingKeydown(
    event: KeyboardEvent,
    focusedButton: HTMLButtonElement,
  ): void {
    const count = this.el.starButtons.length;
    if (count === 0) {
      return;
    }

    const currentIndex = this.el.starButtons.indexOf(focusedButton);
    const baseIndex = currentIndex >= 0 ? currentIndex : 0;
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (baseIndex + 1) % count;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (baseIndex - 1 + count) % count;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = count - 1;
    }

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    const targetButton = this.el.starButtons[nextIndex];
    const nextRating = Number(targetButton.dataset.rating);
    if (nextRating >= 1 && nextRating <= 5) {
      this.setRating(nextRating as Rating);
    }
    targetButton.focus();
  }

  private setFieldError(
    errorEl: HTMLElement,
    inputEl: HTMLInputElement | null,
    message: string | null,
  ): void {
    if (message === null) {
      errorEl.hidden = true;
      errorEl.textContent = '';
      if (inputEl !== null) {
        inputEl.removeAttribute('aria-invalid');
      }
      return;
    }

    errorEl.hidden = false;
    errorEl.textContent = message;
    if (inputEl !== null) {
      inputEl.setAttribute('aria-invalid', 'true');
    }
  }

  private setFormError(message: string | null): void {
    if (message === null) {
      this.el.formError.hidden = true;
      this.el.formError.textContent = '';
      return;
    }

    this.el.formError.hidden = false;
    this.el.formError.textContent = message;
  }

  private handleSubmit(): void {
    this.setFormError(null);

    const validation = validateNewRecord({
      title: this.el.titleInput.value,
      rating: this.selectedRating,
      watchedDate: this.el.watchedDateInput.value,
    });

    if (!validation.ok) {
      this.setFieldError(
        this.el.titleError,
        this.el.titleInput,
        validation.errors.title ?? null,
      );
      this.setFieldError(
        this.el.ratingError,
        null,
        validation.errors.rating ?? null,
      );
      this.setFieldError(
        this.el.watchedDateError,
        this.el.watchedDateInput,
        validation.errors.watchedDate ?? null,
      );

      if (validation.errors.title !== undefined) {
        this.el.titleInput.focus();
      } else if (validation.errors.rating !== undefined) {
        this.el.starButtons[0]?.focus();
      } else if (validation.errors.watchedDate !== undefined) {
        this.el.watchedDateInput.focus();
      }
      return;
    }

    this.setFieldError(this.el.titleError, this.el.titleInput, null);
    this.setFieldError(this.el.ratingError, null, null);
    this.setFieldError(this.el.watchedDateError, this.el.watchedDateInput, null);

    const saved = this.store.add({
      categoryId: DEFAULT_MOVIE_CATEGORY.id,
      title: validation.value.title,
      rating: validation.value.rating,
      watchedDate: validation.value.watchedDate,
    });

    if (!saved.ok) {
      this.setFormError(saved.error);
      return;
    }

    this.records = saved.records;
    this.storageWarning = null;
    this.renderAll();
    this.resetForm();
    this.showView('movie-list');
  }
}

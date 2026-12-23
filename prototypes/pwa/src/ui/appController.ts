import type { ArchiveRecord, Rating, SortOrder } from '../types/record';
import type { MediaType, MovieDetails, MovieMetadata, MovieReference, MovieSearchResult } from '../types/movie';
import { isValidCustomPosterUrl } from '../types/movie';
import { Categories, catalogs } from './categories';
import type { RecordStore } from '../services/recordStorage';
import { getCategoryRecordsSorted } from '../services/recordStorage';
import { parseWatchedDateParts, splitIsoDate, validateNewRecord } from '../services/validation';

type ViewName = 'home' | 'movie-list' | 'record-detail' | 'record-form';

const ALL_METADATA_FIELDS = [
  'genres',
  'runtime',
  'overview',
  'directors',
  'cast',
  'authors',
  'publisher',
  'translators',
  'developers',
  'publishers',
] as const;

type MetadataFieldName = typeof ALL_METADATA_FIELDS[number];

function getMetadataFieldsFor(mediaType?: MediaType): readonly MetadataFieldName[] {
  if (mediaType === 'book') {
    return ['authors', 'publisher', 'translators', 'overview'];
  }
  if (mediaType === 'game') {
    return ['genres', 'developers', 'publishers', 'overview'];
  }
  return ['genres', 'runtime', 'overview', 'directors', 'cast'];
}

function getDetailEndpoint(reference: MovieReference): string | null {
  if (reference.mediaType === 'book') {
    return null;
  }
  if (reference.mediaType === 'game') {
    return reference.externalId ? '/api/games/' + encodeURIComponent(reference.externalId) : null;
  }
  if (!reference.tmdbId) {
    return null;
  }
  return (reference.mediaType === 'tv' ? '/api/tv/' : '/api/movies/') + reference.tmdbId;
}

function getOverviewHeading(mediaType?: MediaType): string {
  if (mediaType === 'book') {
    return '책 소개';
  }
  if (mediaType === 'game') {
    return '게임 소개';
  }
  return '줄거리';
}

interface MovieSelection {
  reference: MovieReference;
  editedFields: Set<MetadataFieldName>;
  defaults?: Partial<MovieMetadata>;
}

interface OpenRecord {
  record: ArchiveRecord;
  button: HTMLButtonElement | null;
  poster: HTMLElement | null;
  title: HTMLElement | null;
  scrollY: number;
}

interface AppElements {
  homeView: HTMLElement;
  movieListView: HTMLElement;
  recordDetailView: HTMLElement;
  recordFormView: HTMLElement;
  homeStorageWarning: HTMLElement;
  listStorageWarning: HTMLElement;
  backToHomeBtn: HTMLButtonElement;
  openAddFormBtn: HTMLButtonElement;
  emptyAddBtn: HTMLButtonElement;
  listToolbar: HTMLElement;
  sortRecentBtn: HTMLButtonElement;
  sortRatingBtn: HTMLButtonElement;
  emptyState: HTMLElement;
  recordList: HTMLUListElement;
  backToListBtn: HTMLButtonElement;
  detailPoster: HTMLElement;
  detailTitle: HTMLElement;
  detailPersonal: HTMLElement;
  editRecordBtn: HTMLButtonElement;
  deleteRecordBtn: HTMLButtonElement;
  deleteConfirmBox: HTMLElement;
  cancelDeleteBtn: HTMLButtonElement;
  confirmDeleteBtn: HTMLButtonElement;
  detailError: HTMLElement;
  detailStatus: HTMLElement;
  detailRetryBtn: HTMLButtonElement;
  detailFacts: HTMLElement;
  detailOverview: HTMLElement;
  detailOverviewHeading: HTMLElement;
  detailOverviewText: HTMLElement;
  cancelFormBtn: HTMLButtonElement;
  recordFormHeading: HTMLElement;
  saveRecordBtn: HTMLButtonElement;
  recordForm: HTMLFormElement;
  titleInput: HTMLInputElement;
  titleError: HTMLElement;
  movieSearchBtn: HTMLButtonElement;
  movieSearchStatus: HTMLElement;
  movieSearchResults: HTMLUListElement;
  posterPicker: HTMLElement;
  formPosterTrigger: HTMLButtonElement;
  formPosterPreview: HTMLElement;
  formPosterEmpty: HTMLElement;
  posterFileInput: HTMLInputElement;
  choosePosterBtn: HTMLButtonElement;
  clearPosterBtn: HTMLButtonElement;
  posterStatus: HTMLElement;
  posterError: HTMLElement;
  movieMetadataFields: HTMLFieldSetElement;
  movieMetadataLinesHint: HTMLElement;
  movieOverviewLabel: HTMLElement;
  movieMetadataStatus: HTMLElement;
  movieMetadataRetryBtn: HTMLButtonElement;
  movieRuntimeError: HTMLElement;
  movieFieldWrappers: Record<MetadataFieldName, HTMLElement>;
  movieFields: {
    genres: HTMLTextAreaElement;
    runtime: HTMLInputElement;
    overview: HTMLTextAreaElement;
    directors: HTMLTextAreaElement;
    cast: HTMLTextAreaElement;
    authors: HTMLTextAreaElement;
    publisher: HTMLInputElement;
    translators: HTMLTextAreaElement;
    developers: HTMLTextAreaElement;
    publishers: HTMLTextAreaElement;
  };
  ratingStatus: HTMLElement;
  ratingError: HTMLElement;
  starButtons: HTMLButtonElement[];
  watchedYearInput: HTMLInputElement;
  watchedMonthInput: HTMLInputElement;
  watchedDayInput: HTMLInputElement;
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
    recordDetailView: queryRequiredElement<HTMLElement>('record-detail-view'),
    recordFormView: queryRequiredElement<HTMLElement>('record-form-view'),
    homeStorageWarning: queryRequiredElement<HTMLElement>('home-storage-warning'),
    listStorageWarning: queryRequiredElement<HTMLElement>('list-storage-warning'),
    backToHomeBtn: queryRequiredElement<HTMLButtonElement>('back-to-home-btn'),
    openAddFormBtn: queryRequiredElement<HTMLButtonElement>('open-add-form-btn'),
    emptyAddBtn: queryRequiredElement<HTMLButtonElement>('empty-add-btn'),
    listToolbar: queryRequiredElement<HTMLElement>('list-toolbar'),
    sortRecentBtn: queryRequiredElement<HTMLButtonElement>('sort-recent-btn'),
    sortRatingBtn: queryRequiredElement<HTMLButtonElement>('sort-rating-btn'),
    emptyState: queryRequiredElement<HTMLElement>('empty-state'),
    recordList: queryRequiredElement<HTMLUListElement>('record-list'),
    backToListBtn: queryRequiredElement<HTMLButtonElement>('back-to-list-btn'),
    detailPoster: queryRequiredElement<HTMLElement>('record-detail-poster'),
    detailTitle: queryRequiredElement<HTMLElement>('record-detail-title'),
    detailPersonal: queryRequiredElement<HTMLElement>('record-detail-personal'),
    editRecordBtn: queryRequiredElement<HTMLButtonElement>('edit-record-btn'),
    deleteRecordBtn: queryRequiredElement<HTMLButtonElement>('delete-record-btn'),
    deleteConfirmBox: queryRequiredElement<HTMLElement>('delete-confirm-box'),
    cancelDeleteBtn: queryRequiredElement<HTMLButtonElement>('cancel-delete-btn'),
    confirmDeleteBtn: queryRequiredElement<HTMLButtonElement>('confirm-delete-btn'),
    detailError: queryRequiredElement<HTMLElement>('detail-error'),
    detailStatus: queryRequiredElement<HTMLElement>('record-detail-status'),
    detailRetryBtn: queryRequiredElement<HTMLButtonElement>('retry-record-detail-btn'),
    detailFacts: queryRequiredElement<HTMLElement>('record-detail-facts'),
    detailOverview: queryRequiredElement<HTMLElement>('record-detail-overview'),
    detailOverviewHeading: queryRequiredElement<HTMLElement>('record-overview-heading'),
    detailOverviewText: queryRequiredElement<HTMLElement>('record-overview-text'),
    cancelFormBtn: queryRequiredElement<HTMLButtonElement>('cancel-form-btn'),
    recordFormHeading: queryRequiredElement<HTMLElement>('record-form-heading'),
    saveRecordBtn: queryRequiredElement<HTMLButtonElement>('save-record-btn'),
    recordForm: queryRequiredElement<HTMLFormElement>('record-form'),
    titleInput: queryRequiredElement<HTMLInputElement>('title-input'),
    titleError: queryRequiredElement<HTMLElement>('title-error'),
    movieSearchBtn: queryRequiredElement<HTMLButtonElement>('movie-search-btn'),
    movieSearchStatus: queryRequiredElement<HTMLElement>('movie-search-status'),
    movieSearchResults: queryRequiredElement<HTMLUListElement>('movie-search-results'),
    posterPicker: queryRequiredElement<HTMLElement>('poster-picker'),
    formPosterTrigger: queryRequiredElement<HTMLButtonElement>('form-poster-trigger'),
    formPosterPreview: queryRequiredElement<HTMLElement>('form-poster-preview'),
    formPosterEmpty: queryRequiredElement<HTMLElement>('form-poster-empty'),
    posterFileInput: queryRequiredElement<HTMLInputElement>('poster-file-input'),
    choosePosterBtn: queryRequiredElement<HTMLButtonElement>('choose-poster-btn'),
    clearPosterBtn: queryRequiredElement<HTMLButtonElement>('clear-poster-btn'),
    posterStatus: queryRequiredElement<HTMLElement>('poster-status'),
    posterError: queryRequiredElement<HTMLElement>('poster-error'),
    movieMetadataFields: queryRequiredElement<HTMLFieldSetElement>('movie-metadata-fields'),
    movieMetadataLinesHint: queryRequiredElement<HTMLElement>('movie-metadata-lines-hint'),
    movieOverviewLabel: queryRequiredElement<HTMLElement>('movie-overview-label'),
    movieMetadataStatus: queryRequiredElement<HTMLElement>('movie-metadata-status'),
    movieMetadataRetryBtn: queryRequiredElement<HTMLButtonElement>('retry-movie-metadata-btn'),
    movieRuntimeError: queryRequiredElement<HTMLElement>('movie-runtime-error'),
    movieFieldWrappers: {
      genres: queryRequiredElement<HTMLElement>('meta-field-genres'),
      runtime: queryRequiredElement<HTMLElement>('meta-field-runtime'),
      overview: queryRequiredElement<HTMLElement>('meta-field-overview'),
      directors: queryRequiredElement<HTMLElement>('meta-field-directors'),
      cast: queryRequiredElement<HTMLElement>('meta-field-cast'),
      authors: queryRequiredElement<HTMLElement>('meta-field-authors'),
      publisher: queryRequiredElement<HTMLElement>('meta-field-publisher'),
      translators: queryRequiredElement<HTMLElement>('meta-field-translators'),
      developers: queryRequiredElement<HTMLElement>('meta-field-developers'),
      publishers: queryRequiredElement<HTMLElement>('meta-field-publishers'),
    },
    movieFields: {
      genres: queryRequiredElement<HTMLTextAreaElement>('movie-genres-input'),
      runtime: queryRequiredElement<HTMLInputElement>('movie-runtime-input'),
      overview: queryRequiredElement<HTMLTextAreaElement>('movie-overview-input'),
      directors: queryRequiredElement<HTMLTextAreaElement>('movie-directors-input'),
      cast: queryRequiredElement<HTMLTextAreaElement>('movie-cast-input'),
      authors: queryRequiredElement<HTMLTextAreaElement>('book-authors-input'),
      publisher: queryRequiredElement<HTMLInputElement>('book-publisher-input'),
      translators: queryRequiredElement<HTMLTextAreaElement>('book-translators-input'),
      developers: queryRequiredElement<HTMLTextAreaElement>('game-developers-input'),
      publishers: queryRequiredElement<HTMLTextAreaElement>('game-publishers-input'),
    },
    ratingStatus: queryRequiredElement<HTMLElement>('rating-status'),
    ratingError: queryRequiredElement<HTMLElement>('rating-error'),
    starButtons,
    watchedYearInput: queryRequiredElement<HTMLInputElement>('watched-year-input'),
    watchedMonthInput: queryRequiredElement<HTMLInputElement>('watched-month-input'),
    watchedDayInput: queryRequiredElement<HTMLInputElement>('watched-day-input'),
    watchedDateError: queryRequiredElement<HTMLElement>('watched-date-error'),
    clearDateBtn: queryRequiredElement<HTMLButtonElement>('clear-date-btn'),
    formError: queryRequiredElement<HTMLElement>('form-error'),
  };
}

function readLines(value: string): string[] {
  return value.split('\n').map((line) => line.trim()).filter(Boolean);
}

function getRecordPosterUrl(record: ArchiveRecord): string | null | undefined {
  return record.posterUrl !== undefined ? record.posterUrl : record.movie?.posterUrl;
}

const DEFAULT_POSTER_HINT = '기기의 사진을 선택하거나 끌어다 놓으세요.';

async function resizeImageFileToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Image load failed'));
      element.src = objectUrl;
    });

    const maxWidth = 360;
    const maxHeight = 540;
    const scale = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas unavailable');
    }
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    if (!isValidCustomPosterUrl(dataUrl)) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.6);
    }
    if (!isValidCustomPosterUrl(dataUrl)) {
      throw new Error('Image too large');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function formatWatchedDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (match === null) {
    return isoDate;
  }
  return `${match[1]}.${match[2]}.${match[3]}`;
}

function setMoviePoster(container: HTMLElement, posterUrl: string | null | undefined): void {
  if (container.querySelector('img')?.getAttribute('src') === posterUrl) {
    return;
  }
  container.replaceChildren();
  if (!posterUrl) {
    return;
  }
  const image = document.createElement('img');
  image.alt = '';
  image.width = 48;
  image.height = 72;
  image.loading = 'lazy';
  image.decoding = 'async';
  let triedSteamFallback = false;
  image.addEventListener('error', () => {
    if (!triedSteamFallback && posterUrl.endsWith('/library_600x900.jpg')) {
      triedSteamFallback = true;
      image.src = posterUrl.replace('/library_600x900.jpg', '/header.jpg');
      return;
    }
    image.remove();
  });
  image.src = posterUrl;
  container.appendChild(image);
}

function setRecordTitle(element: HTMLElement, title: string, releaseYear: string | null | undefined): void {
  element.textContent = title;
  if (releaseYear) {
    const year = document.createElement('span');
    year.className = 'record-release-year';
    year.textContent = '(' + releaseYear + ')';
    element.append(' ', year);
  }
}

function buildRecordMeta(record: ArchiveRecord, showDateLabel = false): HTMLElement {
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

  if (record.watchedDate !== null || showDateLabel) {
    const date = document.createElement('span');
    date.className = 'record-date';
    if (showDateLabel) {
      date.append('감상 날짜 ');
    }
    if (record.watchedDate !== null) {
      const time = document.createElement('time');
      time.dateTime = record.watchedDate;
      time.textContent = formatWatchedDate(record.watchedDate);
      date.appendChild(time);
    } else {
      date.append('미입력');
    }
    meta.appendChild(date);
  }

  return meta;
}

export class AppController {
  private readonly store: RecordStore;
  private readonly el: AppElements;
  private records: ArchiveRecord[] = [];
  private readonly categories: Categories;
  private categoryId = 'movie';
  private readonly sortOrders = new Map<string, SortOrder>();
  private sortOrder: SortOrder = 'recent';
  private storageWarning: string | null = null;
  private selectedRating: Rating = 0;
  private formPosterUrl: string | null = null;
  private posterEdited = false;
  private posterUploadVersion = 0;
  private selectedMovie: MovieSelection | undefined;
  private editingRecord: ArchiveRecord | null = null;
  private movieSearchRequest: AbortController | null = null;
  private openRecord: OpenRecord | null = null;
  private readonly movieDetails = new Map<string, Promise<MovieDetails>>();
  private readonly posterObserver = new IntersectionObserver((entries, observer) => {
    for (const { isIntersecting, target } of entries) {
      if (isIntersecting && target instanceof HTMLElement) {
        observer.unobserve(target);
        const mediaType = target.dataset.mediaType as MediaType | undefined;
        const reference: MovieReference = mediaType === 'game'
          ? { mediaType: 'game', externalId: target.dataset.externalId, releaseYear: null }
          : { mediaType, tmdbId: Number(target.dataset.tmdbId), releaseYear: null };
        void this.getMovieDetails(reference)
          .then((details) => setMoviePoster(target, details.posterUrl))
          .catch(() => {
            // The title and record remain usable when an older poster cannot be loaded.
          });
      }
    }
  });

  constructor(store: RecordStore) {
    this.store = store;
    this.el = collectElements();
    this.categories = new Categories(store, id => {
      this.categoryId = id;
      this.sortOrder = this.sortOrders.get(id) ?? 'recent';
      this.el.movieSearchBtn.hidden = !catalogs.has(id);
      this.el.titleInput.enterKeyHint = catalogs.has(id) ? 'search' : 'done';
      this.loadInitialRecords();
      this.renderAll();
      this.showView('movie-list');
    });
  }

  init(): void {
    this.bindEvents();
    this.loadInitialRecords();
    this.renderAll();
    this.showView('home');
  }

  private bindEvents(): void {
    this.el.backToHomeBtn.addEventListener('click', () => {
      this.showView('home');
    });

    this.el.backToListBtn.addEventListener('click', () => {
      const openRecord = this.openRecord;
      this.openRecord = null;
      this.showView('movie-list');
      if (openRecord) {
        window.scrollTo(0, openRecord.scrollY);
        openRecord.button?.focus({ preventScroll: true });
      }
    });

    this.el.sortRecentBtn.addEventListener('click', () => {
      this.setSortOrder('recent');
    });

    this.el.sortRatingBtn.addEventListener('click', () => {
      this.setSortOrder('rating');
    });

    this.el.editRecordBtn.addEventListener('click', () => {
      if (this.openRecord) {
        this.openEditForm(this.openRecord.record);
      }
    });

    this.el.deleteRecordBtn.addEventListener('click', () => {
      this.setDetailError(null);
      this.el.deleteConfirmBox.hidden = false;
      this.el.confirmDeleteBtn.focus();
    });

    this.el.cancelDeleteBtn.addEventListener('click', () => {
      this.el.deleteConfirmBox.hidden = true;
      this.el.deleteRecordBtn.focus();
    });

    this.el.confirmDeleteBtn.addEventListener('click', () => {
      this.handleDelete();
    });

    this.el.detailRetryBtn.addEventListener('click', () => {
      if (this.openRecord?.record.movie) {
        void this.loadRecordDetails(this.openRecord, this.openRecord.record.movie);
      }
    });

    const openAddForm = (): void => {
      this.editingRecord = null;
      this.resetForm();
      this.el.recordFormHeading.textContent = '기록 추가';
      this.el.saveRecordBtn.textContent = '저장';
      this.showView('record-form');
    };

    this.el.openAddFormBtn.addEventListener('click', openAddForm);
    this.el.emptyAddBtn.addEventListener('click', openAddForm);

    this.el.cancelFormBtn.addEventListener('click', () => {
      const wasEditing = this.editingRecord !== null;
      this.editingRecord = null;
      this.resetMovieSearch();
      this.resetMovieMetadata();
      if (wasEditing && this.openRecord) {
        this.showView('record-detail');
      } else {
        this.showView('movie-list');
      }
    });

    this.el.titleInput.addEventListener('input', () => {
      if (this.selectedMovie) {
        this.resetMovieMetadata();
      }
      this.resetMovieSearch();
      if (this.el.titleInput.value.trim().length > 0) {
        this.setFieldError(this.el.titleError, this.el.titleInput, null);
      }
      this.setFormError(null);
    });

    for (const field of ALL_METADATA_FIELDS) {
      this.el.movieFields[field].addEventListener('input', () => {
        this.selectedMovie?.editedFields.add(field);
        if (field === 'runtime') {
          this.setFieldError(this.el.movieRuntimeError, this.el.movieFields.runtime, null);
        }
        this.setFormError(null);
      });
    }

    this.el.movieMetadataRetryBtn.addEventListener('click', () => {
      if (this.selectedMovie) {
        void this.fillMovieMetadata(this.selectedMovie);
      }
    });

    this.el.movieSearchBtn.addEventListener('click', () => {
      void this.searchMovies();
    });
    this.el.titleInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
        event.preventDefault();
        void this.searchMovies();
      }
    });

    const openPosterPicker = (): void => {
      this.el.posterFileInput.click();
    };

    const handlePosterFile = (file: File | undefined): void => {
      if (!file) {
        return;
      }
      if (!file.type.startsWith('image/')) {
        this.setFieldError(this.el.posterError, null, '이미지 파일만 선택할 수 있어요.');
        return;
      }
      const version = ++this.posterUploadVersion;
      this.el.posterStatus.textContent = '사진을 불러오는 중입니다.';
      this.setFieldError(this.el.posterError, null, null);
      void resizeImageFileToDataUrl(file)
        .then((dataUrl) => {
          if (this.posterUploadVersion !== version) {
            return;
          }
          this.setFormPoster(dataUrl, { edited: true, fromFile: true });
          this.setFormError(null);
        })
        .catch(() => {
          if (this.posterUploadVersion !== version) {
            return;
          }
          this.el.posterStatus.textContent = DEFAULT_POSTER_HINT;
          this.setFieldError(this.el.posterError, null, '사진을 불러오지 못했어요. 다른 사진을 선택해 주세요.');
        });
    };

    this.el.choosePosterBtn.addEventListener('click', openPosterPicker);
    this.el.formPosterTrigger.addEventListener('click', openPosterPicker);

    this.el.posterFileInput.addEventListener('change', () => {
      const file = this.el.posterFileInput.files?.[0];
      this.el.posterFileInput.value = '';
      handlePosterFile(file);
    });

    this.el.posterPicker.addEventListener('dragover', (event) => {
      event.preventDefault();
      this.el.posterPicker.classList.add('is-dragover');
    });

    this.el.posterPicker.addEventListener('dragleave', (event) => {
      if (!this.el.posterPicker.contains(event.relatedTarget as Node | null)) {
        this.el.posterPicker.classList.remove('is-dragover');
      }
    });

    this.el.posterPicker.addEventListener('drop', (event) => {
      event.preventDefault();
      this.el.posterPicker.classList.remove('is-dragover');
      handlePosterFile(event.dataTransfer?.files?.[0]);
    });

    this.el.clearPosterBtn.addEventListener('click', () => {
      this.posterUploadVersion += 1;
      this.setFormPoster(null, { edited: true });
      this.setFormError(null);
    });

    for (const button of this.el.starButtons) {
      button.addEventListener('click', () => {
        const value = Number(button.dataset.rating);
        if (value >= 1 && value <= 5) {
          this.setRating(this.selectedRating === value ? 0 : (value as Rating));
        }
      });

      button.addEventListener('keydown', (event) => {
        this.handleRatingKeydown(event, button);
      });
    }

    const dateInputs = [
      this.el.watchedYearInput,
      this.el.watchedMonthInput,
      this.el.watchedDayInput,
    ];

    const syncDateClearButton = (): void => {
      const hasAnyDatePart = dateInputs.some((input) => input.value.trim().length > 0);
      this.el.clearDateBtn.disabled = !hasAnyDatePart;
      this.setDateFieldError(null);
      this.setFormError(null);
    };

    for (const input of dateInputs) {
      input.addEventListener('input', () => {
        const digitsOnly = input.value.replace(/\D/g, '');
        if (input.value !== digitsOnly) {
          input.value = digitsOnly;
        }
        syncDateClearButton();
      });
    }

    this.el.clearDateBtn.addEventListener('click', () => {
      for (const input of dateInputs) {
        input.value = '';
      }
      this.el.clearDateBtn.disabled = true;
      this.setDateFieldError(null);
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
    this.el.recordDetailView.hidden = view !== 'record-detail';
    this.el.recordFormView.hidden = view !== 'record-form';
    window.scrollTo(0, 0);
  }

  private setSortOrder(order: SortOrder): void {
    if (this.sortOrder === order) {
      return;
    }
    this.sortOrder = order;
    this.sortOrders.set(this.categoryId, order);
    this.renderAll();
  }

  private renderSortButtons(): void {
    const isRecent = this.sortOrder === 'recent';
    this.el.sortRecentBtn.classList.toggle('is-active', isRecent);
    this.el.sortRecentBtn.setAttribute('aria-pressed', String(isRecent));
    this.el.sortRatingBtn.classList.toggle('is-active', !isRecent);
    this.el.sortRatingBtn.setAttribute('aria-pressed', String(!isRecent));
  }

  private renderAll(): void {
    const movieRecords = getCategoryRecordsSorted(
      this.records,
      this.categoryId,
      this.sortOrder,
    );

    this.categories.render(this.records);
    this.renderSortButtons();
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
    this.posterObserver.disconnect();
    this.el.recordList.replaceChildren();

    if (movieRecords.length === 0) {
      this.el.listToolbar.hidden = true;
      this.el.emptyState.hidden = false;
      this.el.recordList.hidden = true;
      return;
    }

    this.el.listToolbar.hidden = false;
    this.el.emptyState.hidden = true;
    this.el.recordList.hidden = false;

    const fragment = document.createDocumentFragment();
    for (const record of movieRecords) {
      const item = document.createElement('li');
      item.dataset.recordId = record.id;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'record-card';

      const poster = document.createElement('span');
      poster.className = 'movie-poster';
      poster.setAttribute('aria-hidden', 'true');
      const recordPosterUrl = getRecordPosterUrl(record);
      setMoviePoster(poster, recordPosterUrl);
      if (record.movie && recordPosterUrl === undefined && getDetailEndpoint(record.movie)) {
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
        this.showRecordDetail({ record, button, poster, title, scrollY: window.scrollY });
      });
      item.appendChild(button);
      fragment.appendChild(item);
    }
    this.el.recordList.appendChild(fragment);
  }

  private getMovieDetails(reference: MovieReference): Promise<MovieDetails> {
    const url = getDetailEndpoint(reference);
    if (!url) {
      return Promise.reject(new Error('Details endpoint unavailable'));
    }
    const cached = this.movieDetails.get(url);
    if (cached) {
      return cached;
    }
    const request = fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error('Movie details unavailable');
        }
        return response.json() as Promise<MovieDetails>;
      })
      .catch((error) => {
        this.movieDetails.delete(url);
        throw error;
      });
    this.movieDetails.set(url, request);
    return request;
  }

  private showRecordDetail(openRecord: OpenRecord): void {
    this.openRecord = openRecord;
    const { record, poster } = openRecord;
    const detailPosterUrl = poster?.querySelector('img')?.getAttribute('src') ?? getRecordPosterUrl(record);
    setRecordTitle(this.el.detailTitle, record.title, record.movie?.releaseYear);
    setMoviePoster(this.el.detailPoster, detailPosterUrl);
    this.el.detailPoster.hidden = !detailPosterUrl && record.movie === undefined;
    this.el.detailPersonal.replaceChildren(buildRecordMeta(record, true));
    this.el.deleteConfirmBox.hidden = true;
    this.setDetailError(null);
    this.el.detailStatus.textContent = '';
    this.el.detailRetryBtn.hidden = true;
    this.renderRecordMetadata(record.movieMetadata, record.movie?.mediaType);
    this.showView('record-detail');
    this.el.detailTitle.focus({ preventScroll: true });

    if (
      record.movie
      && getDetailEndpoint(record.movie) !== null
      && getMetadataFieldsFor(record.movie.mediaType).some((field) => record.movieMetadata?.[field] === undefined)
    ) {
      void this.loadRecordDetails(openRecord, record.movie);
    }
  }

  private openEditForm(record: ArchiveRecord): void {
    this.resetForm();
    this.editingRecord = record;
    this.el.recordFormHeading.textContent = '기록 수정';
    this.el.saveRecordBtn.textContent = '수정 저장';
    this.el.titleInput.value = record.title;
    this.setRating(record.rating);

    const existingPoster = getRecordPosterUrl(record) ?? null;
    this.setFormPoster(existingPoster, {
      edited: false,
      fromFile: existingPoster?.startsWith('data:') ?? false,
    });

    const { year, month, day } = splitIsoDate(record.watchedDate);
    this.el.watchedYearInput.value = year;
    this.el.watchedMonthInput.value = month;
    this.el.watchedDayInput.value = day;
    this.el.clearDateBtn.disabled = year === '' && month === '' && day === '';

    if (record.movie) {
      const selection: MovieSelection = {
        reference: record.movie,
        editedFields: new Set(),
      };
      this.selectedMovie = selection;
      this.showMetadataFields(selection.reference);
      const saved = record.movieMetadata;
      if (saved) {
        this.applyMetadataToInputs(saved, selection.editedFields, true);
      }
      const activeFields = getMetadataFieldsFor(record.movie.mediaType);
      if (
        getDetailEndpoint(record.movie) !== null
        && activeFields.some((field) => !selection.editedFields.has(field))
      ) {
        void this.fillMovieMetadata(selection);
      }
    }

    this.showView('record-form');
    this.el.titleInput.focus();
  }

  private handleDelete(): void {
    if (!this.openRecord) {
      return;
    }

    const result = this.store.remove(this.openRecord.record.id);
    if (!result.ok) {
      this.setDetailError(result.error);
      this.el.deleteConfirmBox.hidden = true;
      return;
    }

    this.records = result.records;
    this.storageWarning = null;
    this.openRecord = null;
    this.renderAll();
    this.showView('movie-list');
  }

  private setDetailError(message: string | null): void {
    if (message === null) {
      this.el.detailError.hidden = true;
      this.el.detailError.textContent = '';
      return;
    }
    this.el.detailError.hidden = false;
    this.el.detailError.textContent = message;
  }

  private async loadRecordDetails(openRecord: OpenRecord, reference: MovieReference): Promise<void> {
    this.el.detailRetryBtn.hidden = true;
    this.el.detailStatus.textContent = '작품 정보를 불러오는 중입니다.';
    try {
      const details = await this.getMovieDetails(reference);
      if (this.openRecord !== openRecord) {
        return;
      }
      const { record, poster } = openRecord;
      const releaseYear = record.movie?.releaseYear ?? details.releaseYear;
      setRecordTitle(this.el.detailTitle, record.title, releaseYear);
      if (openRecord.title) {
        setRecordTitle(openRecord.title, record.title, releaseYear);
      }
      const posterUrl = getRecordPosterUrl(record) ?? details.posterUrl;
      setMoviePoster(this.el.detailPoster, posterUrl);
      if (poster) {
        setMoviePoster(poster, posterUrl);
      }

      const saved = record.movieMetadata;
      this.renderRecordMetadata({
        genres: saved?.genres ?? details.genres,
        runtime: saved?.runtime === undefined ? details.runtime : saved.runtime,
        overview: saved?.overview ?? details.overview,
        directors: saved?.directors ?? details.directors,
        cast: saved?.cast ?? details.cast,
        authors: saved?.authors ?? details.authors,
        publisher: saved?.publisher ?? details.publisher,
        translators: saved?.translators ?? details.translators,
        developers: saved?.developers ?? details.developers,
        publishers: saved?.publishers ?? details.publishers,
      }, record.movie?.mediaType);
      this.el.detailStatus.textContent = this.el.detailFacts.hidden && this.el.detailOverview.hidden
        ? '등록된 작품 정보가 없습니다.'
        : '';
    } catch {
      if (this.openRecord === openRecord) {
        this.el.detailStatus.textContent = '작품 정보를 불러오지 못했습니다.';
        this.el.detailRetryBtn.hidden = false;
      }
    }
  }

  private renderRecordMetadata(metadata?: Partial<MovieMetadata>, mediaType?: MediaType): void {
    const facts: [string, string | undefined][] = mediaType === 'book'
      ? [
        ['저자', metadata?.authors?.join(', ')],
        ['출판사', metadata?.publisher],
        ['번역', metadata?.translators?.join(', ')],
      ]
      : mediaType === 'game'
        ? [
          ['장르', metadata?.genres?.join(', ')],
          ['개발사', metadata?.developers?.join(', ')],
          ['배급사', metadata?.publishers?.join(', ')],
        ]
        : [
          ['장르', metadata?.genres?.join(', ')],
          [mediaType === 'tv' ? '회당 시간' : '상영시간', metadata?.runtime ? metadata.runtime + '분' : ''],
          ['감독', metadata?.directors?.join(', ')],
          ['주요 출연진', metadata?.cast?.join(', ')],
        ];
    const rows = document.createDocumentFragment();
    for (const [label, value] of facts) {
      if (!value) {
        continue;
      }
      const row = document.createElement('div');
      const term = document.createElement('dt');
      const content = document.createElement('dd');
      term.textContent = label;
      content.textContent = value;
      row.append(term, content);
      rows.appendChild(row);
    }
    this.el.detailFacts.replaceChildren(rows);
    this.el.detailFacts.hidden = this.el.detailFacts.childElementCount === 0;
    this.el.detailOverviewHeading.textContent = getOverviewHeading(mediaType);
    this.el.detailOverviewText.textContent = metadata?.overview ?? '';
    this.el.detailOverview.hidden = !metadata?.overview;
  }

  private setFormPoster(
    posterUrl: string | null,
    options: { edited?: boolean; fromFile?: boolean } = {},
  ): void {
    this.formPosterUrl = posterUrl;
    if (options.edited !== undefined) {
      this.posterEdited = options.edited;
    }
    const hasImage = posterUrl !== null;
    setMoviePoster(this.el.formPosterPreview, posterUrl);
    this.el.formPosterEmpty.hidden = hasImage;
    this.el.formPosterTrigger.classList.toggle('has-image', hasImage);
    this.el.formPosterTrigger.setAttribute('aria-label', hasImage ? '사진 변경' : '사진 선택');
    this.el.choosePosterBtn.textContent = hasImage ? '사진 변경' : '사진 선택';
    this.el.clearPosterBtn.hidden = !hasImage;
    this.setFieldError(this.el.posterError, null, null);

    if (!hasImage) {
      this.el.posterStatus.textContent = DEFAULT_POSTER_HINT;
    } else if (options.fromFile || posterUrl.startsWith('data:')) {
      this.el.posterStatus.textContent = '선택한 사진이 적용됐어요.';
    } else {
      this.el.posterStatus.textContent = '작품 이미지가 적용됐어요. 다른 사진으로 바꿀 수 있어요.';
    }
  }

  private resetForm(): void {
    this.posterUploadVersion += 1;
    this.resetMovieMetadata();
    this.resetMovieSearch();
    this.setFormPoster(null, { edited: false });
    this.el.titleInput.value = '';
    this.el.watchedYearInput.value = '';
    this.el.watchedMonthInput.value = '';
    this.el.watchedDayInput.value = '';
    this.el.clearDateBtn.disabled = true;
    this.setRating(0);
    this.setFieldError(this.el.titleError, this.el.titleInput, null);
    this.setFieldError(this.el.ratingError, null, null);
    this.setDateFieldError(null);
    this.setFormError(null);
  }

  private showMetadataFields(reference: MovieReference): void {
    const active = new Set(getMetadataFieldsFor(reference.mediaType));
    this.el.movieMetadataFields.hidden = false;
    for (const field of ALL_METADATA_FIELDS) {
      this.el.movieFieldWrappers[field].hidden = !active.has(field);
    }
    this.el.movieOverviewLabel.textContent = getOverviewHeading(reference.mediaType);
    this.el.movieMetadataLinesHint.textContent = reference.mediaType === 'book'
      ? '저자, 번역은 한 줄에 하나씩 입력하세요.'
      : reference.mediaType === 'game'
        ? '장르, 개발사, 배급사는 한 줄에 하나씩 입력하세요.'
        : '장르, 감독, 주요 출연진은 한 줄에 하나씩 입력하세요.';
    document.querySelector('label[for="movie-runtime-input"]')!.textContent =
      reference.mediaType === 'tv' ? '회당 시간(분)' : '상영시간(분)';
  }

  private applyMetadataToInputs(
    metadata: Partial<MovieMetadata>,
    editedFields: Set<MetadataFieldName>,
    markEdited: boolean,
  ): void {
    const entries: [MetadataFieldName, string | undefined][] = [
      ['genres', metadata.genres?.join('\n')],
      ['runtime', metadata.runtime === undefined ? undefined : (metadata.runtime === null ? '' : String(metadata.runtime))],
      ['overview', metadata.overview],
      ['directors', metadata.directors?.join('\n')],
      ['cast', metadata.cast?.join('\n')],
      ['authors', metadata.authors?.join('\n')],
      ['publisher', metadata.publisher],
      ['translators', metadata.translators?.join('\n')],
      ['developers', metadata.developers?.join('\n')],
      ['publishers', metadata.publishers?.join('\n')],
    ];
    for (const [field, value] of entries) {
      if (value === undefined) {
        continue;
      }
      if (markEdited) {
        this.el.movieFields[field].value = value;
        editedFields.add(field);
      } else if (!editedFields.has(field)) {
        this.el.movieFields[field].value = value;
      }
    }
  }

  private resetMovieMetadata(): void {
    this.selectedMovie = undefined;
    this.el.movieMetadataFields.hidden = true;
    this.el.movieMetadataStatus.textContent = '';
    this.el.movieMetadataRetryBtn.hidden = true;
    for (const field of ALL_METADATA_FIELDS) {
      this.el.movieFields[field].value = '';
    }
    this.setFieldError(this.el.movieRuntimeError, this.el.movieFields.runtime, null);
  }

  private async fillMovieMetadata(selection: MovieSelection): Promise<void> {
    if (getDetailEndpoint(selection.reference) === null) {
      return;
    }
    this.el.movieMetadataRetryBtn.hidden = true;
    this.el.movieMetadataStatus.textContent = '작품 정보를 불러오는 중입니다.';
    try {
      const details = await this.getMovieDetails(selection.reference);
      if (this.selectedMovie !== selection) {
        return;
      }

      selection.defaults = details;
      selection.reference = {
        ...selection.reference,
        releaseYear: selection.reference.releaseYear ?? details.releaseYear,
        posterUrl: selection.reference.posterUrl ?? details.posterUrl,
      };
      if (!this.posterEdited && !this.formPosterUrl && details.posterUrl) {
        this.setFormPoster(details.posterUrl, { edited: false });
      }
      this.applyMetadataToInputs(details, selection.editedFields, false);
      this.el.movieMetadataStatus.textContent = '';
    } catch {
      if (this.selectedMovie === selection) {
        this.el.movieMetadataStatus.textContent = '작품 정보를 불러오지 못했습니다. 직접 입력하거나 다시 시도할 수 있어요.';
        this.el.movieMetadataRetryBtn.hidden = false;
      }
    }
  }

  private readMovieMetadata(selection: MovieSelection): Partial<MovieMetadata> {
    const { editedFields, defaults, reference } = selection;
    const f = this.el.movieFields;
    if (reference.mediaType === 'book') {
      return {
        authors: editedFields.has('authors') ? readLines(f.authors.value) : defaults?.authors,
        publisher: editedFields.has('publisher') ? f.publisher.value.trim() : defaults?.publisher,
        translators: editedFields.has('translators') ? readLines(f.translators.value) : defaults?.translators,
        overview: editedFields.has('overview') ? f.overview.value.trim() : defaults?.overview,
      };
    }
    if (reference.mediaType === 'game') {
      return {
        genres: editedFields.has('genres') ? readLines(f.genres.value) : defaults?.genres,
        developers: editedFields.has('developers') ? readLines(f.developers.value) : defaults?.developers,
        publishers: editedFields.has('publishers') ? readLines(f.publishers.value) : defaults?.publishers,
        overview: editedFields.has('overview') ? f.overview.value.trim() : defaults?.overview,
      };
    }
    return {
      genres: editedFields.has('genres') ? readLines(f.genres.value) : defaults?.genres,
      runtime: editedFields.has('runtime') ? (f.runtime.value === '' ? null : f.runtime.valueAsNumber) : defaults?.runtime,
      overview: editedFields.has('overview') ? f.overview.value.trim() : defaults?.overview,
      directors: editedFields.has('directors') ? readLines(f.directors.value) : defaults?.directors,
      cast: editedFields.has('cast') ? readLines(f.cast.value) : defaults?.cast,
    };
  }

  private resetMovieSearch(): void {
    this.movieSearchRequest?.abort();
    this.movieSearchRequest = null;
    this.el.movieSearchStatus.textContent = '';
    this.el.movieSearchResults.replaceChildren();
    this.el.movieSearchResults.hidden = true;
  }

  private async searchMovies(): Promise<void> {
    const catalog = catalogs.get(this.categoryId);
    if (!catalog) {
      this.el.titleInput.blur();
      return;
    }
    this.resetMovieSearch();
    const query = this.el.titleInput.value.trim();
    if (!query || query.length > 120) {
      this.setFieldError(
        this.el.titleError,
        this.el.titleInput,
        query ? '검색할 제목을 120자 이내로 입력해 주세요.' : '작품 제목을 입력해 주세요.',
      );
      this.el.titleInput.focus();
      return;
    }

    this.setFieldError(this.el.titleError, this.el.titleInput, null);
    this.el.movieSearchBtn.focus();
    const request = new AbortController();
    this.movieSearchRequest = request;
    this.el.movieSearchStatus.textContent = '작품을 검색하는 중입니다.';

    try {
      const params = new URLSearchParams({ q: query });
      const response = await fetch('/api/' + catalog + '/search?' + params, { signal: request.signal });
      if (request.signal.aborted) {
        return;
      }
      if (response.status === 503 || response.status === 429) {
        this.el.movieSearchStatus.textContent = response.status === 503
          ? '작품 검색이 아직 설정되지 않았습니다. 입력한 제목으로 저장할 수 있어요.'
          : '검색 요청이 많습니다. 잠시 후 다시 검색하거나 입력한 제목으로 저장해 주세요.';
        return;
      }
      if (!response.ok) {
        throw new Error('Movie search failed');
      }

      const { results } = await response.json() as { results: MovieSearchResult[] };
      if (!request.signal.aborted) {
        this.showMovieSearchResults(results);
      }
    } catch {
      if (!request.signal.aborted) {
        this.el.movieSearchStatus.textContent =
          '작품을 검색하지 못했습니다. 다시 검색하거나 입력한 제목으로 저장해 주세요.';
      }
    } finally {
      if (this.movieSearchRequest === request) {
        this.movieSearchRequest = null;
      }
    }
  }

  private showMovieSearchResults(results: MovieSearchResult[]): void {
    this.el.movieSearchStatus.textContent = results.length === 0
      ? '검색 결과가 없습니다. 입력한 제목으로 저장할 수 있어요.'
      : '작품을 선택하거나 입력한 제목으로 저장할 수 있어요.';
    this.el.movieSearchResults.hidden = results.length === 0;

    for (const result of results) {
      const { mediaType, tmdbId, externalId, title, releaseYear, originalTitle, subtitle, posterUrl, metadata } = result;
      const item = document.createElement('li');
      const button = document.createElement('button');
      const label = releaseYear ? title + ' (' + releaseYear + ')' : title;
      button.type = 'button';
      button.className = 'movie-search-result';

      const poster = document.createElement('span');
      poster.className = 'movie-poster';
      poster.setAttribute('aria-hidden', 'true');
      setMoviePoster(poster, posterUrl);

      const description = document.createElement('span');
      description.className = 'movie-search-description';
      const titleLabel = document.createElement('span');
      titleLabel.textContent = label;
      description.appendChild(titleLabel);
      const format = this.categoryId === 'animation' ? (mediaType === 'tv' ? 'TV 시리즈' : '영화') : '';
      const detailText = [format, subtitle ?? originalTitle].filter(Boolean).join(' · ');
      if (detailText) {
        const detail = document.createElement('span');
        detail.className = 'movie-search-result-detail';
        detail.textContent = detailText;
        description.appendChild(detail);
      }
      button.append(poster, description);

      button.addEventListener('click', () => {
        this.el.titleInput.value = title;
        this.resetMovieMetadata();
        this.setFormPoster(posterUrl ?? null, { edited: false });
        const selection: MovieSelection = {
          reference: { mediaType, tmdbId, externalId, releaseYear, posterUrl },
          editedFields: new Set(),
          defaults: metadata,
        };
        this.selectedMovie = selection;
        this.showMetadataFields(selection.reference);
        if (metadata) {
          this.applyMetadataToInputs(metadata, selection.editedFields, false);
        }
        if (getDetailEndpoint(selection.reference) !== null) {
          void this.fillMovieMetadata(selection);
        }
        this.resetMovieSearch();
        this.el.movieSearchStatus.textContent = label + ' 선택됨. 아래에서 이미지와 작품 정보를 수정할 수 있어요.';
        this.setFormError(null);
        this.el.movieSearchBtn.focus();
      });
      item.appendChild(button);
      this.el.movieSearchResults.appendChild(item);
    }
  }

  private setRating(rating: Rating): void {
    this.selectedRating = rating;
    const tabbableRating = rating === 0 ? 1 : rating;

    for (const button of this.el.starButtons) {
      const value = Number(button.dataset.rating);
      const isFilled = value <= rating;
      const isSelected = value === rating;

      button.classList.toggle('is-filled', isFilled);
      button.classList.toggle('is-selected', isSelected);
      button.setAttribute('aria-checked', String(isSelected));
      button.tabIndex = value === tabbableRating ? 0 : -1;
    }

    this.el.ratingStatus.textContent = `${rating}점`;
    this.setFieldError(this.el.ratingError, null, null);
    this.setFormError(null);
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

  private setDateFieldError(message: string | null): void {
    const inputs = [
      this.el.watchedYearInput,
      this.el.watchedMonthInput,
      this.el.watchedDayInput,
    ];
    if (message === null) {
      this.el.watchedDateError.hidden = true;
      this.el.watchedDateError.textContent = '';
      for (const input of inputs) {
        input.removeAttribute('aria-invalid');
      }
      return;
    }

    this.el.watchedDateError.hidden = false;
    this.el.watchedDateError.textContent = message;
    for (const input of inputs) {
      input.setAttribute('aria-invalid', 'true');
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

    const selection = this.selectedMovie;
    const runtime = this.el.movieFields.runtime;
    const usesRuntime = selection !== undefined && getMetadataFieldsFor(selection.reference.mediaType).includes('runtime');
    const invalidRuntime = usesRuntime && (
      runtime.validity.badInput
      || (runtime.value !== '' && (!Number.isSafeInteger(runtime.valueAsNumber) || runtime.valueAsNumber < 1))
    );
    this.setFieldError(
      this.el.movieRuntimeError,
      runtime,
      invalidRuntime ? '시간을 1분 이상의 정수로 입력해 주세요.' : null,
    );

    const dateParts = parseWatchedDateParts(
      this.el.watchedYearInput.value,
      this.el.watchedMonthInput.value,
      this.el.watchedDayInput.value,
    );

    const validation = validateNewRecord({
      title: this.el.titleInput.value,
      rating: this.selectedRating,
      watchedDate: dateParts.ok ? (dateParts.value ?? '') : '',
    });

    const dateError = dateParts.ok ? (validation.ok ? null : (validation.errors.watchedDate ?? null)) : dateParts.error;

    if (!validation.ok || dateError !== null) {
      const titleError = validation.ok ? null : (validation.errors.title ?? null);
      const ratingError = validation.ok ? null : (validation.errors.rating ?? null);

      this.setFieldError(this.el.titleError, this.el.titleInput, titleError);
      this.setFieldError(this.el.ratingError, null, ratingError);
      this.setDateFieldError(dateError);

      if (titleError !== null) {
        this.el.titleInput.focus();
      } else if (ratingError !== null) {
        this.el.starButtons[0]?.focus();
      } else if (dateError !== null) {
        this.el.watchedYearInput.focus();
      }
      return;
    }

    this.setFieldError(this.el.titleError, this.el.titleInput, null);
    this.setFieldError(this.el.ratingError, null, null);
    this.setDateFieldError(null);
    if (invalidRuntime) {
      runtime.focus();
      return;
    }

    const editing = this.editingRecord;
    const payload = {
      categoryId: this.categoryId,
      title: validation.value.title,
      rating: validation.value.rating,
      watchedDate: validation.value.watchedDate,
      posterUrl: this.formPosterUrl,
      movie: selection
        ? { ...selection.reference, posterUrl: this.formPosterUrl }
        : undefined,
      movieMetadata: selection
        ? this.readMovieMetadata(selection)
        : (editing && editing.movie === undefined ? editing.movieMetadata : undefined),
    };

    if (!this.categories.canSaveRecord(this.categoryId)) {
      this.setFormError('카테고리를 찾을 수 없어요. 새로고침 후 목록을 확인해 주세요.');
      return;
    }

    const saved = editing !== null
      ? this.store.update(editing.id, payload)
      : this.store.add(payload);

    if (!saved.ok) {
      // Keep all entered form values and any existing load warning intact on save failure.
      this.setFormError(saved.error);
      return;
    }

    this.records = saved.records;
    this.storageWarning = null;
    this.editingRecord = null;
    this.renderAll();
    this.resetForm();

    if (editing !== null) {
      this.showRecordDetail({
        record: saved.record,
        button: null,
        poster: null,
        title: null,
        scrollY: this.openRecord?.scrollY ?? 0,
      });
    } else {
      this.showView('movie-list');
    }
  }
}

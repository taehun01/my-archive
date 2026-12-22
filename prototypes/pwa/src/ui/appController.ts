import type { ArchiveRecord, Rating } from '../types/record';
import type { MovieDetails, MovieMetadata, MovieReference, MovieSearchResult } from '../types/movie';
import { DEFAULT_MOVIE_CATEGORY } from '../types/record';
import type { RecordStore } from '../services/recordStorage';
import { getCategoryRecordsNewestFirst } from '../services/recordStorage';
import { validateNewRecord } from '../services/validation';

type ViewName = 'home' | 'movie-list' | 'record-detail' | 'record-form';

const MOVIE_METADATA_FIELDS = ['genres', 'runtime', 'overview', 'directors', 'cast'] as const;

interface MovieSelection {
  reference: MovieReference;
  editedFields: Set<keyof MovieMetadata>;
  defaults?: MovieMetadata;
}

interface OpenRecord {
  record: ArchiveRecord;
  button: HTMLButtonElement;
  poster: HTMLElement;
  title: HTMLElement;
  scrollY: number;
}

interface AppElements {
  homeView: HTMLElement;
  movieListView: HTMLElement;
  recordDetailView: HTMLElement;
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
  backToListBtn: HTMLButtonElement;
  detailPoster: HTMLElement;
  detailTitle: HTMLElement;
  detailPersonal: HTMLElement;
  detailStatus: HTMLElement;
  detailRetryBtn: HTMLButtonElement;
  detailFacts: HTMLElement;
  detailOverview: HTMLElement;
  detailOverviewText: HTMLElement;
  cancelFormBtn: HTMLButtonElement;
  recordForm: HTMLFormElement;
  titleInput: HTMLInputElement;
  titleError: HTMLElement;
  movieSearchBtn: HTMLButtonElement;
  movieSearchStatus: HTMLElement;
  movieSearchResults: HTMLUListElement;
  movieMetadataFields: HTMLFieldSetElement;
  movieMetadataStatus: HTMLElement;
  movieMetadataRetryBtn: HTMLButtonElement;
  movieRuntimeError: HTMLElement;
  movieFields: {
    genres: HTMLTextAreaElement;
    runtime: HTMLInputElement;
    overview: HTMLTextAreaElement;
    directors: HTMLTextAreaElement;
    cast: HTMLTextAreaElement;
  };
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
    recordDetailView: queryRequiredElement<HTMLElement>('record-detail-view'),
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
    backToListBtn: queryRequiredElement<HTMLButtonElement>('back-to-list-btn'),
    detailPoster: queryRequiredElement<HTMLElement>('record-detail-poster'),
    detailTitle: queryRequiredElement<HTMLElement>('record-detail-title'),
    detailPersonal: queryRequiredElement<HTMLElement>('record-detail-personal'),
    detailStatus: queryRequiredElement<HTMLElement>('record-detail-status'),
    detailRetryBtn: queryRequiredElement<HTMLButtonElement>('retry-record-detail-btn'),
    detailFacts: queryRequiredElement<HTMLElement>('record-detail-facts'),
    detailOverview: queryRequiredElement<HTMLElement>('record-detail-overview'),
    detailOverviewText: queryRequiredElement<HTMLElement>('record-overview-text'),
    cancelFormBtn: queryRequiredElement<HTMLButtonElement>('cancel-form-btn'),
    recordForm: queryRequiredElement<HTMLFormElement>('record-form'),
    titleInput: queryRequiredElement<HTMLInputElement>('title-input'),
    titleError: queryRequiredElement<HTMLElement>('title-error'),
    movieSearchBtn: queryRequiredElement<HTMLButtonElement>('movie-search-btn'),
    movieSearchStatus: queryRequiredElement<HTMLElement>('movie-search-status'),
    movieSearchResults: queryRequiredElement<HTMLUListElement>('movie-search-results'),
    movieMetadataFields: queryRequiredElement<HTMLFieldSetElement>('movie-metadata-fields'),
    movieMetadataStatus: queryRequiredElement<HTMLElement>('movie-metadata-status'),
    movieMetadataRetryBtn: queryRequiredElement<HTMLButtonElement>('retry-movie-metadata-btn'),
    movieRuntimeError: queryRequiredElement<HTMLElement>('movie-runtime-error'),
    movieFields: {
      genres: queryRequiredElement<HTMLTextAreaElement>('movie-genres-input'),
      runtime: queryRequiredElement<HTMLInputElement>('movie-runtime-input'),
      overview: queryRequiredElement<HTMLTextAreaElement>('movie-overview-input'),
      directors: queryRequiredElement<HTMLTextAreaElement>('movie-directors-input'),
      cast: queryRequiredElement<HTMLTextAreaElement>('movie-cast-input'),
    },
    ratingStatus: queryRequiredElement<HTMLElement>('rating-status'),
    ratingError: queryRequiredElement<HTMLElement>('rating-error'),
    starButtons,
    watchedDateInput: queryRequiredElement<HTMLInputElement>('watched-date-input'),
    watchedDateError: queryRequiredElement<HTMLElement>('watched-date-error'),
    clearDateBtn: queryRequiredElement<HTMLButtonElement>('clear-date-btn'),
    formError: queryRequiredElement<HTMLElement>('form-error'),
  };
}

function readLines(value: string): string[] {
  return value.split('\n').map((line) => line.trim()).filter(Boolean);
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
  image.addEventListener('error', () => image.remove(), { once: true });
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
  private storageWarning: string | null = null;
  private selectedRating: Rating | null = null;
  private selectedMovie: MovieSelection | undefined;
  private movieSearchRequest: AbortController | null = null;
  private openRecord: OpenRecord | null = null;
  private readonly movieDetails = new Map<number, Promise<MovieDetails>>();
  private readonly posterObserver = new IntersectionObserver((entries, observer) => {
    for (const { isIntersecting, target } of entries) {
      if (isIntersecting && target instanceof HTMLElement) {
        observer.unobserve(target);
        void this.getMovieDetails(Number(target.dataset.tmdbId))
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

    this.el.backToListBtn.addEventListener('click', () => {
      const openRecord = this.openRecord;
      if (openRecord) {
        this.openRecord = null;
        this.showView('movie-list');
        window.scrollTo(0, openRecord.scrollY);
        openRecord.button.focus({ preventScroll: true });
      }
    });

    this.el.detailRetryBtn.addEventListener('click', () => {
      if (this.openRecord?.record.movie) {
        void this.loadRecordDetails(this.openRecord, this.openRecord.record.movie.tmdbId);
      }
    });

    const openAddForm = (): void => {
      this.resetForm();
      this.showView('record-form');
    };

    this.el.openAddFormBtn.addEventListener('click', openAddForm);
    this.el.emptyAddBtn.addEventListener('click', openAddForm);

    this.el.cancelFormBtn.addEventListener('click', () => {
      this.resetMovieSearch();
      this.resetMovieMetadata();
      this.showView('movie-list');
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

    for (const field of MOVIE_METADATA_FIELDS) {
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
    this.el.recordDetailView.hidden = view !== 'record-detail';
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
    this.posterObserver.disconnect();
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
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'record-card';

      const poster = document.createElement('span');
      poster.className = 'movie-poster';
      poster.setAttribute('aria-hidden', 'true');
      setMoviePoster(poster, record.movie?.posterUrl);
      if (record.movie && record.movie.posterUrl === undefined) {
        poster.dataset.tmdbId = String(record.movie.tmdbId);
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

  private getMovieDetails(tmdbId: number): Promise<MovieDetails> {
    const cached = this.movieDetails.get(tmdbId);
    if (cached) {
      return cached;
    }
    const request = fetch('/api/movies/' + tmdbId)
      .then((response) => {
        if (!response.ok) {
          throw new Error('Movie details unavailable');
        }
        return response.json() as Promise<MovieDetails>;
      })
      .catch((error) => {
        this.movieDetails.delete(tmdbId);
        throw error;
      });
    this.movieDetails.set(tmdbId, request);
    return request;
  }

  private showRecordDetail(openRecord: OpenRecord): void {
    this.openRecord = openRecord;
    const { record, poster } = openRecord;
    setRecordTitle(this.el.detailTitle, record.title, record.movie?.releaseYear);
    setMoviePoster(this.el.detailPoster, poster.querySelector('img')?.getAttribute('src') ?? record.movie?.posterUrl);
    this.el.detailPoster.hidden = record.movie === undefined;
    this.el.detailPersonal.replaceChildren(buildRecordMeta(record, true));
    this.el.detailStatus.textContent = '';
    this.el.detailRetryBtn.hidden = true;
    this.renderRecordMetadata(record.movieMetadata);
    this.showView('record-detail');
    this.el.detailTitle.focus({ preventScroll: true });

    if (record.movie && MOVIE_METADATA_FIELDS.some((field) => record.movieMetadata?.[field] === undefined)) {
      void this.loadRecordDetails(openRecord, record.movie.tmdbId);
    }
  }

  private async loadRecordDetails(openRecord: OpenRecord, tmdbId: number): Promise<void> {
    this.el.detailRetryBtn.hidden = true;
    this.el.detailStatus.textContent = '작품 정보를 불러오는 중입니다.';
    try {
      const details = await this.getMovieDetails(tmdbId);
      if (this.openRecord !== openRecord) {
        return;
      }
      const { record, poster } = openRecord;
      const releaseYear = record.movie?.releaseYear ?? details.releaseYear;
      setRecordTitle(this.el.detailTitle, record.title, releaseYear);
      setRecordTitle(openRecord.title, record.title, releaseYear);
      const posterUrl = details.posterUrl ?? record.movie?.posterUrl;
      setMoviePoster(this.el.detailPoster, posterUrl);
      setMoviePoster(poster, posterUrl);

      const saved = record.movieMetadata;
      this.renderRecordMetadata({
        genres: saved?.genres ?? details.genres,
        runtime: saved?.runtime === undefined ? details.runtime : saved.runtime,
        overview: saved?.overview ?? details.overview,
        directors: saved?.directors ?? details.directors,
        cast: saved?.cast ?? details.cast,
      });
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

  private renderRecordMetadata(metadata?: Partial<MovieMetadata>): void {
    const facts: [string, string | undefined][] = [
      ['장르', metadata?.genres?.join(', ')],
      ['상영시간', metadata?.runtime ? metadata.runtime + '분' : ''],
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
    this.el.detailOverviewText.textContent = metadata?.overview ?? '';
    this.el.detailOverview.hidden = !metadata?.overview;
  }

  private resetForm(): void {
    this.resetMovieMetadata();
    this.resetMovieSearch();
    this.el.titleInput.value = '';
    this.el.watchedDateInput.value = '';
    this.el.clearDateBtn.disabled = true;
    this.setRating(null);
    this.setFieldError(this.el.titleError, this.el.titleInput, null);
    this.setFieldError(this.el.ratingError, null, null);
    this.setFieldError(this.el.watchedDateError, this.el.watchedDateInput, null);
    this.setFormError(null);
  }

  private resetMovieMetadata(): void {
    this.selectedMovie = undefined;
    this.el.movieMetadataFields.hidden = true;
    this.el.movieMetadataStatus.textContent = '';
    this.el.movieMetadataRetryBtn.hidden = true;
    for (const field of MOVIE_METADATA_FIELDS) {
      this.el.movieFields[field].value = '';
    }
    this.setFieldError(this.el.movieRuntimeError, this.el.movieFields.runtime, null);
  }

  private async fillMovieMetadata(selection: MovieSelection): Promise<void> {
    this.el.movieMetadataRetryBtn.hidden = true;
    this.el.movieMetadataStatus.textContent = '작품 정보를 불러오는 중입니다.';
    try {
      const details = await this.getMovieDetails(selection.reference.tmdbId);
      if (this.selectedMovie !== selection) {
        return;
      }

      selection.defaults = details;
      selection.reference = {
        tmdbId: selection.reference.tmdbId,
        releaseYear: selection.reference.releaseYear ?? details.releaseYear,
        posterUrl: selection.reference.posterUrl ?? details.posterUrl,
      };
      const values = {
        genres: details.genres.join('\n'),
        runtime: details.runtime === null ? '' : String(details.runtime),
        overview: details.overview,
        directors: details.directors.join('\n'),
        cast: details.cast.join('\n'),
      };
      for (const field of MOVIE_METADATA_FIELDS) {
        if (!selection.editedFields.has(field)) {
          this.el.movieFields[field].value = values[field];
        }
      }
      this.el.movieMetadataStatus.textContent = '';
    } catch {
      if (this.selectedMovie === selection) {
        this.el.movieMetadataStatus.textContent = '작품 정보를 불러오지 못했습니다. 직접 입력하거나 다시 시도할 수 있어요.';
        this.el.movieMetadataRetryBtn.hidden = false;
      }
    }
  }

  private readMovieMetadata(selection: MovieSelection): Partial<MovieMetadata> {
    const { editedFields, defaults } = selection;
    const { genres, runtime, overview, directors, cast } = this.el.movieFields;
    return {
      genres: editedFields.has('genres') ? readLines(genres.value) : defaults?.genres,
      runtime: editedFields.has('runtime') ? (runtime.value === '' ? null : runtime.valueAsNumber) : defaults?.runtime,
      overview: editedFields.has('overview') ? overview.value.trim() : defaults?.overview,
      directors: editedFields.has('directors') ? readLines(directors.value) : defaults?.directors,
      cast: editedFields.has('cast') ? readLines(cast.value) : defaults?.cast,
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
    this.resetMovieSearch();
    const query = this.el.titleInput.value.trim();
    if (!query || query.length > 120) {
      this.setFieldError(
        this.el.titleError,
        this.el.titleInput,
        query ? '검색할 제목을 120자 이내로 입력해 주세요.' : '영화 제목을 입력해 주세요.',
      );
      this.el.titleInput.focus();
      return;
    }

    this.setFieldError(this.el.titleError, this.el.titleInput, null);
    this.el.movieSearchBtn.focus();
    const request = new AbortController();
    this.movieSearchRequest = request;
    this.el.movieSearchStatus.textContent = '영화를 검색하는 중입니다.';

    try {
      const params = new URLSearchParams({ q: query });
      const response = await fetch('/api/movies/search?' + params, { signal: request.signal });
      if (request.signal.aborted) {
        return;
      }
      if (response.status === 503 || response.status === 429) {
        this.el.movieSearchStatus.textContent = response.status === 503
          ? '영화 검색이 아직 설정되지 않았습니다. 입력한 제목으로 저장할 수 있어요.'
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
          '영화를 검색하지 못했습니다. 다시 검색하거나 입력한 제목으로 저장해 주세요.';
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
      : '영화를 선택하거나 입력한 제목으로 저장할 수 있어요.';
    this.el.movieSearchResults.hidden = results.length === 0;

    for (const { tmdbId, title, releaseYear, originalTitle, posterUrl } of results) {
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
      if (originalTitle) {
        const detail = document.createElement('span');
        detail.className = 'movie-search-result-detail';
        detail.textContent = originalTitle;
        description.appendChild(detail);
      }
      button.append(poster, description);

      button.addEventListener('click', () => {
        this.el.titleInput.value = title;
        this.resetMovieMetadata();
        const selection: MovieSelection = {
          reference: { tmdbId, releaseYear, posterUrl },
          editedFields: new Set(),
        };
        this.selectedMovie = selection;
        this.el.movieMetadataFields.hidden = false;
        void this.fillMovieMetadata(selection);
        this.resetMovieSearch();
        this.el.movieSearchStatus.textContent = label + ' 선택됨. 아래에서 작품 정보를 수정할 수 있어요.';
        this.setFormError(null);
        this.el.movieSearchBtn.focus();
      });
      item.appendChild(button);
      this.el.movieSearchResults.appendChild(item);
    }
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

    const selection = this.selectedMovie;
    const runtime = this.el.movieFields.runtime;
    const invalidRuntime = selection !== undefined && (
      runtime.validity.badInput
      || (runtime.value !== '' && (!Number.isSafeInteger(runtime.valueAsNumber) || runtime.valueAsNumber < 1))
    );
    this.setFieldError(
      this.el.movieRuntimeError,
      runtime,
      invalidRuntime ? '상영시간을 1분 이상의 정수로 입력해 주세요.' : null,
    );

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
    if (invalidRuntime) {
      runtime.focus();
      return;
    }

    const saved = this.store.add({
      categoryId: DEFAULT_MOVIE_CATEGORY.id,
      title: validation.value.title,
      rating: validation.value.rating,
      watchedDate: validation.value.watchedDate,
      movie: selection?.reference,
      movieMetadata: selection && this.readMovieMetadata(selection),
    });

    if (!saved.ok) {
      // Keep all entered form values and any existing load warning intact on save failure.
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

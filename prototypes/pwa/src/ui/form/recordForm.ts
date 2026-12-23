/** 기록 추가·수정 화면: 입력란을 묶고, 검증한 값을 저장 요청으로 넘긴다. */
import type { ArchiveRecord, CategoryId, NewRecordPayload } from '../../types/record';
import { validateNewRecord } from '../../services/validation';
import { requireElement, setError, showView } from '../dom';
import { getRecordPosterUrl } from '../recordView';
import { DateField } from './dateField';
import { PosterField } from './posterField';
import { RatingField } from './ratingField';
import { TitleSearch } from './titleSearch';
import { WorkFields } from './workFields';

interface RecordFormHandlers {
  onCancel(wasEditing: boolean): void;
  /** 저장하지 못하면 표시할 오류 문구를 돌려준다. 이때 입력값은 그대로 둔다. */
  onSave(payload: NewRecordPayload, editing: ArchiveRecord | null): string | null;
}

export class RecordForm {
  private readonly heading = requireElement('record-form-heading');
  private readonly saveBtn = requireElement('save-record-btn');
  private readonly error = requireElement('form-error');
  private readonly handlers: RecordFormHandlers;
  private readonly clearError = (): void => setError(this.error, null);
  private readonly poster = new PosterField(this.clearError);
  private readonly rating = new RatingField(this.clearError);
  private readonly date = new DateField(this.clearError);
  private readonly work = new WorkFields({
    onInput: this.clearError,
    onPosterFound: (url) => this.poster.suggest(url),
  });
  private readonly title = new TitleSearch({
    onInput: () => {
      if (this.work.reference) {
        this.work.reset();
      }
      this.clearError();
    },
    onSelect: ({ mediaType, tmdbId, externalId, releaseYear, posterUrl, metadata }) => {
      this.work.reset();
      this.poster.set(posterUrl ?? null);
      this.work.open({ mediaType, tmdbId, externalId, releaseYear, posterUrl }, { defaults: metadata });
      this.clearError();
    },
  });
  private categoryId: CategoryId = 'movie';
  private editing: ArchiveRecord | null = null;

  constructor(handlers: RecordFormHandlers) {
    this.handlers = handlers;
    requireElement('cancel-form-btn').addEventListener('click', () => {
      const wasEditing = this.editing !== null;
      this.editing = null;
      this.title.resetSearch();
      this.work.reset();
      handlers.onCancel(wasEditing);
    });
    requireElement('record-form').addEventListener('submit', (event) => {
      event.preventDefault();
      this.submit();
    });
  }

  setCategory(categoryId: CategoryId): void {
    this.categoryId = categoryId;
    this.title.setCategory(categoryId);
  }

  openNew(): void {
    this.reset();
    this.heading.textContent = '기록 추가';
    this.saveBtn.textContent = '저장';
    showView('form');
  }

  openEdit(record: ArchiveRecord): void {
    this.reset();
    this.editing = record;
    this.heading.textContent = '기록 수정';
    this.saveBtn.textContent = '수정 저장';
    this.title.reset(record.title);
    this.rating.set(record.rating);
    this.poster.set(getRecordPosterUrl(record) ?? null);
    this.date.set(record.watchedDate);
    if (record.movie) {
      this.work.open(record.movie, { saved: record.movieMetadata });
    }
    showView('form');
    this.title.focus();
  }

  reset(): void {
    this.editing = null;
    this.work.reset();
    this.title.reset();
    this.poster.reset();
    this.date.set(null);
    this.rating.set(0);
    this.clearError();
  }

  private submit(): void {
    this.clearError();
    const runtimeValid = this.work.validateRuntime();
    const date = this.date.read();
    const validation = validateNewRecord({
      title: this.title.value,
      rating: this.rating.value,
      watchedDate: date.ok ? (date.value ?? '') : '',
    });
    const errors = validation.ok ? {} : validation.errors;
    const dateError = date.ok ? errors.watchedDate : date.error;

    this.title.setError(errors.title ?? null);
    this.rating.setError(errors.rating ?? null);
    this.date.setError(dateError ?? null);
    if (!validation.ok || dateError !== undefined) {
      if (errors.title !== undefined) {
        this.title.focus();
      } else if (errors.rating !== undefined) {
        this.rating.focus();
      } else {
        this.date.focus();
      }
      return;
    }
    if (!runtimeValid) {
      this.work.focusRuntime();
      return;
    }

    const { reference } = this.work;
    const posterUrl = this.poster.value;
    const error = this.handlers.onSave({
      categoryId: this.categoryId,
      ...validation.value,
      posterUrl,
      movie: reference && { ...reference, posterUrl },
      movieMetadata: reference
        ? this.work.read()
        // 작품을 연결하지 않은 기록은 저장돼 있던 정보를 유지한다.
        : (this.editing?.movie === undefined ? this.editing?.movieMetadata : undefined),
    }, this.editing);
    if (error !== null) {
      setError(this.error, error);
    }
  }
}

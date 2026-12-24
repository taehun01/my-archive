/** 기록 추가·수정 시트: 입력란을 묶고, 검증한 값을 저장 요청으로 넘긴다. */
import type { ArchiveRecord, CategoryId, NewRecordPayload } from '../../../../types/record';
import { validateNewRecord } from '../../../../services/validation';
import { confirmAction } from '../confirmDialog';
import { requireElement, setError } from '../dom';
import { Modal } from '../modal';
import { getRecordPosterUrl } from '../../../../services/workDetails';
import { enableDragToClose } from '../sheetGestures';
import { DateField } from './dateField';
import { PosterField } from './posterField';
import { RatingField } from './ratingField';
import { TitleSearch } from './titleSearch';
import { WorkFields } from './workFields';

interface RecordFormHandlers {
  /** 저장하지 못하면 표시할 오류 문구를 돌려준다. 이때 입력값은 그대로 둔다. */
  onSave(payload: NewRecordPayload, editing: ArchiveRecord | null): string | null;
}

export class RecordForm {
  private readonly heading = requireElement('record-form-heading');
  private readonly scroller = requireElement('record-form-scroll');
  private readonly error = requireElement('form-error');
  private readonly handlers: RecordFormHandlers;
  private readonly modal = new Modal(requireElement<HTMLDialogElement>('record-form-sheet'), {
    canClose: () => !this.dirty || confirmAction({
      title: '입력한 내용을 버릴까요?',
      message: '저장하지 않은 내용은 사라져요.',
      action: '버리기',
      cancel: '계속 작성',
    }),
    onClosed: () => this.reset(),
  });
  /** 열고 나서 사용자가 값을 바꿨는지. 닫기 전에 물어볼지 정한다. */
  private dirty = false;
  private readonly markChanged = (): void => {
    this.dirty = true;
    setError(this.error, null);
  };
  private readonly poster = new PosterField(this.markChanged);
  private readonly rating = new RatingField(this.markChanged);
  private readonly date = new DateField(this.markChanged);
  private readonly work = new WorkFields({
    onInput: this.markChanged,
    onPosterFound: (url) => this.poster.suggest(url),
  });
  private readonly title = new TitleSearch({
    onInput: () => {
      if (this.work.reference) {
        this.work.reset();
      }
      this.markChanged();
    },
    onSelect: ({ mediaType, tmdbId, externalId, releaseYear, posterUrl, metadata }) => {
      this.work.reset();
      this.poster.set(posterUrl ?? null);
      this.work.open({ mediaType, tmdbId, externalId, releaseYear, posterUrl }, { defaults: metadata });
      this.markChanged();
    },
  });
  private categoryId: CategoryId = 'movie';
  private editing: ArchiveRecord | null = null;

  constructor(handlers: RecordFormHandlers) {
    this.handlers = handlers;
    requireElement('cancel-form-btn').addEventListener('click', () => void this.modal.requestClose());
    enableDragToClose(this.modal, requireElement('record-form-header'));
    requireElement('record-form').addEventListener('submit', (event) => {
      event.preventDefault();
      this.submit();
    });
  }

  setCategory(categoryId: CategoryId): void {
    this.categoryId = categoryId;
    this.title.setCategory(categoryId);
  }

  openNew(source: HTMLElement): void {
    this.reset();
    this.heading.textContent = '기록 추가';
    this.open(source);
  }

  openEdit(record: ArchiveRecord, source: HTMLElement): void {
    this.reset();
    this.editing = record;
    this.heading.textContent = '기록 수정';
    this.title.reset(record.title);
    this.rating.set(record.rating);
    this.poster.set(getRecordPosterUrl(record) ?? null);
    this.date.set(record.watchedDate);
    if (record.movie) {
      this.work.open(record.movie, { saved: record.movieMetadata });
    }
    this.open(source);
  }

  private open(source: HTMLElement): void {
    this.dirty = false;
    this.modal.open(source);
    this.scroller.scrollTop = 0;
  }

  private reset(): void {
    this.editing = null;
    this.work.reset();
    this.title.reset();
    this.poster.reset();
    this.date.set(null);
    this.rating.set(0);
    setError(this.error, null);
    this.dirty = false;
  }

  private submit(): void {
    if (!this.modal.dialog.open || this.modal.isClosing) {
      return;
    }
    setError(this.error, null);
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
      this.error.scrollIntoView({ block: 'center' });
      return;
    }
    void this.modal.close();
  }
}

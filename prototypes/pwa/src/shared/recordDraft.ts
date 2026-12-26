/** 작성 중인 기록 하나. 화면 없이 값, 작품 정보 불러오기, 검증을 맡는다. */
import { isValidRating, validateNewRecord } from '../services/validation';
import {
  getDetailEndpoint, getMetadataFieldsFor, getRecordPosterUrl, getWorkDetails, type MetadataFieldName,
} from '../services/workDetails';
import type { MovieMetadata, MovieReference, MovieSearchResult } from '../types/movie';
import type { ArchiveRecord, CategoryId, NewRecordPayload, Rating } from '../types/record';

type FieldValue = MovieMetadata[MetadataFieldName];

export class RecordDraft {
  readonly editing: ArchiveRecord | null;
  categoryId: CategoryId;
  title = '';
  rating: Rating = 0;
  watchedDate: string | null;
  posterUrl: string | null = null;
  /** 고른 작품. 제목을 직접 입력했으면 없다. */
  reference: MovieReference | undefined;
  detailStatus: 'idle' | 'loading' | 'failed' = 'idle';
  /** 열고 나서 사용자가 값을 바꿨는지. 닫기 전에 물어볼지 정한다. */
  isDirty = false;
  /** 값이 바뀔 때마다 부른다. */
  onChange: () => void = () => {};
  /** 사용자가 고쳤거나 이미 저장한 작품 정보. 불러온 정보로 덮어쓰지 않는다. */
  private readonly ownFields = new Map<MetadataFieldName, FieldValue>();
  private defaults: Partial<MovieMetadata> = {};
  private isPosterChosen = false;

  constructor(categoryId: CategoryId, watchedDate: string | null, editing: ArchiveRecord | null = null) {
    this.categoryId = categoryId;
    this.watchedDate = watchedDate;
    this.editing = editing;
  }

  static edit(record: ArchiveRecord): RecordDraft {
    const draft = new RecordDraft(record.categoryId, record.watchedDate, record);
    draft.rating = record.rating;
    draft.copyWork(record);
    return draft;
  }

  /** 같은 작품을 별점 없이 새 기록으로 시작한다. */
  static again(record: ArchiveRecord, watchedDate: string): RecordDraft {
    const draft = new RecordDraft(record.categoryId, watchedDate);
    draft.copyWork(record);
    return draft;
  }

  private copyWork(record: ArchiveRecord): void {
    this.title = record.title;
    const posterUrl = getRecordPosterUrl(record);
    this.posterUrl = posterUrl ?? null;
    // 사용자가 일부러 뺀 포스터는 다시 채우지 않는다.
    this.isPosterChosen = posterUrl === null;
    if (record.movie) {
      this.linkWork(record.movie, record.movieMetadata);
    }
  }

  /** 검색 결과에서 고른 작품으로 채운다. */
  selectWork(result: MovieSearchResult): void {
    const { mediaType, tmdbId, externalId, releaseYear, posterUrl, metadata } = result;
    this.title = result.title;
    this.posterUrl = posterUrl;
    this.isPosterChosen = false;
    this.ownFields.clear();
    this.defaults = metadata ?? {};
    this.linkWork({ mediaType, tmdbId, externalId, releaseYear, posterUrl });
    this.changed();
  }

  /** 제목을 직접 입력한다. 고른 작품이 있었으면 연결을 끊는다. */
  setTitle(title: string): void {
    this.title = title;
    if (this.reference) {
      this.reference = undefined;
      this.ownFields.clear();
      this.defaults = {};
      this.detailStatus = 'idle';
      if (!this.isPosterChosen && !this.posterUrl?.startsWith('data:')) {
        this.posterUrl = null;
      }
    }
    this.changed();
  }

  setPoster(url: string | null): void {
    this.posterUrl = url;
    this.isPosterChosen = true;
    this.changed();
  }

  set(values: Partial<Pick<RecordDraft, 'categoryId' | 'rating' | 'watchedDate'>>): void {
    Object.assign(this, values);
    this.changed();
  }

  getField(field: MetadataFieldName): FieldValue {
    return this.ownFields.has(field) ? this.ownFields.get(field) : this.defaults[field];
  }

  setField(field: MetadataFieldName, value: FieldValue): void {
    this.ownFields.set(field, value);
    this.changed();
  }

  async loadDetails(): Promise<void> {
    const { reference } = this;
    if (!reference || getDetailEndpoint(reference) === null) {
      return;
    }
    this.detailStatus = 'loading';
    this.onChange();
    try {
      const details = await getWorkDetails(reference);
      if (this.reference !== reference) {
        return;
      }
      this.defaults = details;
      this.reference = {
        ...reference,
        releaseYear: reference.releaseYear ?? details.releaseYear,
        posterUrl: reference.posterUrl ?? details.posterUrl,
      };
      if (!this.isPosterChosen && !this.posterUrl) {
        this.posterUrl = details.posterUrl;
      }
      this.detailStatus = 'idle';
    } catch {
      if (this.reference !== reference) {
        return;
      }
      this.detailStatus = 'failed';
    }
    this.onChange();
  }

  /** 저장할 수 없으면 이유를 돌려준다. */
  build(): { ok: true; payload: NewRecordPayload } | { ok: false; field: 'title' | 'date' | 'info'; error: string } {
    const { editing, reference, posterUrl } = this;
    const validation = validateNewRecord({
      title: this.title,
      rating: isValidRating(this.rating) ? this.rating : 0,
      watchedDate: this.watchedDate ?? '',
    });
    if (!validation.ok) {
      const { title, watchedDate } = validation.errors;
      return title !== undefined
        ? { ok: false, field: 'title', error: title }
        : { ok: false, field: 'date', error: watchedDate ?? '입력한 내용을 확인해 주세요.' };
    }
    const runtime = this.ownFields.get('runtime');
    if (typeof runtime === 'number' && (!Number.isSafeInteger(runtime) || runtime < 1)) {
      return { ok: false, field: 'info', error: '시간을 1분 이상의 정수로 입력해 주세요.' };
    }
    return {
      ok: true,
      payload: {
        categoryId: this.categoryId,
        ...validation.value,
        posterUrl,
        // 직접 고른 사진은 커서 두 번 저장하지 않는다.
        movie: reference && { ...reference, posterUrl: posterUrl?.startsWith('data:') ? null : posterUrl },
        movieMetadata: reference
          ? Object.fromEntries(getMetadataFieldsFor(reference.mediaType).map((field) => [field, this.getField(field)]))
          // 작품을 연결하지 않은 기록은 저장돼 있던 정보를 유지한다.
          : (editing?.movie === undefined ? editing?.movieMetadata : undefined),
      },
    };
  }

  private linkWork(reference: MovieReference, saved: Partial<MovieMetadata> = {}): void {
    this.reference = reference;
    for (const field of getMetadataFieldsFor(reference.mediaType)) {
      if (saved[field] !== undefined) {
        this.ownFields.set(field, saved[field]);
      }
    }
    if (getMetadataFieldsFor(reference.mediaType).some((field) => !this.ownFields.has(field))) {
      void this.loadDetails();
    }
  }

  private changed(): void {
    this.isDirty = true;
    this.onChange();
  }
}

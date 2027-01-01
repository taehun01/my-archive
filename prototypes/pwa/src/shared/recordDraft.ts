/** 작성 중인 기록 하나. 화면 없이 값, 작품 정보 불러오기, 검증을 맡는다. */
import { getNoteFields } from '../services/recordFields';
import { isValidRating, validateNewRecord } from '../services/validation';
import {
  getDetailEndpoint, getMetadataFieldsFor, getRecordPosterUrl, getWorkDetails, type MetadataFieldName,
} from '../services/workDetails';
import type { MovieMetadata, MovieReference, MovieSearchResult, WorkSeason } from '../types/movie';
import type { ArchiveRecord, CategoryId, NewRecordPayload, Rating, RecordNotes, RecordStatus } from '../types/record';
import { DraftDates } from './draftDates';

type FieldValue = MovieMetadata[MetadataFieldName];

export class RecordDraft {
  readonly editing: ArchiveRecord | null;
  /** 이 기록을 시작한 보고 싶은 작품. 저장하면 담아 둔 목록에서 뺀다. */
  wish: ArchiveRecord | undefined;
  categoryId: CategoryId;
  title = '';
  rating: Rating = 0;
  dates: DraftDates;
  notes: RecordNotes = {};
  /** 고른 작품에 있는 시즌. 작품 정보를 불러온 뒤 채운다. */
  seasons: readonly WorkSeason[] = [];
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
  /** 고른 공연에서 미리 적은 장소. 사용자가 고쳤는지 견준다. */
  private filledPlace: string | undefined;

  constructor(categoryId: CategoryId, date: string | null, editing: ArchiveRecord | null = null) {
    this.categoryId = categoryId;
    this.dates = new DraftDates(categoryId, date);
    this.editing = editing;
  }

  static edit(record: ArchiveRecord): RecordDraft {
    const draft = new RecordDraft(record.categoryId, null, record);
    draft.dates = DraftDates.from(record);
    draft.notes = record.notes ?? {};
    draft.rating = record.rating;
    draft.copyWork(record);
    return draft;
  }

  /** 같은 작품을 별점과 시즌 없이 새 기록으로 시작한다. */
  static again(record: ArchiveRecord, date: string): RecordDraft {
    const draft = new RecordDraft(record.categoryId, date);
    draft.copyWork(record);
    return draft;
  }

  /** 보던 작품을 오늘 다 본 것으로 고친다. */
  static finish(record: ArchiveRecord): RecordDraft {
    const draft = RecordDraft.edit(record);
    draft.dates.setStatus('done');
    return draft;
  }

  /** 담아 둔 작품을 새 기록으로 시작한다. */
  static fromWish(wish: ArchiveRecord, date: string): RecordDraft {
    const draft = RecordDraft.again(wish, date);
    draft.wish = wish;
    return draft;
  }

  /** 작품을 고르는 중에 담아 둔 작품을 골랐다. */
  takeWish(wish: ArchiveRecord): void {
    this.clearWork();
    if (!this.editing) {
      this.notes = { ...this.notes, season: undefined };
      this.fillPlace(null);
    }
    this.reference = undefined;
    this.copyWork(wish);
    this.wish = wish;
    this.changed();
  }

  /** 앞서 고른 작품에서 불러온 것을 버린다. */
  private clearWork(): void {
    this.wish = undefined;
    this.ownFields.clear();
    this.defaults = {};
    this.seasons = [];
    this.detailStatus = 'idle';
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
    const { mediaType, tmdbId, externalId, yes24Id, releaseYear, posterUrl, metadata } = result;
    this.title = result.title;
    this.posterUrl = posterUrl;
    this.isPosterChosen = false;
    this.clearWork();
    this.defaults = metadata ?? {};
    // 고치는 기록에 작품만 다시 연결할 때는 적어 둔 시즌을 지키고, 새 기록은 비운다.
    if (!this.editing) {
      this.notes = { ...this.notes, season: undefined };
      this.fillPlace(result.venue);
    }
    this.linkWork({ mediaType, tmdbId, externalId, yes24Id, releaseYear, posterUrl });
    this.changed();
  }

  /** 비어 있거나 앞서 고른 공연의 공연장이 적힌 장소만 바꾼다. */
  private fillPlace(venue: string | null | undefined): void {
    if (!this.notes.place || this.notes.place === this.filledPlace) {
      this.filledPlace = venue ?? undefined;
      this.notes = { ...this.notes, place: this.filledPlace };
    }
  }

  /** 제목을 직접 입력한다. 고른 작품이 있었으면 연결을 끊는다. */
  setTitle(title: string): void {
    this.title = title;
    this.wish = undefined;
    if (this.reference) {
      if (!this.editing) {
        this.fillPlace(null);
      }
      this.reference = undefined;
      this.clearWork();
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

  setRating(rating: Rating): void {
    this.rating = rating;
    this.changed();
  }

  setCategory(categoryId: CategoryId): void {
    this.categoryId = categoryId;
    this.dates.setCategory(categoryId);
    this.changed();
  }

  setStatus(status: RecordStatus): void {
    this.dates.setStatus(status);
    this.changed();
  }

  setDate(field: 'startDate' | 'endDate', date: string | null): void {
    this.dates[field] = date;
    this.changed();
  }

  setNote<K extends keyof RecordNotes>(field: K, value: RecordNotes[K]): void {
    this.notes = { ...this.notes, [field]: value };
    this.changed();
  }

  /** 시즌의 이름, 포스터, 회차를 채운다. 직접 고른 포스터는 그대로 둔다. */
  pickSeason({ name, posterUrl, episodes }: WorkSeason): void {
    if (posterUrl && !this.isPosterChosen && !this.posterUrl?.startsWith('data:')) {
      this.posterUrl = posterUrl;
    }
    if (episodes) {
      this.ownFields.set('episodes', episodes);
    }
    this.setNote('season', name);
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
      this.seasons = details.seasons ?? [];
      this.reference = {
        ...reference,
        releaseYear: reference.releaseYear ?? details.releaseYear,
        posterUrl: reference.posterUrl ?? details.posterUrl,
      };
      if (!this.isPosterChosen && !this.posterUrl) {
        this.posterUrl = details.posterUrl;
      }
      // 담아 둔 공연으로 시작한 기록은 여기서 처음 공연장을 안다.
      if (!this.editing && details.venue && !this.notes.place) {
        this.fillPlace(details.venue);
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
    const dates = this.dates.build();
    const validation = validateNewRecord({
      title: this.title,
      rating: isValidRating(this.rating) ? this.rating : 0,
      watchedDate: dates.watchedDate ?? '',
    });
    if (!validation.ok) {
      const { title, watchedDate } = validation.errors;
      return title !== undefined
        ? { ok: false, field: 'title', error: title }
        : { ok: false, field: 'date', error: watchedDate ?? '입력한 내용을 확인해 주세요.' };
    }
    const dateError = this.dates.error;
    if (dateError) {
      return { ok: false, field: 'date', error: dateError };
    }
    if ((['runtime', 'episodes', 'pages'] as const).map((field) => this.ownFields.get(field))
      .some((value) => typeof value === 'number' && (!Number.isSafeInteger(value) || value < 1))) {
      return { ok: false, field: 'info', error: '시간, 회차, 쪽수는 1 이상의 정수로 입력해 주세요.' };
    }
    return {
      ok: true,
      payload: {
        categoryId: this.categoryId,
        ...validation.value,
        ...dates,
        notes: this.buildNotes(),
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

  /** 지금 카테고리에 있는 항목만, 빈 칸을 빼고 저장한다. */
  private buildNotes(): RecordNotes | undefined {
    const entries = getNoteFields(this.categoryId)
      .map((field) => [field, this.notes[field]] as const)
      .map(([field, value]) => [field, typeof value === 'string' ? value.trim() : value] as const)
      .filter(([, value]) => value !== undefined && value !== '');
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
  }

  private linkWork(reference: MovieReference, saved: Partial<MovieMetadata> = {}): void {
    this.reference = reference;
    for (const field of getMetadataFieldsFor(reference.mediaType)) {
      if (saved[field] !== undefined) {
        this.ownFields.set(field, saved[field]);
      }
    }
    // 시즌 목록과 공연장은 작품 정보로 저장하지 않으므로, 드라마와 장소가 빈 새 공연 기록은 늘 불러온다.
    const needsVenue = reference.mediaType === 'performance' && !this.editing && !this.notes.place;
    if (reference.mediaType === 'tv' || needsVenue || getMetadataFieldsFor(reference.mediaType).some((field) => !this.ownFields.has(field))) {
      void this.loadDetails();
    }
  }

  private changed(): void {
    this.isDirty = true;
    this.onChange();
  }
}

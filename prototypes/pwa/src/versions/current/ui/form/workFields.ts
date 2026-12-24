/** 폼의 작품 정보 입력란(장르, 상영시간, 저자 등). 작품을 선택했을 때만 보인다. */
import type { MovieMetadata, MovieReference } from '../../../../types/movie';
import {
  ALL_METADATA_FIELDS,
  type MetadataFieldName,
  getDetailEndpoint,
  getMetadataFieldsFor,
  getOverviewHeading,
  getWorkDetails,
} from '../../../../services/workDetails';
import { requireElement, setError } from '../dom';

interface WorkSelection {
  reference: MovieReference;
  /** 사용자가 고쳤거나 이미 저장한 항목. 불러온 정보로 덮어쓰지 않는다. */
  editedFields: Set<MetadataFieldName>;
  defaults?: Partial<MovieMetadata>;
}

interface WorkFieldsHandlers {
  onInput(): void;
  onPosterFound(posterUrl: string): void;
}

const inputIds: Record<MetadataFieldName, string> = {
  genres: 'movie-genres-input',
  runtime: 'movie-runtime-input',
  overview: 'movie-overview-input',
  directors: 'movie-directors-input',
  cast: 'movie-cast-input',
  authors: 'book-authors-input',
  publisher: 'book-publisher-input',
  translators: 'book-translators-input',
  developers: 'game-developers-input',
  publishers: 'game-publishers-input',
};

function readLines(value: string): string[] {
  return value.split('\n').map((line) => line.trim()).filter(Boolean);
}

export class WorkFields {
  private readonly fieldset = requireElement('movie-metadata-fields');
  private readonly linesHint = requireElement('movie-metadata-lines-hint');
  private readonly overviewLabel = requireElement('movie-overview-label');
  private readonly runtimeLabel = document.querySelector('label[for="movie-runtime-input"]')!;
  private readonly status = requireElement('movie-metadata-status');
  private readonly retryBtn = requireElement('retry-movie-metadata-btn');
  private readonly runtime = requireElement<HTMLInputElement>(inputIds.runtime);
  private readonly runtimeError = requireElement('movie-runtime-error');
  private readonly inputs = new Map(ALL_METADATA_FIELDS.map((field) => [
    field,
    {
      wrapper: requireElement('meta-field-' + field),
      input: requireElement<HTMLInputElement | HTMLTextAreaElement>(inputIds[field]),
    },
  ]));
  private readonly handlers: WorkFieldsHandlers;
  private selection: WorkSelection | undefined;

  constructor(handlers: WorkFieldsHandlers) {
    this.handlers = handlers;
    for (const [field, { input }] of this.inputs) {
      input.addEventListener('input', () => {
        this.selection?.editedFields.add(field);
        if (field === 'runtime') {
          setError(this.runtimeError, null, this.runtime);
        }
        handlers.onInput();
      });
    }
    this.retryBtn.addEventListener('click', () => {
      if (this.selection) {
        void this.loadDetails(this.selection);
      }
    });
  }

  /** 선택한 작품. 상세 정보를 불러오면 개봉 연도와 포스터가 채워진다. */
  get reference(): MovieReference | undefined {
    return this.selection?.reference;
  }

  reset(): void {
    this.selection = undefined;
    this.fieldset.hidden = true;
    this.status.textContent = '';
    this.retryBtn.hidden = true;
    for (const { input } of this.inputs.values()) {
      input.value = '';
    }
    setError(this.runtimeError, null, this.runtime);
  }

  /** saved는 기록에 저장된 값, defaults는 검색 결과에 함께 온 값이다. */
  open(
    reference: MovieReference,
    { saved, defaults }: { saved?: Partial<MovieMetadata>; defaults?: Partial<MovieMetadata> },
  ): void {
    const selection: WorkSelection = { reference, editedFields: new Set(), defaults };
    this.selection = selection;
    this.showFields(reference);
    if (defaults) {
      this.fillInputs(defaults);
    }
    if (saved) {
      this.fillInputs(saved);
      for (const field of ALL_METADATA_FIELDS) {
        if (saved[field] !== undefined) {
          selection.editedFields.add(field);
        }
      }
    }
    if (getMetadataFieldsFor(reference.mediaType).some((field) => !selection.editedFields.has(field))) {
      void this.loadDetails(selection);
    }
  }

  /** 작품 유형에 맞는 항목만 읽는다. 고치지 않은 항목은 불러온 값을 쓴다. */
  read(): Partial<MovieMetadata> | undefined {
    if (!this.selection) {
      return undefined;
    }
    const { editedFields, defaults, reference } = this.selection;
    return Object.fromEntries(getMetadataFieldsFor(reference.mediaType).map((field) => [
      field,
      editedFields.has(field) ? this.readInput(field) : defaults?.[field],
    ]));
  }

  validateRuntime(): boolean {
    const { validity, value, valueAsNumber } = this.runtime;
    const invalid = this.selection !== undefined
      && getMetadataFieldsFor(this.selection.reference.mediaType).includes('runtime')
      && (validity.badInput || (value !== '' && (!Number.isSafeInteger(valueAsNumber) || valueAsNumber < 1)));
    setError(this.runtimeError, invalid ? '시간을 1분 이상의 정수로 입력해 주세요.' : null, this.runtime);
    return !invalid;
  }

  focusRuntime(): void {
    this.runtime.focus();
  }

  private readInput(field: MetadataFieldName): string | number | null | string[] {
    const { value } = this.inputs.get(field)!.input;
    if (field === 'runtime') {
      return value === '' ? null : this.runtime.valueAsNumber;
    }
    return field === 'overview' || field === 'publisher' ? value.trim() : readLines(value);
  }

  private showFields({ mediaType }: MovieReference): void {
    const active = getMetadataFieldsFor(mediaType);
    this.fieldset.hidden = false;
    for (const [field, { wrapper }] of this.inputs) {
      wrapper.hidden = !active.includes(field);
    }
    this.overviewLabel.textContent = getOverviewHeading(mediaType);
    this.linesHint.textContent = mediaType === 'book'
      ? '저자, 번역은 한 줄에 하나씩 입력하세요.'
      : mediaType === 'game'
        ? '장르, 개발사, 배급사는 한 줄에 하나씩 입력하세요.'
        : '장르, 감독, 주요 출연진은 한 줄에 하나씩 입력하세요.';
    this.runtimeLabel.textContent = mediaType === 'tv' ? '회당 시간(분)' : '상영시간(분)';
  }

  private fillInputs(metadata: Partial<MovieMetadata>): void {
    for (const [field, { input }] of this.inputs) {
      const value = metadata[field];
      if (value !== undefined && !this.selection?.editedFields.has(field)) {
        input.value = Array.isArray(value) ? value.join('\n') : String(value ?? '');
      }
    }
  }

  private async loadDetails(selection: WorkSelection): Promise<void> {
    if (getDetailEndpoint(selection.reference) === null) {
      return;
    }
    this.retryBtn.hidden = true;
    this.status.textContent = '작품 정보를 불러오는 중입니다.';
    try {
      const details = await getWorkDetails(selection.reference);
      if (this.selection !== selection) {
        return;
      }
      selection.defaults = details;
      selection.reference = {
        ...selection.reference,
        releaseYear: selection.reference.releaseYear ?? details.releaseYear,
        posterUrl: selection.reference.posterUrl ?? details.posterUrl,
      };
      if (details.posterUrl) {
        this.handlers.onPosterFound(details.posterUrl);
      }
      this.fillInputs(details);
      this.status.textContent = '';
    } catch {
      if (this.selection === selection) {
        this.status.textContent = '작품 정보를 불러오지 못했습니다. 직접 입력하거나 다시 시도할 수 있어요.';
        this.retryBtn.hidden = false;
      }
    }
  }
}

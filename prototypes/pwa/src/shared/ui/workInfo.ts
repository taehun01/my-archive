/** 작품 정보: 상세 화면의 표시(불러오기 포함)와 폼의 수정란. */
import '../styles/workInfo.css';
import { h } from '../dom';
import type { RecordDraft } from '../recordDraft';
import {
  getMetadataFieldsFor, getOverviewHeading, getWorkDetails, getWorkFacts, hasMissingDetails, mergeMetadata, type MetadataFieldName,
} from '../../services/workDetails';
import { createBookCredit } from './bookCredit';
import { createPerformanceCredit } from './performanceCredit';
import type { MovieMetadata } from '../../types/movie';
import type { ArchiveRecord } from '../../types/record';

export function createWorkInfo(record: ArchiveRecord): HTMLElement {
  const element = h('div', { class: 'work-info' });
  const mediaType = record.movie?.mediaType;
  const render = (metadata: Partial<MovieMetadata> | undefined, note: Node | null = null): void => {
    const facts = getWorkFacts(metadata, mediaType).filter(([, value]) => value);
    element.replaceChildren(...[
      facts.length > 0 && h('dl', { class: 'work-facts' },
        ...facts.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value)))),
      metadata?.overview && h('section', { class: 'work-overview' },
        h('h3', {}, getOverviewHeading(mediaType)), h('p', {}, metadata.overview)),
      note,
      record.movie?.yes24Id !== undefined && createBookCredit(record.movie.yes24Id),
      mediaType === 'performance' && createPerformanceCredit(record.movie?.externalId),
    ].filter((part): part is HTMLElement => Boolean(part)));
  };
  const load = async (): Promise<void> => {
    render(record.movieMetadata, h('p', { class: 'work-loading', role: 'status' }, '작품 정보를 가져오고 있어요'));
    try {
      render(mergeMetadata(record.movieMetadata, await getWorkDetails(record.movie!)));
    } catch {
      render(record.movieMetadata, h('p', { class: 'work-failed', role: 'status' }, '작품 정보를 가져오지 못했어요. ',
        h('button', { class: 'text-btn', onclick: () => void load() }, '다시 시도')));
    }
  };
  if (hasMissingDetails(record)) {
    void load();
  } else {
    render(record.movieMetadata);
  }
  return element;
}

const labels: Record<MetadataFieldName, string> = {
  genres: '장르', runtime: '상영시간(분)', overview: '줄거리', directors: '감독', cast: '주요 출연진',
  authors: '저자', publisher: '출판사', translators: '번역', developers: '개발사', publishers: '배급사',
  episodes: '회차', pages: '쪽수',
};

const numberFields: ReadonlySet<MetadataFieldName> = new Set(['runtime', 'episodes', 'pages']);

function toText(value: MovieMetadata[MetadataFieldName]): string {
  return Array.isArray(value) ? value.join(', ') : String(value ?? '');
}

/** 검색으로 고른 작품의 정보를 고치는 접힌 영역. 직접 입력한 작품이면 비어 있다. */
export class WorkInfoFields {
  readonly element = h('details', { class: 'work-fields' });
  private readonly draft: RecordDraft;
  private readonly inputs = new Map<MetadataFieldName, HTMLInputElement | HTMLTextAreaElement>();
  private readonly status = h('p', { class: 'hint', role: 'status' });
  private shown: string | undefined;

  constructor(draft: RecordDraft) {
    this.draft = draft;
    this.update();
  }

  /** 작품이 바뀌었거나 정보를 불러왔을 때 부른다. 입력 중인 칸은 건드리지 않는다. */
  update(): void {
    const { reference, detailStatus } = this.draft;
    this.element.hidden = !reference;
    if (!reference) {
      this.shown = undefined;
      return;
    }
    const key = `${reference.mediaType}:${reference.tmdbId ?? reference.externalId}`;
    if (key !== this.shown) {
      this.shown = key;
      this.build();
    }
    for (const [field, input] of this.inputs) {
      if (document.activeElement !== input) {
        input.value = toText(this.draft.getField(field));
      }
    }
    this.status.replaceChildren(...(detailStatus === 'loading' ? ['작품 정보를 가져오고 있어요']
      : detailStatus === 'failed' ? ['작품 정보를 가져오지 못했어요. ',
        h('button', { class: 'text-btn', onclick: () => void this.draft.loadDetails() }, '다시 시도')] : []));
  }

  private build(): void {
    const mediaType = this.draft.reference?.mediaType;
    this.inputs.clear();
    const rows = getMetadataFieldsFor(mediaType).map((field) => {
      const isNumber = numberFields.has(field);
      const input = field === 'overview'
        ? h('textarea', { class: 'field-input', rows: 4 })
        : h('input', { class: 'field-input', type: isNumber ? 'number' : 'text', inputmode: isNumber ? 'numeric' : 'text', min: isNumber ? '1' : '', autocomplete: 'off' });
      input.addEventListener('input', () => this.draft.setField(field, this.read(field, input.value)));
      this.inputs.set(field, input);
      const label = field === 'overview' ? getOverviewHeading(mediaType)
        : field === 'runtime' && mediaType === 'tv' ? '회당 시간(분)' : labels[field];
      return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input);
    });
    this.element.replaceChildren(h('summary', {}, '작품 정보 고치기'), this.status,
      h('p', { class: 'hint' }, '여러 명이나 여러 장르는 쉼표로 나눠 적어 주세요.'), ...rows);
  }

  private read(field: MetadataFieldName, value: string): MovieMetadata[MetadataFieldName] {
    if (numberFields.has(field)) {
      return value === '' ? null : Number(value);
    }
    return field === 'overview' || field === 'publisher'
      ? value.trim()
      : value.split(',').map((name) => name.trim()).filter(Boolean);
  }
}

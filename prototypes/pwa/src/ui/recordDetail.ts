/** 기록 상세 화면: 작품 정보 표시와 불러오기, 삭제 확인. */
import type { ArchiveRecord } from '../types/record';
import type { MediaType, MovieMetadata, MovieReference } from '../types/movie';
import {
  getDetailEndpoint,
  getMetadataFieldsFor,
  getOverviewHeading,
  getWorkDetails,
  mergeMetadata,
} from '../services/workDetails';
import { requireElement, setError, showView } from './dom';
import type { OpenRecord } from './recordList';
import { buildRecordMeta, getRecordPosterUrl, setMoviePoster, setRecordTitle } from './recordView';

interface RecordDetailHandlers {
  onBack(closed: OpenRecord | null): void;
  onEdit(record: ArchiveRecord): void;
  /** 삭제하지 못하면 표시할 오류 문구를 돌려준다. */
  onDelete(record: ArchiveRecord): string | null;
}

function getFacts(metadata?: Partial<MovieMetadata>, mediaType?: MediaType): [string, string | undefined][] {
  if (mediaType === 'book') {
    return [
      ['저자', metadata?.authors?.join(', ')],
      ['출판사', metadata?.publisher],
      ['번역', metadata?.translators?.join(', ')],
    ];
  }
  if (mediaType === 'game') {
    return [
      ['장르', metadata?.genres?.join(', ')],
      ['개발사', metadata?.developers?.join(', ')],
      ['배급사', metadata?.publishers?.join(', ')],
    ];
  }
  return [
    ['장르', metadata?.genres?.join(', ')],
    [mediaType === 'tv' ? '회당 시간' : '상영시간', metadata?.runtime ? metadata.runtime + '분' : ''],
    ['감독', metadata?.directors?.join(', ')],
    ['주요 출연진', metadata?.cast?.join(', ')],
  ];
}

export class RecordDetail {
  private readonly poster = requireElement('record-detail-poster');
  private readonly title = requireElement('record-detail-title');
  private readonly personal = requireElement('record-detail-personal');
  private readonly deleteBtn = requireElement('delete-record-btn');
  private readonly confirmBox = requireElement('delete-confirm-box');
  private readonly error = requireElement('detail-error');
  private readonly status = requireElement('record-detail-status');
  private readonly retryBtn = requireElement('retry-record-detail-btn');
  private readonly facts = requireElement('record-detail-facts');
  private readonly overview = requireElement('record-detail-overview');
  private readonly overviewHeading = requireElement('record-overview-heading');
  private readonly overviewText = requireElement('record-overview-text');
  private current: OpenRecord | null = null;

  constructor(handlers: RecordDetailHandlers) {
    const confirmBtn = requireElement('confirm-delete-btn');

    requireElement('back-to-list-btn').addEventListener('click', () => {
      const closed = this.current;
      this.current = null;
      handlers.onBack(closed);
    });
    requireElement('edit-record-btn').addEventListener('click', () => {
      if (this.current) {
        handlers.onEdit(this.current.record);
      }
    });
    this.deleteBtn.addEventListener('click', () => {
      setError(this.error, null);
      this.confirmBox.hidden = false;
      confirmBtn.focus();
    });
    requireElement('cancel-delete-btn').addEventListener('click', () => {
      this.confirmBox.hidden = true;
      this.deleteBtn.focus();
    });
    confirmBtn.addEventListener('click', () => {
      if (!this.current) {
        return;
      }
      const error = handlers.onDelete(this.current.record);
      if (error !== null) {
        setError(this.error, error);
        this.confirmBox.hidden = true;
        return;
      }
      this.current = null;
    });
    this.retryBtn.addEventListener('click', () => {
      if (this.current?.record.movie) {
        void this.loadDetails(this.current, this.current.record.movie);
      }
    });
  }

  get openRecord(): OpenRecord | null {
    return this.current;
  }

  open(openRecord: OpenRecord): void {
    this.current = openRecord;
    const { record, poster } = openRecord;
    const posterUrl = poster?.querySelector('img')?.getAttribute('src') ?? getRecordPosterUrl(record);
    setRecordTitle(this.title, record.title, record.movie?.releaseYear);
    setMoviePoster(this.poster, posterUrl);
    this.poster.hidden = !posterUrl && record.movie === undefined;
    this.personal.replaceChildren(buildRecordMeta(record, true));
    this.confirmBox.hidden = true;
    setError(this.error, null);
    this.status.textContent = '';
    this.retryBtn.hidden = true;
    this.renderMetadata(record.movieMetadata, record.movie?.mediaType);
    showView('detail');
    this.title.focus({ preventScroll: true });

    if (
      record.movie
      && getDetailEndpoint(record.movie) !== null
      && getMetadataFieldsFor(record.movie.mediaType).some((field) => record.movieMetadata?.[field] === undefined)
    ) {
      void this.loadDetails(openRecord, record.movie);
    }
  }

  private async loadDetails(openRecord: OpenRecord, reference: MovieReference): Promise<void> {
    this.retryBtn.hidden = true;
    this.status.textContent = '작품 정보를 불러오는 중입니다.';
    try {
      const details = await getWorkDetails(reference);
      if (this.current !== openRecord) {
        return;
      }
      const { record, poster, title } = openRecord;
      const releaseYear = reference.releaseYear ?? details.releaseYear;
      const posterUrl = getRecordPosterUrl(record) ?? details.posterUrl;
      setRecordTitle(this.title, record.title, releaseYear);
      setMoviePoster(this.poster, posterUrl);
      if (title) {
        setRecordTitle(title, record.title, releaseYear);
      }
      if (poster) {
        setMoviePoster(poster, posterUrl);
      }
      this.renderMetadata(mergeMetadata(record.movieMetadata, details), reference.mediaType);
      this.status.textContent = this.facts.hidden && this.overview.hidden
        ? '등록된 작품 정보가 없습니다.'
        : '';
    } catch {
      if (this.current === openRecord) {
        this.status.textContent = '작품 정보를 불러오지 못했습니다.';
        this.retryBtn.hidden = false;
      }
    }
  }

  private renderMetadata(metadata?: Partial<MovieMetadata>, mediaType?: MediaType): void {
    const rows = getFacts(metadata, mediaType)
      .filter(([, value]) => value)
      .map(([label, value]) => {
        const row = document.createElement('div');
        const term = document.createElement('dt');
        const content = document.createElement('dd');
        term.textContent = label;
        content.textContent = value ?? '';
        row.append(term, content);
        return row;
      });
    this.facts.replaceChildren(...rows);
    this.facts.hidden = rows.length === 0;
    this.overviewHeading.textContent = getOverviewHeading(mediaType);
    this.overviewText.textContent = metadata?.overview ?? '';
    this.overview.hidden = !metadata?.overview;
  }
}

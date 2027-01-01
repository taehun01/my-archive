/** 카테고리마다 어떤 날짜와 항목을 적는지. */
import { formatDate, formatFullDate } from '../shared/dates';
import type { ArchiveRecord, CategoryId, RecordNotes, RecordStatus } from '../types/record';

/** single: 날짜 하나와 중단했는지, period: 상태와 시작일·종료일, ending: period와 같지만 완료를 엔딩으로 말한다 */
export type DateMode = 'single' | 'period' | 'ending';
export type NoteField = keyof RecordNotes;

interface CategoryFields {
  readonly dates: DateMode;
  readonly notes: readonly NoteField[];
  readonly labels?: Partial<Record<NoteField, string>>;
  /** 보는 중일 때, 다 봤을 때 부르는 말. */
  readonly watching?: string;
  readonly finish?: string;
  /** 상태로 골라 볼 때 제목 아래에 적는 말: [작품 수 뒤에 붙는 말, 없을 때 '작품' 앞에 붙는 말] */
  readonly messages?: Record<RecordStatus, readonly [string, string]>;
  /** 본 곳에서 적지 않고 고를 수 있는 이름. */
  readonly watchedOn?: readonly string[];
}

const services = ['넷플릭스', '티빙', '웨이브', '쿠팡플레이', '디즈니+', '왓챠', '유튜브'];
const series: CategoryFields = { dates: 'period', notes: ['season', 'watchedOn', 'review'], watchedOn: ['TV', ...services] };
const fields = new Map<CategoryId, CategoryFields>([
  ['movie', { dates: 'single', notes: ['watchedOn', 'place', 'seat', 'price', 'quote', 'review'], watchedOn: ['극장', 'TV', ...services] }],
  ['drama', series],
  ['animation', { ...series, watchedOn: ['극장', 'TV', ...services.slice(0, -1), '라프텔', '유튜브'] }],
  ['program', series],
  ['book', {
    dates: 'period', notes: ['place', 'price', 'quote', 'review'], labels: { place: '구매처', quote: '인상 깊은 구절' },
    watching: '읽는 중', finish: '다 읽었어요',
    messages: { watching: ['를 읽는 중이에요', '읽는 중인'], done: ['를 다 읽었어요', '다 읽은'], dropped: ['를 읽다 말았어요', '읽다 만'] },
  }],
  ['game', {
    dates: 'ending', notes: ['place', 'price', 'review'], labels: { place: '구매처' },
    watching: '하는 중', finish: '엔딩 봤어요',
    messages: { watching: ['를 하는 중이에요', '하는 중인'], done: ['의 엔딩을 봤어요', '엔딩을 본'], dropped: ['를 하다 말았어요', '하다 만'] },
  }],
  ['performance', { dates: 'single', notes: ['place', 'seat', 'price', 'review'] }],
  ['concert', { dates: 'single', notes: ['place', 'seat', 'price', 'setlist', 'review'] }],
]);
/** 직접 만든 카테고리. */
const custom: CategoryFields = { dates: 'single', notes: ['place', 'review'] };

const noteLabels: Record<NoteField, string> = {
  season: '시즌', watchedOn: '본 곳', place: '장소', seat: '좌석', price: '금액', quote: '명대사', setlist: '셋리스트', review: '감상평',
};
const statusMessages: NonNullable<CategoryFields['messages']> = {
  watching: ['를 보는 중이에요', '보는 중인'], done: ['를 다 봤어요', '다 본'], dropped: ['를 보다 말았어요', '보다 만'],
};

export function getDateMode(categoryId: CategoryId): DateMode {
  return (fields.get(categoryId) ?? custom).dates;
}

export function getNoteFields(categoryId: CategoryId): readonly NoteField[] {
  return (fields.get(categoryId) ?? custom).notes;
}

export function getNoteLabel(field: NoteField, categoryId: CategoryId): string {
  return fields.get(categoryId)?.labels?.[field] ?? noteLabels[field];
}

export function getWatchedOnChoices(categoryId: CategoryId): readonly string[] {
  return fields.get(categoryId)?.watchedOn ?? [];
}

/** categoryId가 'all'이면 여러 카테고리다. 아래 함수들도 같다. */
export function getStatusLabel(status: RecordStatus, categoryId: CategoryId | 'all'): string {
  return status === 'watching' ? getWatchingLabel(categoryId)
    : status === 'dropped' ? '중단' : categoryId === 'game' ? '엔딩 봄' : '완료';
}

export function getWatchingLabel(categoryId: CategoryId | 'all'): string {
  return fields.get(categoryId)?.watching ?? '보는 중';
}

/** 보던 작품을 다 봤을 때 누르는 버튼의 이름. */
export function getFinishLabel(categoryId: CategoryId): string {
  return fields.get(categoryId)?.finish ?? '다 봤어요';
}

/** 상태로 골라 볼 때 제목 아래에 적는 말. */
export function getStatusMessage(status: RecordStatus, categoryId: CategoryId | 'all', count: number): string {
  const [some, none] = (fields.get(categoryId)?.messages ?? statusMessages)[status];
  return count === 0 ? `${none} 작품이 없어요` : `작품 ${count.toLocaleString('ko-KR')}개${some}`;
}

/** 보는 중이라 '다 봤어요'로 끝낼 수 있는지. 날짜 하나만 적는 카테고리에는 보는 중이 없다. */
export function isInProgress({ status, categoryId }: ArchiveRecord): boolean {
  return status === 'watching' && getDateMode(categoryId) !== 'single';
}

/** 완료처럼 당연한 상태는 비워 둔다. */
export function getStatusNote(record: ArchiveRecord): string {
  const { status } = readPeriod(record);
  const usual: RecordStatus = getDateMode(record.categoryId) === 'ending' ? 'watching' : 'done';
  return status === usual ? '' : getStatusLabel(status, record.categoryId);
}

/** '4월 12일 ~ 4월 16일', '4월 12일부터', '2025년 4월 16일 수요일' */
export function formatPeriod(record: ArchiveRecord): string {
  const { startDate, endDate } = readPeriod(record);
  if (startDate && endDate && startDate !== endDate) {
    return `${formatDate(startDate)} ~ ${formatDate(endDate)}`;
  }
  const date = endDate ?? startDate;
  if (!date) {
    return '날짜를 남기지 않았어요';
  }
  return !endDate && getDateMode(record.categoryId) === 'period' ? `${formatDate(date)}부터` : formatFullDate(date);
}

/** 날짜와 상태를 한 줄로. */
export function summarizePeriod(record: ArchiveRecord): string {
  return [formatPeriod(record), getStatusNote(record)].filter(Boolean).join(' · ');
}

export interface RecordPeriod {
  readonly status: RecordStatus;
  readonly startDate: string | null;
  /** 날짜를 하나만 적는 카테고리에서는 감상한 날. */
  readonly endDate: string | null;
}

/** 상태가 생기기 전에 저장한 기록은 날짜 하나를 게임은 시작일로, 나머지는 종료일로 읽는다. */
export function readPeriod({ categoryId, watchedDate, status, startDate = null, endDate = null }: ArchiveRecord): RecordPeriod {
  const mode = getDateMode(categoryId);
  if (mode !== 'single' && status) {
    return { status, startDate, endDate };
  }
  return mode === 'ending'
    ? { status: 'watching', startDate: watchedDate, endDate: null }
    : { status: status === 'dropped' ? 'dropped' : 'done', startDate: null, endDate: watchedDate };
}

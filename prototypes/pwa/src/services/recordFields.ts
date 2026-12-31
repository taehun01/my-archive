/** 카테고리마다 어떤 날짜와 항목을 적는지. */
import type { ArchiveRecord, CategoryId, RecordNotes, RecordStatus } from '../types/record';

/** single: 날짜 하나, period: 상태와 시작일·종료일, ending: 시작일과 엔딩을 봤을 때의 종료일 */
export type DateMode = 'single' | 'period' | 'ending';
export type NoteField = keyof RecordNotes;

interface CategoryFields {
  readonly dates: DateMode;
  readonly notes: readonly NoteField[];
  /** 보는 중일 때 부르는 말. */
  readonly watching?: string;
  readonly place?: string;
}

const series: CategoryFields = { dates: 'period', notes: ['season', 'review'], watching: '보는 중' };
const stage: CategoryFields = { dates: 'single', notes: ['place', 'seat', 'price', 'review'] };
const fields = new Map<CategoryId, CategoryFields>([
  ['movie', { dates: 'single', notes: ['place', 'seat', 'price', 'quote', 'review'] }],
  ['drama', series],
  ['animation', series],
  ['program', series],
  ['book', { dates: 'period', notes: ['place', 'price', 'review'], watching: '읽는 중', place: '구매처' }],
  ['game', { dates: 'ending', notes: ['place', 'price', 'review'], place: '구매처' }],
  ['performance', stage],
  ['concert', stage],
]);
/** 직접 만든 카테고리. */
const custom: CategoryFields = { dates: 'single', notes: ['place', 'review'] };

const noteLabels: Record<NoteField, string> = {
  season: '시즌', place: '장소', seat: '좌석', price: '금액', quote: '명대사', review: '감상평',
};

export function getDateMode(categoryId: CategoryId): DateMode {
  return (fields.get(categoryId) ?? custom).dates;
}

export function getNoteFields(categoryId: CategoryId): readonly NoteField[] {
  return (fields.get(categoryId) ?? custom).notes;
}

export function getNoteLabel(field: NoteField, categoryId: CategoryId): string {
  return (field === 'place' && fields.get(categoryId)?.place) || noteLabels[field];
}

export function getStatusLabel(status: RecordStatus, categoryId: CategoryId): string {
  return status === 'watching' ? fields.get(categoryId)?.watching ?? '보는 중' : status === 'done' ? '완료' : '중단';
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
    : { status: 'done', startDate: null, endDate: watchedDate };
}

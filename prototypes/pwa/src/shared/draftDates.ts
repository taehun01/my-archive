/** 작성 중인 기록의 날짜와 상태. 카테고리에 따라 적는 날짜가 달라진다. */
import { type DateMode, getDateMode, readPeriod } from '../services/recordFields';
import type { ArchiveRecord, CategoryId, NewRecordPayload, RecordStatus } from '../types/record';
import { today } from './dates';

export class DraftDates {
  mode: DateMode;
  /** 날짜를 하나만 적는 카테고리에서는 done이나 dropped다. */
  status: RecordStatus;
  startDate: string | null = null;
  /** 날짜를 하나만 적는 카테고리에서는 감상한 날. */
  endDate: string | null = null;

  constructor(categoryId: CategoryId, date: string | null) {
    this.mode = getDateMode(categoryId);
    this.status = this.mode === 'ending' ? 'watching' : 'done';
    this[this.mode === 'ending' ? 'startDate' : 'endDate'] = date;
  }

  static from(record: ArchiveRecord): DraftDates {
    return Object.assign(new DraftDates(record.categoryId, null), readPeriod(record));
  }

  /** 적어 둔 날짜를 새 카테고리에 맞는 자리로 옮긴다. */
  setCategory(categoryId: CategoryId): void {
    const mode = getDateMode(categoryId);
    if (mode === this.mode) {
      return;
    }
    if (this.status === 'dropped') {
      // 중단은 어느 카테고리에나 있으므로 지킨다.
      if (mode === 'single') {
        this.endDate ??= this.startDate;
      }
    } else if (mode === 'ending') {
      this.startDate ??= this.endDate;
      this.endDate = null;
      this.status = 'watching';
    } else if (this.mode === 'ending' || mode === 'single') {
      this.endDate ??= this.startDate;
      this.status = 'done';
    }
    this.mode = mode;
  }

  setStatus(status: RecordStatus): void {
    if (status === 'watching') {
      this.startDate ??= today();
    } else if (this.status === 'watching') {
      this.endDate ??= today();
    }
    this.status = status;
  }

  /** 저장할 값. watchedDate는 정렬과 표시에 쓰는 대표 날짜다. */
  build(): Pick<NewRecordPayload, 'watchedDate' | 'status' | 'startDate' | 'endDate'> {
    if (this.mode === 'single') {
      // 중단했을 때만 상태를 저장한다.
      return { watchedDate: this.endDate, ...(this.status === 'dropped' ? { status: 'dropped', startDate: null, endDate: null } : {}) };
    }
    const { status, startDate } = this;
    const endDate = status === 'watching' ? null : this.endDate;
    return { watchedDate: endDate ?? startDate, status, startDate, endDate };
  }

  get error(): string | null {
    const { startDate, endDate } = this.build();
    return startDate && endDate && endDate < startDate ? '끝난 날이 시작한 날보다 빨라요. 날짜를 확인해 주세요.' : null;
  }
}

import type { MovieMetadata, MovieReference } from './movie';

export type CategoryId = string;

export interface Category {
  readonly id: CategoryId;
  readonly label: string;
  readonly icon: string;
  /** 아이콘 색 id. 없으면 아이콘 모양의 기본색을 쓴다. */
  readonly color?: string;
  /** 직접 고른 배경 조합 id. 없으면 아이콘 색을 따른다. */
  readonly background?: string;
}

/** 높은 점수부터. 0점은 아직 매기지 않은 것이다. */
export const RATINGS = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5, 0] as const;
export type Rating = typeof RATINGS[number];

export type RecordStatus = 'watching' | 'done' | 'dropped';

/** 카테고리마다 적는 항목은 services/recordFields.ts에서 정한다. */
export interface RecordNotes {
  readonly season?: string;
  /** 본 곳(극장, 넷플릭스 등). 장소는 그곳의 이름이나 위치다. */
  readonly watchedOn?: string;
  readonly place?: string;
  readonly seat?: string;
  /** 원 */
  readonly price?: number;
  /** 명대사나 책의 인상 깊은 구절. */
  readonly quote?: string;
  /** 한 줄에 한 곡. */
  readonly setlist?: string;
  readonly review?: string;
}

export const SORT_ORDERS = ['recent', 'oldest', 'added', 'title', 'release', 'rating'] as const;
export type SortOrder = typeof SORT_ORDERS[number];

export interface ArchiveRecord {
  readonly id: string;
  readonly categoryId: CategoryId;
  readonly title: string;
  readonly rating: Rating;
  /** 정렬과 표시에 쓰는 대표 날짜. 기간을 적는 기록은 종료일, 없으면 시작일이다. */
  readonly watchedDate: string | null;
  readonly createdAt: string;
  /** 날짜를 하나만 적는 카테고리에서는 중단했을 때만 있다. */
  readonly status?: RecordStatus;
  readonly startDate?: string | null;
  readonly endDate?: string | null;
  readonly notes?: RecordNotes;
  readonly posterUrl?: string | null;
  readonly movie?: MovieReference;
  readonly movieMetadata?: Partial<MovieMetadata>;
}

export interface NewRecordDraft {
  readonly title: string;
  readonly rating: number | null;
  readonly watchedDate: string;
}

export type NewRecordPayload = Omit<ArchiveRecord, 'id' | 'createdAt'>;

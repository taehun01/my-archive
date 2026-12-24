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

export type Rating = 0 | 1 | 2 | 3 | 4 | 5;

export type SortOrder = 'recent' | 'rating';

export interface ArchiveRecord {
  readonly id: string;
  readonly categoryId: CategoryId;
  readonly title: string;
  readonly rating: Rating;
  readonly watchedDate: string | null;
  readonly createdAt: string;
  readonly posterUrl?: string | null;
  readonly movie?: MovieReference;
  readonly movieMetadata?: Partial<MovieMetadata>;
}

export interface NewRecordDraft {
  readonly title: string;
  readonly rating: number | null;
  readonly watchedDate: string;
}

export interface NewRecordPayload {
  readonly categoryId: CategoryId;
  readonly title: string;
  readonly rating: Rating;
  readonly watchedDate: string | null;
  readonly posterUrl?: string | null;
  readonly movie?: MovieReference;
  readonly movieMetadata?: Partial<MovieMetadata>;
}

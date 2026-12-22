export type CategoryId = 'movie';

export interface Category {
  readonly id: CategoryId;
  readonly label: string;
}

export type Rating = 1 | 2 | 3 | 4 | 5;

export interface ArchiveRecord {
  readonly id: string;
  readonly categoryId: CategoryId;
  readonly title: string;
  readonly rating: Rating;
  readonly watchedDate: string | null;
  readonly createdAt: string;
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
}

export const DEFAULT_MOVIE_CATEGORY: Category = {
  id: 'movie',
  label: '영화',
};

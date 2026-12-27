import type { NewRecordDraft, Rating } from '../types/record';

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface RecordValidationErrors {
  title?: string;
  rating?: string;
  watchedDate?: string;
}

export type RecordValidationResult =
  | {
      ok: true;
      value: {
        title: string;
        rating: Rating;
        watchedDate: string | null;
      };
    }
  | {
      ok: false;
      errors: RecordValidationErrors;
    };

export function isValidRating(value: unknown): value is Rating {
  return (
    typeof value === 'number' &&
    Number.isInteger(value * 2) &&
    value >= 0 &&
    value <= 5
  );
}

/**
 * Validates YYYY-MM-DD format and ensures the date exists on the calendar
 * (e.g. rejects 2026-02-31 or 2026-02-29 while accepting 2024-02-29).
 */
export function isValidCalendarDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (match === null) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

export function validateNewRecord(draft: NewRecordDraft): RecordValidationResult {
  const errors: RecordValidationErrors = {};
  const trimmedTitle = draft.title.trim();

  if (trimmedTitle.length === 0) {
    errors.title = '작품 제목을 입력해 주세요.';
  }

  const normalizedRating = draft.rating === null ? 0 : draft.rating;
  if (!isValidRating(normalizedRating)) {
    errors.rating = '별점을 0점에서 5점 사이로 선택해 주세요.';
  }

  const trimmedDate = draft.watchedDate.trim();
  let watchedDate: string | null = null;
  if (trimmedDate.length > 0) {
    if (!isValidCalendarDate(trimmedDate)) {
      errors.watchedDate = '올바른 감상 날짜를 입력해 주세요.';
    } else {
      watchedDate = trimmedDate;
    }
  }

  if (
    errors.title !== undefined ||
    errors.rating !== undefined ||
    errors.watchedDate !== undefined
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      title: trimmedTitle,
      rating: normalizedRating as Rating,
      watchedDate,
    },
  };
}

import type { ArchiveRecord, CategoryId, SortOrder } from '../types/record';

function compareByRecent(
  a: { record: ArchiveRecord; index: number },
  b: { record: ArchiveRecord; index: number },
): number {
  const dateA = a.record.watchedDate;
  const dateB = b.record.watchedDate;

  if (dateA !== null && dateB !== null) {
    const dateDiff = dateB.localeCompare(dateA);
    if (dateDiff !== 0) {
      return dateDiff;
    }
  } else if (dateA !== null) {
    return -1;
  } else if (dateB !== null) {
    return 1;
  }

  return b.index - a.index;
}

/** 최근순은 감상 날짜순이고 날짜 없는 기록은 뒤에 온다. 점수나 날짜가 같으면 나중에 저장한 기록이 앞선다. */
export function sortRecords(records: readonly ArchiveRecord[], sortOrder: SortOrder): ArchiveRecord[] {
  const indexed = records.map((record, index) => ({ record, index }));
  indexed.sort((a, b) => {
    if (sortOrder === 'rating') {
      const ratingDiff = b.record.rating - a.record.rating;
      if (ratingDiff !== 0) {
        return ratingDiff;
      }
    }
    return compareByRecent(a, b);
  });
  return indexed.map((entry) => entry.record);
}

export function getCategoryRecordsSorted(
  records: readonly ArchiveRecord[],
  categoryId: CategoryId,
  sortOrder: SortOrder,
): ArchiveRecord[] {
  return sortRecords(records.filter((record) => record.categoryId === categoryId), sortOrder);
}

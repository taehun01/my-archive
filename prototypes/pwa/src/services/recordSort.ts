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

/**
 * Returns records for a category sorted by recent date or rating.
 */
export function getCategoryRecordsSorted(
  records: readonly ArchiveRecord[],
  categoryId: CategoryId,
  sortOrder: SortOrder,
): ArchiveRecord[] {
  const indexed: { record: ArchiveRecord; index: number }[] = [];
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    if (record.categoryId === categoryId) {
      indexed.push({ record, index });
    }
  }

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

import type { ArchiveRecord, CategoryId, SortOrder } from '../types/record';

const byTitle = new Intl.Collator('ko-KR', { sensitivity: 'accent', numeric: true });
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** 순서마다 먼저 견주는 값. 같으면 0이고, 그때는 최근순을 따른다. */
const comparers: Record<Exclude<SortOrder, 'recent' | 'oldest'>, (a: ArchiveRecord, b: ArchiveRecord) => number> = {
  added: (a, b) => byText(b.createdAt, a.createdAt),
  title: (a, b) => byTitle.compare(a.title, b.title),
  release: (a, b) => byText(b.movie?.releaseYear ?? '', a.movie?.releaseYear ?? ''),
  rating: (a, b) => b.rating - a.rating,
};

/** 최근순과 오래된순은 감상 날짜순이다. 날짜나 출시 연도가 없는 기록은 어느 쪽이든 뒤에 온다. 값과 날짜가 같으면 나중에 저장한 기록이 앞선다. */
export function sortRecords(records: readonly ArchiveRecord[], order: SortOrder): ArchiveRecord[] {
  const indexed = records.map((record, index) => ({ record, index }));
  indexed.sort((a, b) => {
    if (order === 'oldest') {
      // '~'는 숫자보다 뒤라 날짜 없는 기록이 가장 크다.
      return byText(a.record.watchedDate ?? '~', b.record.watchedDate ?? '~') || a.index - b.index;
    }
    return (order === 'recent' ? 0 : comparers[order](a.record, b.record))
      || byText(b.record.watchedDate ?? '', a.record.watchedDate ?? '') || b.index - a.index;
  });
  return indexed.map(({ record }) => record);
}

export function getCategoryRecordsSorted(
  records: readonly ArchiveRecord[],
  categoryId: CategoryId,
  order: SortOrder,
): ArchiveRecord[] {
  return sortRecords(records.filter((record) => record.categoryId === categoryId), order);
}

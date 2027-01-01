/** 진열장에서 별점, 상태, 본 해로 골라 보는 버튼들. 고를 것이 없는 조건은 보여 주지 않는다. */
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import { openMenuBelow } from '../../shared/ui/menu';
import { getStatusLabel } from '../../services/recordFields';
import {
  filterRecords, getFilterStatus, getWatchedYears, isEmptyFilter, RATING_FILTERS, type RatingFilter, type RecordFilter,
} from '../../services/recordFilter';
import type { ArchiveRecord, CategoryId } from '../../types/record';

function getRatingLabel(rating: RatingFilter): string {
  return rating === 'unrated' ? '별점 없음' : rating === 5 ? '5점' : rating === 0 ? '0.5점' : `${rating}점대`;
}

/** records는 고르기 전의 기록이다. 여기에 있는 값만 고를 수 있게 한다. */
export function createFilterButtons(
  filter: RecordFilter, records: readonly ArchiveRecord[], categoryId: CategoryId | 'all', onChange: (filter: RecordFilter) => void,
): HTMLElement[] {
  const createChip = <K extends keyof RecordFilter>(field: K, name: string, values: readonly NonNullable<RecordFilter[K]>[], getLabel: (value: NonNullable<RecordFilter[K]>) => string): HTMLElement => {
    const picked = filter[field];
    const label = picked === undefined ? name : getLabel(picked as NonNullable<RecordFilter[K]>);
    const button = h('button', {
      class: 'lib-chip' + (picked === undefined ? '' : ' is-picked'), 'aria-haspopup': 'menu', 'aria-label': `${name}: ${picked === undefined ? '모두' : label}`,
      onclick: () => openMenuBelow(button, name, [
        { label: '모두', isChecked: picked === undefined, run: () => onChange({ ...filter, [field]: undefined }) },
        ...values.map((value) => ({ label: getLabel(value), isChecked: value === picked, run: () => onChange({ ...filter, [field]: value }) })),
      ]),
    }, label, icon('down'));
    return button;
  };
  const ratings = RATING_FILTERS.filter((rating) => rating === filter.rating || filterRecords(records, { rating }).length > 0);
  const statuses = (['watching', 'done', 'dropped'] as const)
    .filter((status) => status === filter.status || records.some((record) => getFilterStatus(record) === status));
  const years = getWatchedYears(records);
  return [
    ...(isEmptyFilter(filter) ? [] : [h('button', { class: 'lib-chip lib-chip-clear', 'aria-label': '조건 지우기', onclick: () => onChange({}) }, icon('close'))]),
    createChip('rating', '별점', ratings, getRatingLabel),
    ...(statuses.length > 1 || filter.status ? [createChip('status', '상태', statuses, (status) => getStatusLabel(status, categoryId))] : []),
    ...(years.length > 1 || filter.year ? [createChip('year', '본 해', years, (year) => `${year}년`)] : []),
  ];
}

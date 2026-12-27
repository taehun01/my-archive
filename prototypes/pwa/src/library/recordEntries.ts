/** 상세 화면의 내 기록. 기록이 하나면 적은 내용을 바로, 여러 개면 시즌이나 날짜별 목록으로 보여 주고 누르면 펼친다. */
import { formatDate, formatFullDate } from '../shared/dates';
import { h } from '../shared/dom';
import { icon } from '../shared/icons';
import { createStars } from '../shared/ui/stars';
import { getDateMode, getNoteFields, getNoteLabel, getStatusLabel, readPeriod } from '../services/recordFields';
import type { ArchiveRecord } from '../types/record';

interface EntryHandlers {
  onEdit(record: ArchiveRecord): void;
  onRemove(record: ArchiveRecord): void;
}

/** '4월 12일 ~ 4월 16일', '4월 12일부터', '2025년 4월 16일 수요일' */
export function formatPeriod(record: ArchiveRecord): string {
  const { startDate, endDate } = readPeriod(record);
  if (startDate && endDate && startDate !== endDate) {
    return `${formatDate(startDate)} ~ ${formatDate(endDate)}`;
  }
  const date = endDate ?? startDate;
  if (!date) {
    return '날짜를 남기지 않았어요';
  }
  return !endDate && getDateMode(record.categoryId) === 'period' ? `${formatDate(date)}부터` : formatFullDate(date);
}

/** 완료처럼 당연한 상태는 비워 둔다. */
export function getStatusNote(record: ArchiveRecord): string {
  const { categoryId } = record;
  const { status } = readPeriod(record);
  const mode = getDateMode(categoryId);
  if (mode === 'ending') {
    return status === 'done' ? '엔딩 봄' : '';
  }
  return mode === 'single' || status === 'done' ? '' : getStatusLabel(status, categoryId);
}

function createNotes({ categoryId, notes = {} }: ArchiveRecord): HTMLElement[] {
  const fields = getNoteFields(categoryId);
  const facts = fields.filter((field) => field === 'place' || field === 'seat' || field === 'price')
    .filter((field) => notes[field] !== undefined);
  return [
    facts.length > 0 && h('dl', { class: 'work-facts' }, ...facts.map((field) => h('div', {},
      h('dt', {}, getNoteLabel(field, categoryId)),
      h('dd', {}, field === 'price' ? `${notes.price!.toLocaleString('ko-KR')}원` : String(notes[field]))))),
    notes.quote && h('blockquote', { class: 'lib-entry-quote' }, notes.quote),
    notes.review && h('p', { class: 'lib-entry-review' }, notes.review),
  ].filter((part) => part instanceof HTMLElement);
}

/** openIds는 펼친 기록의 id다. 다시 그려도 펼친 채로 남긴다. */
export function createRecordEntries(records: readonly ArchiveRecord[], openIds: Set<string>, handlers: EntryHandlers): HTMLElement {
  if (records.length < 2) {
    const notes = createNotes(records[0]);
    return h('section', { class: 'lib-entries', hidden: notes.length === 0 }, h('h2', {}, '내 기록'),
      h('div', { class: 'lib-entries-body' }, ...notes));
  }
  return h('section', { class: 'lib-entries' }, h('h2', {}, `기록 ${records.length}개`),
    ...records.map((record) => {
      const period = [formatPeriod(record), getStatusNote(record)].filter(Boolean).join(' · ');
      const season = record.notes?.season;
      return h('details', {
        open: openIds.has(record.id),
        ontoggle: (event: Event) => {
          if ((event.target as HTMLDetailsElement).open) {
            openIds.add(record.id);
          } else {
            openIds.delete(record.id);
          }
        },
      },
      h('summary', {}, h('span', { class: 'lib-entries-name' }, season ?? period), createStars(record.rating)),
      h('div', { class: 'lib-entries-body' }, season && h('p', { class: 'lib-entries-period' }, period), ...createNotes(record),
        h('div', { class: 'lib-entries-actions' },
          h('button', { class: 'btn btn-quiet', onclick: () => handlers.onEdit(record) }, icon('edit'), '수정'),
          h('button', { class: 'btn btn-quiet', onclick: () => handlers.onRemove(record) }, icon('trash'), '삭제'))));
    }));
}

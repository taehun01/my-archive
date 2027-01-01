/** 상세 화면의 내 기록. 기록이 하나면 적은 내용을 바로, 여러 개면 시즌이나 날짜별 목록으로 보여 주고 누르면 펼친다. */
import { h } from '../shared/dom';
import { icon } from '../shared/icons';
import { createStars } from '../shared/ui/stars';
import { getNoteFields, getNoteLabel, summarizePeriod } from '../services/recordFields';
import type { ArchiveRecord } from '../types/record';

interface EntryHandlers {
  onEdit(record: ArchiveRecord): void;
  onRemove(record: ArchiveRecord): void;
}

function createNotes({ categoryId, notes = {} }: ArchiveRecord): HTMLElement[] {
  const fields = getNoteFields(categoryId);
  const facts = fields.filter((field) => field === 'watchedOn' || field === 'place' || field === 'seat' || field === 'price')
    .filter((field) => notes[field] !== undefined);
  const songs = (fields.includes('setlist') && notes.setlist || '').split('\n').map((song) => song.trim()).filter(Boolean);
  return [
    facts.length > 0 && h('dl', { class: 'work-facts' }, ...facts.map((field) => h('div', {},
      h('dt', {}, getNoteLabel(field, categoryId)),
      h('dd', {}, field === 'price' ? `${notes.price!.toLocaleString('ko-KR')}원` : String(notes[field]))))),
    notes.quote && h('blockquote', { class: 'lib-entry-quote' }, notes.quote),
    songs.length > 0 && h('div', { class: 'lib-entry-setlist' }, h('h3', {}, `셋리스트 ${songs.length}곡`), h('ol', {}, ...songs.map((song) => h('li', {}, song)))),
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
      const period = summarizePeriod(record);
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

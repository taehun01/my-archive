/** 목록 보기: 기록 하나를 한 줄에 담아 한 화면에 가장 많이 보여 준다. */
import { formatDate, formatFullDate, parseIso, today, WEEKDAYS } from '../../../shared/dates';
import { h } from '../../../shared/dom';
import { createStars } from '../../../shared/ui/stars';
import type { ArchiveRecord } from '../../../types/record';
import { getDayKind, isMonth } from '../sections';
import type { ViewContext } from './index';
import { createSectionHead } from './sectionHead';

export function renderList({ archive, sections, nth, onOpen }: ViewContext): Node[] {
  return sections.map((section) => {
    let previous: string | null = null;
    const rows = section.records.map((record) => {
      const isSameDay = record.watchedDate !== null && record.watchedDate === previous;
      previous = record.watchedDate;
      const times = nth.get(record.id) ?? 1;
      return h('li', { class: isSameDay ? 'is-same-day' : '' },
        h('button', { class: 'tl-row', 'data-id': record.id, onclick: () => onOpen(record) },
          createDate(record, isMonth(section), isSameDay),
          h('span', { class: 'tl-row-title' }, h('span', {}, record.title), times > 1 && h('span', { class: 'tl-again' }, `${times}번째`)),
          h('span', { class: 'tl-row-kind' }, archive.getCategory(record.categoryId).label),
          createStars(record.rating)));
    });
    return h('section', { class: 'tl-section', 'data-key': section.key, 'aria-label': section.label },
      createSectionHead(section), h('ul', { class: isMonth(section) ? 'tl-rows' : 'tl-rows is-dated' }, ...rows));
  });
}

/** 달 안에서는 날짜와 요일만, 점수로 묶었을 때는 전체 날짜를 적는다. 같은 날이 이어지면 비워 둔다. */
function createDate({ watchedDate }: ArchiveRecord, isInMonth: boolean, isSameDay: boolean): HTMLElement {
  if (!watchedDate) {
    return h('span', { class: 'tl-row-date' }, isInMonth ? '' : '–');
  }
  if (!isInMonth) {
    return h('span', { class: 'tl-row-date' }, formatDate(watchedDate));
  }
  const { day, weekday } = parseIso(watchedDate);
  return h('span', { class: 'tl-row-date' + getDayKind(watchedDate) },
    h('span', { class: 'sr-only' }, formatFullDate(watchedDate)),
    !isSameDay && h('b', { 'aria-hidden': 'true' }, String(day)),
    !isSameDay && h('span', { 'aria-hidden': 'true' }, watchedDate === today() ? '오늘' : WEEKDAYS[weekday]));
}

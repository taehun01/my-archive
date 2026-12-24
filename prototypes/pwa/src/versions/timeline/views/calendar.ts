/** 달력 보기: 한 달을 달력 한 장으로 펼치고, 기록한 날에 포스터를 붙인다. */
import { daysInMonth, formatFullDate, parseIso, today, toIso, WEEKDAYS } from '../../../shared/dates';
import { h } from '../../../shared/dom';
import { Sheet } from '../../../shared/ui/sheet';
import type { ArchiveRecord } from '../../../types/record';
import { createEntry, createTimelinePoster } from '../entry';
import { getDayKind, groupByDate, isMonth, type Section } from '../sections';
import type { ViewContext } from './index';
import { createMonthGap } from './monthGap';
import { renderPosters } from './posters';
import { createSectionHead } from './sectionHead';

export function renderCalendar(context: ViewContext): Node[] {
  const nodes: Node[] = [];
  let previousKey: string | undefined;
  for (const section of context.sections) {
    // 날짜가 없거나 점수로 묶은 기록은 달력에 놓을 자리가 없다.
    if (!isMonth(section)) {
      nodes.push(...renderPosters({ ...context, sections: [section] }));
      continue;
    }
    const gap = previousKey && createMonthGap(previousKey, section.key);
    if (gap) {
      nodes.push(gap);
    }
    nodes.push(h('section', { class: 'tl-section', 'data-key': section.key, 'aria-label': section.label },
      createSectionHead(section), createMonth(section, context)));
    previousKey = section.key;
  }
  return nodes;
}

function createMonth({ key, records }: Section, context: ViewContext): HTMLElement {
  const [year, month] = key.split('-').map(Number);
  const days = groupByDate(records);
  const grid = h('div', { class: 'tl-cal' },
    ...WEEKDAYS.map((name, index) => h('span', { class: 'tl-cal-week' + ['', ' is-sunday', ' is-saturday'][index === 0 ? 1 : index === 6 ? 2 : 0], 'aria-hidden': 'true' }, name)));
  for (let day = 1; day <= daysInMonth(year, month); day += 1) {
    const date = toIso(year, month, day);
    const cell = createCell(date, days.get(date), context);
    if (day === 1) {
      cell.style.gridColumnStart = String(parseIso(date).weekday + 1);
    }
    grid.append(cell);
  }
  return grid;
}

function createCell(date: string, records: readonly ArchiveRecord[] | undefined, context: ViewContext): HTMLElement {
  const label = h('span', { class: 'tl-cal-day' }, String(parseIso(date).day));
  if (!records) {
    return h('span', { class: 'tl-cal-cell' + getDayKind(date), 'aria-hidden': date === today() ? null : 'true' }, label);
  }
  const [first] = records;
  const isOne = records.length === 1;
  return h('button', {
    class: 'tl-cal-cell has-records' + getDayKind(date), 'data-ids': records.map(({ id }) => id).join(' '),
    'aria-label': `${formatFullDate(date)}, ${isOne ? first.title : `기록 ${records.length}개`}`,
    onclick: () => (isOne ? context.onOpen(first) : openDay(date, records, context)),
  }, createTimelinePoster(context.archive, first, 90), label, !isOne && h('span', { class: 'tl-cal-more' }, `+${records.length - 1}`));
}

/** 하루에 여러 개를 봤으면 그날의 기록만 모아 고르게 한다. */
function openDay(date: string, records: readonly ArchiveRecord[], { archive, nth, onOpen }: ViewContext): void {
  const sheet = new Sheet({ class: 'tl-day-sheet' });
  sheet.heading.textContent = formatFullDate(date);
  sheet.body.append(...records.map((record) => createEntry(archive, record, {
    nth: nth.get(record.id) ?? 1, showDate: false, onOpen: () => void sheet.close().then(() => onOpen(record)),
  })));
  sheet.open();
}

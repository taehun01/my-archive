/** 처음 보기: 달마다 큰 숫자로 나누고, 날짜 사이가 멀수록 간격도 넓게 벌린다. */
import { daysBetween, daysInMonth, formatFullDate, parseIso, today, WEEKDAYS } from '../../../shared/dates';
import { h } from '../../../shared/dom';
import { createEntry } from '../entry';
import { groupByDate, isMonth, NO_DATE, type Section } from '../sections';
import { createMonthGap } from './monthGap';
import type { ViewContext } from './index';

export function renderFlow({ archive, sections, nth, onOpen }: ViewContext): Node[] {
  const nodes: Node[] = [];
  let previousKey: string | undefined;
  let previousDate: string | null = null;
  for (const section of sections) {
    if (isMonth(section) && previousKey) {
      const gap = createMonthGap(previousKey, section.key);
      if (gap) {
        nodes.push(gap);
        previousDate = null;
      }
    }
    const element = h('section', { class: 'tl-section', 'data-key': section.key, 'aria-label': section.label });
    if (isMonth(section)) {
      element.append(createMonthHead(section));
      for (const [date, records] of groupByDate(section.records)) {
        if (previousDate) {
          element.append(createDayGap(daysBetween(previousDate, date)));
        }
        element.append(h('div', { class: 'tl-day' }, createDayLabel(date),
          h('div', { class: 'tl-day-entries' }, ...records.map((record) => (
            createEntry(archive, record, { nth: nth.get(record.id) ?? 1, showDate: false, onOpen }))))));
        previousDate = date;
      }
      previousKey = section.key;
    } else {
      element.append(
        h('header', { class: 'tl-month' }, h('h2', {}, section.label), h('span', { class: 'tl-month-count' }, `${section.records.length}개`)),
        h('div', { class: 'tl-day-entries is-flat' }, ...section.records.map((record) => (
          createEntry(archive, record, { nth: nth.get(record.id) ?? 1, showDate: section.key !== NO_DATE, onOpen })))));
    }
    nodes.push(element);
  }
  return nodes;
}

/** 달 이름과, 기록한 날을 찍은 한 달짜리 눈금. */
function createMonthHead({ key, records }: Section): HTMLElement {
  const [year, month] = key.split('-').map(Number);
  const marked = new Set(records.map(({ watchedDate }) => Number(watchedDate!.slice(8))));
  const ticks = h('span', { class: 'tl-ticks', 'aria-hidden': 'true' });
  for (let day = 1; day <= daysInMonth(year, month); day += 1) {
    ticks.append(h('i', { class: marked.has(day) ? 'is-on' : '' }));
  }
  return h('header', { class: 'tl-month' },
    h('h2', {}, h('span', { class: 'tl-year' }, `${year}년`), `${month}월`),
    h('span', { class: 'tl-month-count' }, `${records.length}개`), ticks);
}

function createDayLabel(date: string): HTMLElement {
  const { day, weekday } = parseIso(date);
  const kind = date === today() ? ' is-today' : weekday === 0 ? ' is-sunday' : weekday === 6 ? ' is-saturday' : '';
  return h('h3', { class: 'tl-date' + kind },
    h('span', { class: 'sr-only' }, formatFullDate(date)),
    h('span', { class: 'tl-date-day', 'aria-hidden': 'true' }, String(day)),
    h('span', { class: 'tl-date-week', 'aria-hidden': 'true' }, date === today() ? '오늘' : WEEKDAYS[weekday]));
}

function createDayGap(days: number): HTMLElement {
  const gap = h('div', { class: 'tl-gap', 'aria-hidden': 'true' }, days >= 7 && h('span', {}, `${days}일`));
  gap.style.setProperty('--gap', `${Math.min(72, 10 + days * 2.6)}px`);
  return gap;
}

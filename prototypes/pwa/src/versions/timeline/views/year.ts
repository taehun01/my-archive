/** 한 해 보기: 달마다 한 줄에 작은 포스터를 채운다. 줄의 길이로 많이 본 달이 보이고, 누르면 그달만 펼쳐진다. */
import { parseIso, today, toIso } from '../../../shared/dates';
import { h } from '../../../shared/dom';
import { icon } from '../../../shared/icons';
import { createStars } from '../../../shared/ui/stars';
import type { Rating } from '../../../types/record';
import { createEntry, createTimelinePoster } from '../entry';
import { isMonth, NO_DATE, type Section } from '../sections';
import type { ViewContext } from './index';

/** 한 줄에 늘어놓는 포스터 수. 넘으면 나머지 개수만 적는다. */
const STRIP_COUNT = 21;

/** 다시 그려도 펼친 달을 그대로 둔다. */
const opened = new Set<string>();

export function renderYear(context: ViewContext): Node[] {
  const months = context.sections.filter(isMonth);
  const others = context.sections.filter((section) => !isMonth(section));
  const years = [...new Set(months.map(({ key }) => Number(key.slice(0, 4))))];
  const now = parseIso(today());
  return [
    ...years.map((year) => {
      const own = new Map(months.filter(({ key }) => key.startsWith(`${year}-`)).map((section) => [section.key, section]));
      const total = [...own.values()].reduce((sum, { records }) => sum + records.length, 0);
      const latest = Math.max(year === now.year ? now.month : 12, ...[...own.keys()].map((key) => Number(key.slice(5))));
      return h('section', { class: 'tl-year-block', 'aria-label': `${year}년` },
        h('header', { class: 'tl-head' }, h('h2', {}, `${year}년`), h('span', {}, `${total}개`)),
        ...Array.from({ length: latest }, (_, index) => latest - index).map((month) => {
          const section = own.get(toIso(year, month, 1).slice(0, 7));
          return section ? createLine(section, `${month}월`, context) : h('p', { class: 'tl-line is-empty' }, h('span', { class: 'tl-line-name' }, `${month}월`));
        }));
    }),
    ...others.map((section) => createLine(section,
      section.key === NO_DATE ? '날짜 없음' : createStars(Number(section.key.slice(6)) as Rating), context)),
  ];
}

function createLine(section: Section, name: string | Node, { archive, nth, onOpen }: ViewContext): HTMLElement {
  const { key, label, records } = section;
  const element = h('section', { class: 'tl-section tl-line-block', 'data-key': key, 'aria-label': label });
  const draw = (): void => {
    const isOpen = opened.has(key);
    element.replaceChildren(
      h('button', { class: 'tl-line', 'aria-expanded': isOpen, 'aria-label': `${label}, ${records.length}개`, onclick: () => {
        if (!opened.delete(key)) {
          opened.add(key);
        }
        draw();
        element.querySelector('button')?.focus({ preventScroll: true });
      } },
      h('span', { class: 'tl-line-name' }, name),
      h('span', { class: 'tl-line-strip' }, ...(isOpen ? [] : records.slice(0, STRIP_COUNT).map((record) => {
        const poster = createTimelinePoster(archive, record, 34);
        poster.dataset.id = record.id;
        return poster;
      })), !isOpen && records.length > STRIP_COUNT && h('span', {
        class: 'tl-line-more', 'data-ids': records.slice(STRIP_COUNT).map(({ id }) => id).join(' '),
      }, `+${records.length - STRIP_COUNT}`)),
      h('span', { class: 'tl-line-count' }, String(records.length)), icon('down')),
      isOpen ? h('div', { class: 'tl-day-entries' }, ...records.map((record) => (
        createEntry(archive, record, { nth: nth.get(record.id) ?? 1, showDate: true, onOpen })))) : '');
  };
  draw();
  return element;
}

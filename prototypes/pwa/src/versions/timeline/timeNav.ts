/** 시간 이동표: 해마다 열두 달을 늘어놓고 기록이 많은 달을 진하게 칠한다. 누르면 그 달로 간다. */
import { addDays, parseIso, today, toIso } from '../../shared/dates';
import { h } from '../../shared/dom';
import { createStars } from '../../shared/ui/stars';
import type { Rating } from '../../types/record';
import { findMonth, getMonthKey, NO_DATE, type Section } from './sections';

export function createTimeNav(sections: readonly Section[], current: string, onJump: (key: string) => void): HTMLElement {
  if (sections.some(({ key }) => key.startsWith('score-'))) {
    return createScoreNav(sections, current, onJump);
  }
  const months = new Map(sections.map(({ key, records }) => [key, records.length]));
  const years = [...new Set(sections.filter(({ key }) => key !== NO_DATE).map(({ key }) => Number(key.slice(0, 4))))];
  const most = Math.max(...sections.filter(({ key }) => key !== NO_DATE).map(({ records }) => records.length));
  const now = today();
  const { year, month } = parseIso(now);
  const lastMonth = getMonthKey(addDays(toIso(year, month, 1), -1));
  const lastYear = getMonthKey(toIso(year - 1, month, 1));
  const shortcuts = ([['이번 달', getMonthKey(now)], ['지난달', lastMonth], ['작년 이맘때', lastYear]] as const)
    .map(([label, key]) => h('button', { class: 'tl-shortcut', disabled: !months.has(key), onclick: () => onJump(key) }, label));
  const noDate = months.get(NO_DATE);
  return h('div', { class: 'tl-nav' },
    h('div', { class: 'tl-shortcuts' }, ...shortcuts),
    ...years.map((item) => h('section', {},
      h('h3', {}, h('button', { onclick: () => jumpToYear(sections, item, onJump) }, `${item}년`),
        h('span', {}, `${sections.filter(({ key }) => key.startsWith(`${item}-`)).reduce((sum, { records }) => sum + records.length, 0)}개`)),
      h('div', { class: 'tl-months' }, ...Array.from({ length: 12 }, (_, index) => {
        const key = toIso(item, index + 1, 1).slice(0, 7);
        const count = months.get(key) ?? 0;
        return h('button', {
          disabled: count === 0, 'data-level': Math.ceil((count / most) * 4),
          'aria-current': key === current ? 'true' : null, 'aria-label': `${item}년 ${index + 1}월, ${count}개`,
          onclick: () => onJump(key),
        }, String(index + 1));
      })))),
    noDate !== undefined && h('button', {
      class: 'tl-shortcut is-wide', 'aria-current': current === NO_DATE ? 'true' : null, onclick: () => onJump(NO_DATE),
    }, `날짜 없는 기록 ${noDate}개`));
}

function jumpToYear(sections: readonly Section[], year: number, onJump: (key: string) => void): void {
  const section = findMonth(sections, `${year}-12`);
  if (section) {
    onJump(section.key);
  }
}

/** 평점순일 때는 점수마다 몇 개인지 막대로 보여 준다. */
function createScoreNav(sections: readonly Section[], current: string, onJump: (key: string) => void): HTMLElement {
  const most = Math.max(...sections.map(({ records }) => records.length));
  return h('div', { class: 'tl-nav' }, h('div', { class: 'tl-scores' }, ...[5, 4, 3, 2, 1, 0].map((score) => {
    const key = `score-${score}`;
    const count = sections.find((section) => section.key === key)?.records.length ?? 0;
    const bar = h('span', { class: 'tl-score-bar' });
    bar.style.setProperty('--share', `${(count / most) * 100}%`);
    return h('button', {
      disabled: count === 0, 'aria-current': key === current ? 'true' : null, onclick: () => onJump(key),
    }, createStars(score as Rating), bar, h('span', {}, String(count)));
  })));
}

/** 날짜 흐름: 달마다 큰 숫자로 나누고, 날짜 사이가 멀수록 간격도 넓게 벌린다. */
import { type Archive, getWorkKey } from '../../shared/archive';
import { daysBetween, daysInMonth, formatFullDate, parseIso, today, WEEKDAYS } from '../../shared/dates';
import { h, reducedMotion } from '../../shared/dom';
import type { ArchiveRecord } from '../../types/record';
import { createEntry } from './entry';
import { NO_DATE, type Section } from './sections';

export class Feed {
  readonly element = h('div', { class: 'tl-feed' });
  private readonly archive: Archive;
  private readonly onOpen: (record: ArchiveRecord) => void;
  /** 지금 화면 위쪽에 걸친 구역이 바뀔 때 부른다. */
  private readonly onSection: (key: string) => void;
  private frame = 0;
  private current = '';
  private selectedId: string | undefined;

  constructor(archive: Archive, onOpen: (record: ArchiveRecord) => void, onSection: (key: string) => void) {
    this.archive = archive;
    this.onOpen = onOpen;
    this.onSection = onSection;
    window.addEventListener('scroll', () => {
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => this.track());
    }, { passive: true });
  }

  render(sections: readonly Section[], empty: Node): void {
    const nth = this.countRepeats();
    const open = (record: ArchiveRecord): void => this.onOpen(record);
    const nodes: Node[] = [];
    let previousKey: string | undefined;
    let previousDate: string | null = null;
    for (const section of sections) {
      const isMonth = /^\d/.test(section.key);
      if (isMonth && previousKey) {
        const gap = createMonthGap(previousKey, section.key);
        if (gap) {
          nodes.push(gap);
          previousDate = null;
        }
      }
      const element = h('section', { class: 'tl-section', 'data-key': section.key, 'aria-label': section.label });
      if (isMonth) {
        element.append(createMonthHead(section));
        for (const [date, records] of groupByDate(section.records)) {
          if (previousDate) {
            element.append(createDayGap(daysBetween(previousDate, date)));
          }
          element.append(h('div', { class: 'tl-day' }, createDayLabel(date),
            h('div', { class: 'tl-day-entries' }, ...records.map((record) => (
              createEntry(this.archive, record, { nth: nth.get(record.id) ?? 1, showDate: false, onOpen: open }))))));
          previousDate = date;
        }
        previousKey = section.key;
      } else {
        const isNoDate = section.key === NO_DATE;
        element.append(
          h('header', { class: 'tl-month' }, h('h2', {}, section.label), h('span', { class: 'tl-month-count' }, `${section.records.length}개`)),
          h('div', { class: 'tl-day-entries is-flat' }, ...section.records.map((record) => (
            createEntry(this.archive, record, { nth: nth.get(record.id) ?? 1, showDate: !isNoDate, onOpen: open })))));
      }
      nodes.push(element);
    }
    this.element.replaceChildren(...(nodes.length > 0 ? nodes : [empty]));
    this.current = '';
    this.select(this.selectedId);
    this.track();
  }

  scrollTo(key: string): void {
    const section = this.element.querySelector<HTMLElement>(`[data-key="${key}"]`);
    if (!section) {
      return;
    }
    const top = section.getBoundingClientRect().top + window.scrollY - 60;
    // 먼 달까지 미끄러지면 어지러우므로 가까울 때만 부드럽게 움직인다.
    const isNear = Math.abs(top - window.scrollY) < window.innerHeight * 3;
    window.scrollTo({ top, behavior: isNear && !reducedMotion.matches ? 'smooth' : 'instant' });
    if (!isNear && !reducedMotion.matches) {
      this.element.animate({ opacity: [0.2, 1], translate: ['0 14px', '0 0'] }, { duration: 320, easing: 'ease-out' });
    }
    section.querySelector('header')?.animate(
      { backgroundColor: ['var(--highlight)', 'transparent'] }, { duration: 1100, easing: 'ease-in' });
  }

  /** 방금 저장한 기록을 화면 가운데로 옮겨 알린다. 걸러 둔 목록에 없으면 false. */
  reveal(id: string): boolean {
    const entry = this.find(id);
    entry?.scrollIntoView({ block: 'center', behavior: 'instant' });
    entry?.classList.add('is-new');
    entry?.addEventListener('animationend', () => entry.classList.remove('is-new'), { once: true });
    return entry !== null;
  }

  select(id: string | undefined): void {
    this.selectedId = id;
    this.element.querySelector('.is-selected')?.classList.remove('is-selected');
    if (id) {
      this.find(id)?.classList.add('is-selected');
    }
  }

  private find(id: string): HTMLElement | null {
    return this.element.querySelector<HTMLElement>(`.tl-entry[data-id="${CSS.escape(id)}"]`);
  }

  private track(): void {
    let key = '';
    for (const section of this.element.querySelectorAll<HTMLElement>('.tl-section')) {
      if (key && section.getBoundingClientRect().top > 180) {
        break;
      }
      key = section.dataset.key ?? '';
    }
    if (key && key !== this.current) {
      this.current = key;
      this.onSection(key);
    }
  }

  /** 기록마다 같은 작품의 몇 번째 기록인지 센다. */
  private countRepeats(): Map<string, number> {
    const counts = new Map<string, number>();
    const result = new Map<string, number>();
    const byDate = [...this.archive.records].sort((a, b) => (a.watchedDate ?? '').localeCompare(b.watchedDate ?? ''));
    for (const record of byDate) {
      const key = getWorkKey(record);
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      result.set(record.id, count);
    }
    return result;
  }
}

function groupByDate(records: readonly ArchiveRecord[]): Map<string, ArchiveRecord[]> {
  const days = new Map<string, ArchiveRecord[]>();
  for (const record of records) {
    const date = record.watchedDate!;
    days.set(date, [...(days.get(date) ?? []), record]);
  }
  return days;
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

/** 사이에 비어 있는 달을 한 줄로 알려 준다. */
function createMonthGap(newer: string, older: string): HTMLElement | null {
  const toNumber = (key: string): number => Number(key.slice(0, 4)) * 12 + Number(key.slice(5)) - 1;
  const toLabel = (value: number, base?: number): string => {
    const year = Math.floor(value / 12);
    return `${base !== undefined && Math.floor(base / 12) === year ? '' : `${year}년 `}${(value % 12) + 1}월`;
  };
  const from = toNumber(older) + 1;
  const to = toNumber(newer) - 1;
  if (from > to) {
    return null;
  }
  return h('p', { class: 'tl-month-gap' },
    from === to ? `${toLabel(from)}에는 기록이 없어요` : `${toLabel(from)}부터 ${toLabel(to, from)}까지 기록이 없어요`);
}

/** 감상 날짜를 달력에서 고른다. 처음에는 한 주만 보이고, 펼치면 한 달이 보인다. 점은 이미 기록이 있는 날이다. */
import type { Archive } from '../../../shared/archive';
import { addDays, daysInMonth, formatFullDate, parseIso, today, toIso, WEEKDAYS } from '../../../shared/dates';
import { h } from '../../../shared/dom';
import { icon } from '../../../shared/icons';

export class DayPicker {
  readonly element = h('div', { class: 'tl-days' });
  private readonly onChange: (date: string | null) => void;
  private readonly marked: ReadonlySet<string | null>;
  private readonly grid = h('div', { class: 'tl-days-grid', role: 'group', 'aria-label': '감상 날짜' });
  private readonly title = h('span', {});
  private readonly jump = h('input', { type: 'date', class: 'tl-days-jump', 'aria-label': '연도와 날짜를 직접 고르기' });
  private readonly older = h('button', { class: 'round-btn', onclick: () => this.move(-1) }, icon('left'));
  private readonly newer = h('button', { class: 'round-btn', onclick: () => this.move(1) }, icon('right'));
  private readonly expandBtn = h('button', { class: 'text-btn', onclick: () => this.toggle() });
  private readonly noDateBtn = h('button', { class: 'tl-chip', onclick: () => this.pick(this.value === null ? today() : null) }, '날짜 없음');
  private value: string | null;
  /** 보이는 주나 달에 들어 있는 날. */
  private shown: string;
  private isMonth = false;

  constructor(archive: Archive, value: string | null, onChange: (date: string | null) => void) {
    this.value = value;
    this.shown = value ?? today();
    this.onChange = onChange;
    this.marked = new Set(archive.records.map(({ watchedDate }) => watchedDate));
    this.jump.addEventListener('change', () => {
      if (this.jump.value) {
        this.pick(this.jump.value);
      }
    });
    this.jump.addEventListener('click', () => {
      try {
        this.jump.showPicker();
      } catch {
        // 지원하지 않는 브라우저는 입력란의 기본 동작을 쓴다.
      }
    });
    this.grid.addEventListener('keydown', (event) => this.handleKey(event));
    this.element.append(
      h('div', { class: 'tl-days-head' }, h('label', { class: 'tl-days-title' }, this.title, icon('down'), this.jump), this.older, this.newer),
      this.grid, h('div', { class: 'tl-days-foot' }, this.expandBtn, this.noDateBtn));
    this.render();
  }

  private pick(date: string | null): void {
    this.value = date;
    this.shown = date ?? this.shown;
    this.render();
    this.onChange(date);
  }

  private toggle(): void {
    this.isMonth = !this.isMonth;
    this.render();
  }

  private move(direction: number): void {
    if (this.isMonth) {
      const { year, month } = parseIso(this.shown);
      const target = new Date(Date.UTC(year, month - 1 + direction, 1));
      this.shown = target.toISOString().slice(0, 10);
    } else {
      this.shown = addDays(this.shown, direction * 7);
    }
    this.render();
  }

  private render(): void {
    const { year, month, day, weekday } = parseIso(this.shown);
    this.title.textContent = `${year}년 ${month}월`;
    this.jump.value = this.value ?? '';
    this.expandBtn.textContent = this.isMonth ? '한 주만 보기' : '달력 펼치기';
    this.older.setAttribute('aria-label', this.isMonth ? '이전 달' : '이전 주');
    this.newer.setAttribute('aria-label', this.isMonth ? '다음 달' : '다음 주');
    this.noDateBtn.setAttribute('aria-pressed', String(this.value === null));
    this.element.classList.toggle('is-off', this.value === null);
    const start = this.isMonth ? addDays(this.shown, 1 - day) : addDays(this.shown, -weekday);
    const blanks = this.isMonth ? parseIso(start).weekday : 0;
    const count = this.isMonth ? daysInMonth(year, month) : 7;
    const days = Array.from({ length: count }, (_, index) => addDays(start, index));
    const focusable = days.includes(this.value ?? '') ? this.value : days.includes(today()) ? today() : days[0];
    this.grid.replaceChildren(
      ...WEEKDAYS.map((name) => h('span', { class: 'tl-days-week', 'aria-hidden': 'true' }, name)),
      ...Array.from({ length: blanks }, () => h('span', {})),
      ...days.map((date) => {
        const info = parseIso(date);
        return h('button', {
          'data-date': date, tabindex: date === focusable ? 0 : -1,
          class: [info.weekday === 0 && 'is-sunday', info.weekday === 6 && 'is-saturday', date === today() && 'is-today',
            this.marked.has(date) && 'is-marked'].filter(Boolean).join(' '),
          'aria-pressed': date === this.value, 'aria-label': formatFullDate(date), onclick: () => this.pick(date),
        }, String(info.day));
      }));
  }

  private handleKey(event: KeyboardEvent): void {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    const from = (event.target as HTMLElement).dataset.date;
    if (step === undefined || !from) {
      return;
    }
    event.preventDefault();
    const target = addDays(from, step);
    if (!this.grid.querySelector(`[data-date="${target}"]`)) {
      this.shown = toIso(parseIso(target).year, parseIso(target).month, parseIso(target).day);
      this.render();
    }
    this.grid.querySelector<HTMLElement>(`[data-date="${target}"]`)?.focus();
  }
}

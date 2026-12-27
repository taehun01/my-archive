/** 오늘, 어제, 다른 날, 날짜 없음 중에서 고르는 감상 날짜. 다른 날은 기기의 날짜 선택기를 연다. */
import '../styles/dateChips.css';
import { h } from '../dom';
import { icon } from '../icons';
import { addDays, formatDate, today } from '../dates';

export class DateChips {
  readonly element = h('div', { class: 'date-chips', role: 'group' });
  private readonly input = h('input', { type: 'date', class: 'date-chip-input', 'aria-label': '다른 날 고르기' });
  private readonly otherLabel = h('span', {}, '다른 날');
  private readonly other = h('label', { class: 'date-chip' }, icon('calendar'), this.otherLabel, this.input);
  private readonly presets: readonly (readonly [HTMLButtonElement, string | null])[];

  constructor(label: string, value: string | null, onChange: (date: string | null) => void) {
    this.element.setAttribute('aria-label', label);
    const pick = (date: string | null): void => {
      this.set(date);
      onChange(date);
    };
    this.presets = ([['오늘', today()], ['어제', addDays(today(), -1)], ['날짜 없음', null]] as const)
      .map(([label, date]) => [h('button', { class: 'date-chip', onclick: () => pick(date) }, label), date] as const);
    this.input.addEventListener('change', () => pick(this.input.value || null));
    this.input.addEventListener('click', () => {
      try {
        this.input.showPicker();
      } catch {
        // 지원하지 않는 브라우저는 입력란의 기본 동작을 쓴다.
      }
    });
    const [now, yesterday, none] = this.presets.map(([button]) => button);
    this.element.append(now, yesterday, this.other, none);
    this.set(value);
  }

  set(value: string | null): void {
    for (const [button, date] of this.presets) {
      button.setAttribute('aria-pressed', String(date === value));
    }
    const isOther = value !== null && !this.presets.some(([, date]) => date === value);
    this.other.classList.toggle('is-selected', isOther);
    this.otherLabel.textContent = isOther ? formatDate(value) : '다른 날';
    this.input.value = value ?? '';
  }
}

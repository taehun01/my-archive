/** 별점 아래의 날짜 칸. 카테고리에 따라 날짜 하나, 상태와 기간, 엔딩을 적는다. */
import { h } from '../../shared/dom';
import type { RecordDraft } from '../../shared/recordDraft';
import { DateChips } from '../../shared/ui/dateChips';
import { getStatusLabel } from '../../services/recordFields';

export class DateFields {
  readonly element = h('div', { class: 'lib-dates' });
  private readonly draft: RecordDraft;
  private shown = '';

  constructor(draft: RecordDraft) {
    this.draft = draft;
  }

  /** 적는 칸이 달라졌을 때만 다시 만든다. 날짜 버튼은 스스로 바뀐다. */
  update(): void {
    const { categoryId, dates } = this.draft;
    const key = `${categoryId}:${dates.status}`;
    if (key !== this.shown) {
      this.shown = key;
      this.element.replaceChildren(...this.build());
    }
  }

  private build(): HTMLElement[] {
    const { mode, status } = this.draft.dates;
    if (mode === 'single') {
      return [this.createDate('언제 만났나요?', 'endDate')];
    }
    if (mode === 'ending') {
      const hasEnding = status === 'done';
      return [
        this.createDate('시작한 날', 'startDate'),
        h('label', { class: 'lib-check' }, h('input', {
          type: 'checkbox', checked: hasEnding,
          onchange: (event: Event) => {
            this.draft.setStatus((event.target as HTMLInputElement).checked ? 'done' : 'watching');
            this.element.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus();
          },
        }), '엔딩 봤어요'),
        ...(hasEnding ? [this.createDate('엔딩 본 날', 'endDate')] : []),
      ];
    }
    return [
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, '어디까지 왔나요?'), this.createStatus()),
      this.createDate('시작한 날', 'startDate'),
      ...(status === 'watching' ? [] : [this.createDate(status === 'done' ? '끝낸 날' : '그만둔 날', 'endDate')]),
    ];
  }

  private createStatus(): HTMLElement {
    const { categoryId, dates } = this.draft;
    return h('div', { class: 'lib-tabs', role: 'group', 'aria-label': '상태' },
      ...(['watching', 'done', 'dropped'] as const).map((status) => h('button', {
        class: 'lib-tab', 'aria-pressed': status === dates.status,
        onclick: () => {
          this.draft.setStatus(status);
          this.element.querySelector<HTMLElement>('[aria-label="상태"] [aria-pressed="true"]')?.focus();
        },
      }, getStatusLabel(status, categoryId))));
  }

  private createDate(label: string, field: 'startDate' | 'endDate'): HTMLElement {
    return h('div', { class: 'field' }, h('span', { class: 'field-label' }, label),
      new DateChips(label, this.draft.dates[field], (date) => this.draft.setDate(field, date)).element);
  }
}

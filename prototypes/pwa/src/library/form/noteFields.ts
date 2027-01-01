/** '더 적기'를 눌러 펼치는 칸: 시즌, 본 곳, 장소, 금액, 셋리스트, 감상평처럼 카테고리마다 다른 항목. */
import { h } from '../../shared/dom';
import type { RecordDraft } from '../../shared/recordDraft';
import { getNoteFields, getNoteLabel, getWatchedOnChoices, type NoteField } from '../../services/recordFields';

const placeholders: Partial<Record<NoteField, string>> = { season: '예: 시즌 4 파트 1', setlist: '한 줄에 한 곡씩' };
/** 길게 적는 칸과 처음 보여 줄 줄 수. */
const longRows: Partial<Record<NoteField, number>> = { quote: 2, setlist: 4, review: 4 };

export class NoteFields {
  readonly element = h('details', { class: 'work-fields' });
  private readonly draft: RecordDraft;
  private readonly inputs = new Map<NoteField, HTMLInputElement | HTMLTextAreaElement>();
  private readonly seasons = h('div', { class: 'lib-tabs', role: 'group', 'aria-label': '시즌 고르기' });
  private readonly watchedOn = h('div', { class: 'lib-tabs', role: 'group', 'aria-label': '본 곳 고르기' });
  private shown = '';
  private shownSeasons = '';
  private shownWatchedOn: string | undefined;

  constructor(draft: RecordDraft) {
    this.draft = draft;
    // 고칠 때 이미 적은 내용이 있으면 펼쳐 둔다.
    this.element.open = draft.editing?.notes !== undefined;
  }

  /** 입력 중인 칸은 건드리지 않는다. */
  update(): void {
    const { categoryId, notes, seasons } = this.draft;
    if (categoryId !== this.shown) {
      this.shown = categoryId;
      this.build();
    }
    for (const [field, input] of this.inputs) {
      if (document.activeElement !== input) {
        input.value = String(notes[field] ?? '');
      }
    }
    const key = JSON.stringify([seasons, notes.season]);
    if (key !== this.shownSeasons) {
      this.shownSeasons = key;
      this.seasons.hidden = seasons.length === 0;
      const { scrollLeft } = this.seasons;
      this.seasons.replaceChildren(...seasons.map((season) => h('button', {
        class: 'lib-tab', 'aria-pressed': season.name === notes.season, onclick: () => this.draft.pickSeason(season),
      }, season.name)));
      this.seasons.scrollLeft = scrollLeft;
    }
    if (notes.watchedOn !== this.shownWatchedOn) {
      this.shownWatchedOn = notes.watchedOn;
      this.pressWatchedOn();
    }
  }

  private pressWatchedOn(): void {
    for (const button of this.watchedOn.children) {
      button.setAttribute('aria-pressed', String(button.textContent === this.draft.notes.watchedOn));
    }
  }

  private build(): void {
    const { categoryId } = this.draft;
    this.inputs.clear();
    this.watchedOn.replaceChildren(...getWatchedOnChoices(categoryId).map((name) => h('button', {
      class: 'lib-tab', onclick: () => this.draft.setNote('watchedOn', this.draft.notes.watchedOn === name ? undefined : name),
    }, name)));
    this.pressWatchedOn();
    const rows = getNoteFields(categoryId).map((field) => {
      const label = getNoteLabel(field, categoryId);
      const input = longRows[field]
        ? h('textarea', { class: 'field-input', rows: longRows[field], maxLength: 5000, placeholder: placeholders[field] ?? '' })
        : h('input', {
          class: 'field-input', type: 'text', autocomplete: 'off', maxLength: field === 'price' ? 9 : 200,
          inputmode: field === 'price' ? 'numeric' : 'text', placeholder: placeholders[field] ?? '',
        });
      input.setAttribute('aria-label', field === 'price' ? `${label}(원)` : label);
      input.addEventListener('input', () => {
        if (field !== 'price') {
          this.draft.setNote(field, input.value);
          return;
        }
        input.value = input.value.replace(/\D/g, '');
        this.draft.setNote(field, input.value === '' ? undefined : Number(input.value));
      });
      this.inputs.set(field, input);
      return h('div', { class: 'field' }, h('span', { class: 'field-label' }, field === 'price' ? `${label}(원)` : label),
        field === 'season' && this.seasons, field === 'watchedOn' && this.watchedOn, input);
    });
    this.element.replaceChildren(h('summary', {}, '더 적기'), ...rows);
  }
}

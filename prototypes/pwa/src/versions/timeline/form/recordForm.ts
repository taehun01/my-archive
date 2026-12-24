/** 기록 추가·수정 시트. 언제 → 무엇을 → 얼마나 좋았는지 순서로 한 화면에서 적는다. */
import type { Archive } from '../../../shared/archive';
import { formatDate, today } from '../../../shared/dates';
import { h } from '../../../shared/dom';
import type { RecordDraft } from '../../../shared/recordDraft';
import { confirmDiscard } from '../../../shared/ui/confirm';
import { Sheet } from '../../../shared/ui/sheet';
import { StarInput } from '../../../shared/ui/stars';
import { WorkInfoFields } from '../../../shared/ui/workInfo';
import type { ArchiveRecord } from '../../../types/record';
import { DayPicker } from './dayPicker';
import { WorkCard } from './workCard';
import { WorkPicker } from './workPicker';

export function openRecordForm(archive: Archive, draft: RecordDraft, onSaved: (record: ArchiveRecord) => void): void {
  let hasTyped = false;
  const sheet = new Sheet({ class: 'tl-form', canClose: () => (!draft.isDirty && !hasTyped) || confirmDiscard() });
  sheet.heading.textContent = draft.editing ? '기록 고치기' : '새 기록';
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const showError = (message: string | null): void => {
    error.hidden = message === null;
    error.textContent = message ?? '';
  };
  const save = (): void => {
    if (!sheet.isOpen) {
      return;
    }
    const built = draft.build();
    if (!built.ok) {
      showError(built.error);
      if (built.field === 'title') {
        picker.start();
      }
      return;
    }
    const saved = archive.save(built.payload, draft.editing);
    if (!saved.ok) {
      showError(saved.error);
      return;
    }
    void sheet.close();
    onSaved(saved.record);
  };
  const saveBtn = h('button', { class: 'btn btn-primary', onclick: save });

  const work = new WorkCard(archive, draft, () => showPicker(true), showError);
  const slot = h('div', {});
  const picker = new WorkPicker(archive, draft, () => { hasTyped = true; showError(null); }, () => {
    showPicker(false);
    work.focus();
  });
  const showPicker = (isPicking: boolean): void => {
    slot.replaceChildren(isPicking ? picker.element : work.element);
    sheet.dialog.classList.toggle('is-picking', isPicking);
    if (isPicking) {
      picker.start();
    }
    update();
  };
  const score = h('span', { class: 'tl-form-score', 'aria-live': 'polite' });
  const stars = new StarInput({ value: draft.rating, onChange: (rating) => draft.set({ rating }) });
  const info = new WorkInfoFields(draft);
  const update = (): void => {
    showError(null);
    work.update();
    info.update();
    score.textContent = `${draft.rating}점`;
    const { watchedDate } = draft;
    saveBtn.textContent = draft.editing ? '고친 내용 저장'
      : watchedDate === null ? '날짜 없이 기록' : watchedDate === today() ? '오늘 날짜로 기록' : `${formatDate(watchedDate)}로 기록`;
  };
  draft.onChange = update;

  sheet.body.append(
    h('section', { class: 'tl-form-part' }, h('h3', {}, '언제'),
      new DayPicker(archive, draft.watchedDate, (watchedDate) => draft.set({ watchedDate })).element),
    h('section', { class: 'tl-form-part' }, h('h3', {}, '무엇을'), slot),
    h('section', { class: 'tl-form-part tl-form-rating' }, h('h3', {}, '별점'), stars.element, score),
    info.element);
  sheet.foot.append(error, saveBtn);
  sheet.open();
  showPicker(!draft.title);
  sheet.body.scrollTop = 0;
}

/** 작품 꽂기·고치기 시트. 표지를 고르는 단계와 별점·날짜를 적는 단계를 오간다. */
import type { Archive } from '../../shared/archive';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import type { RecordDraft } from '../../shared/recordDraft';
import { confirmDiscard } from '../../shared/ui/confirm';
import { Sheet } from '../../shared/ui/sheet';
import type { ArchiveRecord } from '../../types/record';
import { CoverSearch } from './coverSearch';
import { savePrefs } from '../prefs';
import { EntryDetails } from './entryDetails';

/** 보고 싶은 작품을 찾아 담는 시트. 닫을 때까지 여러 작품을 이어서 담는다. */
export function openWishSearch(archive: Archive, draft: RecordDraft): void {
  const sheet = new Sheet({ class: 'lib-form' });
  const search = new CoverSearch(archive, draft, { isWishing: true, onInput: () => {}, onPick: () => {} });
  sheet.dialog.dataset.stage = 'search';
  sheet.heading.textContent = '보고 싶은 작품 담기';
  sheet.body.replaceChildren(search.element);
  sheet.foot.replaceChildren(h('button', { class: 'btn btn-primary', onclick: () => void sheet.close() }, '완료'));
  search.start();
  sheet.open();
  search.focus();
}

export function openEntryForm(archive: Archive, draft: RecordDraft, onSaved: (record: ArchiveRecord) => void): void {
  let hasTyped = false;
  const sheet = new Sheet({
    class: 'lib-form',
    canClose: () => (!draft.isDirty && !hasTyped) || confirmDiscard(),
  });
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
      return;
    }
    const saved = archive.save(built.payload, draft.editing, draft.wish);
    if (!saved.ok) {
      showError(saved.error);
      return;
    }
    if (!draft.editing) {
      savePrefs({ lastCategory: draft.categoryId });
    }
    void sheet.close();
    onSaved(saved.record);
  };
  const saveBtn = h('button', { class: 'btn btn-primary', onclick: save }, draft.editing ? '고친 내용 저장' : '서재에 꽂기');
  const backBtn = h('button', { class: 'round-btn', 'aria-label': '다른 작품 고르기', onclick: () => showSearch() }, icon('back'));

  const details = new EntryDetails(archive, draft, { onChangeWork: () => showSearch(), onError: showError });
  const search = new CoverSearch(archive, draft, {
    onInput: () => { hasTyped = true; },
    onPick: () => showDetails(),
  });
  draft.onChange = () => {
    showError(null);
    details.update();
  };

  const showSearch = (): void => {
    sheet.dialog.dataset.stage = 'search';
    sheet.heading.textContent = '작품 고르기';
    sheet.lead.replaceChildren();
    sheet.body.replaceChildren(search.element);
    sheet.foot.replaceChildren();
    search.start();
  };
  const showDetails = (): void => {
    sheet.dialog.dataset.stage = 'details';
    sheet.heading.textContent = draft.editing ? '기록 고치기' : '서재에 꽂기';
    sheet.lead.replaceChildren(...(draft.editing ? [] : [backBtn]));
    sheet.body.replaceChildren(details.element);
    sheet.foot.replaceChildren(error, saveBtn);
    sheet.body.scrollTop = 0;
    details.update();
  };

  if (draft.title) {
    showDetails();
  } else {
    showSearch();
  }
  sheet.open();
  if (!draft.title) {
    search.focus();
  }
}

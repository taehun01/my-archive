/** 제목, 작품 연결, 사진, 카테고리, 작품 정보를 고치는 시트. 제목을 고치면 맞는 작품을 다시 찾아 준다. */
import type { Archive } from '../../shared/archive';
import { h } from '../../shared/dom';
import { LiveSearch } from '../../shared/liveSearch';
import { RecordDraft } from '../../shared/recordDraft';
import { confirmDiscard } from '../../shared/ui/confirm';
import { enablePhotoDrop, pickPhoto } from '../../shared/ui/photo';
import { createPoster, setPoster } from '../../shared/ui/poster';
import { Sheet } from '../../shared/ui/sheet';
import { showToast } from '../../shared/ui/toast';
import { WorkInfoFields } from '../../shared/ui/workInfo';
import type { ArchiveRecord } from '../../types/record';
import { Results } from './results';
import { createThumbCover } from './thumb';

export function openEditForm(archive: Archive, record: ArchiveRecord, onSaved: (record: ArchiveRecord) => void): void {
  const draft = RecordDraft.edit(record);
  const sheet = new Sheet({ class: 'qk-edit', canClose: () => !draft.isDirty || confirmDiscard() });
  sheet.heading.textContent = '기록 고치기';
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
    const saved = built.ok ? archive.save(built.payload, record) : built;
    if (!saved.ok) {
      showError(saved.error);
      return;
    }
    void sheet.close();
    onSaved((saved as { record: ArchiveRecord }).record);
    showToast('고쳤어요');
  };

  const results = new Results(archive, {
    onPick: ({ result }) => {
      draft.selectWork(result);
      title.value = draft.title;
      search.setQuery('', []);
    },
    onDirect: () => search.setQuery('', []),
    onRetry: () => search.retry(),
  }, '그대로 쓰기');
  results.element.hidden = true;
  const search = new LiveSearch((state) => results.render(state, state.query));
  const title = h('input', {
    class: 'field-input', value: draft.title, 'aria-label': '작품 제목', autocomplete: 'off', enterkeyhint: 'done', maxLength: 200,
    oninput: () => {
      draft.setTitle(title.value);
      search.setQuery(title.value, [draft.categoryId]);
    },
  });
  const options = { width: 84, eager: true, cover: () => createThumbCover(archive.getCategory(draft.categoryId)) };
  const poster = createPoster(draft.posterUrl, { ...options, class: 'qk-thumb' });
  const photo = { onPick: (url: string) => draft.setPoster(url), onError: showError };
  const removePhoto = h('button', { class: 'text-btn', onclick: () => draft.setPoster(null) }, '사진 빼기');
  const chips = h('div', { class: 'qk-chips is-wrapped', role: 'group', 'aria-label': '카테고리' },
    ...archive.categories.items.map(({ id, label }) => h('button', {
      class: 'qk-chip', 'data-id': id, onclick: () => draft.set({ categoryId: id }),
    }, label)));
  const info = new WorkInfoFields(draft);
  let shown = '';
  const update = (): void => {
    showError(null);
    removePhoto.hidden = !draft.posterUrl;
    for (const chip of chips.children) {
      chip.setAttribute('aria-pressed', String((chip as HTMLElement).dataset.id === draft.categoryId));
    }
    const key = draft.posterUrl ?? draft.categoryId;
    if (key !== shown) {
      shown = key;
      setPoster(poster, draft.posterUrl, options);
    }
    info.update();
  };
  draft.onChange = update;
  update();

  const work = h('div', { class: 'qk-edit-work' }, poster,
    h('div', {}, title, h('div', { class: 'qk-edit-photo' },
      h('button', { class: 'text-btn', onclick: () => pickPhoto(photo) }, '내 사진'), removePhoto)));
  enablePhotoDrop(work, photo);
  sheet.body.append(work, results.element,
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, '카테고리'), chips), info.element);
  sheet.foot.append(error, h('button', { class: 'btn btn-primary', onclick: save }, '저장'));
  sheet.open();
}

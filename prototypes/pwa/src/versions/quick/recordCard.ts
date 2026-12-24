/** 저장한 기록 카드. 별점과 날짜는 누르는 즉시 저장되고, 나머지는 고치기 폼으로 넘긴다. */
import type { Archive } from '../../shared/archive';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import { RecordDraft } from '../../shared/recordDraft';
import { confirmAction } from '../../shared/ui/confirm';
import { DateChips } from '../../shared/ui/dateChips';
import { Sheet } from '../../shared/ui/sheet';
import { StarInput } from '../../shared/ui/stars';
import { showToast } from '../../shared/ui/toast';
import { createWorkInfo } from '../../shared/ui/workInfo';
import type { ArchiveRecord } from '../../types/record';
import { openEditForm } from './editForm';
import { createThumb } from './thumb';

export function openRecordCard(archive: Archive, id: string, onAgain: (record: ArchiveRecord) => void): void {
  const sheet = new Sheet({ class: 'qk-card', label: '기록' });
  const render = (record: ArchiveRecord): void => {
    const change = (values: Partial<Pick<RecordDraft, 'rating' | 'watchedDate'>>): void => {
      const current = archive.find(id) ?? record;
      const draft = RecordDraft.edit(current);
      draft.set(values);
      const built = draft.build();
      const saved = built.ok ? archive.save(built.payload, current) : built;
      if (saved.ok) {
        showToast('바꿨어요', { duration: 1400 });
      } else {
        showToast(saved.error, { isError: true });
        render(current);
      }
    };
    const count = archive.getSameWork(record).length;
    const kind = [archive.getCategory(record.categoryId).label, record.movie?.releaseYear, count > 1 && `${count}번 기록`].filter(Boolean).join(' · ');
    sheet.body.replaceChildren(
      h('div', { class: 'qk-card-work' }, createThumb(archive, record, 84), h('div', {}, h('h2', {}, record.title), h('p', {}, kind))),
      new StarInput({ value: record.rating, onChange: () => {}, onCommit: (rating) => change({ rating }) }).element,
      new DateChips(record.watchedDate, (watchedDate) => change({ watchedDate })).element,
      h('div', { class: 'qk-card-actions' },
        h('button', { class: 'btn btn-primary', onclick: () => void sheet.close().then(() => onAgain(archive.find(id) ?? record)) }, icon('again'), '한 번 더'),
        h('button', {
          class: 'btn btn-quiet', onclick: () => openEditForm(archive, archive.find(id) ?? record, render),
        }, icon('edit'), '고치기'),
        h('button', { class: 'btn btn-quiet', onclick: () => void remove(record) }, icon('trash'), '삭제')),
      createWorkInfo(record));
  };
  const remove = async (record: ArchiveRecord): Promise<void> => {
    if (!await confirmAction({ title: `‘${record.title}’ 기록을 삭제할까요?`, message: '되돌릴 수 없어요.', action: '삭제' })) {
      return;
    }
    const result = archive.remove(id);
    if (result.ok) {
      void sheet.close();
      showToast('삭제했어요');
    } else {
      showToast(result.error, { isError: true });
    }
  };
  const record = archive.find(id);
  if (record) {
    render(record);
    sheet.open();
  }
}

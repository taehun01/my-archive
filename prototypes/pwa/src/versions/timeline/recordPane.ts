/** 기록 하나의 내용. 아이폰에서는 시트에, 넓은 화면에서는 오른쪽 칸에 넣는다. */
import type { Archive } from '../../shared/archive';
import { formatAgo, formatDate, parseIso, WEEKDAYS } from '../../shared/dates';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import { confirmAction } from '../../shared/ui/confirm';
import { createStars } from '../../shared/ui/stars';
import { showToast } from '../../shared/ui/toast';
import { createWorkInfo } from '../../shared/ui/workInfo';
import type { ArchiveRecord } from '../../types/record';
import { createTimelinePoster } from './entry';

export interface PaneHandlers {
  onEdit(record: ArchiveRecord): void;
  onAgain(record: ArchiveRecord): void;
  onOpen(record: ArchiveRecord): void;
  onRemoved(): void;
}

export function createRecordPane(archive: Archive, record: ArchiveRecord, handlers: PaneHandlers): HTMLElement {
  const category = archive.getCategory(record.categoryId);
  const remove = async (): Promise<void> => {
    const confirmed = await confirmAction({
      title: '이 날의 기록을 지울까요?',
      message: `${record.watchedDate ? formatDate(record.watchedDate) + ' · ' : ''}${record.title}`,
      action: '삭제',
    });
    if (!confirmed) {
      return;
    }
    const result = archive.remove(record.id);
    if (result.ok) {
      handlers.onRemoved();
      showToast('기록을 지웠어요');
    } else {
      showToast(result.error, { isError: true });
    }
  };
  return h('article', { class: 'tl-record' },
    createDateLeaf(record.watchedDate),
    h('div', { class: 'tl-record-work' },
      createTimelinePoster(archive, record, 112, true),
      h('div', {},
        h('p', { class: 'tl-record-kind' }, [category.label, record.movie?.releaseYear].filter(Boolean).join(' · ')),
        h('h2', {}, record.title),
        h('p', { class: 'tl-record-rating' }, createStars(record.rating), h('span', {}, `${record.rating}점`)))),
    h('div', { class: 'tl-record-actions' },
      h('button', { class: 'btn btn-quiet', onclick: () => handlers.onAgain(record) }, icon('again'), '다시 기록'),
      h('button', { class: 'btn btn-quiet', onclick: () => handlers.onEdit(record) }, icon('edit'), '수정'),
      h('button', { class: 'btn btn-quiet', onclick: () => void remove() }, icon('trash'), '삭제')),
    createHistory(archive, record, handlers),
    createWorkInfo(record));
}

/** 일력 한 장처럼 날짜를 크게 보여 준다. */
function createDateLeaf(date: string | null): HTMLElement {
  if (!date) {
    return h('header', { class: 'tl-leaf is-empty' }, h('span', { class: 'tl-leaf-month' }, '날짜를 남기지 않은 기록'));
  }
  const { year, month, day, weekday } = parseIso(date);
  return h('header', { class: 'tl-leaf' + (weekday === 0 ? ' is-sunday' : weekday === 6 ? ' is-saturday' : '') },
    h('span', { class: 'tl-leaf-day' }, String(day)),
    h('span', { class: 'tl-leaf-month' }, `${year}년 ${month}월`),
    h('span', { class: 'tl-leaf-week' }, `${WEEKDAYS[weekday]}요일 · ${formatAgo(date)}`));
}

/** 같은 작품을 만난 날들을 이어 보여 준다. */
function createHistory(archive: Archive, record: ArchiveRecord, { onOpen }: PaneHandlers): HTMLElement {
  const same = archive.getSameWork(record);
  return h('section', { class: 'tl-history', hidden: same.length < 2 },
    h('h3', {}, `이 작품을 만난 날 ${same.length}번`),
    h('ol', {}, ...same.map((item) => h('li', { 'aria-current': item.id === record.id ? 'true' : null },
      h('button', { disabled: item.id === record.id, onclick: () => onOpen(item) },
        h('span', {}, item.watchedDate ? formatDate(item.watchedDate) : '날짜 없음'), createStars(item.rating))))));
}

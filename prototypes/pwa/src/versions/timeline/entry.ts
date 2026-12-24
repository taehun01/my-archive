/** 타임라인의 기록 한 줄과, 포스터가 없을 때 쓰는 카테고리 표지. */
import type { Archive } from '../../shared/archive';
import { formatDate } from '../../shared/dates';
import { h } from '../../shared/dom';
import { categoryIcon } from '../../shared/icons';
import { createRecordPoster } from '../../shared/ui/poster';
import { createStars } from '../../shared/ui/stars';
import { getIconColor } from '../../services/backgroundData';
import type { ArchiveRecord, Category } from '../../types/record';

export function createTile({ icon, color }: Category): HTMLElement {
  const tile = h('span', { class: 'tl-tile' }, categoryIcon(icon));
  tile.style.setProperty('--cat', getIconColor(icon, color).colors[0]);
  return tile;
}

export function createTimelinePoster(archive: Archive, record: ArchiveRecord, width: number, eager = false): HTMLElement {
  return createRecordPoster(record, {
    width, eager, class: 'tl-poster', cover: () => createTile(archive.getCategory(record.categoryId)),
  });
}

interface EntryOptions {
  /** 같은 작품을 몇 번째로 기록한 것인지. */
  nth: number;
  showDate: boolean;
  onOpen(record: ArchiveRecord): void;
}

export function createEntry(archive: Archive, record: ArchiveRecord, { nth, showDate, onOpen }: EntryOptions): HTMLElement {
  const category = archive.getCategory(record.categoryId);
  return h('button', { class: 'tl-entry', 'data-id': record.id, onclick: () => onOpen(record) },
    createTimelinePoster(archive, record, 52),
    h('span', { class: 'tl-entry-text' },
      h('span', { class: 'tl-entry-title' }, record.title),
      h('span', { class: 'tl-entry-meta' },
        createStars(record.rating),
        h('span', {}, category.label),
        showDate && h('span', {}, record.watchedDate ? formatDate(record.watchedDate) : '날짜 없음'),
        nth > 1 && h('span', { class: 'tl-again' }, `${nth}번째`))));
}

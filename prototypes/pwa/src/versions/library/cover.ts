/** 포스터가 없는 작품에 입히는 천 표지. 제목과 카테고리 색으로 만든다. */
import { h } from '../../shared/dom';
import { categoryIcon } from '../../shared/icons';
import { createRecordPoster } from '../../shared/ui/poster';
import { getIconColor } from '../../services/backgroundData';
import type { ArchiveRecord, Category } from '../../types/record';
import type { Archive } from '../../shared/archive';

export function createCover(title: string, category: Category): HTMLElement {
  const cover = h('span', { class: 'lib-cover' },
    h('span', { class: 'lib-cover-title' }, title),
    categoryIcon(category.icon));
  cover.style.setProperty('--cat', getIconColor(category.icon, category.color).colors[0]);
  return cover;
}

export function createLibraryPoster(archive: Archive, record: ArchiveRecord, width: number, eager = false): HTMLElement {
  return createRecordPoster(record, {
    width, eager, class: 'lib-poster', cover: () => createCover(record.title, archive.getCategory(record.categoryId)),
  });
}

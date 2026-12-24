/** 작은 포스터. 없으면 카테고리 아이콘을 보여 준다. */
import type { Archive } from '../../shared/archive';
import { h } from '../../shared/dom';
import { categoryIcon } from '../../shared/icons';
import { createRecordPoster } from '../../shared/ui/poster';
import { getIconColor } from '../../services/backgroundData';
import type { ArchiveRecord, Category } from '../../types/record';

export function createThumbCover({ icon, color }: Category): HTMLElement {
  const cover = h('span', { class: 'qk-cover' }, categoryIcon(icon));
  cover.style.setProperty('--cat', getIconColor(icon, color).colors[0]);
  return cover;
}

export function createThumb(archive: Archive, record: ArchiveRecord, width: number): HTMLElement {
  return createRecordPoster(record, {
    width, class: 'qk-thumb', cover: () => createThumbCover(archive.getCategory(record.categoryId)),
  });
}

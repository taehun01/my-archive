/** 포스터 보기: 달마다 포스터를 바둑판으로 펼치고 날짜는 모서리에 붙인다. */
import { formatDate, formatFullDate, parseIso } from '../../../shared/dates';
import { h } from '../../../shared/dom';
import { createRecordPoster } from '../../../shared/ui/poster';
import { createStars } from '../../../shared/ui/stars';
import type { Archive } from '../../../shared/archive';
import type { ArchiveRecord } from '../../../types/record';
import { createTile } from '../entry';
import { getDayKind, isMonth } from '../sections';
import type { ViewContext } from './index';
import { createSectionHead } from './sectionHead';

export function renderPosters({ archive, sections, onOpen }: ViewContext): Node[] {
  return sections.map((section) => h('section', { class: 'tl-section', 'data-key': section.key, 'aria-label': section.label },
    createSectionHead(section),
    h('ul', { class: 'tl-posters' }, ...section.records.map((record) => {
      const { watchedDate: date } = record;
      return h('li', {}, h('button', {
        class: 'tl-shot', 'data-id': record.id, onclick: () => onOpen(record),
        'aria-label': [date && formatFullDate(date), record.title, `${record.rating}점`].filter(Boolean).join(', '),
      }, createShotPoster(archive, record),
      date && h('span', { class: 'tl-shot-day' + getDayKind(date) }, isMonth(section) ? String(parseIso(date).day) : formatDate(date)),
      createStars(record.rating)));
    }))));
}

/** 이 보기에는 제목이 따로 없으므로 포스터가 없으면 표지에 제목을 적는다. */
function createShotPoster(archive: Archive, record: ArchiveRecord): HTMLElement {
  return createRecordPoster(record, {
    width: 110, class: 'tl-poster', cover: () => {
      const tile = createTile(archive.getCategory(record.categoryId));
      tile.classList.add('has-title');
      tile.append(h('span', {}, record.title));
      return tile;
    },
  });
}

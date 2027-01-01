/** 진열장의 기록 하나. 격자에서는 포스터 아래에, 목록에서는 포스터 옆에 제목과 날짜, 별점을 적는다. */
import type { Archive } from '../../shared/archive';
import { formatDate } from '../../shared/dates';
import { h } from '../../shared/dom';
import { createStars } from '../../shared/ui/stars';
import { formatRating, getCreator, getExcerpt } from '../../shared/works';
import { getStatusNote } from '../../services/recordFields';
import type { ArchiveRecord, SortOrder } from '../../types/record';
import { createLibraryPoster } from '../cover';
import type { WallLayout } from '../prefs';

export interface WallLook {
  readonly layout: WallLayout;
  readonly sort: SortOrder;
  /** 여러 카테고리를 함께 보는 중이면 목록에 카테고리도 적는다. */
  readonly showsCategory: boolean;
  /** 해마다 나눈 단에서는 단의 이름에 해가 있어 날짜에 적지 않는다. */
  readonly omitsYear: boolean;
}

const posterWidths: Record<WallLayout, number> = { grid: 120, large: 180, list: 76 };
const join = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(' · ');

export function createWallItem(archive: Archive, record: ArchiveRecord, look: WallLook, onOpen: (poster: HTMLElement) => void): HTMLElement {
  const { layout, sort, showsCategory, omitsYear } = look;
  const { title, rating, watchedDate, notes, movie } = record;
  const poster = createLibraryPoster(archive, record, posterWidths[layout]);
  poster.dataset.id = record.id;
  const year = movie?.releaseYear && `${movie.releaseYear}년`;
  const when = join(getStatusNote(record), watchedDate && formatDate(watchedDate, omitsYear));
  // 평점순은 단마다 별점을 적어 둔다.
  const stars = sort !== 'rating' && createStars(rating);
  const label = [title, notes?.season, sort === 'release' && year, when, formatRating(rating)].filter(Boolean).join(', ');
  const open = (): void => onOpen(poster);
  if (layout === 'list') {
    const facts = join(showsCategory && archive.getCategory(record.categoryId).label, notes?.season, year, getCreator(record));
    const excerpt = getExcerpt(record);
    return h('button', { class: 'lib-wall-row', 'aria-label': label, onclick: open }, poster,
      h('span', { class: 'lib-wall-row-text' },
        h('span', { class: 'lib-wall-name' }, title),
        facts && h('span', { class: 'lib-wall-note' }, facts),
        excerpt && h('span', { class: 'lib-wall-excerpt' }, excerpt),
        h('span', { class: 'lib-wall-row-foot' }, stars, h('span', { class: 'lib-wall-note' }, when))));
  }
  return h('button', { class: 'lib-wall-item', 'aria-label': label, onclick: open }, poster,
    h('span', { class: 'lib-wall-name' }, title),
    notes?.season && h('span', { class: 'lib-wall-note' }, notes.season),
    // 출시 연도순에서는 순서를 알 수 있게 날짜 대신 연도를 적는다.
    (sort === 'release' ? year : when) && h('span', { class: 'lib-wall-note' }, sort === 'release' ? year! : when),
    stars);
}

/** 리캡의 숫자와 막대: 숫자 칸, 달마다·별점마다 세로 막대, 카테고리와 장르의 가로 막대, 거듭 만난 이름. 셀 것이 없으면 null. */
import type { Archive } from '../../shared/archive';
import { h } from '../../shared/dom';
import { categoryIcon } from '../../shared/icons';
import { formatRating } from '../../shared/works';
import { getIconColor } from '../../services/iconColors';
import { getMovieMinutes, getPages, type Recap, type RecapCount } from '../../services/recap';

const format = (value: number): string => value.toLocaleString('ko-KR');

export function createSection(title: string, detail: string | null | undefined, ...content: (Node | null)[]): HTMLElement {
  return h('section', { class: 'lib-recap-part' }, h('div', { class: 'lib-recap-heading' }, h('h2', {}, title), detail && h('p', {}, detail)), ...content);
}

/** 125분을 '2시간 5분'으로. */
function formatMinutes(minutes: number): string {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return [hours > 0 && `${format(hours)}시간`, rest > 0 && `${rest}분`].filter(Boolean).join(' ');
}

export function createFacts(recap: Recap): HTMLElement | null {
  const { records, works, rated, average } = recap;
  const perfect = rated.filter(({ rating }) => rating === 5).length;
  const [minutes, pages] = [getMovieMinutes(records), getPages(records)];
  const facts = ([
    ['평균 별점', average !== null && `${average.toFixed(1)}점`],
    ['별 다섯 개', perfect > 0 && `${format(perfect)}작품`],
    // 다시 보거나 시즌을 나눠 적었을 때만 작품 수와 다르다.
    ['남긴 기록', records.length > works.length && `${format(records.length)}개`],
    ['영화를 본 시간', minutes > 0 && formatMinutes(minutes)],
    ['다 읽은 쪽수', pages > 0 && `${format(pages)}쪽`],
  ] as const).filter(([, value]) => value);
  return facts.length === 0 ? null : h('dl', { class: 'lib-recap-facts' }, ...facts.map(([name, value]) => h('div', {}, h('dt', {}, name), h('dd', {}, value))));
}

interface Bar {
  readonly count: number;
  readonly label: string;
  readonly spoken: string;
}

/** 세로 막대. 가장 긴 것을 밝게 한다. */
function createBars(bars: readonly Bar[], tint: 'ink' | 'star'): HTMLElement {
  const most = Math.max(1, ...bars.map(({ count }) => count));
  return h('ul', { class: `lib-recap-bars is-${tint}` }, ...bars.map(({ count, label, spoken }) => {
    const bar = h('i', { class: count === 0 ? 'is-empty' : count === most ? 'is-most' : '' });
    bar.style.setProperty('--size', String(count / most));
    return h('li', { role: 'img', 'aria-label': `${spoken} ${count}개` }, h('span', {}, count > 0 ? format(count) : ''), bar, h('span', {}, label));
  }));
}

export function createMonthBars({ slots }: Recap): HTMLElement {
  return createBars(slots.map(({ number, records }) => ({ count: records.length, label: String(number), spoken: `${number}월` })), 'ink');
}

export function createRatings({ ratings, rated }: Recap): HTMLElement | null {
  if (rated.length <= 2) {
    return null;
  }
  const most = Math.max(...ratings.map(({ count }) => count));
  const favorites = ratings.filter(({ count }) => count === most);
  // 셋 이상이 같으면 말하지 않는다.
  const detail = favorites.length <= 2 ? favorites.map(({ rating }) => formatRating(rating)).join('과 ') + '을 가장 많이 줬어요' : null;
  return createSection('별점', detail, createBars(ratings.map(({ rating, count }) => ({
    // 자리가 좁아 정수 별점만 적는다.
    count, label: Number.isInteger(rating) ? String(rating) : '', spoken: formatRating(rating),
  })), 'star'));
}

/** 이름, 막대, 수를 한 줄로. */
function createRows<Item>(counts: readonly RecapCount<Item>[], describe: (item: Item) => { label: string; icon?: Node; color?: string }): HTMLElement {
  return h('ul', { class: 'lib-recap-rows' }, ...counts.map(({ item, count }) => {
    const { label, icon, color } = describe(item);
    const row = h('li', {}, icon ?? null, h('span', { class: 'lib-recap-row-name' }, label), h('span', {}, format(count)), h('i', { 'aria-hidden': 'true' }));
    row.style.setProperty('--size', String(count / counts[0].count));
    if (color) {
      row.style.setProperty('--cat', color);
    }
    return row;
  }));
}

export function createCategories(archive: Archive, { categories }: Recap): HTMLElement | null {
  return categories.length < 2 ? null : createSection('무엇을 만났나', null, createRows(categories, (id) => {
    const { label, icon, color } = archive.getCategory(id);
    return { label, icon: categoryIcon(icon), color: getIconColor(icon, color).color };
  }));
}

export function createGenres({ genres }: Recap): HTMLElement | null {
  return genres.length === 0 ? null : createSection('자주 만난 장르', null, createRows(genres.slice(0, 5), (label) => ({ label })));
}

export function createPeople({ people }: Recap): HTMLElement | null {
  return people.length === 0 ? null : createSection('거듭 만난 이름', '두 작품 이상에서 만났어요',
    h('ul', { class: 'lib-recap-people' }, ...people.slice(0, 5).map(({ item: { name, role }, count }) => h('li', {},
      h('strong', {}, name), h('span', {}, role), h('span', {}, `${count}작품`)))));
}

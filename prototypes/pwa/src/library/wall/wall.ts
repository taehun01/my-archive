/** 진열장: 한 카테고리나 전체의 기록을 포스터로 하나씩 펼쳐 보고, 찾고, 골라 보고, 정렬한다. */
import type { Archive } from '../../shared/archive';
import { today } from '../../shared/dates';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import { createBookCredit } from '../../shared/ui/bookCredit';
import { openMenuBelow } from '../../shared/ui/menu';
import { createStars } from '../../shared/ui/stars';
import { formatRating, pickWorks } from '../../shared/works';
import { getStatusMessage } from '../../services/recordFields';
import { filterRecords, isEmptyFilter, type RecordFilter } from '../../services/recordFilter';
import { findRecords } from '../../services/recordFinder';
import { sortRecords } from '../../services/recordSort';
import { getWallFacts, groupRecords, type WallGroup } from '../../services/wallView';
import { type ArchiveRecord, type CategoryId, SORT_ORDERS, type SortOrder } from '../../types/record';
import { PosterGlow } from '../posterGlow';
import { attachPosterMenu, type OpenDraft } from '../posterMenu';
import { readPrefs, savePrefs, WALL_LAYOUTS, type WallLayout } from '../prefs';
import { Watching } from '../watching';
import { createFilterButtons } from './filterBar';
import { createWallItem, type WallLook } from './wallItem';

const sortLabels: Record<SortOrder, string> = {
  recent: '최근 본 순', oldest: '오래전에 본 순', added: '추가한 순', title: '제목순', release: '출시 연도순', rating: '평점순',
};
const layoutLabels: Record<WallLayout, string> = { grid: '격자', large: '크게', list: '목록' };
/** 기록이 이보다 많아야 골라 보기와 해마다 나눈 단을 보여 준다. */
const FEW = 5;

interface WallHandlers {
  onBack(): void;
  onOpen(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement): void;
  onCategory(categoryId: CategoryId | 'all'): void;
  onAdd(categoryId?: CategoryId): void;
  onDraft: OpenDraft;
}

export class Wall {
  readonly element = h('main', { class: 'lib-wall' });
  private readonly archive: Archive;
  private readonly handlers: WallHandlers;
  private readonly prefs = readPrefs();
  private readonly title = h('h1', {});
  /** 제목 아래에 적는 작품 수. 찾거나 골라 보는 동안에는 고른 작품 수다. */
  private readonly count = h('p', { class: 'lib-wall-count', role: 'status' });
  private readonly tabs = h('div', { class: 'lib-tabs', role: 'group', 'aria-label': '카테고리' });
  private readonly facts = h('dl', { class: 'lib-wall-facts' });
  private readonly filters = h('div', { class: 'lib-wall-filters' });
  private readonly grid = h('div', { class: 'lib-wall-grid' });
  private readonly credit = createBookCredit();
  private readonly glow: PosterGlow;
  private readonly watching: Watching;
  private readonly search = h('input', {
    type: 'search', class: 'lib-search-input', placeholder: '제목, 사람, 초성', 'aria-label': '내 기록에서 찾기',
    enterkeyhint: 'search', autocomplete: 'off', oninput: () => this.renderRecords(),
    onkeydown: (event: KeyboardEvent) => { if (event.key === 'Enter') this.search.blur(); },
  });
  private readonly clearBtn = h('button', {
    class: 'lib-search-clear', 'aria-label': '검색어 지우기', hidden: true,
    onclick: () => { this.search.value = ''; this.renderRecords(); this.search.focus(); },
  }, icon('close'));
  private readonly sortLabel = h('span', {});
  private readonly sortBtn = h('button', { class: 'lib-chip', 'aria-haspopup': 'menu', onclick: () => this.openSort() }, this.sortLabel, icon('down'));
  private readonly layoutBtns = WALL_LAYOUTS.map((layout) => h('button', {
    'aria-label': layoutLabels[layout], title: layoutLabels[layout], onclick: () => this.setPrefs({ layout }),
  }, icon(layout)));
  private categoryId: CategoryId | 'all' = 'all';
  private filter: RecordFilter = {};
  /** 기록이 바뀌어 다시 그려야 하는지. */
  private isStale = true;
  /** 만들어 둔 작품 칸. 찾거나 정렬할 때 포스터를 다시 만들지 않는다. */
  private readonly items = new Map<ArchiveRecord, HTMLElement>();
  private itemsKey = '';
  private look: WallLook = { layout: 'grid', sort: 'recent', showsCategory: true, omitsYear: false };
  private shown: readonly ArchiveRecord[] = [];

  constructor(archive: Archive, handlers: WallHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    this.glow = new PosterGlow(archive);
    this.watching = new Watching(archive, handlers);
    this.element.append(this.glow.element,
      h('header', { class: 'lib-bar' },
        h('button', { class: 'round-btn', 'aria-label': '뒤로', onclick: () => handlers.onBack() }, icon('back')),
        h('div', { class: 'lib-bar-title' }, this.title, this.count), h('span', {})),
      h('div', { class: 'lib-wall-tools' },
        h('label', { class: 'lib-search' }, icon('search'), this.search, this.clearBtn), this.tabs),
      this.facts, this.watching.element,
      h('div', { class: 'lib-wall-view' }, this.filters,
        h('div', { class: 'lib-wall-look' }, this.sortBtn,
          h('div', { class: 'lib-segment', role: 'group', 'aria-label': '모양' }, ...this.layoutBtns))),
      this.grid, this.credit);
    archive.onChange(() => {
      this.isStale = true;
      for (const record of this.items.keys()) {
        if (archive.find(record.id) !== record) {
          this.items.delete(record);
        }
      }
    });
  }

  /** 찾던 말과 고른 조건을 지운다. 다른 화면에서 새로 열 때 부른다. */
  clear(): void {
    if (this.search.value || !isEmptyFilter(this.filter)) {
      this.search.value = '';
      this.filter = {};
      this.isStale = true;
    }
  }

  show(categoryId: CategoryId | 'all'): void {
    // 상세 화면에서 돌아올 때는 그려 둔 포스터를 그대로 쓴다.
    if (categoryId === this.categoryId && !this.isStale) {
      return;
    }
    this.categoryId = categoryId;
    this.render();
    this.tabs.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  focusSearch(): void {
    this.search.focus();
  }

  render(): void {
    this.isStale = false;
    this.title.textContent = this.categoryId === 'all' ? '모든 작품' : this.archive.getCategory(this.categoryId).label;
    this.tabs.replaceChildren(...[{ id: 'all', label: '전체' }, ...this.archive.shownCategories].map(({ id, label }) => h('button', {
      class: 'lib-tab', 'aria-pressed': id === this.categoryId, onclick: () => this.handlers.onCategory(id),
    }, label)));
    const light = sortRecords(this.inCategory, 'recent').at(0);
    if (light) {
      void this.glow.show(light, [], () => false);
    } else {
      this.glow.clear();
    }
    this.renderRecords();
  }

  findPoster(id: string): HTMLElement | null {
    return this.grid.querySelector<HTMLElement>(`.poster[data-id="${CSS.escape(id)}"]`);
  }

  private get inCategory(): readonly ArchiveRecord[] {
    return this.archive.records.filter(({ categoryId }) => this.categoryId === 'all' || categoryId === this.categoryId);
  }

  private setPrefs(change: { sort?: SortOrder; layout?: WallLayout }): void {
    Object.assign(this.prefs, change);
    savePrefs(change);
    this.renderRecords();
  }

  private openSort(): void {
    openMenuBelow(this.sortBtn, '정렬', SORT_ORDERS.map((sort) => ({
      label: sortLabels[sort], isChecked: sort === this.prefs.sort, run: () => this.setPrefs({ sort }),
    })));
  }

  private setFilter(filter: RecordFilter): void {
    this.filter = filter;
    this.renderRecords();
  }

  private renderRecords(): void {
    const { sort, layout } = this.prefs;
    const query = this.search.value.trim();
    const { inCategory } = this;
    const isPicked = query !== '' || !isEmptyFilter(this.filter);
    const hasMany = inCategory.length > FEW;
    const records = sortRecords(findRecords(filterRecords(inCategory, this.filter), query), sort);
    this.shown = records;
    this.clearBtn.hidden = !query;
    this.credit.hidden = !records.some(({ movie }) => movie?.yes24Id !== undefined);
    this.count.textContent = this.getCountText(pickWorks(records).length, isPicked);

    const facts = query ? [] : getWallFacts(inCategory, today());
    this.facts.hidden = facts.length === 0;
    this.facts.replaceChildren(...facts.map(([name, value]) => h('div', {}, h('dt', {}, name), h('dd', {}, value))));
    this.watching.render(this.categoryId);
    this.watching.element.hidden ||= isPicked;
    this.filters.replaceChildren(...(hasMany || !isEmptyFilter(this.filter)
      ? createFilterButtons(this.filter, inCategory, this.categoryId, (filter) => this.setFilter(filter)) : []));
    this.sortLabel.textContent = sortLabels[sort];
    this.layoutBtns.forEach((button, index) => button.setAttribute('aria-pressed', String(WALL_LAYOUTS[index] === layout)));

    this.element.dataset.layout = layout;
    if (records.length === 0) {
      this.grid.replaceChildren(this.createEmpty(inCategory.length === 0, query));
      return;
    }
    const splitsYears = !query && hasMany;
    this.look = { layout, sort, showsCategory: this.categoryId === 'all', omitsYear: splitsYears && (sort === 'recent' || sort === 'oldest') };
    const key = JSON.stringify([this.look, this.archive.categories.items]);
    if (key !== this.itemsKey) {
      this.itemsKey = key;
      this.items.clear();
    }
    const groups = groupRecords(records, sort, splitsYears);
    this.grid.replaceChildren(...groups.map((group) => this.createGroup(group, groups.length > 1)));
  }

  private getCountText(count: number, isPicked: boolean): string {
    const { status } = this.filter;
    if (isPicked && status) {
      return getStatusMessage(status, this.categoryId, count);
    }
    const number = count.toLocaleString('ko-KR');
    return isPicked ? (count === 0 ? '맞는 작품이 없어요' : `작품 ${number}개를 골랐어요`)
      : count === 0 ? '아직 비어 있는 칸이에요' : `작품 ${number}개를 꽂아 두었어요`;
  }

  private createEmpty(isBlank: boolean, query: string): HTMLElement {
    const canClear = !isBlank && !isEmptyFilter(this.filter);
    return h('div', { class: 'lib-wall-empty' },
      h('p', {}, isBlank ? '첫 작품을 꽂아 보세요' : canClear ? '고른 조건에 맞는 작품이 없어요' : `‘${query}’ 작품은 서재에 없어요`),
      canClear
        ? h('button', { class: 'btn btn-quiet', onclick: () => this.setFilter({}) }, '조건 지우기')
        : h('button', { class: 'btn btn-quiet', onclick: () => this.handlers.onAdd(this.categoryId === 'all' ? undefined : this.categoryId) }, icon('plus'), '작품 꽂기'));
  }

  private createGroup({ heading, records }: WallGroup, showsCount: boolean): HTMLElement {
    const name = heading && ('year' in heading ? h('span', { class: 'lib-wall-year' }, heading.year ? `${heading.year}년` : '날짜 없음')
      : heading.rating === 0 ? h('span', {}, formatRating(0)) : createStars(heading.rating));
    return h('section', { class: 'lib-wall-group' },
      // 단이 하나뿐이면 맨 위의 작품 수와 겹쳐 적지 않는다.
      name && h('h2', { class: 'lib-wall-score' }, name, showsCount && h('span', {}, `${records.length}개`)),
      h('ul', { class: 'lib-wall-items' }, ...records.map((record) => this.getItem(record))));
  }

  private getItem(record: ArchiveRecord): HTMLElement {
    const item = this.items.get(record) ?? this.createItem(record);
    this.items.set(record, item);
    return item;
  }

  private createItem(record: ArchiveRecord): HTMLElement {
    const item = createWallItem(this.archive, record, this.look,
      (poster) => this.handlers.onOpen(record, this.shown, poster));
    attachPosterMenu(this.archive, item, record.title, () => [record], this.handlers.onDraft);
    return h('li', {}, item);
  }
}

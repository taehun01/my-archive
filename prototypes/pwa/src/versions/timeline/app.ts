/** 타임라인 화면을 짜고 잇는다. 화면은 하나이고 상세·추가·이동은 그 위에 뜬다. */
import type { Archive } from '../../shared/archive';
import { getWorkKey } from '../../shared/archive';
import { parseIso, today } from '../../shared/dates';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import { RecordDraft } from '../../shared/recordDraft';
import { openSettings } from '../../shared/ui/settingsSheet';
import { Sheet } from '../../shared/ui/sheet';
import { showToast } from '../../shared/ui/toast';
import type { ArchiveRecord } from '../../types/record';
import { createTimelinePoster } from './entry';
import { Feed } from './feed';
import { FilterBar } from './filterBar';
import { openRecordForm } from './form/recordForm';
import { createRecordPane, type PaneHandlers } from './recordPane';
import { createSections, findYearAgo, type Section } from './sections';
import { createTimeNav } from './timeNav';
import { views } from './views';

/** 이 폭부터 시간표와 상세를 양옆에 붙여 둔다. */
const wide = matchMedia('(min-width: 1100px)');

export class TimelineApp {
  private readonly archive: Archive;
  private readonly summary = h('p', { class: 'tl-summary' });
  private readonly notice = h('p', { class: 'notice', role: 'alert', hidden: true });
  private readonly memory = h('div', { class: 'tl-memory', hidden: true });
  private readonly side = h('aside', { class: 'tl-side', 'aria-label': '시간 이동' });
  private readonly pane = h('aside', { class: 'tl-pane', 'aria-label': '고른 기록' });
  private readonly here = h('span', {});
  private readonly prevBtn = h('button', { class: 'round-btn', 'aria-label': '더 최근으로', onclick: () => this.step(-1) }, icon('left'));
  private readonly nextBtn = h('button', { class: 'round-btn', 'aria-label': '더 예전으로', onclick: () => this.step(1) }, icon('right'));
  private readonly dock = h('nav', { class: 'tl-dock', 'aria-label': '시간 이동' }, this.prevBtn,
    h('button', { class: 'tl-dock-here', 'aria-label': '다른 달로 이동', onclick: () => this.openNav() }, this.here, icon('down')), this.nextBtn);
  private readonly feed: Feed;
  private readonly filter: FilterBar;
  private sections: Section[] = [];
  private current = '';
  private selected: ArchiveRecord | undefined;
  private detailSheet: Sheet | undefined;
  private readonly paneHandlers: PaneHandlers = {
    onEdit: (record) => this.openForm(RecordDraft.edit(record)),
    onAgain: (record) => this.openForm(RecordDraft.again(record, today())),
    onOpen: (record) => this.open(record),
    onRemoved: () => void this.detailSheet?.close(),
  };

  constructor(archive: Archive) {
    this.archive = archive;
    this.feed = new Feed(archive, (record) => this.open(record), (key) => this.setCurrent(key));
    this.filter = new FilterBar(archive, () => this.render(true));
    this.feed.setView(views.current);
    views.onChange((view) => {
      this.feed.setView(view);
      this.render();
    });
    archive.onChange(() => this.render());
    wide.addEventListener('change', () => this.render());
  }

  start(): void {
    document.body.append(h('div', { class: 'tl-app' }, this.side,
      h('main', { class: 'tl-main' },
        h('header', { class: 'tl-intro' },
          h('div', { class: 'tl-intro-top' }, h('h1', {}, '내 기록'),
            h('button', { class: 'round-btn', 'aria-label': '카테고리 관리', onclick: () => openSettings(this.archive) }, icon('settings'))),
          this.summary),
        this.notice, this.memory, this.filter.element, this.feed.element), this.pane),
    this.dock,
    h('button', { class: 'tl-add', onclick: () => this.add() }, icon('plus'), h('span', {}, '기록하기')));
    this.render();
  }

  private render(isFiltering = false): void {
    const { records, warning } = this.archive;
    const { year, month } = parseIso(today());
    const thisYear = records.filter(({ watchedDate }) => watchedDate?.startsWith(String(year)));
    const thisMonth = thisYear.filter(({ watchedDate }) => parseIso(watchedDate!).month === month);
    this.summary.textContent = records.length === 0 ? '무엇을 봤는지 날짜로 쌓아 두세요'
      : `올해 ${thisYear.length}개, 이번 달 ${thisMonth.length}개`;
    this.notice.hidden = !warning;
    this.notice.textContent = warning;
    this.filter.render();
    this.filter.element.hidden = records.length === 0;
    this.sections = createSections(records.filter((record) => this.filter.matches(record)), this.filter.order);
    this.renderMemory();
    this.feed.render(this.sections, this.createEmpty());
    this.dock.hidden = this.sections.length === 0;
    if (isFiltering && this.filter.isStuck) {
      this.filter.element.scrollIntoView({ block: 'start' });
    }
    this.renderPane();
  }

  private renderMemory(): void {
    const found = this.filter.isActive ? undefined : findYearAgo(this.archive.records);
    this.memory.hidden = !found;
    if (found) {
      const { record, years } = found;
      this.memory.replaceChildren(h('button', { onclick: () => this.open(record) },
        createTimelinePoster(this.archive, record, 40),
        h('span', {}, h('span', { class: 'tl-memory-when' }, years === 1 ? '작년 이맘때' : `${years}년 전 이맘때`),
          h('span', { class: 'tl-memory-title' }, record.title)), icon('right')));
    }
  }

  private createEmpty(): HTMLElement {
    const isFiltered = this.archive.records.length > 0;
    return h('div', { class: 'tl-empty' },
      !isFiltered && h('span', { class: 'tl-empty-day', 'aria-hidden': 'true' }, String(parseIso(today()).day)),
      h('p', {}, isFiltered ? '찾는 기록이 없어요' : '오늘부터 시작해 볼까요?'),
      h('button', { class: 'btn btn-quiet', onclick: () => (isFiltered ? this.filter.reset() : this.add()) },
        isFiltered ? '모든 기록 보기' : '첫 기록 남기기'));
  }

  private setCurrent(key: string): void {
    this.current = key;
    const index = this.sections.findIndex((section) => section.key === key);
    this.here.textContent = this.sections[index]?.label ?? '';
    this.prevBtn.disabled = index <= 0;
    this.nextBtn.disabled = index >= this.sections.length - 1;
    if (wide.matches) {
      this.side.replaceChildren(createTimeNav(this.sections, key, (target) => this.feed.scrollTo(target)));
    }
  }

  private step(direction: number): void {
    const target = this.sections[this.sections.findIndex(({ key }) => key === this.current) + direction];
    if (target) {
      this.feed.scrollTo(target.key);
    }
  }

  private openNav(): void {
    const sheet = new Sheet({ class: 'tl-nav-sheet' });
    sheet.heading.textContent = this.filter.order === 'recent' ? '언제로 갈까요?' : '몇 점으로 갈까요?';
    sheet.body.append(createTimeNav(this.sections, this.current, (key) => {
      void sheet.close().then(() => this.feed.scrollTo(key));
    }));
    sheet.open();
  }

  private open(record: ArchiveRecord): void {
    this.selected = record;
    this.feed.select(record.id);
    if (wide.matches) {
      this.renderPane();
      this.pane.scrollTop = 0;
      return;
    }
    this.detailSheet ??= new Sheet({
      class: 'tl-detail', label: '기록 상세',
      onClosed: () => {
        this.detailSheet = undefined;
        this.feed.select(undefined);
      },
    });
    this.detailSheet.body.replaceChildren(createRecordPane(this.archive, record, this.paneHandlers));
    if (!this.detailSheet.isOpen) {
      this.detailSheet.open();
    }
    this.detailSheet.body.scrollTop = 0;
  }

  /** 저장이나 삭제 뒤에도 고른 기록이 남아 있으면 새 내용으로 다시 그린다. */
  private renderPane(): void {
    const record = (this.selected && this.archive.find(this.selected.id)) ?? (wide.matches ? this.sections[0]?.records[0] : undefined);
    this.selected = record;
    if (wide.matches) {
      this.pane.replaceChildren(...(record ? [createRecordPane(this.archive, record, this.paneHandlers)] : []));
      this.feed.select(record?.id);
    } else if (record && this.detailSheet?.isOpen) {
      this.detailSheet.body.replaceChildren(createRecordPane(this.archive, record, this.paneHandlers));
    }
  }

  private add(): void {
    this.openForm(new RecordDraft(this.filter.categoryId ?? this.archive.categories.items[0].id, today()));
  }

  private openForm(draft: RecordDraft): void {
    openRecordForm(this.archive, draft, (record) => {
      void this.detailSheet?.close();
      if (!this.filter.matches(record)) {
        this.filter.reset();
      }
      this.feed.reveal(record.id);
      if (wide.matches) {
        this.open(record);
      }
      const times = this.archive.records.filter((item) => getWorkKey(item) === getWorkKey(record)).length;
      showToast(draft.editing ? '기록을 고쳤어요' : times > 1 ? `${times}번째 기록을 남겼어요` : '기록을 남겼어요');
    });
  }
}

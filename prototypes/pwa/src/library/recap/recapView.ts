/** 리캡: 한 달이나 한 해 동안 꽂은 작품을 모아 돌아본다. 기간의 이름과 앞뒤로 넘기는 버튼은 내려 읽는 동안에도 위에 남는다. */
import type { Archive } from '../../shared/archive';
import { today } from '../../shared/dates';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import { openMenuBelow } from '../../shared/ui/menu';
import {
  createRecap, getPeriod, getPeriodTitle, getPreviousPeriod, getRecapPeriods, getShortTitle, getSpan, type Recap, type RecapPeriod, type RecapSpan,
} from '../../services/recap';
import type { ArchiveRecord } from '../../types/record';
import { PosterGlow } from '../posterGlow';
import type { OpenDraft } from '../posterMenu';
import { createCategories, createFacts, createGenres, createPeople, createRatings } from './recapNumbers';
import { RecapPosters } from './recapPosters';

interface RecapHandlers {
  onBack(): void;
  onOpen(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement): void;
  onDraft: OpenDraft;
  /** 한 해의 리캡에서 그달을 연다. */
  onPeriod(period: RecapPeriod): void;
  /** 이 화면에서 기간을 넘겼을 때 부른다. */
  onMove(period: RecapPeriod): void;
}

export class RecapView {
  readonly element = h('main', { class: 'lib-recap' });
  private readonly archive: Archive;
  private readonly handlers: RecapHandlers;
  private readonly glow: PosterGlow;
  private readonly posters: RecapPosters;
  private readonly name = h('span', {});
  private readonly titleBtn = h('button', { class: 'lib-recap-title', 'aria-haspopup': 'menu', onclick: () => this.openPeriods() }, h('h1', {}, this.name), icon('down'));
  private readonly previousBtn = h('button', { class: 'round-btn', 'aria-label': '이전 기간', onclick: () => this.step(-1) }, icon('previous'));
  private readonly nextBtn = h('button', { class: 'round-btn', 'aria-label': '다음 기간', onclick: () => this.step(1) }, icon('right'));
  private readonly spanBtns = (['month', 'year'] as const).map((span) => [span, h('button', { onclick: () => this.setSpan(span) }, span === 'month' ? '월간' : '연간')] as const);
  private readonly content = h('div', { class: 'lib-recap-content' });
  private period: RecapPeriod = getPeriod('month', today());
  private isStale = true;
  /** 마지막으로 누른 포스터. 같은 작품이 여러 곳에 있어도 누른 자리로 돌아간다. */
  private opened: HTMLElement | null = null;

  constructor(archive: Archive, handlers: RecapHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    this.glow = new PosterGlow(archive);
    this.posters = new RecapPosters(archive, {
      ...handlers,
      onOpen: (record, context, source) => {
        this.opened = source;
        handlers.onOpen(record, context, source);
      },
    });
    this.element.append(this.glow.element,
      h('header', { class: 'lib-recap-bar' },
        h('button', { class: 'round-btn', 'aria-label': '뒤로', onclick: () => handlers.onBack() }, icon('back')),
        h('div', { class: 'lib-recap-move' }, this.previousBtn, this.titleBtn, this.nextBtn), h('span', {})),
      h('div', { class: 'lib-segment lib-recap-span', role: 'group', 'aria-label': '기간' }, ...this.spanBtns.map(([, button]) => button)),
      this.content);
    archive.onChange(() => { this.isStale = true; });
  }

  show(period: RecapPeriod): void {
    if (period !== this.period || this.isStale) {
      this.period = period;
      this.render();
    }
  }

  findPoster(id: string): HTMLElement | null {
    return this.opened?.isConnected && this.opened.dataset.id === id ? this.opened
      : this.content.querySelector<HTMLElement>(`.poster[data-id="${CSS.escape(id)}"]`);
  }

  render(): void {
    this.isStale = false;
    const { period } = this;
    const recap = createRecap(period, this.archive.records, today());
    this.name.textContent = getPeriodTitle(period);
    const periods = this.getPeriods();
    this.previousBtn.disabled = !periods.some((item) => item < period);
    this.nextBtn.disabled = !periods.some((item) => item > period);
    for (const [span, button] of this.spanBtns) {
      button.setAttribute('aria-pressed', String(span === getSpan(period)));
    }
    if (recap.records.length === 0) {
      this.glow.clear();
      this.content.replaceChildren(h('div', { class: 'lib-wall-empty' },
        h('p', {}, recap.isOngoing ? '아직 꽂은 작품이 없어요' : '꽂은 작품이 없어요'),
        h('p', { class: 'hint' }, '이 기간의 날짜로 기록을 남기면 여기에 모여요.')));
      return;
    }
    void this.glow.show(recap.covers[0], [], () => false);
    const undated = this.archive.records.filter(({ watchedDate }) => !watchedDate).length;
    this.content.replaceChildren(...[
      h('div', { class: 'lib-recap-count' }, h('p', {}, `작품 ${recap.works.length.toLocaleString('ko-KR')}개를 만났어요`),
        recap.change !== null && h('p', {}, describeChange(recap, recap.change))),
      this.posters.createCovers(recap),
      createFacts(recap),
      getSpan(period) === 'month' ? this.posters.createCalendar(recap) : this.posters.createMonths(recap),
      this.posters.createBest(recap),
      createCategories(this.archive, recap),
      createRatings(recap),
      createGenres(recap),
      createPeople(recap),
      this.posters.createWords(recap),
      this.posters.createAll(recap),
      undated > 0 ? h('p', { class: 'hint' }, `날짜를 남기지 않은 기록 ${undated.toLocaleString('ko-KR')}개는 리캡에 들어가지 않아요.`) : null,
    ].filter((part) => part !== null));
  }

  private getPeriods(span: RecapSpan = getSpan(this.period)): RecapPeriod[] {
    return getRecapPeriods(this.archive.records, span, today());
  }

  private step(direction: 1 | -1): void {
    const periods = this.getPeriods();
    const next = direction > 0 ? periods.find((item) => item > this.period) : periods.findLast((item) => item < this.period);
    if (next) {
      this.move(next);
    }
  }

  private move(period: RecapPeriod): void {
    this.show(period);
    this.handlers.onMove(period);
  }

  private openPeriods(): void {
    openMenuBelow(this.titleBtn, '기간 고르기', this.getPeriods().reverse().map((period) => ({
      label: getPeriodTitle(period), isChecked: period === this.period, run: () => this.move(period),
    })));
  }

  /** 해로 바꾸면 보던 달이 든 해를, 달로 바꾸면 보던 해에서 기록이 있는 마지막 달을 연다. */
  private setSpan(span: RecapSpan): void {
    if (span === getSpan(this.period)) {
      return;
    }
    if (span === 'year') {
      this.move(getPeriod('year', this.period));
      return;
    }
    const months = this.getPeriods('month').filter((month) => month.startsWith(this.period));
    const filled = months.findLast((month) => this.archive.records.some(({ watchedDate }) => watchedDate?.startsWith(month)));
    this.move(filled ?? months.at(-1) ?? `${this.period}-01`);
  }
}

function describeChange({ period, isOngoing }: Recap, change: number): string {
  // 지난 기간을 볼 때는 '지난달'이 다른 달로 읽히므로 이름을 적는다.
  const before = isOngoing ? (getSpan(period) === 'month' ? '지난달 이맘때' : '작년 이맘때') : getShortTitle(getPreviousPeriod(period));
  return change === 0 ? `${before}${isOngoing ? '와' : '과'} 같아요`
    : `${before}보다 ${Math.abs(change).toLocaleString('ko-KR')}개 ${change > 0 ? '많아요' : '적어요'}`;
}

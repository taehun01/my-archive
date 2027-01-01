/** 홈의 리캡 카드: 돌아볼 달과 해를 나란히 건다. 날짜를 남긴 기록이 없으면 감춘다. */
import type { Archive } from '../shared/archive';
import { today } from '../shared/dates';
import { h } from '../shared/dom';
import { createRecap, getFeaturedPeriod, getPeriodTitle, getShortTitle, type RecapPeriod } from '../services/recap';
import type { ArchiveRecord } from '../types/record';
import { createLibraryPoster } from './cover';
import { createSmallGlow } from './posterGlow';

export class RecapCards {
  private readonly cards = h('div', { class: 'lib-recap-cards' });
  readonly element = h('section', { class: 'lib-recap-section', hidden: true }, h('h2', { class: 'lib-section-title' }, '리캡'), this.cards);
  private readonly archive: Archive;
  private readonly onOpen: (period: RecapPeriod) => void;
  private shown: readonly ArchiveRecord[] | undefined;
  private shownKey = '';

  constructor(archive: Archive, onOpen: (period: RecapPeriod) => void) {
    this.archive = archive;
    this.onOpen = onOpen;
  }

  render(): void {
    const { records, categories } = this.archive;
    const now = today();
    const key = JSON.stringify([now, categories.items]);
    if (records === this.shown && key === this.shownKey) {
      return;
    }
    this.shown = records;
    this.shownKey = key;
    const periods = (['month', 'year'] as const).map((span) => getFeaturedPeriod(records, span, now)).filter((period) => period !== undefined);
    this.element.hidden = periods.length === 0;
    this.cards.replaceChildren(...periods.map((period) => this.createCard(period, now)));
  }

  private createCard(period: RecapPeriod, now: string): HTMLElement {
    const { covers, works } = createRecap(period, this.archive.records, now);
    const count = `작품 ${works.length.toLocaleString('ko-KR')}개`;
    return h('button', { class: 'lib-recap-card', 'aria-label': `${getPeriodTitle(period)} 리캡, ${count}`, onclick: () => this.onOpen(period) },
      createSmallGlow(this.archive, covers[0]),
      h('span', { class: 'lib-recap-card-covers' }, ...covers.map((record) => createLibraryPoster(this.archive, record, 60))),
      // 지난해의 달은 올해로 읽히지 않게 해도 적는다.
      h('span', { class: 'lib-recap-card-title' }, period.slice(0, 4) === now.slice(0, 4) ? getShortTitle(period) : getPeriodTitle(period)),
      h('span', { class: 'lib-recap-card-count' }, count));
  }
}

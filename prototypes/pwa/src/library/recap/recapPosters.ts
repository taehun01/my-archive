/** 리캡의 포스터: 표지, 한 달의 달력, 한 해의 열두 달, 별점이 높은 작품, 남긴 말, 모든 작품. */
import type { Archive } from '../../shared/archive';
import { today } from '../../shared/dates';
import { h } from '../../shared/dom';
import { createStars } from '../../shared/ui/stars';
import { formatRating } from '../../shared/works';
import { getShortTitle, type Recap, type RecapPeriod, type RecapSlot } from '../../services/recap';
import type { ArchiveRecord } from '../../types/record';
import { createLibraryPoster } from '../cover';
import { attachPosterMenu, type OpenDraft } from '../posterMenu';
import { createMonthBars, createSection } from './recapNumbers';

export interface RecapPosterHandlers {
  onOpen(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement): void;
  onDraft: OpenDraft;
  onPeriod(period: RecapPeriod): void;
}

export class RecapPosters {
  private readonly archive: Archive;
  private readonly handlers: RecapPosterHandlers;

  constructor(archive: Archive, handlers: RecapPosterHandlers) {
    this.archive = archive;
    this.handlers = handlers;
  }

  /** 누르면 상세가 열리는 포스터. context는 상세에서 좌우로 넘길 순서다. */
  private createPoster(record: ArchiveRecord, context: readonly ArchiveRecord[], width: number, label = `${record.title}, ${formatRating(record.rating)}`): HTMLElement {
    const poster = createLibraryPoster(this.archive, record, width);
    poster.dataset.id = record.id;
    const button = h('button', { class: 'lib-recap-poster', 'aria-label': label, onclick: () => this.handlers.onOpen(record, context, poster) }, poster);
    attachPosterMenu(this.archive, button, record.title, () => [record], this.handlers.onDraft);
    return button;
  }

  /** 가장 좋았던 작품을 가운데 크게, 그다음 둘을 양옆에 세운다. 상세에서도 놓인 대로 왼쪽부터 넘긴다. */
  createCovers({ covers }: Recap): HTMLElement {
    const [first, left, right] = covers;
    const context = [left, first, right].filter((record) => record !== undefined);
    return h('section', { class: 'lib-recap-covers' },
      h('div', { class: 'lib-recap-stand' }, ...context.map((record) => {
        const button = this.createPoster(record, context, 170);
        button.classList.add(record === first ? 'is-first' : record === left ? 'is-left' : 'is-right');
        return button;
      })),
      h('p', { class: 'hint' }, first.rating > 0 ? '가장 좋았던 작품' : '가장 최근 작품'),
      h('p', { class: 'lib-hero-name' }, first.title), first.rating > 0 && createStars(first.rating));
  }

  createCalendar({ period, slots, leadingBlanks, isOngoing }: Recap): HTMLElement {
    const context = slots.flatMap(({ records }) => records);
    const now = Number(today().slice(8));
    const days = slots.filter(({ records }) => records.length > 0).length;
    const name = getShortTitle(period);
    const createDay = ({ number, records: [record, ...others] }: RecapSlot): HTMLElement => {
      if (!record) {
        return h('li', { class: 'lib-recap-day' + (isOngoing && number === now ? ' is-today' : ''), 'aria-hidden': 'true' }, String(number));
      }
      const more = others.length > 0 ? ` 외 ${others.length}개` : '';
      return h('li', {}, this.createPoster(record, context, 90, `${name} ${number}일, ${record.title}${more}`),
        h('span', { class: 'lib-recap-badge', 'aria-hidden': 'true' }, String(number)),
        more && h('span', { class: 'lib-recap-badge is-more', 'aria-hidden': 'true' }, `+${others.length}`));
    };
    return createSection(`${name}의 달력`, `${days}일 동안 기록을 남겼어요`,
      h('ul', { class: 'lib-recap-calendar' },
        ...['일', '월', '화', '수', '목', '금', '토'].map((day) => h('li', { class: 'lib-recap-weekday', 'aria-hidden': 'true' }, day)),
        ...Array.from({ length: leadingBlanks }, () => h('li', { 'aria-hidden': 'true' })),
        ...slots.map(createDay)));
  }

  /** 달마다 가장 좋았던 작품을 세우고, 누르면 그달의 리캡을 연다. */
  createMonths(recap: Recap): HTMLElement {
    const { period, slots, busiest } = recap;
    return createSection('달마다 한 작품', busiest && `${busiest.number}월에 가장 많이 만났어요`, createMonthBars(recap),
      h('ul', { class: 'lib-recap-months' }, ...slots.map(({ number, records: [record, ...others] }) => {
        const count = record ? others.length + 1 : 0;
        const name = h('span', { class: 'lib-recap-month-name' }, `${number}월`, count > 0 && h('span', {}, String(count)));
        return record
          ? h('li', {}, h('button', {
            class: 'lib-recap-poster', 'aria-label': `${number}월, 작품 ${count}개, ${record.title}. 그달의 리캡 열기`,
            onclick: () => this.handlers.onPeriod(`${period}-${String(number).padStart(2, '0')}`),
          }, createLibraryPoster(this.archive, record, 110), name))
          : h('li', { class: 'is-empty', 'aria-hidden': 'true' }, h('span', { class: 'lib-recap-day' }), name);
      })));
  }

  /** 표지에 세운 작품보다 더 있을 때만 따로 늘어놓는다. */
  createBest({ rated }: Recap): HTMLElement | null {
    const best = rated.slice(0, 10);
    return rated.length <= 3 ? null : createSection('별점이 높은 작품', null,
      h('ul', { class: 'lib-recap-best' }, ...best.map((record) => h('li', {}, this.createPoster(record, best, 120),
        // 제목의 줄 수가 달라도 별의 높이가 맞게 별을 먼저 놓는다.
        h('span', { 'aria-hidden': 'true' }, createStars(record.rating), h('span', { class: 'lib-wall-name' }, record.title))))));
  }

  createWords({ words }: Recap): HTMLElement | null {
    const picked = words.slice(0, 3);
    return picked.length === 0 ? null : createSection('남긴 말', null, ...picked.map((record) => {
      const poster = createLibraryPoster(this.archive, record, 60);
      poster.dataset.id = record.id;
      const { quote, review, season } = record.notes!;
      return h('button', { class: 'lib-recap-word', onclick: () => this.handlers.onOpen(record, picked, poster) }, poster,
        // 명대사는 따옴표로 묶어 감상평과 구별한다.
        h('span', {}, h('span', { class: 'lib-recap-word-text' }, quote ? `“${quote}”` : review ?? ''),
          h('span', { class: 'hint' }, [record.title, season].filter(Boolean).join(' · '))));
    }));
  }

  createAll({ period, works }: Recap): HTMLElement {
    return createSection(`${getShortTitle(period)}에 만난 작품`, `모두 ${works.length.toLocaleString('ko-KR')}개`,
      h('ul', { class: 'lib-recap-all' }, ...works.map((record) => h('li', {}, this.createPoster(record, works, 90)))));
  }
}

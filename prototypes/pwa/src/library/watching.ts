/** 홈과 진열장의 보는 중인 작품: 시작한 지 며칠째인지 보고, 다 봤으면 바로 별점을 남긴다. 없으면 감춘다. */
import type { Archive } from '../shared/archive';
import { daysBetween, formatDate, today } from '../shared/dates';
import { h } from '../shared/dom';
import { icon } from '../shared/icons';
import { RecordDraft } from '../shared/recordDraft';
import { getInProgress } from '../services/inProgress';
import { getFinishLabel, getWatchingLabel } from '../services/recordFields';
import type { ArchiveRecord, CategoryId } from '../types/record';
import { createLibraryPoster } from './cover';
import { attachPosterMenu, type OpenDraft } from './posterMenu';

interface WatchingHandlers {
  onOpen(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement): void;
  onDraft: OpenDraft;
}

export class Watching {
  private readonly title = h('h2', { class: 'lib-section-title' });
  private readonly row = h('div', { class: 'lib-watching-row' });
  readonly element = h('section', { class: 'lib-watching', hidden: true }, this.title, this.row);
  private readonly archive: Archive;
  private readonly handlers: WatchingHandlers;
  private shown: readonly ArchiveRecord[] = [];
  private shownKey = '';

  constructor(archive: Archive, handlers: WatchingHandlers) {
    this.archive = archive;
    this.handlers = handlers;
  }

  /** 카테고리의 이름이나 날짜가 그대로면 바뀐 작품이 있을 때만 다시 만든다. */
  render(categoryId: CategoryId | 'all'): void {
    const now = today();
    const records = getInProgress(this.archive.records.filter((record) => categoryId === 'all' || record.categoryId === categoryId), now);
    const key = JSON.stringify([categoryId, now, this.archive.categories.items]);
    this.element.hidden = records.length === 0;
    if (key === this.shownKey && records.length === this.shown.length && records.every((record, index) => record === this.shown[index])) {
      return;
    }
    this.shownKey = key;
    this.shown = records;
    this.title.textContent = getWatchingLabel(categoryId);
    this.row.replaceChildren(...records.map((record) => this.createCard(record, categoryId === 'all', now)));
  }

  private createCard(record: ArchiveRecord, showsCategory: boolean, now: string): HTMLElement {
    const { title, notes, startDate } = record;
    const poster = createLibraryPoster(this.archive, record, 76);
    poster.dataset.id = record.id;
    const days = startDate ? daysBetween(now, startDate) : 0;
    const detail = [showsCategory && this.archive.getCategory(record.categoryId).label, notes?.season].filter(Boolean).join(' · ');
    // 시작한 날을 첫날로 센다. 앞으로 볼 날짜를 적었으면 그 날짜를 보여 준다.
    const elapsed = startDate && (days < 0 ? `${formatDate(startDate)}부터` : `${(days + 1).toLocaleString('ko-KR')}일째`);
    const finish = getFinishLabel(record.categoryId);
    const openBtn = h('button', { class: 'lib-watching-open', onclick: () => this.handlers.onOpen(record, this.shown, poster) }, poster,
      h('span', { class: 'lib-watching-text' }, h('span', { class: 'lib-watching-name' }, title), detail && h('span', {}, detail), elapsed && h('span', {}, elapsed)));
    attachPosterMenu(this.archive, openBtn, title, () => [record], this.handlers.onDraft);
    return h('div', { class: 'lib-watching-card' }, openBtn,
      h('button', { class: 'lib-watching-finish', 'aria-label': `${title}, ${finish}`, onclick: () => this.handlers.onDraft(RecordDraft.finish(record)) }, icon('check'), finish));
  }
}

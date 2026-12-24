/** 아이폰 홈의 최근 기록. 대화창처럼 새 기록이 맨 아래, 입력란 바로 위에 쌓인다. */
import type { Archive } from '../../shared/archive';
import { formatAgo } from '../../shared/dates';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import { createStars } from '../../shared/ui/stars';
import type { ArchiveRecord } from '../../types/record';
import { createThumb } from './thumb';

const COUNT = 20;

interface LogHandlers {
  onOpen(record: ArchiveRecord): void;
  onAgain(record: ArchiveRecord): void;
  onAll(): void;
}

export class Log {
  readonly element = h('div', { class: 'qk-log' });
  private readonly archive: Archive;
  private readonly handlers: LogHandlers;

  constructor(archive: Archive, handlers: LogHandlers) {
    this.archive = archive;
    this.handlers = handlers;
  }

  /** newId는 방금 저장해 튀어 오르게 할 기록이다. */
  render(newId?: string): void {
    const { records, warning } = this.archive;
    const latest = [...records].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-COUNT);
    this.element.replaceChildren(h('div', { class: 'qk-log-inner' }, ...[
      warning && h('p', { class: 'notice', role: 'alert' }, warning),
      records.length > COUNT && h('button', { class: 'qk-log-all', onclick: () => this.handlers.onAll() }, `지난 기록 ${(records.length - COUNT).toLocaleString('ko-KR')}개 더 보기`),
      latest.length > 0
        ? h('ul', { 'aria-label': '최근 기록' }, ...latest.map((record) => this.createRow(record, record.id === newId)))
        : h('div', { class: 'qk-log-empty' }, h('p', {}, '제목 적고, 별 누르면 끝.'), h('p', {}, '첫 기록을 남겨 보세요')),
    ]));
    this.scrollToLatest();
  }

  scrollToLatest(): void {
    this.element.scrollTop = this.element.scrollHeight;
  }

  private createRow(record: ArchiveRecord, isNew: boolean): HTMLElement {
    return h('li', { class: 'qk-row' + (isNew ? ' is-new' : '') },
      h('button', { class: 'qk-row-main', onclick: () => this.handlers.onOpen(record) },
        createThumb(this.archive, record, 44),
        h('span', { class: 'qk-row-text' },
          h('span', { class: 'qk-row-title' }, record.title),
          h('span', { class: 'qk-row-meta' }, createStars(record.rating), h('span', {}, record.watchedDate ? formatAgo(record.watchedDate) : '날짜 없음')))),
      h('button', { class: 'round-btn', 'aria-label': `${record.title} 한 번 더 기록`, onclick: () => this.handlers.onAgain(record) }, icon('again')));
  }
}

/** 작품 앞에 선 화면: 큰 포스터를 좌우로 넘기며 같은 목록의 이웃 작품을 이어 본다. */
import type { Archive } from '../shared/archive';
import { formatAgo, formatFullDate } from '../shared/dates';
import { h } from '../shared/dom';
import { icon } from '../shared/icons';
import { confirmAction } from '../shared/ui/confirm';
import { createStars } from '../shared/ui/stars';
import { showToast } from '../shared/ui/toast';
import { createWorkInfo } from '../shared/ui/workInfo';
import type { ArchiveRecord } from '../types/record';
import { preloadBackdrop } from './backdrop';
import { createLibraryPoster } from './cover';
import { Coverflow } from './coverflow';

interface DetailHandlers {
  onBack(): void;
  onEdit(record: ArchiveRecord): void;
  onAgain(record: ArchiveRecord): void;
  /** 옆으로 넘겨 다른 작품이 가운데 왔을 때 부른다. */
  onMove(record: ArchiveRecord): void;
}

export class Detail {
  readonly element = h('main', { class: 'lib-detail' });
  private readonly archive: Archive;
  private readonly handlers: DetailHandlers;
  private readonly position = h('p', { class: 'lib-detail-position' });
  private readonly info = h('div', { class: 'lib-detail-info' });
  private readonly glow = h('div', { class: 'lib-detail-glow', 'aria-hidden': 'true' });
  private readonly flow = new Coverflow({
    label: '포스터',
    createPoster: (record) => {
      preloadBackdrop(record);
      return createLibraryPoster(this.archive, record, 300, true);
    },
    onChange: (record, index) => this.handleMove(record, index),
  });
  private context: readonly string[] = [];
  private record: ArchiveRecord | undefined;
  private timer = 0;

  constructor(archive: Archive, handlers: DetailHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    this.element.append(this.glow,
      h('header', { class: 'lib-bar' },
        h('button', { class: 'round-btn', 'aria-label': '뒤로', onclick: () => handlers.onBack() }, icon('back')),
        this.position, h('span', {})),
      this.flow.element, this.info);
  }

  get current(): ArchiveRecord | undefined {
    return this.record;
  }

  get activePoster(): HTMLElement | null {
    return this.flow.activePoster;
  }

  /** context는 좌우로 넘길 순서다. */
  show(id: string, context: readonly string[] = this.context): void {
    this.context = context.includes(id) ? context : [id];
    const records = this.context.map((item) => this.archive.find(item)).filter((record) => record !== undefined);
    this.context = records.map((record) => record.id);
    this.record = undefined;
    this.flow.setRecords(records, this.context.indexOf(id));
  }

  focus(): void {
    this.flow.focus();
  }

  private handleMove(record: ArchiveRecord, index: number): void {
    const isFirst = this.record === undefined;
    this.record = record;
    this.position.textContent = this.context.length > 1 ? `${index + 1} / ${this.context.length}` : '';
    this.handlers.onMove(record);
    this.renderInfo(record, isFirst);
    if (!isFirst) {
      this.info.animate({ opacity: [0, 1], translate: ['0 8px', '0 0'] }, { duration: 260, easing: 'ease-out' });
    }
  }

  private renderInfo(record: ArchiveRecord, isFirst: boolean): void {
    const category = this.archive.getCategory(record.categoryId);
    const { watchedDate, movie } = record;
    const work = h('div', {});
    // 빠르게 넘기는 동안에는 작품 정보를 요청하지 않는다.
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => work.replaceWith(createWorkInfo(record)), isFirst ? 0 : 280);
    this.info.replaceChildren(
      h('p', { class: 'lib-detail-kind' }, [category.label, movie?.releaseYear].filter(Boolean).join(' · ')),
      h('h1', { tabindex: -1 }, record.title),
      h('div', { class: 'lib-detail-rating' }, createStars(record.rating), h('span', {}, `${record.rating}점`)),
      h('p', { class: 'lib-detail-date' }, watchedDate ? `${formatFullDate(watchedDate)} · ${formatAgo(watchedDate)}` : '날짜를 남기지 않았어요'),
      h('div', { class: 'lib-detail-actions' },
        h('button', { class: 'btn btn-quiet', onclick: () => this.handlers.onAgain(record) }, icon('again'), '다시 기록'),
        h('button', { class: 'btn btn-quiet', onclick: () => this.handlers.onEdit(record) }, icon('edit'), '수정'),
        h('button', { class: 'btn btn-quiet', onclick: () => void this.remove(record) }, icon('trash'), '삭제')),
      this.createHistory(record), work);
    const url = record.posterUrl ?? movie?.posterUrl;
    this.glow.style.backgroundImage = url ? `url("${url}")` : '';
  }

  /** 같은 작품을 여러 번 기록했으면 날짜별로 보여 준다. */
  private createHistory(record: ArchiveRecord): HTMLElement {
    const same = this.archive.getSameWork(record);
    return h('section', { class: 'lib-history', hidden: same.length < 2 },
      h('h2', {}, `${same.length}번 만난 작품`),
      h('ul', {}, ...same.map((item) => h('li', { 'aria-current': item.id === record.id ? 'true' : null },
        h('button', { disabled: item.id === record.id, onclick: () => this.show(item.id) },
          h('span', {}, item.watchedDate ? formatFullDate(item.watchedDate) : '날짜 없음'), createStars(item.rating))))));
  }

  private async remove(record: ArchiveRecord): Promise<void> {
    const confirmed = await confirmAction({
      title: '이 작품을 서재에서 뺄까요?',
      message: '삭제한 기록은 되돌릴 수 없어요.',
      action: '삭제',
      visual: createLibraryPoster(this.archive, record, 96, true),
    });
    if (!confirmed) {
      return;
    }
    const result = this.archive.remove(record.id);
    if (!result.ok) {
      showToast(result.error, { isError: true });
      return;
    }
    showToast('서재에서 뺐어요');
    this.handlers.onBack();
  }
}

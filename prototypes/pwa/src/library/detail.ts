/** 작품 앞에 선 화면: 큰 포스터를 좌우로 넘기며 같은 목록의 이웃 작품을 이어 본다. */
import type { Archive } from '../shared/archive';
import { formatAgo, formatFullDate } from '../shared/dates';
import { h } from '../shared/dom';
import { icon, type IconName } from '../shared/icons';
import { confirmAction } from '../shared/ui/confirm';
import { createStars, setStars } from '../shared/ui/stars';
import { showToast } from '../shared/ui/toast';
import { createWorkInfo } from '../shared/ui/workInfo';
import type { ArchiveRecord } from '../types/record';
import { createLibraryPoster } from './cover';
import { Coverflow } from './coverflow';
import { PosterGlow, preloadGlow } from './posterGlow';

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
  private readonly kind = h('p', { class: 'lib-detail-kind' });
  private readonly title = h('h1', { tabindex: -1 });
  private readonly stars = createStars(0);
  private readonly score = h('span', {});
  private readonly date = h('p', { class: 'lib-detail-date' });
  /** 지난 기록과 작품 정보. */
  private readonly more = h('div', {});
  private readonly glow: PosterGlow;
  private readonly flow = new Coverflow({
    label: '포스터',
    createPoster: (record) => {
      preloadGlow(record);
      return createLibraryPoster(this.archive, record, 300, true);
    },
    onChange: (record, index) => this.handleMove(record, index),
    onSettle: (record, neighbors) => {
      this.handlers.onMove(record);
      if (this.more.childElementCount === 0) {
        this.showMore(record);
        this.more.animate({ opacity: [0, 1], translate: ['0 8px', '0 0'] }, { duration: 260, easing: 'ease-out' });
      }
      void this.glow.show(record, neighbors, () => this.flow.isMoving);
    },
  });
  private context: readonly string[] = [];
  private record: ArchiveRecord | undefined;
  private categoriesKey = '';

  constructor(archive: Archive, handlers: DetailHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    this.glow = new PosterGlow(archive);
    this.element.append(this.glow.element,
      h('header', { class: 'lib-bar' },
        h('button', { class: 'round-btn', 'aria-label': '뒤로', onclick: () => handlers.onBack() }, icon('back')),
        this.position, h('span', {})),
      this.flow.element,
      h('div', { class: 'lib-detail-info' }, this.kind, this.title,
        h('div', { class: 'lib-detail-rating' }, this.stars, this.score), this.date,
        h('div', { class: 'lib-detail-actions' },
          this.createAction('again', '다시 기록', (record) => handlers.onAgain(record)),
          this.createAction('edit', '수정', (record) => handlers.onEdit(record)),
          this.createAction('trash', '삭제', (record) => void this.remove(record))),
        this.more));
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
    const categoriesKey = JSON.stringify(this.archive.categories.items);
    this.flow.setRecords(records, this.context.indexOf(id), categoriesKey !== this.categoriesKey);
    this.categoriesKey = categoriesKey;
  }

  focus(): void {
    this.flow.focus();
  }

  private createAction(name: IconName, label: string, run: (record: ArchiveRecord) => void): HTMLElement {
    return h('button', { class: 'btn btn-quiet', onclick: () => this.record && run(this.record) }, icon(name), label);
  }

  /** 넘기는 동안 계속 불리므로 글자만 바꾸고, 나머지는 멈춘 뒤에 만든다. */
  private handleMove(record: ArchiveRecord, index: number): void {
    const isFirst = this.record === undefined;
    this.record = record;
    const { watchedDate, movie, rating } = record;
    this.position.textContent = this.context.length > 1 ? `${index + 1} / ${this.context.length}` : '';
    this.kind.textContent = [this.archive.getCategory(record.categoryId).label, movie?.releaseYear].filter(Boolean).join(' · ');
    this.title.textContent = record.title;
    setStars(this.stars, rating);
    this.score.textContent = `${rating}점`;
    this.date.textContent = watchedDate ? `${formatFullDate(watchedDate)} · ${formatAgo(watchedDate)}` : '날짜를 남기지 않았어요';
    if (isFirst) {
      this.showMore(record);
      return;
    }
    if (this.more.childElementCount > 0) {
      this.more.replaceChildren();
    }
  }

  private showMore(record: ArchiveRecord): void {
    this.more.replaceChildren(this.createHistory(record), createWorkInfo(record));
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
    // 지운 뒤 앞 화면으로 돌아가는 일은 app.ts가 맡는다.
    showToast('서재에서 뺐어요');
  }
}

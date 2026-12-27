/** 작품 앞에 선 화면: 큰 포스터를 좌우로 넘기며 같은 목록의 이웃 작품을 이어 본다. */
import type { Archive } from '../shared/archive';
import { formatAgo } from '../shared/dates';
import { h } from '../shared/dom';
import { icon, type IconName } from '../shared/icons';
import { confirmAction } from '../shared/ui/confirm';
import { createStars, setStars } from '../shared/ui/stars';
import { showToast } from '../shared/ui/toast';
import { createWorkInfo } from '../shared/ui/workInfo';
import { getAverageRating } from '../shared/works';
import type { ArchiveRecord } from '../types/record';
import { createLibraryPoster } from './cover';
import { Coverflow } from './coverflow';
import { PosterGlow, preloadGlow } from './posterGlow';
import { createRecordEntries, formatPeriod, getStatusNote } from './recordEntries';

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
  /** 기록이 여러 개면 고치고 지우는 버튼은 기록마다 둔다. */
  private readonly singleActions: readonly HTMLElement[];
  /** 내 기록과 작품 정보. */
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
  /** 보고 있는 작품의 기록. 하나를 지웠을 때 남은 기록으로 옮긴다. */
  private workIds: readonly string[] = [];
  private openIds = new Set<string>();
  private categoriesKey = '';

  constructor(archive: Archive, handlers: DetailHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    this.glow = new PosterGlow(archive);
    this.singleActions = [
      this.createAction('edit', '수정', (record) => handlers.onEdit(record)),
      this.createAction('trash', '삭제', (record) => void this.remove(record)),
    ];
    this.element.append(this.glow.element,
      h('header', { class: 'lib-bar' },
        h('button', { class: 'round-btn', 'aria-label': '뒤로', onclick: () => handlers.onBack() }, icon('back')),
        this.position, h('span', {})),
      this.flow.element,
      h('div', { class: 'lib-detail-info' }, this.kind, this.title,
        h('div', { class: 'lib-detail-rating' }, this.stars, this.score), this.date,
        h('div', { class: 'lib-detail-actions' },
          this.createAction('again', '다시 기록', (record) => handlers.onAgain(record)), ...this.singleActions),
        this.more));
  }

  get current(): ArchiveRecord | undefined {
    return this.record;
  }

  /** 기록이 바뀐 뒤에도 볼 기록. 보던 것이 지워졌으면 같은 작품의 남은 기록이고, 그것도 없으면 undefined다. */
  getSurvivor(): string | undefined {
    const gone = this.record?.id;
    const id = [gone, ...this.workIds].find((item) => item !== undefined && this.archive.find(item));
    if (id !== undefined && !this.context.includes(id)) {
      this.context = this.context.map((item) => (item === gone ? id : item));
    }
    return id;
  }

  get activePoster(): HTMLElement | null {
    return this.flow.activePoster;
  }

  /** 화면을 새로 연다. context는 좌우로 넘길 순서다. */
  open(id: string, context: readonly string[]): void {
    this.context = context;
    this.workIds = [];
    this.show(id);
  }

  /** 보던 순서와 펼친 기록을 지키며 다시 그린다. */
  show(id: string): void {
    this.context = this.context.includes(id) ? this.context : [id];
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
    const { watchedDate, movie } = record;
    const same = this.archive.getSameWork(record);
    const isMany = same.length > 1;
    const rating = isMany ? getAverageRating(same) : record.rating;
    if (!this.workIds.includes(record.id)) {
      this.openIds = new Set([record.id]);
    }
    this.workIds = same.map(({ id }) => id);
    this.position.textContent = this.context.length > 1 ? `${index + 1} / ${this.context.length}` : '';
    this.kind.textContent = [this.archive.getCategory(record.categoryId).label, movie?.releaseYear].filter(Boolean).join(' · ');
    this.title.textContent = record.title;
    setStars(this.stars, rating);
    this.score.textContent = isMany ? `평균 ${rating}점` : `${rating}점`;
    for (const button of this.singleActions) {
      button.hidden = isMany;
    }
    const latest = same[0].watchedDate;
    this.date.textContent = isMany
      ? [`기록 ${same.length}개`, latest && `최근 ${formatAgo(latest)}`].filter(Boolean).join(' · ')
      : [record.notes?.season, formatPeriod(record), [getStatusNote(record), watchedDate && formatAgo(watchedDate)].filter(Boolean).join(' · ')]
        .filter(Boolean).join('\n');
    if (isFirst) {
      this.showMore(record);
      return;
    }
    if (this.more.childElementCount > 0) {
      this.more.replaceChildren();
    }
  }

  private showMore(record: ArchiveRecord): void {
    this.more.replaceChildren(createRecordEntries(this.archive.getSameWork(record), this.openIds, {
      onEdit: (item) => this.handlers.onEdit(item),
      onRemove: (item) => void this.remove(item),
    }), createWorkInfo(record));
  }

  private async remove(record: ArchiveRecord): Promise<void> {
    const isMany = this.archive.getSameWork(record).length > 1;
    const confirmed = await confirmAction({
      title: isMany ? `${record.notes?.season ?? '이'} 기록을 지울까요?` : '이 작품을 서재에서 뺄까요?',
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
    showToast(isMany ? '기록을 지웠어요' : '서재에서 뺐어요');
  }
}

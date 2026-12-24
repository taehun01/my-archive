/** 옆으로 넘기는 큰 포스터. 가운데 작품만 정면을 보고 양옆은 비스듬히 선다. 홈과 상세 화면이 함께 쓴다. */
import { h, reducedMotion } from '../../shared/dom';
import { icon } from '../../shared/icons';
import type { ArchiveRecord } from '../../types/record';

/** 가운데에서 이만큼 떨어진 포스터까지만 만들고 움직인다. 수백 개를 넘겨도 가볍다. */
const NEAR = 5;

interface CoverflowOptions {
  label: string;
  createPoster(record: ArchiveRecord): HTMLElement;
  /** 가운데 작품이 바뀔 때 부른다. */
  onChange(record: ArchiveRecord, index: number): void;
  /** 가운데 작품을 눌렀을 때 부른다. 없으면 누를 수 없다. */
  onOpen?(record: ArchiveRecord): void;
}

export class Coverflow {
  readonly element: HTMLElement;
  private readonly track = h('ol', { class: 'lib-flow-track' });
  private readonly prev = h('button', { class: 'lib-flow-arrow is-prev', 'aria-label': '이전 작품', onclick: () => this.scrollTo(this.index - 1) }, icon('left'));
  private readonly next = h('button', { class: 'lib-flow-arrow is-next', 'aria-label': '다음 작품', onclick: () => this.scrollTo(this.index + 1) }, icon('right'));
  private readonly options: CoverflowOptions;
  private records: readonly ArchiveRecord[] = [];
  private index = 0;
  private frame = 0;

  constructor(options: CoverflowOptions) {
    this.options = options;
    this.element = h('div', { class: 'lib-flow', role: 'group', 'aria-label': options.label }, this.track, this.prev, this.next);
    this.track.addEventListener('scroll', () => {
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => this.update());
    }, { passive: true });
    this.element.addEventListener('keydown', (event) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (step !== 0) {
        event.preventDefault();
        this.scrollTo(this.index + step);
        this.button(this.index)?.focus({ preventScroll: true });
      }
    });
    new ResizeObserver(() => {
      if (this.track.clientWidth > 0) {
        this.jumpTo(this.index);
      }
    }).observe(this.track);
  }

  setRecords(records: readonly ArchiveRecord[], index = 0): void {
    this.records = records;
    this.track.replaceChildren(...records.map(() => h('li', {})));
    this.index = -1;
    this.setIndex(Math.min(Math.max(index, 0), records.length - 1));
    this.jumpTo(this.index);
  }

  /** 화면이 이어지는 움직임에 쓸 가운데 포스터. */
  get activePoster(): HTMLElement | null {
    return this.button(this.index)?.querySelector<HTMLElement>('.poster') ?? null;
  }

  focus(): void {
    this.button(this.index)?.focus({ preventScroll: true });
  }

  scrollTo(index: number): void {
    const next = Math.min(Math.max(index, 0), this.records.length - 1);
    this.build(next);
    this.track.scrollTo({ left: next * this.step, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    if (reducedMotion.matches) {
      this.update();
    }
  }

  private jumpTo(index: number): void {
    this.track.scrollTo({ left: index * this.step, behavior: 'instant' });
    this.update();
  }

  private get step(): number {
    return this.track.firstElementChild?.getBoundingClientRect().width || 1;
  }

  private button(index: number): HTMLElement | null {
    return this.track.children[index]?.querySelector<HTMLElement>('button') ?? null;
  }

  private build(center: number): void {
    for (let index = Math.max(0, center - NEAR); index <= Math.min(this.records.length - 1, center + NEAR); index += 1) {
      const item = this.track.children[index];
      if (item.childElementCount === 0) {
        const record = this.records[index];
        item.append(h('button', {
          class: 'lib-flow-item', 'aria-label': record.title, tabindex: -1,
          onclick: () => {
            if (index === this.index) {
              this.options.onOpen?.(record);
            } else {
              this.scrollTo(index);
            }
          },
        }, this.options.createPoster(record)));
      }
    }
  }

  private setIndex(index: number): void {
    if (index === this.index || index < 0) {
      return;
    }
    this.button(this.index)?.setAttribute('tabindex', '-1');
    this.index = index;
    this.build(index);
    this.button(index)?.setAttribute('tabindex', '0');
    this.prev.disabled = index === 0;
    this.next.disabled = index === this.records.length - 1;
    this.options.onChange(this.records[index], index);
  }

  /** 스크롤한 만큼 가운데 가까운 포스터를 기울인다. */
  private update(): void {
    if (this.records.length === 0 || this.track.clientWidth === 0) {
      return;
    }
    const position = this.track.scrollLeft / this.step;
    this.setIndex(Math.min(this.records.length - 1, Math.max(0, Math.round(position))));
    for (let index = Math.max(0, this.index - NEAR); index <= Math.min(this.records.length - 1, this.index + NEAR); index += 1) {
      const button = this.button(index);
      if (button) {
        const offset = Math.max(-NEAR, Math.min(NEAR, index - position));
        const near = Math.max(-1, Math.min(1, offset));
        button.style.setProperty('--offset', offset.toFixed(3));
        button.style.setProperty('--near', near.toFixed(3));
        button.style.setProperty('--away', Math.abs(near).toFixed(3));
        button.style.zIndex = String(10 - Math.round(Math.abs(offset) * 2));
      }
    }
  }
}

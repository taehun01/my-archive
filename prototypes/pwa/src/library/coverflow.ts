/** 옆으로 넘기는 큰 포스터. 가운데 작품만 정면을 보고 양옆은 비스듬히 선다. 홈과 상세 화면이 함께 쓴다. */
import { h, reducedMotion } from '../shared/dom';
import type { ArchiveRecord } from '../types/record';
import { isFlying, whenLanded } from './posterFlight';

/** 가운데에서 이만큼 떨어진 포스터까지만 만들고 움직인다. 수백 개를 넘겨도 가볍다. */
const NEAR = 5;
/** scrollend가 없는 브라우저에서는 스크롤이 이만큼(ms) 멈추면 넘기기가 끝난 것으로 본다. */
const SETTLE = 140;
/** 되면 기울기를 coverflow.css의 스크롤 애니메이션에 맡긴다. 아이폰이 스크롤과 같은 스레드에서 움직여 빨리 넘겨도 어긋나지 않는다. */
const IS_NATIVE = CSS.supports('animation-timeline', '--x') && CSS.supports('animation-range', '1px 2px');

interface CoverflowOptions {
  label: string;
  createPoster(record: ArchiveRecord): HTMLElement;
  /** 포스터를 담은 버튼을 만든 뒤에 부른다. */
  onCreate?(button: HTMLElement, record: ArchiveRecord): void;
  /** 가운데 작품이 바뀔 때마다 부른다. 넘기는 중에도 부르므로 가벼운 일만 한다. */
  onChange(record: ArchiveRecord, index: number): void;
  /** 넘기기가 끝났을 때 가운데 작품으로 부른다. 넘기는 중에 무거운 일을 하면 끊기므로 여기서 한다. neighbors는 바로 옆 작품이다. */
  onSettle(record: ArchiveRecord, neighbors: readonly ArchiveRecord[]): void;
  /** 가운데 작품을 눌렀을 때 부른다. 없으면 누를 수 없다. */
  onOpen?(record: ArchiveRecord): void;
}

export class Coverflow {
  readonly element: HTMLElement;
  private readonly track = h('ol', { class: 'lib-flow-track' });
  private readonly options: CoverflowOptions;
  private records: readonly ArchiveRecord[] = [];
  private items: HTMLElement[] = [];
  /** 포스터 한 장을 넘기는 거리(px). 넘기는 동안 재지 않게 크기가 바뀔 때만 잰다. */
  private step = 1;
  private index = 0;
  /** 넘기는 중인지. */
  isMoving = false;
  private frame = 0;
  private timer = 0;
  private settled: ArchiveRecord | undefined;
  private look = { tilt: 0, tuck: 0, shrink: 0, dim: 0 };

  constructor(options: CoverflowOptions) {
    this.options = options;
    this.element = h('div', { class: 'lib-flow', role: 'group', 'aria-label': options.label }, this.track);
    this.track.addEventListener('scroll', () => {
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => this.update());
      this.isMoving = true;
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.settle(), SETTLE);
    }, { passive: true });
    this.track.addEventListener('scrollend', () => {
      this.update();
      this.settle();
    });
    new MutationObserver(() => {
      this.readLook();
      this.update();
    }).observe(document.documentElement, { attributeFilter: ['data-hero'] });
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
        this.measure();
        this.jumpTo(this.index);
      }
    }).observe(this.track);
  }

  /** 이미 있는 작품의 포스터는 그대로 쓴다. isFresh면 모두 새로 만든다. */
  setRecords(records: readonly ArchiveRecord[], index = 0, isFresh = false): void {
    this.button(this.index)?.setAttribute('tabindex', '-1');
    const made = new Map(isFresh ? [] : this.records.map((record, at) => [record, this.items[at]]));
    const isSame = !isFresh && records.length === this.records.length && records.every((record, at) => record === this.records[at]);
    this.records = records;
    this.readLook();
    if (!isSame) {
      this.items = records.map((record) => made.get(record) ?? h('li', {}));
      this.items.forEach((item, at) => item.style.setProperty('--i', String(at)));
      this.track.replaceChildren(...this.items);
    }
    this.measure();
    this.index = -1;
    this.setIndex(Math.min(Math.max(index, 0), records.length - 1));
    this.jumpTo(this.index);
    this.settled = undefined;
    this.settle();
    if (isFlying()) {
      void whenLanded().then(() => {
        this.build(this.index);
        this.update();
      });
    }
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

  private settle(): void {
    clearTimeout(this.timer);
    this.isMoving = false;
    const record = this.records[this.index];
    if (record && record !== this.settled) {
      this.settled = record;
      this.options.onSettle(record, [this.records[this.index + 1], this.records[this.index - 1]].filter((item) => item !== undefined));
    }
  }

  /** 기울기와 겹침은 tokens.css에서 정한다. 넘길 때마다 스타일을 다시 계산하지 않게 미리 읽어 둔다. */
  private readLook(): void {
    const style = getComputedStyle(document.documentElement);
    const read = (name: string): number => parseFloat(style.getPropertyValue(name)) || 0;
    this.look = { tilt: read('--flow-tilt'), tuck: read('--flow-tuck'), shrink: read('--flow-shrink'), dim: read('--flow-dim') };
  }

  private jumpTo(index: number): void {
    this.track.scrollTo({ left: index * this.step, behavior: 'instant' });
    this.update();
  }

  private measure(): void {
    this.step = this.items[0]?.getBoundingClientRect().width || this.step;
  }

  private button(index: number): HTMLElement | null {
    return (this.items[index]?.firstElementChild ?? null) as HTMLElement | null;
  }

  private build(center: number): void {
    // 포스터가 날아오는 동안에는 화면에 보이는 것만 만들고 나머지는 내려앉은 뒤에 만든다.
    const reach = isFlying() ? Math.min(NEAR, Math.ceil(this.track.clientWidth / this.step / 2)) : NEAR;
    for (let index = Math.max(0, center - reach); index <= Math.min(this.records.length - 1, center + reach); index += 1) {
      const item = this.items[index];
      if (item.childElementCount === 0) {
        const record = this.records[index];
        const button = h('button', {
          class: 'lib-flow-item', 'aria-label': record.title, tabindex: -1,
          onclick: () => {
            const at = this.items.indexOf(item);
            if (at === this.index) {
              this.options.onOpen?.(record);
            } else {
              this.scrollTo(at);
            }
          },
        }, this.options.createPoster(record), h('span', { class: 'lib-flow-dim' }));
        item.append(button);
        this.options.onCreate?.(button, record);
      }
    }
  }

  private setIndex(index: number): void {
    if (index === this.index || index < 0) {
      return;
    }
    this.button(this.index)?.setAttribute('tabindex', '-1');
    this.index = index;
    this.settled = undefined;
    this.build(index);
    this.button(index)?.setAttribute('tabindex', '0');
    for (let at = Math.max(0, index - NEAR); at <= Math.min(this.records.length - 1, index + NEAR); at += 1) {
      this.items[at].style.zIndex = String(NEAR + 1 - Math.abs(at - index));
    }
    this.options.onChange(this.records[index], index);
  }

  /** 가운데 작품을 맞추고, 스크롤 애니메이션이 없는 브라우저에서는 스크롤한 만큼 직접 기울인다. */
  private update(): void {
    if (this.records.length === 0 || this.track.clientWidth === 0) {
      return;
    }
    const position = this.track.scrollLeft / this.step;
    this.setIndex(Math.min(this.records.length - 1, Math.max(0, Math.round(position))));
    if (IS_NATIVE) {
      return;
    }
    const { tilt, tuck, shrink, dim } = this.look;
    for (let index = Math.max(0, this.index - NEAR); index <= Math.min(this.records.length - 1, this.index + NEAR); index += 1) {
      const button = this.button(index);
      if (button) {
        const offset = Math.max(-NEAR, Math.min(NEAR, index - position));
        const near = Math.max(-1, Math.min(1, offset));
        const away = Math.abs(near);
        button.style.transform = `translateX(${(offset * tuck).toFixed(2)}%) scale(${(1 - away * shrink).toFixed(4)}) perspective(1000px) rotateY(${(near * tilt).toFixed(2)}deg)`;
        (button.lastElementChild as HTMLElement).style.opacity = (away * dim).toFixed(3);
      }
    }
  }
}

/** 기록이 이어지는 가운데 영역. 고른 보기로 그리고, 지금 보이는 달과 고른 기록을 따라간다. */
import { type Archive, getWorkKey } from '../../shared/archive';
import { h, reducedMotion } from '../../shared/dom';
import type { ArchiveRecord } from '../../types/record';
import type { Section } from './sections';
import { type FeedView, views } from './views';

export class Feed {
  readonly element = h('div', { class: 'tl-feed' });
  private readonly archive: Archive;
  private readonly onOpen: (record: ArchiveRecord) => void;
  /** 지금 화면 위쪽에 걸친 구역이 바뀔 때 부른다. */
  private readonly onSection: (key: string) => void;
  private frame = 0;
  private current = '';
  /** 마지막으로 이동한 구역. 화면 끝이라 위까지 올라오지 못해도 도착한 것으로 본다. */
  private target = '';
  private selectedId: string | undefined;
  private view: FeedView = views.options[0];

  constructor(archive: Archive, onOpen: (record: ArchiveRecord) => void, onSection: (key: string) => void) {
    this.archive = archive;
    this.onOpen = onOpen;
    this.onSection = onSection;
    window.addEventListener('scroll', () => {
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => this.track());
    }, { passive: true });
  }

  /** 보기를 바꾸면 다음에 그릴 때부터 적용된다. */
  setView(view: FeedView): void {
    this.view = view;
    this.element.dataset.view = view.id;
  }

  render(sections: readonly Section[], empty: Node): void {
    const nodes = this.view.render({
      archive: this.archive, sections, nth: this.countRepeats(), onOpen: this.onOpen,
    });
    this.element.replaceChildren(...(nodes.length > 0 ? nodes : [empty]));
    this.current = '';
    this.select(this.selectedId);
    this.track();
  }

  scrollTo(key: string): void {
    const section = this.element.querySelector<HTMLElement>(`[data-key="${key}"]`);
    if (!section) {
      return;
    }
    const top = section.getBoundingClientRect().top + window.scrollY - getTopOffset(section);
    this.target = key;
    // 먼 달까지 미끄러지면 어지러우므로 가까울 때만 부드럽게 움직인다.
    const isNear = Math.abs(top - window.scrollY) < window.innerHeight * 3;
    window.scrollTo({ top, behavior: isNear && !reducedMotion.matches ? 'smooth' : 'instant' });
    if (!isNear && !reducedMotion.matches) {
      this.element.animate({ opacity: [0.2, 1], translate: ['0 14px', '0 0'] }, { duration: 320, easing: 'ease-out' });
    }
    this.track();
    (section.querySelector('header') ?? section).animate(
      { backgroundColor: ['var(--highlight)', 'transparent'] }, { duration: 1100, easing: 'ease-in' });
  }

  /** 방금 저장한 기록을 화면 가운데로 옮겨 알린다. 걸러 둔 목록에 없으면 false. */
  reveal(id: string): boolean {
    const entry = this.find(id);
    entry?.scrollIntoView({ block: 'center', behavior: 'instant' });
    entry?.classList.add('is-new');
    entry?.addEventListener('animationend', () => entry.classList.remove('is-new'), { once: true });
    return entry !== null;
  }

  select(id: string | undefined): void {
    this.selectedId = id;
    this.element.querySelector('.is-selected')?.classList.remove('is-selected');
    if (id) {
      this.find(id)?.classList.add('is-selected');
    }
  }

  private find(id: string): HTMLElement | null {
    // 하루에 여러 기록이 겹친 달력 칸은 data-ids에 모두 적혀 있다.
    const name = CSS.escape(id);
    return this.element.querySelector<HTMLElement>(`[data-id="${name}"], [data-ids~="${name}"]`);
  }

  private track(): void {
    let key = '';
    const sections = this.element.querySelectorAll<HTMLElement>('.tl-section');
    // 흐름 보기는 달 사이가 넓어 조금 일찍 넘기고, 촘촘한 보기는 제목 줄에 닿을 때 넘긴다.
    const line = this.view.id === 'flow' || sections.length === 0 ? 180 : getTopOffset(sections[0]) + 20;
    for (const section of sections) {
      if (key && section.getBoundingClientRect().top > line) {
        break;
      }
      key = section.dataset.key ?? '';
    }
    const target = this.element.querySelector(`[data-key="${this.target}"]`);
    const isAtEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    if (target && isAtEnd && target.getBoundingClientRect().top > line) {
      key = this.target;
    }
    if (key && key !== this.current) {
      this.current = key;
      this.onSection(key);
    }
  }

  /** 기록마다 같은 작품의 몇 번째 기록인지 센다. */
  private countRepeats(): Map<string, number> {
    const counts = new Map<string, number>();
    const result = new Map<string, number>();
    const byDate = [...this.archive.records].sort((a, b) => (a.watchedDate ?? '').localeCompare(b.watchedDate ?? ''));
    for (const record of byDate) {
      const key = getWorkKey(record);
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      result.set(record.id, count);
    }
    return result;
  }
}

/** 위에 붙어 있는 줄에 가리지 않도록 비워 둘 높이. 보기마다 스타일의 scroll-margin-top으로 정한다. */
function getTopOffset(section: HTMLElement): number {
  return parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
}

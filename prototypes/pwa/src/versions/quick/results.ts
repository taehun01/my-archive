/** 검색 결과 목록. 화살표 키로 고르고, 아이폰에서는 가장 맞는 결과가 엄지에 가까운 아래쪽에 온다. */
import type { Archive } from '../../shared/archive';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import type { SearchHit, SearchState } from '../../shared/liveSearch';
import { createPoster } from '../../shared/ui/poster';
import { createThumbCover } from './thumb';

const MAX_RESULTS = 15;

interface ResultsHandlers {
  onPick(hit: SearchHit): void;
  onDirect(title: string): void;
  onRetry(): void;
}

export class Results {
  readonly element = h('div', { class: 'qk-results' });
  private readonly archive: Archive;
  private readonly handlers: ResultsHandlers;
  private readonly directLabel: string;
  private active = 0;

  constructor(archive: Archive, handlers: ResultsHandlers, directLabel = '그대로 기록') {
    this.archive = archive;
    this.handlers = handlers;
    this.directLabel = directLabel;
  }

  render({ status, query, hits, message }: SearchState, title: string): void {
    this.active = 0;
    this.element.hidden = !title;
    this.element.classList.toggle('is-stale', status === 'loading' && hits.length > 0);
    const isEmpty = status === 'done' && hits.length === 0;
    this.element.replaceChildren(...[
      ...hits.slice(0, MAX_RESULTS).map((hit) => this.createHit(hit)),
      ...(status === 'loading' && hits.length === 0 ? [1, 2, 3].map(() => h('div', { class: 'qk-result-wait', 'aria-hidden': 'true' })) : []),
      status === 'failed' && h('p', { class: 'qk-result-note', role: 'status' }, message, ' ',
        h('button', { class: 'text-btn', onclick: () => this.handlers.onRetry() }, '다시 찾기')),
      isEmpty && h('p', { class: 'qk-result-note', role: 'status' }, `‘${query}’ 검색 결과가 없어요.`),
      title && h('button', { class: 'qk-result is-direct', onclick: () => this.handlers.onDirect(title) },
        h('span', { class: 'qk-result-icon' }, icon('plus')), h('span', { class: 'qk-result-title' }, `‘${title}’ ${this.directLabel}`)),
    ].filter((item): item is HTMLElement => Boolean(item)));
    this.element.scrollTop = 0;
    this.highlight();
  }

  move(step: number): void {
    const { items } = this;
    this.active = Math.min(items.length - 1, Math.max(0, this.active + step));
    this.highlight();
    items[this.active]?.scrollIntoView({ block: 'nearest' });
  }

  choose(): void {
    this.items[this.active]?.click();
  }

  private get items(): HTMLElement[] {
    return [...this.element.querySelectorAll<HTMLElement>('.qk-result')];
  }

  private highlight(): void {
    this.items.forEach((item, index) => item.classList.toggle('is-active', index === this.active));
  }

  private createHit(hit: SearchHit): HTMLElement {
    const { result, categoryId } = hit;
    const category = this.archive.getCategory(categoryId);
    return h('button', { class: 'qk-result', onclick: () => this.handlers.onPick(hit) },
      createPoster(result.posterUrl, { width: 40, class: 'qk-thumb', cover: () => createThumbCover(category) }),
      h('span', { class: 'qk-result-text' }, h('span', { class: 'qk-result-title' }, result.title),
        h('span', { class: 'qk-result-kind' }, [category.label, result.releaseYear, result.mediaType === 'book' ? result.subtitle : null].filter(Boolean).join(' · '))));
  }
}

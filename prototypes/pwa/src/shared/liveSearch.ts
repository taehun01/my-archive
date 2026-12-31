/** 입력을 멈추면 고른 카테고리에서 작품을 검색한다. */
import { catalogs } from '../services/categoryData';
import { MAX_QUERY_LENGTH, searchWorks } from '../services/workSearch';
import type { MovieSearchResult } from '../types/movie';
import type { CategoryId } from '../types/record';

const DEBOUNCE = 320;

export interface SearchState {
  status: 'idle' | 'loading' | 'done' | 'failed';
  query: string;
  /** 검색하는 동안에는 앞선 결과가 남아 있다. */
  results: readonly MovieSearchResult[];
  /** 검색하지 못한 이유. */
  message?: string;
}

const failures = {
  unset: '작품 검색이 아직 설정되지 않았어요.',
  locked: '설정에서 이 기기를 연결하면 작품을 찾을 수 있어요.',
  busy: '검색 요청이 많아요. 잠시 뒤에 다시 찾아 주세요.',
  failed: '작품을 찾지 못했어요. 연결을 확인하고 다시 시도해 주세요.',
};

export class LiveSearch {
  state: SearchState = { status: 'idle', query: '', results: [] };
  private readonly onChange: (state: SearchState) => void;
  private request: AbortController | undefined;
  /** 공연과 콘서트를 찾을 날짜. */
  date: string | null = null;
  private timer = 0;
  private categoryId: CategoryId = '';

  constructor(onChange: (state: SearchState) => void) {
    this.onChange = onChange;
  }

  /** 검색할 수 없는 카테고리이거나 제목이 비어 있으면 결과를 지운다. */
  setQuery(query: string, categoryId: CategoryId, isImmediate = false): void {
    clearTimeout(this.timer);
    this.request?.abort();
    this.categoryId = categoryId;
    const trimmed = query.trim().slice(0, MAX_QUERY_LENGTH);
    if (!trimmed || !catalogs.has(categoryId)) {
      this.set({ status: 'idle', query: trimmed, results: [] });
      return;
    }
    this.set({ status: 'loading', query: trimmed, results: this.state.results });
    this.timer = window.setTimeout(() => void this.run(trimmed), isImmediate ? 0 : DEBOUNCE);
  }

  retry(): void {
    this.setQuery(this.state.query, this.categoryId, true);
  }

  private async run(query: string): Promise<void> {
    const request = new AbortController();
    this.request = request;
    const outcome = await searchWorks(this.categoryId, query, request.signal, this.date);
    if (!outcome || request.signal.aborted) {
      return;
    }
    this.set(outcome.status === 'ok'
      ? { status: 'done', query, results: outcome.results }
      : { status: 'failed', query, results: [], message: failures[outcome.status] });
  }

  private set(state: SearchState): void {
    this.state = state;
    this.onChange(state);
  }
}

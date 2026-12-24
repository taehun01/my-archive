/** 입력을 멈추면 작품을 검색한다. 여러 카테고리를 한꺼번에 찾을 수도 있다. */
import { catalogs } from '../services/categoryData';
import { MAX_QUERY_LENGTH, searchWorks, type WorkSearchOutcome } from '../services/workSearch';
import type { MovieSearchResult } from '../types/movie';
import type { CategoryId } from '../types/record';

const DEBOUNCE = 320;

export interface SearchHit {
  categoryId: CategoryId;
  result: MovieSearchResult;
}

export interface SearchState {
  status: 'idle' | 'loading' | 'done' | 'failed';
  query: string;
  /** 검색하는 동안에는 앞선 결과가 남아 있다. */
  hits: readonly SearchHit[];
  /** 검색하지 못한 이유. */
  message?: string;
}

const failures = {
  unset: '작품 검색이 아직 설정되지 않았어요.',
  busy: '검색 요청이 많아요. 잠시 뒤에 다시 찾아 주세요.',
  failed: '작품을 찾지 못했어요. 연결을 확인하고 다시 시도해 주세요.',
};

export class LiveSearch {
  state: SearchState = { status: 'idle', query: '', hits: [] };
  private readonly onChange: (state: SearchState) => void;
  private request: AbortController | undefined;
  private timer = 0;
  private categoryIds: readonly CategoryId[] = [];

  constructor(onChange: (state: SearchState) => void) {
    this.onChange = onChange;
  }

  /** 검색할 수 없는 카테고리만 있거나 제목이 비어 있으면 결과를 지운다. */
  setQuery(query: string, categoryIds: readonly CategoryId[], isImmediate = false): void {
    clearTimeout(this.timer);
    this.request?.abort();
    const trimmed = query.trim().slice(0, MAX_QUERY_LENGTH);
    const catalogIds = new Set<string>();
    // 드라마와 TV 프로그램처럼 같은 곳을 찾는 카테고리는 한 번만 부른다.
    this.categoryIds = categoryIds.filter((id) => {
      const catalog = catalogs.get(id);
      const isNew = catalog !== undefined && !catalogIds.has(catalog);
      catalogIds.add(catalog ?? '');
      return isNew;
    });
    if (!trimmed || this.categoryIds.length === 0) {
      this.set({ status: 'idle', query: trimmed, hits: [] });
      return;
    }
    this.set({ status: 'loading', query: trimmed, hits: this.state.hits });
    this.timer = window.setTimeout(() => void this.run(trimmed), isImmediate ? 0 : DEBOUNCE);
  }

  retry(): void {
    this.setQuery(this.state.query, this.categoryIds, true);
  }

  private async run(query: string): Promise<void> {
    const request = new AbortController();
    this.request = request;
    const ids = this.categoryIds;
    const outcomes = await Promise.all(ids.map((id) => searchWorks(id, query, request.signal)));
    if (request.signal.aborted) {
      return;
    }
    const failed = outcomes.find((outcome): outcome is Exclude<WorkSearchOutcome, { status: 'ok' }> => (
      outcome !== null && outcome.status !== 'ok'));
    const hits = outcomes.flatMap((outcome, index) => (outcome?.status === 'ok'
      ? outcome.results.map((result) => ({ categoryId: ids[index], result })) : []));
    if (failed && hits.length === 0) {
      this.set({ status: 'failed', query, hits: [], message: failures[failed.status] });
    } else {
      this.set({ status: 'done', query, hits: ids.length > 1 ? rankHits(hits, query) : hits });
    }
  }

  private set(state: SearchState): void {
    this.state = state;
    this.onChange(state);
  }
}

const normalize = (text: string): string => text.toLowerCase().replace(/[\s:·,.\-–!?'"]+/g, '');

/** 제목이 가까운 것부터, 같으면 각 검색의 순서대로 섞는다. 애니메이션은 영화·드라마 검색에도 나오므로 하나만 남긴다. */
function rankHits(hits: readonly SearchHit[], query: string): SearchHit[] {
  const target = normalize(query);
  const unique = new Map<string, SearchHit & { score: number }>();
  const seen = new Map<CategoryId, number>();
  for (const hit of hits) {
    const { mediaType, tmdbId, externalId, title, posterUrl } = hit.result;
    const order = seen.get(hit.categoryId) ?? 0;
    seen.set(hit.categoryId, order + 1);
    const name = normalize(title);
    const distance = name === target ? 0 : name.startsWith(target) ? 1 : name.includes(target) ? 2 : 3.5;
    const score = distance * 4 + order + (posterUrl ? 0 : 5);
    const key = `${mediaType}:${tmdbId ?? externalId}`;
    const existing = unique.get(key);
    if (!existing || hit.categoryId === 'animation') {
      unique.set(key, { ...hit, score: Math.min(score, existing?.score ?? score) });
    }
  }
  return [...unique.values()].sort((a, b) => a.score - b.score);
}

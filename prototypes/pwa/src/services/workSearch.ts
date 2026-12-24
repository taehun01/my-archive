/** 카테고리에 맞는 작품 검색 API를 부르고 결과를 상태로 정리한다. */
import type { MovieSearchResult } from '../types/movie';
import type { CategoryId } from '../types/record';
import { catalogs } from './categoryData';

export const MAX_QUERY_LENGTH = 120;

export type WorkSearchOutcome =
  | { status: 'ok'; results: readonly MovieSearchResult[] }
  /** unset: 서버에 API 키가 없음, busy: 요청이 많음, failed: 그 밖의 실패 */
  | { status: 'unset' | 'busy' | 'failed' };

/** 취소된 요청은 null을 돌려준다. */
export async function searchWorks(
  categoryId: CategoryId,
  query: string,
  signal: AbortSignal,
): Promise<WorkSearchOutcome | null> {
  try {
    const params = new URLSearchParams({ q: query });
    const response = await fetch('/api/' + catalogs.get(categoryId) + '/search?' + params, { signal });
    if (response.status === 503 || response.status === 429) {
      return signal.aborted ? null : { status: response.status === 503 ? 'unset' : 'busy' };
    }
    if (!response.ok) {
      throw new Error('Work search failed');
    }
    const { results } = await response.json() as { results: MovieSearchResult[] };
    return signal.aborted ? null : { status: 'ok', results };
  } catch {
    return signal.aborted ? null : { status: 'failed' };
  }
}

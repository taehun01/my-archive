/** 카테고리에 맞는 작품 검색 API를 부르고 결과를 상태로 정리한다. */
import type { MovieSearchResult } from '../types/movie';
import type { CategoryId } from '../types/record';
import { rememberBooks } from './books';
import { catalogs, isDatedCategory } from './categoryData';

export const MAX_QUERY_LENGTH = 120;

export type WorkSearchOutcome =
  | { status: 'ok'; results: readonly MovieSearchResult[] }
  /** unset: 서버에 API 키가 없음, locked: 연결하지 않은 기기, busy: 요청이 많음, failed: 그 밖의 실패 */
  | { status: 'unset' | 'locked' | 'busy' | 'failed' };

const failures = new Map([[503, 'unset'], [401, 'locked'], [429, 'busy']] as const);

/** 취소된 요청은 null을 돌려준다. */
export async function searchWorks(
  categoryId: CategoryId,
  query: string,
  signal: AbortSignal,
  /** 공연과 콘서트는 이 날짜의 앞뒤에서 찾는다. */
  date: string | null = null,
): Promise<WorkSearchOutcome | null> {
  try {
    const params = new URLSearchParams({ q: query, ...(date && isDatedCategory(categoryId) ? { date } : {}) });
    const response = await fetch('/api/' + catalogs.get(categoryId) + '/search?' + params, { signal });
    const failure = failures.get(response.status as 503 | 401 | 429);
    if (failure) {
      return signal.aborted ? null : { status: failure };
    }
    if (!response.ok) {
      throw new Error('Work search failed');
    }
    const { results } = await response.json() as { results: MovieSearchResult[] };
    rememberBooks(results);
    return signal.aborted ? null : { status: 'ok', results };
  } catch {
    return signal.aborted ? null : { status: 'failed' };
  }
}

/** /api/<catalog>/search?q= 와 /api/<catalog>/<id> 요청을 작품 API별 파일로 넘긴다. */
import { searchBooks } from './kakao.ts';
import type { ApiResponse } from './shared.ts';
import { getGameDetails, searchGames } from './steam.ts';
import { getTmdbDetails, searchTmdb } from './tmdb.ts';

export interface CatalogEnv {
  readonly TMDB_READ_ACCESS_TOKEN?: string;
  readonly KAKAO_REST_API_KEY?: string;
}

function search(catalog: string, query: string, env: CatalogEnv): Promise<ApiResponse> {
  const tmdbToken = env.TMDB_READ_ACCESS_TOKEN?.trim();
  switch (catalog) {
    case 'books': return searchBooks(query, env.KAKAO_REST_API_KEY?.trim());
    case 'games': return searchGames(query);
    case 'tv':
    case 'animation': return searchTmdb(catalog, query, tmdbToken);
    default: return searchTmdb('movie', query, tmdbToken);
  }
}

/** 작품 검색 경로가 아니면 null을 돌려준다. */
export async function handleCatalog(url: URL, env: CatalogEnv): Promise<ApiResponse | null> {
  const route = /^\/api\/(movies|tv|animation|books|games)\/(search|[1-9]\d*)$/.exec(url.pathname);
  if (!route) {
    return null;
  }
  const [, catalog, action] = route;

  if (action === 'search') {
    const query = url.searchParams.get('q')?.trim() ?? '';
    return !query || query.length > 120
      ? { status: 400, body: { error: 'invalid_query' } }
      : search(catalog, query, env);
  }
  if (catalog === 'animation' || catalog === 'books') {
    return null;
  }
  if (!Number.isSafeInteger(Number(action))) {
    return { status: 400, body: { error: 'invalid_item_id' } };
  }
  return catalog === 'games'
    ? getGameDetails(action)
    : getTmdbDetails(catalog === 'tv' ? 'tv' : 'movie', action, env.TMDB_READ_ACCESS_TOKEN?.trim());
}

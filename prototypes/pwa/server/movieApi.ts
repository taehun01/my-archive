import type { Connect, Plugin } from 'vite';
import { getCover } from './cover.ts';
import { searchBooks } from './kakao.ts';
import { getGameDetails, searchGames } from './steam.ts';
import type { ApiResponse } from './shared.ts';
import { getTmdbDetails, searchTmdb } from './tmdb.ts';

export interface CatalogApiOptions {
  readonly tmdbToken?: string;
  readonly kakaoRestApiKey?: string;
}

/** /api/<catalog>/search?q=, /api/<catalog>/<id>, /api/cover?url= 요청을 맡은 파일로 넘긴다. */
export function movieApiPlugin({ tmdbToken, kakaoRestApiKey }: CatalogApiOptions): Plugin {
  const search = (catalog: string, query: string): Promise<ApiResponse> => {
    switch (catalog) {
      case 'books': return searchBooks(query, kakaoRestApiKey);
      case 'games': return searchGames(query);
      case 'tv':
      case 'animation': return searchTmdb(catalog, query, tmdbToken);
      default: return searchTmdb('movie', query, tmdbToken);
    }
  };

  const getDetails = (catalog: string, id: string): Promise<ApiResponse> => (
    catalog === 'games' ? getGameDetails(id) : getTmdbDetails(catalog === 'tv' ? 'tv' : 'movie', id, tmdbToken)
  );

  const middleware: Connect.NextHandleFunction = async (req, res, next) => {
    const requestUrl = req.url ?? '/';
    const path = requestUrl.split('?', 1)[0];
    if (path === '/api/cover' && req.method === 'GET') {
      const { status, type, bytes } = await getCover(new URL(requestUrl, 'http://localhost').searchParams.get('url') ?? '');
      res.writeHead(status, bytes
        ? { 'Content-Type': type, 'Cache-Control': 'private, max-age=604800', 'X-Content-Type-Options': 'nosniff' }
        : { 'Cache-Control': 'no-store' });
      res.end(bytes);
      return;
    }

    const route = /^\/api\/(movies|tv|animation|books|games)\/(search|[1-9]\d*)$/.exec(path);
    const catalog = route?.[1] ?? '';
    const action = route?.[2] ?? '';
    const isSearch = action === 'search';

    if (!route || ((catalog === 'animation' || catalog === 'books') && !isSearch)) {
      next();
      return;
    }

    const send = (status: number, body: object): void => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(body));
    };

    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      send(405, { error: 'method_not_allowed' });
      return;
    }

    if (isSearch) {
      const query = new URL(requestUrl, 'http://localhost').searchParams.get('q')?.trim() ?? '';
      if (!query || query.length > 120) {
        send(400, { error: 'invalid_query' });
        return;
      }
      const { status, body } = await search(catalog, query);
      send(status, body);
      return;
    }

    if (!Number.isSafeInteger(Number(action))) {
      send(400, { error: 'invalid_item_id' });
      return;
    }
    const { status, body } = await getDetails(catalog, action);
    send(status, body);
  };

  return {
    name: 'tmdb-movie-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

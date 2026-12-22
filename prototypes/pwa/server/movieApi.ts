import type { Connect, Plugin } from 'vite';
import type { MovieDetails, MovieSearchResult } from '../src/types/movie.ts';
import { TMDB_POSTER_BASE_URL, TMDB_POSTER_PATH_PATTERN } from '../src/types/movie.ts';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

type MediaType = 'movie' | 'tv';

function normalizeMovie(value: unknown, mediaType: MediaType): MovieSearchResult | null {
  if (!isObject(value)) {
    return null;
  }

  const { id, poster_path } = value;
  const { title, original_title, release_date } = mediaType === 'tv'
    ? { title: value.name, original_title: value.original_name, release_date: value.first_air_date }
    : value;
  const originalTitle = typeof original_title === 'string' ? original_title.trim() : '';
  const displayTitle = (typeof title === 'string' ? title.trim() : '') || originalTitle;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1 || !displayTitle) {
    return null;
  }

  const releaseYear = typeof release_date === 'string'
    ? /^(\d{4})-\d{2}-\d{2}$/.exec(release_date)?.[1] ?? null
    : null;
  const posterUrl = typeof poster_path === 'string' && TMDB_POSTER_PATH_PATTERN.test(poster_path)
    ? TMDB_POSTER_BASE_URL + poster_path
    : null;

  return {
    mediaType,
    tmdbId: id,
    title: displayTitle,
    originalTitle: originalTitle && originalTitle !== displayTitle ? originalTitle : null,
    releaseYear,
    posterUrl,
  };
}

function getNames(entries: unknown): string[] {
  if (!Array.isArray(entries)) {
    return [];
  }
  const names = entries
    .filter(isObject)
    .map(({ name }) => typeof name === 'string' ? name.trim() : '')
    .filter(Boolean);
  return [...new Set(names)];
}

function normalizeMovieDetails(data: unknown, mediaType: MediaType): MovieDetails | null {
  if (!isObject(data)) {
    return null;
  }
  const movie = normalizeMovie(data, mediaType);
  if (!movie) {
    return null;
  }
  const { overview, genres, credits } = data;
  const runtime = mediaType === 'tv' && Array.isArray(data.episode_run_time)
    ? data.episode_run_time[0] : data.runtime;
  const crew = isObject(credits) && Array.isArray(credits.crew) ? credits.crew : [];
  return {
    ...movie,
    genres: getNames(genres),
    runtime: typeof runtime === 'number' && Number.isInteger(runtime) && runtime > 0
      ? runtime
      : null,
    overview: typeof overview === 'string' ? overview.trim() : '',
    directors: getNames(crew.filter((person) => isObject(person) && person.job === 'Director')),
    cast: getNames(isObject(credits) ? credits.cast : undefined).slice(0, 5),
  };
}

class TmdbError extends Error {
  readonly status: number;

  constructor(status: number) {
    super('TMDB request failed');
    this.status = status;
  }
}

export function movieApiPlugin(token: string | undefined): Plugin {
  const middleware: Connect.NextHandleFunction = async (req, res, next) => {
    const requestUrl = req.url ?? '/';
    const path = requestUrl.split('?', 1)[0];
    const route = /^\/api\/(movies|tv|animation)\/(search|[1-9]\d*)$/.exec(path);
    const isSearch = route?.[2] === 'search';
    const movieId = route?.[2];
    if (!route || (route[1] === 'animation' && !isSearch)) {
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

    const params = new URLSearchParams({ language: 'ko-KR' });
    if (isSearch) {
      const query = new URL(requestUrl, 'http://localhost').searchParams.get('q')?.trim();
      if (!query || query.length > 120) {
        send(400, { error: 'invalid_query' });
        return;
      }
      params.set('query', query);
      params.set('include_adult', 'false');
    } else {
      if (!Number.isSafeInteger(Number(movieId))) {
        send(400, { error: 'invalid_movie_id' });
        return;
      }
      params.set('append_to_response', 'credits');
    }

    if (!token) {
      send(503, { error: isSearch ? 'search_not_configured' : 'movie_details_not_configured' });
      return;
    }

    const animation = route[1] === 'animation';
    const request = async (type: MediaType) => {
      const endpoint = new URL(isSearch ? 'search/' + type : type + '/' + movieId, 'https://api.themoviedb.org/3/');
      endpoint.search = params.toString();
      const response = await fetch(endpoint, {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new TmdbError(response.status);
      return response.json() as Promise<unknown>;
    };

    try {
      const type = route[1] === 'tv' ? 'tv' : 'movie';
      if (!isSearch) {
        const details = normalizeMovieDetails(await request(type), type);
        if (!details || details.tmdbId !== Number(movieId)) {
          send(502, { error: 'invalid_movie_response' });
          return;
        }
        send(200, details);
        return;
      }

      const search = async (source: MediaType) => {
        const data = await request(source);
        if (!isObject(data) || !Array.isArray(data.results)) throw new Error('invalid_search_response');
        return data.results
          // TMDB uses genre 16 for animation in both catalogs.
          .filter(item => !animation || (isObject(item) && Array.isArray(item.genre_ids) && item.genre_ids.includes(16)))
          .map(item => normalizeMovie(item, source))
          .filter((item): item is MovieSearchResult => item !== null);
      };
      const results = animation
        ? (await Promise.all([search('tv'), search('movie')])).flat()
        : (await search(type)).slice(0, 10);
      send(200, { results });
    } catch (error) {
      if (error instanceof TmdbError && (error.status === 429 || (!isSearch && error.status === 404))) {
        send(error.status, { error: 'tmdb_request_failed' });
        return;
      }
      send(502, { error: 'tmdb_request_failed' });
    }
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

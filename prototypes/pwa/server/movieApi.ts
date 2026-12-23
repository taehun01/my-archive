import type { Connect, Plugin } from 'vite';
import type { MovieDetails, MovieSearchResult } from '../src/types/movie.ts';
import {
  STEAM_LIBRARY_COVER_URL,
  TMDB_POSTER_BASE_URL,
  TMDB_POSTER_PATH_PATTERN,
  isAllowedPosterUrl,
} from '../src/types/movie.ts';

export interface CatalogApiOptions {
  readonly tmdbToken?: string;
  readonly kakaoRestApiKey?: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

type TmdbMediaType = 'movie' | 'tv';

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const items = value
    .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
    .filter(Boolean);
  return [...new Set(items)];
}

function decodeHtmlText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeMovie(value: unknown, mediaType: TmdbMediaType): MovieSearchResult | null {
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

function normalizeMovieDetails(data: unknown, mediaType: TmdbMediaType): MovieDetails | null {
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

function normalizeKakaoPoster(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const httpsUrl = trimmed.startsWith('http://') ? 'https://' + trimmed.slice(7) : trimmed;
  return isAllowedPosterUrl(httpsUrl) ? httpsUrl : null;
}

function normalizeKakaoBook(value: unknown, index: number): MovieSearchResult | null {
  if (!isObject(value)) {
    return null;
  }
  const title = typeof value.title === 'string' ? value.title.trim() : '';
  if (!title) {
    return null;
  }
  const authors = normalizeStringArray(value.authors);
  const translators = normalizeStringArray(value.translators);
  const publisher = typeof value.publisher === 'string' ? value.publisher.trim() : '';
  const overview = typeof value.contents === 'string' ? value.contents.trim() : '';
  const releaseYear = typeof value.datetime === 'string'
    ? /^(\d{4})/.exec(value.datetime)?.[1] ?? null
    : null;
  const isbnRaw = typeof value.isbn === 'string' ? value.isbn.trim() : '';
  const isbnParts = isbnRaw.split(/\s+/).filter(Boolean);
  const externalId = isbnParts[isbnParts.length - 1] || `kakao-${index}-${title}`;
  const posterUrl = normalizeKakaoPoster(value.thumbnail);
  const subtitle = [authors.join(', '), publisher].filter(Boolean).join(' · ') || null;

  return {
    mediaType: 'book',
    externalId,
    title,
    originalTitle: null,
    subtitle,
    releaseYear,
    posterUrl,
    metadata: {
      authors,
      translators,
      publisher,
      overview,
    },
  };
}

function normalizeSteamSearchItem(value: unknown): MovieSearchResult | null {
  if (!isObject(value)) {
    return null;
  }
  const { id, name, tiny_image } = value;
  const title = typeof name === 'string' ? name.trim() : '';
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1 || !title) {
    return null;
  }
  const coverUrl = STEAM_LIBRARY_COVER_URL(id);
  const fallbackUrl = typeof tiny_image === 'string' && isAllowedPosterUrl(tiny_image) ? tiny_image : null;
  return {
    mediaType: 'game',
    externalId: String(id),
    title,
    originalTitle: null,
    subtitle: 'Steam',
    releaseYear: null,
    posterUrl: coverUrl || fallbackUrl,
  };
}

function normalizeSteamGameDetails(appId: string, payload: unknown): MovieDetails | null {
  if (!isObject(payload)) {
    return null;
  }
  const entry = payload[appId];
  if (!isObject(entry) || entry.success !== true || !isObject(entry.data)) {
    return null;
  }
  const data = entry.data;
  const title = typeof data.name === 'string' ? data.name.trim() : '';
  if (!title) {
    return null;
  }
  const releaseDateObj = isObject(data.release_date) ? data.release_date : null;
  const dateStr = releaseDateObj && typeof releaseDateObj.date === 'string' ? releaseDateObj.date : '';
  const releaseYear = /\b((?:19|20)\d{2})\b/.exec(dateStr)?.[1]
    ?? /((?:19|20)\d{2})년/.exec(dateStr)?.[1]
    ?? null;

  const genres = Array.isArray(data.genres)
    ? [...new Set(
      data.genres
        .filter(isObject)
        .map((g) => (typeof g.description === 'string' ? g.description.trim() : ''))
        .filter(Boolean),
    )]
    : [];

  const developers = normalizeStringArray(data.developers);
  const publishers = normalizeStringArray(data.publishers);
  const overview = typeof data.short_description === 'string'
    ? decodeHtmlText(data.short_description)
    : '';
  const headerImage = typeof data.header_image === 'string' && isAllowedPosterUrl(data.header_image)
    ? data.header_image
    : null;

  return {
    mediaType: 'game',
    externalId: appId,
    title,
    originalTitle: null,
    releaseYear,
    posterUrl: STEAM_LIBRARY_COVER_URL(appId) || headerImage,
    genres,
    runtime: null,
    overview,
    directors: [],
    cast: [],
    developers,
    publishers,
  };
}

class UpstreamError extends Error {
  readonly status: number;

  constructor(status: number) {
    super('Upstream request failed');
    this.status = status;
  }
}

export function movieApiPlugin(options: string | CatalogApiOptions | undefined): Plugin {
  const { tmdbToken, kakaoRestApiKey } = typeof options === 'string'
    ? { tmdbToken: options, kakaoRestApiKey: undefined }
    : (options ?? {});

  const middleware: Connect.NextHandleFunction = async (req, res, next) => {
    const requestUrl = req.url ?? '/';
    const path = requestUrl.split('?', 1)[0];
    const route = /^\/api\/(movies|tv|animation|books|games)\/(search|[1-9]\d*)$/.exec(path);
    const catalog = route?.[1];
    const action = route?.[2];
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

    let query = '';
    if (isSearch) {
      query = new URL(requestUrl, 'http://localhost').searchParams.get('q')?.trim() ?? '';
      if (!query || query.length > 120) {
        send(400, { error: 'invalid_query' });
        return;
      }
    } else if (!Number.isSafeInteger(Number(action))) {
      send(400, { error: 'invalid_item_id' });
      return;
    }

    // Kakao Book Search API
    if (catalog === 'books') {
      if (!kakaoRestApiKey) {
        send(503, { error: 'search_not_configured' });
        return;
      }
      try {
        const endpoint = new URL('https://dapi.kakao.com/v3/search/book');
        endpoint.search = new URLSearchParams({ query, size: '10' }).toString();
        const response = await fetch(endpoint, {
          headers: {
            Authorization: `KakaoAK ${kakaoRestApiKey}`,
            Accept: 'application/json',
          },
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) {
          throw new UpstreamError(response.status);
        }
        const data = await response.json() as unknown;
        if (!isObject(data) || !Array.isArray(data.documents)) {
          throw new Error('invalid_book_search_response');
        }
        const results = data.documents
          .map((item, index) => normalizeKakaoBook(item, index))
          .filter((item): item is MovieSearchResult => item !== null);
        send(200, { results });
      } catch (error) {
        if (error instanceof UpstreamError && error.status === 429) {
          send(429, { error: 'kakao_request_failed' });
          return;
        }
        send(502, { error: 'kakao_request_failed' });
      }
      return;
    }

    // Steam Store API (Games)
    if (catalog === 'games') {
      try {
        if (isSearch) {
          const endpoint = new URL('https://store.steampowered.com/api/storesearch/');
          endpoint.search = new URLSearchParams({
            term: query,
            l: 'koreana',
            cc: 'kr',
          }).toString();
          const response = await fetch(endpoint, {
            headers: { Accept: 'application/json' },
            redirect: 'error',
            signal: AbortSignal.timeout(8000),
          });
          if (!response.ok) {
            throw new UpstreamError(response.status);
          }
          const data = await response.json() as unknown;
          if (!isObject(data) || !Array.isArray(data.items)) {
            throw new Error('invalid_game_search_response');
          }
          const results = data.items
            .slice(0, 10)
            .map(normalizeSteamSearchItem)
            .filter((item): item is MovieSearchResult => item !== null);
          send(200, { results });
          return;
        }

        const appId = action!;
        const endpoint = new URL('https://store.steampowered.com/api/appdetails');
        endpoint.search = new URLSearchParams({
          appids: appId,
          l: 'koreana',
          cc: 'kr',
        }).toString();
        const response = await fetch(endpoint, {
          headers: { Accept: 'application/json' },
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) {
          throw new UpstreamError(response.status);
        }
        const data = await response.json() as unknown;
        const details = normalizeSteamGameDetails(appId, data);
        if (!details) {
          send(404, { error: 'game_not_found' });
          return;
        }
        send(200, details);
      } catch (error) {
        if (error instanceof UpstreamError && error.status === 429) {
          send(429, { error: 'steam_request_failed' });
          return;
        }
        send(502, { error: 'steam_request_failed' });
      }
      return;
    }

    // TMDB API (movies / tv / animation)
    if (!tmdbToken) {
      send(503, { error: isSearch ? 'search_not_configured' : 'movie_details_not_configured' });
      return;
    }

    const params = new URLSearchParams({ language: 'ko-KR' });
    if (isSearch) {
      params.set('query', query);
      params.set('include_adult', 'false');
    } else {
      params.set('append_to_response', 'credits');
    }

    const animation = catalog === 'animation';
    const request = async (type: TmdbMediaType) => {
      const endpoint = new URL(isSearch ? 'search/' + type : type + '/' + action, 'https://api.themoviedb.org/3/');
      endpoint.search = params.toString();
      const response = await fetch(endpoint, {
        headers: { Authorization: 'Bearer ' + tmdbToken, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new UpstreamError(response.status);
      return response.json() as Promise<unknown>;
    };

    try {
      const type: TmdbMediaType = catalog === 'tv' ? 'tv' : 'movie';
      if (!isSearch) {
        const details = normalizeMovieDetails(await request(type), type);
        if (!details || details.tmdbId !== Number(action)) {
          send(502, { error: 'invalid_movie_response' });
          return;
        }
        send(200, details);
        return;
      }

      const search = async (source: TmdbMediaType) => {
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
      if (error instanceof UpstreamError && (error.status === 429 || (!isSearch && error.status === 404))) {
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

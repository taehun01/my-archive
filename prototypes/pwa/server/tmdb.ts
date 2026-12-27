import type { MovieDetails, MovieSearchResult, WorkSeason } from '../src/types/movie.ts';
import { TMDB_POSTER_BASE_URL, TMDB_POSTER_PATH_PATTERN } from '../src/types/movie.ts';
import { type ApiResponse, fetchJson, isObject, toFailure } from './shared.ts';

export type TmdbMediaType = 'movie' | 'tv';

function getPosterUrl(path: unknown): string | null {
  return typeof path === 'string' && TMDB_POSTER_PATH_PATTERN.test(path) ? TMDB_POSTER_BASE_URL + path : null;
}

function getCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

/** 0번 시즌은 번외편 모음이라 뺀다. '기묘한 이야기 2'처럼 제목을 되풀이한 이름은 '시즌 2'로 바꾼다. */
function getSeasons(entries: unknown, title: string): WorkSeason[] {
  return (Array.isArray(entries) ? entries : [])
    .filter(isObject)
    .filter(({ season_number }) => getCount(season_number) !== null)
    .map(({ name, season_number, poster_path, episode_count }) => ({
      name: typeof name === 'string' && name.trim() && !name.includes(title) ? name.trim() : `시즌 ${season_number}`,
      posterUrl: getPosterUrl(poster_path),
      episodes: getCount(episode_count),
    }));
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
  const posterUrl = getPosterUrl(poster_path);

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
    runtime: getCount(runtime),
    ...(mediaType === 'tv' ? { episodes: getCount(data.number_of_episodes), seasons: getSeasons(data.seasons, movie.title) } : {}),
    overview: typeof overview === 'string' ? overview.trim() : '',
    directors: getNames(crew.filter((person) => isObject(person) && person.job === 'Director')),
    cast: getNames(isObject(credits) ? credits.cast : undefined).slice(0, 5),
  };
}

function request(path: string, token: string, params: Record<string, string>): Promise<unknown> {
  const endpoint = new URL(path, 'https://api.themoviedb.org/3/');
  endpoint.search = new URLSearchParams({ language: 'ko-KR', ...params }).toString();
  return fetchJson(endpoint, { Authorization: 'Bearer ' + token });
}

export async function searchTmdb(
  catalog: TmdbMediaType | 'animation',
  query: string,
  token: string | undefined,
): Promise<ApiResponse> {
  if (!token) {
    return { status: 503, body: { error: 'search_not_configured' } };
  }
  const animation = catalog === 'animation';
  const search = async (type: TmdbMediaType, text: string): Promise<MovieSearchResult[]> => {
    const data = await request('search/' + type, token, { query: text, include_adult: 'false' });
    if (!isObject(data) || !Array.isArray(data.results)) throw new Error('invalid_search_response');
    return data.results
      // TMDB uses genre 16 for animation in both catalogs.
      .filter(item => !animation || (isObject(item) && Array.isArray(item.genre_ids) && item.genre_ids.includes(16)))
      .map(item => normalizeMovie(item, type))
      .filter((item): item is MovieSearchResult => item !== null);
  };
  const searchCatalog = async (text: string): Promise<MovieSearchResult[]> => (
    animation
      ? (await Promise.all([search('tv', text), search('movie', text)])).flat()
      : (await search(catalog, text)).slice(0, 10)
  );
  try {
    let results = await searchCatalog(query);
    // '어쩔 수가 없다'처럼 실제 제목보다 띄어 쓰면 결과가 없어, 붙여 쓴 제목으로 한 번 더 찾는다.
    const joined = query.replace(/\s+/g, '');
    if (!results.length && joined !== query) {
      results = await searchCatalog(joined);
    }
    return { status: 200, body: { results } };
  } catch (error) {
    return toFailure(error, 'tmdb_request_failed');
  }
}

export async function getTmdbDetails(
  type: TmdbMediaType,
  id: string,
  token: string | undefined,
): Promise<ApiResponse> {
  if (!token) {
    return { status: 503, body: { error: 'movie_details_not_configured' } };
  }
  try {
    const data = await request(type + '/' + id, token, { append_to_response: 'credits' });
    const details = normalizeMovieDetails(data, type);
    if (!details || details.tmdbId !== Number(id)) {
      return { status: 502, body: { error: 'invalid_movie_response' } };
    }
    return { status: 200, body: details };
  } catch (error) {
    return toFailure(error, 'tmdb_request_failed', [429, 404]);
  }
}

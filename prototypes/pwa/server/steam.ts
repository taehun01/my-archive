import type { MovieDetails, MovieSearchResult } from '../src/types/movie.ts';
import { STEAM_LIBRARY_COVER_URL, isAllowedPosterUrl } from '../src/types/movie.ts';
import { type ApiResponse, fetchJson, isObject, normalizeStringArray, toFailure } from './shared.ts';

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

export async function searchGames(query: string): Promise<ApiResponse> {
  try {
    const endpoint = new URL('https://store.steampowered.com/api/storesearch/');
    endpoint.search = new URLSearchParams({ term: query, l: 'koreana', cc: 'kr' }).toString();
    const data = await fetchJson(endpoint);
    if (!isObject(data) || !Array.isArray(data.items)) {
      throw new Error('invalid_game_search_response');
    }
    const results = data.items
      .slice(0, 10)
      .map(normalizeSteamSearchItem)
      .filter((item): item is MovieSearchResult => item !== null);
    return { status: 200, body: { results } };
  } catch (error) {
    return toFailure(error, 'steam_request_failed');
  }
}

export async function getGameDetails(appId: string): Promise<ApiResponse> {
  try {
    const endpoint = new URL('https://store.steampowered.com/api/appdetails');
    endpoint.search = new URLSearchParams({ appids: appId, l: 'koreana', cc: 'kr' }).toString();
    const details = normalizeSteamGameDetails(appId, await fetchJson(endpoint));
    return details
      ? { status: 200, body: details }
      : { status: 404, body: { error: 'game_not_found' } };
  } catch (error) {
    return toFailure(error, 'steam_request_failed');
  }
}

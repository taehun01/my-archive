import type { MovieSearchResult } from '../src/types/movie.ts';
import { isAllowedPosterUrl } from '../src/types/movie.ts';
import { type ApiResponse, fetchJson, isObject, normalizeStringArray, toFailure } from './shared.ts';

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

export async function searchBooks(query: string, apiKey: string | undefined): Promise<ApiResponse> {
  if (!apiKey) {
    return { status: 503, body: { error: 'search_not_configured' } };
  }
  try {
    const endpoint = new URL('https://dapi.kakao.com/v3/search/book');
    endpoint.search = new URLSearchParams({ query, size: '10' }).toString();
    const data = await fetchJson(endpoint, { Authorization: `KakaoAK ${apiKey}` });
    if (!isObject(data) || !Array.isArray(data.documents)) {
      throw new Error('invalid_book_search_response');
    }
    const results = data.documents
      .map((item, index) => normalizeKakaoBook(item, index))
      .filter((item): item is MovieSearchResult => item !== null);
    return { status: 200, body: { results } };
  } catch (error) {
    return toFailure(error, 'kakao_request_failed');
  }
}

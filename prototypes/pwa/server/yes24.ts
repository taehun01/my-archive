import type { MovieSearchResult } from '../src/types/movie.ts';
import { isAllowedPosterUrl } from '../src/types/movie.ts';
import { type ApiResponse, fetchJson, isMissing, isObject, toFailure } from './shared.ts';

const RESULT_COUNT = '10';
const ROLE = /\s+(저|공저|등저|원저|지음|지은이|글|그림|글그림|편|편저|공편|역|공역|등역|편역|옮김|번역)$/;
const TRANSLATOR_ROLE = /역|옮김/;

function toText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** 책 소개에 섞인 태그와 문자 참조를 글자로 바꾼다. */
function toPlainText(value: unknown): string {
  return toText(value)
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>|<\/p>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, '\'').replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** 한 줄로 온 이름을 저자와 번역으로 나눈다. '박재호, 이해영 역'처럼 역할은 묶음의 끝에만 적히므로 뒤에서부터 읽는다. */
function splitPeople(value: unknown): { authors: string[]; translators: string[] } {
  // 한 사람이 둘 다 한 '글,그림'은 이름을 나누는 쉼표와 섞이지 않게 붙인다.
  const people = toText(value).replace(/글\s*[,/]\s*그림/g, '글그림').split(/[;|^/]/).flatMap((group) => {
    let role = '';
    return group.split(',').reverse().map((part) => {
      const text = part.trim();
      role = ROLE.exec(text)?.[1] ?? role;
      return { name: text.replace(ROLE, ''), isTranslator: TRANSLATOR_ROLE.test(role) };
    }).reverse();
  }).filter(({ name }) => name);
  const pick = (isTranslator: boolean): string[] =>
    [...new Set(people.filter((person) => person.isTranslator === isTranslator).map(({ name }) => name))];
  return { authors: pick(false), translators: pick(true) };
}

function normalizeBook(value: unknown): MovieSearchResult | null {
  if (!isObject(value)) {
    return null;
  }
  const title = toText(value.title);
  const yes24Id = Number(value.itemId);
  if (!title || !Number.isSafeInteger(yes24Id) || yes24Id < 1) {
    return null;
  }
  const { authors, translators } = splitPeople(value.author);
  const publisher = toText(value.publisher);
  const cover = toText(value.cover).replace(/^http:/, 'https:');
  const pages = Number(value.pages);

  return {
    mediaType: 'book',
    // 판이 같은 책을 같은 작품으로 묶는다.
    externalId: toText(value.isbn13) || toText(value.isbn10) || `yes24-${yes24Id}`,
    yes24Id,
    title,
    originalTitle: toText(value.originalTitle) || null,
    subtitle: [authors.join(', '), publisher].filter(Boolean).join(' · ') || null,
    releaseYear: /^\d{4}/.exec(toText(value.publishDate))?.[0] ?? null,
    posterUrl: isAllowedPosterUrl(cover) ? cover : null,
    metadata: {
      authors,
      translators,
      publisher,
      pages: Number.isSafeInteger(pages) && pages > 0 ? pages : null,
      overview: isObject(value.contentDetail) ? toPlainText(value.contentDetail.bookIntroduction) : '',
    },
  };
}

/** 찾은 책이 없으면 빈 목록을 돌려준다. */
async function fetchBooks(path: 'itemList' | 'itemDetail', params: Record<string, string>, apiKey: string): Promise<MovieSearchResult[]> {
  const endpoint = new URL(`https://apis.yes24.com/v1/goods/${path}`);
  endpoint.search = new URLSearchParams({ ...params, detail: 'Y' }).toString();
  let response: unknown;
  try {
    response = await fetchJson(endpoint, { 'X-Api-Key': apiKey });
  } catch (error) {
    // 예스24는 찾은 책이 없으면 404로 답한다.
    if (isMissing(error)) {
      return [];
    }
    throw error;
  }
  if (!isObject(response) || !isObject(response.data) || !Array.isArray(response.data.items)) {
    throw new Error('invalid_book_response');
  }
  return response.data.items.map(normalizeBook).filter((item): item is MovieSearchResult => item !== null);
}

/** 국내 도서에서 찾고, 없으면 외국 도서에서 찾는다. */
export async function searchBooks(query: string, apiKey: string | undefined): Promise<ApiResponse> {
  if (!apiKey) {
    return { status: 503, body: { error: 'search_not_configured' } };
  }
  try {
    const found = await fetchBooks('itemList', { query, category: 'BOOK', pageSize: RESULT_COUNT }, apiKey);
    const results = found.length > 0 ? found : await fetchBooks('itemList', { query, category: 'FOREIGN', pageSize: RESULT_COUNT }, apiKey);
    return { status: 200, body: { results } };
  } catch (error) {
    return toFailure(error, 'yes24_request_failed');
  }
}

/** 상품번호나 ISBN으로 책 하나를 찾는다. 앱이 저장하지 않은 책 정보를 다시 받을 때 쓴다. */
export async function getBook(searchType: 'ItemId' | 'ISBN13', query: string, apiKey: string | undefined): Promise<ApiResponse> {
  if (!apiKey) {
    return { status: 503, body: { error: 'search_not_configured' } };
  }
  try {
    const [book] = await fetchBooks('itemDetail', { searchType, query }, apiKey);
    return book ? { status: 200, body: book } : { status: 404, body: { error: 'book_not_found' } };
  } catch (error) {
    return toFailure(error, 'yes24_request_failed');
  }
}

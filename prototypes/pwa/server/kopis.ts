/** 공연예술통합전산망(KOPIS)의 공연 검색. 공연과 콘서트가 함께 쓴다. */
import type { MovieDetails, MovieSearchResult } from '../src/types/movie.ts';
import { type ApiResponse, fetchText, toFailure } from './shared.ts';

const BASE_URL = 'https://kopis.or.kr/openApi/restful/pblprfr';
const CONCERT_GENRE = '대중음악';
const DAY = 86_400_000;
/** 목록은 한 번에 31일치까지만 준다. */
const WINDOW_DAYS = 31;
/** 날짜 없이 찾으면 오늘부터 이만큼을 나눠 묻는다. */
const UPCOMING_WINDOWS = 4;
const RESULT_COUNT = 20;

interface Performance {
  readonly work: MovieSearchResult;
  readonly from: string;
  readonly to: string;
  readonly genre: string;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#0?39;/g, '\'')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

/** 제목의 &는 '&amp;amp;'처럼 두 번 바뀌어 오기도 한다. */
function decodeText(raw: string): string {
  return decodeEntities(decodeEntities(raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'))).trim();
}

/** '킨키[부산] (킨키 [부산])'처럼 시설과 공연장의 이름이 겹치면 하나만 남긴다. */
function readVenue(xml: string): string {
  const text = readTag(xml, 'fcltynm');
  const [, place = '', hall = ''] = /^(.+?)\s*\((.+)\)$/.exec(text) ?? [];
  return place && place.replace(/\s/g, '') === hall.replace(/\s/g, '') ? place : text;
}

/** 응답은 XML이고 항목 안에 같은 이름이 겹치지 않으므로 태그의 이름으로 바로 읽는다. */
function readTag(xml: string, tag: string): string {
  return decodeText(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1] ?? '');
}

/** 키가 잘못돼도 200으로 답하고 까닭을 본문에 적는다. */
async function fetchItems(path: string, params: Record<string, string>, apiKey: string): Promise<string[]> {
  const endpoint = new URL(BASE_URL + path);
  endpoint.search = new URLSearchParams({ service: apiKey, ...params }).toString();
  const xml = await fetchText(endpoint);
  if (!/<dbs\s*\/?>/.test(xml) || xml.includes('<returncode>')) {
    throw new Error('invalid_performance_response');
  }
  return [...xml.matchAll(/<db>([\s\S]*?)<\/db>/g)].map(([, item]) => item);
}

function readPosterUrl(xml: string): string | null {
  const path = /^https?:\/\/(?:www\.)?kopis\.or\.kr(\/upload\/.+)$/.exec(readTag(xml, 'poster'))?.[1];
  return path ? 'https://kopis.or.kr' + path : null;
}

function normalize(xml: string): Performance | null {
  const id = readTag(xml, 'mt20id');
  // 제목 끝의 '[대구]', '[서울 영등포]'는 KOPIS가 붙인 지역이다. 어디서 했는지는 공연장으로 안다.
  const title = readTag(xml, 'prfnm').replace(/\s*\[[가-힣]{2,4}(?: [가-힣]{1,5})?\]$/, '');
  if (!/^PF\d+$/.test(id) || !title) {
    return null;
  }
  const [from, to] = ['prfpdfrom', 'prfpdto'].map((tag) => readTag(xml, tag).replaceAll('.', '-'));
  const genre = readTag(xml, 'genrenm');
  const venue = readVenue(xml);
  const period = [...new Set([from, to])].filter(Boolean).map((date) => date.replaceAll('-', '.')).join(' ~ ');
  return {
    from,
    to,
    genre,
    work: {
      mediaType: 'performance',
      externalId: id,
      title,
      originalTitle: null,
      subtitle: [venue, period].filter(Boolean).join(' · ') || null,
      venue: venue || null,
      releaseYear: /^\d{4}/.exec(from)?.[0] ?? null,
      posterUrl: readPosterUrl(xml),
    },
  };
}

function toDate(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

/** 찾을 기간들. 본 날짜가 있으면 그 앞뒤 15일, 없으면 오늘부터 넉 달. */
function getWindows(date: string | null): [string, string][] {
  if (date) {
    const time = Date.parse(date);
    return [[toDate(time - 15 * DAY), toDate(time + 15 * DAY)]];
  }
  const koreanNow = Date.now() + 9 * 3_600_000;
  return Array.from({ length: UPCOMING_WINDOWS }, (_, index) => {
    const start = koreanNow + index * WINDOW_DAYS * DAY;
    return [toDate(start), toDate(start + (WINDOW_DAYS - 1) * DAY)];
  });
}

/** 콘서트는 대중음악에서, 공연은 나머지에서 찾는다. 그쪽에 없으면 다른 쪽에서 찾은 것을 보여 준다. */
export async function searchPerformances(
  query: string,
  isConcert: boolean,
  date: string | null,
  apiKey: string | undefined,
): Promise<ApiResponse> {
  if (!apiKey) {
    return { status: 503, body: { error: 'search_not_configured' } };
  }
  try {
    const pages = await Promise.all(getWindows(date).map(([from, to]) => fetchItems('', {
      stdate: from.replaceAll('-', ''), eddate: to.replaceAll('-', ''), cpage: '1', rows: '100', shprfnm: query,
    }, apiKey)));
    // 여러 달 이어지는 공연은 기간마다 나온다.
    const found = [...new Map(pages.flat().map(normalize).filter((item) => item !== null)
      .map((item) => [item.work.externalId, item])).values()];
    const matching = found.filter(({ genre }) => (genre === CONCERT_GENRE) === isConcert);
    const isOn = ({ from, to }: Performance): boolean => date !== null && from <= date && date <= to;
    const results = (matching.length > 0 ? matching : found)
      .sort((a, b) => Number(isOn(b)) - Number(isOn(a)) || a.from.localeCompare(b.from))
      .slice(0, RESULT_COUNT)
      .map(({ work }) => work);
    return { status: 200, body: { results } };
  } catch (error) {
    return toFailure(error, 'kopis_request_failed');
  }
}

/** '1시간 30분'을 분으로. */
function parseRuntime(text: string): number | null {
  const [hours, minutes] = [/(\d+)\s*시간/, /(\d+)\s*분/].map((pattern) => Number(pattern.exec(text)?.[1] ?? 0));
  return hours * 60 + minutes || null;
}

export async function getPerformance(id: string, apiKey: string | undefined): Promise<ApiResponse> {
  if (!apiKey) {
    return { status: 503, body: { error: 'search_not_configured' } };
  }
  try {
    const [xml] = await fetchItems('/' + id, {}, apiKey);
    const performance = xml ? normalize(xml) : null;
    if (!performance) {
      return { status: 404, body: { error: 'performance_not_found' } };
    }
    const body: MovieDetails = {
      ...performance.work,
      genres: performance.genre ? [performance.genre] : [],
      runtime: parseRuntime(readTag(xml, 'prfruntime')),
      overview: readTag(xml, 'sty'),
      directors: [],
      cast: readTag(xml, 'prfcast').replace(/\s*등$/, '').split(',').map((name) => name.trim()).filter(Boolean),
    };
    return { status: 200, body };
  } catch (error) {
    return toFailure(error, 'kopis_request_failed');
  }
}

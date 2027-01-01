/** 한 달이나 한 해 동안 남긴 기록을 모아 돌아보는 리캡의 기간과 집계. 아이폰 앱의 Recap.swift와 같은 규칙이다. */
import { getDayCount, getLeadingBlanks } from '../shared/dates';
import { getMeanRating, pickWorks } from '../shared/works';
import type { ArchiveRecord, CategoryId, Rating } from '../types/record';
import { readPeriod } from './recordFields';
import { sortRecords } from './recordSort';

export type RecapSpan = 'month' | 'year';
/** 저장한 날짜의 앞부분('2026' 또는 '2026-12'). 순서와 포함 여부를 문자열로 견준다. */
export type RecapPeriod = string;

export const getSpan = (period: RecapPeriod): RecapSpan => (period.length === 4 ? 'year' : 'month');
export const getPeriod = (span: RecapSpan, date: string): RecapPeriod => date.slice(0, span === 'year' ? 4 : 7);
export const isRecapPeriod = (value: unknown): value is RecapPeriod => typeof value === 'string' && /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/.test(value);

/** '2026년 12월', '2026년' */
export function getPeriodTitle(period: RecapPeriod): string {
  const [year, month] = period.split('-').map(Number);
  return `${year}년` + (month ? ` ${month}월` : '');
}

/** '12월', '2026년' */
export function getShortTitle(period: RecapPeriod): string {
  return getSpan(period) === 'month' ? `${Number(period.slice(5))}월` : getPeriodTitle(period);
}

/** 바로 앞의 달이나 해. */
export function getPreviousPeriod(period: RecapPeriod): RecapPeriod {
  const [year, month] = period.split('-').map(Number);
  const pad = (value: number, length: number): string => String(value).padStart(length, '0');
  return !month ? pad(year - 1, 4) : month === 1 ? `${pad(year - 1, 4)}-12` : `${pad(year, 4)}-${pad(month - 1, 2)}`;
}

/** 기록이 있는 기간을 이른 것부터. 이번 달과 올해는 기록이 없어도 넣는다. */
export function getRecapPeriods(records: readonly ArchiveRecord[], span: RecapSpan, now: string): RecapPeriod[] {
  return [...new Set([...records.flatMap(({ watchedDate }) => watchedDate ?? []), now].map((date) => getPeriod(span, date)))].sort();
}

/** 홈에 내걸 기간. 새 달의 첫 주와 새해의 첫 두 주에는 막 끝난 기간을 돌아본다. 그 기간에 기록이 없으면 기록이 있는 가장 가까운 지난 기간을 고른다. */
export function getFeaturedPeriod(records: readonly ArchiveRecord[], span: RecapSpan, now: string): RecapPeriod | undefined {
  const current = getPeriod(span, now);
  const isFresh = span === 'month' ? now.slice(8) <= '07' : now.slice(5) <= '01-14';
  const filled = [...new Set(records.flatMap(({ watchedDate }) => (watchedDate ? [getPeriod(span, watchedDate)] : [])))]
    .filter((period) => period <= current).sort();
  return filled.findLast((period) => !isFresh || period < current) ?? filled.at(-1);
}

export interface RecapCount<Item> {
  readonly item: Item;
  readonly count: number;
}

/** 자주 만난 사람. 같은 이름이라도 맡은 일이 다르면 따로 센다. */
export interface RecapPerson {
  readonly name: string;
  readonly role: string;
}

/** 달력의 하루나 한 해의 한 달. records는 별점이 높은 것부터이고 작품이 겹치지 않는다. */
export interface RecapSlot {
  /** 며칠 또는 몇 월. */
  readonly number: number;
  readonly records: readonly ArchiveRecord[];
}

export interface Recap {
  readonly period: RecapPeriod;
  /** 이 기간의 기록을 최근순으로. */
  readonly records: readonly ArchiveRecord[];
  /** 작품마다 하나씩, 최근순으로. */
  readonly works: readonly ArchiveRecord[];
  /** 별점을 매긴 작품을 높은 것부터. 여러 번 봤으면 가장 높게 매긴 기록이다. */
  readonly rated: readonly ArchiveRecord[];
  /** 바로 앞 기간보다 늘어난 작품 수. 앞 기간에 기록이 없으면 null. 아직 끝나지 않은 기간은 앞 기간의 같은 날까지와 견준다. */
  readonly change: number | null;
  /** 아직 끝나지 않은 기간인지. */
  readonly isOngoing: boolean;
  /** 한 달이면 날마다, 한 해면 달마다 한 칸. */
  readonly slots: readonly RecapSlot[];
  /** 한 달의 달력에서 1일 앞에 비는 칸의 수. */
  readonly leadingBlanks: number;
  /** 작품이 가장 많은 칸. 같으면 앞선 칸이다. */
  readonly busiest: RecapSlot | undefined;
  /** 아래 셋은 작품 수가 많은 것부터. 사람은 두 작품 이상에서 만났을 때만 넣는다. */
  readonly categories: readonly RecapCount<CategoryId>[];
  readonly genres: readonly RecapCount<string>[];
  readonly people: readonly RecapCount<RecapPerson>[];
  /** 명대사나 감상평을 남긴 기록. 별점이 높은 것부터. */
  readonly words: readonly ArchiveRecord[];
  readonly average: number | null;
  /** 0.5점부터 5점까지 별점마다 기록 수. */
  readonly ratings: readonly { readonly rating: Rating; readonly count: number }[];
  /** 표지로 세울 작품. 별점이 높은 것부터 놓고, 모자라면 최근 작품으로 채운다. */
  readonly covers: readonly ArchiveRecord[];
}

export function createRecap(period: RecapPeriod, all: readonly ArchiveRecord[], now: string): Recap {
  const isMonth = getSpan(period) === 'month';
  const records = sortRecords(all.filter(({ watchedDate }) => watchedDate?.startsWith(period)), 'recent');
  const works = pickWorks(records);
  const ranked = sortRecords(records, 'rating');
  const rated = pickWorks(ranked).filter(({ rating }) => rating > 0);
  const isOngoing = now.startsWith(period);

  const previous = getPreviousPeriod(period);
  const cutoff = isOngoing ? now.slice(period.length) : '~';
  const before = all.filter(({ watchedDate }) => watchedDate?.startsWith(previous) && watchedDate.slice(previous.length) <= cutoff);

  const [year, month] = period.split('-').map(Number);
  // 'YYYY-MM-DD'에서 달이나 날의 두 글자.
  const start = period.length + 1;
  const slots = Array.from({ length: isMonth ? getDayCount(year, month) : 12 }, (_, index): RecapSlot => ({
    number: index + 1,
    records: pickWorks(ranked.filter(({ watchedDate }) => Number(watchedDate!.slice(start, start + 2)) === index + 1)),
  }));
  const busiest = slots.reduce<RecapSlot | undefined>((best, slot) => (slot.records.length > (best?.records.length ?? 0) ? slot : best), undefined);

  return {
    period, records, works, rated, isOngoing, slots, busiest,
    change: before.length > 0 ? works.length - pickWorks(before).length : null,
    leadingBlanks: isMonth ? getLeadingBlanks(year, month) : 0,
    categories: tally(works.map(({ categoryId }) => [categoryId]), String),
    genres: tally(works.map(({ movieMetadata }) => movieMetadata?.genres ?? []), String),
    people: tally(works.map(getPeople), ({ name, role }) => `${role}:${name}`).filter(({ count }) => count > 1),
    words: ranked.filter(({ notes }) => notes?.quote || notes?.review),
    average: getMeanRating(records),
    ratings: Array.from({ length: 10 }, (_, index) => {
      const rating = (index + 1) / 2 as Rating;
      return { rating, count: records.filter((record) => record.rating === rating).length };
    }),
    covers: pickWorks([...rated, ...works]).slice(0, 3),
  };
}

function getPeople({ movieMetadata }: ArchiveRecord): RecapPerson[] {
  const { directors, authors, developers, cast } = movieMetadata ?? {};
  return ([['감독', directors], ['저자', authors], ['개발사', developers], ['출연', cast]] as const)
    .flatMap(([role, names = []]) => names.map((name) => ({ name, role })));
}

/** 작품마다 한 번씩 센다. 수가 같으면 먼저 나온 것이 앞선다. */
function tally<Item>(works: readonly (readonly Item[])[], getKey: (item: Item) => string): RecapCount<Item>[] {
  const counts = new Map<string, { item: Item; count: number }>();
  for (const items of works) {
    for (const [key, item] of new Map(items.map((item) => [getKey(item), item]))) {
      counts.set(key, { item, count: (counts.get(key)?.count ?? 0) + 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}

const sum = (values: readonly (number | null | undefined)[]): number => values.reduce<number>((total, value) => total + (value ?? 0), 0);

/** 영화를 본 시간(분). 중단한 영화는 어디까지 봤는지 알 수 없어 뺀다. 시리즈는 회차가 전체의 것인지 본 시즌의 것인지 알 수 없어 넣지 않는다. */
export function getMovieMinutes(records: readonly ArchiveRecord[]): number {
  return sum(records.filter((record) => record.movie && (record.movie.mediaType ?? 'movie') === 'movie' && readPeriod(record).status === 'done')
    .map(({ movieMetadata }) => movieMetadata?.runtime));
}

/** 다 읽은 책의 쪽수. */
export function getPages(records: readonly ArchiveRecord[]): number {
  return sum(records.filter((record) => record.movie?.mediaType === 'book' && readPeriod(record).status === 'done')
    .map(({ movieMetadata }) => movieMetadata?.pages));
}

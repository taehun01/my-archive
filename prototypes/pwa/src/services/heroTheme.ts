/** 홈의 큰 포스터에 어떤 작품을 꺼내 놓을지. 아이폰 앱의 HeroTheme.swift와 같은 규칙이다. */
import { daysBetween, isThisTime } from '../shared/dates';
import { getAverageRating, getWorkKey, pickWorks } from '../shared/works';
import type { ArchiveRecord } from '../types/record';
import { sortRecords } from './recordSort';

export const HERO_THEMES = ['newest', 'favorites', 'longAgo', 'thisTime', 'random'] as const;
export type HeroTheme = typeof HERO_THEMES[number];

/** [이름, 설정에 적는 설명] */
export const heroThemeTexts: Record<HeroTheme, readonly [string, string]> = {
  newest: ['새로 꽂은 작품', '앱을 열면 나중에 꽂은 작품부터 보여 줘요.'],
  favorites: ['별점 높은 작품', '앱을 열 때마다 별점이 4점 이상인 작품을 섞어 보여 줘요.'],
  longAgo: ['오래전에 본 작품', '앱을 열 때마다 본 지 가장 오래된 작품들을 섞어 보여 줘요.'],
  thisTime: ['이맘때 본 작품', '앱을 열 때마다 지난 해들의 이맘때 본 작품을 보여 줘요.'],
  random: ['아무거나 꺼낸 작품', '앱을 열 때마다 모든 작품에서 아무거나 꺼내요.'],
};

function shuffle(records: readonly ArchiveRecord[]): ArchiveRecord[] {
  const pool = [...records];
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [pool[index], pool[other]] = [pool[other], pool[index]];
  }
  return pool;
}

/** 주제에 맞는 작품. 첫 작품을 가운데에 놓는다. 새로 꽂은 작품만 순서가 있고 나머지는 부를 때마다 섞인다. 여러 번 본 작품은 가장 최근 기록으로 꺼낸다. */
export function getHeroWorks(records: readonly ArchiveRecord[], theme: HeroTheme, count: number, now: string): ArchiveRecord[] {
  if (theme === 'newest') {
    return pickWorks(sortRecords(records, 'added')).slice(0, count);
  }
  const works = pickWorks(sortRecords(records, 'recent'));
  let pool: readonly ArchiveRecord[] = works;
  if (theme === 'favorites') {
    const same = new Map<string, ArchiveRecord[]>();
    for (const record of records) {
      const key = getWorkKey(record);
      same.set(key, [...same.get(key) ?? [], record]);
    }
    pool = works.filter((record) => getAverageRating(same.get(getWorkKey(record))!) >= 4);
  } else if (theme === 'longAgo') {
    // 다시 본 작품은 마지막으로 본 날로 따진다. 기록을 시작한 지 얼마 안 됐어도 나오게, 날수가 아니라 오래된 쪽 3분의 1로 고른다.
    const dated = works.filter(({ watchedDate }) => watchedDate);
    pool = dated.slice(-Math.max(3, Math.floor(dated.length / 3))).filter(({ watchedDate }) => daysBetween(now, watchedDate!) >= 30);
  } else if (theme === 'thisTime') {
    pool = pickWorks(sortRecords(records.filter(({ watchedDate }) => watchedDate && isThisTime(watchedDate, now)), 'recent'));
  }
  return shuffle(pool).slice(0, count);
}

/** 앱을 열 때 보여 줄 주제. 고른 주제에 맞는 작품이 없으면 무작위로 꺼낸다. 고른 주제가 없으면 작품이 충분한 주제 가운데 지난번과 다른 것을 뽑는다. */
export function pickHeroTheme(records: readonly ArchiveRecord[], chosen: HeroTheme | null, last: HeroTheme | null, now: string): HeroTheme {
  if (chosen) {
    return getHeroWorks(records, chosen, 1, now).length > 0 ? chosen : 'random';
  }
  // 양옆까지 세 작품은 있어야 넘겨 볼 만하다.
  const ready = HERO_THEMES.filter((theme) => getHeroWorks(records, theme, 3, now).length === 3);
  const others = ready.filter((theme) => theme !== last);
  return others[Math.floor(Math.random() * others.length)] ?? ready[0] ?? 'newest';
}

export function isHeroTheme(value: unknown): value is HeroTheme {
  return HERO_THEMES.some((theme) => theme === value);
}

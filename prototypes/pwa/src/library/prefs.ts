/** 서재의 보기 설정. 기록과 따로 저장한다. */
import { type HeroTheme, isHeroTheme } from '../services/heroTheme';
import { type HomeOrder, parseHomeOrder } from '../services/homeOrder';
import { type CategoryId, SORT_ORDERS, type SortOrder } from '../types/record';

const KEY = 'my-archive:library:v1';

export const WALL_LAYOUTS = ['grid', 'large', 'list'] as const;
export type WallLayout = typeof WALL_LAYOUTS[number];

export interface LibraryPrefs {
  /** 진열장의 정렬과 모양. */
  sort: SortOrder;
  layout: WallLayout;
  /** 큰 포스터의 양옆을 기울이지 않고 반듯이 보여 준다. */
  isHeroFlat: boolean;
  /** 앱을 열 때 큰 포스터에 놓을 주제. null이면 알아서 바꾼다. */
  heroTheme: HeroTheme | null;
  /** 지난번에 보여 준 주제와 가운데 작품. 잇달아 같은 것이 나오지 않게 한다. */
  lastHeroTheme: HeroTheme | null;
  lastHeroWork: string;
  /** 홈의 칸 순서. 정한 적이 없으면 null. */
  homeOrder: HomeOrder | null;
  /** 마지막에 꽂은 카테고리. 새 기록은 여기서 시작한다. */
  lastCategory: CategoryId;
}

export function readPrefs(): LibraryPrefs {
  let saved: Partial<Record<keyof LibraryPrefs | 'isLarge', unknown>> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    // 읽지 못하면 기본값을 쓴다.
  }
  const text = (value: unknown): string => (typeof value === 'string' ? value : '');
  return {
    sort: SORT_ORDERS.find((order) => order === saved?.sort) ?? 'recent',
    // isLarge는 모양이 두 가지이던 때의 값이다.
    layout: WALL_LAYOUTS.find((layout) => layout === saved?.layout) ?? (saved?.isLarge === true ? 'large' : 'grid'),
    isHeroFlat: saved?.isHeroFlat === true,
    heroTheme: isHeroTheme(saved?.heroTheme) ? saved.heroTheme : null,
    lastHeroTheme: isHeroTheme(saved?.lastHeroTheme) ? saved.lastHeroTheme : null,
    lastHeroWork: text(saved?.lastHeroWork),
    homeOrder: parseHomeOrder(saved?.homeOrder),
    lastCategory: text(saved?.lastCategory),
  };
}

/** 바꾼 값만 넘기면 나머지는 저장된 값을 지킨다. */
export function savePrefs(change: Partial<LibraryPrefs>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readPrefs(), ...change }));
  } catch {
    // 저장하지 못해도 지금 화면에는 적용된다.
  }
}

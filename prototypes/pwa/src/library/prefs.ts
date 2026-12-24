/** 서재의 보기 설정. 기록과 따로 저장한다. */
import type { SortOrder } from '../types/record';

const KEY = 'my-archive:library:v1';

export interface LibraryPrefs {
  /** 진열장의 정렬과 크기. */
  sort: SortOrder;
  isLarge: boolean;
  /** 큰 포스터의 양옆을 기울이지 않고 반듯이 보여 준다. */
  isHeroFlat: boolean;
}

export function readPrefs(): LibraryPrefs {
  let saved: Partial<LibraryPrefs> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<LibraryPrefs> | null;
  } catch {
    // 읽지 못하면 기본값을 쓴다.
  }
  return {
    sort: saved?.sort === 'rating' ? 'rating' : 'recent',
    isLarge: saved?.isLarge === true,
    isHeroFlat: saved?.isHeroFlat === true,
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

/** 진열장의 보기 설정. 기록과 따로 저장한다. */
import type { SortOrder } from '../../types/record';

const KEY = 'my-archive:library:v1';

export interface WallPrefs {
  sort: SortOrder;
  isLarge: boolean;
}

export function readPrefs(): WallPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<WallPrefs> | null;
    return { sort: saved?.sort === 'rating' ? 'rating' : 'recent', isLarge: saved?.isLarge === true };
  } catch {
    return { sort: 'recent', isLarge: false };
  }
}

export function savePrefs(prefs: WallPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // 저장하지 못해도 지금 화면에는 적용된다.
  }
}

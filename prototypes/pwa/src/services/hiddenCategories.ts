/** 쓰지 않아 숨긴 카테고리. 기록은 지우지 않고 화면에서만 감춘다. 이 기기에만 저장하고 동기화하거나 기록 파일에 넣지 않는다. */
import type { CategoryId } from '../types/record';

const STORAGE_KEY = 'my-archive:hidden-categories:v1';

/** 처음 열 때 고른 적이 없고 숨긴 것도 없으면 null. */
export function readHiddenCategories(): CategoryId[] | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : null;
  } catch {
    return null;
  }
}

/** 저장하지 못하면 false. */
export function writeHiddenCategories(ids: readonly CategoryId[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

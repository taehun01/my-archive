/** 비교용 버전 네 개의 이름과 시작점, 고른 버전의 저장. */
import type { VariantPicker } from '../../shared/variants';

const VERSION_KEY = 'my-archive:ui-version';

interface VersionEntry {
  id: string;
  label: string;
  /** 버전 안에서 고르는 모습이 있으면 variants로 내보낸다. */
  load(): Promise<{ variants?: VariantPicker }>;
}

export const versions = [
  { id: 'current', label: '현재', load: () => import('../current/main') },
  { id: 'library', label: '서재', load: () => import('../library/main') },
  { id: 'timeline', label: '타임라인', load: () => import('../timeline/main') },
  { id: 'quick', label: '빠른 기록', load: () => import('../quick/main') },
] as const satisfies readonly VersionEntry[];

export type Version = VersionEntry & { id: typeof versions[number]['id'] };

export function getVersion(): Version {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(VERSION_KEY);
  } catch {
    // 저장소를 쓸 수 없으면 현재 버전을 연다.
  }
  return versions.find(({ id }) => id === saved) ?? versions[0];
}

/** 버전마다 스타일이 달라서 다시 불러와 섞이지 않게 한다. 저장하지 못하면 false를 돌려준다. */
export function changeVersion(id: Version['id']): boolean {
  try {
    localStorage.setItem(VERSION_KEY, id);
  } catch {
    return false;
  }
  location.reload();
  return true;
}

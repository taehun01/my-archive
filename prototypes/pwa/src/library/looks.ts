/** 서재의 스타일 목록과 고른 스타일의 저장. 그라데이션은 기본 스타일이고, 잔광의 모습은 styles/looks/aura.css에 있다. */
import { setPageColor } from '../shared/dom';

const KEY = 'my-archive:library:look';

interface Look {
  /** 저장하는 값이라 바꾸지 않는다. */
  id: string;
  label: string;
  /** 상태 막대와 이어지는 첫 바탕색. index.html, 스타일의 --bg와 같게 둔다. 그라데이션은 backdrop.ts가 작품 색으로 바꾼다. */
  color: string;
}

export const looks: readonly Look[] = [
  { id: 'gradient', label: '그라데이션', color: '#141416' },
  { id: 'aura', label: '잔광', color: '#0a0a0c' },
];

/** 저장한 스타일이 없거나 지워졌으면 첫 번째를 쓴다. */
export function getSavedLook(): Look {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // 저장소를 쓸 수 없으면 첫 번째를 쓴다.
  }
  return looks.find(({ id }) => id === saved) ?? looks[0];
}

export function applySavedLook(): void {
  applyLook(getSavedLook());
}

export function selectLook(look: Look): void {
  applyLook(look);
  try {
    localStorage.setItem(KEY, look.id);
  } catch {
    // 저장하지 못해도 지금 화면에는 적용된다.
  }
}

function applyLook({ id, color }: Look): void {
  document.documentElement.dataset.look = id;
  setPageColor(color);
  // 잔광은 앱 글꼴만 쓴다. 글꼴을 받지 못하면 기본 명조로 보여 준다.
  if (id !== 'aura') {
    import('@fontsource-variable/hahmlet').catch(() => {});
  }
}

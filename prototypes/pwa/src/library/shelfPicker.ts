/** 선반 모양을 비교하는 동안 홈에 두는 고르기 버튼. 하나로 정하면 이 파일을 지우고, 고른 모양을 styles/home.css에 합친다. */
import { h } from '../shared/dom';

const KEY = 'my-archive:library:shelf';

/** id는 styles/shelves.css의 data-shelf 값과 같다. */
const shelves = [
  ['ledge', '입체'], ['glass', '유리'], ['niche', '벽 홈'], ['light', '조명'], ['floor', '바닥'], ['line', '가는 선'], ['plank', '이전'],
] as const;

type ShelfId = typeof shelves[number][0];

function readShelf(): ShelfId {
  try {
    const saved = localStorage.getItem(KEY);
    return shelves.find(([id]) => id === saved)?.[0] ?? 'ledge';
  } catch {
    return 'ledge';
  }
}

export function createShelfPicker(): HTMLElement {
  const buttons = shelves.map(([id, label]) => h('button', {
    'data-id': id,
    onclick: () => {
      show(id);
      try {
        localStorage.setItem(KEY, id);
      } catch {
        // 저장하지 못해도 지금 화면에는 적용된다.
      }
    },
  }, label));
  const show = (id: ShelfId): void => {
    document.documentElement.dataset.shelf = id;
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.id === id));
    }
  };
  show(readShelf());
  return h('div', { class: 'lib-shelf-picker', role: 'group', 'aria-label': '선반 모양' }, ...buttons);
}

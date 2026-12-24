/** 선반 재질을 비교하는 동안 홈에 두는 고르기 버튼. 하나로 정하면 이 파일을 지우고, 고른 재질을 styles/tokens.css에 합친다. */
import { h } from '../shared/dom';

const KEY = 'my-archive:library:shelf-material';

/** id는 styles/shelfMaterials.css의 data-shelf 값과 같다. */
const shelves = [
  ['matte', '지금'], ['wood', '흑목'], ['marble', '대리석'], ['concrete', '콘크리트'],
  ['metal', '금속'], ['gloss', '유광'], ['glass', '유리'], ['leather', '가죽'],
] as const;

type ShelfId = typeof shelves[number][0];

function readShelf(): ShelfId {
  try {
    const saved = localStorage.getItem(KEY);
    return shelves.find(([id]) => id === saved)?.[0] ?? 'matte';
  } catch {
    return 'matte';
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
  return h('div', { class: 'lib-shelf-picker', role: 'group', 'aria-label': '선반 재질' }, ...buttons);
}

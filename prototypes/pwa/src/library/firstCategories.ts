/** 앱을 처음 열었을 때 보여 줄 카테고리를 고른다. 고르지 않은 것은 숨겨 두고, 설정에서 다시 보이게 할 수 있다. */
import type { Archive } from '../shared/archive';
import { h } from '../shared/dom';
import { categoryIcon, icon } from '../shared/icons';
import { getIconColor } from '../services/iconColors';

export function createFirstCategories(archive: Archive, onDone: () => void): HTMLElement {
  const chosen = new Set<string>();
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true }, '저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
  const startBtn = h('button', {
    class: 'btn btn-primary', disabled: true,
    onclick: () => {
      if (archive.hideCategories(archive.categories.items.map(({ id }) => id).filter((id) => !chosen.has(id)))) {
        onDone();
      } else {
        error.hidden = false;
      }
    },
  }, '시작하기');
  const tiles = archive.categories.items.map((category) => {
    const tile = h('button', {
      class: 'lib-first-tile', 'aria-pressed': false,
      onclick: () => {
        if (!chosen.delete(category.id)) {
          chosen.add(category.id);
        }
        tile.setAttribute('aria-pressed', String(chosen.has(category.id)));
        startBtn.disabled = chosen.size === 0;
      },
    }, categoryIcon(category.icon), h('span', { class: 'lib-first-check' }, icon('check')), h('span', {}, category.label));
    tile.style.setProperty('--cat', getIconColor(category.icon, category.color).color);
    return tile;
  });
  return h('main', { class: 'lib-first' },
    h('h1', {}, '무엇을 기록하고 싶으세요?'),
    h('p', {}, '하나 이상 골라 주세요. 고른 것만 서재에 보이고, 나중에 설정에서 바꿀 수 있어요.'),
    h('div', { class: 'lib-first-tiles' }, ...tiles), h('div', { class: 'lib-first-foot' }, error, startBtn));
}

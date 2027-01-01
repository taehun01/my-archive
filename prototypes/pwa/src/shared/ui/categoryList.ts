/** 설정의 카테고리와 순서: 끌어서 홈의 순서를 바꾸고, 쓰지 않는 카테고리를 숨기고, 눌러서 편집한다. */
import Sortable from 'sortablejs';
import { getHomeSections, type HomeExtra, type HomeOrder, type HomeSection, toHomeOrder } from '../../services/homeOrder';
import { getIconColor } from '../../services/iconColors';
import type { Category } from '../../types/record';
import type { Archive } from '../archive';
import { h, reducedMotion } from '../dom';
import { categoryIcon, icon, type IconName } from '../icons';
import { pickWorks } from '../works';

/** 선반이 아닌 칸의 자리는 기록과 따로 이 기기에 저장한다. */
export interface HomeOrderSetting {
  read(): HomeOrder | null;
  save(order: HomeOrder | null): void;
}

const extras: Record<HomeExtra, readonly [string, IconName]> = {
  watching: ['보는 중', 'watching'], wishes: ['보고 싶은 작품', 'bookmark'], recap: ['리캡', 'recap'],
};

export function createCategoryList(archive: Archive, order: HomeOrderSetting, onEdit: (category?: Category) => void): HTMLElement {
  const { categories } = archive;
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const showError = (message: string | undefined): void => {
    error.hidden = !message;
    error.textContent = message ?? '';
  };
  const list = h('ul', { class: 'category-rows' });
  const resetBtn = h('button', {
    class: 'text-btn',
    onclick: () => {
      order.save(null);
      archive.notify();
      render();
    },
  }, '처음 순서로');

  const move = (from: number, to: number): void => {
    const next = getHomeSections(categories.items, order.read());
    next.splice(to, 0, ...next.splice(from, 1));
    const message = categories.reorder(next.filter((section) => typeof section !== 'string'));
    showError(message);
    if (!message) {
      order.save(toHomeOrder(next));
      archive.notify();
    }
    render();
  };
  const createGrip = (label: string, index: number, length: number): HTMLElement => h('button', {
    class: 'category-grip', 'aria-label': `${label} 순서 바꾸기. 위아래 화살표 키로 옮길 수 있어요.`,
    onkeydown: (event: KeyboardEvent) => {
      const to = index + (event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0);
      if (to !== index && to >= 0 && to < length) {
        event.preventDefault();
        move(index, to);
        list.children[to].querySelector<HTMLElement>('.category-grip')?.focus();
      }
    },
  }, icon('grip'));
  const createRow = (section: HomeSection, index: number, { length }: readonly HomeSection[]): HTMLElement => {
    if (typeof section === 'string') {
      const [label, name] = extras[section];
      return h('li', {}, !categories.isBroken && createGrip(label, index, length),
        h('span', { class: 'category-edit is-fixed' }, h('span', { class: 'category-badge' }, icon(name)), h('span', { class: 'category-label' }, label)));
    }
    const count = pickWorks(archive.allRecords.filter(({ categoryId }) => categoryId === section.id)).length;
    const isShown = !archive.isHidden(section.id);
    const row = h('li', { 'data-id': section.id, class: isShown ? '' : 'is-hidden' }, !categories.isBroken && createGrip(section.label, index, length),
      h('button', { class: 'category-edit', disabled: categories.isBroken, 'aria-label': `${section.label} 편집`, onclick: () => onEdit(section) },
        h('span', { class: 'category-badge' }, categoryIcon(section.icon)),
        h('span', { class: 'category-label' }, section.label),
        h('span', { class: 'category-count' }, String(count)),
        icon('right')),
      h('input', {
        type: 'checkbox', class: 'switch', role: 'switch', checked: isShown, 'aria-label': `${section.label} 보이기`,
        // 기록을 꽂을 칸이 하나는 있어야 한다.
        disabled: isShown && archive.shownCategories.length === 1,
        onchange: (event: Event) => {
          showError(archive.setShown(section.id, (event.target as HTMLInputElement).checked) ? undefined : '바꾸지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
          render();
          list.querySelector<HTMLElement>(`[data-id="${CSS.escape(section.id)}"] .switch`)?.focus();
        },
      }));
    row.style.setProperty('--cat', getIconColor(section.icon, section.color).color);
    return row;
  };
  const render = (): void => {
    list.replaceChildren(...getHomeSections(categories.items, order.read()).map(createRow));
    resetBtn.hidden = order.read() === null;
  };
  render();
  if (categories.isBroken) {
    showError('카테고리를 불러오지 못해 기본 목록만 보여 드려요.');
  } else {
    new Sortable(list, {
      handle: '.category-grip',
      forceFallback: true,
      animation: reducedMotion.matches ? 0 : 160,
      onEnd: ({ oldIndex, newIndex }) => {
        if (oldIndex !== undefined && newIndex !== undefined && oldIndex !== newIndex) {
          move(oldIndex, newIndex);
        }
      },
    });
  }
  return h('section', { class: 'settings-categories' },
    h('div', { class: 'settings-head' }, h('h3', { class: 'settings-title' }, '카테고리와 순서'), resetBtn), list, error,
    h('p', { class: 'hint' }, '끌어서 옮기면 홈에 놓이는 순서가 바뀌어요. 스위치를 끄면 그 카테고리를 이 기기의 홈, 찾기, 리캡, 작품 꽂기에서 숨겨요. 기록은 지워지지 않아요.'),
    h('button', { class: 'btn btn-quiet', disabled: categories.isBroken, onclick: () => onEdit() }, icon('plus'), '카테고리 추가'));
}

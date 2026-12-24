/** lucide 아이콘을 넣는다: 카테고리 아이콘과 index.html의 data-ui-icon 자리. */
import {
  Check, ChevronLeft, ChevronRight, createElement, Ellipsis, Pencil, Plus, Settings, Star, Trash2, X,
  type IconNode,
} from 'lucide';
import { categoryIconNodes } from '../../../shared/categoryIcons';

const uiIcons = {
  back: ChevronLeft, forward: ChevronRight, close: X, check: Check, plus: Plus, more: Ellipsis,
  edit: Pencil, trash: Trash2, settings: Settings,
} satisfies Record<string, IconNode>;

export function addCategoryIcon(container: Element, emoji: string): void {
  container.setAttribute('data-icon', emoji);
  container.append(createElement(categoryIconNodes[emoji] ?? Star, { 'aria-hidden': 'true' }));
}

/** 아이콘 선이 빛나는 색을 넣는다. */
export function setIconColor(element: HTMLElement, { colors }: { colors: readonly string[] }): void {
  element.style.setProperty('--neon', colors[0]);
}

export function createUiIcon(name: keyof typeof uiIcons): SVGElement {
  return createElement(uiIcons[name], { 'aria-hidden': 'true', class: 'ui-icon' });
}

export function initUiIcons(): void {
  for (const slot of document.querySelectorAll<HTMLElement>('[data-ui-icon]')) {
    slot.replaceWith(createUiIcon(slot.dataset.uiIcon as keyof typeof uiIcons));
  }
}

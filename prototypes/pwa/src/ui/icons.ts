/** lucide 아이콘을 넣는다: 카테고리 아이콘과 index.html의 data-ui-icon 자리. */
import {
  BookOpen, Camera, Check, ChevronLeft, ChevronRight, Clapperboard, createElement, Ellipsis, Gamepad2,
  Music, Palette, Pencil, Plane, Plus, RadioTower, Settings, Star, Theater, Trash2, Trophy, Tv, X,
  type IconNode,
} from 'lucide';

const categoryIcons: Record<string, IconNode> = {
  '🎬': Clapperboard, '📺': Tv, '🎨': Palette, '📚': BookOpen, '🎮': Gamepad2,
  '📡': RadioTower, '🎵': Music, '🎭': Theater, '🏆': Trophy, '📷': Camera,
  '✈️': Plane, '⭐': Star,
};

const uiIcons = {
  back: ChevronLeft, forward: ChevronRight, close: X, check: Check, plus: Plus, more: Ellipsis,
  edit: Pencil, trash: Trash2, settings: Settings,
} satisfies Record<string, IconNode>;

export function addCategoryIcon(container: Element, emoji: string): void {
  container.setAttribute('data-icon', emoji);
  container.append(createElement(categoryIcons[emoji] ?? Star, { 'aria-hidden': 'true' }));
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

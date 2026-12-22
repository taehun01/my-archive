import {
  BookOpen, Camera, Clapperboard, createElement, Gamepad2,
  Music, Orbit, Palette, Plane, RadioTower, Star, Theater, Trophy, Tv, type IconNode,
} from 'lucide';

const icons: Record<string, IconNode> = {
  '🎬': Clapperboard, '📺': Tv, '🎨': Palette, '📚': BookOpen, '🎮': Gamepad2,
  '📡': RadioTower, '🎵': Music, '🎭': Theater, '🏆': Trophy, '📷': Camera,
  '✈️': Plane, '⭐': Star,
};

export function addCategoryIcon(container: Element, emoji: string): void {
  const original = document.createElement('span');
  original.className = 'original-icon';
  original.textContent = emoji;
  container.setAttribute('data-icon', emoji);
  container.append(original, createElement(icons[emoji] ?? Star, { 'aria-hidden': 'true' }));
}

export function initThemes(): void {
  document.querySelector('.archive-brand')?.prepend(createElement(Orbit, { width: 17, height: 17, 'aria-hidden': 'true' }));
  document.documentElement.dataset.theme = 'glass';
  const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeMeta && background) {
    themeMeta.content = background;
  }
}

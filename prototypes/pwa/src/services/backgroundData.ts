/** 배경 그라데이션 데이터: 추천 조합, 카테고리 아이콘 색, 직접 만든 조합과 홈 배경의 저장. */
import type { Category } from '../types/record';
import { createRecordId } from './id';

export type ColorPair = readonly [string, string];

export interface Palette {
  readonly id: string;
  readonly name: string;
  /** #rrggbb */
  readonly colors: ColorPair;
}

export const presetPalettes: readonly Palette[] = [
  { id: 'deep-sea', name: '깊은 바다', colors: ['#1fa8d6', '#2a4fe0'] },
  { id: 'dawn-mist', name: '새벽 안개', colors: ['#6f8ff0', '#e07ab8'] },
  { id: 'sunset-sea', name: '노을 바다', colors: ['#ff7a4d', '#5a4ad0'] },
  { id: 'forest', name: '숲속 오후', colors: ['#3fae7a', '#b8c24a'] },
  { id: 'lilac-night', name: '라일락 밤', colors: ['#9a6cf0', '#e06ad0'] },
  { id: 'peach-cream', name: '복숭아 크림', colors: ['#ff9a76', '#f0608a'] },
  { id: 'aurora', name: '오로라', colors: ['#2fd6a4', '#7a5af5'] },
  { id: 'vintage-film', name: '빈티지 필름', colors: ['#d98a45', '#3f8f86'] },
];
const DEFAULT_HOME = presetPalettes[0];

/** 첫 색은 빛나는 아이콘 선에 쓰고, 두 색으로 그 카테고리의 기본 배경을 만든다. id는 저장된 카테고리에 쓰이므로 바꾸지 않는다. */
export const iconColors: readonly Palette[] = [
  { id: 'rose', name: '네온 로즈', colors: ['#ff6b81', '#7a3ad0'] },
  { id: 'terracotta', name: '네온 코랄', colors: ['#ff8552', '#c8325a'] },
  { id: 'apricot', name: '네온 앰버', colors: ['#ffb454', '#d0487a'] },
  { id: 'amber', name: '네온 레몬', colors: ['#ffe066', '#d9603a'] },
  { id: 'olive', name: '네온 라임', colors: ['#b9f05a', '#1f9a80'] },
  { id: 'sage', name: '네온 민트', colors: ['#4be3a3', '#2f78d0'] },
  { id: 'teal', name: '네온 시안', colors: ['#45e6e6', '#4f5fe0'] },
  { id: 'mist', name: '네온 스카이', colors: ['#5cc4ff', '#6a4ae0'] },
  { id: 'lavender', name: '네온 바이올렛', colors: ['#b193ff', '#c84ab0'] },
  { id: 'plum', name: '네온 핑크', colors: ['#ff7ed1', '#6a3fd6'] },
];

const defaultIconColors: Record<string, string> = {
  '🎬': 'rose', '📺': 'lavender', '🎨': 'apricot', '📚': 'sage', '🎮': 'mist', '📡': 'plum',
  '🎵': 'teal', '🎭': 'terracotta', '🏆': 'amber', '📷': 'olive', '✈️': 'teal', '⭐': 'amber',
};

export function getIconColor(icon: string, colorId?: string): Palette {
  const find = (id: string | undefined): Palette | undefined => iconColors.find((color) => color.id === id);
  return find(colorId) ?? find(defaultIconColors[icon]) ?? iconColors[0];
}

const BACKGROUNDS_KEY = 'my-archive:backgrounds:v1';

interface SavedBackgrounds {
  home?: string;
  custom: Palette[];
}

function isPalette(value: unknown): value is Palette {
  const { id, name, colors } = (value ?? {}) as Partial<Palette>;
  return typeof id === 'string' && typeof name === 'string' && Array.isArray(colors)
    && colors.length >= 2
    && colors.every((color) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color));
}

/** 색을 4개까지 고를 수 있던 때 저장한 조합은 앞의 두 색만 쓴다. */
function keepTwoColors({ id, name, colors: [first, second] }: Palette): Palette {
  return { id, name, colors: [first, second] };
}

/** 다른 창에서 바꾼 내용을 덮어쓰지 않도록 쓸 때마다 다시 읽는다. 읽지 못하면 기본 배경을 쓴다. */
function readSaved(): SavedBackgrounds {
  try {
    const saved = JSON.parse(localStorage.getItem(BACKGROUNDS_KEY) ?? '{}') as Partial<SavedBackgrounds> | null;
    return {
      home: typeof saved?.home === 'string' ? saved.home : undefined,
      custom: Array.isArray(saved?.custom) ? saved.custom.filter(isPalette).map(keepTwoColors) : [],
    };
  } catch {
    return { custom: [] };
  }
}

/** 저장하지 못하면 false를 돌려준다. */
function writeSaved(saved: SavedBackgrounds): boolean {
  try {
    localStorage.setItem(BACKGROUNDS_KEY, JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}

export function getCustomPalettes(): readonly Palette[] {
  return readSaved().custom;
}

export function findPalette(id: string | undefined): Palette | undefined {
  return [...presetPalettes, ...getCustomPalettes()].find((palette) => palette.id === id);
}

/** 고른 조합이 삭제됐으면 기본 조합을 돌려준다. */
export function getHomePalette(): Palette {
  return findPalette(readSaved().home) ?? DEFAULT_HOME;
}

export function saveHomePalette(id: string): boolean {
  return writeSaved({ ...readSaved(), home: id });
}

/** 직접 고른 조합이 없거나 삭제됐으면 아이콘 색을 따른다. */
export function getCategoryColors({ icon, color, background }: Pick<Category, 'icon' | 'color' | 'background'>): ColorPair {
  return (findPalette(background) ?? getIconColor(icon, color)).colors;
}

/** id가 있으면 고치고 없으면 새로 만든다. 저장하지 못하면 null을 돌려준다. */
export function saveCustomPalette(colors: ColorPair, id?: string): Palette | null {
  const saved = readSaved();
  const existing = saved.custom.find((palette) => palette.id === id);
  const usedNumbers = saved.custom.map(({ name }) => Number(/\d+$/.exec(name)?.[0] ?? 0));
  const palette: Palette = {
    id: existing?.id ?? 'custom-' + createRecordId(),
    name: existing?.name ?? `내 조합 ${Math.max(0, ...usedNumbers) + 1}`,
    colors,
  };
  const custom = existing
    ? saved.custom.map((item) => (item.id === palette.id ? palette : item))
    : [...saved.custom, palette];
  return writeSaved({ ...saved, custom }) ? palette : null;
}

export function removeCustomPalette(id: string): boolean {
  const saved = readSaved();
  return writeSaved({ ...saved, custom: saved.custom.filter((palette) => palette.id !== id) });
}

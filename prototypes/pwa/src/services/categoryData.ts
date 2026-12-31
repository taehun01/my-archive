import type { Category } from '../types/record';

export const defaultCategories: Category[] = [
  { id: 'movie', label: '영화', icon: '🎬' },
  { id: 'drama', label: '드라마', icon: '📺' },
  { id: 'animation', label: '애니메이션', icon: '🎨' },
  { id: 'book', label: '책', icon: '📚' },
  { id: 'game', label: '게임', icon: '🎮' },
  { id: 'program', label: 'TV 프로그램', icon: '📡' },
  { id: 'performance', label: '공연', icon: '🎭' },
  { id: 'concert', label: '콘서트', icon: '🎵' },
];
export const categoryIcons = [...defaultCategories.map(item => item.icon), '🏆', '📷', '✈️', '⭐'];
export const CATEGORIES_KEY = 'my-archive:categories:v1';

/** 카테고리 ID → 작품 검색 API 경로. 여기에 없는 카테고리는 제목을 직접 입력한다. */
export const catalogs = new Map([
  ['movie', 'movies'],
  ['drama', 'tv'],
  ['animation', 'animation'],
  ['program', 'tv'],
  ['book', 'books'],
  ['game', 'games'],
  ['performance', 'performances'],
  ['concert', 'concerts'],
]);

/** 본 날짜가 있어야 찾을 수 있는 카테고리. */
export const isDatedCategory = (id: string): boolean => id === 'performance' || id === 'concert';

/** 저장된 목록을 해석한다. 저장한 뒤에 생긴 기본 카테고리는 끝에 붙인다. 형식이 잘못되면 예외를 던진다. */
export function readCategories(raw: string | null): Category[] {
  if (raw === null) return defaultCategories;
  const items: unknown = JSON.parse(raw);
  if (!Array.isArray(items) || !items.every(item => item && typeof item.id === 'string'
    && (defaultCategories.some(d => d.id === item.id) || item.id.startsWith('custom-'))
    && typeof item.label === 'string' && item.label.trim() && categoryIcons.includes(item.icon)
    && ['string', 'undefined'].includes(typeof item.color) && ['string', 'undefined'].includes(typeof item.background))
    || new Set(items.map(item => item.id)).size !== items.length) {
    throw new Error('Invalid category data');
  }
  return [...items, ...defaultCategories.filter(d => !items.some(item => item.id === d.id))];
}

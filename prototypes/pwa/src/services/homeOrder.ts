/** 홈에서 큰 포스터 아래에 놓는 칸의 순서. 선반끼리의 순서는 카테고리 목록을 따르고, 나머지 칸이 선반 몇 개 뒤에 오는지를 이 기기에 저장한다. */
import type { Category } from '../types/record';

/** 보는 중인 작품, 보고 싶은 작품, 리캡. */
export const HOME_EXTRAS = ['watching', 'wishes', 'recap'] as const;
export type HomeExtra = typeof HOME_EXTRAS[number];
export type HomeSection = HomeExtra | Category;
/** 저장하는 모습. 선반은 어느 카테고리든 'shelf'다. */
export type HomeOrder = readonly (HomeExtra | 'shelf')[];

const isExtra = (value: unknown): value is HomeExtra => HOME_EXTRAS.some((extra) => extra === value);

/** 잘못된 값은 버린다. 정한 적이 없으면 null. */
export function parseHomeOrder(value: unknown): HomeOrder | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const order = value.filter((item, index): item is HomeExtra | 'shelf' => item === 'shelf' || (isExtra(item) && value.indexOf(item) === index));
  return HOME_EXTRAS.every((extra) => order.includes(extra)) ? order : null;
}

/** 정한 적이 없으면 보는 중, 선반, 보고 싶은 작품, 리캡의 차례다. 순서를 정한 뒤에 생긴 카테고리는 마지막 선반 뒤에 온다. */
export function getHomeSections(categories: readonly Category[], order: HomeOrder | null): HomeSection[] {
  const rest = [...categories];
  const places = order ?? ['watching', 'shelf', 'wishes', 'recap'];
  const lastShelf = places.lastIndexOf('shelf');
  return places.flatMap((place, index): HomeSection[] => (
    place !== 'shelf' ? [place] : rest.splice(0, index === lastShelf ? rest.length : 1)));
}

export function toHomeOrder(sections: readonly HomeSection[]): HomeOrder {
  return sections.map((section) => (typeof section === 'string' ? section : 'shelf'));
}

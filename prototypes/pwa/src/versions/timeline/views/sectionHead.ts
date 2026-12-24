/** 새 보기들이 함께 쓰는 달 제목 한 줄. 넘기는 동안 거르기 줄 바로 아래에 붙어 있다. */
import { h } from '../../../shared/dom';
import type { Section } from '../sections';

export function createSectionHead({ label, records }: Section): HTMLElement {
  return h('header', { class: 'tl-head' }, h('h2', {}, label), h('span', {}, `${records.length}개`));
}

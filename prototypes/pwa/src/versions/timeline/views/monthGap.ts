/** 기록이 없는 달을 알리는 줄. 흐름과 달력 보기가 함께 쓴다. */
import { h } from '../../../shared/dom';

/** 사이에 비어 있는 달을 한 줄로 알려 준다. */
export function createMonthGap(newer: string, older: string): HTMLElement | null {
  const toNumber = (key: string): number => Number(key.slice(0, 4)) * 12 + Number(key.slice(5)) - 1;
  const toLabel = (value: number, base?: number): string => {
    const year = Math.floor(value / 12);
    return `${base !== undefined && Math.floor(base / 12) === year ? '' : `${year}년 `}${(value % 12) + 1}월`;
  };
  const from = toNumber(older) + 1;
  const to = toNumber(newer) - 1;
  if (from > to) {
    return null;
  }
  return h('p', { class: 'tl-month-gap' },
    from === to ? `${toLabel(from)}에는 기록이 없어요` : `${toLabel(from)}부터 ${toLabel(to, from)}까지 기록이 없어요`);
}

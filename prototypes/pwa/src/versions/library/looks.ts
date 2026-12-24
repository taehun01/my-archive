/** 서재의 스타일 목록. 화면 구성은 같고 벽, 선반, 액자, 글꼴이 다르다. 모습은 styles/looks/에 있다. */
import { setPageColor } from '../../shared/dom';
import { type Variant, VariantChoice } from '../../shared/variants';

interface Look extends Variant {
  /** 상태 막대와 이어지는 바탕색. index.html의 첫 바탕색, 스타일의 --bg와 같게 둔다. */
  color: string;
  scheme: 'light' | 'dark';
  loadFont(): Promise<unknown>;
}

const loadNothing = async (): Promise<void> => {};

export const looks = new VariantChoice<Look>('my-archive:library:look', '서재 스타일', [
  { id: 'green', label: '녹색', color: '#15201c', scheme: 'dark', loadFont: () => import('@fontsource-variable/hahmlet') },
  { id: 'theater', label: '극장', color: '#2b070c', scheme: 'dark', loadFont: () => import('@fontsource/black-han-sans') },
  { id: 'gallery', label: '전시실', color: '#e9ebee', scheme: 'light', loadFont: loadNothing },
  { id: 'video', label: '비디오', color: '#1533c4', scheme: 'dark', loadFont: () => import('@fontsource/do-hyeon') },
  { id: 'sunny', label: '햇살', color: '#d5e4ea', scheme: 'light', loadFont: () => import('@fontsource/gowun-dodum') },
  { id: 'glass', label: '유리', color: '#000000', scheme: 'dark', loadFont: loadNothing },
]);

export function applyLook({ id, color, scheme, loadFont }: Look): void {
  document.documentElement.dataset.look = id;
  setPageColor(color, scheme);
  // 글꼴을 받지 못하면 기본 글꼴로 보여 준다.
  loadFont().catch(() => {});
}

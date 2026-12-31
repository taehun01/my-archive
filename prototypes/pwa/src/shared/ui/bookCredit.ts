/** 책 정보의 출처. 예스24는 책 정보를 보여 주는 화면에 출처와 상품 링크를 두게 한다. */
import '../styles/bookCredit.css';
import { h } from '../dom';

const SOURCE = '도서 정보 제공: 예스24';

/** 상품번호가 있으면 그 책의 상품 페이지로 잇는다. */
export function createBookCredit(yes24Id?: number): HTMLElement {
  return h('p', { class: 'book-credit' }, yes24Id === undefined ? SOURCE
    : h('a', { href: `https://www.yes24.com/product/goods/${yes24Id}`, target: '_blank', rel: 'noopener noreferrer' }, `${SOURCE} ↗`));
}

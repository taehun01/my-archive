/** 공연 정보의 출처. */
import '../styles/bookCredit.css';
import { h } from '../dom';

const SOURCE = '공연 정보 제공: 공연예술통합전산망(KOPIS)';

/** 공연 ID가 있으면 그 공연의 페이지로 잇는다. */
export function createPerformanceCredit(id?: string): HTMLElement {
  return h('p', { class: 'book-credit' }, id === undefined ? SOURCE
    : h('a', {
      href: `https://kopis.or.kr/por/db/pblprfr/pblprfrView.do?menuId=MNU_00020&mt20Id=${encodeURIComponent(id)}`,
      target: '_blank', rel: 'noopener noreferrer',
    }, `${SOURCE} ↗`));
}

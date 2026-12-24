/** 홈 오른쪽 위 ··· 메뉴를 버튼에서 커지게 여닫는다. 각 항목의 동작은 categories.ts와 settingsSheet.ts가 맡는다. */
import { requireElement } from './dom';
import { growFrom } from './modal';

export function initHomeMenu(): void {
  const button = requireElement('home-menu-btn');
  const menu = requireElement('home-menu');

  button.addEventListener('click', () => {
    const { top, right } = button.getBoundingClientRect();
    menu.style.top = `${top}px`;
    menu.style.right = `${document.documentElement.clientWidth - right}px`;
    menu.showPopover();
    growFrom(menu, button);
    button.style.visibility = 'hidden';
  });
  menu.addEventListener('beforetoggle', (event) => {
    if (event.newState === 'closed') {
      button.style.visibility = '';
    }
  });
  menu.addEventListener('toggle', (event) => {
    button.setAttribute('aria-expanded', String(event.newState === 'open'));
  });
  // 항목이 시트를 열기 전에 메뉴를 먼저 닫는다.
  menu.addEventListener('click', (event) => {
    if ((event.target as Element).closest('button')) {
      menu.hidePopover();
    }
  }, true);
}

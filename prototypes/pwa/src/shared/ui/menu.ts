/** 누른 자리에 뜨는 메뉴. 포스터를 길게 누르거나 오른쪽 버튼으로 눌러 연다. */
import '../styles/menu.css';
import { h } from '../dom';
import { icon, type IconName } from '../icons';

export interface MenuItem {
  readonly label: string;
  readonly icon?: IconName;
  readonly isDanger?: boolean;
  /** 여럿 중 하나를 고르는 메뉴에서 지금 고른 것인지. */
  readonly isChecked?: boolean;
  run(): void;
}

const HOLD = 450;
const MOVE_LIMIT = 10;

let current: { menu: HTMLElement; listeners: AbortController } | undefined;

function close(): void {
  current?.listeners.abort();
  current?.menu.remove();
  current = undefined;
}

export function openMenu(items: readonly MenuItem[], x: number, y: number, label: string, returnTo?: HTMLElement): void {
  close();
  const buttons = items.map((item) => h('button', {
    class: 'menu-item' + (item.isDanger ? ' is-danger' : ''), role: item.isChecked === undefined ? 'menuitem' : 'menuitemradio', 'aria-checked': item.isChecked,
    onclick: () => {
      close();
      item.run();
    },
  }, item.icon && icon(item.icon), h('span', { class: 'menu-label' }, item.label), item.isChecked && icon('check')));
  const menu = h('div', { class: 'menu', role: 'menu', 'aria-label': label, popover: 'manual' }, ...buttons);
  // 길게 눌러 열면 손을 떼는 순간 popover가 스스로 닫히므로, 바깥을 누를 때 직접 닫는다.
  const listeners = new AbortController();
  const { signal } = listeners;
  window.addEventListener('pointerdown', (event) => {
    if (!menu.contains(event.target as Node)) {
      close();
    }
  }, { signal, capture: true });
  window.addEventListener('scroll', close, { signal, passive: true });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      close();
      returnTo?.focus({ preventScroll: true });
    }
  }, { signal, capture: true });
  menu.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step !== 0) {
      event.preventDefault();
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(at + step + buttons.length) % buttons.length].focus();
    }
  });
  // 열려 있는 시트 안에서 열면 시트 안에 두어야 누를 수 있다.
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(menu);
  menu.showPopover();
  current = { menu, listeners };
  const { width, height } = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
  (buttons.find((_, index) => items[index].isChecked) ?? buttons[0])?.focus({ preventScroll: true });
}

/** 버튼 바로 아래에 연다. */
export function openMenuBelow(button: HTMLElement, label: string, items: readonly MenuItem[]): void {
  const { left, bottom } = button.getBoundingClientRect();
  openMenu(items, left, bottom + 6, label, button);
}

/** 길게 누르거나 오른쪽 버튼으로 누르면 메뉴를 연다. 아이폰의 Safari는 길게 눌러도 contextmenu를 알리지 않아 직접 잰다. */
export function attachMenu(element: HTMLElement, label: string, getItems: () => readonly MenuItem[]): void {
  element.classList.add('has-menu');
  let timer = 0;
  let isHeld = false;
  const open = (x: number, y: number): void => openMenu(getItems(), x, y, label, element);
  element.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    clearTimeout(timer);
    if (isHeld) {
      return;
    }
    // 키보드로 열면 누른 자리가 없다.
    const { left, top, width, height } = element.getBoundingClientRect();
    open(event.clientX || left + width / 2, event.clientY || top + height / 2);
  });
  element.addEventListener('pointerdown', (event) => {
    isHeld = false;
    clearTimeout(timer);
    if (event.pointerType === 'mouse' || !event.isPrimary) {
      return;
    }
    const { clientX, clientY } = event;
    const listeners = new AbortController();
    const stop = (): void => {
      clearTimeout(timer);
      listeners.abort();
    };
    timer = window.setTimeout(() => {
      isHeld = true;
      open(clientX, clientY);
    }, HOLD);
    const { signal } = listeners;
    element.addEventListener('pointermove', (move) => {
      if (Math.hypot(move.clientX - clientX, move.clientY - clientY) > MOVE_LIMIT) {
        stop();
      }
    }, { signal });
    element.addEventListener('pointerup', stop, { signal });
    element.addEventListener('pointercancel', stop, { signal });
  });
  // 길게 눌렀다 떼는 것은 누른 것으로 보지 않는다.
  element.addEventListener('click', (event) => {
    if (isHeld) {
      isHeld = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, { capture: true });
}

/** 저장·삭제 뒤에 잠깐 뜨는 알림. 버튼을 하나 붙일 수 있다. */
import '../styles/toast.css';
import { h } from '../dom';

interface ToastOptions {
  action?: { label: string; run(): void };
  duration?: number;
  isError?: boolean;
}

let current: HTMLElement | undefined;
let timer = 0;

function dismiss(): void {
  clearTimeout(timer);
  const toast = current;
  current = undefined;
  if (toast) {
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 220);
  }
}

export function showToast(message: string, { action, duration = action ? 6000 : 2600, isError = false }: ToastOptions = {}): void {
  dismiss();
  const toast = h('div', { class: 'toast' + (isError ? ' is-error' : ''), role: isError ? 'alert' : 'status', popover: 'manual' },
    h('span', {}, message),
    action && h('button', {
      class: 'toast-action',
      onclick: () => {
        dismiss();
        action.run();
      },
    }, action.label));
  document.body.append(toast);
  // 열려 있는 시트보다 위에 보이게 한다.
  toast.showPopover?.();
  current = toast;
  const start = (): void => {
    // 이미 닫힌 알림이 다음 알림을 일찍 닫지 않게 한다.
    if (current === toast) {
      clearTimeout(timer);
      timer = window.setTimeout(dismiss, duration);
    }
  };
  toast.addEventListener('pointerenter', () => clearTimeout(timer));
  toast.addEventListener('pointerleave', start);
  start();
}

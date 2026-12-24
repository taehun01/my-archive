/** 삭제나 버리기처럼 되돌릴 수 없는 일을 하기 전에 묻는 창. */
import { requireElement } from './dom';
import { Modal } from './modal';

interface ConfirmOptions {
  title: string;
  message?: string;
  action: string;
  cancel?: string;
  /** 창이 커져 나올 버튼. */
  source?: HTMLElement | null;
}

let modal: Modal | undefined;
let accepted = false;
let resolveOpen: ((accepted: boolean) => void) | undefined;

function getModal(): Modal {
  if (!modal) {
    modal = new Modal(requireElement<HTMLDialogElement>('confirm-dialog'), {
      onClosed: () => resolveOpen?.(accepted),
    });
    requireElement('confirm-cancel-btn').addEventListener('click', () => void modal?.close());
    requireElement('confirm-action-btn').addEventListener('click', () => {
      accepted = true;
      void modal?.close();
    });
  }
  return modal;
}

export function confirmAction({ title, message = '', action, cancel = '취소', source }: ConfirmOptions): Promise<boolean> {
  const current = getModal();
  accepted = false;
  requireElement('confirm-title').textContent = title;
  requireElement('confirm-message').textContent = message;
  requireElement('confirm-message').hidden = !message;
  requireElement('confirm-action-btn').textContent = action;
  requireElement('confirm-cancel-btn').textContent = cancel;
  current.open(source);
  return new Promise((resolve) => { resolveOpen = resolve; });
}

/** 삭제나 버리기처럼 되돌릴 수 없는 일을 하기 전에 묻는 창. */
import { h } from '../dom';
import { Sheet } from './sheet';

interface ConfirmOptions {
  title: string;
  message?: string;
  action: string;
  cancel?: string;
  /** 무엇을 지우는지 보여 줄 그림. */
  visual?: Node;
}

export function confirmAction({ title, message, action, cancel = '취소', visual }: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    let accepted = false;
    const sheet = new Sheet({ class: 'confirm', onClosed: () => resolve(accepted) });
    const { dialog } = sheet;
    dialog.setAttribute('role', 'alertdialog');
    const heading = h('h2', { class: 'confirm-title', id: 'confirm-title' }, title);
    dialog.setAttribute('aria-labelledby', heading.id);
    const cancelBtn = h('button', { class: 'btn btn-quiet', onclick: () => void sheet.close() }, cancel);
    dialog.replaceChildren(h('div', { class: 'confirm-body' },
      visual && h('div', { class: 'confirm-visual', 'aria-hidden': 'true' }, visual),
      heading,
      message && h('p', { class: 'confirm-message' }, message),
      h('div', { class: 'confirm-actions' },
        cancelBtn,
        h('button', {
          class: 'btn btn-danger',
          onclick: () => {
            accepted = true;
            void sheet.close();
          },
        }, action))));
    sheet.open();
    cancelBtn.focus();
  });
}

export function confirmDiscard(): Promise<boolean> {
  return confirmAction({
    title: '입력한 내용을 버릴까요?',
    message: '저장하지 않은 내용은 사라져요.',
    action: '버리기',
    cancel: '계속 작성',
  });
}

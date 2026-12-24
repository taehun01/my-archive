/** 시트 조작: 위쪽을 끌어내려 닫기, 키보드가 가린 만큼 스크롤 여백 두기. */
import type { Modal } from './modal';

const CLOSE_DISTANCE = 120;
const CLOSE_SPEED = 0.6; // px/ms

export function enableDragToClose(modal: Modal, handle: HTMLElement): void {
  const { dialog } = modal;
  const phone = matchMedia('(max-width: 699px)');
  handle.addEventListener('pointerdown', (event) => {
    if (!phone.matches || !event.isPrimary || (event.target as Element).closest('button')) {
      return;
    }
    handle.setPointerCapture(event.pointerId);
    const startY = event.clientY;
    let last = { y: startY, time: event.timeStamp };
    let speed = 0;
    const listeners = new AbortController();
    const { signal } = listeners;

    handle.addEventListener('pointermove', (move) => {
      const elapsed = move.timeStamp - last.time;
      if (elapsed > 0) {
        speed = (move.clientY - last.y) / elapsed;
      }
      last = { y: move.clientY, time: move.timeStamp };
      const distance = move.clientY - startY;
      // 위로는 고무줄처럼 조금만 따라온다.
      dialog.style.translate = `0px ${distance > 0 ? distance : distance * 0.08}px`;
    }, { signal });

    const settle = (): void => {
      const from = dialog.style.translate;
      dialog.style.translate = '';
      if (from) {
        dialog.animate({ translate: [from, '0px 0px'] }, { duration: 320, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' });
      }
    };
    handle.addEventListener('pointerup', (up) => {
      listeners.abort();
      const held = up.timeStamp - last.time > 80;
      const distance = up.clientY - startY;
      if (distance > CLOSE_DISTANCE || (distance > 20 && !held && speed > CLOSE_SPEED)) {
        void modal.requestClose(true).then((closed) => {
          if (!closed) {
            settle();
          }
        });
      } else {
        settle();
      }
    }, { signal });
    handle.addEventListener('pointercancel', () => {
      listeners.abort();
      settle();
    }, { signal });
  });
}

export function trackKeyboard(): void {
  const viewport = window.visualViewport;
  viewport?.addEventListener('resize', () => {
    const covered = Math.max(0, window.innerHeight - viewport.height * viewport.scale);
    document.documentElement.style.setProperty('--keyboard-height', `${covered}px`);
  });
}

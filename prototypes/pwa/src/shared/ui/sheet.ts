/** 아래에서 올라오는 시트. 닫기 확인, 끌어내려 닫기, 키보드 여백을 맡고 모습은 버전의 변수와 클래스를 따른다. */
import '../styles/sheet.css';
import { h, reducedMotion } from '../dom';
import { icon } from '../icons';

const CLOSE_DISTANCE = 110;
const CLOSE_SPEED = 0.6; // px/ms

export interface SheetOptions {
  class?: string;
  /** 화면 읽기 프로그램이 읽을 이름. 제목이 없을 때 쓴다. */
  label?: string;
  /** 사용자가 닫으려 할 때 부른다. false면 열어 둔다. */
  canClose?(): boolean | Promise<boolean>;
  onClosed?(): void;
}

export class Sheet {
  readonly heading = h('h2', { class: 'sheet-title' });
  readonly lead = h('div', { class: 'sheet-lead' });
  readonly trail = h('div', { class: 'sheet-trail' },
    h('button', { class: 'round-btn', 'aria-label': '닫기', onclick: () => void this.requestClose() }, icon('close')));
  readonly body = h('div', { class: 'sheet-body' });
  readonly foot = h('div', { class: 'sheet-foot' });
  readonly dialog: HTMLDialogElement;
  private readonly head = h('header', { class: 'sheet-head' }, this.lead, this.heading, this.trail);
  private readonly options: SheetOptions;
  private closing: Promise<void> | null = null;
  private asking = false;

  constructor(options: SheetOptions = {}) {
    this.options = options;
    this.dialog = h('dialog', { class: 'sheet ' + (options.class ?? ''), 'aria-label': options.label, tabindex: -1 },
      this.head, this.body, this.foot);
    const { dialog } = this;
    dialog.addEventListener('cancel', (event) => {
      if (event.target === dialog) {
        event.preventDefault();
        void this.requestClose();
      }
    });
    // 입력란에서 시작한 끌기가 바깥에서 끝나도 닫히지 않도록 누른 지점으로 판단한다.
    let pressedBackdrop = false;
    dialog.addEventListener('pointerdown', (event) => { pressedBackdrop = event.target === dialog && this.isOutside(event); });
    dialog.addEventListener('click', (event) => {
      if (pressedBackdrop && event.target === dialog) {
        void this.requestClose();
      }
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      options.onClosed?.();
    });
    this.enableDrag();
  }

  get isOpen(): boolean {
    return this.dialog.open && this.closing === null;
  }

  open(): void {
    if (!this.dialog.isConnected) {
      document.body.append(this.dialog);
    }
    this.dialog.classList.remove('is-closing');
    this.dialog.style.translate = '';
    this.dialog.showModal();
    // 닫기 버튼에 초점 테두리가 생기지 않게 시트 자체에 초점을 둔다.
    this.dialog.focus({ preventScroll: true });
    this.body.scrollTop = 0;
  }

  /** 닫지 않기로 하면 false를 돌려준다. */
  async requestClose(): Promise<boolean> {
    if (this.asking || this.closing) {
      return false;
    }
    this.asking = true;
    const allowed = await (this.options.canClose?.() ?? true);
    this.asking = false;
    if (allowed) {
      await this.close();
    }
    return allowed;
  }

  close(): Promise<void> {
    this.closing ??= this.animateClose().finally(() => { this.closing = null; });
    return this.closing;
  }

  private async animateClose(): Promise<void> {
    const { dialog } = this;
    if (!dialog.open) {
      return;
    }
    dialog.classList.add('is-closing');
    const running = dialog.getAnimations().map((animation) => animation.finished.catch(() => {}));
    // 창이 가려져 움직임이 멈춰도 닫히도록 시간 제한을 둔다.
    await Promise.race([Promise.all(running), new Promise((resolve) => setTimeout(resolve, 450))]);
    dialog.close();
  }

  private isOutside({ clientX, clientY }: PointerEvent): boolean {
    const { left, right, top, bottom } = this.dialog.getBoundingClientRect();
    return clientX < left || clientX > right || clientY < top || clientY > bottom;
  }

  private enableDrag(): void {
    const { head, dialog } = this;
    head.addEventListener('pointerdown', (event) => {
      if (!matchMedia('(max-width: 699px)').matches || !event.isPrimary || (event.target as Element).closest('button, input')) {
        return;
      }
      head.setPointerCapture(event.pointerId);
      const startY = event.clientY;
      let last = { y: startY, time: event.timeStamp };
      let speed = 0;
      const listeners = new AbortController();
      const { signal } = listeners;
      const settle = (): void => {
        const from = dialog.style.translate;
        dialog.style.translate = '';
        if (from && !reducedMotion.matches) {
          dialog.animate({ translate: [from, '0px 0px'] }, { duration: 320, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' });
        }
      };
      head.addEventListener('pointermove', (move) => {
        const elapsed = move.timeStamp - last.time;
        if (elapsed > 0) {
          speed = (move.clientY - last.y) / elapsed;
        }
        last = { y: move.clientY, time: move.timeStamp };
        const distance = move.clientY - startY;
        dialog.style.translate = `0px ${distance > 0 ? distance : distance * 0.08}px`;
      }, { signal });
      head.addEventListener('pointerup', (up) => {
        listeners.abort();
        const distance = up.clientY - startY;
        const isFlick = distance > 20 && speed > CLOSE_SPEED && up.timeStamp - last.time < 80;
        if (distance > CLOSE_DISTANCE || isFlick) {
          void this.requestClose().then((closed) => { if (!closed) settle(); });
        } else {
          settle();
        }
      }, { signal });
      head.addEventListener('pointercancel', () => {
        listeners.abort();
        settle();
      }, { signal });
    });
  }
}

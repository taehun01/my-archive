/** 창과 시트를 여닫는다. 누른 버튼에서 커지고, 닫으면 그 버튼으로 돌아간다. */
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function getSpring(): string {
  return getComputedStyle(document.documentElement).getPropertyValue('--spring').trim() || 'ease-out';
}

/** 버튼 모양에서 창 모양으로 이어지는 시작 프레임. 창 밖의 버튼까지는 창을 옮겨 맞춘다. */
function getSourceFrame(element: HTMLElement, source: HTMLElement): Keyframe {
  const to = element.getBoundingClientRect();
  const from = source.getBoundingClientRect();
  const shiftX = Math.min(0, from.left - to.left) + Math.max(0, from.right - to.right);
  const shiftY = Math.min(0, from.top - to.top) + Math.max(0, from.bottom - to.bottom);
  const inset = [
    from.top - to.top - shiftY,
    to.right + shiftX - from.right,
    to.bottom + shiftY - from.bottom,
    from.left - to.left - shiftX,
  ].map((value) => `${value}px`).join(' ');
  const radius = Math.min(parseFloat(getComputedStyle(source).borderTopLeftRadius) || 0, from.height / 2);
  return { translate: `${shiftX}px ${shiftY}px`, clipPath: `inset(${inset} round ${radius}px)` };
}

/** 그림자까지 보이도록 창보다 조금 넓게 끝난다. */
const OPEN_FRAME: Keyframe = { translate: '0px 0px', clipPath: 'inset(-48px round 80px)' };

export function growFrom(element: HTMLElement, source: HTMLElement | null): void {
  if (reducedMotion.matches || !source) {
    element.animate({ opacity: [0, 1] }, { duration: 180 });
    return;
  }
  element.animate([getSourceFrame(element, source), OPEN_FRAME], { duration: 520, easing: getSpring() });
  element.firstElementChild?.animate({ opacity: [0, 1] }, { duration: 260, delay: 60, fill: 'backwards' });
}

function isVisible(element: HTMLElement | null): element is HTMLElement {
  return element !== null && element.isConnected && element.getBoundingClientRect().width > 0;
}

interface ModalOptions {
  /** 사용자가 닫으려 할 때 부른다. false면 열어 둔다. */
  canClose?(): boolean | Promise<boolean>;
  onClosed?(): void;
}

export class Modal {
  readonly dialog: HTMLDialogElement;
  private readonly options: ModalOptions;
  private source: HTMLElement | null = null;
  private closing: Promise<void> | null = null;
  private asking = false;

  constructor(dialog: HTMLDialogElement, options: ModalOptions = {}) {
    this.dialog = dialog;
    this.options = options;
    dialog.addEventListener('cancel', (event) => {
      if (event.target === dialog) {
        event.preventDefault();
        void this.requestClose();
      }
    });
    // 입력란에서 시작한 끌기가 바깥에서 끝나도 닫히지 않도록 누른 지점으로 판단한다.
    let pressedBackdrop = false;
    dialog.addEventListener('pointerdown', (event) => { pressedBackdrop = event.target === dialog; });
    dialog.addEventListener('click', (event) => {
      if (pressedBackdrop && event.target === dialog) {
        void this.requestClose();
      }
    });
    dialog.addEventListener('close', () => {
      this.showSource();
      options.onClosed?.();
    });
  }

  /** 닫히는 움직임이 진행 중인지. 이때 저장을 두 번 누르지 못하게 한다. */
  get isClosing(): boolean {
    return this.closing !== null;
  }

  open(source: HTMLElement | null = null): void {
    this.source = source;
    this.dialog.style.translate = '';
    this.dialog.showModal();
    growFrom(this.dialog, source);
    if (source) {
      source.style.visibility = 'hidden';
    }
  }

  /** 사용자가 닫으려 할 때 쓴다. 닫지 않기로 하면 false를 돌려준다. */
  async requestClose(slideDown = false): Promise<boolean> {
    if (this.asking || this.closing) {
      return false;
    }
    this.asking = true;
    const allowed = await (this.options.canClose?.() ?? true);
    this.asking = false;
    if (allowed) {
      await this.close(slideDown);
    }
    return allowed;
  }

  close(slideDown = false): Promise<void> {
    this.closing ??= this.animateClose(slideDown).finally(() => { this.closing = null; });
    return this.closing;
  }

  private async animateClose(slideDown: boolean): Promise<void> {
    const { dialog, source } = this;
    if (!dialog.open) {
      return;
    }
    dialog.classList.add('is-closing');
    let animation: Animation;
    if (reducedMotion.matches) {
      animation = dialog.animate({ opacity: [1, 0] }, { duration: 140, fill: 'forwards' });
    } else if (!slideDown && isVisible(source)) {
      dialog.firstElementChild?.animate({ opacity: [1, 0] }, { duration: 200, fill: 'forwards' });
      animation = dialog.animate([OPEN_FRAME, getSourceFrame(dialog, source)], {
        duration: 300, easing: 'cubic-bezier(0.4, 0, 0.1, 1)', fill: 'forwards',
      });
    } else {
      const distance = window.innerHeight - dialog.getBoundingClientRect().top;
      animation = dialog.animate(
        { translate: [dialog.style.translate || '0px 0px', `0px ${distance + parseFloat(dialog.style.translate.split(' ')[1] ?? '0')}px`] },
        { duration: 260, easing: 'cubic-bezier(0.3, 0, 0.6, 1)', fill: 'forwards' },
      );
    }
    // 창이 가려져 움직임이 멈춰도 닫히도록 시간 제한을 둔다.
    await Promise.race([animation.finished, new Promise((resolve) => setTimeout(resolve, 500))]);
    this.showSource();
    dialog.close();
    dialog.classList.remove('is-closing');
    dialog.style.translate = '';
    for (const running of dialog.getAnimations({ subtree: true })) {
      running.cancel();
    }
  }

  private showSource(): void {
    if (this.source) {
      this.source.style.visibility = '';
    }
  }
}

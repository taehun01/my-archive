/** 별점 표시와 입력. 입력은 누르거나 좌우로 밀어서 고르고, 같은 별을 다시 누르면 0점이 된다. */
import '../styles/stars.css';
import { h } from '../dom';
import { icon } from '../icons';
import type { Rating } from '../../types/record';

export function createStars(rating: Rating): HTMLElement {
  const stars = h('span', { class: 'stars', role: 'img', 'aria-label': `별점 5점 만점에 ${rating}점` });
  stars.style.setProperty('--rating', String(rating));
  return stars;
}

interface StarInputOptions {
  value: Rating;
  /** 미는 동안에도 부른다. */
  onChange(rating: Rating): void;
  /** 손을 떼거나 키보드로 확정했을 때 부른다. */
  onCommit?(rating: Rating): void;
}

export class StarInput {
  readonly element = h('div', { class: 'star-input', role: 'radiogroup', 'aria-label': '별점' });
  private readonly buttons: HTMLButtonElement[];
  private readonly options: StarInputOptions;
  private rating: Rating;

  constructor(options: StarInputOptions) {
    this.options = options;
    this.rating = options.value;
    this.buttons = [1, 2, 3, 4, 5].map((score) => h('button', {
      class: 'star-input-btn', role: 'radio', 'aria-label': `${score}점`,
      onclick: (event: MouseEvent) => {
        // 손가락과 마우스는 아래 포인터 처리에서 끝낸다.
        if (event.detail === 0) {
          // 화살표 키로 고른 별에서 Enter를 누르면 지우지 않고 확정한다.
          this.change(this.rating === score && !this.options.onCommit ? 0 : score as Rating, true);
        }
      },
    }, icon('star')));
    this.element.append(...this.buttons);
    this.element.addEventListener('pointerdown', (event) => this.handlePointer(event));
    this.element.addEventListener('keydown', (event) => this.handleKey(event));
    this.set(options.value);
  }

  set(rating: Rating): void {
    this.rating = rating;
    this.buttons.forEach((button, index) => {
      const score = index + 1;
      button.classList.toggle('is-on', score <= rating);
      button.setAttribute('aria-checked', String(score === rating));
      button.tabIndex = score === (rating || 1) ? 0 : -1;
    });
  }

  private change(rating: Rating, isCommit = false): void {
    if (rating !== this.rating) {
      this.set(rating);
      this.options.onChange(rating);
    }
    if (isCommit) {
      this.options.onCommit?.(rating);
    }
  }

  private handlePointer(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) {
      return;
    }
    const before = this.rating;
    const { element } = this;
    const { left, width } = this.element.getBoundingClientRect();
    const read = (x: number): Rating => Math.min(5, Math.max(0, Math.ceil(((x - left) / width) * 5))) as Rating;
    let isSliding = false;
    element.setPointerCapture(event.pointerId);
    this.change(read(event.clientX) || 1);
    const listeners = new AbortController();
    const { signal } = listeners;
    element.addEventListener('pointermove', (move) => {
      isSliding ||= Math.abs(move.clientX - event.clientX) > 8;
      if (isSliding) {
        this.change(read(move.clientX));
      }
    }, { signal });
    element.addEventListener('pointerup', () => {
      listeners.abort();
      this.buttons[Math.max(0, this.rating - 1)].focus({ preventScroll: true });
      this.change(!isSliding && this.rating === before ? 0 : this.rating, true);
    }, { signal });
    element.addEventListener('pointercancel', () => {
      listeners.abort();
      this.change(before);
    }, { signal });
  }

  private handleKey(event: KeyboardEvent): void {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    const next = step !== undefined ? this.rating + step
      : event.key === 'Home' ? 0
        : event.key === 'End' ? 5 : null;
    if (next === null) {
      return;
    }
    event.preventDefault();
    this.change(Math.min(5, Math.max(0, next)) as Rating);
    this.buttons[Math.max(0, this.rating - 1)].focus();
  }
}

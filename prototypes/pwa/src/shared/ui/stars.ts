/** 별점 표시와 입력. 입력은 누르거나 좌우로 밀어서 0.5점 단위로 고르고, 같은 자리를 다시 누르면 0점이 된다. */
import '../styles/stars.css';
import { h } from '../dom';
import { icon } from '../icons';
import type { Rating } from '../../types/record';

export function createStars(rating: Rating): HTMLElement {
  const stars = h('span', { class: 'stars', role: 'img' });
  setStars(stars, rating);
  return stars;
}

export function setStars(stars: HTMLElement, rating: Rating): void {
  stars.setAttribute('aria-label', `별점 5점 만점에 ${rating}점`);
  stars.style.setProperty('--rating', String(rating));
}

interface StarInputOptions {
  value: Rating;
  /** 미는 동안에도 부른다. */
  onChange(rating: Rating): void;
}

function toRating(value: number): Rating {
  return Math.min(5, Math.max(0, Math.ceil(value * 2) / 2)) as Rating;
}

export class StarInput {
  readonly element = h('div', {
    class: 'star-input', role: 'slider', tabindex: 0, 'aria-label': '별점', 'aria-valuemin': 0, 'aria-valuemax': 5,
  });
  private readonly items = [1, 2, 3, 4, 5].map(() => h('span', { class: 'star-input-item' },
    icon('star'), h('span', { class: 'star-input-fill' }, icon('star'))));
  private readonly options: StarInputOptions;
  private rating: Rating;

  constructor(options: StarInputOptions) {
    this.options = options;
    this.rating = options.value;
    this.element.append(...this.items);
    this.element.addEventListener('pointerdown', (event) => this.handlePointer(event));
    this.element.addEventListener('keydown', (event) => this.handleKey(event));
    this.set(options.value);
  }

  set(rating: Rating): void {
    this.rating = rating;
    this.items.forEach((item, index) => {
      item.classList.toggle('is-on', rating >= index + 1);
      item.classList.toggle('is-half', rating === index + 0.5);
    });
    this.element.setAttribute('aria-valuenow', String(rating));
    this.element.setAttribute('aria-valuetext', `${rating}점`);
  }

  private change(rating: Rating): void {
    if (rating !== this.rating) {
      this.set(rating);
      this.options.onChange(rating);
    }
  }

  private handlePointer(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) {
      return;
    }
    const before = this.rating;
    const { element } = this;
    const { left, width } = element.getBoundingClientRect();
    const read = (x: number): Rating => toRating(((x - left) / width) * 5);
    let isSliding = false;
    element.setPointerCapture(event.pointerId);
    this.change(read(event.clientX) || 0.5);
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
      this.change(!isSliding && this.rating === before ? 0 : this.rating);
    }, { signal });
    element.addEventListener('pointercancel', () => {
      listeners.abort();
      this.change(before);
    }, { signal });
  }

  private handleKey(event: KeyboardEvent): void {
    const step = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[event.key];
    const next = step !== undefined ? this.rating + step
      : event.key === 'Home' ? 0
        : event.key === 'End' ? 5 : null;
    if (next === null) {
      return;
    }
    event.preventDefault();
    this.change(toRating(next));
  }
}

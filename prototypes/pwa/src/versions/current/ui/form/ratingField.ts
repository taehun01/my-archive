/** 폼의 별점 선택. 같은 별을 다시 누르면 0점이 된다. */
import type { Rating } from '../../../../types/record';
import { requireElement, setError } from '../dom';

export class RatingField {
  private readonly buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#rating-group .star-btn'),
  );
  private readonly status = requireElement('rating-status');
  private readonly error = requireElement('rating-error');
  private readonly onChange: () => void;
  private rating: Rating = 0;

  constructor(onChange: () => void) {
    this.onChange = onChange;
    for (const button of this.buttons) {
      button.addEventListener('click', () => {
        const value = Number(button.dataset.rating) as Rating;
        this.set(this.rating === value ? 0 : value);
      });
      button.addEventListener('keydown', (event) => this.handleKeydown(event, button));
    }
  }

  get value(): Rating {
    return this.rating;
  }

  set(rating: Rating): void {
    this.rating = rating;
    const tabbableRating = rating === 0 ? 1 : rating;
    for (const button of this.buttons) {
      const value = Number(button.dataset.rating);
      button.classList.toggle('is-filled', value <= rating);
      button.classList.toggle('is-selected', value === rating);
      button.setAttribute('aria-checked', String(value === rating));
      button.tabIndex = value === tabbableRating ? 0 : -1;
    }
    this.status.textContent = `${rating}점`;
    this.setError(null);
    this.onChange();
  }

  setError(message: string | null): void {
    setError(this.error, message);
  }

  focus(): void {
    this.buttons[0]?.focus();
  }

  private handleKeydown(event: KeyboardEvent, focused: HTMLButtonElement): void {
    const count = this.buttons.length;
    const index = this.buttons.indexOf(focused);
    let next: number;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = (index + 1) % count;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (index - 1 + count) % count;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = count - 1;
    } else {
      return;
    }
    event.preventDefault();
    const target = this.buttons[next];
    this.set(Number(target.dataset.rating) as Rating);
    target.focus();
  }
}

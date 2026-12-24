/** 폼의 감상 날짜(년·월·일) 입력. */
import { type DatePartsResult, parseWatchedDateParts, splitIsoDate } from '../../../../services/validation';
import { requireElement, setError } from '../dom';

export class DateField {
  private readonly year = requireElement<HTMLInputElement>('watched-year-input');
  private readonly month = requireElement<HTMLInputElement>('watched-month-input');
  private readonly day = requireElement<HTMLInputElement>('watched-day-input');
  private readonly inputs = [this.year, this.month, this.day];
  private readonly clearBtn = requireElement<HTMLButtonElement>('clear-date-btn');
  private readonly error = requireElement('watched-date-error');

  constructor(onChange: () => void) {
    for (const input of this.inputs) {
      input.addEventListener('input', () => {
        const digitsOnly = input.value.replace(/\D/g, '');
        if (input.value !== digitsOnly) {
          input.value = digitsOnly;
        }
        this.refresh();
        onChange();
      });
    }
    this.clearBtn.addEventListener('click', () => {
      this.set(null);
      onChange();
    });
  }

  set(isoDate: string | null): void {
    const { year, month, day } = splitIsoDate(isoDate);
    this.year.value = year;
    this.month.value = month;
    this.day.value = day;
    this.refresh();
  }

  read(): DatePartsResult {
    return parseWatchedDateParts(this.year.value, this.month.value, this.day.value);
  }

  setError(message: string | null): void {
    setError(this.error, message, ...this.inputs);
  }

  focus(): void {
    this.year.focus();
  }

  private refresh(): void {
    this.clearBtn.disabled = this.inputs.every((input) => input.value.trim().length === 0);
    this.setError(null);
  }
}

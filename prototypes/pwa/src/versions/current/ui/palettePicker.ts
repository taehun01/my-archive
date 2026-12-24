/** 배경 조합 고르기: 추천 조합, 직접 만든 조합, 새로 만들기. 설정 시트와 카테고리 편집 시트가 함께 쓴다. */
import { type ColorPair, getCustomPalettes, type Palette, presetPalettes } from '../../../services/backgroundData';
import { createUiIcon } from './icons';
import { createSwatch } from './meshGradient';
import { editPalette } from './paletteEditor';

interface PalettePickerOptions {
  /** 조합을 따로 고르지 않은 상태. 없으면 항상 조합 하나를 고른다. */
  auto?: { name: string; getColors(): ColorPair };
  /** 고른 조합의 id. auto를 고르면 undefined이다. */
  onChange(id: string | undefined): void;
}

export class PalettePicker {
  private readonly container: HTMLElement;
  private readonly options: PalettePickerOptions;
  private selected: string | undefined;

  constructor(container: HTMLElement, options: PalettePickerOptions) {
    this.container = container;
    this.options = options;
  }

  get value(): string | undefined {
    return this.selected;
  }

  render(selected: string | undefined): void {
    this.selected = selected;
    const { auto } = this.options;
    const custom = getCustomPalettes();
    const choices = [...presetPalettes, ...custom].map((palette) => this.buildChoice(palette.id, palette.name, palette.colors));
    if (auto) {
      choices.unshift(this.buildChoice(undefined, auto.name, auto.getColors()));
    }

    const add = this.buildButton('만들기');
    const plus = document.createElement('span');
    plus.className = 'palette-swatch palette-new';
    plus.append(createUiIcon('plus'));
    add.prepend(plus);
    add.addEventListener('click', () => void this.edit(add));
    this.container.replaceChildren(...choices, add);

    const editable = custom.find((palette) => palette.id === selected);
    if (editable) {
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'secondary-btn palette-edit';
      edit.textContent = `${editable.name} 고치기`;
      edit.addEventListener('click', () => void this.edit(edit, editable));
      this.container.append(edit);
    }
  }

  private buildButton(name: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'palette-choice';
    const label = document.createElement('span');
    label.textContent = name;
    button.append(label);
    return button;
  }

  private buildChoice(id: string | undefined, name: string, colors: ColorPair): HTMLButtonElement {
    const button = this.buildButton(name);
    const swatch = createSwatch(colors);
    swatch.append(createUiIcon('check'));
    button.prepend(swatch);
    button.dataset.palette = id ?? 'auto';
    button.setAttribute('aria-pressed', String(id === this.selected));
    button.addEventListener('click', () => {
      this.select(id);
      this.container.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
    });
    return button;
  }

  private select(id: string | undefined): void {
    this.render(id);
    this.options.onChange(id);
  }

  private async edit(source: HTMLElement, palette?: Palette): Promise<void> {
    const result = await editPalette(source, palette);
    if (!result) {
      return;
    }
    if ('saved' in result) {
      this.select(result.saved.id);
    } else {
      this.select(this.options.auto ? undefined : presetPalettes[0].id);
    }
  }
}

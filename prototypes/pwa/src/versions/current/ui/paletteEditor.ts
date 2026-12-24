/** 색 2개로 배경 조합을 만들거나 고치는 창. */
import { type ColorPair, type Palette, removeCustomPalette, saveCustomPalette } from '../../../services/backgroundData';
import { confirmAction } from './confirmDialog';
import { requireElement } from './dom';
import { applyMesh } from './meshGradient';
import { Modal } from './modal';

const STARTING_COLORS: ColorPair = ['#f0608a', '#4a7df0'];
const SAVE_ERROR = '조합을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.';

type EditResult = { saved: Palette } | { removed: string } | null;

class PaletteEditor {
  private readonly heading = requireElement('palette-heading');
  private readonly preview = requireElement('palette-preview');
  private readonly inputs = [
    requireElement<HTMLInputElement>('palette-color-1'),
    requireElement<HTMLInputElement>('palette-color-2'),
  ] as const;
  private readonly error = requireElement('palette-error');
  private readonly removeBtn = requireElement('remove-palette');
  private readonly modal = new Modal(requireElement<HTMLDialogElement>('palette-dialog'), {
    onClosed: () => this.resolve?.(this.result),
  });
  private palette: Palette | undefined;
  private result: EditResult = null;
  private resolve: ((result: EditResult) => void) | undefined;

  constructor() {
    requireElement('cancel-palette').addEventListener('click', () => void this.modal.close());
    requireElement('palette-form').addEventListener('submit', (event) => {
      event.preventDefault();
      if (this.modal.isClosing) {
        return;
      }
      const saved = saveCustomPalette(this.colors, this.palette?.id);
      if (saved) {
        this.finish({ saved });
      } else {
        this.error.textContent = SAVE_ERROR;
      }
    });
    for (const input of this.inputs) {
      input.addEventListener('input', () => applyMesh(this.preview, this.colors));
    }
    this.removeBtn.addEventListener('click', () => void this.remove());
  }

  open(source: HTMLElement, palette?: Palette): Promise<EditResult> {
    this.palette = palette;
    (palette?.colors ?? STARTING_COLORS).forEach((color, index) => { this.inputs[index].value = color; });
    this.result = null;
    this.heading.textContent = palette ? `${palette.name} 고치기` : '내 조합 만들기';
    this.error.textContent = '';
    this.removeBtn.hidden = !palette;
    applyMesh(this.preview, this.colors);
    this.modal.open(source);
    return new Promise((resolve) => { this.resolve = resolve; });
  }

  private get colors(): ColorPair {
    return [this.inputs[0].value, this.inputs[1].value];
  }

  private finish(result: EditResult): void {
    this.result = result;
    void this.modal.close();
  }

  private async remove(): Promise<void> {
    const { palette } = this;
    if (!palette || !await confirmAction({
      title: `‘${palette.name}’을 삭제할까요?`,
      message: '이 조합을 쓰던 화면은 기본 배경으로 돌아가요.',
      action: '삭제',
      source: this.removeBtn,
    })) {
      return;
    }
    if (removeCustomPalette(palette.id)) {
      this.finish({ removed: palette.id });
    } else {
      this.error.textContent = SAVE_ERROR;
    }
  }
}

let editor: PaletteEditor | undefined;

/** 저장하거나 삭제한 결과를 돌려준다. 취소하면 null이다. */
export function editPalette(source: HTMLElement, palette?: Palette): Promise<EditResult> {
  editor ??= new PaletteEditor();
  return editor.open(source, palette);
}

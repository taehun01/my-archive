/** 카테고리 추가·편집 시트: 이름, 아이콘, 아이콘 색, 배경. 고르는 동안 뒤의 홈 화면에 배경을 미리 보여 준다. */
import { catalogs, categoryIcons } from '../../../services/categoryData';
import { getCategoryColors, getHomePalette, getIconColor, iconColors } from '../../../services/backgroundData';
import { createRecordId } from '../../../services/id';
import type { Category } from '../../../types/record';
import { confirmAction } from './confirmDialog';
import { requireElement } from './dom';
import { addCategoryIcon, setIconColor } from './icons';
import { applyMesh } from './meshGradient';
import { Modal } from './modal';
import { PalettePicker } from './palettePicker';
import { enableDragToClose } from './sheetGestures';

interface CategoryEditorHandlers {
  hasRecords(id: string): boolean;
  /** 저장하거나 삭제하지 못하면 표시할 오류 문구를 돌려준다. */
  onSave(category: Category): string | undefined;
  onRemove(category: Category): string | undefined;
  onSaved(): void;
}

export class CategoryEditor {
  private readonly home = requireElement('home-view');
  private readonly heading = requireElement('category-heading');
  private readonly name = requireElement<HTMLInputElement>('category-name');
  private readonly icons = requireElement('category-icons');
  private readonly colors = requireElement('category-colors');
  private readonly hint = requireElement('category-hint');
  private readonly error = requireElement('category-error');
  private readonly removeBtn = requireElement<HTMLButtonElement>('remove-category');
  private readonly modal = new Modal(requireElement<HTMLDialogElement>('category-dialog'), {
    onClosed: () => applyMesh(this.home, getHomePalette().colors),
  });
  private readonly palettes = new PalettePicker(requireElement('category-palettes'), {
    auto: { name: '아이콘 색', getColors: () => getIconColor(this.icon, this.color).colors },
    onChange: () => this.preview(),
  });
  private readonly handlers: CategoryEditorHandlers;
  private editing: Category | undefined;
  private icon = '⭐';
  /** 직접 고른 색. 고르지 않았으면 아이콘 모양의 기본색을 쓴다. */
  private color: string | undefined;

  constructor(handlers: CategoryEditorHandlers) {
    this.handlers = handlers;
    requireElement('cancel-category').addEventListener('click', () => void this.modal.close());
    requireElement('category-form').addEventListener('submit', (event) => {
      event.preventDefault();
      if (!this.modal.isClosing) {
        this.finish(handlers.onSave({
          id: this.editing?.id ?? 'custom-' + createRecordId(),
          label: this.name.value.trim(),
          icon: this.icon,
          color: this.color,
          background: this.palettes.value,
        }));
      }
    });
    this.removeBtn.addEventListener('click', () => void this.remove());
    enableDragToClose(this.modal, requireElement('category-header'));
  }

  open(source: HTMLElement, item?: Category): void {
    this.editing = item;
    this.icon = item?.icon ?? '⭐';
    this.color = item?.color;
    this.error.textContent = '';
    this.name.value = item?.label ?? '';
    this.heading.textContent = item ? '카테고리 편집' : '카테고리 추가';
    this.removeBtn.hidden = !item?.id.startsWith('custom-');
    this.removeBtn.disabled = item !== undefined && this.handlers.hasRecords(item.id);
    this.hint.textContent = !this.removeBtn.hidden && this.removeBtn.disabled
      ? '기록이 있는 카테고리는 삭제할 수 없어요.'
      : item && catalogs.has(item.id)
        ? '이름을 바꿔도 기존 작품 검색 방식은 유지돼요.'
        : '작품 제목을 직접 입력해 기록할 수 있어요.';
    this.renderIcons();
    this.renderColors();
    this.palettes.render(item?.background);
    this.modal.open(source);
    if (!item) {
      this.name.focus();
    } else {
      this.preview();
    }
  }

  private finish(error: string | undefined): void {
    this.error.textContent = error ?? '';
    if (error) {
      this.error.scrollIntoView({ block: 'center' });
      return;
    }
    void this.modal.close().then(this.handlers.onSaved);
  }

  private async remove(): Promise<void> {
    const { editing } = this;
    if (editing && await confirmAction({
      title: `‘${editing.label}’ 카테고리를 삭제할까요?`, action: '삭제', source: this.removeBtn,
    })) {
      this.finish(this.handlers.onRemove(editing));
    }
  }

  private preview(): void {
    applyMesh(this.home, getCategoryColors({ icon: this.icon, color: this.color, background: this.palettes.value }));
  }

  /** 아이콘이나 색을 바꾸면 '아이콘 색' 배경도 다시 만든다. */
  private refresh(): void {
    setIconColor(this.icons, getIconColor(this.icon, this.color));
    this.palettes.render(this.palettes.value);
    this.preview();
  }

  private renderIcons(): void {
    setIconColor(this.icons, getIconColor(this.icon, this.color));
    this.icons.replaceChildren(...categoryIcons.map((icon) => {
      const choice = this.buildRadio('icon', icon, icon, icon === this.icon, () => {
        this.icon = icon;
        this.renderColors();
        this.refresh();
      });
      addCategoryIcon(choice.querySelector('span')!, icon);
      return choice;
    }));
  }

  private renderColors(): void {
    const selected = getIconColor(this.icon, this.color).id;
    this.colors.replaceChildren(...iconColors.map((color) => {
      const choice = this.buildRadio('color', color.id, color.name, color.id === selected, () => {
        this.color = color.id;
        this.refresh();
      });
      choice.title = color.name;
      setIconColor(choice, color);
      return choice;
    }));
  }

  private buildRadio(name: string, value: string, label: string, checked: boolean, onSelect: () => void): HTMLLabelElement {
    const choice = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = name;
    radio.value = value;
    radio.checked = checked;
    radio.setAttribute('aria-label', label);
    radio.addEventListener('change', onSelect);
    choice.append(radio, document.createElement('span'));
    return choice;
  }
}

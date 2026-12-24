/** 카테고리 하나의 이름, 아이콘, 색을 고친다. 현재 버전에서 고른 목록 배경은 그대로 둔다. */
import type { Archive } from '../archive';
import { h } from '../dom';
import { categoryIcon } from '../icons';
import { getIconColor, iconColors } from '../../services/backgroundData';
import { catalogs, categoryIcons } from '../../services/categoryData';
import { createRecordId } from '../../services/id';
import type { Category } from '../../types/record';
import { confirmAction } from './confirm';

interface CategoryEditorView {
  body: HTMLElement;
  saveBtn: HTMLButtonElement;
}

export function createCategoryEditor(archive: Archive, category: Category | undefined, onDone: () => void): CategoryEditorView {
  const { categories } = archive;
  let selectedIcon = category?.icon ?? '⭐';
  let selectedColor = category?.color;

  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const finish = (message: string | undefined): void => {
    error.hidden = !message;
    error.textContent = message ?? '';
    if (message) {
      error.scrollIntoView({ block: 'center' });
    } else {
      onDone();
    }
  };
  const save = (): void => finish(categories.save({
    ...category,
    id: category?.id ?? 'custom-' + createRecordId(),
    label: name.value.trim(),
    icon: selectedIcon,
    color: selectedColor,
  }));
  const name = h('input', {
    class: 'field-input', maxLength: 24, autocomplete: 'off', enterkeyhint: 'done', value: category?.label ?? '',
    placeholder: '예: 뮤지컬', oninput: () => { error.hidden = true; },
  });

  const icons = h('div', { class: 'choice-grid', role: 'radiogroup', 'aria-label': '아이콘' });
  const colors = h('div', { class: 'choice-grid choice-colors', role: 'radiogroup', 'aria-label': '색' });
  const body = h('form', {
    class: 'category-editor',
    onsubmit: (event: Event) => {
      event.preventDefault();
      save();
    },
  });
  const buildChoice = (group: string, label: string, isChecked: boolean, onSelect: () => void, ...content: Node[]): HTMLElement => (
    h('label', { class: 'choice', title: label },
      h('input', { type: 'radio', name: group, checked: isChecked, 'aria-label': label, onchange: onSelect }),
      h('span', {}, ...content))
  );
  const renderColors = (): void => {
    const current = getIconColor(selectedIcon, selectedColor);
    body.style.setProperty('--cat', current.colors[0]);
    colors.replaceChildren(...iconColors.map((color) => {
      const choice = buildChoice('color', color.name.replace('네온 ', ''), color.id === current.id, () => {
        selectedColor = color.id;
        body.style.setProperty('--cat', color.colors[0]);
      });
      choice.style.setProperty('--cat', color.colors[0]);
      return choice;
    }));
  };
  icons.append(...categoryIcons.map((emoji) => buildChoice('icon', emoji, emoji === selectedIcon, () => {
    selectedIcon = emoji;
    renderColors();
  }, categoryIcon(emoji))));
  renderColors();

  const isCustom = category?.id.startsWith('custom-') ?? false;
  const hasRecords = category !== undefined && categories.hasRecords(category.id);
  const hint = isCustom && hasRecords ? '기록이 있는 카테고리는 삭제할 수 없어요.'
    : category && catalogs.has(category.id) ? '이름을 바꿔도 작품 검색은 그대로예요.'
      : '이 카테고리는 작품 제목을 직접 입력해요.';
  const remove = async (): Promise<void> => {
    if (category && await confirmAction({ title: `‘${category.label}’ 카테고리를 삭제할까요?`, action: '삭제' })) {
      finish(categories.remove(category));
    }
  };
  body.append(...[
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, '이름'), name),
    error,
    h('p', { class: 'hint' }, hint),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, '아이콘'), icons),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, '색'), colors),
    isCustom && h('button', { class: 'btn btn-danger-quiet', disabled: hasRecords, onclick: () => void remove() }, '카테고리 삭제'),
  ].filter((part) => part !== false));
  return { body, saveBtn: h('button', { class: 'btn btn-primary', onclick: save }, '저장') };
}

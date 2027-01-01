/** 설정 시트: 화면이 넘겨준 보기 설정, 기기 연결, 카테고리 관리(추가·편집·순서 변경), 앱 정보. */
import '../styles/settings.css';
import Sortable from 'sortablejs';
import type { Archive } from '../archive';
import { h, reducedMotion } from '../dom';
import { categoryIcon, icon } from '../icons';
import type { Category } from '../../types/record';
import { getIconColor } from '../../services/iconColors';
import type { Sync } from '../sync';
import { createCategoryEditor } from './categoryEditor';
import { createConnection } from './connection';
import { Sheet } from './sheet';

export function openSettings(archive: Archive, sync: Sync, createViewSetting: () => HTMLElement): void {
  const sheet = new Sheet({ class: 'settings' });
  const back = h('button', { class: 'round-btn', 'aria-label': '설정으로', onclick: () => showList() }, icon('back'));

  const showList = (focusId?: string): void => {
    sheet.heading.textContent = '설정';
    sheet.lead.replaceChildren();
    sheet.foot.replaceChildren();
    sheet.body.replaceChildren(createViewSetting(), createCategoryList(archive, edit), createConnection(sync), createAppInfo());
    if (focusId) {
      sheet.body.querySelector<HTMLElement>(`[data-id="${CSS.escape(focusId)}"] .category-edit`)?.focus();
    }
  };
  const edit = (category?: Category): void => {
    const editor = createCategoryEditor(archive, category, () => {
      archive.notify();
      showList(category?.id);
    });
    sheet.heading.textContent = category ? '카테고리 편집' : '새 카테고리';
    sheet.lead.replaceChildren(back);
    sheet.body.replaceChildren(editor.body);
    sheet.foot.replaceChildren(editor.saveBtn);
    sheet.body.scrollTop = 0;
    if (!category) {
      editor.body.querySelector('input')?.focus();
    }
  };
  showList();
  sheet.open();
}

function createCategoryList(archive: Archive, onEdit: (category?: Category) => void): HTMLElement {
  const { categories } = archive;
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const showError = (message: string | undefined): void => {
    error.hidden = !message;
    error.textContent = message ?? '';
  };
  const list = h('ul', { class: 'category-rows' });
  const move = (from: number, to: number): boolean => {
    const message = categories.move(from, to);
    showError(message);
    if (!message) {
      archive.notify();
    }
    render();
    return !message;
  };
  const render = (): void => {
    list.replaceChildren(...categories.items.map((category, index) => {
      const grip = h('button', {
        class: 'category-grip', 'aria-label': `${category.label} 순서 바꾸기. 위아래 화살표 키로 옮길 수 있어요.`,
        onkeydown: (event: KeyboardEvent) => {
          const to = index + (event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0);
          if (to !== index && to >= 0 && to < categories.items.length) {
            event.preventDefault();
            move(index, to);
            list.children[to].querySelector<HTMLElement>('.category-grip')?.focus();
          }
        },
      }, icon('grip'));
      const count = archive.records.filter((record) => record.categoryId === category.id).length;
      const row = h('li', { 'data-id': category.id }, !categories.isBroken && grip,
        h('button', { class: 'category-edit', disabled: categories.isBroken, 'aria-label': `${category.label} 편집`, onclick: () => onEdit(category) },
          h('span', { class: 'category-badge' }, categoryIcon(category.icon)),
          h('span', { class: 'category-label' }, category.label),
          h('span', { class: 'category-count' }, String(count)),
          icon('right')));
      row.style.setProperty('--cat', getIconColor(category.icon, category.color).color);
      return row;
    }));
  };
  render();
  if (categories.isBroken) {
    showError('카테고리를 불러오지 못해 기본 목록만 보여 드려요.');
  } else {
    new Sortable(list, {
      handle: '.category-grip',
      forceFallback: true,
      animation: reducedMotion.matches ? 0 : 160,
      onEnd: ({ oldIndex, newIndex }) => {
        if (oldIndex !== undefined && newIndex !== undefined && oldIndex !== newIndex) {
          move(oldIndex, newIndex);
        }
      },
    });
  }
  return h('section', { class: 'settings-categories' }, h('h3', { class: 'settings-title' }, '카테고리'), list, error,
    h('button', { class: 'btn btn-quiet', disabled: categories.isBroken, onclick: () => onEdit() }, icon('plus'), '카테고리 추가'));
}

function createAppInfo(): HTMLElement {
  return h('footer', { class: 'app-info' },
    h('a', { href: 'https://www.themoviedb.org/', target: '_blank', rel: 'noopener noreferrer' },
      h('img', { src: './icons/tmdb-logo.svg', alt: 'TMDB', width: 44, height: 32 })),
    h('p', {}, 'This product uses the TMDB API but is not endorsed or certified by TMDB.'),
    // KOPIS는 출처를 반드시 밝히게 한다. 공연을 보여 주는 화면에는 적지 않으므로 지우지 않는다.
    h('p', { class: 'app-info-source' }, '공연·콘서트 정보 출처: (재)예술경영지원센터 공연예술통합전산망(www.kopis.or.kr)'));
}

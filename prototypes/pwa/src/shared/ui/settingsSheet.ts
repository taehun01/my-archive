/** 설정 시트: 화면이 넘겨준 보기 설정, 카테고리와 순서, 기록 파일, 기기 연결, 앱 정보를 한곳에 놓는다. */
import '../styles/settings.css';
import type { Archive } from '../archive';
import { h } from '../dom';
import { icon } from '../icons';
import type { Category } from '../../types/record';
import type { Sync } from '../sync';
import { createBackupSection } from './backupSection';
import { createCategoryEditor } from './categoryEditor';
import { createCategoryList, type HomeOrderSetting } from './categoryList';
import { createConnection } from './connection';
import { Sheet } from './sheet';

export function openSettings(archive: Archive, sync: Sync, createViewSetting: () => HTMLElement, order: HomeOrderSetting): void {
  const sheet = new Sheet({ class: 'settings' });
  const back = h('button', { class: 'round-btn', 'aria-label': '설정으로', onclick: () => showList() }, icon('back'));

  const showList = (focusId?: string): void => {
    sheet.heading.textContent = '설정';
    sheet.lead.replaceChildren();
    sheet.foot.replaceChildren();
    sheet.body.replaceChildren(createViewSetting(), createCategoryList(archive, order, edit), createBackupSection(archive), createConnection(sync), createAppInfo());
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

function createAppInfo(): HTMLElement {
  return h('footer', { class: 'app-info' },
    h('a', { href: 'https://www.themoviedb.org/', target: '_blank', rel: 'noopener noreferrer' },
      h('img', { src: './icons/tmdb-logo.svg', alt: 'TMDB', width: 44, height: 32 })),
    h('p', {}, 'This product uses the TMDB API but is not endorsed or certified by TMDB.'),
    // KOPIS는 출처를 반드시 밝히게 한다. 공연을 보여 주는 화면에는 적지 않으므로 지우지 않는다.
    h('p', { class: 'app-info-source' }, '공연·콘서트 정보 출처: (재)예술경영지원센터 공연예술통합전산망(www.kopis.or.kr)'));
}

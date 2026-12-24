/** 스타일을 비교하는 동안 홈에 두는 고르기 버튼. 하나로 정하면 이 파일과 home.ts에서 부르는 줄을 지운다. */
import { h } from '../shared/dom';
import { getSavedLook, looks, selectLook } from './looks';

export function createLookPicker(onChange: () => void): HTMLElement {
  const buttons = looks.map((look) => h('button', {
    'data-id': look.id, 'aria-pressed': look === getSavedLook(),
    onclick: () => {
      selectLook(look);
      onChange();
      for (const button of buttons) {
        button.setAttribute('aria-pressed', String(button.dataset.id === look.id));
      }
    },
  }, look.label));
  return h('div', { class: 'lib-looks', role: 'group', 'aria-label': '서재 스타일' }, ...buttons);
}

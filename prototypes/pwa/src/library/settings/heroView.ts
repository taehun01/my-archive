/** 큰 포스터의 양옆을 사선으로 볼지 반듯이 볼지 고르는 설정. 홈과 상세 화면에 함께 적용한다. */
import { h } from '../../shared/dom';
import { readPrefs, savePrefs } from '../prefs';

export function applyHeroView(isFlat = readPrefs().isHeroFlat): void {
  document.documentElement.dataset.hero = isFlat ? 'flat' : 'tilted';
}

/** theme은 주제를 고르는 칸이다. */
export function createHeroViewSetting(theme: HTMLElement): HTMLElement {
  const isFlatNow = document.documentElement.dataset.hero === 'flat';
  const options = ([['사선', false], ['반듯이', true]] as const).map(([label, isFlat]) => h('button', {
    class: 'lib-hero-choice', 'aria-pressed': isFlat === isFlatNow,
    onclick: (event: MouseEvent) => {
      applyHeroView(isFlat);
      savePrefs({ isHeroFlat: isFlat });
      for (const option of options) {
        option.setAttribute('aria-pressed', String(option === event.currentTarget));
      }
    },
  }, h('span', { class: 'lib-hero-sample' + (isFlat ? ' is-flat' : ''), 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('i', {})), label));
  return h('section', { class: 'lib-hero-setting', role: 'group', 'aria-label': '큰 포스터 보기' },
    h('h3', { class: 'settings-title' }, '큰 포스터'), theme, h('div', {}, ...options));
}

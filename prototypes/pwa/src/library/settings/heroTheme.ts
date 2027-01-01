/** 설정의 큰 포스터: 앱을 열 때 보여 줄 주제를 고른다. */
import type { Archive } from '../../shared/archive';
import { today } from '../../shared/dates';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import { getHeroWorks, HERO_THEMES, heroThemeTexts } from '../../services/heroTheme';
import { readPrefs, savePrefs } from '../prefs';

export function createHeroThemeSetting(archive: Archive, onChange: () => void): HTMLElement {
  const note = h('p', { class: 'hint' });
  const render = (): void => {
    const { heroTheme } = readPrefs();
    note.textContent = heroTheme === null
      ? `앱을 열 때마다 아래 주제를 번갈아 보여 줘요: ${HERO_THEMES.map((theme) => heroThemeTexts[theme][0]).join(', ')}.`
      : heroThemeTexts[heroTheme][1] + (getHeroWorks(archive.records, heroTheme, 1, today()).length > 0 ? '' : ' 지금은 맞는 작품이 없어서 아무거나 꺼내요.');
  };
  const select = h('select', {
    class: 'field-input', 'aria-label': '앱을 열 때 보여 줄 작품',
    onchange: () => {
      savePrefs({ heroTheme: HERO_THEMES.find((theme) => theme === select.value) ?? null });
      render();
      onChange();
    },
  }, h('option', { value: '' }, '알아서 바꾸기'), ...HERO_THEMES.map((theme) => h('option', { value: theme }, heroThemeTexts[theme][0])));
  select.value = readPrefs().heroTheme ?? '';
  render();
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, '앱을 열 때'), h('span', { class: 'lib-hero-select' }, select, icon('down')), note);
}

/** 비교가 끝나면 지울 전환 버튼: 첫 줄은 버전, 둘째 줄은 그 버전 안의 모습. 지우는 방법은 docs/development.md에 있다. */
import './switcher.css';
import type { VariantPicker } from '../../shared/variants';
import { changeVersion, type Version, versions } from './versions';

/** 버전마다 버튼을 넣을 메인 화면의 자리. 그 요소의 맨 끝에 붙는다. */
const hosts: Record<Version['id'], string> = {
  current: '#home-view .view-main',
  library: '.lib-home-intro',
  timeline: '.tl-intro',
  quick: '.qk-top',
};

export function mountSwitcher(current: Version, variants?: VariantPicker): void {
  const host = document.querySelector(hosts[current.id]);
  const versionGroup = createGroup('테스트용 버전 전환', versions, current.id, (id, button) => {
    if (id !== current.id && !changeVersion(id as Version['id'])) {
      button.textContent = '저장 불가';
    }
  });
  versionGroup.dataset.for = current.id;
  host?.append(versionGroup);
  if (variants) {
    const variantGroup = createGroup(variants.label, variants.options, variants.current.id, (id) => variants.select(id));
    variantGroup.classList.add('is-variants');
    variants.onChange(({ id }) => press(variantGroup, id));
    host?.append(variantGroup);
  }
}

function createGroup(
  label: string,
  options: readonly { id: string; label: string }[],
  selected: string,
  onPick: (id: string, button: HTMLButtonElement) => void,
): HTMLElement {
  const group = document.createElement('div');
  group.className = 'version-switcher';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  for (const option of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = option.label;
    button.dataset.id = option.id;
    button.addEventListener('click', () => onPick(option.id, button));
    group.append(button);
  }
  press(group, selected);
  return group;
}

function press(group: HTMLElement, id: string): void {
  for (const button of group.querySelectorAll<HTMLElement>('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.id === id));
  }
}

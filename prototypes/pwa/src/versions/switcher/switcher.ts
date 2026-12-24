/** 비교가 끝나면 지울 버전 전환 버튼. 지우는 방법은 docs/development.md에 있다. */
import './switcher.css';
import { changeVersion, type Version, versions } from './versions';

/** 버전마다 버튼을 넣을 메인 화면의 자리. 그 요소의 맨 끝에 붙는다. */
const hosts: Record<Version['id'], string> = {
  current: '#home-view .view-main',
  library: '.lib-home-intro',
  timeline: '.tl-intro',
  quick: '.qk-top',
};

export function mountSwitcher(current: Version): void {
  const group = document.createElement('div');
  group.className = 'version-switcher';
  group.dataset.for = current.id;
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', '테스트용 버전 전환');
  for (const { id, label } of versions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-pressed', String(id === current.id));
    button.addEventListener('click', () => {
      if (id !== current.id && !changeVersion(id)) {
        button.textContent = '저장 불가';
      }
    });
    group.append(button);
  }
  document.querySelector(hosts[current.id])?.append(group);
}

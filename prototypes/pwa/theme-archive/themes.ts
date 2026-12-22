import {
  BookOpen, Camera, Check, Clapperboard, createElement, Gamepad2, Layers,
  Music, Orbit, Palette, Plane, RadioTower, Star, Theater, Trophy, Tv, type IconNode,
} from 'lucide';

const icons: Record<string, IconNode> = {
  '🎬': Clapperboard, '📺': Tv, '🎨': Palette, '📚': BookOpen, '🎮': Gamepad2,
  '📡': RadioTower, '🎵': Music, '🎭': Theater, '🏆': Trophy, '📷': Camera,
  '✈️': Plane, '⭐': Star,
};

export function addCategoryIcon(container: Element, emoji: string): void {
  const original = document.createElement('span');
  original.className = 'original-icon';
  original.textContent = emoji;
  container.setAttribute('data-icon', emoji);
  container.append(original, createElement(icons[emoji] ?? Star, { 'aria-hidden': 'true' }));
}

const themes = [
  ['folder', '컬러 폴더', '파스텔 색으로 구분하는 폴더 그리드'],
  ['cinema', '심야극장', '어두운 배경과 티켓형 카드'],
  ['glass', '글래스 모던', '반투명 글래스 카드와 부드러운 블러'],
  ['mono', '모노 에디토리얼', '고대비 흑백과 정돈된 매거진 타이포'],
  ['cozy', '코지 스튜디오', '따뜻한 크림·테라코타 뉴트럴 톤'],
] as const;

export function initThemes(): void {
  const key = 'my-archive:theme:v1';
  const dialog = document.querySelector<HTMLDialogElement>('#theme-dialog')!;
  const trigger = document.querySelector<HTMLButtonElement>('#theme-button')!;
  const options = document.querySelector('#theme-options')!;
  trigger.prepend(createElement(Layers, { width: 18, height: 18, 'aria-hidden': 'true' }));
  document.querySelector('.archive-brand')!.prepend(createElement(Orbit, { width: 19, height: 19 }));

  function apply(id: string) {
    document.documentElement.dataset.theme = id;
    const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = background;
    for (const button of options.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.value === id));
    }
  }

  for (const [id, title, description] of themes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.value = id;
    button.innerHTML = `<span class="theme-preview" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <span><strong>${title}</strong><small>${description}</small></span>`;
    button.append(createElement(Check, { width: 18, height: 18, 'aria-hidden': 'true' }));
    button.onclick = () => {
      apply(id);
      try { localStorage.setItem(key, id); } catch { /* Keep the preview for this session. */ }
      dialog.close();
    };
    options.append(button);
  }

  let saved: string | null = null;
  try { saved = localStorage.getItem(key); } catch { /* Storage is optional. */ }
  apply(themes.find(([id]) => id === saved)?.[0] ?? 'folder');
  trigger.onclick = () => {
    dialog.showModal();
    options.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  };
  document.querySelector<HTMLButtonElement>('#close-theme')!.onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  };
}

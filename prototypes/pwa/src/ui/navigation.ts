/** 홈·목록·상세 화면 전환과, 큰 제목이 가려지면 상단에 작은 제목을 띄우는 처리. */
import { requireElement } from './dom';
import { syncStatusBarColor } from './statusBar';

const viewIds = {
  home: 'home-view',
  list: 'movie-list-view',
  detail: 'record-detail-view',
} as const;

type ViewName = keyof typeof viewIds;
const depth: ViewName[] = ['home', 'list', 'detail'];
let current: ViewName = 'home';

/** 화면이 바뀐 뒤 끝나는 Promise를 돌려준다. 새 화면의 요소에 초점을 줄 때는 이를 기다린다. */
export async function showView(view: ViewName, scrollY = 0): Promise<void> {
  if (view === current) {
    window.scrollTo(0, scrollY);
    return;
  }
  const direction = depth.indexOf(view) > depth.indexOf(current) ? 'push' : 'pop';
  current = view;
  const update = (): void => {
    for (const [name, id] of Object.entries(viewIds)) {
      requireElement(id).hidden = name !== view;
    }
    window.scrollTo(0, scrollY);
    syncStatusBarColor();
  };
  if (!document.startViewTransition) {
    update();
    return;
  }
  document.documentElement.dataset.nav = direction;
  const transition = document.startViewTransition(update);
  // 전환 중에 다른 화면으로 가면 앞선 움직임만 취소된다.
  transition.ready.catch(() => {});
  await transition.updateCallbackDone;
}

export function initLargeTitles(): void {
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, boundingClientRect } of entries) {
      const isHidden = boundingClientRect.width === 0;
      target.closest('.view')?.classList.toggle('is-title-scrolled', !isIntersecting && !isHidden);
    }
  }, { rootMargin: '-64px 0px 0px' });
  for (const title of document.querySelectorAll('.large-title')) {
    observer.observe(title);
  }
}

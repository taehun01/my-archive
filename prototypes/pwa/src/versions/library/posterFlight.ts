/** 화면이 바뀔 때 누른 포스터가 다음 화면의 자리로 날아가는 움직임.
    View Transitions를 쓰면 큰 포스터가 있는 화면에서 WebKit이 페이지를 꺼뜨려서 직접 움직인다. */
import { h, reducedMotion } from '../../shared/dom';

const TIMING = { duration: 420, easing: 'cubic-bezier(0.3, 1.12, 0.4, 1)' };

/** update로 화면을 screen으로 바꾼 뒤, 거기서 찾은 포스터 자리로 이어지게 한다. */
export function flyPoster(
  from: HTMLElement | null, update: () => void, screen: HTMLElement, findTarget: () => HTMLElement | null,
): void {
  if (reducedMotion.matches) {
    update();
    return;
  }
  const start = from?.getBoundingClientRect();
  const copy = from?.cloneNode(true) as HTMLElement | undefined;
  update();
  screen.animate({ opacity: [0, 1] }, { duration: 240, easing: 'ease-out' });
  const target = copy ? findTarget() : null;
  const end = target?.getBoundingClientRect();
  if (!start || !copy || !target || !end || start.width === 0 || end.width === 0 || end.bottom < 0 || end.top > window.innerHeight) {
    return;
  }
  copy.removeAttribute('data-id');
  const layer = h('div', { class: 'lib-flight', 'aria-hidden': 'true' }, copy);
  layer.style.cssText = `left: ${end.left}px; top: ${end.top}px; width: ${end.width}px`;
  document.body.append(layer);
  target.style.visibility = 'hidden';
  const flight = layer.animate({
    transform: [`translate(${start.left - end.left}px, ${start.top - end.top}px) scale(${start.width / end.width})`, 'none'],
  }, TIMING);
  void flight.finished.catch(() => {}).then(() => {
    target.style.visibility = '';
    layer.remove();
  });
}

/** 화면이 바뀔 때 누른 포스터가 다음 화면의 자리로 날아가는 움직임.
    View Transitions를 쓰면 큰 포스터가 있는 화면에서 WebKit이 페이지를 꺼뜨려서 직접 움직인다. */
import { h, reducedMotion } from '../shared/dom';

const TIMING = { duration: 420, easing: 'cubic-bezier(0.3, 1.12, 0.4, 1)' };

let landing: Promise<void> | null = null;
let flight: Animation | undefined;
let flown: HTMLImageElement | null = null;

/** 포스터가 날아가는 중인지. 무거운 일은 whenLanded 뒤로 미뤄야 아이폰에서 끊기지 않는다. */
export function isFlying(): boolean {
  return landing !== null;
}

/** 날아가는 포스터의 이미지. 이미 받아 둔 것이라 기다리지 않고 쓸 수 있다. */
export function getFlyingImage(): HTMLImageElement | null {
  return isFlying() && flown?.complete && flown.naturalWidth > 0 ? flown : null;
}

export function whenLanded(): Promise<void> {
  return landing ?? Promise.resolve();
}

/** update로 화면을 바꾼 뒤, 거기서 찾은 포스터 자리로 이어지게 한다. */
export function flyPoster(from: HTMLElement | null, update: () => void, findTarget: () => HTMLElement | null): void {
  if (reducedMotion.matches) {
    update();
    return;
  }
  const start = from?.getBoundingClientRect();
  const copy = from ? copyPoster(from) : null;
  // 앞의 움직임이 끝나기 전에 또 옮기면 앞의 것은 바로 끝낸다.
  flight?.finish();
  let land = (): void => {};
  const current = new Promise<void>((resolve) => { land = resolve; });
  landing = current;
  flown = from?.querySelector('img') ?? null;
  update();

  // 화면 전체의 opacity를 바꾸면 그 안을 매번 다시 합쳐야 해서, 바탕색 한 장을 덮었다가 걷는다.
  const veil = h('div', { class: 'lib-veil', 'aria-hidden': 'true' });
  document.body.append(veil);
  const reveal = veil.animate({ opacity: [1, 0] }, { duration: 130, easing: 'ease-out', fill: 'forwards' });
  void reveal.finished.then(() => veil.remove());

  const target = copy ? findTarget() : null;
  // 큰 포스터의 기울기는 다음 장면에야 스크롤에 맞으므로 기울지 않는 칸으로 자리를 잰다.
  const end = (target?.closest('.lib-flow-track > li') ?? target)?.getBoundingClientRect();
  let clear = (): void => {};
  let moving = reveal;
  if (start && copy && target && end && start.width > 0 && end.width > 0 && end.bottom >= 0 && end.top <= window.innerHeight) {
    const small = copy.querySelector('img');
    if (small?.currentSrc && end.width > start.width) {
      // 큰 이미지를 받고 푸는 동안 자리가 비지 않게 누른 이미지를 밑에 깐다.
      target.style.background = `center / cover no-repeat url(${JSON.stringify(small.currentSrc)})`;
    }
    const layer = h('div', { class: 'lib-flight', 'aria-hidden': 'true' }, copy);
    layer.style.cssText = `left: ${end.left}px; top: ${end.top}px; width: ${end.width}px`;
    document.body.append(layer);
    target.style.visibility = 'hidden';
    moving = layer.animate({
      transform: [`translate(${start.left - end.left}px, ${start.top - end.top}px) scale(${start.width / end.width})`, 'none'],
    }, { ...TIMING, fill: 'forwards' });
    clear = () => {
      target.style.visibility = '';
      layer.remove();
    };
  }
  flight = moving;
  void moving.finished.then(() => {
    clear();
    if (landing === current) {
      landing = null;
      flown = null;
    }
    land();
  });
}

function copyPoster(from: HTMLElement): HTMLElement {
  const copy = from.cloneNode(true) as HTMLElement;
  copy.removeAttribute('data-id');
  copy.style.visibility = '';
  const image = copy.querySelector('img');
  const original = from.querySelector('img');
  if (image && original) {
    // 복사한 이미지가 첫 장면부터 보이게 한다.
    image.decoding = 'sync';
    image.loading = 'eager';
    image.src = original.currentSrc || original.src;
  }
  return copy;
}

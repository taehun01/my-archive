/** 화면 요소를 만드는 도우미. index.html 없이 코드로 화면을 만드는 새 버전들이 쓴다. */
type Child = Node | string | null | undefined | false;

interface Props {
  class?: string;
  [name: string]: unknown;
}

/** on으로 시작하면 이벤트, 요소에 있는 속성은 그대로, 나머지는 attribute로 넣는다. null과 undefined는 건너뛴다. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null) {
      continue;
    }
    if (name === 'class') {
      element.className = String(value);
    } else if (name.startsWith('on')) {
      element.addEventListener(name.slice(2), value as EventListener);
    } else if (name.startsWith('aria-') || name.startsWith('data-') || !(name in element)) {
      element.setAttribute(name, String(value));
    } else {
      (element as unknown as Record<string, unknown>)[name] = value;
    }
  }
  if (tag === 'button' && props.type === undefined) {
    (element as HTMLButtonElement).type = 'button';
  }
  element.append(...children.filter((child): child is Node | string => Boolean(child)));
  return element;
}

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** 바탕색을 상태 막대와 스크롤 여백에도 맞춘다. */
export function setPageColor(color: string, scheme: 'light' | 'dark'): void {
  document.documentElement.style.backgroundColor = color;
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = color;
  document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!.content = scheme;
}

/** 한글 조합 중에 누른 Enter는 검색이나 저장으로 보지 않는다. */
export function isPlainEnter(event: KeyboardEvent): boolean {
  return event.key === 'Enter' && !event.isComposing && event.keyCode !== 229;
}

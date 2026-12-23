/** index.html의 요소를 id로 찾는다. 없으면 앱을 시작할 때 바로 오류가 난다. */
export function requireElement<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`필수 화면 요소를 찾을 수 없습니다: #${id}`);
  }
  return element as T;
}

/** 오류 문구를 표시하고 관련 입력란을 표시한다. message가 null이면 모두 지운다. */
export function setError(
  errorElement: HTMLElement,
  message: string | null,
  ...inputs: HTMLInputElement[]
): void {
  errorElement.hidden = message === null;
  errorElement.textContent = message ?? '';
  for (const input of inputs) {
    if (message === null) {
      input.removeAttribute('aria-invalid');
    } else {
      input.setAttribute('aria-invalid', 'true');
    }
  }
}

const viewIds = {
  home: 'home-view',
  list: 'movie-list-view',
  detail: 'record-detail-view',
  form: 'record-form-view',
} as const;

export function showView(view: keyof typeof viewIds): void {
  for (const [name, id] of Object.entries(viewIds)) {
    requireElement(id).hidden = name !== view;
  }
  window.scrollTo(0, 0);
}

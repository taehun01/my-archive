/** 상태 막대와 스크롤바 뒤를 지금 화면의 배경색에 맞춘다. 화면이나 배경을 바꾼 뒤 부른다. */
export function syncStatusBarColor(): void {
  const root = document.documentElement;
  const view = document.querySelector('.view:not([hidden])')!;
  const hasPoster = view.querySelector('.poster-backdrop img') !== null;
  root.style.backgroundColor = hasPoster
    ? '' // record-detail.css에서 정한 어두운 색을 쓴다.
    : getComputedStyle(view.querySelector('.view-backdrop')!).backgroundColor;
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = getComputedStyle(root).backgroundColor;
}

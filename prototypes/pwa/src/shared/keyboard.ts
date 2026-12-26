/** 화면 키보드가 아래에서 가린 높이를 --kb에 넣는다. 아래에 붙은 버튼은 이만큼 올라간다. */
export function trackKeyboard(): void {
  const viewport = window.visualViewport;
  if (!viewport) {
    return;
  }
  let shown = 0;
  const update = (): void => {
    // 손가락으로 화면을 확대한 때는 키보드로 보지 않는다.
    const covered = viewport.scale > 1.01 ? 0 : window.innerHeight - viewport.height - viewport.offsetTop;
    const height = covered > 80 ? covered : 0;
    // --kb를 넣으면 화면 전체의 스타일을 다시 계산하므로 바뀔 때만 넣는다.
    if (height === shown) {
      return;
    }
    shown = height;
    document.documentElement.style.setProperty('--kb', `${height}px`);
    document.documentElement.classList.toggle('is-keyboard-open', height > 0);
  };
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
}

/** 유리 버튼을 누르면 부풀고, 손가락을 따라 조금 늘어나며, 닿은 곳이 밝아진다. */
export function initGlassPress(): void {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  document.addEventListener('pointerdown', (event) => {
    const glass = (event.target as Element).closest<HTMLElement>('.glass-press');
    if (!glass || !event.isPrimary) {
      return;
    }
    const rect = glass.getBoundingClientRect();
    const listeners = new AbortController();
    const { signal } = listeners;

    const follow = ({ clientX, clientY }: PointerEvent): void => {
      glass.style.setProperty('--glow-x', `${clientX - rect.left}px`);
      glass.style.setProperty('--glow-y', `${clientY - rect.top}px`);
      if (reducedMotion.matches) {
        return;
      }
      const pull = (distance: number): number => Math.sign(distance) * Math.min(Math.abs(distance) * 0.1, 7);
      const x = pull(clientX - event.clientX);
      const y = pull(clientY - event.clientY);
      // 넓은 바는 같은 비율로 키우면 과하므로 늘어나는 길이를 기준으로 한다.
      const growX = 1 + (6 + Math.abs(x)) / rect.width;
      const growY = 1 + (6 + Math.abs(y)) / rect.height;
      glass.style.scale = `${growX} ${growY}`;
      glass.style.translate = `${x}px ${y}px`;
    };
    const release = (): void => {
      listeners.abort();
      glass.classList.remove('is-pressed');
      glass.style.scale = '';
      glass.style.translate = '';
    };

    glass.classList.add('is-pressed');
    follow(event);
    window.addEventListener('pointermove', follow, { signal });
    window.addEventListener('pointerup', release, { signal });
    window.addEventListener('pointercancel', release, { signal });
  });
}

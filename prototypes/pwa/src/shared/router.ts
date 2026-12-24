/** 화면 이동을 브라우저 기록에 남겨 뒤로 가기와 아이폰의 가장자리 밀기로 돌아오게 한다. */
interface Entry<Route> {
  /** 다른 화면 버전이 있던 때의 이동 기록을 거른다. */
  version: string;
  depth: number;
  route: Route;
}

type Direction = 'push' | 'pop' | 'none';

export class Router<Route> {
  current: Route;
  private depth = 0;
  private readonly version: string;
  private readonly home: Route;
  private readonly render: (route: Route, direction: Direction, scrollY: number) => void;
  private readonly scrolls = new Map<number, number>();

  /** direction이 none이면 움직임 없이 바꾼다. */
  constructor(version: string, home: Route, render: (route: Route, direction: Direction, scrollY: number) => void) {
    this.version = version;
    this.home = home;
    this.render = render;
    this.current = home;
    history.scrollRestoration = 'manual';
    window.addEventListener('popstate', (event) => {
      const { route, depth } = this.read(event.state);
      const direction = depth < this.depth ? 'pop' : 'push';
      this.scrolls.set(this.depth, window.scrollY);
      this.depth = depth;
      this.current = route;
      // iOS가 밀기 동작으로 이미 화면을 옮겼으면 움직임을 겹치지 않는다.
      const isAnimated = (event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition;
      this.render(route, isAnimated ? 'none' : direction, this.scrolls.get(depth) ?? 0);
    });
  }

  /** 새로고침했으면 보던 화면을 이어서 연다. */
  start(): void {
    const { route, depth } = this.read(history.state);
    this.depth = depth;
    this.current = route;
    this.write('replaceState');
    this.render(route, 'none', 0);
  }

  go(route: Route): void {
    this.scrolls.set(this.depth, window.scrollY);
    this.depth += 1;
    this.current = route;
    this.write('pushState');
    this.render(route, 'push', 0);
  }

  /** 지금 화면의 주소 정보만 바꾼다. */
  replace(route: Route): void {
    this.current = route;
    this.write('replaceState');
  }

  back(): void {
    if (this.depth > 0) {
      history.back();
    } else {
      this.replace(this.home);
      this.render(this.home, 'pop', 0);
    }
  }

  private write(method: 'pushState' | 'replaceState'): void {
    history[method]({ version: this.version, depth: this.depth, route: this.current } satisfies Entry<Route>, '');
  }

  private read(state: unknown): { route: Route; depth: number } {
    const entry = state as Partial<Entry<Route>> | null;
    return entry?.version === this.version && entry.route !== undefined
      ? { route: entry.route, depth: entry.depth ?? 0 }
      : { route: this.home, depth: 0 };
  }
}

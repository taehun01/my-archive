/** 한 버전 안에서 고르는 모습(서재의 스타일, 타임라인의 보기). 고른 값은 기록과 따로 저장한다. */
export interface Variant {
  /** 저장하는 값이라 바꾸지 않는다. */
  id: string;
  label: string;
}

/** 전환 버튼이 쓰는 부분. */
export interface VariantPicker {
  readonly label: string;
  readonly options: readonly Variant[];
  readonly current: Variant;
  onChange(listener: (option: Variant) => void): void;
  select(id: string): void;
}

export class VariantChoice<T extends Variant> implements VariantPicker {
  readonly label: string;
  readonly options: readonly T[];
  private readonly key: string;
  private readonly listeners = new Set<(option: T) => void>();
  private selected: T;

  constructor(key: string, label: string, options: readonly T[]) {
    this.key = key;
    this.label = label;
    this.options = options;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(key);
    } catch {
      // 저장소를 쓸 수 없으면 첫 번째를 쓴다.
    }
    this.selected = options.find(({ id }) => id === saved) ?? options[0];
  }

  get current(): T {
    return this.selected;
  }

  onChange(listener: (option: T) => void): void {
    this.listeners.add(listener);
  }

  select(id: string): void {
    const option = this.options.find((item) => item.id === id);
    if (!option || option === this.selected) {
      return;
    }
    this.selected = option;
    try {
      localStorage.setItem(this.key, id);
    } catch {
      // 저장하지 못해도 지금 화면에는 적용된다.
    }
    for (const listener of this.listeners) {
      listener(option);
    }
  }
}

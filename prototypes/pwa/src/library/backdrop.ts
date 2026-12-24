/** 가운데 온 작품의 색으로 바뀌는 그라데이션 배경. 모양은 styles/backdrop.css에 있다. */
import { h, setPageColor } from '../shared/dom';
import { getIconColor } from '../services/iconColors';
import { getRecordPosterUrl } from '../services/workDetails';
import type { ArchiveRecord, Category } from '../types/record';
import { type BackdropColors, fromColor, readPosterColors } from './posterColors';

/** 기록이 없을 때와 첫 색을 읽기 전의 무채색. index.html의 바탕색과 --bg가 이 중 base와 같다. */
const NEUTRAL: BackdropColors = { first: '#3a3a3d', second: '#2b2b2e', base: '#141416' };

/** 옆 작품의 색을 미리 읽어 두어 넘기자마자 배경이 바뀌게 한다. */
export function preloadBackdrop(record: ArchiveRecord): void {
  const url = getRecordPosterUrl(record);
  if (url) {
    void readPosterColors(url);
  }
}

export class Backdrop {
  readonly element = h('div', { class: 'lib-backdrop', 'aria-hidden': 'true' });
  private colors = NEUTRAL;
  private recordId: string | undefined;

  /** 잔광처럼 그라데이션을 쓰지 않는 스타일에서는 상태 막대 색을 건드리지 않는다. */
  applyPageColor(): void {
    if (document.documentElement.dataset.look === 'gradient') {
      setPageColor(this.colors.base);
    }
  }

  async show(record: ArchiveRecord | undefined, category?: Category): Promise<void> {
    this.recordId = record?.id;
    const url = record && getRecordPosterUrl(record);
    const colors = url ? await readPosterColors(url) : null;
    // 색을 읽는 사이에 다른 작품으로 넘어갔으면 버린다.
    if (record?.id !== this.recordId) {
      return;
    }
    this.colors = colors ?? (category ? fromColor(getIconColor(category.icon, category.color).color) : NEUTRAL);
    // 넓은 화면은 스크롤바 자리까지 이어지도록 html에, 아이폰은 고정된 요소에 그린다.
    for (const { style } of [document.documentElement, this.element]) {
      style.setProperty('--mesh-1', this.colors.first);
      style.setProperty('--mesh-2', this.colors.second);
      style.setProperty('--mesh-base', this.colors.base);
    }
    document.documentElement.style.setProperty('--tone', this.colors.base);
    this.applyPageColor();
  }
}

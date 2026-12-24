/** 포스터를 크게 흐려 화면 뒤에 비추는 빛. 홈과 상세 화면이 함께 쓰고, 모습은 styles/glow.css에 있다. */
import type { Archive } from '../shared/archive';
import { h } from '../shared/dom';
import { getIconColor } from '../services/iconColors';
import { getRecordPosterUrl } from '../services/workDetails';
import type { ArchiveRecord } from '../types/record';

/** 옆 작품의 이미지를 미리 받아 두어 넘기자마자 빛이 바뀌게 한다. */
export function preloadGlow(record: ArchiveRecord): void {
  const url = getRecordPosterUrl(record);
  if (url) {
    new Image().src = url;
  }
}

export class PosterGlow {
  readonly element = h('div', { class: 'lib-glow', 'aria-hidden': 'true' });
  private readonly archive: Archive;
  private shown: ArchiveRecord | undefined;

  constructor(archive: Archive) {
    this.archive = archive;
  }

  clear(): void {
    this.shown = undefined;
    this.element.replaceChildren();
  }

  async show(record: ArchiveRecord): Promise<void> {
    this.shown = record;
    const url = getRecordPosterUrl(record);
    const { icon, color } = this.archive.getCategory(record.categoryId);
    const light = h('div', {});
    light.style.background = getIconColor(icon, color).color;
    if (url) {
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
        light.style.background = `center / cover url("${url}")`;
      } catch {
        // 이미지를 받지 못하면 카테고리 색을 비춘다.
      }
    }
    // 이미지를 받는 사이에 다른 작품으로 넘어갔으면 버린다.
    if (this.shown === record) {
      // 앞의 빛 위로 새 빛이 스며든 뒤 앞의 것을 지운다.
      this.element.replaceChildren(...[this.element.lastElementChild, light].filter((item) => item !== null));
    }
  }
}

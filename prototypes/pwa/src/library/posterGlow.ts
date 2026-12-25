/** 포스터를 크게 흐려 화면 뒤에 비추는 빛. 홈과 상세 화면이 함께 쓴다.
    CSS filter로 흐리면 아이폰이 화면을 그릴 때마다 다시 계산해 끊기므로, 작은 캔버스에 한 번만 그려 늘린다. */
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

/** 빛의 높이와 바깥으로 넘치는 폭(px). styles/glow.css와 같아야 한다. */
const HEIGHT = 860;
const SPILL = 60;
/** 이만큼(px)을 한 점으로 줄였다가 부드럽게 늘려 흐린다. */
const CELL = 110;

function createCanvas(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = h('canvas', { width, height });
  const context = canvas.getContext('2d');
  if (context) {
    context.imageSmoothingQuality = 'high';
    draw(context);
  }
  return canvas;
}

function fill(context: CanvasRenderingContext2D, mode: GlobalCompositeOperation, style: string | CanvasGradient): void {
  context.globalAlpha = 1;
  context.globalCompositeOperation = mode;
  context.fillStyle = style;
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
}

/** 다른 서버의 이미지는 픽셀을 읽을 수 없어 겹쳐 그리기만으로 만든다. */
function drawLight(source: HTMLImageElement | string): HTMLCanvasElement {
  const width = Math.max(3, Math.round((window.innerWidth + SPILL * 2) / CELL));
  const height = Math.round((HEIGHT + SPILL * 2) / CELL);
  // 한 번에 줄이면 몇 점만 뽑혀 색이 튀므로 중간 크기를 거친다.
  const cover = createCanvas(width * 8, height * 8, (context) => {
    if (typeof source === 'string') {
      fill(context, 'source-over', source);
      return;
    }
    const { width: w, height: t } = context.canvas;
    const scale = Math.max(w / source.naturalWidth, t / source.naturalHeight);
    const [dw, dh] = [source.naturalWidth * scale, source.naturalHeight * scale];
    context.drawImage(source, (w - dw) / 2, (t - dh) / 2, dw, dh);
  });
  let light = cover;
  for (const size of [4, 2, 1, 2, 4, 8]) {
    const from = light;
    light = createCanvas(width * size, height * size, (context) => context.drawImage(from, 0, 0, width * size, height * size));
  }

  // 대비를 줄이고 채도를 올려 어두운 포스터도 빛나고, 밝은 포스터에서도 글자가 읽히게 한다.
  // 결과 = 밝기 × (1.2 × 색 + 0.25 - 0.7 × 명도)
  const brightness = Number(getComputedStyle(document.documentElement).getPropertyValue('--glow-light')) || 0.44;
  const gray = (amount: number): string => `rgb(${Array(3).fill(Math.round(amount * 255)).join(' ')})`;
  const luminance = createCanvas(light.width, light.height, (context) => {
    context.drawImage(light, 0, 0);
    fill(context, 'saturation', '#808080');
    fill(context, 'multiply', gray(0.7 * brightness));
  });
  return createCanvas(light.width, light.height, (context) => {
    context.drawImage(light, 0, 0);
    fill(context, 'multiply', gray(1.2 * brightness));
    fill(context, 'lighter', gray(0.25 * brightness));
    context.globalCompositeOperation = 'difference';
    context.drawImage(luminance, 0, 0);
    // 아래쪽은 바탕으로 스며든다.
    const fade = context.createLinearGradient(0, 0, 0, light.height);
    fade.addColorStop((SPILL + HEIGHT * 0.58) / (HEIGHT + SPILL * 2), '#000');
    fade.addColorStop((SPILL + HEIGHT) / (HEIGHT + SPILL * 2), 'transparent');
    fill(context, 'destination-in', fade);
  });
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
    let source: HTMLImageElement | string = getIconColor(icon, color).color;
    if (url) {
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
        source = image;
      } catch {
        // 이미지를 받지 못하면 카테고리 색을 비춘다.
      }
    }
    // 이미지를 받는 사이에 다른 작품으로 넘어갔으면 버린다.
    if (this.shown === record) {
      // 앞의 빛 위로 새 빛이 스며든 뒤 앞의 것을 지운다.
      this.element.replaceChildren(...[this.element.lastElementChild, drawLight(source)].filter((item) => item !== null));
    }
  }
}

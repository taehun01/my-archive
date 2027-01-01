/** 포스터를 크게 흐려 화면 뒤에 비추는 빛. 홈과 상세 화면이 함께 쓴다.
    CSS filter로 흐리면 아이폰이 화면을 그릴 때마다 다시 계산해 끊기므로, 작은 캔버스에 한 번만 그려 늘린다. */
import type { Archive } from '../shared/archive';
import { h, reducedMotion } from '../shared/dom';
import { getIconColor } from '../services/iconColors';
import { getRecordPosterUrl } from '../services/workDetails';
import type { ArchiveRecord } from '../types/record';
import { getFlyingImage, isFlying, whenLanded } from './posterFlight';

/** 옆 작품의 이미지를 미리 받아 두어 넘기자마자 빛이 바뀌게 한다. */
export function preloadGlow(record: ArchiveRecord): void {
  const url = getRecordPosterUrl(record);
  if (url) {
    new Image().src = url;
  }
}

/** 빛의 높이와 바깥으로 넘치는 폭(px). styles/glow.css와 같아야 한다. */
const HEIGHT = 980;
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
    fade.addColorStop((SPILL + HEIGHT * 0.63) / (HEIGHT + SPILL * 2), '#000');
    fade.addColorStop((SPILL + HEIGHT) / (HEIGHT + SPILL * 2), 'transparent');
    fill(context, 'destination-in', fade);
  });
}

/** 최근에 그린 빛. 홈에서 본 작품을 열면 기다리지 않고 바로 비춘다. */
const lights = new Map<string, HTMLCanvasElement>();
const LIGHT_COUNT = 20;

function keepLight(key: string, light: HTMLCanvasElement): void {
  lights.set(key, light);
  if (lights.size > LIGHT_COUNT) {
    lights.delete(lights.keys().next().value!);
  }
}

function getLightKey(source: string): string {
  return `${source} ${window.innerWidth}`;
}

async function prepareLight(url: string | null | undefined): Promise<void> {
  if (!url || lights.has(getLightKey(url))) {
    return;
  }
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    keepLight(getLightKey(url), drawLight(image));
  } catch {
    // 미리 그리지 못하면 볼 때 다시 그린다.
  }
}

export class PosterGlow {
  readonly element = h('div', { class: 'lib-glow', 'aria-hidden': 'true' });
  private readonly archive: Archive;
  private shown: ArchiveRecord | undefined;
  /** 지금 비추는 빛. 같은 빛은 다시 그리지 않는다. */
  private shownKey: string | undefined;

  constructor(archive: Archive) {
    this.archive = archive;
  }

  clear(): void {
    this.shown = undefined;
    this.shownKey = undefined;
    this.element.replaceChildren();
  }

  /** neighbors의 빛은 미리 그려 두어 넘기자마자 비춘다. */
  async show(record: ArchiveRecord, neighbors: readonly ArchiveRecord[], isBusy: () => boolean): Promise<void> {
    await this.light(record);
    for (const neighbor of neighbors) {
      await whenLanded();
      // 넘기는 움직임에 끼어들지 않게 한 장씩 쉬어 가며 그린다.
      await new Promise((resolve) => { setTimeout(resolve, 120); });
      if (this.shown !== record || isBusy()) {
        return;
      }
      await prepareLight(getRecordPosterUrl(neighbor));
    }
  }

  private async light(record: ArchiveRecord): Promise<void> {
    this.shown = record;
    const url = getRecordPosterUrl(record);
    const { icon, color } = this.archive.getCategory(record.categoryId);
    let source: HTMLImageElement | string = getIconColor(icon, color).color;
    const key = getLightKey(url ?? source);
    if (key === this.shownKey) {
      return;
    }
    const kept = lights.get(key);
    if (kept) {
      this.put(createCanvas(kept.width, kept.height, (context) => context.drawImage(kept, 0, 0)), key);
      return;
    }
    // 작품을 열 때는 누른 포스터로 바로 그려 새 화면과 함께 나타나게 한다.
    const ready = isFlying() ? (url ? getFlyingImage() : source) : null;
    if (ready) {
      const light = drawLight(ready);
      keepLight(key, light);
      this.put(light, key);
      return;
    }
    if (isFlying()) {
      // 앞서 보던 작품의 빛이 남아 있지 않게 한다.
      this.shownKey = undefined;
      this.element.replaceChildren();
    }
    let isDrawable = true;
    if (url) {
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
        source = image;
      } catch {
        // 이미지를 받지 못하면 카테고리 색을 비춘다.
        isDrawable = false;
      }
    }
    await whenLanded();
    // 이미지를 받는 사이에 다른 작품으로 넘어갔으면 버린다.
    if (this.shown === record) {
      const light = drawLight(source);
      if (isDrawable) {
        keepLight(key, light);
      }
      this.put(light, isDrawable ? key : undefined);
    }
  }

  /** 앞의 빛 위로 새 빛이 스며든다. 화면이 바뀌는 중이면 처음부터 비춘다. */
  private put(light: HTMLCanvasElement, key: string | undefined): void {
    this.shownKey = key;
    if (isFlying() || reducedMotion.matches) {
      this.element.replaceChildren(light);
      return;
    }
    // 앞의 빛을 뺐다 넣으면 깜박이므로 그대로 두고, 새 빛이 다 덮은 뒤에 걷는다.
    const before = [...this.element.children];
    this.element.append(light);
    void light.animate({ opacity: [0, 1] }, { duration: 200, easing: 'ease-out' }).finished.then(() => {
      for (const old of before) {
        void old.animate({ opacity: [1, 0] }, { duration: 200, fill: 'forwards' }).finished.then(() => old.remove());
      }
    });
  }
}

/** 카드 하나의 바탕에 까는 작은 빛. 화면에 보일 때 한 번만 그린다. */
export function createSmallGlow(archive: Archive, record: ArchiveRecord): HTMLElement {
  const glow = h('span', { class: 'lib-small-glow', 'aria-hidden': 'true' });
  const { icon, color } = archive.getCategory(record.categoryId);
  const draw = (source: HTMLImageElement | string): void => glow.replaceChildren(drawLight(source));
  const url = getRecordPosterUrl(record);
  const fallback = getIconColor(icon, color).color;
  if (!url) {
    draw(fallback);
    return glow;
  }
  const image = new Image();
  image.src = url;
  void image.decode().then(() => whenLanded()).then(() => draw(image), () => draw(fallback));
  return glow;
}

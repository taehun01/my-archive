/**
 * PC Chrome·Edge에서만 유리 가장자리에 실제 굴절을 더한다.
 * backdrop-filter에 SVG 필터를 연결하는 방식이라 Safari에서는 동작하지 않고, 그때는 glass.css의 블러만 쓴다.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_BEND = 14; // px

/** 각 픽셀이 배경의 어느 쪽을 비출지 빨강(x)과 초록(y)에 담은 그림. 가장자리로 갈수록 안쪽을 비춘다. */
function drawBendMap(width: number, height: number, radius: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(width, height);
  const bezel = Math.min(18, height / 2);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const fromCenterX = x + 0.5 - width / 2;
      const fromCenterY = y + 0.5 - height / 2;
      const cornerX = Math.abs(fromCenterX) - (width / 2 - radius);
      const cornerY = Math.abs(fromCenterY) - (height / 2 - radius);
      const outsideX = Math.max(cornerX, 0);
      const outsideY = Math.max(cornerY, 0);
      const cornerLength = Math.hypot(outsideX, outsideY);
      const depth = radius - cornerLength - Math.min(Math.max(cornerX, cornerY), 0);
      const edge = Math.min(1, Math.max(0, 1 - depth / bezel));
      const bend = 1 - Math.sqrt(1 - edge * edge);
      const [normalX, normalY] = cornerLength > 0
        ? [outsideX / cornerLength, outsideY / cornerLength]
        : cornerX > cornerY ? [1, 0] : [0, 1];
      const index = (y * width + x) * 4;
      image.data[index] = 128 - Math.sign(fromCenterX) * normalX * bend * 127;
      image.data[index + 1] = 128 - Math.sign(fromCenterY) * normalY * bend * 127;
      image.data[index + 2] = 128;
      image.data[index + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

function createSvg<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }
  return element;
}

export function initGlassLens(): void {
  if (!('userAgentData' in navigator)) {
    return;
  }
  const defs = createSvg('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' });
  document.body.append(defs);
  const filters = new Map<Element, SVGFilterElement>();

  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const glass = target as HTMLElement;
      const width = glass.offsetWidth;
      const height = glass.offsetHeight;
      if (width === 0 || height === 0) {
        continue;
      }
      const radius = Math.min(parseFloat(getComputedStyle(glass).borderTopLeftRadius) || 0, width / 2, height / 2);
      // 크기가 바뀔 때마다 id를 새로 써야 브라우저가 필터를 다시 읽는다.
      const id = `glass-lens-${glass.id}-${width}x${height}`;
      const filter = createSvg('filter', {
        id, x: 0, y: 0, width, height, filterUnits: 'userSpaceOnUse',
        primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB',
      });
      filter.append(
        createSvg('feImage', { href: drawBendMap(width, height, radius), x: 0, y: 0, width, height, result: 'map' }),
        createSvg('feDisplacementMap', {
          in: 'SourceGraphic', in2: 'map', scale: MAX_BEND * 2, xChannelSelector: 'R', yChannelSelector: 'G',
        }),
      );
      filters.get(glass)?.remove();
      filters.set(glass, filter);
      defs.append(filter);
      glass.style.setProperty('--glass-lens', `blur(1.5px) url(#${id})`);
    }
  });
  for (const glass of document.querySelectorAll('.glass-lens')) {
    observer.observe(glass);
  }
}

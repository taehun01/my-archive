/** 고른 색을 흰 글자가 읽히는 밝기로 바꿔 메시 그라데이션 변수로 넣는다. 모양은 background.css에 있다. */
import type { ColorPair } from '../../../services/backgroundData';

const toLinear = (value: number): number => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const toGamma = (value: number): number => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

/** 눈에 보이는 밝기가 고르도록 OKLab 색 공간에서 밝기와 채도를 조절한다. */
function adjust(hex: string, isBase: boolean): string {
  const [r, g, b] = [1, 3, 5].map((start) => toLinear(parseInt(hex.slice(start, start + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const original = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const lightness = isBase ? 0.1 + original * 0.24 : 0.16 + original * 0.48;
  const greenRed = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const blueYellow = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const chroma = Math.hypot(greenRed, blueYellow);
  // 눌린 색은 생기를 더하고, 지나치게 튀는 색은 줄인다.
  const maxChroma = isBase ? 0.075 : 0.13;
  const scale = chroma > 0 ? Math.min(1.15, maxChroma / chroma) : 1;
  const [a, c] = [greenRed * scale, blueYellow * scale];

  const l2 = (lightness + 0.3963377774 * a + 0.2158037573 * c) ** 3;
  const m2 = (lightness - 0.1055613458 * a - 0.0638541728 * c) ** 3;
  const s2 = (lightness - 0.0894841775 * a - 1.291485548 * c) ** 3;
  return '#' + [
    4.0767416621 * l2 - 3.3077115913 * m2 + 0.2309699292 * s2,
    -1.2684380046 * l2 + 2.6097574011 * m2 - 0.3413193965 * s2,
    -0.0041960863 * l2 - 0.7034186147 * m2 + 1.707614701 * s2,
  ].map((value) => Math.round(toGamma(Math.min(1, Math.max(0, value))) * 255).toString(16).padStart(2, '0')).join('');
}

/** 두 색의 중간색. 어둡게 바꿔 바탕으로 쓴다. */
function mix([first, second]: ColorPair): string {
  return '#' + [1, 3, 5].map((start) => {
    const [a, b] = [first, second].map((hex) => parseInt(hex.slice(start, start + 2), 16));
    return Math.round((a + b) / 2).toString(16).padStart(2, '0');
  }).join('');
}

export function applyMesh(element: HTMLElement, colors: ColorPair): void {
  element.style.setProperty('--mesh-1', adjust(colors[0], false));
  element.style.setProperty('--mesh-2', adjust(colors[1], false));
  element.style.setProperty('--mesh-base', adjust(mix(colors), true));
}

export function createSwatch(colors: ColorPair): HTMLElement {
  const swatch = document.createElement('span');
  swatch.className = 'mesh palette-swatch';
  applyMesh(swatch, colors);
  return swatch;
}

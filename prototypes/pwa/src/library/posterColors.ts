/** 포스터에서 두드러진 색 두 개를 뽑아, 흰 글자가 읽히는 밝기의 배경색으로 바꾼다. */
type Lab = readonly [lightness: number, a: number, b: number];

export interface BackdropColors {
  /** 왼쪽 위에서 번지는 색, 오른쪽 아래에서 번지는 색, 그 밑에 깔리는 어두운 색 (#rrggbb). */
  first: string;
  second: string;
  base: string;
}

const WIDTH = 24;
const HEIGHT = 36;
const HUE_STEPS = 24;

const toLinear = (value: number): number => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const toGamma = (value: number): number => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

/** 눈에 보이는 밝기와 색이 고르게 나뉘는 OKLab 색 공간으로 바꾼다. */
function toLab(red: number, green: number, blue: number): Lab {
  const [r, g, b] = [red, green, blue].map((value) => toLinear(value / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function toHex(lightness: number, chroma: number, hue: number): string {
  const [a, b] = [Math.cos(hue) * chroma, Math.sin(hue) * chroma];
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return '#' + [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((value) => Math.round(toGamma(Math.min(1, Math.max(0, value))) * 255).toString(16).padStart(2, '0')).join('');
}

/** 색마다 다른 원래 밝기는 버리고, 색감만 남겨 정해 둔 밝기에 맞춘다. */
function compose(hue: number, chroma: number, secondHue: number, secondChroma: number): BackdropColors {
  // 거의 흑백인 포스터에 없는 색을 입히지 않도록 옅은 색은 옅은 채로 둔다.
  const limit = (value: number, max: number): number => Math.min(max, value * 1.15);
  return {
    first: toHex(0.42, limit(chroma, 0.12), hue),
    second: toHex(0.36, limit(secondChroma, 0.11), secondHue),
    base: toHex(0.19, limit(chroma * 0.5, 0.024), hue),
  };
}

/** 색 하나로 만든다. 두 번째 색은 바로 옆 색을 쓴다. */
export function fromColor(hex: string): BackdropColors {
  const [, a, b] = toLab(...([1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)) as [number, number, number]));
  const [hue, chroma] = [Math.atan2(b, a), Math.hypot(a, b)];
  return compose(hue, chroma, hue - 0.6, chroma * 0.8);
}

function pickColors(pixels: Uint8ClampedArray): BackdropColors {
  const groups = Array.from({ length: HUE_STEPS }, () => ({ weight: 0, a: 0, b: 0 }));
  for (let index = 0; index < pixels.length; index += 4) {
    const [lightness, a, b] = toLab(pixels[index], pixels[index + 1], pixels[index + 2]);
    const chroma = Math.hypot(a, b);
    // 선명한 색을 앞세우고, 색이 잘 보이지 않는 아주 어둡거나 밝은 곳은 덜 센다.
    const weight = chroma * Math.min(1, lightness / 0.35) * Math.min(1, (1 - lightness) / 0.12);
    const group = groups[Math.floor(((Math.atan2(b, a) / (2 * Math.PI) + 1) % 1) * HUE_STEPS)];
    group.weight += weight;
    group.a += a * weight;
    group.b += b * weight;
  }
  // 이웃한 색을 함께 세어 경계에 걸친 색이 둘로 나뉘지 않게 한다.
  const around = (index: number): { weight: number; hue: number; chroma: number } => {
    const near = [-1, 0, 1].map((step) => groups[(index + step + HUE_STEPS) % HUE_STEPS]);
    const [weight, a, b] = (['weight', 'a', 'b'] as const).map((key) => near.reduce((sum, group) => sum + group[key], 0));
    return { weight, hue: Math.atan2(b, a), chroma: weight > 0 ? Math.hypot(a, b) / weight : 0 };
  };
  const candidates = groups.map((_, index) => around(index)).sort((x, y) => y.weight - x.weight);
  const [main] = candidates;
  const distance = (hue: number): number => Math.abs(Math.atan2(Math.sin(hue - main.hue), Math.cos(hue - main.hue)));
  const other = candidates.find(({ hue, weight }) => distance(hue) > 0.75 && weight > main.weight * 0.16);
  return other
    ? compose(main.hue, main.chroma, other.hue, other.chroma)
    : compose(main.hue, main.chroma, main.hue + 0.45, main.chroma * 0.75);
}

/** 색을 읽을 수 있는 작은 이미지 주소. */
function getReadableUrl(url: string): string {
  if (/^https:\/\/[^/]+\.kakaocdn\.net\//.test(url)) {
    return '/api/cover?url=' + encodeURIComponent(url);
  }
  // 화면에 띄운 이미지와 주소가 같으면 색을 읽을 수 없는 상태로 저장된 것을 돌려받을 수 있다.
  return url.replace(/^(https:\/\/image\.tmdb\.org\/t\/p\/)w\d+\//, '$1w92/');
}

const cache = new Map<string, Promise<BackdropColors | null>>();

/** 이미지를 받지 못하거나 색을 읽을 수 없으면 null을 돌려준다. */
export function readPosterColors(url: string): Promise<BackdropColors | null> {
  let colors = cache.get(url);
  if (!colors) {
    colors = read(url).catch(() => {
      cache.delete(url);
      return null;
    });
    cache.set(url, colors);
  }
  return colors;
}

async function read(url: string): Promise<BackdropColors> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = getReadableUrl(url);
  await image.decode();
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [WIDTH, HEIGHT];
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, WIDTH, HEIGHT);
  return pickColors(context.getImageData(0, 0, WIDTH, HEIGHT).data);
}

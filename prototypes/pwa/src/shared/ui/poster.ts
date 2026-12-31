/** 포스터. 화면 크기에 맞는 해상도를 고르고, 이미지가 없으면 정해 준 표지를 보여 준다. */
import '../styles/poster.css';
import { h } from '../dom';
import { getDetailEndpoint, getRecordPosterUrl, getWorkDetails } from '../../services/workDetails';
import type { MovieReference } from '../../types/movie';
import type { ArchiveRecord } from '../../types/record';

export interface PosterOptions {
  /** 보여 줄 폭(px). */
  width: number;
  /** 이미지가 없을 때 넣을 표지. */
  cover: () => Node;
  class?: string;
  eager?: boolean;
}

const TMDB_WIDTHS = [154, 185, 342, 500, 780];

/** 저장된 주소는 작은 이미지다. 크게 보여 줄 때만 더 큰 주소로 바꾼다. */
function getSizedUrl(url: string, width: number): string {
  const pixels = width * Math.min(devicePixelRatio, 3);
  const tmdb = /^(https:\/\/image\.tmdb\.org\/t\/p\/)w\d+(\/.+)$/.exec(url);
  if (tmdb) {
    return `${tmdb[1]}w${TMDB_WIDTHS.find((size) => size >= pixels * 0.8) ?? 780}${tmdb[2]}`;
  }
  if (pixels > 320 && /^https:\/\/image\.yes24\.com\/goods\/\d+\/L$/.test(url)) {
    return url.replace(/L$/, 'XL');
  }
  return url;
}

export function createPoster(url: string | null | undefined, options: PosterOptions): HTMLElement {
  const poster = h('span', { class: 'poster ' + (options.class ?? ''), 'aria-hidden': 'true' });
  setPoster(poster, url, options);
  return poster;
}

export function setPoster(poster: HTMLElement, url: string | null | undefined, { width, cover, eager }: PosterOptions): void {
  if (!url) {
    poster.dataset.state = 'cover';
    poster.replaceChildren(cover());
    return;
  }
  // 큰 이미지 → 저장된 이미지 → Steam 가로 이미지 순서로 시도한다.
  const candidates = [...new Set([
    getSizedUrl(url, width),
    url,
    ...(url.endsWith('/library_600x900.jpg') ? [url.replace('/library_600x900.jpg', '/header.jpg')] : []),
  ])];
  const image = h('img', { alt: '', decoding: 'async', loading: eager ? 'eager' : 'lazy', draggable: false });
  poster.dataset.state = 'loading';
  // 그사이 다른 포스터로 바뀌었으면 늦게 온 결과는 버린다.
  image.addEventListener('load', () => {
    if (image.parentElement === poster) {
      poster.dataset.state = 'image';
    }
  });
  image.addEventListener('error', () => {
    if (image.parentElement !== poster) {
      return;
    }
    const next = candidates.shift();
    if (next) {
      image.src = next;
    } else {
      poster.dataset.state = 'cover';
      poster.replaceChildren(cover());
    }
  });
  image.src = candidates.shift()!;
  if (image.complete && image.naturalWidth > 0) {
    // 이미 받아 둔 이미지는 서서히 나타내지 않고 바로 보인다.
    poster.dataset.state = 'image';
  }
  poster.replaceChildren(image);
}

const lookups = new WeakMap<Element, () => void>();
const observer = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (isIntersecting) {
      observer.unobserve(target);
      lookups.get(target)?.();
    }
  }
}, { rootMargin: '200px' });

/** 포스터를 저장하지 않은 예전 기록은 화면에 보일 때 작품 정보에서 찾는다. */
export function createRecordPoster(record: ArchiveRecord, options: PosterOptions): HTMLElement {
  const url = getRecordPosterUrl(record);
  const poster = createPoster(url, options);
  const { movie } = record;
  if (url === undefined && movie && getDetailEndpoint(movie)) {
    lookups.set(poster, () => void findPoster(movie).then((found) => {
      if (found) {
        setPoster(poster, found, options);
      }
    }));
    observer.observe(poster);
  }
  return poster;
}

async function findPoster(movie: MovieReference): Promise<string | null> {
  try {
    return (await getWorkDetails(movie)).posterUrl;
  } catch {
    return null;
  }
}

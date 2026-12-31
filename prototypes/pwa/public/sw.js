// @ts-check
/// <reference lib="webworker" />
/** 서비스 워커. 앱 화면과 본 포스터를 기기에 두어 바로 열리고 오프라인에서도 보이게 한다. 빌드를 거치지 않고 그대로 나간다. */

const worker = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));
const SHELL = 'shell-v1';
const HOME = new URL('./', worker.location.href).href;
const ASSETS = new URL('./assets/', HOME).href;

/** 포스터를 두는 곳과 장수. 책 표지는 CORS를 허용하지 않아 받은 것이 정상인지 알 수 없고, 저장 공간도 실제보다 크게 잡힌다. */
const POSTERS = [
  { host: /^image\.tmdb\.org$|\.steamstatic\.com$/, cache: 'posters-v1', limit: 400, isReadable: true },
  { host: /^image\.yes24\.com$/, cache: 'books-v2', limit: 100, isReadable: false },
];

worker.addEventListener('install', (event) => {
  event.waitUntil(refreshShell().then(() => worker.skipWaiting()));
});

worker.addEventListener('activate', (event) => {
  const names = [SHELL, ...POSTERS.map(({ cache }) => cache)];
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (!names.includes(name)) {
        await caches.delete(name);
      }
    }
    await worker.clients.claim();
  })());
});

// 여기서 응답하지 않은 요청(/api/* 등)은 그대로 서버로 간다.
worker.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }
  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    if (url.origin + url.pathname === HOME) {
      event.respondWith(openHome(event));
    }
  } else if (request.url.startsWith(ASSETS)) {
    event.respondWith(openAsset(event));
  } else if (request.destination === 'image') {
    const store = POSTERS.find(({ host }) => host.test(url.hostname));
    if (store) {
      event.respondWith(openPoster(event, store));
    }
  }
});

/** 저장한 화면을 바로 열고, 새 버전은 뒤에서 받아 다음에 열 때 쓴다.
    @param {FetchEvent} event */
async function openHome(event) {
  const kept = await (await caches.open(SHELL)).match(HOME);
  if (!kept) {
    return fetch(event.request);
  }
  event.waitUntil(refreshShell().catch(() => undefined));
  return kept;
}

/** 새 화면에 필요한 파일을 모두 받은 뒤에 화면을 바꾼다. 중간에 끊기면 앞 버전이 그대로 남는다. */
async function refreshShell() {
  const cache = await caches.open(SHELL);
  const response = await fetch(HOME, { cache: 'no-cache' });
  if (!response.ok || response.redirected) {
    throw new Error('화면을 받지 못함');
  }
  const html = await response.clone().text();
  const before = await (await cache.match(HOME))?.text();
  if (html === before) {
    return;
  }
  const files = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map(([, path]) => new URL(path, HOME).href);
  if (files.length === 0) {
    throw new Error('앱 화면이 아님');
  }
  await cache.addAll(files);
  await cache.put(HOME, response);

  // 앞 버전을 아직 열고 있을 수 있어 바로 앞 버전의 파일까지 남긴다. 글꼴 이름은 CSS에 있다.
  let used = html + (before ?? '');
  for (const { url } of await cache.keys()) {
    if (url.endsWith('.css') && used.includes(getFileName(url))) {
      used += await (await cache.match(url))?.text() ?? '';
    }
  }
  for (const request of await cache.keys()) {
    if (request.url !== HOME && !used.includes(getFileName(request.url))) {
      await cache.delete(request);
    }
  }
}

/** @param {string} url */
function getFileName(url) {
  return url.slice(url.lastIndexOf('/') + 1);
}

/** 이름에 내용의 해시가 있어 한 번 받으면 다시 확인하지 않는다.
    @param {FetchEvent} event */
async function openAsset(event) {
  const cache = await caches.open(SHELL);
  const kept = await cache.match(event.request.url);
  if (kept) {
    return kept;
  }
  const response = await fetch(event.request);
  if (response.ok) {
    keep(event, cache, response);
  }
  return response;
}

/** @param {FetchEvent} event
    @param {typeof POSTERS[number]} store */
async function openPoster(event, { cache: name, limit, isReadable }) {
  const { request } = event;
  const cache = await caches.open(name);
  const kept = await cache.match(request.url);
  if (kept && isReadable) {
    return kept;
  }
  const load = async () => {
    // CORS로 받아야 상태를 확인할 수 있다. 받지 못하면 원래 요청대로 보여 주기만 한다.
    const response = isReadable
      ? await fetch(request.url, { mode: 'cors', credentials: 'omit' }).catch(() => fetch(request))
      : await fetch(request);
    if (response.ok || (!isReadable && response.type === 'opaque')) {
      keep(event, cache, response, limit);
    }
    return response;
  };
  if (kept) {
    // 잘못 받은 표지가 계속 남지 않게 뒤에서 다시 받는다.
    event.waitUntil(load().catch(() => undefined));
    return kept;
  }
  return load();
}

/** 응답을 기다리게 하지 않고 저장한다. 공간이 부족하면 저장하지 않는다. limit을 넘으면 먼저 저장한 것부터 지운다.
    @param {FetchEvent} event
    @param {Cache} cache
    @param {Response} response
    @param {number} [limit] */
function keep(event, cache, response, limit = Infinity) {
  const copy = response.clone();
  event.waitUntil((async () => {
    await cache.put(event.request.url, copy);
    if (limit < Infinity) {
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
    }
  })().catch(() => undefined));
}

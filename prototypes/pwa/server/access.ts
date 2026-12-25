/** 개인 열쇠 확인. 맞는 열쇠를 낸 기기에는 열쇠에서 만든 값을 쿠키로 준다. 열쇠를 바꾸면 모든 기기의 연결이 끊긴다. */
const COOKIE = 'my-archive-access';
/** 브라우저가 허용하는 가장 긴 기간(400일). 동기화할 때마다 다시 늘어난다. */
const MAX_AGE = 400 * 24 * 60 * 60;

const encoder = new TextEncoder();

/** 띄어쓰기, 줄표, 대문자는 옮겨 적다 달라지기 쉬워 무시한다. */
function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function digest(text: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest('SHA-256', encoder.encode(text));
}

async function isSame(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([digest(a), digest(b)]);
  return crypto.subtle.timingSafeEqual(left, right);
}

async function createToken(accessKey: string): Promise<string> {
  const bytes = new Uint8Array(await digest('my-archive session ' + normalizeKey(accessKey)));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function isAccessKey(input: string, accessKey: string): Promise<boolean> {
  return isSame(normalizeKey(input), normalizeKey(accessKey));
}

export async function hasAccess(request: Request, accessKey: string): Promise<boolean> {
  const token = new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(request.headers.get('Cookie') ?? '')?.[1];
  return token !== undefined && isSame(token, await createToken(accessKey));
}

export async function createAccessCookie(url: URL, accessKey: string): Promise<string> {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${await createToken(accessKey)}; Path=/api; Max-Age=${MAX_AGE}; HttpOnly; SameSite=Strict${secure}`;
}

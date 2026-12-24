/** 책 표지를 같은 주소에서 다시 내보낸다. 카카오 이미지는 다른 주소에서 색을 읽지 못하게 막혀 있어서 배경색을 뽑을 때만 쓴다. */
const MAX_BYTES = 1_000_000;

export interface CoverResponse {
  readonly status: number;
  readonly type?: string;
  readonly bytes?: Uint8Array;
}

/** 아무 주소나 대신 받아 주지 않도록 카카오의 작은 표지 주소만 허용한다. */
function parseCoverUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    const isKakao = url.protocol === 'https:' && !url.port && !url.username
      && /^search\d*\.kakaocdn\.net$/.test(url.hostname) && url.pathname.startsWith('/thumb/');
    return isKakao ? url : null;
  } catch {
    return null;
  }
}

export async function getCover(raw: string): Promise<CoverResponse> {
  const url = parseCoverUrl(raw);
  if (!url) {
    return { status: 400 };
  }
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !/^image\/(jpeg|png|webp|gif)$/.test(type) || Number(response.headers.get('content-length')) > MAX_BYTES) {
      return { status: 502 };
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.length > MAX_BYTES ? { status: 502 } : { status: 200, type, bytes };
  } catch {
    return { status: 502 };
  }
}

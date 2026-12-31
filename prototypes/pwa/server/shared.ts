/** 외부 작품 API(tmdb, yes24, steam, kopis)가 함께 쓰는 요청·해석 도우미. */
export interface ApiResponse {
  readonly status: number;
  readonly body: object;
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const items = value
    .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
    .filter(Boolean);
  return [...new Set(items)];
}

class UpstreamError extends Error {
  readonly status: number;

  constructor(status: number) {
    super('Upstream request failed');
    this.status = status;
  }
}

/** 찾는 것이 없다고 답했는지. */
export function isMissing(error: unknown): boolean {
  return error instanceof UpstreamError && error.status === 404;
}

async function request(endpoint: URL, headers: Record<string, string>): Promise<Response> {
  const response = await fetch(endpoint, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new UpstreamError(response.status);
  }
  return response;
}

export async function fetchJson(endpoint: URL, headers: Record<string, string> = {}): Promise<unknown> {
  return (await request(endpoint, { ...headers, Accept: 'application/json' })).json();
}

export async function fetchText(endpoint: URL): Promise<string> {
  return (await request(endpoint, {})).text();
}

/** 전달할 상태 코드(passThrough)만 그대로 알리고, 나머지 실패는 502로 답한다. */
export function toFailure(error: unknown, code: string, passThrough: readonly number[] = [429]): ApiResponse {
  const status = error instanceof UpstreamError && passThrough.includes(error.status) ? error.status : 502;
  return { status, body: { error: code } };
}

/** 서버의 시작점. /api/* 요청의 열쇠를 확인하고 맡은 파일로 넘긴다. 나머지 주소는 화면 파일이 바로 나간다. */
import { createAccessCookie, hasAccess, isAccessKey } from './access.ts';
import { type CatalogEnv, handleCatalog } from './catalog.ts';
import { isObject } from './shared.ts';
import { handleSync } from './sync.ts';

interface Env extends CatalogEnv {
  readonly ACCESS_KEY?: string;
  readonly DB: D1Database;
}

function reply(status: number, body: object, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  const allowed = pathname === '/api/session' || pathname === '/api/sync' ? 'POST' : 'GET';
  if (request.method !== allowed) {
    return reply(405, { error: 'method_not_allowed' }, { Allow: allowed });
  }
  const accessKey = env.ACCESS_KEY;
  if (!accessKey || accessKey.length < 20) {
    return reply(503, { error: 'access_key_not_configured' });
  }

  if (pathname === '/api/session') {
    const body: unknown = await request.json().catch(() => null);
    const input = isObject(body) && typeof body.key === 'string' ? body.key.slice(0, 200) : '';
    return await isAccessKey(input, accessKey)
      ? reply(200, { ok: true }, { 'Set-Cookie': await createAccessCookie(url, accessKey) })
      : reply(401, { error: 'wrong_key' });
  }

  // 개발 서버에서는 기기를 연결하지 않아도 작품을 검색할 수 있다.
  const isOpen = import.meta.env.DEV && pathname !== '/api/sync';
  if (!isOpen && !await hasAccess(request, accessKey)) {
    return reply(401, { error: 'access_required' });
  }
  if (pathname === '/api/sync') {
    const { status, body } = await handleSync(request, env.DB);
    return reply(status, body, { 'Set-Cookie': await createAccessCookie(url, accessKey) });
  }
  const result = await handleCatalog(url, env);
  return result ? reply(result.status, result.body) : reply(404, { error: 'not_found' });
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      console.error(error);
      return reply(500, { error: 'server_error' });
    }
  },
} satisfies ExportedHandler<Env>;

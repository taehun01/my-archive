/** 기기가 고친 내용을 D1에 넣고, 그 기기가 아직 받지 않은 내용을 돌려준다. */
import type { SyncItem, SyncRequest, SyncResponse } from '../src/types/sync.ts';
import { MAX_CHANGES, MAX_ITEM_LENGTH } from '../src/types/sync.ts';
import { type ApiResponse, isObject } from './shared.ts';

const PAGE_LENGTH = 1_000_000;
const PAGE_ROWS = 200;

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function isSyncItem(value: unknown): value is SyncItem {
  return isObject(value)
    && typeof value.key === 'string' && /^(?:categories|(?:record|wish):.{1,100})$/.test(value.key)
    && (value.data === null
      || (typeof value.data === 'string' && value.data.length <= MAX_ITEM_LENGTH && isJson(value.data)))
    && Number.isSafeInteger(value.updatedAt) && (value.updatedAt as number) > 0;
}

function parseRequest(value: unknown): SyncRequest | null {
  if (!isObject(value) || !Number.isSafeInteger(value.since) || (value.since as number) < 0
    || !Array.isArray(value.changes) || value.changes.length > MAX_CHANGES || !value.changes.every(isSyncItem)) {
    return null;
  }
  return { since: value.since as number, changes: value.changes };
}

/** 늦게 고친 쪽을 남긴다. 밀려난 경우에도 번호를 올려, 보낸 기기가 남은 내용을 다시 받게 한다. */
const UPSERT = `
  INSERT INTO items (key, data, updated_at, seq)
  VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(seq), 0) + 1 FROM items))
  ON CONFLICT (key) DO UPDATE SET
    data = CASE WHEN excluded.updated_at >= items.updated_at THEN excluded.data ELSE items.data END,
    updated_at = MAX(excluded.updated_at, items.updated_at),
    seq = excluded.seq`;

/** 사진이 든 기록이 몰려도 응답이 커지지 않게 글자 수로 끊는다. */
const SELECT_PAGE = `
  SELECT key, data, updated_at AS updatedAt, seq FROM (
    SELECT *, SUM(COALESCE(LENGTH(data), 0)) OVER (ORDER BY seq) AS total, ROW_NUMBER() OVER (ORDER BY seq) AS n
    FROM items WHERE seq > ?1
  ) WHERE n = 1 OR (total <= ${PAGE_LENGTH} AND n <= ${PAGE_ROWS}) ORDER BY seq`;

export async function handleSync(request: Request, db: D1Database): Promise<ApiResponse> {
  const input = parseRequest(await request.json().catch(() => null));
  if (!input) {
    return { status: 400, body: { error: 'invalid_sync_request' } };
  }
  const now = Date.now();
  const results = await db.batch<SyncItem & { seq: number }>([
    ...input.changes.map(({ key, data, updatedAt }) => db.prepare(UPSERT).bind(key, data, Math.min(updatedAt, now))),
    db.prepare(SELECT_PAGE).bind(input.since),
    db.prepare('SELECT COALESCE(MAX(seq), 0) AS seq FROM items'),
  ]);
  const rows = results[results.length - 2].results;
  const lastSeq = results[results.length - 1].results[0].seq;
  const seq = rows.at(-1)?.seq ?? lastSeq;
  const body: SyncResponse = {
    seq,
    items: rows.map(({ key, data, updatedAt }) => ({ key, data, updatedAt })),
    more: seq < lastSeq,
    now,
  };
  return { status: 200, body };
}

/** 기록과 카테고리를 서버와 맞춘다. 기기에 먼저 저장하고, 고친 항목만 올린 뒤 다른 기기의 변경을 받는다. */
import { readSyncState, writeSyncState } from '../services/syncState';
import { MAX_CHANGES, MAX_CHANGES_LENGTH, type SyncItem, type SyncRequest, type SyncResponse } from '../types/sync';
import type { Archive } from './archive';

/** off: 연결 전, locked: 열쇠를 다시 넣어야 함 */
export type SyncStatus = 'off' | 'locked' | 'syncing' | 'done' | 'failed';

/** 처음 연결할 때 올리는 기록의 시각. 서버에 같은 항목이 있으면 서버 것이 남는다. */
const FIRST_UPLOAD = 1;

function post(path: string, body: object): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
}

export class Sync {
  status: SyncStatus = readSyncState() ? 'done' : 'off';
  private readonly archive: Archive;
  private readonly listeners = new Set<() => void>();
  private isRunning = false;
  private isAgain = false;

  constructor(archive: Archive) {
    this.archive = archive;
    archive.onEdit = (keys) => this.mark(keys);
  }

  start(): void {
    const catchUp = (): void => void this.run().then(() => this.archive.refreshWorks());
    catchUp();
    window.addEventListener('online', catchUp);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        catchUp();
      }
    });
  }

  get pendingCount(): number {
    return Object.keys(readSyncState()?.pending ?? {}).length;
  }

  /** 상태가 바뀔 때마다 부른다. 돌려준 함수를 부르면 그만둔다. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** 연결하지 못하면 표시할 오류 문구를 돌려준다. */
  async connect(key: string): Promise<string | undefined> {
    try {
      const response = await post('/api/session', { key });
      if (response.status === 401) {
        return '열쇠가 맞지 않아요. 다시 확인해 주세요.';
      }
      if (!response.ok) {
        return '서버가 아직 준비되지 않았어요.';
      }
    } catch {
      return '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.';
    }
    const wasEmpty = this.archive.isEmpty;
    if (!readSyncState()) {
      const keys = this.archive.prepareFirstUpload();
      if (!keys) {
        return '이 기기의 기록을 온전히 읽지 못해 연결하지 않았어요.';
      }
      try {
        writeSyncState({ seq: 0, clockOffset: 0, pending: Object.fromEntries(keys.map((item) => [item, FIRST_UPLOAD])) });
      } catch {
        return '저장 공간이 부족해 연결하지 못했어요.';
      }
    }
    await this.run();
    if (wasEmpty) {
      this.archive.showFilledCategories();
    }
    void this.archive.refreshWorks();
    return undefined;
  }

  async run(): Promise<void> {
    if (!readSyncState()) {
      return;
    }
    if (this.isRunning) {
      this.isAgain = true;
      return;
    }
    this.isRunning = true;
    this.setStatus('syncing');
    let status: SyncStatus = 'done';
    try {
      do {
        this.isAgain = false;
        status = await this.exchange();
      } while (status === 'syncing' || (status === 'done' && this.isAgain));
    } catch {
      status = 'failed';
    }
    this.isRunning = false;
    this.setStatus(status);
  }

  private mark(keys: readonly string[]): void {
    const state = readSyncState();
    if (!state) {
      return;
    }
    const now = Date.now() + state.clockOffset;
    try {
      writeSyncState({ ...state, pending: { ...state.pending, ...Object.fromEntries(keys.map((key) => [key, now])) } });
    } catch {
      this.setStatus('failed');
      return;
    }
    void this.run();
  }

  /** 한 번 주고받는다. 더 주고받을 것이 있으면 'syncing'을 돌려준다. */
  private async exchange(): Promise<SyncStatus> {
    const before = readSyncState();
    if (!before) {
      return 'off';
    }
    const changes = this.collect(before.pending);
    const response = await post('/api/sync', { since: before.seq, changes } satisfies SyncRequest);
    if (response.status === 401) {
      return 'locked';
    }
    if (!response.ok) {
      return 'failed';
    }
    const { seq, items, more, now } = await response.json() as SyncResponse;

    // 보내는 동안 다시 고친 항목은 남겨 다음에 올리고, 받은 내용으로 덮지 않는다.
    const pending = { ...(readSyncState() ?? before).pending };
    for (const { key, updatedAt } of changes) {
      if (pending[key] === updatedAt) {
        delete pending[key];
      }
    }
    if (!this.archive.applyRemote(items.filter(({ key }) => !(key in pending)))) {
      return 'failed';
    }
    writeSyncState({ seq, clockOffset: now - Date.now(), pending });
    return more || Object.keys(pending).length > 0 ? 'syncing' : 'done';
  }

  private collect(pending: Readonly<Record<string, number>>): SyncItem[] {
    const changes: SyncItem[] = [];
    let length = 0;
    for (const [key, updatedAt] of Object.entries(pending)) {
      const data = this.archive.serialize(key);
      length += data?.length ?? 0;
      if (changes.length > 0 && (changes.length >= MAX_CHANGES || length > MAX_CHANGES_LENGTH)) {
        break;
      }
      changes.push({ key, data, updatedAt });
    }
    return changes;
  }

  private setStatus(status: SyncStatus): void {
    this.status = status;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

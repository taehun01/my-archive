/** 이 기기의 동기화 상태를 기록과 따로 저장한다. 없으면 아직 연결하지 않은 기기다. */
const SYNC_KEY = 'my-archive:sync:v1';
/** 기록 형식의 번호. 예전 버전의 앱은 새 형식의 기록을 넘기거나 일부를 버리므로, 번호가 다르면 서버의 기록을 처음부터 다시 받는다. */
const FORMAT = 5;

export interface SyncState {
  /** 서버에서 마지막으로 받은 번호. */
  readonly seq: number;
  /** 서버 시각에서 기기 시각을 뺀 값(ms). */
  readonly clockOffset: number;
  /** 아직 올리지 못한 항목과 고친 시각. */
  readonly pending: Readonly<Record<string, number>>;
}

export function readSyncState(): SyncState | null {
  try {
    const value = JSON.parse(localStorage.getItem(SYNC_KEY) ?? 'null') as (Partial<SyncState> & { format?: number }) | null;
    return value && Number.isSafeInteger(value.seq) && typeof value.pending === 'object' && value.pending
      ? { seq: value.format === FORMAT ? value.seq! : 0, clockOffset: Number(value.clockOffset) || 0, pending: value.pending }
      : null;
  } catch {
    return null;
  }
}

/** 저장 공간이 없으면 예외를 던진다. */
export function writeSyncState(state: SyncState): void {
  localStorage.setItem(SYNC_KEY, JSON.stringify({ ...state, format: FORMAT }));
}

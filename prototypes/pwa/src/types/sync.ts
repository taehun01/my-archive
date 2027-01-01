/** 기기와 서버가 주고받는 동기화 형식. */
export interface SyncItem {
  /** 'record:<기록 id>', 'wish:<보고 싶은 작품 id>' 또는 'categories'. */
  readonly key: string;
  /** 저장하는 JSON. 지운 기록은 null. */
  readonly data: string | null;
  readonly updatedAt: number;
}

export interface SyncRequest {
  /** 이 기기가 마지막으로 받은 번호. */
  readonly since: number;
  readonly changes: readonly SyncItem[];
}

export interface SyncResponse {
  readonly seq: number;
  readonly items: readonly SyncItem[];
  /** 아직 받을 것이 남아 있다. */
  readonly more: boolean;
  /** 서버 시각. 기기 시계가 틀려도 고친 순서를 맞추는 데 쓴다. */
  readonly now: number;
}

/** 한 번에 올리는 개수와 글자 수. */
export const MAX_CHANGES = 40;
export const MAX_CHANGES_LENGTH = 1_000_000;
export const MAX_ITEM_LENGTH = 600_000;

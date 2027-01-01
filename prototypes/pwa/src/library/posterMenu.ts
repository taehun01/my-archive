/** 포스터를 길게 누르거나 오른쪽 버튼으로 누르면 여는 메뉴: 다시 기록, 수정, 삭제. */
import type { Archive } from '../shared/archive';
import { today } from '../shared/dates';
import { RecordDraft } from '../shared/recordDraft';
import { attachMenu, type MenuItem, openMenu } from '../shared/ui/menu';
import { getFinishLabel, isInProgress, summarizePeriod } from '../services/recordFields';
import type { ArchiveRecord } from '../types/record';
import { removeRecord, removeWish } from './removeRecord';

/** 기록을 적는 시트를 연다. 화면을 잇는 app.ts가 넘긴다. */
export type OpenDraft = (draft: RecordDraft) => void;

/** getRecords에는 이 포스터가 대신하는 기록을 넣는다. 여러 개면 고치거나 지울 기록을 한 번 더 고른다. */
export function attachPosterMenu(archive: Archive, element: HTMLElement, title: string, getRecords: () => readonly ArchiveRecord[], onDraft: OpenDraft): void {
  attachMenu(element, title, () => {
    const records = getRecords();
    const watching = records.find(isInProgress);
    const choose = (run: (record: ArchiveRecord) => void, isDanger = false) => (): void => {
      if (records.length === 1) {
        run(records[0]);
        return;
      }
      const { left, top } = element.getBoundingClientRect();
      openMenu(records.map((record): MenuItem => ({
        label: record.notes?.season ?? summarizePeriod(record), isDanger, run: () => run(record),
      })), left, top, '기록 고르기', element);
    };
    return [
      ...(watching ? [{ label: getFinishLabel(watching.categoryId), icon: 'check', run: () => onDraft(RecordDraft.finish(watching)) } as const] : []),
      { label: '다시 기록', icon: 'again', run: () => onDraft(RecordDraft.again(records[0], today())) },
      { label: '수정', icon: 'edit', run: choose((record) => onDraft(RecordDraft.edit(record))) },
      { label: '삭제', icon: 'trash', isDanger: true, run: choose((record) => void removeRecord(archive, record), true) },
    ];
  });
}

export function attachWishMenu(archive: Archive, element: HTMLElement, wish: ArchiveRecord, onDraft: OpenDraft): void {
  attachMenu(element, wish.title, () => [
    { label: '기록하기', icon: 'plus', run: () => onDraft(RecordDraft.fromWish(wish, today())) },
    { label: '담은 작품에서 빼기', icon: 'unbookmark', isDanger: true, run: () => removeWish(archive, wish) },
  ]);
}

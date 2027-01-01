/** 기록을 지울지 묻고 지운 뒤, 잠깐 동안 되돌릴 수 있게 알린다. */
import type { Archive } from '../shared/archive';
import { confirmAction } from '../shared/ui/confirm';
import { showToast } from '../shared/ui/toast';
import { summarizePeriod } from '../services/recordFields';
import type { ArchiveRecord } from '../types/record';
import { createLibraryPoster } from './cover';

export async function removeRecord(archive: Archive, record: ArchiveRecord): Promise<void> {
  const isMany = archive.getSameWork(record).length > 1;
  const season = record.notes?.season;
  const confirmed = await confirmAction({
    title: isMany ? `‘${record.title}’의 ${season ?? '이'} 기록을 지울까요?` : `‘${record.title}’ 작품을 서재에서 뺄까요?`,
    // 시즌 없는 기록이 여러 개면 어느 기록인지 날짜로 알린다.
    message: (isMany && !season ? `${summarizePeriod(record)}\n` : '') + '지운 뒤 잠깐 동안만 되돌릴 수 있어요.',
    action: '삭제',
    visual: createLibraryPoster(archive, record, 96, true),
  });
  if (!confirmed) {
    return;
  }
  const index = archive.allRecords.findIndex(({ id }) => id === record.id);
  const result = archive.remove(record.id);
  if (!result.ok) {
    showToast(result.error, { isError: true });
    return;
  }
  // 지운 뒤 앞 화면으로 돌아가는 일은 app.ts가 맡는다.
  showToast(isMany ? '기록을 지웠어요' : '서재에서 뺐어요', {
    action: {
      label: '되돌리기',
      run: () => {
        const restored = archive.restore(record, index);
        if (!restored.ok) {
          showToast(restored.error, { isError: true });
        }
      },
    },
  });
}

/** 담아 둔 작품은 묻지 않고 빼는 대신 되돌릴 수 있게 알린다. */
export function removeWish(archive: Archive, wish: ArchiveRecord): void {
  const error = archive.removeWish(wish.id);
  if (error) {
    showToast(error, { isError: true });
    return;
  }
  showToast('담은 작품에서 뺐어요', {
    action: {
      label: '되돌리기',
      run: () => {
        const failed = archive.addWish(wish);
        if (failed) {
          showToast(failed, { isError: true });
        }
      },
    },
  });
}

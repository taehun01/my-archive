/** 설정의 기록 파일: 모든 기록을 파일로 내보내고, 내보낸 파일을 다시 불러온다. 아이폰 앱과 파일을 주고받을 수 있다. */
import { countUnexported, createBackup, planRestore, readLastExport, type RestorePlan, saveLastExport } from '../../services/backup';
import type { Archive } from '../archive';
import { formatAgo, formatDate, today } from '../dates';
import { h } from '../dom';
import { icon } from '../icons';

const format = (count: number): string => count.toLocaleString('ko-KR');

export function createBackupSection(archive: Archive): HTMLElement {
  const reminder = h('p', { class: 'settings-reminder' });
  const exported = h('p', { class: 'hint' });
  const message = h('p', { class: 'hint', role: 'status' });
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const choices = h('div', { class: 'settings-choices', hidden: true });
  const say = (text: string, isError = false): void => {
    message.textContent = isError ? '' : text;
    error.textContent = isError ? text : '';
    error.hidden = !isError;
    choices.hidden = true;
  };

  const save = (): void => {
    const link = h('a', { href: URL.createObjectURL(new Blob([createBackup(archive)], { type: 'application/json' })), download: `내 서재 ${today()}.json` });
    link.click();
    // 받기가 시작되기 전에 주소를 없애면 빈 파일이 된다.
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    saveLastExport(today());
    render();
    say('기록 파일을 만들었어요. 내려받은 곳에서 확인해 주세요.');
  };
  const input = h('input', {
    type: 'file', accept: 'application/json,.json', hidden: true,
    onchange: () => {
      const file = input.files?.[0];
      input.value = '';
      if (file) {
        void file.text().then(read, () => say('파일을 읽지 못했어요. 다시 골라 주세요.', true));
      }
    },
  });
  const read = (text: string): void => {
    const plan = planRestore(archive, text);
    if (typeof plan === 'string') {
      say(plan === 'newer' ? '더 새로운 앱에서 내보낸 파일이에요. 새로고침한 뒤 다시 시도해 주세요.' : '불러올 수 없는 파일이에요. 이 앱에서 내보낸 기록 파일을 골라 주세요.', true);
      return;
    }
    const { totalCount, unreadableCount, newRecords, changedRecords, newWishes } = plan;
    const skipped = unreadableCount > 0 ? ` 읽지 못하는 기록 ${format(unreadableCount)}개는 빼고 불러와요.` : '';
    if (newRecords.length + changedRecords.length + newWishes.length === 0) {
      say(`이미 모두 있는 기록이에요.${skipped}`);
      return;
    }
    say(`기록 ${format(totalCount)}개가 든 파일이에요.${skipped} ` + (changedRecords.length > 0
      ? `이 기기의 기록 ${format(changedRecords.length)}개가 파일과 달라요. 파일 내용으로 바꾸면 되돌릴 수 없어요.`
      : '이 기기에 있는 기록은 그대로 두어요.'));
    const added = [newRecords.length > 0 && `기록 ${format(newRecords.length)}개`, newWishes.length > 0 && `보고 싶은 작품 ${format(newWishes.length)}개`].filter(Boolean).join('와 ');
    choices.replaceChildren(...[
      added && h('button', { class: 'btn btn-primary', onclick: () => restore(plan, false) }, `없는 ${added}만 추가`),
      changedRecords.length > 0 && h('button', { class: 'btn btn-danger-quiet', onclick: () => restore(plan, true) }, `다른 기록 ${format(changedRecords.length)}개도 파일 내용으로 바꾸기`),
      h('button', { class: 'btn btn-quiet', onclick: () => say('') }, '취소'),
    ].filter((button) => button instanceof HTMLElement));
    choices.hidden = false;
  };
  const restore = ({ newRecords, changedRecords, newWishes, categories }: RestorePlan, isOverwriting: boolean): void => {
    const wasEmpty = archive.isEmpty;
    const records = isOverwriting ? [...newRecords, ...changedRecords] : newRecords;
    const failed = archive.importItems(records, newWishes, categories);
    if (failed) {
      say(failed, true);
      return;
    }
    if (wasEmpty) {
      archive.showFilledCategories();
    }
    void archive.refreshWorks();
    render();
    const isHidden = [...records, ...newWishes].some(({ categoryId }) => archive.isHidden(categoryId));
    say([records.length > 0 && `기록 ${format(records.length)}개를 불러왔어요.`, newWishes.length > 0 && `보고 싶은 작품 ${format(newWishes.length)}개를 담았어요.`,
      isHidden && '숨긴 카테고리의 작품은 설정에서 다시 보이게 할 수 있어요.'].filter(Boolean).join(' '));
  };

  const exportBtn = h('button', { class: 'btn btn-quiet', onclick: save }, '파일로 내보내기');
  const render = (): void => {
    const last = readLastExport();
    const count = countUnexported(archive.allRecords, last, today());
    reminder.hidden = count === 0;
    reminder.replaceChildren(icon('file'), last
      ? `마지막으로 내보낸 뒤 기록 ${format(count)}개가 늘었어요. 파일로 남겨 두세요.`
      : `아직 파일로 내보낸 적이 없어요. 기록 ${format(count)}개를 파일로 남겨 두세요.`);
    exported.textContent = (last ? `마지막으로 내보낸 날: ${formatDate(last)} (${formatAgo(last)}). ` : '')
      + '보고 싶은 작품과 직접 올린 사진도 파일에 들어가요. 아이폰 앱에서 내보낸 파일도 불러올 수 있어요.';
    exportBtn.disabled = archive.isEmpty;
  };
  render();
  return h('section', { class: 'settings-backup' }, h('h3', { class: 'settings-title' }, '기록 파일'), reminder,
    h('div', { class: 'settings-buttons' }, exportBtn, h('button', { class: 'btn btn-quiet', onclick: () => input.click() }, '파일에서 불러오기')),
    input, message, error, choices, exported);
}

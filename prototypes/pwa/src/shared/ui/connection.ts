/** 설정의 '기기 연결': 개인 열쇠를 넣어 연결하고 동기화 상태를 보여 준다. */
import { h, isPlainEnter } from '../dom';
import type { Sync } from '../sync';

export function createConnection(sync: Sync): HTMLElement {
  const input = h('input', {
    class: 'field-input', type: 'text', 'aria-label': '개인 열쇠', placeholder: '개인 열쇠',
    autocomplete: 'off', autocapitalize: 'none', spellcheck: false, enterkeyhint: 'go',
    onkeydown: (event: KeyboardEvent) => {
      if (isPlainEnter(event)) {
        void connect();
      }
    },
  });
  const connectBtn = h('button', { class: 'btn btn-primary', onclick: () => void connect() }, '연결');
  const form = h('div', { class: 'connection-form' }, input, connectBtn);
  const message = h('p', { class: 'hint', role: 'status' });
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const retryBtn = h('button', { class: 'btn btn-quiet', onclick: () => void sync.run() }, '지금 맞추기');
  const element = h('section', { class: 'settings-connection' },
    h('h3', { class: 'settings-title' }, '기기 연결'), message, form, error, retryBtn);

  const connect = async (): Promise<void> => {
    if (!input.value.trim() || connectBtn.disabled) {
      return;
    }
    connectBtn.disabled = true;
    const problem = await sync.connect(input.value);
    connectBtn.disabled = false;
    error.hidden = !problem;
    error.textContent = problem ?? '';
    if (!problem) {
      input.value = '';
    }
  };
  const render = (): void => {
    const { status, pendingCount } = sync;
    form.hidden = status !== 'off' && status !== 'locked';
    retryBtn.hidden = !form.hidden;
    retryBtn.disabled = status === 'syncing';
    message.textContent = {
      off: '개인 열쇠를 넣으면 다른 기기와 같은 기록을 봐요. 예시 영화는 목록에서 빠져요.',
      locked: '연결이 끊겼어요. 열쇠를 다시 넣어 주세요. 기록은 이 기기에 남아 있어요.',
      syncing: '기록을 맞추고 있어요.',
      done: '연결돼 있어요. 다른 기기에서 남긴 기록도 여기서 보여요.',
      failed: pendingCount > 0
        ? `아직 올리지 못한 변경이 ${pendingCount}개 있어요. 앱을 다시 열면 이어서 올려요.`
        : '기록을 맞추지 못했어요. 인터넷 연결을 확인해 주세요.',
    }[status];
  };
  const stop = sync.onChange(() => {
    if (element.isConnected) {
      render();
    } else {
      stop();
    }
  });
  render();
  return element;
}

/** 기기 사진을 고르거나 끌어다 놓아 포스터로 쓴다. */
import { h } from '../dom';
import { resizeImageFileToDataUrl } from '../../services/resizeImage';

interface PhotoHandlers {
  onPick(dataUrl: string): void;
  onError(message: string): void;
}

async function useFile(file: File, { onPick, onError }: PhotoHandlers): Promise<void> {
  if (!file.type.startsWith('image/')) {
    onError('이미지 파일만 고를 수 있어요.');
    return;
  }
  try {
    onPick(await resizeImageFileToDataUrl(file));
  } catch {
    onError('사진을 불러오지 못했어요. 다른 사진을 골라 주세요.');
  }
}

export function pickPhoto(handlers: PhotoHandlers): void {
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    input.remove();
    if (file) {
      void useFile(file, handlers);
    }
  });
  input.addEventListener('cancel', () => input.remove());
  // 시트가 열려 있을 때 시트 안에 두어야 Safari에서도 확실히 열린다.
  (document.querySelector('dialog[open]') ?? document.body).append(input);
  input.click();
}

export function enablePhotoDrop(target: HTMLElement, handlers: PhotoHandlers): void {
  target.addEventListener('dragover', (event) => {
    event.preventDefault();
    target.classList.add('is-dragover');
  });
  target.addEventListener('dragleave', (event) => {
    if (!target.contains(event.relatedTarget as Node | null)) {
      target.classList.remove('is-dragover');
    }
  });
  target.addEventListener('drop', (event) => {
    event.preventDefault();
    target.classList.remove('is-dragover');
    const file = event.dataTransfer?.files[0];
    if (file) {
      void useFile(file, handlers);
    }
  });
}

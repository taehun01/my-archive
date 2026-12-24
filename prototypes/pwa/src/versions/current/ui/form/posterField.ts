/** 폼의 이미지 선택: 기기 사진 선택, 끌어다 놓기, 작품 포스터 표시. */
import { requireElement, setError } from '../dom';
import { setMoviePoster } from '../recordView';
import { resizeImageFileToDataUrl } from '../../../../services/resizeImage';

const DEFAULT_HINT = '기기의 사진을 선택하거나 끌어다 놓으세요.';

export class PosterField {
  private readonly picker = requireElement('poster-picker');
  private readonly trigger = requireElement('form-poster-trigger');
  private readonly preview = requireElement('form-poster-preview');
  private readonly empty = requireElement('form-poster-empty');
  private readonly chooseBtn = requireElement('choose-poster-btn');
  private readonly clearBtn = requireElement('clear-poster-btn');
  private readonly status = requireElement('poster-status');
  private readonly error = requireElement('poster-error');
  private readonly onChange: () => void;
  private url: string | null = null;
  private edited = false;
  /** 값이 바뀌면 진행 중이던 사진 변환 결과를 버린다. */
  private uploadVersion = 0;

  constructor(onChange: () => void) {
    this.onChange = onChange;
    const fileInput = requireElement<HTMLInputElement>('poster-file-input');
    const openPicker = (): void => fileInput.click();
    this.chooseBtn.addEventListener('click', openPicker);
    this.trigger.addEventListener('click', openPicker);
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      this.useFile(file);
    });

    this.picker.addEventListener('dragover', (event) => {
      event.preventDefault();
      this.picker.classList.add('is-dragover');
    });
    this.picker.addEventListener('dragleave', (event) => {
      if (!this.picker.contains(event.relatedTarget as Node | null)) {
        this.picker.classList.remove('is-dragover');
      }
    });
    this.picker.addEventListener('drop', (event) => {
      event.preventDefault();
      this.picker.classList.remove('is-dragover');
      this.useFile(event.dataTransfer?.files?.[0]);
    });

    this.clearBtn.addEventListener('click', () => {
      this.uploadVersion += 1;
      this.set(null, true);
      onChange();
    });
  }

  get value(): string | null {
    return this.url;
  }

  reset(): void {
    this.uploadVersion += 1;
    this.set(null);
  }

  /** edited는 사용자가 직접 사진을 고르거나 제거했는지를 뜻한다. */
  set(url: string | null, edited = false): void {
    this.url = url;
    this.edited = edited;
    const hasImage = url !== null;
    const actionLabel = hasImage ? '사진 변경' : '사진 선택';
    setMoviePoster(this.preview, url);
    this.empty.hidden = hasImage;
    this.trigger.classList.toggle('has-image', hasImage);
    this.trigger.setAttribute('aria-label', actionLabel);
    this.chooseBtn.textContent = actionLabel;
    this.clearBtn.hidden = !hasImage;
    setError(this.error, null);

    if (!hasImage) {
      this.status.textContent = DEFAULT_HINT;
    } else if (url.startsWith('data:')) {
      this.status.textContent = '선택한 사진이 적용됐어요.';
    } else {
      this.status.textContent = '작품 이미지가 적용됐어요. 다른 사진으로 바꿀 수 있어요.';
    }
  }

  /** 이미지가 없고 사용자가 손대지 않았을 때만 작품 포스터를 넣는다. */
  suggest(url: string): void {
    if (!this.edited && !this.url) {
      this.set(url);
    }
  }

  private useFile(file: File | undefined): void {
    if (!file) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      setError(this.error, '이미지 파일만 선택할 수 있어요.');
      return;
    }
    const version = ++this.uploadVersion;
    this.status.textContent = '사진을 불러오는 중입니다.';
    setError(this.error, null);
    void resizeImageFileToDataUrl(file)
      .then((dataUrl) => {
        if (this.uploadVersion === version) {
          this.set(dataUrl, true);
          this.onChange();
        }
      })
      .catch(() => {
        if (this.uploadVersion === version) {
          this.status.textContent = DEFAULT_HINT;
          setError(this.error, '사진을 불러오지 못했어요. 다른 사진을 선택해 주세요.');
        }
      });
  }
}

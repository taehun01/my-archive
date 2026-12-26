import { isValidCustomPosterUrl } from '../types/movie';

/** 사진을 360×540 안으로 줄여 저장 가능한 크기의 data URL로 바꾼다. */
export async function resizeImageFileToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = objectUrl;
    });
    // 큰 사진을 푸는 동안 화면이 멈추지 않게 한다. 미리 풀지 못해도 그릴 수는 있다.
    await img.decode().catch(() => {});

    const maxWidth = 360;
    const maxHeight = 540;
    const scale = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas unavailable');
    }
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    if (!isValidCustomPosterUrl(dataUrl)) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.6);
    }
    if (!isValidCustomPosterUrl(dataUrl)) {
      throw new Error('Image too large');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

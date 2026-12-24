/** 설정 시트: 홈 배경. 고르는 즉시 저장하고 뒤의 홈 화면에 보여 준다. */
import { getHomePalette, saveHomePalette } from '../../../services/backgroundData';
import { requireElement } from './dom';
import { applyMesh } from './meshGradient';
import { Modal } from './modal';
import { PalettePicker } from './palettePicker';
import { enableDragToClose } from './sheetGestures';
import { syncStatusBarColor } from './statusBar';

export function initSettings(): void {
  const home = requireElement('home-view');
  const error = requireElement('settings-error');
  const modal = new Modal(requireElement<HTMLDialogElement>('settings-sheet'));

  const showHome = (): void => {
    applyMesh(home, getHomePalette().colors);
    syncStatusBarColor();
  };
  const picker = new PalettePicker(requireElement('home-palettes'), {
    onChange: (id) => {
      const saved = id === undefined || saveHomePalette(id);
      error.textContent = saved ? '' : '배경을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.';
      showHome();
    },
  });

  requireElement('open-settings').addEventListener('click', () => {
    error.textContent = '';
    picker.render(getHomePalette().id);
    modal.open(requireElement('home-menu-btn'));
  });
  requireElement('close-settings').addEventListener('click', () => void modal.close());
  enableDragToClose(modal, requireElement('settings-header'));
  showHome();
}

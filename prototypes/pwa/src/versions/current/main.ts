/** 현재 버전(iOS Liquid Glass)의 시작점. */
import './styles/index.css';
import screens from './screens.html?raw';
import { LocalStorageRecordStore } from '../../services/recordStorage';
import { App } from './ui/app';
import { initGlassLens } from './ui/glassLens';
import { initGlassPress } from './ui/glassPress';
import { initHomeMenu } from './ui/homeMenu';
import { initUiIcons } from './ui/icons';
import { initLargeTitles } from './ui/navigation';
import { initSettings } from './ui/settingsSheet';
import { trackKeyboard } from './ui/sheetGestures';

document.body.insertAdjacentHTML('afterbegin', screens);
initUiIcons();
new App(new LocalStorageRecordStore()).init();
initHomeMenu();
initSettings();
initLargeTitles();
initGlassPress();
initGlassLens();
trackKeyboard();

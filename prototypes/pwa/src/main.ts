/** 앱의 시작점: 모은 작품을 선반에 꽂아 두고 구경하는 서재. */
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import { LibraryApp } from './library/app';
import { applyHeroView } from './library/settings/heroView';
import { Archive } from './shared/archive';
import { trackKeyboard } from './shared/keyboard';
import { Sync } from './shared/sync';
// 공용 부품의 스타일을 서재 스타일이 덮어쓰도록 맨 뒤에 둔다.
import './library/styles/index.css';

applyHeroView();
trackKeyboard();
const archive = new Archive();
const sync = new Sync(archive);
new LibraryApp(archive, sync).start();
sync.start();

// 개발 서버에서는 고친 코드가 바로 보이도록 쓰지 않는다.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => undefined));
}

/** 서재 버전의 시작점: 모은 작품을 선반에 꽂아 두고 구경한다. */
import '@fontsource-variable/hahmlet';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import { Archive } from '../../shared/archive';
import { setPageColor } from '../../shared/dom';
import { trackKeyboard } from '../../shared/keyboard';
import { LibraryApp } from './app';
// 공용 부품의 스타일을 버전 스타일이 덮어쓰도록 맨 뒤에 둔다.
import './styles/index.css';

setPageColor('#15201c', 'dark');
trackKeyboard();
new LibraryApp(new Archive()).start();

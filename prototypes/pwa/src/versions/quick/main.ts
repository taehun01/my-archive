/** 빠른 기록 버전의 시작점: 검색하고 별을 누르면 바로 저장된다. */
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import { Archive } from '../../shared/archive';
import { setPageColor } from '../../shared/dom';
import { trackKeyboard } from '../../shared/keyboard';
import { QuickApp } from './app';
// 공용 부품의 스타일을 버전 스타일이 덮어쓰도록 맨 뒤에 둔다.
import './styles/index.css';

setPageColor('#ffd21f', 'light');
trackKeyboard();
new QuickApp(new Archive()).start();

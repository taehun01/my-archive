/** 타임라인 버전의 시작점: 모든 기록이 날짜 흐름 하나로 이어진다. */
import '@fontsource/ibm-plex-sans-kr/400.css';
import '@fontsource/ibm-plex-sans-kr/600.css';
import '@fontsource/ibm-plex-sans-kr/700.css';
import { Archive } from '../../shared/archive';
import { setPageColor } from '../../shared/dom';
import { trackKeyboard } from '../../shared/keyboard';
import { TimelineApp } from './app';
// 공용 부품의 스타일을 버전 스타일이 덮어쓰도록 맨 뒤에 둔다.
import './styles/index.css';
import { views } from './views';

setPageColor('#ffffff', 'light');
trackKeyboard();
new TimelineApp(new Archive()).start();

export const variants = views;

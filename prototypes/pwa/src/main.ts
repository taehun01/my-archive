/** 고른 버전의 화면만 불러온다. */
import { mountSwitcher } from './versions/switcher/switcher';
import { getVersion } from './versions/switcher/versions';

const version = getVersion();
void version.load().then((module) => mountSwitcher(version, module.variants));

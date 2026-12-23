import './styles/index.css';
import { initThemes } from './ui/themes';
import { LocalStorageRecordStore } from './services/recordStorage';
import { App } from './ui/app';

initThemes();
const store = new LocalStorageRecordStore();
new App(store).init();

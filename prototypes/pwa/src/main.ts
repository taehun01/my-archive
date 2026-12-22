import './style.css';
import './themes.css';
import { initThemes } from './ui/themes';
import { LocalStorageRecordStore } from './services/recordStorage';
import { AppController } from './ui/appController';

initThemes();
const store = new LocalStorageRecordStore();
const app = new AppController(store);
app.init();

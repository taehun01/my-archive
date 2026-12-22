import './style.css';
import { LocalStorageRecordStore } from './services/recordStorage';
import { AppController } from './ui/appController';

const store = new LocalStorageRecordStore();
const app = new AppController(store);
app.init();

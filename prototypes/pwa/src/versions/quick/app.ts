/** 빠른 기록의 화면을 짜고 잇는다. 넓은 화면은 왼쪽에 입력판, 오른쪽에 전체 기록을 함께 띄운다. */
import type { Archive } from '../../shared/archive';
import { parseIso, today } from '../../shared/dates';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import { RecordDraft } from '../../shared/recordDraft';
import { Router } from '../../shared/router';
import { openSettings } from '../../shared/ui/settingsSheet';
import { showToast } from '../../shared/ui/toast';
import type { ArchiveRecord } from '../../types/record';
import { Browser } from './browser';
import { Dock, wide } from './dock';
import { Log } from './log';
import { openRecordCard } from './recordCard';

type Route = 'home' | 'all';

export class QuickApp {
  private readonly archive: Archive;
  private readonly summary = h('p', { class: 'qk-summary' });
  private readonly log: Log;
  private readonly dock: Dock;
  private readonly browser: Browser;
  private readonly root = h('div', { class: 'qk-app' });
  private newId: string | undefined;
  private readonly router = new Router<Route>('quick', 'home', (route, direction) => this.show(route, direction));

  constructor(archive: Archive) {
    this.archive = archive;
    const open = ({ id }: ArchiveRecord): void => openRecordCard(archive, id, again);
    const again = (record: ArchiveRecord): void => {
      if (!wide.matches && this.router.current === 'all') {
        this.router.back();
      }
      this.dock.rate(RecordDraft.again(record, today()));
    };
    this.log = new Log(archive, { onOpen: open, onAgain: again, onAll: () => this.router.go('all') });
    this.browser = new Browser(archive, { onOpen: open, onAgain: again, onBack: () => this.router.back() });
    this.dock = new Dock(archive, (record, draft) => this.handleSaved(record, draft));
    archive.onChange(() => this.render());
  }

  start(): void {
    this.root.append(
      h('main', { class: 'qk-home' },
        h('header', { class: 'qk-top' }, this.summary,
          h('button', { class: 'qk-all-btn', onclick: () => this.router.go('all') }, '전체 기록'),
          h('button', { class: 'round-btn', 'aria-label': '카테고리 관리', onclick: () => openSettings(this.archive) }, icon('settings'))),
        this.log.element, this.dock.element),
      this.browser.element);
    document.body.append(this.root);
    this.render();
    this.router.start();
    // 아이폰은 누르기 전에는 키보드를 띄울 수 없어 PC에서만 바로 입력할 수 있게 둔다.
    if (wide.matches) {
      this.dock.focus();
    }
    // 키보드가 올라오거나 입력판이 커져도 방금 쓴 기록이 보이게 한다.
    new ResizeObserver(() => this.log.scrollToLatest()).observe(this.log.element);
  }

  private render(): void {
    const { year, month } = parseIso(today());
    const prefix = `${year}-${String(month).padStart(2, '0')}`;
    const count = this.archive.records.filter(({ watchedDate }) => watchedDate?.startsWith(prefix)).length;
    this.summary.replaceChildren('이번 달 ', h('strong', {}, String(count)), '개');
    this.log.render(this.newId);
    this.browser.render();
    this.dock.render();
  }

  private show(route: Route, direction: 'push' | 'pop' | 'none'): void {
    const update = (): void => { this.root.dataset.screen = route; };
    if (direction === 'none' || wide.matches || !document.startViewTransition) {
      update();
      return;
    }
    document.documentElement.dataset.nav = direction;
    document.startViewTransition(update).ready.catch(() => {});
  }

  private handleSaved(record: ArchiveRecord, draft: RecordDraft): void {
    this.newId = record.id;
    this.log.render(record.id);
    this.newId = undefined;
    if (wide.matches) {
      this.dock.focus();
    }
    showToast(`${record.title.length > 14 ? record.title.slice(0, 13) + '…' : record.title} 저장했어요`, {
      action: {
        label: '되돌리기',
        run: () => {
          const result = this.archive.remove(record.id);
          if (result.ok) {
            this.dock.rate(draft);
          } else {
            showToast(result.error, { isError: true });
          }
        },
      },
    });
  }
}

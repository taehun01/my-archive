/** 서재의 화면을 잇는다. 포스터가 화면 사이를 옮겨 다니는 움직임도 여기서 맡는다. */
import type { Archive } from '../shared/archive';
import { today } from '../shared/dates';
import { h } from '../shared/dom';
import { icon } from '../shared/icons';
import { RecordDraft } from '../shared/recordDraft';
import { Router } from '../shared/router';
import { openSettings } from '../shared/ui/settingsSheet';
import { showToast } from '../shared/ui/toast';
import { sortRecords } from '../services/recordSort';
import type { ArchiveRecord, CategoryId } from '../types/record';
import { Backdrop } from './backdrop';
import { Detail } from './detail';
import { openEntryForm } from './form/entryForm';
import { Home } from './home';
import { flyPoster } from './posterFlight';
import { Wall } from './wall';

type Route =
  | { screen: 'home' }
  | { screen: 'wall'; categoryId: CategoryId | 'all' }
  | { screen: 'detail'; id: string };

export class LibraryApp {
  private readonly archive: Archive;
  private readonly backdrop = new Backdrop();
  private readonly home: Home;
  private readonly wall: Wall;
  private readonly detail: Detail;
  private readonly addBtn = h('button', { class: 'lib-add', 'aria-label': '작품 꽂기', onclick: () => this.add() }, icon('plus'));
  private readonly homeTools = h('div', { class: 'lib-home-tools' },
    h('button', { class: 'round-btn', 'aria-label': '서재에서 찾기', onclick: () => this.openSearch() }, icon('search')),
    h('button', { class: 'round-btn', 'aria-label': '카테고리 관리', onclick: () => openSettings(this.archive) }, icon('settings')));
  private context: readonly string[] = [];
  /** 다음 화면 전환에서 이어질 포스터. */
  private source: HTMLElement | null = null;
  private isInstant = false;
  private readonly router = new Router<Route>('library', { screen: 'home' }, (route, direction, scrollY) => {
    this.transition(() => this.show(route, scrollY), route, direction);
  });

  constructor(archive: Archive) {
    this.archive = archive;
    const open = (record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement | null): void => {
      this.context = context.map(({ id }) => id);
      this.source = source;
      this.router.go({ screen: 'detail', id: record.id });
    };
    this.home = new Home(archive, {
      onOpen: open,
      onWall: (categoryId) => this.router.go({ screen: 'wall', categoryId }),
      onAdd: (categoryId) => this.add(categoryId),
      onFeature: () => this.updateBackdrop(),
      onLook: () => this.backdrop.applyPageColor(),
    });
    this.wall = new Wall(archive, {
      onOpen: open,
      onBack: () => this.router.back(),
      onCategory: (categoryId) => {
        this.router.replace({ screen: 'wall', categoryId });
        this.wall.show(categoryId);
      },
      onAdd: (categoryId) => this.add(categoryId),
    });
    this.detail = new Detail(archive, {
      onBack: () => this.router.back(),
      onEdit: (record) => openEntryForm(archive, RecordDraft.edit(record), () => showToast('고쳐 두었어요')),
      onAgain: (record) => this.openForm(RecordDraft.again(record, today())),
      onMove: ({ id }) => {
        if (this.router.current.screen === 'detail') {
          this.router.replace({ screen: 'detail', id });
        }
        this.updateBackdrop();
      },
    });
    archive.onChange(() => this.refresh());
  }

  start(): void {
    document.body.append(this.backdrop.element, this.homeTools, this.home.element, this.wall.element, this.detail.element, this.addBtn);
    this.home.render();
    this.router.start();
  }

  private show(route: Route, scrollY: number): void {
    const { screen } = route;
    this.home.element.hidden = this.homeTools.hidden = screen !== 'home';
    this.wall.element.hidden = screen !== 'wall';
    this.detail.element.hidden = screen !== 'detail';
    this.addBtn.hidden = screen === 'detail';
    if (route.screen === 'wall') {
      this.wall.show(route.categoryId);
    } else if (route.screen === 'detail') {
      if (!this.archive.find(route.id)) {
        this.router.back();
        return;
      }
      if (!this.context.includes(route.id)) {
        this.context = sortRecords(this.archive.records, 'recent').map(({ id }) => id);
      }
      this.detail.show(route.id, this.context);
    }
    this.updateBackdrop();
    window.scrollTo(0, scrollY);
  }

  /** 상세 화면에서는 보고 있는 작품, 나머지에서는 홈의 가운데 작품 색을 쓴다. */
  private updateBackdrop(): void {
    const record = this.router.current.screen === 'detail' ? this.detail.current : this.home.featured;
    void this.backdrop.show(record, record && this.archive.getCategory(record.categoryId));
  }

  /** 누른 포스터가 다음 화면의 포스터 자리로 이어지게 한다. */
  private transition(update: () => void, route: Route, direction: 'push' | 'pop' | 'none'): void {
    const wasDetail = !this.detail.element.hidden;
    const from = wasDetail ? this.detail.activePoster : this.source;
    const id = wasDetail ? this.detail.current?.id ?? '' : '';
    this.source = null;
    if (this.isInstant || direction === 'none') {
      update();
      return;
    }
    const { element, findPoster } = route.screen === 'detail' ? { element: this.detail.element, findPoster: () => this.detail.activePoster }
      : route.screen === 'wall' ? { element: this.wall.element, findPoster: () => this.wall.findPoster(id) }
        : { element: this.home.element, findPoster: () => this.home.findPoster(id) };
    flyPoster(from, update, element, findPoster);
    if (route.screen === 'detail') {
      this.detail.focus();
    }
  }

  private refresh(): void {
    this.home.render();
    const { current } = this.router;
    if (current.screen === 'wall') {
      this.wall.render();
    } else if (current.screen === 'detail' && this.archive.find(current.id)) {
      this.detail.show(current.id);
    }
  }

  private openSearch(): void {
    // 아이폰은 누른 순간에 초점을 옮겨야 키보드를 띄우므로 움직임 없이 바꾼다.
    this.isInstant = true;
    this.router.go({ screen: 'wall', categoryId: 'all' });
    this.isInstant = false;
    this.wall.focusSearch();
  }

  private add(categoryId?: CategoryId): void {
    const { current } = this.router;
    const shown = current.screen === 'wall' && current.categoryId !== 'all' ? current.categoryId : undefined;
    this.openForm(new RecordDraft(categoryId ?? shown ?? this.archive.categories.items[0].id, today()));
  }

  private openForm(draft: RecordDraft): void {
    openEntryForm(this.archive, draft, (record) => {
      showToast('서재에 꽂았어요', {
        action: this.router.current.screen === 'home' ? undefined : {
          label: '보기',
          run: () => {
            this.context = [record.id];
            this.router.go({ screen: 'detail', id: record.id });
          },
        },
      });
      if (this.router.current.screen === 'home') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }
}

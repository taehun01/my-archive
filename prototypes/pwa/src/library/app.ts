/** 서재의 화면을 잇는다. 포스터가 화면 사이를 옮겨 다니는 움직임도 여기서 맡는다. */
import type { Archive } from '../shared/archive';
import { today } from '../shared/dates';
import { h } from '../shared/dom';
import { icon } from '../shared/icons';
import { RecordDraft } from '../shared/recordDraft';
import { Router } from '../shared/router';
import type { Sync } from '../shared/sync';
import { openSettings } from '../shared/ui/settingsSheet';
import { showToast } from '../shared/ui/toast';
import { isRecapPeriod, type RecapPeriod } from '../services/recap';
import { sortRecords } from '../services/recordSort';
import type { ArchiveRecord, CategoryId } from '../types/record';
import { Detail } from './detail';
import { createFirstCategories } from './firstCategories';
import { openEntryForm, openWishSearch } from './form/entryForm';
import { Home } from './home';
import { flyPoster } from './posterFlight';
import { readPrefs, savePrefs } from './prefs';
import { RecapView } from './recap/recapView';
import { createHeroThemeSetting } from './settings/heroTheme';
import { createHeroViewSetting } from './settings/heroView';
import { Wall } from './wall/wall';
import { openWish, Wishes } from './wishes';

type Route =
  | { screen: 'home' }
  | { screen: 'wall'; categoryId: CategoryId | 'all' }
  | { screen: 'wishes' }
  | { screen: 'recap'; period: RecapPeriod }
  | { screen: 'detail'; id: string };

export class LibraryApp {
  private readonly archive: Archive;
  private readonly sync: Sync;
  private readonly home: Home;
  private readonly wall: Wall;
  private readonly wishes: Wishes;
  private readonly recap: RecapView;
  private readonly detail: Detail;
  private readonly addBtn = h('button', { class: 'lib-add', 'aria-label': '작품 꽂기', onclick: () => (this.router.current.screen === 'wishes' ? this.addWish(this.wishes.shownCategory) : this.add()) }, icon('plus'));
  private readonly homeTools = h('div', { class: 'lib-home-tools' },
    h('button', { class: 'round-btn', 'aria-label': '서재에서 찾기', onclick: () => this.openSearch() }, icon('search')),
    h('button', { class: 'round-btn', 'aria-label': '설정', onclick: () => this.openSettings() }, icon('settings')));
  private context: readonly string[] = [];
  /** 다음 화면 전환에서 이어질 포스터. */
  private source: HTMLElement | null = null;
  private isInstant = false;
  private readonly router = new Router<Route>('library', { screen: 'home' }, (route, direction, scrollY) => {
    this.transition(() => this.show(route, scrollY), route, direction);
  });

  constructor(archive: Archive, sync: Sync) {
    this.archive = archive;
    this.sync = sync;
    const open = (record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement | null): void => {
      this.context = context.map(({ id }) => id);
      this.source = source;
      this.router.go({ screen: 'detail', id: record.id });
    };
    const onDraft = (draft: RecordDraft): void => this.openForm(draft);
    const onWish = (wish: ArchiveRecord): void => openWish(archive, wish, onDraft);
    const onBack = (): void => this.router.back();
    const onPeriod = (period: RecapPeriod): void => this.router.go({ screen: 'recap', period });
    this.home = new Home(archive, {
      onOpen: open,
      onWall: (categoryId) => this.openWall(categoryId),
      onAdd: (categoryId) => this.add(categoryId),
      onDraft,
      onWishes: () => this.router.go({ screen: 'wishes' }),
      onWish,
      onAddWish: () => this.addWish(),
      onRecap: onPeriod,
      onImport: () => this.openSettings(),
    });
    this.wishes = new Wishes(archive, { onBack, onOpen: onWish, onDraft, onAdd: (categoryId) => this.addWish(categoryId) });
    this.recap = new RecapView(archive, { onBack, onOpen: open, onDraft, onPeriod, onMove: (period) => this.router.replace({ screen: 'recap', period }) });
    this.wall = new Wall(archive, {
      onOpen: open,
      onBack,
      onCategory: (categoryId) => {
        this.router.replace({ screen: 'wall', categoryId });
        this.wall.show(categoryId);
      },
      onAdd: (categoryId) => this.add(categoryId),
      onDraft,
    });
    this.detail = new Detail(archive, {
      onBack,
      onEdit: (record) => this.openForm(RecordDraft.edit(record)),
      onAgain: (record) => this.openForm(RecordDraft.again(record, today())),
      onFinish: (record) => this.openForm(RecordDraft.finish(record)),
      onMove: ({ id }) => {
        if (this.router.current.screen === 'detail') {
          this.router.replace({ screen: 'detail', id });
        }
      },
    });
    archive.onChange(() => this.refresh());
  }

  start(): void {
    if (this.archive.needsCategoryChoice) {
      const first = createFirstCategories(this.archive, () => {
        first.remove();
        this.start();
      });
      document.body.append(first);
      return;
    }
    const others = [this.wall, this.wishes, this.recap, this.detail].map(({ element }) => element);
    document.body.append(this.homeTools, this.home.element, ...others, this.addBtn);
    for (const element of others) {
      element.hidden = true;
    }
    this.home.render();
    let isScrolled = false;
    window.addEventListener('scroll', () => {
      if (window.scrollY > 4 !== isScrolled) {
        isScrolled = !isScrolled;
        document.documentElement.classList.toggle('is-scrolled', isScrolled);
      }
    }, { passive: true });
    this.router.start();
  }

  private show(route: Route, scrollY: number): void {
    const { screen } = route;
    // 기록이 사라졌거나 브라우저에 남은 이동 기록이 잘못됐으면 앞 화면으로 간다.
    if ((route.screen === 'detail' && !this.archive.find(route.id)) || (route.screen === 'recap' && !isRecapPeriod(route.period))) {
      this.router.back();
      return;
    }
    this.home.element.hidden = this.homeTools.hidden = screen !== 'home';
    this.wall.element.hidden = screen !== 'wall';
    this.wishes.element.hidden = screen !== 'wishes';
    this.recap.element.hidden = screen !== 'recap';
    this.detail.element.hidden = screen !== 'detail';
    this.addBtn.hidden = screen === 'detail' || screen === 'recap';
    this.addBtn.setAttribute('aria-label', screen === 'wishes' ? '보고 싶은 작품 담기' : '작품 꽂기');
    if (route.screen === 'wall') {
      this.wall.show(route.categoryId);
    } else if (route.screen === 'wishes') {
      this.wishes.render();
    } else if (route.screen === 'recap') {
      this.recap.show(route.period);
    } else if (route.screen === 'detail') {
      if (!this.context.includes(route.id)) {
        this.context = sortRecords(this.archive.records, 'recent').map(({ id }) => id);
      }
      this.detail.open(route.id, this.context);
    }
    window.scrollTo(0, scrollY);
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
    flyPoster(from, update, () => (route.screen === 'detail' ? this.detail.activePoster
      : route.screen === 'wall' ? this.wall.findPoster(id) : route.screen === 'recap' ? this.recap.findPoster(id)
        : route.screen === 'home' ? this.home.findPoster(id) : null));
    if (route.screen === 'detail') {
      this.detail.focus();
    }
  }

  private refresh(): void {
    if (!this.home.element.isConnected) {
      return;
    }
    this.home.render();
    const { current } = this.router;
    if (current.screen === 'wall') {
      this.wall.render();
    } else if (current.screen === 'wishes') {
      this.wishes.render();
    } else if (current.screen === 'recap') {
      this.recap.render();
    } else if (current.screen === 'detail') {
      // 넘기는 중에 바뀌어도 보고 있던 작품에 머문다. 여기나 다른 기기에서 지웠으면 같은 작품의 남은 기록을 보여 주고, 없으면 돌아간다.
      const id = this.detail.getSurvivor();
      if (id !== undefined) {
        this.detail.show(id);
      } else {
        this.router.back();
      }
    }
  }

  private openWall(categoryId: CategoryId | 'all'): void {
    this.wall.clear();
    this.router.go({ screen: 'wall', categoryId });
  }

  private openSettings(): void {
    openSettings(this.archive, this.sync,
      () => createHeroViewSetting(createHeroThemeSetting(this.archive, () => this.home.hero.redraw())),
      { read: () => readPrefs().homeOrder, save: (homeOrder) => savePrefs({ homeOrder }) });
  }

  private openSearch(): void {
    // 아이폰은 누른 순간에 초점을 옮겨야 키보드를 띄우므로 움직임 없이 바꾼다.
    this.isInstant = true;
    this.openWall('all');
    this.isInstant = false;
    this.wall.focusSearch();
  }

  /** 마지막에 꽂은 카테고리. 숨겼거나 지웠으면 첫 카테고리. */
  private get defaultCategory(): CategoryId {
    const { shownCategories } = this.archive;
    const { lastCategory } = readPrefs();
    return (shownCategories.find(({ id }) => id === lastCategory) ?? shownCategories[0]).id;
  }

  private add(categoryId?: CategoryId): void {
    const { current } = this.router;
    const shown = current.screen === 'wall' && current.categoryId !== 'all' ? current.categoryId : undefined;
    this.openForm(new RecordDraft(categoryId ?? shown ?? this.defaultCategory, today()));
  }

  private addWish(categoryId?: CategoryId): void {
    openWishSearch(this.archive, new RecordDraft(categoryId ?? this.defaultCategory, null));
  }

  private openForm(draft: RecordDraft): void {
    openEntryForm(this.archive, draft, (record) => {
      if (draft.editing) {
        showToast('고쳐 두었어요');
        return;
      }
      const isHome = this.router.current.screen === 'home';
      showToast('서재에 꽂았어요', {
        action: isHome ? undefined : {
          label: '보기',
          run: () => {
            this.context = [record.id];
            this.router.go({ screen: 'detail', id: record.id });
          },
        },
      });
      if (isHome) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }
}

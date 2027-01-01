/** 홈의 큰 포스터: 앱을 열 때마다 설정에서 고른 주제의 작품을 새로 꺼내 놓고 넘겨 본다. */
import type { Archive } from '../shared/archive';
import { formatAgo, today } from '../shared/dates';
import { h } from '../shared/dom';
import { icon } from '../shared/icons';
import { createStars, setStars } from '../shared/ui/stars';
import { getAverageRating } from '../shared/works';
import { getHeroWorks, type HeroTheme, heroThemeTexts, pickHeroTheme } from '../services/heroTheme';
import type { ArchiveRecord } from '../types/record';
import { createLibraryPoster } from './cover';
import { Coverflow } from './coverflow';
import { PosterGlow, preloadGlow } from './posterGlow';
import { attachPosterMenu, type OpenDraft } from './posterMenu';
import { readPrefs, savePrefs } from './prefs';

const COUNT = 12;
/** 이만큼(ms) 떠나 있다가 돌아오면 앱을 새로 연 것으로 친다. */
const AWAY = 10 * 60_000;

interface HeroHandlers {
  onOpen(record: ArchiveRecord, context: readonly ArchiveRecord[], source: HTMLElement | null): void;
  onDraft: OpenDraft;
  onAdd(): void;
  onImport(): void;
}

export class Hero {
  readonly element = h('section', { class: 'lib-hero', 'aria-label': '큰 포스터로 보기' });
  readonly glow: PosterGlow;
  private readonly archive: Archive;
  private readonly handlers: HeroHandlers;
  private readonly heading = h('h2', { class: 'lib-hero-label' });
  private readonly name = h('p', { class: 'lib-hero-name' });
  private readonly date = h('span', {});
  private readonly stars = createStars(0);
  private readonly head: HTMLElement;
  private readonly shuffleBtn = h('button', { class: 'lib-shuffle', onclick: () => this.shuffle() }, icon('shuffle'), '아무거나 꺼내기');
  private readonly caption = h('div', { class: 'lib-hero-caption', 'aria-live': 'polite' },
    this.name, h('p', { class: 'lib-hero-meta' }, this.stars, this.date));
  private readonly flow = new Coverflow({
    label: '큰 포스터',
    createPoster: (record) => {
      const poster = createLibraryPoster(this.archive, record, 250, true);
      poster.dataset.id = record.id;
      preloadGlow(record);
      return poster;
    },
    onCreate: (button, record) => attachPosterMenu(this.archive, button, record.title, () => this.archive.getSameWork(record), this.handlers.onDraft),
    onChange: (record) => this.showCaption(record),
    onSettle: (record, neighbors) => void this.glow.show(record, neighbors, () => this.flow.isMoving),
    onOpen: (record) => this.handlers.onOpen(record, this.records, this.flow.activePoster),
  });
  private theme: HeroTheme = 'newest';
  private records: readonly ArchiveRecord[] = [];
  private captioned: ArchiveRecord | undefined;
  private newestId: string | undefined;
  private leftAt = Infinity;

  constructor(archive: Archive, handlers: HeroHandlers) {
    this.archive = archive;
    this.handlers = handlers;
    this.glow = new PosterGlow(archive);
    this.head = h('div', { class: 'lib-hero-head' }, this.heading, this.shuffleBtn);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.leftAt = Date.now();
      } else if (Date.now() - this.leftAt >= AWAY && this.element.checkVisibility() && this.archive.records.length > 0) {
        // 다른 화면이 열려 있으면 돌아갈 포스터가 사라지지 않게 그대로 둔다.
        this.draw();
      }
    });
  }

  /** isFresh면 포스터를 모두 새로 만든다. */
  render(isFresh: boolean): void {
    const { records } = this.archive;
    if (records.length === 0) {
      this.newestId = undefined;
      this.records = [];
      this.glow.clear();
      this.showEmpty();
      return;
    }
    this.shuffleBtn.hidden = records.length <= 3;
    if (!this.flow.element.isConnected) {
      this.element.replaceChildren(this.head, this.flow.element, this.caption);
    }
    const before = this.newestId;
    this.newestId = getHeroWorks(records, 'newest', 1, today())[0].id;
    if (before === undefined) {
      this.draw(isFresh);
    } else if (before !== this.newestId && (this.theme === 'newest' || this.archive.find(before))) {
      // 새로 꽂은 작품은 어느 주제를 보고 있었든 바로 보여 준다. 가장 새 작품이 지워진 때는 보던 주제에 머문다.
      this.showNewest(isFresh);
    } else {
      this.refresh(isFresh);
    }
  }

  /** 설정에서 주제를 바꿨을 때 부른다. */
  redraw(): void {
    if (this.archive.records.length > 0) {
      this.draw();
    }
  }

  /** 앱을 열 때 보여 줄 작품을 새로 펼친다. 지난번과 같은 작품이 가운데에 오지 않게 한다. */
  private draw(isFresh = false): void {
    const { heroTheme, lastHeroTheme, lastHeroWork } = readPrefs();
    const now = today();
    const theme = pickHeroTheme(this.archive.records, heroTheme, lastHeroTheme, now);
    const works = getHeroWorks(this.archive.records, theme, COUNT, now);
    if (works.length > 1 && theme !== 'newest' && works[0].id === lastHeroWork) {
      [works[0], works[1]] = [works[1], works[0]];
    }
    savePrefs({ lastHeroTheme: theme, lastHeroWork: works[0]?.id ?? '' });
    this.show(theme, works, isFresh);
  }

  private showNewest(isFresh = false): void {
    this.show('newest', getHeroWorks(this.archive.records, 'newest', COUNT, today()), isFresh);
  }

  private shuffle(): void {
    this.show('random', getHeroWorks(this.archive.records, 'random', COUNT, today()));
    this.heading.replaceChildren(h('button', {
      class: 'lib-hero-back', 'aria-label': '새로 꽂은 작품으로 돌아가기',
      onclick: () => {
        this.showNewest();
        this.deal();
      },
    }, icon('back'), heroThemeTexts.newest[0]));
    this.deal();
  }

  private show(theme: HeroTheme, works: readonly ArchiveRecord[], isFresh = false): void {
    this.theme = theme;
    this.heading.textContent = heroThemeTexts[theme][0];
    const [placed, index] = placeInCenter(works);
    this.records = placed;
    this.flow.setRecords(placed, index, isFresh);
  }

  /** 꺼내 둔 작품과 보던 자리를 지키며 바뀐 포스터만 다시 만든다. */
  private refresh(isFresh: boolean): void {
    const works = this.theme === 'newest' ? placeInCenter(getHeroWorks(this.archive.records, 'newest', COUNT, today()))[0]
      : this.records.map(({ id }) => this.archive.find(id)).filter((record) => record !== undefined);
    if (works.length === 0) {
      this.showNewest(isFresh);
      return;
    }
    if (isFresh || works.length !== this.records.length || works.some((record, index) => record !== this.records[index])) {
      const at = works.findIndex(({ id }) => id === this.captioned?.id);
      this.records = works;
      this.flow.setRecords(works, at < 0 ? Math.floor(works.length / 2) : at, isFresh);
    } else if (this.captioned) {
      // 평균 별점은 다른 시즌을 고쳐도 바뀐다.
      this.showCaption(this.captioned);
    }
  }

  /** 포스터를 새로 펼쳐 놓는 움직임. */
  private deal(): void {
    this.flow.element.classList.remove('is-dealt');
    void this.flow.element.offsetWidth;
    this.flow.element.classList.add('is-dealt');
  }

  private showCaption(record: ArchiveRecord): void {
    this.captioned = record;
    // 넘기는 동안 계속 불리므로 요소를 다시 만들지 않고 값만 바꾼다.
    this.name.textContent = record.title;
    setStars(this.stars, getAverageRating(this.archive.getSameWork(record)));
    this.date.hidden = !record.watchedDate;
    this.date.textContent = record.watchedDate ? formatAgo(record.watchedDate) : '';
  }

  private showEmpty(): void {
    this.element.replaceChildren(h('div', { class: 'lib-hero-empty' },
      h('div', { class: 'lib-empty-frame', 'aria-hidden': 'true' }, icon('library')),
      h('p', {}, '첫 작품을 꽂아 보세요'),
      h('p', { class: 'hint' }, '쓰던 기록이 있으면 설정에서 파일이나 기기 연결로 가져올 수 있어요.'),
      h('div', { class: 'lib-hero-empty-actions' },
        h('button', { class: 'btn btn-primary', onclick: () => this.handlers.onAdd() }, '작품 꽂기'),
        h('button', { class: 'btn btn-quiet', onclick: () => this.handlers.onImport() }, '기록 가져오기'))));
  }
}

/** 첫 작품을 가운데 두고 나머지를 오른쪽, 왼쪽 차례로 놓아 양옆이 비지 않게 한다. */
function placeInCenter(records: readonly ArchiveRecord[]): [ArchiveRecord[], number] {
  const left = records.filter((_, index) => index > 0 && index % 2 === 0).reverse();
  const right = records.filter((_, index) => index % 2 === 1);
  return [[...left, ...records.slice(0, 1), ...right], left.length];
}

/** 엄지가 닿는 노란 입력판. 제목 입력 → 결과 고르기 → 별점의 세 단계를 한자리에서 오간다. */
import type { Archive } from '../../shared/archive';
import { today } from '../../shared/dates';
import { h, isPlainEnter } from '../../shared/dom';
import { icon } from '../../shared/icons';
import { LiveSearch } from '../../shared/liveSearch';
import { RecordDraft } from '../../shared/recordDraft';
import type { ArchiveRecord, CategoryId, Rating } from '../../types/record';
import { createRateCard, type RateCard } from './rateCard';
import { Results } from './results';

/** 이 폭부터 입력판이 왼쪽을 채우고 결과가 입력란 아래로 펼쳐진다. */
export const wide = matchMedia('(min-width: 900px)');

export class Dock {
  readonly element = h('section', { class: 'qk-dock', 'aria-label': '새 기록' });
  private readonly archive: Archive;
  private readonly onSaved: (record: ArchiveRecord, draft: RecordDraft) => void;
  private readonly search = new LiveSearch((state) => this.results.render(state, this.input.value.trim()));
  private readonly results: Results;
  private readonly input = h('input', {
    type: 'search', class: 'qk-input', placeholder: '제목을 적어 주세요', 'aria-label': '방금 본 작품 제목',
    autocomplete: 'off', enterkeyhint: 'go', maxLength: 200, oninput: () => this.run(),
    onkeydown: (event: KeyboardEvent) => this.handleKey(event),
  });
  private readonly clearBtn = h('button', { class: 'round-btn', 'aria-label': '지우기', hidden: true, onclick: () => this.clear(true) }, icon('close'));
  private readonly scopes = h('div', { class: 'qk-chips qk-scopes', role: 'group', 'aria-label': '찾을 카테고리' });
  private readonly finder = h('div', { class: 'qk-finder' });
  private scope: CategoryId | undefined;
  private card: RateCard | undefined;

  constructor(archive: Archive, onSaved: (record: ArchiveRecord, draft: RecordDraft) => void) {
    this.archive = archive;
    this.onSaved = onSaved;
    this.results = new Results(archive, {
      onPick: ({ categoryId, result }) => {
        const draft = this.createDraft(categoryId);
        draft.selectWork(result);
        this.rate(draft);
      },
      onDirect: (title) => {
        const draft = this.createDraft(this.scope ?? archive.categories.items[0].id);
        draft.setTitle(title);
        this.rate(draft);
      },
      onRetry: () => this.search.retry(),
    });
    this.results.element.hidden = true;
    this.finder.append(
      h('h1', { class: 'qk-prompt' }, '방금 뭐 봤어요?'),
      this.results.element, this.scopes,
      h('div', { class: 'qk-field' }, icon('search'), this.input, this.clearBtn),
      h('p', { class: 'qk-keys' }, h('kbd', {}, '↑'), h('kbd', {}, '↓'), ' 고르기  ', h('kbd', {}, 'Enter'), ' 선택  ', h('kbd', {}, '1'), '–', h('kbd', {}, '5'), ' 별점 매기고 저장'));
    this.element.append(this.finder);
    document.addEventListener('keydown', (event) => this.handleGlobalKey(event));
  }

  render(): void {
    this.scopes.replaceChildren(...[{ id: undefined, label: '전체' }, ...this.archive.categories.items].map(({ id, label }) => h('button', {
      class: 'qk-chip', 'aria-pressed': id === this.scope,
      // 칩을 눌러도 키보드가 내려가지 않게 한다.
      onpointerdown: (event: Event) => event.preventDefault(),
      onclick: () => {
        const { scrollLeft } = this.scopes;
        this.scope = id;
        this.render();
        this.scopes.scrollLeft = scrollLeft;
        this.run(true);
      },
    }, label)));
  }

  focus(): void {
    this.input.focus({ preventScroll: true });
  }

  /** 별점 단계로 넘어간다. 한 번 더 기록하거나 되돌릴 때는 여기서 바로 시작한다. */
  rate(draft: RecordDraft): void {
    this.input.blur();
    this.card = createRateCard(this.archive, draft, { onSave: () => this.save(draft), onCancel: () => this.cancel() });
    this.element.replaceChildren(this.card.element);
    this.element.dataset.step = 'rate';
    this.card.focus();
  }

  private createDraft(categoryId: CategoryId): RecordDraft {
    return new RecordDraft(categoryId, today());
  }

  private save(draft: RecordDraft): void {
    const built = draft.build();
    const saved = built.ok ? this.archive.save(built.payload, null) : built;
    if (!saved.ok) {
      this.card?.showError(saved.error);
      return;
    }
    this.showFinder();
    this.clear(false);
    this.onSaved((saved as { record: ArchiveRecord }).record, draft);
  }

  private cancel(): void {
    this.showFinder();
    this.focus();
  }

  private showFinder(): void {
    this.card = undefined;
    this.element.replaceChildren(this.finder);
    this.element.dataset.step = this.input.value.trim() ? 'search' : '';
  }

  private clear(shouldFocus: boolean): void {
    this.input.value = '';
    this.scope = undefined;
    this.render();
    this.run();
    if (shouldFocus) {
      this.focus();
    }
  }

  private run(isImmediate = false): void {
    const hasText = this.input.value.trim() !== '';
    this.clearBtn.hidden = !hasText;
    this.element.dataset.step = hasText ? 'search' : '';
    const ids = this.scope ? [this.scope] : this.archive.categories.items.map(({ id }) => id);
    this.search.setQuery(this.input.value, ids, isImmediate);
  }

  private handleKey(event: KeyboardEvent): void {
    if (isPlainEnter(event)) {
      event.preventDefault();
      if (this.search.state.status === 'loading') {
        this.run(true);
      } else {
        this.results.choose();
      }
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !event.isComposing) {
      event.preventDefault();
      // 아이폰 배치에서는 위로 갈수록 다음 결과다.
      this.results.move((event.key === 'ArrowDown') === wide.matches ? 1 : -1);
    } else if (event.key === 'Escape' && this.input.value) {
      event.preventDefault();
      this.clear(true);
    }
  }

  private handleGlobalKey(event: KeyboardEvent): void {
    const isTyping = (event.target as Element).matches('input, textarea');
    if (isTyping || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) {
      return;
    }
    if (this.card && /^[0-5]$/.test(event.key)) {
      event.preventDefault();
      this.card.rate(Number(event.key) as Rating);
    } else if (this.card && event.key === 'Escape') {
      this.cancel();
    } else if (!this.card && event.key === '/') {
      event.preventDefault();
      this.focus();
    }
  }
}

/** 고른 작품에 별을 매기는 카드. 별에서 손을 떼는 순간 저장한다. */
import type { Archive } from '../../shared/archive';
import { h } from '../../shared/dom';
import { icon } from '../../shared/icons';
import type { RecordDraft } from '../../shared/recordDraft';
import { DateChips } from '../../shared/ui/dateChips';
import { enablePhotoDrop, pickPhoto } from '../../shared/ui/photo';
import { createPoster, setPoster } from '../../shared/ui/poster';
import { StarInput } from '../../shared/ui/stars';
import type { Rating } from '../../types/record';
import { createThumbCover } from './thumb';

interface RateHandlers {
  onSave(): void;
  onCancel(): void;
}

export interface RateCard {
  element: HTMLElement;
  showError(message: string): void;
  /** 숫자 키로 매긴 점수를 바로 저장한다. */
  rate(rating: Rating): void;
  focus(): void;
}

export function createRateCard(archive: Archive, draft: RecordDraft, { onSave, onCancel }: RateHandlers): RateCard {
  // 되돌린 뒤 같은 별을 눌러도 저장되도록 늘 빈 별에서 시작한다.
  draft.rating = 0;
  const options = { width: 84, eager: true, cover: () => createThumbCover(archive.getCategory(draft.categoryId)) };
  const poster = createPoster(draft.posterUrl, { ...options, class: 'qk-thumb' });
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const showError = (message: string): void => {
    error.textContent = message;
    error.hidden = false;
  };
  const photo = { onPick: (url: string) => draft.setPoster(url), onError: showError };
  const chips = h('div', { class: 'qk-chips', role: 'group', 'aria-label': '카테고리' },
    ...archive.categories.items.map(({ id, label }) => h('button', {
      class: 'qk-chip', 'data-id': id, onclick: () => draft.set({ categoryId: id }),
    }, label)));
  let shown = '';
  const update = (): void => {
    for (const chip of chips.children) {
      chip.setAttribute('aria-pressed', String((chip as HTMLElement).dataset.id === draft.categoryId));
    }
    const key = draft.posterUrl ?? draft.categoryId;
    if (key !== shown) {
      shown = key;
      setPoster(poster, draft.posterUrl, options);
    }
  };
  const rate = (rating: Rating): void => {
    stars.set(rating);
    draft.set({ rating });
    onSave();
  };
  const stars = new StarInput({
    value: 0,
    onChange: (rating) => draft.set({ rating }),
    // 별 밖으로 밀어 0점이 되면 마음을 바꾼 것으로 보고 저장하지 않는다.
    onCommit: (rating) => { if (rating > 0) rate(rating); },
  });
  const element = h('div', { class: 'qk-rate' },
    h('div', { class: 'qk-rate-work' },
      h('button', { class: 'qk-rate-photo', 'aria-label': '내 사진으로 바꾸기', onclick: () => pickPhoto(photo) }, poster, h('span', {}, icon('camera'))),
      h('div', { class: 'qk-rate-text' },
        h('h2', { tabindex: -1 }, draft.title), draft.reference?.releaseYear && h('p', {}, draft.reference.releaseYear)),
      h('button', { class: 'round-btn', 'aria-label': '다른 작품 고르기', onclick: onCancel }, icon('close'))),
    chips,
    new DateChips(draft.watchedDate, (watchedDate) => draft.set({ watchedDate })).element,
    error,
    stars.element,
    h('div', { class: 'qk-rate-foot' }, h('p', {}, '별을 누르면 바로 저장돼요'),
      h('button', { class: 'text-btn', onclick: () => rate(0) }, '별점 없이 저장')));
  enablePhotoDrop(element, photo);
  draft.onChange = update;
  update();
  return {
    element, rate,
    showError: (message) => {
      stars.set(0);
      showError(`${message} 별을 누르면 다시 저장해요.`);
    },
    focus: () => {
      element.querySelector<HTMLElement>('.star-input-btn')?.focus({ preventScroll: true });
      chips.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    },
  };
}

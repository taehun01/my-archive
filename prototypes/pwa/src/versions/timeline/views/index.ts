/** 타임라인의 보기 목록. 같은 구역(달, 점수)을 저마다 다르게 늘어놓는다. */
import { type Variant, VariantChoice } from '../../../shared/variants';
import type { Archive } from '../../../shared/archive';
import type { ArchiveRecord } from '../../../types/record';
import type { Section } from '../sections';
import { renderCalendar } from './calendar';
import { renderFlow } from './flow';
import { renderList } from './list';
import { renderPosters } from './posters';
import { renderYear } from './year';

export interface ViewContext {
  archive: Archive;
  sections: readonly Section[];
  /** 기록마다 같은 작품의 몇 번째 기록인지. */
  nth: ReadonlyMap<string, number>;
  onOpen(record: ArchiveRecord): void;
}

export interface FeedView extends Variant {
  /** 구역마다 .tl-section[data-key]와 header를, 기록마다 data-id를 넣어야 시간 이동과 선택 표시가 따라온다. */
  render(context: ViewContext): Node[];
}

export const views = new VariantChoice<FeedView>('my-archive:timeline:view', '타임라인 보기', [
  { id: 'flow', label: '흐름', render: renderFlow },
  { id: 'calendar', label: '달력', render: renderCalendar },
  { id: 'list', label: '목록', render: renderList },
  { id: 'posters', label: '포스터', render: renderPosters },
  { id: 'year', label: '한 해', render: renderYear },
]);

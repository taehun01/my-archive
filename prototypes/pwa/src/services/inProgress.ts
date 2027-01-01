/** 보거나 읽는 중인 작품을 나중에 시작한 것부터. */
import { daysBetween } from '../shared/dates';
import { pickWorks } from '../shared/works';
import type { ArchiveRecord } from '../types/record';
import { getDateMode, isInProgress } from './recordFields';
import { sortRecords } from './recordSort';

/** 시작하자마자 '하는 중'이 되고 끝이 없는 것도 많은 게임은 시작한 지 이만큼까지만 넣는다. */
const GAME_DAYS = 60;

export function getInProgress(records: readonly ArchiveRecord[], now: string): ArchiveRecord[] {
  return pickWorks(sortRecords(records.filter((record) => isInProgress(record) && (getDateMode(record.categoryId) !== 'ending'
    || (Boolean(record.startDate) && daysBetween(now, record.startDate!) <= GAME_DAYS))), 'recent'));
}

/** 작품 정보나 포스터 주소가 빠진 기록을 서버에서 미리 받아 채운다. 사용자가 적은 값은 바꾸지 않는다. */
import type { MovieMetadata } from '../types/movie';
import type { ArchiveRecord } from '../types/record';
import { getDetailEndpoint, getMetadataFieldsFor, getRecordPosterUrl, getWorkDetails, hasMissingDetails, mergeMetadata } from './workDetails';

/** 한 번에 받는 개수. 다 받기 전에 앱을 닫아도 여기까지는 남는다. */
const BATCH = 20;
/** 이만큼 잇달아 받지 못하면 연결이 없는 것으로 보고 그만둔다. */
const MAX_FAILURES = 3;
/** 앱을 닫을 때까지 같은 기록을 다시 묻지 않는다. */
const tried = new Set<string>();

const isPosterUnknown = (record: ArchiveRecord): boolean => (
  getRecordPosterUrl(record) === undefined && record.movie !== undefined && getDetailEndpoint(record.movie) !== null);

/** 저장하지 않은 항목만 채운다. */
export function fillRecord(record: ArchiveRecord, metadata: Partial<MovieMetadata> | undefined, posterUrl: string | null | undefined): ArchiveRecord {
  const { movie } = record;
  if (!movie) {
    return record;
  }
  const merged = mergeMetadata(record.movieMetadata, metadata ?? {});
  return {
    ...record,
    movie: getRecordPosterUrl(record) === undefined && posterUrl ? { ...movie, posterUrl } : movie,
    movieMetadata: Object.fromEntries(getMetadataFieldsFor(movie.mediaType).filter((field) => merged[field] !== undefined).map((field) => [field, merged[field]])),
  };
}

/** 채운 기록만 돌려준다. 더 채울 것이 없으면 빈 목록이다. */
export async function fetchMissingDetails(records: readonly ArchiveRecord[]): Promise<ArchiveRecord[]> {
  const filled: ArchiveRecord[] = [];
  let failed: string[] = [];
  for (const record of records) {
    if (filled.length >= BATCH || failed.length >= MAX_FAILURES) {
      break;
    }
    if (tried.has(record.id) || !(hasMissingDetails(record) || isPosterUnknown(record))) {
      continue;
    }
    try {
      const details = await getWorkDetails(record.movie!);
      filled.push(fillRecord(record, details, details.posterUrl));
      // 연결은 되는데 받지 못한 작품은 서버에 없는 것이다.
      [record.id, ...failed].forEach((id) => tried.add(id));
      failed = [];
    } catch {
      failed.push(record.id);
    }
  }
  return filled;
}

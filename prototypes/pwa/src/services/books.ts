/** 예스24 책의 정보. 기록에는 상품번호와 사용자가 고친 것만 저장하고, 나머지는 기기에 잠시만 둔다. 아이폰 앱의 Book.swift와 같은 규칙이다. */
import type { MovieMetadata, MovieReference, MovieSearchResult } from '../types/movie';
import type { ArchiveRecord } from '../types/record';
import { getMetadataFieldsFor } from './workDetails';

const STORAGE_KEY = 'my-archive:books:v1';
const DAY = 86_400_000;
/** 이만큼 지나면 새로 받는다. */
const FRESH = 7 * DAY;
/** 이만큼 새로 받지 못하면 지운다. */
const KEPT = 30 * DAY;
const UNKNOWN_TITLE = '정보를 받지 못한 책';
const FIELDS = getMetadataFieldsFor('book');

interface Book {
  readonly title: string;
  readonly releaseYear: string | null;
  readonly metadata: Partial<MovieMetadata>;
  readonly fetchedAt: number;
}

type BookContent = Pick<ArchiveRecord, 'title' | 'posterUrl' | 'movie' | 'movieMetadata'>;

/** 이번에 검색에서 찾은 책. 서재에 넣을 때 저장한다. */
const found = new Map<number, Book>();

function read(): Record<string, Book> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, Book>;
  } catch {
    return {};
  }
}

let books = read();

/** 저장하지 못해도 열어 둔 동안에는 쓸 수 있다. 다음에 다시 받는다. */
function write(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
  } catch {
    // 저장 공간이 부족하다.
  }
}

function toBook({ title, releaseYear, metadata = {} }: MovieSearchResult): Book {
  return { title, releaseYear, metadata, fetchedAt: Date.now() };
}

export function rememberBooks(results: readonly MovieSearchResult[]): void {
  for (const result of results) {
    if (result.yes24Id !== undefined) {
      found.set(result.yes24Id, toBook(result));
    }
  }
}

/** 검색에서 찾아 서재에 넣은 책의 정보를 기기에 둔다. */
export function keepBook({ movie }: Pick<ArchiveRecord, 'movie'>): void {
  const book = movie?.yes24Id === undefined ? undefined : found.get(movie.yes24Id);
  if (book) {
    books = { ...books, [movie!.yes24Id!]: book };
    write();
  }
}

/** 책의 정보와 다른 항목만 남긴다. 사용자가 고친 것이다. */
function pickChanges(metadata: Partial<MovieMetadata>, book: Book | undefined): Partial<MovieMetadata> {
  return Object.fromEntries(FIELDS
    .filter((field) => metadata[field] !== undefined
      && (!book || JSON.stringify(metadata[field]) !== JSON.stringify(book.metadata[field])))
    .map((field) => [field, metadata[field]]));
}

/** 저장할 모습. 예스24의 책이면 사용자가 고친 것만 남긴다. */
export function withoutBook<Content extends BookContent>(record: Content): Content {
  const id = record.movie?.yes24Id;
  if (id === undefined) {
    return record;
  }
  const { posterUrl, ...rest } = record;
  // 화면에 채워 둔 정보와 방금 검색한 정보는 모두 사용자가 고친 것이 아니다.
  const own = pickChanges(pickChanges(record.movieMetadata ?? {}, books[id]), found.get(id));
  const { mediaType, externalId } = record.movie!;
  return {
    ...rest,
    title: '',
    ...(posterUrl === undefined || posterUrl?.startsWith('https://image.yes24.com/') ? {} : { posterUrl }),
    movie: { mediaType, externalId, yes24Id: id, releaseYear: null } satisfies MovieReference,
    movieMetadata: Object.keys(own).length > 0 ? own : undefined,
  } as Content;
}

/** 화면에 보여 줄 모습. 사용자가 고치지 않은 것을 책의 정보로 채운다. 표지 주소는 상품번호로 만든다. */
export function withBook(record: ArchiveRecord): ArchiveRecord {
  const { movie } = record;
  if (movie?.yes24Id === undefined) {
    return record;
  }
  const book = books[movie.yes24Id];
  return {
    ...record,
    title: book?.title ?? UNKNOWN_TITLE,
    movie: { ...movie, releaseYear: book?.releaseYear ?? null, posterUrl: `https://image.yes24.com/goods/${movie.yes24Id}/L` },
    movieMetadata: { ...book?.metadata, ...Object.fromEntries(Object.entries(record.movieMetadata ?? {}).filter(([, value]) => value !== undefined)) },
  };
}

/** 13자리로 맞춘 ISBN. 10자리는 바꾸고, 번호가 아니면 null. */
function toIsbn13(text: string): string | null {
  const id = text.replace(/-/g, '');
  if (/^97[89]\d{10}$/.test(id)) {
    return id;
  }
  if (!/^\d{9}[\dXx]$/.test(id)) {
    return null;
  }
  const body = '978' + id.slice(0, 9);
  const sum = [...body].reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return body + String((10 - sum % 10) % 10);
}

/** 상품번호를 모르는 책의 ISBN. 다른 곳에서 찾아 저장한 예전 책이다. */
export function getUnlinkedIsbn({ movie }: ArchiveRecord): string | null {
  return movie?.mediaType === 'book' && movie.yes24Id === undefined && movie.externalId ? toIsbn13(movie.externalId) : null;
}

/** 예전 책을 예스24의 책으로 바꾼다. 예전 검색에는 쪽수가 없었으므로 쪽수는 사용자가 적은 것이고, 나머지는 고친 것인지 알 수 없어 버린다. */
export function linkBook(record: ArchiveRecord, yes24Id: number): ArchiveRecord {
  const { posterUrl, ...rest } = record;
  const pages = record.movieMetadata?.pages;
  return {
    ...rest,
    title: '',
    ...(posterUrl === null || posterUrl?.startsWith('data:') ? { posterUrl } : {}),
    movie: { mediaType: 'book', externalId: getUnlinkedIsbn(record) ?? record.movie?.externalId, yes24Id, releaseYear: null },
    movieMetadata: pages ? { pages } : undefined,
  };
}

/** 예스24에 없던 책. 앱을 닫을 때까지 다시 묻지 않는다. */
const gone = new Set<string>();

/** 없는 책이면 null. 끊기거나 연결하지 않았으면 던진다. */
async function load(path: string): Promise<MovieSearchResult | null> {
  if (gone.has(path)) {
    return null;
  }
  const response = await fetch('/api/books/' + path, { signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) {
    gone.add(path);
    return null;
  }
  if (!response.ok) {
    throw new Error('Book request failed');
  }
  return await response.json() as MovieSearchResult;
}

/** 예전 책을 찾아 바꾸고, 오래된 정보를 새로 받거나 지운다. 바꾼 기록을 돌려준다. hasNews는 화면을 다시 그려야 하는지. */
export async function refreshBooks(records: readonly ArchiveRecord[]): Promise<{ linked: ArchiveRecord[]; hasNews: boolean }> {
  const linked: ArchiveRecord[] = [];
  const before = books;
  const loaded: Record<string, Book> = {};
  const now = Date.now();
  const keep = (id: number, work: MovieSearchResult): void => {
    loaded[id] = toBook(work);
  };
  try {
    const ids = new Set<number>();
    for (const record of records) {
      const isbn = getUnlinkedIsbn(record);
      const work = isbn ? await load('isbn/' + isbn) : null;
      if (work?.yes24Id !== undefined) {
        linked.push(linkBook(record, work.yes24Id));
        keep(work.yes24Id, work);
      } else if (record.movie?.yes24Id !== undefined) {
        ids.add(record.movie.yes24Id);
      }
    }
    for (const id of ids) {
      const book = loaded[id] ?? before[id];
      if (!book || now - book.fetchedAt >= FRESH) {
        const work = await load(String(id));
        if (work) {
          keep(id, work);
        }
      }
    }
  } catch {
    // 받은 데까지 저장하고 다음에 이어서 받는다.
  }
  const used = new Set([...records, ...linked].map(({ movie }) => String(movie?.yes24Id)));
  // 받는 동안 서재에 넣은 책은 records에 없다.
  const isUsed = (id: string): boolean => used.has(id) || !(id in before);
  const kept = Object.fromEntries(Object.entries({ ...books, ...loaded }).filter(([id, { fetchedAt }]) => isUsed(id) && now - fetchedAt < KEPT));
  const hasNews = JSON.stringify(kept) !== JSON.stringify(books);
  if (hasNews) {
    books = kept;
    write();
  }
  return { linked, hasNews };
}

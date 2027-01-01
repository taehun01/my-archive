/** 진열장에서 찾는 말과 기록을 견준다. 띄어쓰기, 대소문자, 문장 부호는 무시하고, 첫소리(ㄱㅅㅊ)나 다 적지 않은 글자(기새)로도 찾는다. */
import type { ArchiveRecord } from '../types/record';

const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const FIRST = 0xac00;
const LAST = 0xd7a3;

function toKey(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[^\p{Alphabetic}\p{N}]/gu, '');
}

const isSyllable = (code: number): boolean => code >= FIRST && code <= LAST;

function isMatch(typed: string, letter: string, isLast: boolean): boolean {
  if (typed === letter) {
    return true;
  }
  const code = letter.charCodeAt(0);
  if (!isSyllable(code)) {
    return false;
  }
  const typedCode = typed.charCodeAt(0);
  if (!isSyllable(typedCode)) {
    return typed === INITIALS[Math.floor((code - FIRST) / 588)];
  }
  // 마지막 글자는 아직 받침을 적지 않았을 수 있다.
  return isLast && (typedCode - FIRST) % 28 === 0 && Math.floor((typedCode - FIRST) / 28) === Math.floor((code - FIRST) / 28);
}

function includes(text: string, query: string): boolean {
  const key = toKey(text);
  for (let start = 0; start + query.length <= key.length; start += 1) {
    let count = 0;
    while (count < query.length && isMatch(query[count], key[start + count], count === query.length - 1)) {
      count += 1;
    }
    if (count === query.length) {
      return true;
    }
  }
  return false;
}

/** 제목과 시즌, 만든 사람과 출연진의 이름에서 찾는다. 찾는 말이 비어 있으면 모두 남긴다. */
export function findRecords(records: readonly ArchiveRecord[], text: string): readonly ArchiveRecord[] {
  const typed = text.trim();
  if (!typed) {
    return records;
  }
  const query = toKey(typed);
  if (!query) {
    // 부호만 적었으면 적은 그대로 찾는다.
    return records.filter(({ title }) => title.includes(typed));
  }
  return records.filter(({ title, notes, movieMetadata }) => {
    if (includes(title + (notes?.season ?? ''), query)) {
      return true;
    }
    const { directors = [], cast = [], authors = [], developers = [] } = movieMetadata ?? {};
    // 한 글자로 이름까지 찾으면 거의 모든 작품이 나온다.
    return query.length > 1 && [...directors, ...cast, ...authors, ...developers].some((name) => includes(name, query));
  });
}

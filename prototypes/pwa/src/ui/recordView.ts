/** 목록·상세·검색 결과가 함께 쓰는 포스터, 제목, 별점·날짜 표시. */
import type { ArchiveRecord } from '../types/record';

export function getRecordPosterUrl(record: ArchiveRecord): string | null | undefined {
  return record.posterUrl !== undefined ? record.posterUrl : record.movie?.posterUrl;
}

function formatWatchedDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (match === null) {
    return isoDate;
  }
  return `${match[1]}.${match[2]}.${match[3]}`;
}

export function setMoviePoster(container: HTMLElement, posterUrl: string | null | undefined): void {
  if (container.querySelector('img')?.getAttribute('src') === posterUrl) {
    return;
  }
  container.replaceChildren();
  if (!posterUrl) {
    return;
  }
  const image = document.createElement('img');
  image.alt = '';
  image.width = 48;
  image.height = 72;
  image.loading = 'lazy';
  image.decoding = 'async';
  let triedSteamFallback = false;
  image.addEventListener('error', () => {
    if (!triedSteamFallback && posterUrl.endsWith('/library_600x900.jpg')) {
      triedSteamFallback = true;
      image.src = posterUrl.replace('/library_600x900.jpg', '/header.jpg');
      return;
    }
    image.remove();
  });
  image.src = posterUrl;
  container.appendChild(image);
}

export function setRecordTitle(element: HTMLElement, title: string, releaseYear: string | null | undefined): void {
  element.textContent = title;
  if (releaseYear) {
    const year = document.createElement('span');
    year.className = 'record-release-year';
    year.textContent = '(' + releaseYear + ')';
    element.append(' ', year);
  }
}

export function buildRecordMeta(record: ArchiveRecord, showDateLabel = false): HTMLElement {
  const meta = document.createElement('span');
  meta.className = 'record-meta';

  const rating = document.createElement('span');
  rating.className = 'record-rating';
  rating.setAttribute('aria-label', `별점 5점 만점에 ${record.rating}점`);

  const stars = document.createElement('span');
  stars.className = 'record-stars';
  stars.setAttribute('aria-hidden', 'true');

  for (let score = 1; score <= 5; score += 1) {
    const star = document.createElement('span');
    star.className =
      score <= record.rating
        ? 'record-star is-filled'
        : 'record-star is-empty';
    star.textContent = '★';
    stars.appendChild(star);
  }

  const ratingText = document.createElement('span');
  ratingText.className = 'record-rating-text';
  ratingText.textContent = `${record.rating}점`;

  rating.append(stars, ratingText);
  meta.appendChild(rating);

  if (record.watchedDate !== null || showDateLabel) {
    const date = document.createElement('span');
    date.className = 'record-date';
    if (showDateLabel) {
      date.append('감상 날짜 ');
    }
    if (record.watchedDate !== null) {
      const time = document.createElement('time');
      time.dateTime = record.watchedDate;
      time.textContent = formatWatchedDate(record.watchedDate);
      date.appendChild(time);
    } else {
      date.append('미입력');
    }
    meta.appendChild(date);
  }

  return meta;
}

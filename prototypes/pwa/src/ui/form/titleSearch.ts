/** 폼의 작품 제목 입력란과 작품 검색 결과. */
import type { CategoryId } from '../../types/record';
import type { MovieSearchResult } from '../../types/movie';
import { catalogs } from '../../services/categoryData';
import { requireElement, setError } from '../dom';
import { setMoviePoster } from '../recordView';

interface TitleSearchHandlers {
  onInput(): void;
  onSelect(result: MovieSearchResult): void;
}

export class TitleSearch {
  private readonly input = requireElement<HTMLInputElement>('title-input');
  private readonly error = requireElement('title-error');
  private readonly searchBtn = requireElement('movie-search-btn');
  private readonly status = requireElement('movie-search-status');
  private readonly results = requireElement('movie-search-results');
  private readonly handlers: TitleSearchHandlers;
  private categoryId: CategoryId = 'movie';
  private request: AbortController | null = null;

  constructor(handlers: TitleSearchHandlers) {
    this.handlers = handlers;
    this.input.addEventListener('input', () => {
      this.resetSearch();
      if (this.input.value.trim().length > 0) {
        this.setError(null);
      }
      handlers.onInput();
    });
    this.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
        event.preventDefault();
        void this.search();
      }
    });
    this.searchBtn.addEventListener('click', () => {
      void this.search();
    });
  }

  get value(): string {
    return this.input.value;
  }

  setCategory(categoryId: CategoryId): void {
    this.categoryId = categoryId;
    this.searchBtn.hidden = !catalogs.has(categoryId);
    this.input.enterKeyHint = catalogs.has(categoryId) ? 'search' : 'done';
  }

  reset(title = ''): void {
    this.resetSearch();
    this.input.value = title;
    this.setError(null);
  }

  resetSearch(): void {
    this.request?.abort();
    this.request = null;
    this.status.textContent = '';
    this.results.replaceChildren();
    this.results.hidden = true;
  }

  setError(message: string | null): void {
    setError(this.error, message, this.input);
  }

  focus(): void {
    this.input.focus();
  }

  private async search(): Promise<void> {
    const catalog = catalogs.get(this.categoryId);
    if (!catalog) {
      this.input.blur();
      return;
    }
    this.resetSearch();
    const query = this.input.value.trim();
    if (!query || query.length > 120) {
      this.setError(query ? '검색할 제목을 120자 이내로 입력해 주세요.' : '작품 제목을 입력해 주세요.');
      this.input.focus();
      return;
    }

    this.setError(null);
    this.searchBtn.focus();
    const request = new AbortController();
    this.request = request;
    this.status.textContent = '작품을 검색하는 중입니다.';

    try {
      const params = new URLSearchParams({ q: query });
      const response = await fetch('/api/' + catalog + '/search?' + params, { signal: request.signal });
      if (request.signal.aborted) {
        return;
      }
      if (response.status === 503 || response.status === 429) {
        this.status.textContent = response.status === 503
          ? '작품 검색이 아직 설정되지 않았습니다. 입력한 제목으로 저장할 수 있어요.'
          : '검색 요청이 많습니다. 잠시 후 다시 검색하거나 입력한 제목으로 저장해 주세요.';
        return;
      }
      if (!response.ok) {
        throw new Error('Movie search failed');
      }

      const { results } = await response.json() as { results: MovieSearchResult[] };
      if (!request.signal.aborted) {
        this.showResults(results);
      }
    } catch {
      if (!request.signal.aborted) {
        this.status.textContent =
          '작품을 검색하지 못했습니다. 다시 검색하거나 입력한 제목으로 저장해 주세요.';
      }
    } finally {
      if (this.request === request) {
        this.request = null;
      }
    }
  }

  private showResults(results: readonly MovieSearchResult[]): void {
    this.status.textContent = results.length === 0
      ? '검색 결과가 없습니다. 입력한 제목으로 저장할 수 있어요.'
      : '작품을 선택하거나 입력한 제목으로 저장할 수 있어요.';
    this.results.hidden = results.length === 0;
    this.results.append(...results.map((result) => this.buildResult(result)));
  }

  private buildResult(result: MovieSearchResult): HTMLLIElement {
    const { mediaType, title, releaseYear, originalTitle, subtitle, posterUrl } = result;
    const item = document.createElement('li');
    const button = document.createElement('button');
    const label = releaseYear ? title + ' (' + releaseYear + ')' : title;
    button.type = 'button';
    button.className = 'movie-search-result';

    const poster = document.createElement('span');
    poster.className = 'movie-poster';
    poster.setAttribute('aria-hidden', 'true');
    setMoviePoster(poster, posterUrl);

    const description = document.createElement('span');
    description.className = 'movie-search-description';
    const titleLabel = document.createElement('span');
    titleLabel.textContent = label;
    description.appendChild(titleLabel);
    const format = this.categoryId === 'animation' ? (mediaType === 'tv' ? 'TV 시리즈' : '영화') : '';
    const detailText = [format, subtitle ?? originalTitle].filter(Boolean).join(' · ');
    if (detailText) {
      const detail = document.createElement('span');
      detail.className = 'movie-search-result-detail';
      detail.textContent = detailText;
      description.appendChild(detail);
    }
    button.append(poster, description);

    button.addEventListener('click', () => {
      this.input.value = title;
      this.handlers.onSelect(result);
      this.resetSearch();
      this.status.textContent = label + ' 선택됨. 아래에서 이미지와 작품 정보를 수정할 수 있어요.';
      this.searchBtn.focus();
    });
    item.appendChild(button);
    return item;
  }
}

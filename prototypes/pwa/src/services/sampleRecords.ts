import type { ArchiveRecord } from '../types/record';
import { TMDB_POSTER_BASE_URL } from '../types/movie';

/** 저장된 기록이 전혀 없을 때 처음 채워 넣는 예시 기록. */
export const SAMPLE_MOVIE_RECORDS: readonly ArchiveRecord[] = [
  {
    id: 'sample-movie-1',
    categoryId: 'movie',
    title: '범죄도시',
    rating: 3,
    watchedDate: '2026-10-05',
    createdAt: '2026-10-05T12:00:00.000Z',
    movie: {
      tmdbId: 479718,
      releaseYear: '2017',
      posterUrl: `${TMDB_POSTER_BASE_URL}/sVwbHA4nhw389PwpDzkJam4WMoB.jpg`,
    },
    movieMetadata: {
      genres: ['액션', '범죄'],
      runtime: 121,
      directors: ['강윤성'],
      cast: ['마동석', '윤계상'],
      overview: '하얼빈에서 넘어와 순식간에 도시를 장악한 신흥 범죄 조직을 일망타진하기 위해 강력반 형사들이 나선다.',
    },
  },
  {
    id: 'sample-movie-2',
    categoryId: 'movie',
    title: '센과 치히로의 행방불명',
    rating: 4,
    watchedDate: null,
    createdAt: '2026-11-10T12:00:00.000Z',
    movie: {
      tmdbId: 129,
      releaseYear: '2001',
      posterUrl: `${TMDB_POSTER_BASE_URL}/u1L4qxIu5sC2P082uMHYt7Ifvnj.jpg`,
    },
    movieMetadata: {
      genres: ['애니메이션', '판타지'],
      runtime: 125,
      directors: ['미야자키 하야오'],
      cast: ['히이라기 루미', '이리노 미유'],
      overview: '이사 가던 날 이상한 터널을 지나 신들의 세계에 발을 들인 치히로가 부모를 되찾기 위해 온천장에서 일하며 성장하는 이야기.',
    },
  },
  {
    id: 'sample-movie-3',
    categoryId: 'movie',
    title: '인터스텔라',
    rating: 5,
    watchedDate: '2026-11-22',
    createdAt: '2026-11-22T12:00:00.000Z',
    movie: {
      tmdbId: 157336,
      releaseYear: '2014',
      posterUrl: `${TMDB_POSTER_BASE_URL}/gDN2NWtHbs8ZWEBQM8Dh5OVXdb4.jpg`,
    },
    movieMetadata: {
      genres: ['SF', '모험', '드라마'],
      runtime: 169,
      directors: ['크리스토퍼 놀란'],
      cast: ['매슈 매코너헤이', '앤 해서웨이'],
      overview: '황폐해진 지구를 떠나 인류의 새로운 보금자리를 찾기 위해 웜홀 너머 우주로 떠나는 탐사대의 여정.',
    },
  },
  {
    id: 'sample-movie-4',
    categoryId: 'movie',
    title: '기생충',
    rating: 5,
    watchedDate: '2026-12-10',
    createdAt: '2026-12-10T12:00:00.000Z',
    movie: {
      tmdbId: 496243,
      releaseYear: '2019',
      posterUrl: `${TMDB_POSTER_BASE_URL}/jjHccoFjbqlfr4VGLVLT7yek0Xn.jpg`,
    },
    movieMetadata: {
      genres: ['드라마', '스릴러'],
      runtime: 132,
      directors: ['봉준호'],
      cast: ['송강호', '이선균', '조여정', '최우식', '박소담'],
      overview: '전원 백수인 기택네 가족이 고액 과외를 계기로 박 사장네 저택에 발을 들이며 벌어지는 예기치 못한 사건들.',
    },
  },
  {
    id: 'sample-movie-5',
    categoryId: 'movie',
    title: '라라랜드',
    rating: 4,
    watchedDate: '2026-12-18',
    createdAt: '2026-12-18T12:00:00.000Z',
    movie: {
      tmdbId: 313369,
      releaseYear: '2016',
      posterUrl: `${TMDB_POSTER_BASE_URL}/ad9ndytwOckyShSc0A6tx1rZRkW.jpg`,
    },
    movieMetadata: {
      genres: ['로맨스', '드라마', '음악'],
      runtime: 128,
      directors: ['데이미언 셔젤'],
      cast: ['라이언 고슬링', '엠마 스톤'],
      overview: '꿈을 좇는 재즈 피아니스트와 배우 지망생이 로스앤젤레스에서 만나 사랑과 꿈 사이에서 흔들리는 사계절의 기록.',
    },
  },
];

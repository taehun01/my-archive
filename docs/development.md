# 실행 환경과 현재 동작

파일 위치와 기본 명령은 [AGENTS.md](../AGENTS.md)에 있다.

## API 키

`prototypes/pwa/.env.local`에 둔다. Git에 올리지 않는다.

~~~dotenv
TMDB_READ_ACCESS_TOKEN=발급받은_토큰
KAKAO_REST_API_KEY=발급받은_키
~~~

| 카테고리 | 제공처 | 키 |
| --- | --- | --- |
| 영화, 드라마, 애니메이션, TV 프로그램 | TMDB | `TMDB_READ_ACCESS_TOKEN` ([발급 안내](https://developer.themoviedb.org/docs/authentication-application)) |
| 책 | 카카오 | `KAKAO_REST_API_KEY` |
| 게임 | Steam | 필요 없음 |
| 직접 만든 카테고리 | 검색 없음 | |

키가 없거나 검색에 실패해도 제목을 직접 입력해 저장할 수 있다.

## 서버

- `/api/*`는 Vite 플러그인이라 개발 서버와 `npm.cmd run preview`에서만 동작한다. 배포하려면 같은 주소에 이 API를 따로 제공하고, 키는 호스팅 서버의 환경 변수에 둔다.
- 경로는 `/api/<movies|tv|animation|books|games>/search?q=`와 `/api/<movies|tv|games>/<id>`이다.
- 기록은 브라우저의 주소별로 저장된다. `localhost:5183`과 `127.0.0.1:5183`, 포트가 다른 서버는 기록을 공유하지 않는다.

## 현재 동작

- 제목만 필수다. 별점은 0~5점 정수이고 기본값은 0점, 날짜는 비워 둘 수 있다.
- 같은 제목을 다시 저장하면 별도 기록이 된다.
- 최근순은 감상 날짜순이며 날짜 없는 기록은 뒤에 온다. 평점순에서 점수가 같으면 최근순을 따른다.
- 저장된 기록이 없는 첫 실행에는 예시 영화 5편을 넣는다.
- 저장 데이터 일부가 손상되면 덮어쓰지 않도록 추가·수정·삭제를 막는다.
- 저장에 실패하면 입력값을 유지하고 폼에 오류를 표시한다.
- 서비스 워커가 없어 오프라인에서는 열리지 않는다.

## 아이폰에서 열기

빌드 결과를 HTTPS 주소로 제공하고 Safari에서 열어 홈 화면에 추가한다. [Apple 안내](https://support.apple.com/ko-kr/guide/iphone/iphea86e5236/27/ios/27)

# 실행 환경과 서버

기본 명령과 파일 위치는 [AGENTS.md](../AGENTS.md)에, 앱의 동작은 [behavior.md](behavior.md)에 있다.

## API 키

`prototypes/pwa/.env.local`에 둔다. Git에 올리지 않는다.

~~~dotenv
TMDB_READ_ACCESS_TOKEN=발급받은_토큰
YES24_API_KEY=발급받은_키
KOPIS_API_KEY=발급받은_키
ACCESS_KEY=기기를_연결할_때_넣는_개인_열쇠(20자 이상)
~~~

| 카테고리 | 제공처 | 키 |
| --- | --- | --- |
| 영화, 드라마, 애니메이션, TV 프로그램 | TMDB | `TMDB_READ_ACCESS_TOKEN` ([발급 안내](https://developer.themoviedb.org/docs/authentication-application)) |
| 책 | 예스24 | `YES24_API_KEY` ([발급](https://developers.yes24.com/)) |
| 게임 | Steam | 필요 없음 |
| 공연, 콘서트 | 공연예술통합전산망(KOPIS) | `KOPIS_API_KEY` ([신청](https://kopis.or.kr/por/cs/openapi/openApiInfo.do?menuId=MNU_00074)) |
| 직접 만든 카테고리 | 검색 없음 | |

## 제공처의 조건

### 예스24

- [책 정보와 표지를 잠시만 저장하게 한다](https://developers.yes24.com/support/faq). 그래서 기록에는 상품번호, ISBN, 사용자가 고친 표지와 항목만 저장한다.
- 제목·저자·책 소개 등은 기기에 따로 둔 곳(아이폰은 SQLite의 `books` 표, 웹은 localStorage의 `my-archive:books:v1`)에서 채워 보여 준다. 7일이 지나면 앱을 열 때 새로 받고, 30일 동안 새로 받지 못하면 지운다. 다시 받을 때까지 제목은 '정보를 받지 못한 책'으로 보인다.
- 아이폰 앱은 표지 파일도 받은 지 30일이 지나면 지운다.
- 검색 결과·진열장·보고 싶은 작품 목록의 끝과 상세에 출처를 적고, 상세에서 상품 페이지로 잇는다.
- 예스24로 바꾸기 전에 저장한 책은 ISBN으로 찾아 예스24의 책으로 바꾼다. 별점, 날짜, 적은 내용, 직접 올린 표지, 쪽수는 지키고 나머지 책 정보는 버린다. 예스24에 없는 책은 그대로 둔다.

### KOPIS

- 출처를 반드시 밝히게 하고, 없으면 서비스를 멈출 수 있다. 화면마다 적지 않고 설정의 맨 아래에 한 번 적는다.
- 키는 발급일부터 1년만 쓸 수 있고, 3개월 넘게 쓰지 않으면 승인이 취소된다.
- 한 번에 31일치만 찾아 준다. 날짜 없이 찾을 때는 31일씩 네 번 묻는다.
- 키가 잘못돼도 200으로 답하고 까닭을 본문의 `returncode`에 적는다.

## 서버

- 화면 파일, API, DB(D1)를 Cloudflare Workers 한 곳에 둔다. 개발 서버와 `npm run preview`도 같은 `server/worker.ts`를 실행한다.
- 도구는 `wrangler`가 아니라 `cf`다. 설정은 `cloudflare.config.ts`에 있고, 배포할 때 `.env.local`에서 선언한 값만 서버의 비밀 값으로 올린다.
- 개발 서버의 DB는 `.cloudflare/state`에 있고 배포한 DB와 따로다. 처음에는 `npx cf d1 migrations apply <DB id> --local`로 표를 만든다. 배포한 DB는 `--local` 없이 적용한다.
- 모든 `/api/*`는 연결한 기기에서만 쓸 수 있다. 개발 서버(`vite dev`)에서는 작품 검색만 열려 있다.
- `ACCESS_KEY`를 바꾸고 배포하면 모든 기기의 연결이 끊기고, 새 열쇠를 넣으면 이어진다.
- 개발 서버에서는 서비스 워커를 쓰지 않는다. `npm run build` 뒤 `npm run preview`로 확인한다.
- 연결하지 않은 기기의 기록은 브라우저의 주소별로 저장된다. `localhost:5183`과 `127.0.0.1:5183`, 포트가 다른 서버는 기록을 공유하지 않는다.

| 하는 일 | 경로 |
| --- | --- |
| 기기 연결, 동기화 (POST) | `/api/session`, `/api/sync` |
| 검색 | `/api/<movies\|tv\|animation\|books\|games>/search?q=` |
| 공연 검색 (날짜는 없어도 된다) | `/api/<performances\|concerts>/search?q=&date=` |
| 상세 정보 | `/api/<movies\|tv\|games\|books>/<id>`, `/api/books/isbn/<ISBN 13자리>`, `/api/performances/<공연 ID>` |

## 동기화

### 웹 앱

- 기기에 먼저 저장하고, 고친 항목만 올린다. 앱을 열 때, 다시 돌아올 때, 인터넷이 이어질 때, 기록을 고칠 때 맞춘다. 열어 둔 채로는 다른 기기의 변경을 바로 받지 않는다.
- 같은 기록이나 카테고리 목록을 양쪽에서 고치면 나중에 고친 쪽이 남는다. 카테고리는 목록 전체가 한 항목이다.
- 처음 연결할 때 그 기기의 기록을 올린다. 서버에 같은 항목이 있으면 서버 것이 남는다.
- 연결이 끊겨도 기록은 기기에 남고, 다시 연결하면 밀린 변경을 올린다.
- 기록 형식을 바꾸면 `syncState.ts`의 `FORMAT`을 올린다. 새 버전이 서버의 기록을 처음부터 다시 받아, 예전 버전이 넘기거나 버린 내용을 채운다.
- 보고 싶은 작품은 `wish:<id>` 항목으로 함께 맞춘다. 화면과 서버를 늘 함께 배포해야 한다. 예전 서버는 이 항목을 받지 않는다.
- 보기 설정, 숨긴 카테고리, 보는 중·보고 싶은 작품·리캡의 홈 자리는 동기화하지 않는다.

### 아이폰 앱이 서버의 기록을 받을 때

- 서버와 열쇠는 웹 앱과 같다. 작품 검색과 처음 한 번 기록을 받는 데만 쓴다. 연결 증표는 키체인에 두며, 앱을 지워도 남을 수 있다.
- 설정에서 연결할 때 받는다. 예전 버전에서 이미 연결한 기기는 앱을 열 때 저절로 받는다. 끊기면 하나도 넣지 않고, 앱을 다시 열거나 인터넷이 이어질 때 처음부터 다시 받는다.
- 다 받기 전에 아이폰에서 고치거나 지운 기록은 서버 것으로 덮지 않는다.
- 다 받은 뒤에는 PC에서 고친 내용이 아이폰에 오지 않고, 아이폰에서 고친 내용도 서버에 올라가지 않는다. 서버의 기록은 지우거나 고치지 않는다.

## 아이폰에서 열기

- **아이폰 앱**: 아이폰을 맥에 연결하고 Xcode에서 `ios/Archive.xcodeproj`를 열어 Signing & Capabilities의 Team에 본인 Apple 계정을 고른 뒤 실행한다. 무료 계정으로 설치한 앱은 [7일 뒤 다시 설치](https://developer.apple.com/support/compare-memberships/)해야 한다. 기록이 앱 안에만 있으므로 앱을 지우지 않고 덮어 설치한다.
- **PWA**: 배포한 주소(https://my-archive.taehun01.workers.dev)를 Safari에서 열어 홈 화면에 추가하고, 홈 화면 앱에서 기기를 연결한다. Safari와 홈 화면 앱은 저장 공간이 따로다. [Apple 안내](https://support.apple.com/ko-kr/guide/iphone/iphea86e5236/27/ios/27)

## 예전 화면

- `backup/timeline-current` 브랜치에 네 버전(현재, 서재, 타임라인, 빠른 기록)이 있다. 저장 형식이 같아 그 브랜치를 실행해도 같은 기록이 보인다.
- 지운 스타일은 `main`의 기록에 있다. 녹색, 유리, 녹유리, 남색, 호두, 먹은 커밋 `09649e7`에, 잔광은 `503bd3b`에, 더 예전 테마 5종은 `ae62e11`의 `prototypes/pwa/theme-archive/`에 있다.
- 예전 화면에서 고른 홈 배경(`my-archive:backgrounds:v1`)과 카테고리 배경은 쓰지 않지만 지우지 않는다.

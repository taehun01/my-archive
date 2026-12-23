# 내 기록 (my-archive)

영화·드라마·책·게임 등의 감상을 기록하는 PWA. Vite + TypeScript, UI 프레임워크 없음. 코드는 모두 `prototypes/pwa/`에 있다.

- 새 앱이나 주요 기능의 방향이 아직 열려 있으면, 시작하기 전에 [제품 인터뷰 지침](docs/product-interview.md)을 읽고 따른다.
- 제품 목표와 범위는 [PRODUCT.md](PRODUCT.md), 진행 순서는 [ROADMAP.md](ROADMAP.md), 프로토타입 계획과 API 키 설정은 [prototypes/PWA.md](prototypes/PWA.md)에 있다. 필요할 때만 읽는다.

## 명령 (`prototypes/pwa/`에서 실행)

- 타입 검사와 빌드: `npm.cmd run build`. `server/`는 타입 검사 범위에 없으므로 고친 뒤 직접 요청해 확인한다.
- 개발 서버: 저장소 루트의 `start-dev.cmd` (http://localhost:5183/)
- 자동 테스트는 없다.

## 코드 지도 (`prototypes/pwa/`)

| 고칠 내용 | 파일 |
| --- | --- |
| 화면 연결, 저장·삭제 뒤 이동 | `src/ui/app.ts` |
| 화면 전환, 요소 찾기, 오류 표시 | `src/ui/dom.ts` |
| 홈의 카테고리 목록·편집·순서 변경 | `src/ui/categories.ts` |
| 카테고리 기본값, 카테고리별 검색 API | `src/services/categoryData.ts` |
| 카테고리 아이콘, 테마 초기화 | `src/ui/themes.ts` |
| 기록 목록, 정렬 버튼 | `src/ui/recordList.ts` (정렬 규칙 `src/services/recordSort.ts`) |
| 기록 상세, 삭제 확인 | `src/ui/recordDetail.ts` |
| 포스터·제목·별점 표시 (여러 화면 공통) | `src/ui/recordView.ts` |
| 추가·수정 폼의 흐름과 검증 | `src/ui/form/recordForm.ts` (검증 규칙 `src/services/validation.ts`) |
| 폼의 각 입력란 | `src/ui/form/`의 `titleSearch`, `workFields`, `posterField`, `ratingField`, `dateField` |
| 작품 유형별 정보 항목, 상세 정보 요청 | `src/services/workDetails.ts` |
| localStorage 읽기·쓰기 | `src/services/recordStorage.ts` (저장값 검사 `recordParser.ts`, 예시 기록 `sampleRecords.ts`) |
| 데이터 형태 | `src/types/record.ts`, `src/types/movie.ts` |
| 작품 검색 API | `server/movieApi.ts`(경로), `tmdb.ts`, `kakao.ts`, `steam.ts`, `shared.ts` |
| 화면 구조 | `index.html` |
| 스타일 | `src/styles/`의 `tokens`(변수), `base`, `components`(공통), `home`, `record-list`, `record-detail`, `record-form` |

`Movie*` 타입과 `movie` 필드는 이름과 달리 드라마·책·게임에도 쓴다. 저장된 기록과 이어지므로 필드 이름을 바꾸지 않는다.

## 코드를 추가할 때

다음 에이전트가 필요한 파일만 읽고 고칠 수 있게 유지한다.

- 위 지도에서 파일을 찾아 그 파일부터 읽는다. 전체를 훑지 않는다.
- 파일 하나는 화면이나 기능 하나만 맡는다. 새 기능은 새 파일로 만들고, 기존 파일이 약 300줄을 넘거나 두 가지 일을 하게 되면 나눈다. 짧은 코드를 억지로 쪼개지는 않는다.
- 파일 이름만 보고 내용을 알 수 있게 짓는다. 여러 역할이 섞인 파일은 첫 줄에 맡은 일을 한 줄로 적는다.
- 화면 요소는 쓰는 클래스 안에서 `requireElement`로 찾는다. 화면끼리는 직접 부르지 않고 `app.ts`에서 콜백으로 잇는다.
- 같은 코드를 다시 쓰기 전에 `dom.ts`, `recordView.ts`, `components.css`, `server/shared.ts`를 확인한다.
- 스타일은 기존 규칙을 고친다. 뒤에서 덮어쓰는 규칙을 새로 쌓지 않는다. 한 화면에서만 쓰면 그 화면의 CSS에, 여러 화면에서 쓰면 `components.css`에 둔다.
- 쓰지 않는 코드와 백업 파일은 남기지 않는다. 필요하면 Git 기록에서 찾는다. 예전 테마 5종은 커밋 `ae62e11`의 `prototypes/pwa/theme-archive/`에 있다.
- 파일을 추가하거나 옮기거나 지우면 이 문서의 코드 지도도 함께 고친다.

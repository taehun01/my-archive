# 내 기록 (my-archive)

영화·드라마·책·게임 등의 감상을 기록하는 PWA. 지금은 화면 버전 네 개(현재, 서재, 타임라인, 빠른 기록)와 서재의 스타일, 타임라인의 보기를 비교하는 중이며, 모두 같은 기록을 쓴다. Vite + TypeScript, UI 프레임워크 없음. 코드는 모두 `prototypes/pwa/`에 있다.

## 문서

필요한 문서만 읽는다. 코드만 고칠 때는 아래 코드 지도로 충분하다.

| 필요할 때 | 문서 |
| --- | --- |
| 기능의 목표, 완료 기준, 제외 범위, 미결정 사항 | [PRODUCT.md](PRODUCT.md) |
| 진행 상태, 다음에 할 일 | [ROADMAP.md](ROADMAP.md) |
| API 키, 서버·배포 제약, 현재 동작 규칙 | [docs/development.md](docs/development.md) |
| 새 앱이나 주요 기능의 방향이 열려 있을 때 (시작 전에 읽고 따른다) | [docs/product-interview.md](docs/product-interview.md) |

## 명령 (`prototypes/pwa/`에서 실행)

- 타입 검사와 빌드: `npm.cmd run build`. `server/`는 타입 검사 범위에 없으므로 고친 뒤 직접 요청해 확인한다.
- 개발 서버: 저장소 루트의 `start-dev.cmd` (http://localhost:5183/)
- 자동 테스트는 없다.

## 코드 지도 (`prototypes/pwa/`)

고칠 버전의 폴더만 읽는다. 저장·검색·검증은 `services/`에, 새 버전들의 공용 부품은 `shared/`에 있다.

### 전체

| 고칠 내용 | 파일 |
| --- | --- |
| 버전·스타일·보기 전환 버튼, 고른 버전 저장 | `src/versions/switcher/` (빼는 방법 [docs/development.md](docs/development.md#버전-비교)) |
| localStorage 읽기·쓰기 | `src/services/recordStorage.ts` (저장값 검사 `recordParser.ts`, 예시 기록 `sampleRecords.ts`) |
| 카테고리 저장·삭제·순서 규칙 | `src/services/categoryStore.ts` (기본값과 검색 API 연결 `categoryData.ts`) |
| 작품 검색 요청 | `src/services/workSearch.ts` |
| 작품 유형별 정보 항목, 상세 정보 요청 | `src/services/workDetails.ts` |
| 정렬, 검증, 사진 줄이기 | `src/services/`의 `recordSort`, `validation`, `resizeImage` |
| 추천 조합·아이콘 색 목록, 배경 저장 | `src/services/backgroundData.ts` |
| 데이터 형태 | `src/types/record.ts`, `src/types/movie.ts` |
| 카테고리 이모지와 아이콘 연결 | `src/shared/categoryIcons.ts` |
| 작품 검색 API | `server/movieApi.ts`(경로), `tmdb.ts`, `kakao.ts`, `steam.ts`, `shared.ts` |

### 새 버전의 공용 부품 (`src/shared/`)

| 고칠 내용 | 파일 |
| --- | --- |
| 요소 만들기, 아이콘, 날짜 계산·표시 | `dom.ts`, `icons.ts`, `dates.ts` |
| 기록·카테고리 창구, 같은 작품 찾기 | `archive.ts` |
| 작성 중인 기록의 값·검증·작품 연결 | `recordDraft.ts` |
| 입력하는 동안 검색, 여러 카테고리 결과 합치기 | `liveSearch.ts` |
| 버전 안에서 고르는 스타일·보기의 저장 | `variants.ts` |
| 화면 이동과 뒤로 가기, 키보드 높이 | `router.ts`, `keyboard.ts` |
| 시트, 확인 창, 알림 | `ui/sheet.ts`, `ui/confirm.ts`, `ui/toast.ts` |
| 별점, 날짜 버튼, 포스터, 사진 선택, 작품 정보 | `ui/`의 `stars`, `dateChips`, `poster`, `photo`, `workInfo` |
| 카테고리 관리와 앱 정보 시트 | `ui/settingsSheet.ts`, `ui/categoryEditor.ts` |
| 공용 스타일과 버전이 정할 변수 목록 | `styles/base.css` 외 부품별 파일 |

### 서재 (`src/versions/library/`)

| 고칠 내용 | 파일 |
| --- | --- |
| 화면 연결 | `app.ts` (포스터가 이어지는 움직임 `posterFlight.ts`) |
| 스타일 목록 (녹색, 극장, 전시실, 비디오, 햇살, 유리) | `looks.ts`, 모습은 `styles/looks/` (녹색은 `styles/tokens.css`) |
| 홈의 큰 포스터와 선반 | `home.ts` (넘기는 포스터 `coverflow.ts`) |
| 진열장(전체·카테고리, 찾기, 정렬, 크기) | `wall.ts` (보기 설정 저장 `prefs.ts`) |
| 상세, 삭제 | `detail.ts` |
| 추가·수정 | `form/entryForm.ts` (표지 고르기 `coverSearch.ts`, 별점·날짜 `entryDetails.ts`) |
| 포스터 없는 작품의 표지 | `cover.ts` |

### 타임라인 (`src/versions/timeline/`)

| 고칠 내용 | 파일 |
| --- | --- |
| 화면 연결, 아래 시간 이동 바, 작년 이맘때 | `app.ts` |
| 지금 보이는 달과 고른 기록 따라가기 | `feed.ts` (기록 한 줄 `entry.ts`, 달·점수 나누기 `sections.ts`) |
| 보기 목록과 보기별 그리기 | `views/index.ts`, `views/`의 `flow`, `calendar`, `list`, `posters`, `year` (모습은 `styles/feed.css`, `styles/views.css`) |
| 해·달 이동표, 점수 막대 | `timeNav.ts` |
| 찾기, 카테고리, 날짜순·평점순 | `filterBar.ts` |
| 상세, 삭제 | `recordPane.ts` |
| 추가·수정 | `form/recordForm.ts` (달력 `dayPicker.ts`, 작품 찾기 `workPicker.ts`, 고른 작품 `workCard.ts`) |

### 빠른 기록 (`src/versions/quick/`)

| 고칠 내용 | 파일 |
| --- | --- |
| 화면 연결, 저장 뒤 되돌리기 | `app.ts` |
| 노란 입력판의 단계, 단축키 | `dock.ts` (검색 결과 `results.ts`, 별점 카드 `rateCard.ts`) |
| 최근 기록, 전체 기록 | `log.ts`, `browser.ts` |
| 저장한 기록 카드, 고치기 폼 | `recordCard.ts`, `editForm.ts` |
| 작은 포스터 | `thumb.ts` |

세 버전 모두 시작점은 `main.ts`, 스타일은 `styles/`이고 색·글꼴 변수는 `styles/tokens.css`에 있다.

### 현재 (`src/versions/current/`)

| 고칠 내용 | 파일 |
| --- | --- |
| 화면 구조 | `screens.html` |
| 화면 연결, 저장·삭제 뒤 이동 | `ui/app.ts` |
| 요소 찾기, 오류 표시 | `ui/dom.ts` |
| 화면 전환, 상단의 작은 제목 | `ui/navigation.ts` |
| 창·시트 여닫기와 버튼에서 커지는 움직임 | `ui/modal.ts` (끌어내려 닫기·키보드 여백 `sheetGestures.ts`, 확인 창 `confirmDialog.ts`) |
| 유리 버튼 누름 반응, PC 전용 굴절 | `ui/glassPress.ts`, `ui/glassLens.ts` |
| 홈의 ··· 메뉴 | `ui/homeMenu.ts` |
| 설정 시트(홈 배경, 앱 정보) | `ui/settingsSheet.ts` |
| 상태 막대 색 | `ui/statusBar.ts` |
| 홈의 카테고리 목록·순서 변경 | `ui/categories.ts` |
| 카테고리 추가·편집 시트 | `ui/categoryEditor.ts` |
| 배경 조합 고르기·만들기 | `ui/palettePicker.ts`, `ui/paletteEditor.ts` |
| 배경 색의 밝기·채도 조절 | `ui/meshGradient.ts` (모양 `styles/background.css`) |
| 카테고리·버튼 아이콘 | `ui/icons.ts` |
| 기록 목록, 정렬 버튼 | `ui/recordList.ts` |
| 기록 상세, 삭제 확인 | `ui/recordDetail.ts` |
| 포스터·제목·별점 표시 (여러 화면 공통) | `ui/recordView.ts` |
| 추가·수정 폼의 흐름과 검증 | `ui/form/recordForm.ts` |
| 폼의 각 입력란 | `ui/form/`의 `titleSearch`, `workFields`, `posterField`, `ratingField`, `dateField` |
| 스타일 | `styles/`의 `tokens`(변수), `base`, `glass`(유리 재질), `components`(공통), `background`(배경·조합 고르기), `modal`(창·시트·메뉴), `home`, `record-list`, `record-detail`, `record-form` |

`Movie*` 타입과 `movie` 필드는 이름과 달리 드라마·책·게임에도 쓴다. 저장된 기록과 이어지므로 필드 이름을 바꾸지 않는다.

## 코드를 추가할 때

다음 에이전트가 필요한 파일만 읽고 고칠 수 있게 유지한다.

- 위 지도에서 파일을 찾아 그 파일부터 읽는다. 전체를 훑지 않는다.
- 파일 하나는 화면이나 기능 하나만 맡는다. 새 기능은 새 파일로 만들고, 기존 파일이 약 300줄을 넘거나 두 가지 일을 하게 되면 나눈다. 짧은 코드를 억지로 쪼개지는 않는다.
- 파일 이름만 보고 내용을 알 수 있게 짓는다. 여러 역할이 섞인 파일은 첫 줄에 맡은 일을 한 줄로 적는다.
- 화면끼리는 직접 부르지 않고 각 버전의 `app.ts`에서 콜백으로 잇는다. 화면 요소는 현재 버전에서는 `requireElement`로 찾고, 새 버전에서는 `shared/dom.ts`의 `h`로 만든다.
- 버전끼리는 서로 가져다 쓰지 않는다. 둘 이상이 쓸 코드는 `shared/`나 `services/`로 옮긴다.
- 새 버전의 클래스 이름은 `lib-`, `tl-`, `qk-`로 시작하고, 색·글꼴·모서리는 `shared/styles/base.css`에 적힌 변수로만 쓴다. 그래야 부품을 다른 버전으로 옮겨도 그 버전의 색을 따른다.
- 같은 코드를 다시 쓰기 전에 `src/shared/`, `src/services/`, `server/shared.ts`를, 현재 버전에서는 `dom.ts`, `recordView.ts`, `components.css`도 확인한다.
- 서재의 스타일은 `:root[data-look='이름']` 안에서 변수를 먼저 바꾸고, 그 스타일에만 있는 장식만 규칙으로 더한다. 바탕색은 `looks.ts`와 `index.html`에도 같은 값으로 적는다.
- 서재에는 View Transitions를 쓰지 않는다. WebKit에서 페이지가 꺼진다.
- 스타일은 기존 규칙을 고친다. 뒤에서 덮어쓰는 규칙을 새로 쌓지 않는다. 한 화면에서만 쓰면 그 화면의 CSS에 둔다.
- 현재 버전의 화면 요소는 모두 유리로 만든다. 떠 있는 버튼·바·창은 `.glass`, 카드는 `.glass.glass-card`, 입력란과 일반 버튼은 `--glass-edge`를 쓴다. 현재 버전은 어두운 모드만 지원한다. 새 버전의 재질과 밝기는 각 `tokens.css`를 따른다.
- 쓰지 않는 코드와 백업 파일은 남기지 않는다. 필요하면 Git 기록에서 찾는다. 예전 테마 5종은 커밋 `ae62e11`의 `prototypes/pwa/theme-archive/`에 있다.
- 파일을 추가하거나 옮기거나 지우면 이 문서의 코드 지도도 함께 고친다.

## 문서를 고칠 때

- 같은 내용을 두 문서에 적지 않는다. 위 문서 표에서 맡은 문서 한 곳에만 쓰고 나머지는 링크한다.
- 코드를 보면 알 수 있는 설명과 끝난 계획은 남기지 않는다. 동작이나 진행 상태가 바뀌면 해당 문서도 같은 작업에서 고친다.
- 결론부터 짧은 목록이나 표로 쓴다. 확인하지 않은 일을 끝났다고 적지 않는다.

# 내 기록 (my-archive)

영화·드라마·책·게임 등의 감상을 기록하는 앱. 모은 작품을 선반에 꽂아 두고 구경하는 '서재' 화면이다.

| 앱 | 위치 | 기술 |
| --- | --- | --- |
| 아이폰 앱 | `ios/` | SwiftUI, iOS 26 이상 |
| PC에서 쓰는 웹 앱과 서버 | `prototypes/pwa/` | Vite + TypeScript, UI 프레임워크 없음, Cloudflare Workers |

- 웹 앱의 기록은 기기에 저장하고 연결한 기기끼리 서버로 맞춘다. 아이폰 앱의 기록은 아이폰에만 저장하고, 서버는 기록을 처음 한 번 받을 때와 작품을 검색할 때만 쓴다.
- 아이폰 앱은 웹의 기록을 받아 가고 두 앱이 서로의 기록 파일을 읽는다. 한쪽의 기록 형식을 바꾸면 다른 쪽도 함께 고친다.
- 두 앱의 기능은 같은 수준이다. 한쪽에만 있는 것은 [docs/behavior.md](docs/behavior.md)에 적는다.
- `backup/timeline-current` 브랜치에는 [예전 화면](docs/development.md#예전-화면)이 있다. 지우거나 고치지 않는다.

## 문서

필요한 문서만 읽는다. 코드만 고칠 때는 아래 규칙과 코드 지도로 충분하다.

| 필요할 때 | 문서 |
| --- | --- |
| 기능의 목표, 완료 기준, 제외 범위, 미결정 사항 | [PRODUCT.md](PRODUCT.md) |
| 진행 상태, 다음에 할 일 | [ROADMAP.md](ROADMAP.md) |
| 앱이 지금 어떻게 동작하는지 (기능을 고치기 전에 그 화면의 부분을 읽는다) | [docs/behavior.md](docs/behavior.md) |
| API 키, 작품 정보 제공처의 조건, 서버·동기화, 아이폰에서 열기 | [docs/development.md](docs/development.md) |
| 새 앱이나 주요 기능의 방향이 열려 있을 때 (시작 전에 읽고 따른다) | [docs/product-interview.md](docs/product-interview.md) |

## 웹 앱 명령 (`prototypes/pwa/`에서 실행)

Windows PowerShell에서는 `npm`, `npx` 대신 `npm.cmd`, `npx.cmd`를 쓴다.

- 타입 검사와 빌드: `npm run build` (화면과 `server/` 모두)
- 배포: `npm run deploy`. 앱을 고치고 확인했으면 묻지 않고 배포한다.
- 개발 서버: 저장소 루트의 `start-dev.cmd`(Windows), `start-dev.command`(맥) (http://localhost:5183/)
- 웹 앱에는 자동 테스트가 없다.

## 아이폰 앱 (`ios/`)

- 열기: Xcode로 `Archive.xcodeproj`. 파일을 폴더에 넣으면 프로젝트에 저절로 들어간다.
- 빌드: `xcodebuild -project Archive.xcodeproj -scheme Archive -destination 'generic/platform=iOS Simulator' build`
- 시험: `ArchiveCore/`에서 `swift test`
- `Archive 예시` 스킴으로 실행하거나 `-samples`를 붙이면 저장하지 않는 예시 기록(`SampleRecords`)으로 연다(디버그 빌드).

## 커밋

- 커밋은 사용자가 요청할 때만 한다.
- 커밋의 작성자(author)와 커미터는 저장소 주인 `Taehun Kim`으로 하고, 이메일은 `c3c6dc2` 커밋과 같은 것을 쓴다. AI는 작성자가 되지 않고 커밋 메시지 끝에 작업한 AI의 co-author 줄을 항상 붙인다.
  - Claude Code: `Co-authored-by: Claude <noreply@anthropic.com>`
  - OpenAI Codex: `Co-authored-by: Codex <noreply@openai.com>`
  - Gemini Antigravity: `Co-Authored-By: Gemini <176961590+gemini-code-assist[bot]@users.noreply.github.com>`

## 코드 규칙

다음 에이전트가 필요한 파일만 읽고 고칠 수 있게 유지한다.

### 두 앱 모두

- 아래 코드 지도에서 파일을 찾아 그 파일부터 읽는다. 전체를 훑지 않는다.
- 파일 하나는 화면이나 기능 하나만 맡는다. 새 기능은 새 파일로 만들고, 기존 파일이 약 300줄을 넘거나 두 가지 일을 하게 되면 나눈다. 짧은 코드를 억지로 쪼개지는 않는다.
- 파일 이름만 보고 내용을 알 수 있게 짓는다. 여러 역할이 섞인 파일은 첫 줄에 맡은 일을 한 줄로 적는다.
- 파일을 추가하거나 옮기거나 지우면 이 문서의 코드 지도도 함께 고친다.
- 쓰지 않는 코드와 백업 파일은 남기지 않는다. 필요하면 Git 기록에서 찾는다.
- 어두운 화면만 지원한다. 황동색은 별점에만 쓴다. 글자 대비는 4.5:1을 넘긴다.
- `Movie*` 타입과 `movie` 필드는 이름과 달리 드라마·책·게임에도 쓴다. 저장된 기록과 이어지므로 필드 이름을 바꾸지 않는다.
- 바탕색은 웹의 `--bg`(`tokens.css`), `index.html`, `public/manifest.webmanifest`와 아이폰 앱의 `CategoryStyle`(`Color.room`)에 같은 값으로 적는다.

### 아이폰 앱

- 화면 없이 되는 일은 `ArchiveCore`에 두고 시험을 붙인다. `ArchiveCore`는 SwiftUI를 쓰지 않는다.
- 메뉴, 시트, 버튼은 iOS 기본 모습을 쓴다. 서재의 분위기(큰 포스터, 선반, 번지는 빛)만 직접 그린다.

### 웹 앱

- 화면끼리는 직접 부르지 않고 `app.ts`에서 콜백으로 잇는다. 화면 요소는 `shared/dom.ts`의 `h`로 만든다.
- 같은 코드를 다시 쓰기 전에 `src/shared/`, `src/services/`, `server/shared.ts`를 확인한다.
- 서재의 클래스 이름은 `lib-`로 시작하고, 색·글꼴·모서리·그림자는 `tokens.css`의 변수로만 쓴다.
- 스타일은 기존 규칙을 고친다. 뒤에서 덮어쓰는 규칙을 새로 쌓지 않는다. 한 화면에서만 쓰면 그 화면의 CSS에 둔다.
- 번지는 빛의 밝기(`--glow-light`)를 올리면 흰 포스터에서 글자 대비를 다시 잰다.
- 기록이 바뀌어도 `Archive`가 그대로인 기록의 객체를 지키므로, 객체가 바뀐 작품의 화면만 다시 만든다.

아이폰의 Safari에서 끊기거나 꺼지지 않게 한다.

- View Transitions를 쓰지 않는다. WebKit에서 페이지가 꺼진다.
- 넓은 면이나 여러 개에 CSS `filter`, `backdrop-filter`, `box-reflect`를 쓰지 않는다.
- 움직임은 `transform`과 `opacity`로만 만들고, 화면 밖에서도 도는 무한 애니메이션을 두지 않는다. 화면 전체의 `opacity`는 바꾸지 않는다.
- 이징에는 `cubic-bezier`를 쓴다. 여러 점을 넣은 `linear()`는 GPU로 움직이지 못한다.
- 스크롤을 따라가는 움직임은 JS가 아니라 CSS `scroll-timeline`으로 만든다.
- 포스터가 날아가는 동안의 무거운 일은 `posterFlight.ts`의 `whenLanded` 뒤로 미룬다.

## 문서 규칙

- 같은 내용을 두 문서에 적지 않는다. 위 문서 표에서 맡은 문서 한 곳에만 쓰고 나머지는 링크한다.
- 코드를 보면 알 수 있는 설명과 끝난 계획은 남기지 않는다. 동작이나 진행 상태가 바뀌면 해당 문서도 같은 작업에서 고친다.
- 결론부터 짧은 목록이나 표로 쓴다. 확인하지 않은 일을 끝났다고 적지 않는다.

## 아이폰 앱 코드 지도 (`ios/`)

| 고칠 내용 | 파일 |
| --- | --- |
| 앱의 시작점, 서버 주소 | `Archive/ArchiveApp.swift` |
| 앱 아이콘(Icon Composer로 연다. 유리 층 3개) | `Archive/AppIcon.icon` |
| 앱을 처음 열 때 카테고리 고르기 | `Archive/Welcome/FirstCategoriesView.swift` |
| 홈 | `Archive/Home/` (화면 연결 `HomeView`, 큰 포스터 `HeroSection`, 선반 `ShelfView`, 보는 중 `WatchingSection`, 보고 싶은 작품 `WishSection`, 리캡 카드 `RecapCards`, 칸의 제목과 빈 자리 `SectionParts`) |
| 보고 싶은 작품 | `Archive/Wish/` (하나 보기 `WishView`, 모두 보기 `WishListView`, 찾아 담기 `WishSearchSheet`, 길게 누르기와 빼기 `WishMenu`) |
| 월간·연간 리캡 | `Archive/Recap/` (화면과 기간 옮기기 `RecapView`, 표지·달력·열두 달 같은 포스터 `RecapPosters`, 숫자·막대·남긴 말 `RecapNumbers`) |
| 진열장(찾기, 정렬, 모양) | `Archive/Wall/` (화면 `WallView`, 기록 하나 `WallItem`, 모양과 정렬 이름 `WallLayout`, 골라 보기 `FilterBar`, 맨 위의 숫자 `WallSummaryView`, 단의 이름 `WallHeading`, 뒤로 버튼 없이 밀어 나가기 `SwipeBack`). 보는 중은 홈의 `WatchingSection`을 함께 쓴다 |
| 상세 | `Archive/Detail/` (화면 `DetailView`, 제목·별점 `WorkSummary`, 내 기록 `RecordEntries`, 작품 정보 `WorkInfoView`(책 정보의 출처 `Shared/BookCredit`), 좌우로 넘기는 자리 `FlipArea`, 삭제 확인 `RemoveRecord`) |
| 추가·수정 | `Archive/Entry/` (시트와 저장 `EntrySheet`, 작품 고르기 `WorkSearchView`, 별점·날짜·내 기록 `EntryForm`, 맨 위의 작품과 포스터 `WorkHeader`, 입력 한 줄 `EntryField`, 날짜 `DateRow`, 작품 정보 `WorkInfoFields`, 사진 `PhotoPicker`) |
| 설정 | `Archive/Settings/` (화면과 KOPIS·TMDB 출처 `SettingsView`, 카테고리 숨기기와 홈 순서 `CategoriesView`, 기록 파일과 내보내기 알림 `BackupSection`, 서버 연결 `ServerSection`) |
| 포스터와 표지, 포스터 받기·보관, 번지는 빛(작품 하나의 빛), 넘기는 포스터(넘긴 자리)와 그 그림자, 길게 누르기 메뉴 | `Archive/Shared/`의 `Poster`, `PosterStore`, `PosterGlow`(`PosterLight`), `Coverflow`(`Flip`), `PosterShadow`, `PosterMenu` |
| 상세를 열고 닫을 때 포스터가 그대로 날아가는 움직임, 그때 나는 것(포스터, 내려 읽던 상세 화면, 옆 포스터 줄), 뒤로 가는 손짓, 포스터가 놓인 자리 | `Archive/Shared/`의 `PosterFlight`, `FlyingCard`, `BackPan`, `PosterSpot` |
| 저장·삭제 뒤의 알림과 되돌리기 | `Archive/Shared/Notices.swift` |
| 화면 이동, 별점, 카테고리 아이콘·색, 오늘 날짜, 연결 증표, 함께 쓰는 설정 이름, 제목 아래의 작품 수, 값이 있는 동안 띄우는 창 | `Archive/Shared/`의 `Route`, `Stars`, `CategoryStyle`, `Today`, `KeychainTokenStore`, `SettingKey`, `TitleNote`, `PresentedBinding` |
| 기록과 작품의 형식 | `ArchiveCore/Sources/ArchiveCore/`의 `ArchiveRecord`, `Work`, `WorkMetadata`, `Stored`, `PosterURL` |
| 카테고리, 적는 날짜와 항목, 날짜 표시, 정렬·묶기 | 같은 곳의 `RecordCategory`, `RecordFields`, `CalendarDate`, `Works` |
| 큰 포스터에 놓을 주제와 그 작품 | 같은 곳의 `HeroTheme` (이름과 설명은 `Home/HeroSection`) |
| 홈과 진열장에 놓는 순서, 찾기, 상세에서 넘겨 보는 자리 | 같은 곳의 `Browsing`, `Finding`, `OpenedWorks` (진열장의 숫자 `WallSummary`) |
| 보고 싶은 작품을 만드는 형식, 진열장의 조건, 내보내기를 알릴 때 | 같은 곳의 `Wish`, `Filtering`, `BackupReminder` |
| 리캡의 기간과 집계 | 같은 곳의 `Recap` |
| 기록 창구, 기기 저장(SQLite), 숨긴 카테고리와 처음 고르기 | 같은 곳의 `Archive`, `Database`, `HiddenCategories` |
| 서버 요청, 서버의 기록 받기, 작성 중인 기록 | 같은 곳의 `Server`, `ServerRecords`, `RecordDraft` |
| 기록 파일의 형식, 내보내기와 불러오기 | 같은 곳의 `Backup` |
| 빠진 작품 정보를 미리 받아 기록에 저장 | 같은 곳의 `WorkDetails` |
| 예스24 책 정보를 잠시 두고 새로 받기, 예전 책 바꾸기 | 같은 곳의 `Book` |

## 웹 앱 코드 지도 (`prototypes/pwa/`)

### 서재 화면 (`src/library/`)

| 고칠 내용 | 파일 |
| --- | --- |
| 앱의 시작점 | `src/main.ts` |
| 오프라인 실행과 포스터 캐시(서비스 워커) | `public/sw.js` |
| 화면 연결 | `app.ts` (포스터가 이어지는 움직임 `posterFlight.ts`) |
| 앱을 처음 열 때 카테고리 고르기 | `firstCategories.ts` |
| 홈의 칸 순서와 선반 | `home.ts` (큰 포스터 `hero.ts`, 넘기는 포스터 `coverflow.ts`, 보는 중 `watching.ts`, 보고 싶은 작품 `wishShelf.ts`, 리캡 카드 `recapCards.ts`) |
| 보고 싶은 작품 모두 보기, 하나 보기 | `wishes.ts` |
| 진열장 | `wall/` (찾기·정렬·요약 `wall.ts`, 기록 하나 `wallItem.ts`, 골라 보기 `filterBar.ts`). 보는 중은 홈의 `watching.ts`를 함께 쓴다 |
| 월간·연간 리캡 | `recap/` (기간 옮기기 `recapView.ts`, 표지·달력·열두 달 같은 포스터 `recapPosters.ts`, 숫자·막대 `recapNumbers.ts`) |
| 상세 | `detail.ts` (시즌·재감상 목록과 적은 내용 `recordEntries.ts`) |
| 길게 누르기 메뉴, 삭제와 되돌리기 | `posterMenu.ts`, `removeRecord.ts` |
| 추가·수정 | `form/entryForm.ts` (표지 고르기와 보고 싶은 작품에 담기 `coverSearch.ts`, 별점·카테고리 `entryDetails.ts`, 날짜·상태·엔딩 `dateFields.ts`, 더 적기 `noteFields.ts`) |
| 포스터 없는 작품의 표지 | `cover.ts` |
| 포스터에서 번지는 빛 | `posterGlow.ts` (자리 `styles/glow.css`) |
| 큰 포스터의 모양과 주제 설정 | `settings/` (`heroView.ts`, `heroTheme.ts`) |
| 보기 설정 저장 | `prefs.ts` |
| 화면별 모습 | `styles/` (변수 `tokens.css`, 화면 틀과 상단 바 `screens.css`, 홈의 선반 사이 칸 `homeRows.css`, 처음 고르기 `first.css`, 나머지는 화면 이름과 같다) |

### 공용 부품 (`src/shared/`)

| 고칠 내용 | 파일 |
| --- | --- |
| 요소 만들기, 아이콘, 날짜 계산·표시 | `dom.ts`, `icons.ts`, `dates.ts` |
| 카테고리 이모지와 아이콘 연결 | `categoryIcons.ts` |
| 기록·카테고리 창구 | `archive.ts` |
| 같은 작품으로 묶는 기준, 평균 별점 | `works.ts` |
| 서버와 기록 맞추기 | `sync.ts` |
| 작성 중인 기록의 값·검증·작품 연결 | `recordDraft.ts` (날짜와 상태 `draftDates.ts`) |
| 입력하는 동안 검색 | `liveSearch.ts` |
| 화면 이동과 뒤로 가기, 키보드 높이 | `router.ts`, `keyboard.ts` |
| 시트, 확인 창, 알림, 메뉴 | `ui/sheet.ts`, `ui/confirm.ts`, `ui/toast.ts`, `ui/menu.ts` |
| 별점, 날짜 버튼, 포스터, 사진 선택, 작품 정보 | `ui/`의 `stars`, `dateChips`, `poster`, `photo`, `workInfo`(책 정보의 출처 `bookCredit`) |
| 설정 시트(앱 정보 포함) | `ui/settingsSheet.ts` (카테고리와 순서·숨기기 `ui/categoryList.ts`, 카테고리 편집 `ui/categoryEditor.ts`, 기록 파일 `ui/backupSection.ts`, 기기 연결 `ui/connection.ts`) |
| 부품의 모습 | `styles/` (초기화·버튼·입력란 `base.css`, 나머지는 부품 이름과 같다) |

### 저장·검색·서버

| 고칠 내용 | 파일 |
| --- | --- |
| localStorage 읽기·쓰기 | `src/services/recordStorage.ts` (저장값 검사 `recordParser.ts`, 예시 기록 `sampleRecords.ts`) |
| 카테고리마다 적는 날짜와 항목 | `src/services/recordFields.ts` |
| 카테고리 저장·삭제·순서 규칙 | `src/services/categoryStore.ts` (기본값과 검색 API 연결 `categoryData.ts`, 아이콘 색 `iconColors.ts`) |
| 숨긴 카테고리, 홈에 놓는 순서 | `src/services/`의 `hiddenCategories`, `homeOrder` |
| 큰 포스터의 주제, 보는 중, 리캡의 기간과 집계 | `src/services/`의 `heroTheme`, `inProgress`, `recap` |
| 찾기, 진열장의 조건과 단·요약 | `src/services/`의 `recordFinder`, `recordFilter`, `wallView` |
| 보고 싶은 작품을 만드는 형식 | `src/services/wish.ts` |
| 기록 파일의 형식, 내보내기와 불러오기, 알릴 때 | `src/services/backup.ts` |
| 빠진 작품 정보를 미리 받아 기록에 저장 | `src/services/missingDetails.ts` |
| 이 기기의 동기화 상태 저장 | `src/services/syncState.ts` |
| 작품 검색 요청 | `src/services/workSearch.ts` |
| 예스24 책 정보를 저장하지 않고 잠시 두기, 예전 책 바꾸기 | `src/services/books.ts` |
| 작품 유형별 정보 항목, 상세 정보 요청 | `src/services/workDetails.ts` |
| 정렬, 검증, 사진 줄이기, 기록 번호 | `src/services/`의 `recordSort`, `validation`, `resizeImage`, `id` |
| 데이터 형태 | `src/types/`의 `record`, `movie`, `sync` |
| 서버의 시작점, 개인 열쇠 | `server/worker.ts`, `server/access.ts` |
| 동기화 API와 DB 구조 | `server/sync.ts`, `migrations/` |
| 작품 검색 API | `server/catalog.ts`(경로), `tmdb.ts`, `yes24.ts`, `steam.ts`, `kopis.ts`(공연·콘서트), `shared.ts` |
| 배포 설정 | `cloudflare.config.ts` |

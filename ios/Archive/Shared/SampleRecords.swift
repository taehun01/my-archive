#if DEBUG
import ArchiveCore
import Foundation

/// 시뮬레이터에서 화면을 확인할 때 쓰는 예시 기록. 저장하거나 올리지 않는다.
enum SampleRecords {
    static func makeArchive() throws -> Archive {
        let archive = try Archive(path: ":memory:")
        let start = try Date("2026-12-27T12:00:00Z", strategy: .iso8601)
        for (column, shelf) in shelves.enumerated() {
            for (row, sample) in shelf.samples.enumerated() {
                // 카테고리가 번갈아 최근에 오도록 하루씩 어긋나게 둔다. 한 해의 리캡이 비지 않게 오래된 것은 더 띄운다.
                let order = row * shelves.count + column
                // 하루에 두 작품이 있는 달력도 볼 수 있게 네 번째 작품은 세 번째와 같은 날에 둔다.
                let days = order == 3 ? 2 : order < 24 ? order : 24 + (order - 24) * 9
                let time = start.addingTimeInterval(-86_400 * Double(days)).formatted(.iso8601)
                let isWatching = watching.contains(sample.title)
                try archive.save(ArchiveRecord(
                    id: "sample-\(shelf.category)-\(row)", categoryId: shelf.category, title: sample.title, rating: isWatching ? 0 : sample.rating,
                    watchedDate: String(time.prefix(10)), createdAt: time,
                    status: isWatching ? .watching : nil, startDate: isWatching ? String(time.prefix(10)) : nil,
                    notes: sample.season.map { RecordNotes(season: $0, review: "다시 봐도 좋았다. 다음 시즌도 기다린다.") }
                        ?? sample.quote.map { RecordNotes(watchedOn: shelf.category == "movie" ? "극장" : nil, quote: $0) }
                        ?? (shelf.category == "concert" ? RecordNotes(setlist: "첫 번째 곡\n두 번째 곡\n앙코르 곡") : nil),
                    posterUrl: Stored(sample.poster), movieMetadata: metadata[sample.title].map(makeMetadata)))
            }
        }
        for (index, wish) in wishes.enumerated() {
            var record = ArchiveRecord(wishing: wish.title, in: wish.category, now: start.addingTimeInterval(-86_400 * Double(index)))
            record.posterUrl = Stored(wish.poster)
            try archive.addWish(record)
        }
        return archive
    }

    /// 홈의 '보는 중'에 놓이는 작품.
    private static let watching: Set = ["나의 아저씨", "데미안", "Hades"]

    private static let wishes: [(category: String, title: String, poster: String?)] = [
        ("movie", "듄: 파트 2", nil),
        ("game", "하프라이프 2", steam(220)),
        ("book", "아직 읽지 못한 책", nil),
        ("game", "컵헤드", steam(268910)),
    ]

    /// 리캡의 장르와 이름을 볼 수 있게 몇 작품에만 붙인 작품 정보.
    private static let metadata: [String: (genres: [String], directors: [String], cast: [String])] = [
        "인터스텔라": (["모험", "드라마", "SF"], ["크리스토퍼 놀란"], ["매튜 맥커너히", "앤 해서웨이"]),
        "기생충": (["코미디", "스릴러", "드라마"], ["봉준호"], ["송강호", "이선균"]),
        "라라랜드": (["코미디", "드라마", "로맨스"], ["데이미언 셔젤"], ["라이언 고슬링", "엠마 스톤"]),
        "헤어질 결심": (["스릴러", "미스터리", "로맨스"], ["박찬욱"], ["탕웨이", "박해일"]),
        "위플래쉬": (["드라마", "음악"], ["데이미언 셔젤"], ["마일스 텔러"]),
        "올드보이": (["드라마", "스릴러", "미스터리"], ["박찬욱"], ["최민식"]),
        "오펜하이머": (["드라마", "역사"], ["크리스토퍼 놀란"], ["킬리언 머피"]),
        "다크 나이트": (["드라마", "액션", "범죄"], ["크리스토퍼 놀란"], ["크리스찬 베일"]),
        "나의 아저씨": (["드라마"], ["김원석"], ["이선균"]),
        "시그널": (["드라마", "범죄"], ["김원석"], ["이제훈"]),
    ]

    private static func makeMetadata(_ sample: (genres: [String], directors: [String], cast: [String])) -> WorkMetadata {
        var result = WorkMetadata()
        result.genres = sample.genres
        result.directors = sample.directors
        result.cast = sample.cast
        return result
    }

    private struct Sample {
        let title: String
        let rating: Double
        let poster: String?
        let season: String?
        let quote: String?

        init(_ title: String, _ rating: Double, _ poster: String? = nil, season: String? = nil, quote: String? = nil) {
            self.title = title
            self.rating = rating
            self.poster = poster
            self.season = season
            self.quote = quote
        }
    }

    private static func tmdb(_ name: String) -> String { "https://image.tmdb.org/t/p/w154/\(name).jpg" }
    private static func tvmaze(_ path: String) -> String { "https://static.tvmaze.com/uploads/images/original_untouched/\(path).jpg" }
    private static func kyobo(_ isbn: Int) -> String { "https://contents.kyobobook.co.kr/sih/fit-in/458x0/pdt/\(isbn).jpg" }
    private static func steam(_ id: Int) -> String { "https://cdn.cloudflare.steamstatic.com/steam/apps/\(id)/library_600x900.jpg" }

    /// 카테고리마다 작품 10개, 공연과 콘서트는 조금. 포스터가 없는 작품은 제목으로 만든 표지를 보여 준다.
    private static let shelves: [(category: String, samples: [Sample])] = [
        ("movie", [
            Sample("인터스텔라", 5, tmdb("gDN2NWtHbs8ZWEBQM8Dh5OVXdb4"), quote: "예시로 적어 둔 명대사예요."),
            Sample("기생충", 5, tmdb("jjHccoFjbqlfr4VGLVLT7yek0Xn")),
            Sample("라라랜드", 4, tmdb("ad9ndytwOckyShSc0A6tx1rZRkW")),
            Sample("헤어질 결심", 4.5, "https://upload.wikimedia.org/wikipedia/ko/c/c6/%ED%97%A4%EC%96%B4%EC%A7%88_%EA%B2%B0%EC%8B%AC_%ED%8F%AC%EC%8A%A4%ED%84%B0.jpg"),
            Sample("듄", 4, tmdb("d5NXSklXo0qyIYkgV94XAgMIckC")),
            Sample("그랜드 부다페스트 호텔", 4.5, tmdb("eWdyYQreja6JGCzqHWXpWHDrrPo")),
            Sample("위플래쉬", 5, tmdb("7fn624j5lj3xTme2SgiLCeuedmO")),
            Sample("올드보이", 4.5, tmdb("pWDtjs568ZfOTMbURQBYuT4Qxka")),
            Sample("오펜하이머", 4, tmdb("8Gxv8gSFCU0XGDykEGv7zR1n2ua")),
            Sample("다크 나이트", 5, tmdb("qJ2tW6WMUDux911r6m7haRef0WH")),
        ]),
        ("drama", [
            Sample("비밀의 숲", 3.5, tvmaze("265/662957"), season: "시즌 2"),
            Sample("나의 아저씨", 5, tvmaze("150/375701")),
            Sample("시그널", 4.5, tvmaze("139/349655")),
            Sample("미스터 션샤인", 4, tvmaze("159/399228")),
            Sample("체르노빌", 5, tvmaze("193/482599")),
            Sample("이상한 변호사 우영우", 3.5, tvmaze("414/1035908")),
            Sample("더 글로리", 4, tvmaze("433/1084564")),
            Sample("브레이킹 배드", 5, tvmaze("501/1253519")),
            Sample("오징어 게임", 3.5, tvmaze("576/1440521")),
            Sample("도깨비", 3, tvmaze("532/1330901")),
            Sample("비밀의 숲", 4.5, tvmaze("265/662957"), season: "시즌 1"),
        ]),
        ("animation", [
            Sample("장송의 프리렌", 5, tvmaze("479/1198409")),
            Sample("센과 치히로의 행방불명", 5, tmdb("39wmItIWsg5sZMyRUHLkWBcuVCM")),
            Sample("너의 이름은.", 4, tmdb("q719jXXEzOoYaps6babgKnONONX")),
            Sample("진격의 거인", 4.5, tvmaze("632/1582290")),
            Sample("강철의 연금술사 BROTHERHOOD", 5, tvmaze("485/1214095")),
            Sample("카우보이 비밥", 4.5, tvmaze("178/446548")),
            Sample("스파이 패밀리", 3.5, tvmaze("590/1477119")),
            Sample("하이큐!!", 4, tvmaze("65/164065")),
            Sample("주술회전", 3.5, tvmaze("608/1521905")),
            Sample("귀멸의 칼날", 3, tmdb("xUfRZu2mi8jH6SzQEJGP6tjBuYj")),
        ]),
        ("book", [
            Sample("소년이 온다", 5, kyobo(9788936434120)),
            Sample("데미안", 4, kyobo(9788937460449), quote: "예시로 적어 둔 구절이에요."),
            Sample("아주 긴 제목을 가진 어느 작가의 두 번째 산문집", 3),
            Sample("1984", 4.5, kyobo(9788937460777)),
            Sample("코스모스", 5, kyobo(9788983711892)),
            Sample("어린 왕자", 4, kyobo(9788932917245)),
            Sample("사피엔스", 4, kyobo(9788934972464)),
            Sample("이방인", 3.5, kyobo(9788937462665)),
            Sample("채식주의자", 4.5, kyobo(9788936433598)),
            Sample("노인과 바다", 3.5, kyobo(9788937462788)),
        ]),
        ("game", [
            Sample("Hades", 4.5, steam(1145360)),
            Sample("엘든 링", 5, steam(1245620)),
            Sample("스타듀 밸리", 4, steam(413150)),
            Sample("할로우 나이트", 4.5, steam(367520)),
            Sample("발더스 게이트 3", 5, steam(1086940)),
            Sample("Celeste", 4, steam(504230)),
            Sample("포탈 2", 4.5, steam(620)),
            Sample("레드 데드 리뎀션 2", 4, steam(1174180)),
            Sample("더 위쳐 3: 와일드 헌트", 4.5, steam(292030)),
            Sample("디스코 엘리시움", 3.5, steam(632470)),
        ]),
        ("program", [
            Sample("흑백요리사: 요리 계급 전쟁", 4.5, tvmaze("604/1510951")),
            Sample("무한도전", 5, tvmaze("18/46328")),
            Sample("유 퀴즈 온 더 블럭", 4, tvmaze("171/429790")),
            Sample("뿅뿅 지구오락실", 4, tvmaze("567/1417679")),
            Sample("대탈출", 4.5, tvmaze("340/851563")),
            Sample("삼시세끼", 3.5, tvmaze("121/304738")),
            Sample("피지컬: 100", 3.5, tvmaze("465/1162650")),
            Sample("알아두면 쓸데없는 신비한 잡학사전", 4.5),
            Sample("꽃보다 할배", 4, tvmaze("99/248400")),
            Sample("1박 2일", 3, tvmaze("539/1348017")),
        ]),
        ("performance", [
            Sample("예시 뮤지컬", 5),
            Sample("예시 연극", 4),
        ]),
        ("concert", [
            Sample("예시 콘서트", 4.5),
        ]),
    ]
}
#endif

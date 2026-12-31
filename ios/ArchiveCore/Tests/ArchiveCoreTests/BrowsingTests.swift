import Testing
@testable import ArchiveCore

@Suite struct BrowsingTests {
    @Test func 새로_꽂은_작품은_저장한_순서다() {
        let records = [created("a", "01", title: "가"), created("b", "03", title: "나"), created("c", "02", title: "가"), created("d", "04", title: "다")]
        #expect(records.newestWorks(12).map(\.id) == ["d", "b", "c"])
        #expect(records.newestWorks(2).map(\.id) == ["d", "b"])
    }

    @Test func 무작위로_꺼내도_작품이_겹치지_않는다() {
        let records = [record("old", title: "가", date: "2025-01-01"), record("new", title: "가", date: "2026-01-01"), record("b", title: "나"), record("c", title: "다")]
        #expect(Set(records.randomWorks(12).map(\.id)) == ["new", "b", "c"])
        #expect(records.randomWorks(2).count == 2)
        #expect([ArchiveRecord]().randomWorks(2).isEmpty)
    }

    @Test(arguments: [("", ""), ("a", "a"), ("ab", "ab"), ("abc", "cab"), ("abcde", "ecabd")])
    func 첫_작품을_가운데_둔다(before: String, after: String) {
        #expect(before.map { record(String($0)) }.placedAroundFirst().map(\.id).joined() == after)
    }

    @Test func 선반은_그_카테고리의_작품만_최근순으로_꽂는다() {
        let records = [
            record("a", title: "가", date: "2026-01-01"), record("b", title: "가", date: "2026-02-01"),
            record("c", title: "나", date: "2026-03-01"), record("d", title: "다", date: "2026-04-01", category: "book"),
        ]
        #expect(records.shelfWorks(in: "movie").map(\.id) == ["c", "b"])
        #expect(records.inCategory("book").map(\.id) == ["d"])
        #expect(records.inCategory(nil).count == 4)
    }

    @Test func 홈의_칸은_정한_순서대로_놓는다() {
        let categories = Array(RecordCategory.defaults.prefix(3))
        #expect(categories.homeSections(order: "").map(\.id) == ["watching", "movie", "drama", "animation", "wishes", "recap"])
        let moved: [HomeSection] = [.recap, .shelf(categories[1]), .shelf(categories[0])]
        // 지워진 카테고리는 건너뛰고, 새로 생긴 카테고리는 끝에 온다.
        #expect(categories.homeSections(order: "gone\n" + moved.homeOrder).map(\.id) == ["watching", "recap", "drama", "movie", "animation", "wishes"])
        #expect(categories.homeSections(order: "drama\nmovie\nrecap").map(\.id) == ["watching", "drama", "movie", "animation", "wishes", "recap"])
        #expect(categories.homeSections(order: "movie\nwishes").map(\.id) == ["watching", "movie", "wishes", "drama", "animation", "recap"])
    }

    @Test func 제목과_시즌에서_찾는다() {
        var season = record("b", title: "The Bear")
        season.notes = RecordNotes(season: "시즌 2")
        let records = [record("a", title: "어쩔 수가 없다"), season]
        #expect(records.matching("어쩔수가").map(\.id) == ["a"])
        #expect(records.matching("the bear").map(\.id) == ["b"])
        #expect(records.matching("시즌2").map(\.id) == ["b"])
        #expect(records.matching(" ").count == 2)
        #expect(records.matching("없는 작품").isEmpty)
    }

    @Test func 부호를_빼거나_첫소리로_찾는다() {
        let records = [record("a", title: "스파이더맨: 노 웨이 홈"), record("b", title: "기생충"), record("c", title: "?!")]
        #expect(records.matching("스파이더맨 노웨이홈").map(\.id) == ["a"])
        #expect(records.matching("ㄱㅅㅊ").map(\.id) == ["b"])
        // 적는 중인 글자도 찾던 작품을 놓치지 않는다. 받침은 마지막 글자에서만 빠질 수 있다.
        for typing in ["기ㅅ", "기새", "기생ㅊ", "기생추"] {
            #expect(records.matching(typing).map(\.id) == ["b"])
        }
        #expect(records.matching("스파이더매 노").isEmpty)
        #expect(records.matching("?").map(\.id) == ["c"])
    }

    @Test func 사람_이름은_두_글자부터_찾는다() {
        var movie = record("a", title: "괴물")
        movie.movieMetadata = WorkMetadata()
        movie.movieMetadata?.directors = ["봉준호"]
        movie.movieMetadata?.cast = ["송강호", "배두나"]
        let records = [movie, record("b", title: "봉")]
        #expect(records.matching("봉준호").map(\.id) == ["a"])
        #expect(records.matching("ㅂㄷㄴ").map(\.id) == ["a"])
        #expect(records.matching("봉").map(\.id) == ["b"])
        // 서로 다른 이름을 이어 붙여 찾지는 않는다.
        #expect(records.matching("강호배두").isEmpty)
    }

    @Test func 평점순은_점수마다_묶는다() {
        let records = [record("a", rating: 3), record("b", rating: 5), record("c"), record("d", rating: 3)].sorted(by: .rating)
        let groups = records.wallGroups(by: .rating)
        #expect(groups.map(\.heading) == [.rating(5), .rating(3), .rating(0)])
        #expect(groups.map { $0.records.map(\.id) } == [["b"], ["d", "a"], ["c"]])
        #expect(records.wallGroups(by: .title) == [WallGroup(heading: .all, records: records)])
        #expect(records.wallGroups(by: .recent, splitsYears: false) == [WallGroup(heading: .all, records: records)])
        #expect([ArchiveRecord]().wallGroups(by: .recent).isEmpty && [ArchiveRecord]().wallGroups(by: .rating).isEmpty)
    }

    @Test func 본_날짜순은_해마다_묶는다() {
        let records = [record("a", title: "가", date: "2025-12-31"), record("b", title: "나"), record("c", title: "다", date: "2026-01-01"), record("d", title: "라", date: "2026-05-01")]
        let recent = records.sorted(by: .recent).wallGroups(by: .recent)
        #expect(recent.map(\.heading) == [.year("2026"), .year("2025"), .year(nil)])
        #expect(recent.map { $0.records.map(\.id) } == [["d", "c"], ["a"], ["b"]])
        #expect(records.sorted(by: .oldest).wallGroups(by: .oldest).map(\.heading) == [.year("2025"), .year("2026"), .year(nil)])
    }

    @Test func 진열장의_통계를_센다() {
        let records = [record("a1", title: "가", rating: 4, date: "2026-01-01"), record("a2", title: "가", rating: 5, date: "2025-01-01"),
                       record("b", title: "나", rating: 0, date: "2026-12-03"), record("c", title: "다", rating: 3)]
        let summary = WallSummary(records, today: "2026-12-30")
        #expect(summary.works == 3 && summary.thisYear == 2 && summary.thisMonth == 1 && summary.best == 1)
        #expect(summary.average == 4)
        #expect(summary.movieMinutes == 0 && summary.pages == 0)
        #expect(WallSummary([], today: "2026-12-30").average == nil)
    }

    @Test func 상태로_골라_볼_때의_말은_카테고리를_따른다() {
        #expect(RecordFields.statusMessage(.watching, "drama", count: 3) == "작품 3개를 보는 중이에요")
        #expect(RecordFields.statusMessage(.watching, "book", count: 1) == "작품 1개를 읽는 중이에요")
        #expect(RecordFields.statusMessage(.watching, "game", count: 1) == "작품 1개를 하는 중이에요")
        #expect(RecordFields.statusMessage(.done, nil, count: 1200) == "작품 1,200개를 다 봤어요")
        #expect(RecordFields.statusMessage(.done, "game", count: 2) == "작품 2개의 엔딩을 봤어요")
        #expect(RecordFields.statusMessage(.dropped, "book", count: 2) == "작품 2개를 읽다 말았어요")
        #expect(RecordFields.statusMessage(.watching, "book", count: 0) == "읽는 중인 작품이 없어요")
        #expect(RecordFields.statusMessage(.dropped, nil, count: 0) == "보다 만 작품이 없어요")
    }

    @Test func 분을_시간으로_적는다() {
        #expect(125.durationText == "2시간 5분" && 60.durationText == "1시간" && 45.durationText == "45분")
    }

    private func created(_ id: String, _ day: String, title: String) -> ArchiveRecord {
        ArchiveRecord(id: id, categoryId: "movie", title: title, createdAt: "2026-01-\(day)T00:00:00.000Z")
    }
}

@MainActor
@Suite struct OpenedWorksTests {
    private func open(_ ids: [String], _ current: String) throws -> (Archive, OpenedWorks) {
        let archive = try Archive(path: ":memory:")
        for record in [record("a1", title: "가", date: "2026-01-01"), record("a2", title: "가", date: "2026-02-01"), record("b", title: "나")] {
            try archive.save(record)
        }
        var opened = OpenedWorks(ids: ids, current: current)
        opened.rememberWork(in: archive)
        return (archive, opened)
    }

    @Test func 보던_기록을_지우면_같은_작품의_남은_기록으로_옮긴다() throws {
        var (archive, opened) = try open(["a2", "b"], "a2")
        try archive.remove("a2")
        let isKept = opened.keepRecord(in: archive)
        #expect(isKept)
        #expect(opened.current == "a1" && opened.ids == ["a1", "b"])
        // 남은 기록까지 지우면 보여 줄 것이 없다.
        try archive.remove("a1")
        let isLastKept = opened.keepRecord(in: archive)
        #expect(!isLastKept)
    }

    @Test func 남은_기록이_이미_목록에_있으면_순서를_바꾸지_않는다() throws {
        var (archive, opened) = try open(["a2", "b", "a1"], "a2")
        try archive.remove("a2")
        let isKept = opened.keepRecord(in: archive)
        #expect(isKept)
        #expect(opened.current == "a1" && opened.ids == ["a2", "b", "a1"])
    }

    @Test func 다른_기록을_지우면_그대로다() throws {
        var (archive, opened) = try open(["a2", "b"], "a2")
        try archive.remove("b")
        let isKept = opened.keepRecord(in: archive)
        #expect(isKept)
        #expect(opened.current == "a2" && opened.ids == ["a2", "b"])
    }
}

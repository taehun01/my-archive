import Foundation
import Testing
@testable import ArchiveCore

@MainActor
@Suite struct WishTests {
    private func movie(_ id: Int) -> WorkReference { WorkReference(mediaType: .movie, tmdbId: id) }

    private func wish(_ id: String, _ title: String = "작품", movie: WorkReference? = nil, day: String = "01") -> ArchiveRecord {
        ArchiveRecord(id: id, categoryId: "movie", title: title, createdAt: "2026-01-\(day)T00:00:00.000Z", movie: movie)
    }

    @Test func 담은_작품은_기록과_따로_두고_나중에_담은_것부터_보여_준다() throws {
        let archive = try Archive(path: ":memory:")
        try archive.addWish(wish("a", movie: movie(1), day: "01"))
        try archive.addWish(wish("b", movie: movie(2), day: "02"))
        try archive.addWish(wish("again", movie: movie(1), day: "03"))
        #expect(archive.wishes.map(\.id) == ["b", "a"])
        #expect(archive.records.isEmpty && archive.unreadableCount == 0)
        try archive.removeWish("b")
        #expect(archive.wishes.map(\.id) == ["a"])
    }

    @Test func 기록하면_담은_작품에서_빠지고_기록한_작품은_담지_않는다() throws {
        let archive = try Archive(path: ":memory:")
        try archive.addWish(wish("a", movie: movie(1)))
        try archive.addWish(wish("b", "직접 적은 제목"))
        try archive.save(record("r", movie: movie(1)))
        #expect(archive.wishes.map(\.id) == ["b"])
        try archive.addWish(wish("c", movie: movie(1)))
        #expect(archive.wishes.map(\.id) == ["b"])

        // 카테고리를 바꿔 다른 작품으로 묶여도, 담은 작품에서 시작한 기록이면 뺀다.
        let draft = RecordDraft(wish: archive.wishes[0])
        #expect(draft.title == "직접 적은 제목" && !draft.isDirty && draft.canSave)
        draft.setCategory("book")
        try archive.save(draft.build(), from: draft.wish)
        #expect(archive.wishes.isEmpty && archive.records.count == 2)
    }

    @Test func 다른_작품을_고르면_담은_작품은_남는다() throws {
        let draft = RecordDraft(categoryId: "movie")
        draft.take(wish("a", movie: movie(1)))
        #expect(draft.wish?.id == "a" && draft.reference?.tmdbId == 1 && draft.isDirty)
        draft.setTitle("다른 작품")
        #expect(draft.wish == nil)
    }

    @Test func 파일로_옮기고_이미_기록한_작품은_되살리지_않는다() throws {
        let old = try Archive(path: ":memory:")
        try old.addWish(wish("a", movie: movie(1)))
        try old.addWish(wish("b", movie: movie(2)))
        let phone = try Archive(path: ":memory:")
        try phone.save(record("r", movie: movie(1)))
        let plan = try phone.planRestore(from: old.makeBackup())
        #expect(plan.totalCount == 0 && plan.newCount == 0 && plan.newWishCount == 1)
        try phone.restore(plan, isOverwriting: false)
        #expect(phone.wishes.map(\.id) == ["b"])
        #expect(try phone.planRestore(from: old.makeBackup()).newWishCount == 0)
    }

    @Test func 보던_작품을_다_본_것으로_고친다() throws {
        var drama = record("a", category: "drama")
        drama.status = .watching
        drama.startDate = "2026-01-01"
        let draft = RecordDraft(finishing: drama)
        #expect(draft.canSave && !draft.isDirty)
        let saved = try draft.build()
        #expect(saved.id == "a" && saved.status == .done && saved.startDate == "2026-01-01" && saved.endDate == CalendarDate.today())
        #expect(!RecordDraft(editing: drama).canSave)
    }
}

@Suite struct HomeTests {
    private func watching(_ id: String, _ category: String, _ start: String?, status: RecordStatus? = .watching) -> ArchiveRecord {
        var result = record(id, title: id, date: start, category: category)
        result.status = status
        result.startDate = start
        return result
    }

    @Test func 보는_중인_작품을_고른다() {
        let records = [
            watching("drama", "drama", "2025-01-01"), watching("book", "book", "2026-03-01"), watching("done", "drama", "2026-03-01", status: .done),
            watching("game", "game", "2026-02-20"), watching("oldGame", "game", "2025-06-01"), watching("legacy", "game", "2026-03-01", status: nil),
            watching("movie", "movie", "2026-03-01"),
        ]
        #expect(records.inProgress(today: "2026-03-10").map(\.id) == ["book", "game", "drama"])
    }

    @Test func 별점과_상태와_해로_고른다() {
        var records = [record("a", rating: 4.5, date: "2026-01-01"), record("b", rating: 5, date: "2025-01-01"), record("c"), record("d", rating: 0.5)]
        records.append(watching("e", "drama", "2026-02-01"))
        #expect(records.filtered(by: RecordFilter()).count == 5)
        #expect(records.filtered(by: RecordFilter(rating: .stars(4))).map(\.id) == ["a"])
        #expect(records.filtered(by: RecordFilter(rating: .stars(0))).map(\.id) == ["d"])
        #expect(records.filtered(by: RecordFilter(rating: .unrated)).map(\.id) == ["c", "e"])
        #expect(records.filtered(by: RecordFilter(status: .watching)).map(\.id) == ["e"])
        #expect(records.filtered(by: RecordFilter(status: .done, year: "2026")).map(\.id) == ["a"])
        #expect(records.watchedYears == ["2026", "2025"])
        // 상태 없이 저장한 예전 게임은 어떤 상태로도 골라지지 않는다.
        let game = ArchiveRecord(id: "g", categoryId: "game", title: "가", watchedDate: "2026-03-01", createdAt: "2026-03-01T00:00:00.000Z")
        #expect(RecordStatus.allCases.allSatisfy { [game].filtered(by: RecordFilter(status: $0)).isEmpty })
        #expect([game].filtered(by: RecordFilter(year: "2026")).count == 1)
    }

    @Test func 내보낸_지_오래되고_새_기록이_쌓였을_때만_알린다() {
        let records = (10..<25).map { ArchiveRecord(id: "\($0)", categoryId: "movie", title: "가", createdAt: "2026-01-\($0)T00:00:00.000Z") }
        func pending(_ export: String?, today: String = "2026-03-01") -> Int? {
            BackupReminder.pendingCount(records, lastExport: export, today: today)
        }
        #expect(pending(nil) == 15)
        #expect(pending("2026-01-14") == 10)
        #expect(pending("2026-01-15") == nil)
        #expect(pending("2026-01-01", today: "2026-01-30") == nil)
        #expect(BackupReminder.pendingCount(Array(records.prefix(9)), lastExport: nil) == nil)
    }
}

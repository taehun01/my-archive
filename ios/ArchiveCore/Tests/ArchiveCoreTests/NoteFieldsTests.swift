import Foundation
import Testing
@testable import ArchiveCore

/// 본 곳, 인상 깊은 구절, 셋리스트와 모든 카테고리의 중단.
@MainActor
@Suite struct NoteFieldsTests {
    private func draft(_ categoryId: String) -> RecordDraft {
        let draft = RecordDraft(categoryId: categoryId, date: "2026-12-31")
        draft.setTitle("작품")
        return draft
    }

    private func reread(_ record: ArchiveRecord) throws -> ArchiveRecord {
        try JSONDecoder().decode(ArchiveRecord.self, from: JSONEncoder().encode(record))
    }

    @Test func 새_항목은_그_항목이_있는_카테고리에만_저장한다() throws {
        let all = RecordNotes(watchedOn: "티빙", quote: "구절", setlist: "첫 곡\n\n 둘째 곡 ")
        let expected: [String: RecordNotes?] = [
            "movie": RecordNotes(watchedOn: "티빙", quote: "구절"), "drama": RecordNotes(watchedOn: "티빙"),
            "animation": RecordNotes(watchedOn: "티빙"), "program": RecordNotes(watchedOn: "티빙"),
            "book": RecordNotes(quote: "구절"), "concert": RecordNotes(setlist: "첫 곡\n\n 둘째 곡"), "game": nil, "performance": nil,
        ]
        for (id, notes) in expected {
            let draft = draft(id)
            draft.notes = all
            let record = try draft.build()
            #expect(record.notes == notes)
            #expect(try reread(record) == record)
        }
        #expect(all.songs == ["첫 곡", "둘째 곡"] && RecordNotes().songs.isEmpty)
    }

    @Test(arguments: RecordCategory.defaults.map(\.id) + ["custom-1"])
    func 어느_카테고리든_중단을_저장하고_다시_고친다(id: String) throws {
        let draft = draft(id)
        draft.setStatus(.dropped)
        let record = try reread(draft.build())
        #expect(record.filterStatus == .dropped && record.statusNote == "중단" && record.watchedDate != nil)
        let again = RecordDraft(editing: record)
        #expect(again.status == .dropped)
        #expect(try again.build() == record)
        again.setStatus(.done)
        #expect(try again.build().filterStatus == .done)
    }

    @Test func 날짜_하나만_적는_카테고리는_다_봤으면_상태를_저장하지_않는다() throws {
        let record = try draft("movie").build()
        #expect(record.status == nil && record.statusNote == nil && record.filterStatus == .done)
    }

    @Test func 카테고리를_바꿔도_중단과_날짜를_지킨다() throws {
        let draft = draft("game")
        draft.setStatus(.dropped)
        draft.endDate = nil
        draft.setCategory("movie")
        #expect(draft.status == .dropped && draft.endDate == "2026-12-31")
        draft.setCategory("game")
        #expect(draft.status == .dropped && draft.endDate == "2026-12-31")
    }

    @Test func 중단한_영화는_본_시간에_넣지_않는다() {
        var movie = ArchiveRecord(id: "1", categoryId: "movie", title: "영화", watchedDate: "2026-12-31", createdAt: "", movie: WorkReference(mediaType: .movie, tmdbId: 1))
        var metadata = WorkMetadata()
        metadata.runtime = .value(120)
        movie.movieMetadata = metadata
        #expect([movie].movieMinutes == 120)
        movie.status = .dropped
        #expect([movie].movieMinutes == 0)
    }
}

import Foundation
import Testing
@testable import ArchiveCore

@MainActor
@Suite struct BackupTests {
    private func makeArchive(_ records: ArchiveRecord...) throws -> Archive {
        let archive = try Archive(path: ":memory:")
        for record in records { try archive.save(record) }
        return archive
    }

    @Test func 빈_앱에_그대로_되살린다() throws {
        var photo = record("photo", rating: 4.5, date: "2026-12-10")
        photo.posterUrl = .value("data:image/jpeg;base64,AAAA")
        let old = try makeArchive(photo, record("a"))
        let categories = RecordCategory.defaults.reversed() + [RecordCategory(id: "custom-1", label: "전시", icon: "🎨", color: "red")]
        try old.database.setItem("categories", String(decoding: JSONEncoder().encode(Array(categories)), as: UTF8.self))
        try old.database.setItem("record:x", #"{"id":"x"}"#)
        try old.reload()

        let new = try makeArchive()
        let plan = try new.planRestore(from: old.makeBackup())
        #expect(plan.totalCount == 3 && plan.newCount == 3 && plan.changedCount == 0)
        try new.restore(plan, isOverwriting: false)
        #expect(new.records == old.records && new.categories == Array(categories) && new.unreadableCount == 1)

        let again = try new.planRestore(from: old.makeBackup())
        #expect(again.newCount == 0 && again.changedCount == 0)
    }

    @Test func 겹치는_기록은_고른_대로_하고_기기에만_있는_기록은_남긴다() throws {
        let file = try makeArchive(record("a", title: "파일"), record("b"), record("same")).makeBackup()
        for isOverwriting in [true, false] {
            let phone = try makeArchive(record("a", title: "기기"), record("same"), record("only"))
            let plan = try phone.planRestore(from: file)
            #expect(plan.totalCount == 3 && plan.newCount == 1 && plan.changedCount == 1)
            try phone.restore(plan, isOverwriting: isOverwriting)
            #expect(phone.find("a")?.title == (isOverwriting ? "파일" : "기기"))
            #expect(phone.records.map(\.id).sorted() == ["a", "b", "only", "same"])
        }
    }

    @Test func 카테고리는_없는_것만_붙인다() throws {
        func json(_ added: RecordCategory) throws -> String {
            String(decoding: try JSONEncoder().encode(RecordCategory.defaults + [added]), as: UTF8.self)
        }
        let file = try makeArchive()
        try file.database.setItem("categories", json(RecordCategory(id: "custom-1", label: "전시", icon: "🎨")))
        let phone = try makeArchive()
        try phone.database.setItem("categories", json(RecordCategory(id: "custom-2", label: "공연", icon: "🎵")))
        try phone.reload()
        try phone.restore(phone.planRestore(from: file.makeBackup()), isOverwriting: true)
        #expect(phone.categories.suffix(2).map(\.id) == ["custom-2", "custom-1"])
    }

    @Test func 서버의_기록을_받은_뒤의_파일이면_다시_받지_않는다() throws {
        let old = try makeArchive()
        try old.receive([])
        #expect(old.receivedCount == 0)
        let new = try makeArchive()
        try new.restore(new.planRestore(from: old.makeBackup()), isOverwriting: false)
        #expect(new.receivedCount == 0)
    }

    @Test func 다른_파일은_거절한다() throws {
        let archive = try makeArchive()
        for text in ["", "안녕", "[]", #"{"app":"other","version":1}"#, #"{"app":"my-archive","version":1}"#] {
            #expect(throws: BackupError.notBackup) { try archive.planRestore(from: Data(text.utf8)) }
        }
        #expect(throws: BackupError.newerVersion) { try archive.planRestore(from: Data(#"{"app":"my-archive","version":2}"#.utf8)) }
    }
}

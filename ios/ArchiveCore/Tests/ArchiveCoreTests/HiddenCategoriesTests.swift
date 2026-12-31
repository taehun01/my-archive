import Foundation
import Testing
@testable import ArchiveCore

@MainActor
@Suite struct HiddenCategoriesTests {
    private func category(_ id: String) -> RecordCategory { RecordCategory.defaults.first { $0.id == id }! }

    @Test func 숨겼다가_다시_보이게_하면_그대로_돌아온다() throws {
        let archive = try Archive(path: ":memory:")
        try archive.save(record("a"))
        try archive.save(record("b", category: "book"))
        try archive.addWish(ArchiveRecord(wishing: "담은 책", in: "book"))
        let (records, wishes) = (archive.records, archive.wishes)

        try archive.setShown(category("book"), false)
        #expect(archive.records.map(\.id) == ["a"] && archive.wishes.isEmpty && archive.find("b") == nil)
        #expect(!archive.isShown(category("book")) && archive.categories.count == archive.allCategories.count - 1)
        #expect(archive.allRecords == records && archive.allWishes == wishes && archive.category("book").label == "책")

        try archive.setShown(category("book"), true)
        #expect(archive.records == records && archive.wishes == wishes && archive.categories == RecordCategory.defaults)
    }

    @Test func 앱을_다시_열어도_숨겨져_있다() throws {
        let path = FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString).sqlite").path(percentEncoded: false)
        defer { for end in ["", "-wal", "-shm"] { try? FileManager.default.removeItem(atPath: path + end) } }
        try Archive(path: path).setShown(category("game"), false)
        #expect(try !Archive(path: path).isShown(category("game")))
    }

    @Test func 마지막_하나는_숨기지_못한다() throws {
        let archive = try Archive(path: ":memory:")
        for category in RecordCategory.defaults { try archive.setShown(category, false) }
        #expect(archive.categories.map(\.id) == ["concert"] && !archive.canHide(category("concert")))
    }

    @Test func 숨긴_기록도_파일에_들어가고_겹치는_작품으로_찾는다() throws {
        let archive = try Archive(path: ":memory:")
        try archive.save(record("b", title: "책", category: "book"))
        try archive.setShown(category("book"), false)
        try archive.addWish(ArchiveRecord(wishing: "책", in: "book"))
        #expect(archive.allWishes.isEmpty)

        let new = try Archive(path: ":memory:")
        try new.restore(new.planRestore(from: archive.makeBackup()), isOverwriting: false)
        // 숨긴 것은 따라가지 않아 새 기기에서는 모두 보인다.
        #expect(new.records.map(\.id) == ["b"])
        #expect(try archive.planRestore(from: new.makeBackup()).newCount == 0)
    }

    @Test func 처음_열_때_고른_카테고리만_보인다() throws {
        let archive = try Archive(path: ":memory:")
        #expect(archive.needsCategoryChoice)
        try archive.chooseCategories([])
        #expect(archive.needsCategoryChoice)
        try archive.chooseCategories(["book", "movie"])
        #expect(!archive.needsCategoryChoice && archive.categories.map(\.id) == ["movie", "book"])
    }

    @Test func 쓰던_서재에는_묻지_않는다() throws {
        let archive = try Archive(path: ":memory:")
        try archive.save(record("a"))
        #expect(!archive.needsCategoryChoice && archive.categories == RecordCategory.defaults)
        // 서버의 기록을 받은 적이 있으면 모두 지웠어도 쓰던 서재다.
        let received = try Archive(path: ":memory:")
        try received.receive([])
        #expect(!received.needsCategoryChoice)
    }

    @Test func 빈_서재에_가져온_기록의_카테고리는_보이게_한다() throws {
        let old = try Archive(path: ":memory:")
        try old.save(record("c", category: "concert"))
        let new = try Archive(path: ":memory:")
        try new.chooseCategories(["movie"])
        try new.restore(new.planRestore(from: old.makeBackup()), isOverwriting: false)
        #expect(new.records.map(\.id) == ["c"] && new.categories.map(\.id) == ["movie", "concert"])

        // 쓰던 서재에서 일부러 숨긴 것은 그대로 둔다.
        let used = try Archive(path: ":memory:")
        try used.save(record("a"))
        try used.setShown(category("concert"), false)
        try used.restore(used.planRestore(from: old.makeBackup()), isOverwriting: false)
        #expect(used.records.map(\.id) == ["a"] && used.allRecords.count == 2)
    }
}

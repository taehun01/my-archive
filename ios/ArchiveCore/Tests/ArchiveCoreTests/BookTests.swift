import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import ArchiveCore

/// 상품번호 1은 ISBN 9788966260959인 책이다. 나머지는 없는 책으로 답한다.
@MainActor
private final class FakeStore {
    var isOffline = false
    var paths: [String] = []
    var publisher = "인사이트"

    var json: String {
        #"{"mediaType":"book","externalId":"9788966260959","yes24Id":1,"title":"클린 코드","releaseYear":"2013","posterUrl":"https://image.yes24.com/goods/1/L","metadata":{"authors":["로버트 C. 마틴"],"translators":["박재호"],"publisher":"\#(publisher)","pages":584,"overview":"소개"}}"#
    }

    var work: Work { get throws { try JSONDecoder().decode(Work.self, from: Data(json.utf8)) } }

    func reply(_ request: URLRequest) throws -> (Data, URLResponse) {
        guard !isOffline else { throw URLError(.notConnectedToInternet) }
        paths.append(request.url!.path)
        let isFound = ["/api/books/1", "/api/books/isbn/9788966260959"].contains(request.url!.path)
        return (Data(json.utf8), HTTPURLResponse(url: request.url!, statusCode: isFound ? 200 : 404, httpVersion: nil, headerFields: nil)!)
    }
}

@MainActor
@Suite struct BookTests {
    private let store = FakeStore()
    private let archive: Archive
    private let books: Books
    private let now = Date(timeIntervalSince1970: 1_798_700_000)

    init() throws {
        archive = try Archive(path: ":memory:")
        let tokens = MemoryTokens()
        tokens.token = "abc"
        books = Books(archive: archive, server: Server(baseURL: URL(string: "https://example.com")!, tokens: tokens) { [store] in try await store.reply($0) })
    }

    private func stored(_ id: String = "a") throws -> String { try #require(try archive.database.items().first { $0.key == "record:" + id }).data }

    /// 검색에서 골라 저장한다.
    private func pick(_ edit: (RecordDraft) -> Void = { _ in }) throws -> ArchiveRecord {
        let work = try store.work
        archive.remember([work])
        let draft = RecordDraft(categoryId: "book")
        draft.select(work)
        edit(draft)
        let record = try draft.build(now: now)
        try archive.save(record)
        return try #require(archive.find(record.id))
    }

    /// 예전 검색으로 저장한 책.
    private func old(_ id: String = "a", isbn: String = "9788966260959") -> ArchiveRecord {
        var book = record(id, title: "Clean Code(클린 코드)", rating: 4, category: "book")
        book.movie = WorkReference(mediaType: .book, externalId: isbn, releaseYear: "2013", posterUrl: .value("https://old.example/a.jpg"))
        book.posterUrl = .value("https://old.example/a.jpg")
        book.movieMetadata = WorkMetadata()
        book.movieMetadata?.publisher = "예전 출판사"
        book.movieMetadata?.overview = "예전 소개"
        return book
    }

    private func day(_ days: Double) -> Date { .now.addingTimeInterval(days * 86_400) }

    @Test func 번호만_저장하고_화면에는_모두_보여_준다() throws {
        let record = try pick()
        #expect(record.title == "클린 코드" && record.movieMetadata?.pages == .value(584) && record.movie?.releaseYear == "2013")
        #expect(record.poster == .value("https://image.yes24.com/goods/1/L"))
        // id에 우연히 든 숫자를 책의 정보로 보지 않는다.
        let data = try stored(record.id).replacing(record.id, with: "")
        for text in ["클린", "마틴", "박재호", "인사이트", "소개", "584", "2013", "image.yes24.com"] { #expect(!data.contains(text), "\(text)") }
        #expect(data.contains("9788966260959") && data.contains("yes24Id"))
        // 다시 고쳐 저장해도 책의 정보는 들어가지 않는다.
        let draft = RecordDraft(editing: record)
        draft.rating = 3
        try archive.save(try draft.build())
        #expect(try !stored(record.id).contains("인사이트") && archive.find(record.id)?.rating == 3)
    }

    @Test func 고친_것만_저장하고_새로_받아도_지킨다() async throws {
        var record = try pick()
        record.movieMetadata?.publisher = "내가 고친 출판사"
        record.posterUrl = .value("data:image/jpeg;base64,AAAA")
        try archive.save(record)
        #expect(try stored(record.id).contains("내가 고친 출판사") && !stored(record.id).contains("마틴"))
        store.publisher = "새 출판사"
        await books.refresh(now: day(8))
        let saved = try #require(archive.find(record.id))
        #expect(saved.movieMetadata?.publisher == "내가 고친 출판사" && saved.movieMetadata?.authors == ["로버트 C. 마틴"])
        #expect(saved.poster == .value("data:image/jpeg;base64,AAAA"))
    }

    @Test func 일부러_뺀_표지는_빈_채로_둔다() async throws {
        let record = try pick { $0.setPoster(nil) }
        #expect(record.poster == .null)
        await books.refresh(now: day(8))
        #expect(archive.find(record.id)?.poster == .null)
    }

    @Test func 이레가_지나면_새로_받고_서른_날이_지나면_지운다() async throws {
        let id = try pick().id
        await books.refresh(now: day(6))
        #expect(store.paths.isEmpty)
        store.publisher = "새 출판사"
        await books.refresh(now: day(8))
        #expect(store.paths == ["/api/books/1"] && archive.find(id)?.movieMetadata?.publisher == "새 출판사")
        store.isOffline = true
        await books.refresh(now: day(37))
        #expect(archive.find(id)?.title == "클린 코드")
        await books.refresh(now: day(39))
        let gone = try #require(archive.find(id))
        #expect(gone.title == "정보를 받지 못한 책" && gone.movieMetadata == nil && archive.unreadableCount == 0)
        // 정보가 없는 동안 고쳐 저장해도 다시 받으면 돌아온다.
        let draft = RecordDraft(editing: gone)
        draft.rating = 5
        try archive.save(try draft.build())
        store.isOffline = false
        await books.refresh(now: day(40))
        #expect(archive.find(id)?.title == "클린 코드" && archive.find(id)?.rating == 5 && archive.find(id)?.poster.value != nil)
    }

    @Test func 예전_책을_예스24의_책으로_바꾼다() async throws {
        var edited = old()
        edited.movieMetadata?.pages = .value(300)
        try archive.save(edited)
        var photo = old("photo", isbn: "8966260950")
        photo.posterUrl = .value("data:image/jpeg;base64,AAAA")
        photo.notes = RecordNotes(review: "좋았다")
        try archive.save(photo)
        try archive.save(old("none", isbn: "9791100000000"))
        try archive.addWish(old("wish", isbn: "9791100000001"))
        await books.refresh()
        let book = try #require(archive.find("a"))
        #expect(book.title == "클린 코드" && book.movie?.yes24Id == 1 && book.rating == 4)
        #expect(book.movieMetadata?.publisher == "인사이트" && book.movieMetadata?.pages == .value(300))
        #expect(try !stored().contains("예전") && !stored().contains("Clean"))
        #expect(archive.find("photo")?.poster == .value("data:image/jpeg;base64,AAAA") && archive.find("photo")?.notes?.review == "좋았다")
        #expect(archive.sameWork(as: book).count == 2)
        // 예스24에 없는 책은 그대로 둔다.
        #expect(archive.find("none") == old("none", isbn: "9791100000000") && archive.wishes.count == 1)
        let count = store.paths.count
        await books.refresh()
        #expect(store.paths.count == count)
    }

    @Test func 책의_정보까지_저장한_기록도_번호만_남긴다() async throws {
        let full = #"{"id":"a","categoryId":"book","title":"클린 코드","rating":0,"watchedDate":null,"createdAt":"x","posterUrl":"https://image.yes24.com/goods/1/L","movie":{"mediaType":"book","externalId":"9788966260959","yes24Id":1,"releaseYear":"2013","posterUrl":"https://image.yes24.com/goods/1/L"},"movieMetadata":{"authors":["로버트 C. 마틴"],"publisher":"인사이트","pages":584,"overview":"소개"}}"#
        try archive.change { try archive.put("record:a", full) }
        await books.refresh()
        #expect(archive.find("a")?.title == "클린 코드")
        #expect(try !stored().contains("인사이트") && !stored().contains("584") && !stored().contains("클린"))
    }

    @Test func 기록_파일에_책의_정보를_넣지_않고_되살리면_다시_받는다() async throws {
        let id = try pick().id
        let file = try archive.makeBackup()
        #expect(!String(decoding: file, as: UTF8.self).contains("인사이트"))
        #expect(try archive.planRestore(from: file).changedCount == 0)
        try archive.remove(id)
        try archive.dropOldBooks(now: now)
        try archive.restore(archive.planRestore(from: file), isOverwriting: false)
        await books.refresh()
        #expect(archive.find(id)?.title == "클린 코드" && archive.unreadableCount == 0)
    }

    @Test func 바꾸기_전에_내보낸_파일과도_견준다() async throws {
        try archive.save(old())
        let file = try archive.makeBackup()
        await books.refresh()
        #expect(archive.find("a")?.movie?.yes24Id == 1)
        #expect(try archive.planRestore(from: file).changedCount == 0)
    }

    @Test func 숨긴_책의_정보도_새로_받고_지우지_않는다() async throws {
        let id = try pick().id
        let book = try #require(archive.categories.first { $0.id == "book" })
        try archive.setShown(book, false)
        await books.refresh(now: day(8))
        #expect(store.paths == ["/api/books/1"])
        try archive.setShown(book, true)
        #expect(archive.find(id)?.title == "클린 코드")
    }

    @Test func 번호를_열세_자리로_맞춘다() {
        #expect(ISBN.thirteen("8966260950") == "9788966260959" && ISBN.thirteen("9788966260959") == "9788966260959")
        #expect(ISBN.thirteen("yes24-1") == nil && ISBN.thirteen("제목") == nil)
    }
}

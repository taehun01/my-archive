/// 예스24에서 받은 책의 정보. 기록에는 상품번호와 사용자가 고친 것만 저장하고, 나머지는 기기에 잠시만 둔다.
/// 예스24가 책 정보와 표지를 계속 보관하지 못하게 한다. 계속 두어도 되는 것은 ISBN과 상품번호, 직접 적은 내용이다.
import Foundation

struct Book: Codable, Equatable {
    /// 이만큼 지나면 새로 받는다.
    static let freshDays = 7
    /// 이만큼 새로 받지 못하면 지운다.
    static let keptDays = 30

    var title: String
    var releaseYear: String?
    var metadata: WorkMetadata

    /// 예스24에서 찾은 책이 아니면 nil.
    init?(_ work: Work) {
        guard work.reference.yes24Id != nil else { return nil }
        title = work.title
        releaseYear = work.reference.releaseYear
        metadata = work.metadata.limited(to: MetadataField.fields(for: .book))
    }
}

extension ArchiveRecord {
    /// 책 정보를 아직 받지 못했거나 지운 뒤에 보여 줄 제목.
    static let unknownBookTitle = "정보를 받지 못한 책"

    /// 저장할 모습. 예스24의 책이면 사용자가 고친 것만 남긴다. 제목은 저장할 때 뺀다.
    func withoutBook(_ book: Book?) -> ArchiveRecord {
        guard movie?.yes24Id != nil else { return self }
        var result = self
        if let url = posterUrl.value, PosterURL.isYes24(url) {
            result.posterUrl = .missing
        }
        result.movie?.posterUrl = .missing
        result.movie?.releaseYear = nil
        if let book {
            result.movieMetadata = movieMetadata?.changes(from: book.metadata)
        }
        if result.movieMetadata == WorkMetadata() {
            result.movieMetadata = nil
        }
        return result
    }

    /// 화면에 보여 줄 모습. 사용자가 고치지 않은 것을 책의 정보로 채운다. 표지 주소는 상품번호로 만든다.
    func withBook(_ book: Book?) -> ArchiveRecord {
        guard let id = movie?.yes24Id else { return self }
        var result = self
        result.movie?.posterUrl = .value(PosterURL.yes24(id))
        result.title = book?.title ?? (title.isEmpty ? Self.unknownBookTitle : title)
        if let book {
            result.movie?.releaseYear = book.releaseYear
            result.movieMetadata = (movieMetadata ?? WorkMetadata()).filled(from: book.metadata)
        }
        return result
    }

    /// 상품번호를 모르는 책의 ISBN. 다른 곳에서 찾아 저장한 예전 책이다.
    var unlinkedISBN: String? {
        guard let movie, movie.mediaType == .book, movie.yes24Id == nil, let id = movie.externalId else { return nil }
        return ISBN.thirteen(id)
    }

    /// 예전 책을 예스24의 책으로 바꾼다. 예전에 받은 제목, 표지, 정보는 버린다.
    /// 예전 검색에는 쪽수가 없었으므로 쪽수는 사용자가 적은 것이고, 나머지는 고친 것인지 알 수 없다.
    func linked(to yes24Id: Int) -> ArchiveRecord {
        var result = self
        result.title = ""
        result.movie?.yes24Id = yes24Id
        result.movie?.externalId = unlinkedISBN ?? movie?.externalId
        if let url = posterUrl.value, !PosterURL.isData(url) {
            result.posterUrl = .missing
        }
        var own = WorkMetadata()
        if let pages = movieMetadata?.pages, pages.value != nil {
            own.pages = pages
        }
        result.movieMetadata = own
        return result.withoutBook(nil)
    }
}

enum ISBN {
    /// 13자리로 맞춘 번호. 10자리는 바꾸고, 번호가 아니면 nil.
    static func thirteen(_ text: String) -> String? {
        let text = text.replacing("-", with: "")
        if text.wholeMatch(of: /97[89][0-9]{10}/) != nil { return text }
        guard text.wholeMatch(of: /[0-9]{9}[0-9Xx]/) != nil else { return nil }
        let body = "978" + text.prefix(9)
        let sum = body.compactMap(\.wholeNumberValue).enumerated().reduce(0) { $0 + $1.element * ($1.offset.isMultiple(of: 2) ? 1 : 3) }
        return body + String((10 - sum % 10) % 10)
    }
}

/// 서재에 있는 책의 정보를 새로 받고, 예전 책을 예스24의 책으로 바꾸고, 오래된 정보를 지운다.
@MainActor
public final class Books {
    /// 저장할 때마다 기록을 모두 다시 읽으므로 모아서 저장한다.
    private static let batchSize = 20

    private let archive: Archive
    private let server: Server
    private var isRunning = false
    /// 예스24에 없던 책. 앱을 닫을 때까지 다시 묻지 않는다.
    private var gone: Set<String> = []

    public init(archive: Archive, server: Server) {
        self.archive = archive
        self.server = server
    }

    /// 앱을 열 때, 다시 돌아올 때, 인터넷이 이어질 때 부른다. 끊기면 받은 데까지 저장하고 다음에 이어서 받는다.
    public func refresh(now: Date = .now) async {
        guard !isRunning else { return }
        isRunning = true
        defer { isRunning = false }
        if server.isConnected {
            await link(now: now)
            await update(now: now)
        }
        try? archive.dropOldBooks(now: now)
    }

    private func link(now: Date) async {
        let isbns = Set((archive.allRecords + archive.allWishes).compactMap(\.unlinkedISBN)).sorted()
        await receive(isbns, now: now) { try await self.server.book(isbn: $0) } save: { found in
            try self.archive.link(found, now: now)
        }
    }

    private func update(now: Date) async {
        let ids = (try? archive.staleBooks(now: now)) ?? []
        await receive(ids.map(String.init), now: now) { try await self.server.book(id: $0) } save: { found in
            try self.archive.keep(Array(found.values), now: now)
        }
    }

    private func receive(_ keys: [String], now: Date, _ load: (String) async throws -> Work, save: ([String: Work]) throws -> Void) async {
        var found: [String: Work] = [:]
        for key in keys where !gone.contains(key) {
            do {
                let work = try await load(key)
                if work.reference.yes24Id != nil { found[key] = work } else { gone.insert(key) }
            } catch ServerError.status(404) {
                gone.insert(key)
            } catch is DecodingError {
                gone.insert(key)
            } catch {
                break
            }
            if found.count == Self.batchSize {
                guard (try? save(found)) != nil else { return }
                found = [:]
            }
        }
        if !found.isEmpty { try? save(found) }
    }
}

extension Archive {
    /// 검색에서 찾은 책을 기억해 둔다. 서재에 넣는 책만 기기에 저장한다.
    public func remember(_ works: [Work]) {
        for work in works {
            if let id = work.reference.yes24Id, let book = Book(work) { found[id] = book }
        }
    }

    /// 서재에 있는 책의 상품번호. 숨긴 카테고리를 다시 보이게 하면 그대로 돌아오도록 숨긴 책도 넣는다.
    private var yes24Ids: Set<Int> { Set((allRecords + allWishes).compactMap { $0.movie?.yes24Id }) }

    /// 정보가 없거나 받은 지 오래된 책의 상품번호.
    func staleBooks(now: Date) throws -> [Int] {
        let fresh = Set(try database.books().filter { now.timeIntervalSince($0.fetchedAt) < Double(Book.freshDays) * 86_400 }.map(\.id))
        return yes24Ids.subtracting(fresh).sorted()
    }

    /// 새로 받은 책을 저장하고, 그 책의 기록에서 책의 정보와 같아진 것을 뺀다.
    func keep(_ works: [Work], now: Date) throws {
        try change {
            let books = try put(works, now: now)
            try rewrite { record in record.movie?.yes24Id.flatMap { books[$0] }.map(record.withoutBook) }
        }
    }

    /// ISBN으로 찾은 책을 예전 기록에 잇는다.
    func link(_ found: [String: Work], now: Date) throws {
        try change {
            try rewrite { record in record.unlinkedISBN.flatMap { found[$0]?.reference.yes24Id }.map(record.linked) }
            _ = try put(Array(found.values), now: now)
        }
    }

    /// change 안에서 부른다.
    private func put(_ works: [Work], now: Date) throws -> [Int: Book] {
        var books: [Int: Book] = [:]
        for work in works {
            guard let id = work.reference.yes24Id, let book = Book(work) else { continue }
            try database.setBook(id, Self.encode(book), fetchedAt: now)
            books[id] = book
        }
        return books
    }

    /// 오래 새로 받지 못한 책과 서재에 없는 책의 정보를 지운다.
    func dropOldBooks(now: Date) throws {
        let used = yes24Ids
        let old = try database.books().filter { !used.contains($0.id) || now.timeIntervalSince($0.fetchedAt) >= Double(Book.keptDays) * 86_400 }
        guard !old.isEmpty else { return }
        try change {
            for book in old { try database.removeBook(book.id) }
        }
    }

    /// change 안에서 부른다. 저장된 기록을 고친다. 고칠 것이 없으면 nil을 돌려받는다. 사용자가 고친 것이 아니므로 고친 항목으로 적지 않는다.
    private func rewrite(_ edit: (ArchiveRecord) -> ArchiveRecord?) throws {
        for (key, data) in try database.items() {
            guard let record = Self.decode(data, key: key), let edited = edit(record) else { continue }
            try database.setItem(key, Self.encodeRecord(edited))
        }
    }
}

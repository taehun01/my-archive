import Foundation
import Observation

/// 화면이 쓰는 기록·카테고리 창구. 기록은 이 기기에만 저장한다. records, wishes, categories에는 숨긴 카테고리의 것이 없다.
@MainActor
@Observable
public final class Archive {
    public private(set) var records: [ArchiveRecord] = []
    /// 보고 싶어서 담아 둔 작품. 나중에 담은 것부터. 별점과 날짜가 없는 기록의 모습으로 둔다. 이미 기록한 작품은 넣지 않는다.
    public private(set) var wishes: [ArchiveRecord] = []
    public private(set) var categories = RecordCategory.defaults
    /// 숨긴 카테고리까지 모두. 기록을 지키는 일(기록 파일, 작품 정보 채우기, 겹치는 작품 찾기)에 쓴다.
    public private(set) var allRecords: [ArchiveRecord] = []
    public private(set) var allWishes: [ArchiveRecord] = []
    public private(set) var allCategories = RecordCategory.defaults
    /// 앱을 처음 열어 보여 줄 카테고리를 아직 고르지 않았는지. 이미 쓰던 서재에는 묻지 않는다.
    public private(set) var needsCategoryChoice = false
    /// 형식을 알 수 없어 보여 주지 못하는 기록의 수. 원본은 지우지 않고 그대로 둔다.
    public private(set) var unreadableCount = 0
    /// 서버에서 받은 기록의 수. 아직 다 받지 않았으면 nil.
    private(set) var receivedCount: Int?
    @ObservationIgnored let database: Database
    @ObservationIgnored private var byId: [String: ArchiveRecord] = [:]
    @ObservationIgnored private var byWork: [String: [ArchiveRecord]] = [:]
    /// 마지막으로 읽은 JSON과 그 기록. 하나를 고칠 때 바뀌지 않은 기록까지 다시 풀지 않는다.
    @ObservationIgnored private var decoded: [String: (data: String, record: ArchiveRecord?)] = [:]

    /// 서재에 있는 예스24 책의 정보. 상품번호로 찾는다.
    @ObservationIgnored private var books: [Int: Book] = [:]
    /// 이번에 검색에서 찾은 책. 서재에 넣을 때 저장한다.
    @ObservationIgnored var found: [Int: Book] = [:]

    static let recordPrefix = "record:"
    static let wishPrefix = "wish:"
    static let categoriesKey = "categories"
    private static let receivedKey = "receivedCount"

    /// path가 ":memory:"이면 저장하지 않는다.
    public init(path: String) throws {
        database = try Database(path: path)
        try reload()
    }

    public func find(_ id: String) -> ArchiveRecord? {
        _ = records
        return byId[id]
    }

    public func category(_ id: String) -> RecordCategory {
        allCategories.first { $0.id == id } ?? .unknown(id)
    }

    /// 같은 작품의 기록을 최근 것부터 돌려준다. 자신도 들어 있다.
    public func sameWork(as record: ArchiveRecord) -> [ArchiveRecord] {
        _ = records
        let same = (byWork[record.workKey] ?? []).filter { byId[$0.id] != nil }
        return same.isEmpty ? [record] : same
    }

    /// 검색에서 찾은 작품의 기록이 이미 있는지.
    public func hasRecord(of work: WorkReference) -> Bool {
        _ = records
        return work.workKey.map { byWork[$0] != nil } ?? false
    }

    /// id가 같은 기록이 있으면 고치고 없으면 추가한다. 담아 두었던 작품이면 보고 싶은 작품에서 뺀다.
    /// wish는 이 기록을 시작한 보고 싶은 작품. 기록하며 카테고리를 바꿔 다른 작품으로 묶여도 뺀다.
    public func save(_ record: ArchiveRecord, from wish: ArchiveRecord? = nil) throws {
        let data = try encode(record)
        let done = allWishes.filter { $0.id == wish?.id || $0.workKey == record.workKey }
        try change {
            try put(Self.recordPrefix + record.id, data)
            try keepBook(of: record)
            for wish in done { try put(Self.wishPrefix + wish.id, nil) }
        }
    }

    public func remove(_ id: String) throws {
        try change { try put(Self.recordPrefix + id, nil) }
    }

    /// 담아 둔 같은 작품.
    public func wish(like record: ArchiveRecord) -> ArchiveRecord? {
        allWishes.first { $0.workKey == record.workKey }
    }

    /// 보고 싶은 작품에 담는다. 이미 담았거나 기록한 작품이면 그대로 둔다.
    public func addWish(_ wish: ArchiveRecord) throws {
        guard self.wish(like: wish) == nil, byWork[wish.workKey] == nil else { return }
        let data = try encode(wish)
        try change {
            try put(Self.wishPrefix + wish.id, data)
            try keepBook(of: wish)
        }
    }

    public func removeWish(_ id: String) throws {
        try change { try put(Self.wishPrefix + id, nil) }
    }

    /// 여러 항목을 한 번에 고치고 화면에 알린다. 도중에 실패하면 하나도 고치지 않는다.
    func change(_ body: () throws -> Void) throws {
        try database.transaction(body)
        try reload()
    }

    /// change 안에서 부른다. data가 nil이면 지운다.
    func put(_ key: String, _ data: String?) throws {
        try database.setItem(key, data)
        if receivedCount == nil {
            try database.markEdited(key)
        }
    }

    /// change 안에서 부른다. 검색에서 찾아 서재에 넣은 책의 정보를 기기에 둔다.
    private func keepBook(of record: ArchiveRecord) throws {
        guard let id = record.movie?.yes24Id, let book = found[id] else { return }
        try database.setBook(id, Self.encode(book), fetchedAt: .now)
    }

    /// change 안에서 부른다. 이 기기의 목록에 없는 카테고리만 뒤에 붙인다.
    func addCategories(_ others: [RecordCategory]) throws {
        let known = Set(allCategories.map(\.id))
        let added = others.filter { !known.contains($0.id) }
        // 카테고리를 받은 적이 없으면 기본 목록이므로 순서까지 그대로 따른다.
        let merged = allCategories == RecordCategory.defaults ? others : allCategories + added
        guard merged != allCategories else { return }
        try database.setItem(Self.categoriesKey, Self.encode(merged))
    }

    /// 서버에서 받은 것을 모두 넣는다. 이 기기에서 고치거나 지운 기록은 그대로 둔다.
    func receive(_ items: [ServerItem]) throws {
        guard receivedCount == nil else { return }
        let wasEmpty = isEmpty
        try change {
            let edited = try database.editedKeys()
            let mine = Set(try database.items().map(\.key))
            var received: Set<String> = []
            for item in items {
                if item.key == Self.categoriesKey {
                    guard let data = item.data, RecordCategory.parse(data) != nil else { continue }
                } else {
                    if item.data == nil { received.remove(item.key) } else { received.insert(item.key) }
                    // 읽지 못하는 기록도 잃지 않게 넣되, 이 기기에 있는 것을 덮지는 않는다.
                    if let data = item.data, mine.contains(item.key), Self.decode(data, key: item.key) == nil { continue }
                }
                guard !edited.contains(item.key) else { continue }
                try database.setItem(item.key, item.data.map { try Self.cleaned($0, key: item.key) })
            }
            try finishReceiving(received.count)
        }
        if wasEmpty { try showFilledCategories() }
    }

    /// change 안에서 부른다. 이 뒤로는 서버에서 기록을 받지 않는다.
    func finishReceiving(_ count: Int) throws {
        try database.setMeta(Self.receivedKey, count)
        try database.clearEdited()
    }

    func reload() throws {
        var records: [ArchiveRecord] = []
        var wishes: [ArchiveRecord] = []
        var categories = RecordCategory.defaults
        var unreadable = 0
        var decoded: [String: (data: String, record: ArchiveRecord?)] = [:]
        books = Dictionary(uniqueKeysWithValues: try database.books().compactMap { row in
            (try? JSONDecoder().decode(Book.self, from: Data(row.data.utf8))).map { (row.id, $0) }
        })
        let items = try database.items()
        for (key, data) in items {
            if key == Self.categoriesKey {
                categories = RecordCategory.parse(data) ?? categories
                continue
            }
            let known = self.decoded[key]
            let record = if let known, known.data == data { known.record } else { Self.decode(data, key: key) }
            decoded[key] = (data, record)
            if let record = record.map({ $0.withBook(book(of: $0)) }) {
                if key.hasPrefix(Self.wishPrefix) { wishes.append(record) } else { records.append(record) }
            } else {
                unreadable += 1
            }
        }
        self.decoded = decoded
        // 파일이나 서버에서 받은 기록과 겹칠 수 있다.
        byWork = Dictionary(grouping: records, by: \.workKey).mapValues { $0.sorted(by: .recent) }
        allRecords = records
        allWishes = wishes.filter { byWork[$0.workKey] == nil }.sorted { $0.createdAt > $1.createdAt }
        allCategories = categories
        let hidden = try hiddenCategories(in: categories)
        self.records = records.filter { !hidden.contains($0.categoryId) }
        self.wishes = allWishes.filter { !hidden.contains($0.categoryId) }
        self.categories = categories.filter { !hidden.contains($0.id) }
        byId = Dictionary(self.records.map { ($0.id, $0) }) { _, last in last }
        unreadableCount = unreadable
        receivedCount = try database.meta(Self.receivedKey)
        needsCategoryChoice = try items.isEmpty && receivedCount == nil && !hasChosenCategories()
    }

    func book(of record: ArchiveRecord) -> Book? {
        record.movie?.yes24Id.flatMap { books[$0] }
    }

    /// 저장할 JSON. 예스24의 책이면 사용자가 고친 것만 넣는다.
    func encode(_ record: ArchiveRecord) throws -> String {
        // 화면에 채워 둔 정보와 방금 검색한 정보는 모두 사용자가 고친 것이 아니다.
        try Self.encodeRecord(record.withoutBook(book(of: record)).withoutBook(record.movie?.yes24Id.flatMap { found[$0] }))
    }

    static func encodeRecord(_ record: ArchiveRecord) throws -> String { try encode(record) }

    static func encode(_ value: some Encodable) throws -> String {
        String(decoding: try JSONEncoder().encode(value), as: UTF8.self)
    }

    static func decode(_ data: String, key: String) -> ArchiveRecord? {
        guard let record = try? JSONDecoder().decode(ArchiveRecord.self, from: Data(data.utf8)),
              [recordPrefix, wishPrefix].contains(where: { $0 + record.id == key }) else { return nil }
        // 책의 정보까지 저장하던 때의 기록은 제목이 있다.
        if let id = record.movie?.yes24Id, !record.title.isEmpty { return record.linked(to: id) }
        return record
    }

    /// 밖에서 받은 JSON을 저장할 모습으로 바꾼다. 읽지 못하는 내용은 그대로 둔다.
    static func cleaned(_ data: String, key: String) throws -> String {
        guard let record = decode(data, key: key), record.movie?.yes24Id != nil else { return data }
        return try encodeRecord(record)
    }
}

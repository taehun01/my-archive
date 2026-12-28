import Foundation
import Observation

/// 화면이 쓰는 기록·카테고리 창구. 고친 내용은 기기에 먼저 저장하고 onEdit으로 동기화를 부른다.
@MainActor
@Observable
public final class Archive {
    public private(set) var records: [ArchiveRecord] = []
    public private(set) var categories = RecordCategory.defaults
    /// 형식을 알 수 없어 보여 주지 못하는 기록의 수. 원본은 지우지 않고 그대로 둔다.
    public private(set) var unreadableCount = 0
    @ObservationIgnored var onEdit: () -> Void = {}
    @ObservationIgnored let database: Database
    @ObservationIgnored private var byId: [String: ArchiveRecord] = [:]
    @ObservationIgnored private var byWork: [String: [ArchiveRecord]] = [:]

    static let recordPrefix = "record:"
    static let categoriesKey = "categories"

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
        categories.first { $0.id == id } ?? .unknown(id)
    }

    /// 같은 작품의 기록을 최근 것부터 돌려준다. 자신도 들어 있다.
    public func sameWork(as record: ArchiveRecord) -> [ArchiveRecord] {
        _ = records
        return byWork[record.workKey] ?? [record]
    }

    /// id가 같은 기록이 있으면 고치고 없으면 추가한다.
    public func save(_ record: ArchiveRecord) throws {
        try edit(record.id, Self.encode(record))
    }

    public func remove(_ id: String) throws {
        try edit(id, nil)
    }

    private func edit(_ id: String, _ data: String?) throws {
        let key = Self.recordPrefix + id
        try database.transaction {
            try database.setItem(key, data)
            if let offset = try database.meta("clockOffset") {
                try database.setPending(key, Int(Date.now.timeIntervalSince1970 * 1000) + offset)
            }
        }
        try reload()
        onEdit()
    }

    /// 다른 기기에서 고친 내용을 넣는다. 읽을 수 없는 내용은 건너뛴다.
    func apply(_ items: [SyncItem]) throws -> Bool {
        var hasChange = false
        for item in items {
            if item.key == Self.categoriesKey {
                guard let data = item.data, RecordCategory.parse(data) != nil else { continue }
            } else if let data = item.data {
                guard let record = Self.decode(data), Self.recordPrefix + record.id == item.key else { continue }
            }
            try database.setItem(item.key, item.data)
            hasChange = true
        }
        return hasChange
    }

    func reload() throws {
        var records: [ArchiveRecord] = []
        var categories = RecordCategory.defaults
        var unreadable = 0
        for (key, data) in try database.items() {
            if key == Self.categoriesKey {
                categories = RecordCategory.parse(data) ?? categories
            } else if let record = Self.decode(data) {
                records.append(record)
            } else {
                unreadable += 1
            }
        }
        byId = Dictionary(records.map { ($0.id, $0) }) { _, last in last }
        byWork = Dictionary(grouping: records, by: \.workKey).mapValues { $0.sorted(by: .recent) }
        self.records = records
        self.categories = categories
        unreadableCount = unreadable
    }

    private static func encode(_ record: ArchiveRecord) throws -> String {
        String(decoding: try JSONEncoder().encode(record), as: UTF8.self)
    }

    private static func decode(_ data: String) -> ArchiveRecord? {
        try? JSONDecoder().decode(ArchiveRecord.self, from: Data(data.utf8))
    }
}

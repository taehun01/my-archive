import Foundation

/// 내보낸 기록 파일. 읽지 못한 기록도 잃지 않게 저장된 JSON을 그대로 담는다. 직접 올린 사진도 기록 안에 들어 있다.
struct Backup: Codable {
    struct Item: Codable {
        let key: String
        let data: String
    }

    static let appName = "my-archive"
    /// 형식을 바꾸면 올린다. 앱은 자기보다 높은 번호의 파일을 읽지 않는다.
    /// 2: 보고 싶은 작품이 들어간다.
    /// 3: 예스24의 책은 상품번호와 고친 것만 들어가고 제목이 없다.
    /// 4: 공연예술통합전산망의 공연이 들어간다.
    static let currentVersion = 4

    let app: String
    let version: Int
    let exportedAt: String
    /// 서버의 기록을 이미 받은 기기에서 만든 파일이면 그 수. 불러온 기기가 서버의 옛 기록을 다시 받지 않게 한다.
    let receivedCount: Int?
    let items: [Item]
}

public enum BackupError: Error {
    /// 이 앱에서 내보낸 파일이 아니다.
    case notBackup
    /// 더 새로운 앱에서 내보냈다.
    case newerVersion
}

/// 불러오기 전에 보여 줄, 파일과 이 기기의 차이.
public struct RestorePlan: Sendable {
    /// 파일에 든 기록의 수.
    public let totalCount: Int
    /// 이 기기에 없는 기록의 수.
    public let newCount: Int
    /// 이 기기에도 있지만 내용이 다른 기록의 수.
    public let changedCount: Int
    /// 이 기기에서 담거나 기록하지 않은, 보고 싶은 작품의 수. 기록과 따로 센다.
    public let newWishCount: Int
    let newItems: [String: String]
    let changedItems: [String: String]
    /// 저장한 순서를 지키는 데 쓴다.
    let keys: [String]
    let categories: String?
    let receivedCount: Int?
}

extension Archive {
    /// 모든 기록과 보고 싶은 작품, 카테고리를 담은 파일의 내용.
    public func makeBackup(now: Date = .now) throws -> Data {
        let items = try database.items().map { Backup.Item(key: $0.key, data: $0.data) }
        return try JSONEncoder().encode(Backup(app: Backup.appName, version: Backup.currentVersion, exportedAt: now.formatted(.iso8601),
                                               receivedCount: receivedCount, items: items))
    }

    /// 파일을 읽어 이 기기와 견준다. 아직 저장하지는 않는다. 읽을 수 없으면 BackupError를 던진다.
    public func planRestore(from file: Data) throws -> RestorePlan {
        struct Header: Decodable { let app: String; let version: Int }
        guard let header = try? JSONDecoder().decode(Header.self, from: file), header.app == Backup.appName else { throw BackupError.notBackup }
        guard header.version <= Backup.currentVersion else { throw BackupError.newerVersion }
        guard let backup = try? JSONDecoder().decode(Backup.self, from: file) else { throw BackupError.notBackup }

        let mine = Dictionary(uniqueKeysWithValues: try database.items().map { ($0.key, $0.data) })
        var new: [String: String] = [:]
        var changed: [String: String] = [:]
        let items = backup.items.filter { $0.key.hasPrefix(Self.recordPrefix) }
        for item in items {
            guard let current = mine[item.key] else {
                new[item.key] = try Self.cleaned(item.data, key: item.key)
                continue
            }
            // JSON은 같은 내용이라도 항목의 순서가 다를 수 있어 풀어서 견준다. 읽지 못하는 내용으로는 덮지 않는다.
            guard current != item.data, let filed = Self.decode(item.data, key: item.key) else { continue }
            // 내보낸 뒤에 앱이 채운 작품 정보만 다르면 같은 기록으로 본다.
            let known = Self.decode(current, key: item.key).map(stored)
            // 예스24의 책으로 바꾸기 전에 내보낸 파일이면, 바꾼 뒤의 모습으로 견준다.
            let yes24Id = known?.movie?.yes24Id
            let isOldBook = filed.unlinkedISBN != nil && filed.unlinkedISBN == known?.movie?.externalId
            let record = if let yes24Id, isOldBook { filed.linked(to: yes24Id) } else { stored(filed) }
            let isSameWork = yes24Id == nil && known?.movie?.detailPath == record.movie?.detailPath
            if (isSameWork ? record.filled(from: known?.movieMetadata, posterUrl: known?.movie?.posterUrl) : record) != known {
                changed[item.key] = try Self.encodeRecord(record)
            }
        }
        let wishes = backup.items.filter { item in
            guard item.key.hasPrefix(Self.wishPrefix), mine[item.key] == nil, let wish = Self.decode(item.data, key: item.key) else { return false }
            return self.wish(like: wish) == nil && !allRecords.contains { $0.workKey == wish.workKey }
        }
        let newCount = new.count
        for item in wishes { new[item.key] = try Self.cleaned(item.data, key: item.key) }
        return RestorePlan(totalCount: items.count, newCount: newCount, changedCount: changed.count, newWishCount: wishes.count, newItems: new, changedItems: changed,
                           keys: (items + wishes).map(\.key), categories: backup.items.first { $0.key == Self.categoriesKey }?.data,
                           receivedCount: backup.receivedCount)
    }

    /// 저장할 모습으로 바꾼다.
    private func stored(_ record: ArchiveRecord) -> ArchiveRecord { record.withoutBook(book(of: record)) }

    /// 이 기기에 없는 기록을 넣고, isOverwriting이면 내용이 다른 기록도 파일의 것으로 바꾼다. 파일에 없는 기록은 그대로 둔다.
    public func restore(_ plan: RestorePlan, isOverwriting: Bool) throws {
        let wasEmpty = isEmpty
        try change {
            for key in plan.keys {
                if let data = plan.newItems[key] ?? (isOverwriting ? plan.changedItems[key] : nil) {
                    try put(key, data)
                }
            }
            if let categories = plan.categories.flatMap(RecordCategory.parse) {
                try addCategories(categories)
            }
            if receivedCount == nil, let count = plan.receivedCount {
                try finishReceiving(count)
            }
        }
        if wasEmpty { try showFilledCategories() }
    }
}

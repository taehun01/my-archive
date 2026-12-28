import Foundation
import Observation

/// 서버와 주고받는 형식. 웹의 types/sync.ts와 같아야 한다.
struct SyncItem: Codable, Equatable {
    /// 'record:<기록 id>' 또는 'categories'
    let key: String
    /// 저장하는 JSON. 지운 기록은 null.
    let data: String?
    let updatedAt: Int

    init(key: String, data: String?, updatedAt: Int) {
        self.key = key
        self.data = data
        self.updatedAt = updatedAt
    }

    /// 서버는 null을 빠뜨린 요청을 받지 않는다.
    func encode(to encoder: any Encoder) throws {
        var box = encoder.container(keyedBy: CodingKeys.self)
        try box.encode(key, forKey: .key)
        try box.encode(data, forKey: .data)
        try box.encode(updatedAt, forKey: .updatedAt)
    }
}

struct SyncRequest: Encodable {
    /// 이 기기가 마지막으로 받은 번호.
    let since: Int
    let changes: [SyncItem]
}

struct SyncResponse: Decodable {
    let seq: Int
    let items: [SyncItem]
    /// 아직 받을 것이 남아 있다.
    let more: Bool
    /// 서버 시각. 기기 시계가 틀려도 고친 순서를 맞추는 데 쓴다.
    let now: Int
}

/// 기기에 먼저 저장하고, 고친 항목만 올린 뒤 다른 기기의 변경을 받는다. 같은 항목을 양쪽에서 고치면 나중에 고친 쪽이 남는다.
@MainActor
@Observable
public final class Sync {
    /// off: 연결 전, locked: 열쇠를 다시 넣어야 함
    public enum Status: Sendable {
        case off, locked, syncing, done, failed
    }

    /// 기록 형식의 번호. 형식을 늘리면 올린다. 번호가 다르면 서버의 기록을 처음부터 다시 받는다.
    private static let format = 2
    /// 한 번에 올리는 개수와 글자 수.
    private static let maxChanges = 40
    private static let maxChangesLength = 1_000_000

    public private(set) var status: Status
    public private(set) var pendingCount = 0
    @ObservationIgnored private let archive: Archive
    @ObservationIgnored private let server: Server
    @ObservationIgnored private var isRunning = false
    @ObservationIgnored private var isAgain = false
    private var database: Database { archive.database }

    public init(archive: Archive, server: Server) {
        self.archive = archive
        self.server = server
        // clockOffset이 있으면 연결한 기기다.
        status = (try? archive.database.meta("clockOffset")) == nil ? .off : .done
        countPending()
        archive.onEdit = { [weak self] in
            self?.countPending()
            Task { await self?.run() }
        }
    }

    public var isConnected: Bool { status != .off && status != .locked }

    /// 연결하지 못하면 표시할 오류 문구를 돌려준다.
    public func connect(key: String) async -> String? {
        do {
            try await server.connect(key: key)
        } catch ServerError.locked {
            return "열쇠가 맞지 않아요. 다시 확인해 주세요."
        } catch ServerError.status {
            return "서버가 아직 준비되지 않았어요."
        } catch {
            return "서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요."
        }
        do {
            if try database.meta("clockOffset") == nil {
                try database.transaction {
                    // 서버에 같은 항목이 있으면 서버 것이 남도록 가장 이른 시각을 붙인다.
                    for record in archive.records {
                        try database.setPending(Archive.recordPrefix + record.id, 1)
                    }
                    try database.setMeta("clockOffset", 0)
                }
            }
        } catch {
            return "저장 공간이 부족해 연결하지 못했어요."
        }
        await run()
        return nil
    }

    /// 앱을 열 때, 다시 돌아올 때, 인터넷이 이어질 때, 기록을 고칠 때 부른다.
    public func run() async {
        guard (try? database.meta("clockOffset")) != nil else { return }
        guard !isRunning else {
            isAgain = true
            return
        }
        isRunning = true
        status = .syncing
        var next = Status.done
        do {
            repeat {
                isAgain = false
            } while try await exchange() || isAgain
        } catch ServerError.locked {
            next = .locked
        } catch {
            next = .failed
        }
        isRunning = false
        status = next
        countPending()
    }

    /// 한 번 주고받는다. 더 주고받을 것이 있으면 true.
    private func exchange() async throws -> Bool {
        let since = try database.meta("format") == Self.format ? database.meta("seq") ?? 0 : 0
        let changes = try collect()
        let response = try await server.sync(SyncRequest(since: since, changes: changes))
        let hasChange = try database.transaction {
            for change in changes {
                try database.clearPending(change.key, change.updatedAt)
            }
            // 보내는 동안 다시 고친 항목은 받은 내용으로 덮지 않고 다음에 올린다.
            let edited = Set(try database.pending().map(\.key))
            let hasChange = try archive.apply(response.items.filter { !edited.contains($0.key) })
            try database.setMeta("seq", response.seq)
            try database.setMeta("format", Self.format)
            try database.setMeta("clockOffset", response.now - Int(Date.now.timeIntervalSince1970 * 1000))
            return hasChange
        }
        if hasChange {
            try archive.reload()
        }
        return try response.more || !database.pending().isEmpty
    }

    private func collect() throws -> [SyncItem] {
        let data = Dictionary(uniqueKeysWithValues: try database.items().map { ($0.key, $0.data) })
        var changes: [SyncItem] = []
        var length = 0
        for (key, updatedAt) in try database.pending() {
            length += data[key]?.utf16.count ?? 0
            if !changes.isEmpty, changes.count >= Self.maxChanges || length > Self.maxChangesLength {
                break
            }
            changes.append(SyncItem(key: key, data: data[key], updatedAt: updatedAt))
        }
        return changes
    }

    private func countPending() {
        pendingCount = (try? database.pending().count) ?? 0
    }
}

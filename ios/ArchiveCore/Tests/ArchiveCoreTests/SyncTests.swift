import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import ArchiveCore

@MainActor
private final class MemoryTokens: TokenStore {
    var token: String?
}

/// server/sync.ts처럼 늦게 고친 쪽을 남기는 서버.
@MainActor
private final class FakeServer {
    var items: [String: (data: String?, updatedAt: Int, seq: Int)] = [:]
    var seq = 0
    var key = "key"
    var isOffline = false
    var requestCount = 0
    /// 서버가 받은 뒤, 기기가 답을 받기 전에 일어나는 일.
    var beforeReply: () throws -> Void = {}

    func put(_ key: String, _ data: String?, at updatedAt: Int) {
        seq += 1
        let old = items[key]
        items[key] = updatedAt >= old?.updatedAt ?? 0 ? (data, updatedAt, seq) : (old!.data, old!.updatedAt, seq)
    }

    func put(_ record: ArchiveRecord, at updatedAt: Int) throws {
        put("record:" + record.id, String(decoding: try JSONEncoder().encode(record), as: UTF8.self), at: updatedAt)
    }

    func title(_ id: String) -> String? {
        items["record:" + id]?.data.flatMap { try? JSONDecoder().decode(ArchiveRecord.self, from: Data($0.utf8)) }?.title
    }

    func reply(_ request: URLRequest) throws -> (Data, URLResponse) {
        guard !isOffline else { throw URLError(.notConnectedToInternet) }
        let body = try JSONSerialization.jsonObject(with: request.httpBody ?? Data()) as! [String: Any]
        func respond(_ status: Int, _ body: Any = [String: Any](), _ headers: [String: String] = [:]) throws -> (Data, URLResponse) {
            (try JSONSerialization.data(withJSONObject: body), HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: headers)!)
        }
        if request.url!.path == "/api/session" {
            return body["key"] as? String == key
                ? try respond(200, [:], ["Set-Cookie": "my-archive-access=abc123; Path=/api; HttpOnly; SameSite=Strict"]) : try respond(401)
        }
        guard request.value(forHTTPHeaderField: "Cookie") == "my-archive-access=abc123", key == "key" else { return try respond(401) }
        requestCount += 1
        for change in body["changes"] as! [[String: Any]] {
            #expect(change.keys.contains("data"))
            put(change["key"] as! String, change["data"] as? String, at: change["updatedAt"] as! Int)
        }
        let since = body["since"] as! Int
        let page = items.filter { $0.value.seq > since }.sorted { $0.value.seq < $1.value.seq }.prefix(2)
        let last = page.last?.value.seq ?? seq
        let reply = try respond(200, [
            "seq": last, "more": last < seq, "now": Int(Date.now.timeIntervalSince1970 * 1000),
            "items": page.map { ["key": $0.key, "data": $0.value.data ?? NSNull(), "updatedAt": $0.value.updatedAt] as [String: Any] },
        ])
        try beforeReply()
        return reply
    }
}

@MainActor
@Suite struct SyncTests {
    private let fake = FakeServer()

    private func makeDevice() throws -> (Archive, Sync) {
        let archive = try Archive(path: ":memory:")
        let server = Server(baseURL: URL(string: "https://example.com")!, tokens: MemoryTokens()) { [fake] in try await fake.reply($0) }
        return (archive, Sync(archive: archive, server: server))
    }

    @Test func 두_기기가_같은_기록을_본다() async throws {
        let (phone, phoneSync) = try makeDevice()
        for id in ["a", "b", "c", "d", "e"] {
            try phone.save(record(id, title: id))
        }
        #expect(await phoneSync.connect(key: "wrong") != nil)
        #expect(phoneSync.status == .off)
        #expect(await phoneSync.connect(key: "key") == nil)
        #expect(phoneSync.status == .done && phoneSync.pendingCount == 0 && fake.items.count == 5)

        let (mac, macSync) = try makeDevice()
        #expect(await macSync.connect(key: "key") == nil)
        #expect(mac.records.map(\.id).sorted() == ["a", "b", "c", "d", "e"])

        try mac.save(record("a", title: "고침"))
        try mac.remove("b")
        await macSync.run()
        await phoneSync.run()
        #expect(phone.find("a")?.title == "고침" && phone.find("b") == nil && phone.records.count == 4)
    }

    @Test func 처음_연결할_때는_서버의_기록이_남는다() async throws {
        try fake.put(record("a", title: "서버"), at: 1000)
        let (archive, sync) = try makeDevice()
        try archive.save(record("a", title: "기기"))
        #expect(await sync.connect(key: "key") == nil)
        #expect(archive.find("a")?.title == "서버" && fake.title("a") == "서버")
    }

    @Test func 보내는_동안_고친_내용을_잃지_않는다() async throws {
        let (archive, sync) = try makeDevice()
        #expect(await sync.connect(key: "key") == nil)
        try archive.save(record("a", title: "처음"))
        fake.beforeReply = { [fake] in
            fake.beforeReply = {}
            try archive.save(record("a", title: "다시"))
        }
        await sync.run()
        while sync.status == .syncing { await Task.yield() }
        #expect(archive.find("a")?.title == "다시" && fake.title("a") == "다시" && sync.pendingCount == 0)
    }

    @Test func 오프라인에서_고친_내용은_나중에_올린다() async throws {
        let (archive, sync) = try makeDevice()
        #expect(await sync.connect(key: "key") == nil)
        fake.isOffline = true
        try archive.save(record("a"))
        await sync.run()
        #expect(sync.status == .failed && sync.pendingCount == 1 && archive.records.count == 1)
        fake.isOffline = false
        await sync.run()
        #expect(sync.status == .done && fake.title("a") == "작품")
    }

    @Test func 열쇠가_바뀌면_다시_묻고_밀린_변경을_지킨다() async throws {
        let (archive, sync) = try makeDevice()
        #expect(await sync.connect(key: "key") == nil)
        fake.key = "new"
        try archive.save(record("a"))
        await sync.run()
        #expect(sync.status == .locked && sync.pendingCount == 1)
        fake.key = "key"
        #expect(await sync.connect(key: "key") == nil)
        #expect(fake.title("a") == "작품")
    }

    @Test func 읽을_수_없는_내용은_건너뛴다() async throws {
        fake.put("record:x", #"{"id":"x"}"#, at: 1)
        fake.put("categories", #"[{"id":"movie"}]"#, at: 1)
        try fake.put(record("a"), at: 1)
        let (archive, sync) = try makeDevice()
        #expect(await sync.connect(key: "key") == nil)
        #expect(archive.records.map(\.id) == ["a"] && archive.categories == RecordCategory.defaults && sync.status == .done)
    }

    @Test func 파일에_남는다() throws {
        let path = NSTemporaryDirectory() + UUID().uuidString + ".sqlite"
        try Archive(path: path).save(record("a"))
        #expect(try Archive(path: path).records.map(\.id) == ["a"])
    }
}

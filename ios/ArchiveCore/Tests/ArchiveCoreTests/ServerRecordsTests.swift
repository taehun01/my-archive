import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import ArchiveCore

@MainActor
final class MemoryTokens: TokenStore {
    var token: String?
}

/// server/sync.ts처럼 번호 순서로 두 개씩 끊어 돌려주는 서버.
@MainActor
private final class FakeServer {
    var items: [(key: String, data: String?)] = []
    var key = "key"
    var isOffline = false
    /// 기록을 보내라는 요청의 수. 바꿀 내용이 든 요청은 받지 않는다.
    var requestCount = 0
    /// 기기가 답을 받기 전에 일어나는 일.
    var beforeReply: () throws -> Void = {}

    func put(_ record: ArchiveRecord) throws {
        items.append(("record:" + record.id, String(decoding: try JSONEncoder().encode(record), as: UTF8.self)))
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
        guard (body["changes"] as! [Any]).isEmpty else { return try respond(400) }
        requestCount += 1
        let since = body["since"] as! Int
        let page = items.enumerated().dropFirst(since).prefix(2)
        let last = since + page.count
        let reply = try respond(200, [
            "seq": last, "more": last < items.count, "now": 1,
            "items": page.map { ["key": $0.element.key, "data": $0.element.data ?? NSNull(), "updatedAt": 1] as [String: Any] },
        ])
        try beforeReply()
        return reply
    }
}

@MainActor
@Suite struct ServerRecordsTests {
    private let fake = FakeServer()

    private func makePhone(tokens: MemoryTokens = MemoryTokens(), path: String = ":memory:") throws -> (Archive, Server, ServerRecords) {
        let archive = try Archive(path: path)
        let server = Server(baseURL: URL(string: "https://example.com")!, tokens: tokens) { [fake] in try await fake.reply($0) }
        return (archive, server, ServerRecords(archive: archive, server: server))
    }

    @Test func 연결하면_서버의_기록을_한_번만_모두_받는다() async throws {
        for id in ["a", "b", "c", "d", "e"] { try fake.put(record(id)) }
        fake.items.append(("record:b", nil))
        let (archive, server, records) = try makePhone()
        try archive.save(record("mine"))
        #expect(await records.connect(key: "wrong") != nil)
        #expect(!server.isConnected && records.receivedCount == nil)
        #expect(await records.connect(key: "key") == nil)
        #expect(server.isConnected && records.status == .idle && records.receivedCount == 4)
        #expect(archive.records.map(\.id).sorted() == ["a", "c", "d", "e", "mine"])

        let count = fake.requestCount
        try fake.put(record("later"))
        try archive.remove("a")
        await records.resume()
        #expect(await records.connect(key: "key") == nil)
        #expect(fake.requestCount == count && archive.find("later") == nil && archive.find("a") == nil)
    }

    @Test func 연결한_적이_없으면_스스로_받지_않는다() async throws {
        let tokens = MemoryTokens()
        tokens.token = "abc123"
        try fake.put(record("a"))
        let (archive, server, records) = try makePhone(tokens: tokens)
        await records.resume()
        #expect(server.isConnected && fake.requestCount == 0 && archive.records.isEmpty)
        await records.receive()
        #expect(archive.records.map(\.id) == ["a"])
    }

    @Test func 예전에_연결한_기기는_남은_기록을_마저_받는다() async throws {
        let tokens = MemoryTokens()
        tokens.token = "abc123"
        for id in ["a", "b", "c"] { try fake.put(record(id, title: "서버")) }
        let (archive, _, records) = try makePhone(tokens: tokens)
        try archive.database.setMeta("clockOffset", 0)
        try archive.save(record("a", title: "기기"))
        try archive.save(record("b"))
        try archive.remove("b")
        await records.resume()
        #expect(archive.find("a")?.title == "기기" && archive.find("b") == nil && archive.find("c")?.title == "서버")
        #expect(records.receivedCount == 3)
    }

    @Test func 받는_동안_고친_내용을_잃지_않는다() async throws {
        for id in ["a", "b", "c"] { try fake.put(record(id, title: "서버")) }
        let (archive, _, records) = try makePhone()
        fake.beforeReply = { [fake] in
            fake.beforeReply = {}
            try archive.save(record("a", title: "기기"))
        }
        #expect(await records.connect(key: "key") == nil)
        #expect(archive.find("a")?.title == "기기" && archive.records.count == 3)
    }

    @Test func 받다가_끊기면_하나도_넣지_않고_나중에_다시_받는다() async throws {
        for id in ["a", "b", "c"] { try fake.put(record(id)) }
        let (archive, _, records) = try makePhone()
        fake.beforeReply = { [fake] in fake.isOffline = true }
        #expect(await records.connect(key: "key") == nil)
        #expect(records.status == .failed && records.receivedCount == nil && archive.records.isEmpty)
        fake.beforeReply = {}
        fake.isOffline = false
        await records.resume()
        #expect(records.status == .idle && records.receivedCount == 3 && archive.records.count == 3)
    }

    @Test func 열쇠가_바뀌면_다시_연결해_이어서_받는다() async throws {
        let tokens = MemoryTokens()
        tokens.token = "old"
        try fake.put(record("a"))
        let (archive, server, records) = try makePhone(tokens: tokens)
        await records.receive()
        #expect(!server.isConnected && records.status == .failed)
        #expect(await records.connect(key: "key") == nil)
        #expect(server.isConnected && archive.records.count == 1)
    }

    @Test func 읽지_못하는_기록도_버리지_않고_센다() async throws {
        fake.items = [("record:x", #"{"id":"x"}"#), ("record:y", #"{"id":"y"}"#), ("categories", #"[{"id":"movie"}]"#)]
        try fake.put(record("a"))
        let (archive, _, records) = try makePhone()
        try archive.database.setItem("record:y", String(decoding: JSONEncoder().encode(record("y")), as: UTF8.self))
        #expect(await records.connect(key: "key") == nil)
        #expect(archive.records.map(\.id).sorted() == ["a", "y"] && archive.unreadableCount == 1 && archive.categories == RecordCategory.defaults)
        #expect(records.receivedCount == 3)
    }

    @Test func 파일에_남는다() async throws {
        let path = NSTemporaryDirectory() + UUID().uuidString + ".sqlite"
        try fake.put(record("a"))
        let (archive, _, records) = try makePhone(path: path)
        try archive.save(record("b"))
        #expect(await records.connect(key: "key") == nil)
        let reopened = try Archive(path: path)
        #expect(reopened.records.map(\.id).sorted() == ["a", "b"] && reopened.receivedCount == 1)
    }
}

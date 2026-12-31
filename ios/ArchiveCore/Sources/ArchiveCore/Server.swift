import Foundation
import Observation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// 서버가 준 연결 증표를 두는 곳. 앱은 키체인을 쓴다.
@MainActor
public protocol TokenStore: AnyObject {
    var token: String? { get set }
}

public enum ServerError: Error {
    /// 연결하지 않았거나 열쇠가 바뀌었다.
    case locked
    case status(Int)
}

/// 작품을 찾고, 웹 앱과 함께 쓰던 기록을 받아 오는 서버. 서버는 쿠키로 기기를 확인하므로 받은 쿠키를 보관했다가 직접 붙인다.
@MainActor
@Observable
public final class Server {
    /// 요청을 보내는 함수. 시험할 때 바꿔 넣는다.
    public typealias Transport = @Sendable (URLRequest) async throws -> (Data, URLResponse)

    /// 증표가 있고, 서버가 그 증표를 거절한 적이 없다.
    public private(set) var isConnected: Bool
    private static let cookieName = "my-archive-access"
    private static let sessionPath = "/api/session"
    @ObservationIgnored private let baseURL: URL
    @ObservationIgnored private let tokens: any TokenStore
    @ObservationIgnored private let transport: Transport
    @ObservationIgnored private var details: [String: Work] = [:]

    public init(baseURL: URL, tokens: any TokenStore, transport: Transport? = nil) {
        self.baseURL = baseURL
        self.tokens = tokens
        isConnected = tokens.token != nil
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpShouldSetCookies = false
        configuration.httpCookieAcceptPolicy = .never
        configuration.timeoutIntervalForRequest = 30
        let session = URLSession(configuration: configuration)
        self.transport = transport ?? { try await session.data(for: $0) }
    }

    /// 열쇠가 맞지 않으면 ServerError.locked를 던진다.
    func connect(key: String) async throws {
        let (_, response) = try await send(Self.sessionPath, body: ["key": key])
        guard let header = response.value(forHTTPHeaderField: "Set-Cookie"),
              let match = header.firstMatch(of: /my-archive-access=([0-9a-f]+)/) else {
            throw ServerError.status(response.statusCode)
        }
        tokens.token = String(match.1)
        isConnected = true
    }

    /// 서버에 저장된 기록을 seq 뒤부터 한 쪽 받는다. 바꿀 내용(changes)을 비워 보내므로 서버의 기록은 그대로다.
    func records(after seq: Int) async throws -> ServerPage {
        struct Request: Encodable { let since: Int; let changes: [String] }
        let (data, _) = try await send("/api/sync", body: Request(since: seq, changes: []))
        return try JSONDecoder().decode(ServerPage.self, from: data)
    }

    /// 검색할 수 없는 카테고리면 비어 있다. 공연은 date의 앞뒤에서, 없으면 오늘 뒤에 하는 것에서 찾는다.
    public func search(_ query: String, in category: RecordCategory, date: String? = nil) async throws -> [Work] {
        guard let catalog = category.catalog else { return [] }
        struct Results: Decodable { let results: [Work] }
        let (data, _) = try await send("/api/\(catalog)/search", query: ["q": String(query.prefix(120)), "date": category.isSearchedByDate ? date : nil])
        return try JSONDecoder().decode(Results.self, from: data).results
    }

    /// 한 번 불러온 정보는 앱을 닫을 때까지 다시 쓴다.
    public func details(of reference: WorkReference) async throws -> Work? {
        guard let path = reference.detailPath else { return nil }
        if let known = details[path] { return known }
        let (data, _) = try await send(path)
        let work = try JSONDecoder().decode(Work.self, from: data)
        details[path] = work
        return work
    }

    /// 예스24의 상품번호로 책을 찾는다. 없으면 ServerError.status(404)를 던진다.
    func book(id: String) async throws -> Work { try await book(at: "/api/books/\(id)") }

    func book(isbn: String) async throws -> Work { try await book(at: "/api/books/isbn/\(isbn)") }

    private func book(at path: String) async throws -> Work {
        let (data, _) = try await send(path)
        return try JSONDecoder().decode(Work.self, from: data)
    }

    private func send(_ path: String, query: [String: String?] = [:], body: (any Encodable)? = nil) async throws -> (Data, HTTPURLResponse) {
        var url = baseURL.appending(path: path)
        let items = query.compactMap { name, value in value.map { URLQueryItem(name: name, value: $0) } }
        if !items.isEmpty {
            url.append(queryItems: items)
        }
        var request = URLRequest(url: url)
        let token = tokens.token
        if let token {
            request.setValue("\(Self.cookieName)=\(token)", forHTTPHeaderField: "Cookie")
        }
        if let body {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(body)
        }
        let (data, response) = try await transport(request)
        guard let response = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        switch response.statusCode {
        case 200: return (data, response)
        case 401:
            // 보내는 동안 다시 연결했으면 새 증표는 그대로 믿는다.
            if token == tokens.token, path != Self.sessionPath { isConnected = false }
            throw ServerError.locked
        default: throw ServerError.status(response.statusCode)
        }
    }
}

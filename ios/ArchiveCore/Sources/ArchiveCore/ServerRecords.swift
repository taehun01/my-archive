import Foundation
import Observation

/// 서버의 items 표에 있는 항목 하나. 웹의 types/sync.ts와 같아야 한다.
struct ServerItem: Decodable {
    /// 'record:<기록 id>' 또는 'categories'
    let key: String
    /// 저장된 JSON. 지운 기록은 null.
    let data: String?
}

struct ServerPage: Decodable {
    /// 이 쪽의 마지막 번호. 다음 쪽은 이 번호 뒤부터 받는다.
    let seq: Int
    let items: [ServerItem]
    /// 아직 받을 것이 남아 있다.
    let more: Bool
}

/// 웹 앱과 함께 쓰던 기록을 서버에서 한 번 모두 받는다. 서버의 기록은 고치지 않고, 다 받은 뒤에는 다시 받지 않는다.
@MainActor
@Observable
public final class ServerRecords {
    public enum Status: Sendable {
        case idle, receiving, failed
    }

    public private(set) var status = Status.idle
    @ObservationIgnored private let archive: Archive
    @ObservationIgnored private let server: Server

    public init(archive: Archive, server: Server) {
        self.archive = archive
        self.server = server
    }

    /// 서버에서 받은 기록의 수. 아직 다 받지 않았으면 nil.
    public var receivedCount: Int? { archive.receivedCount }

    /// 서버에 연결하고, 받은 적이 없으면 기록을 받는다. 연결하지 못하면 표시할 오류 문구를 돌려준다.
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
        await receive()
        return nil
    }

    /// 받다가 끊기면 다음에 resume()이 이어서 받는다.
    public func receive() async {
        guard receivedCount == nil else { return }
        do {
            try archive.database.setMeta("isReceiving", 1)
        } catch {
            status = .failed
            return
        }
        await resume()
    }

    /// 받기로 한 기록을 아직 다 받지 못했으면 받는다. 앱을 열 때, 다시 돌아올 때, 인터넷이 이어질 때 부른다.
    public func resume() async {
        guard receivedCount == nil, status != .receiving, isRequested else { return }
        status = .receiving
        do {
            var items: [ServerItem] = []
            var page: ServerPage
            var seq = 0
            repeat {
                page = try await server.records(after: seq)
                guard !page.more || page.seq > seq else { throw URLError(.badServerResponse) }
                items += page.items
                seq = page.seq
            } while page.more
            try archive.receive(items)
            status = .idle
        } catch {
            status = .failed
        }
    }

    /// clockOffset은 서버와 기록을 맞추던 예전 버전에서 연결한 기기에 있다.
    private var isRequested: Bool {
        ["isReceiving", "clockOffset"].contains { (try? archive.database.meta($0)) != nil }
    }
}

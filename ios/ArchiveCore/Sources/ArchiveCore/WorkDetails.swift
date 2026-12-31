import Foundation

/// 작품 정보(장르, 감독 등)나 포스터 주소가 빠진 기록을 찾아 미리 받아 둔다. 상세 화면이 기다리지 않고, 오프라인에서도 보인다.
@MainActor
public final class WorkDetails {
    /// 저장할 때마다 기록을 모두 다시 읽으므로 모아서 저장한다.
    private static let batchSize = 20

    private let archive: Archive
    private let server: Server
    private var isRunning = false
    /// 이미 물어본 작품. 앱을 닫을 때까지 다시 묻지 않는다.
    private var tried: Set<String> = []

    public init(archive: Archive, server: Server) {
        self.archive = archive
        self.server = server
    }

    /// 앱을 열 때, 다시 돌아올 때, 인터넷이 이어질 때 부른다. 끊기면 받은 데까지 저장하고 다음에 이어서 받는다.
    public func fillMissing() async {
        guard !isRunning, server.isConnected else { return }
        isRunning = true
        defer { isRunning = false }
        var works: [Work] = []
        for record in archive.allRecords + archive.allWishes where record.hasMissingDetails || record.isPosterUnknown {
            guard let movie = record.movie, let path = movie.detailPath, !tried.contains(path) else { continue }
            do {
                guard let work = try await server.details(of: movie) else { continue }
                works.append(work)
            } catch ServerError.status(let code) where code != 429 && code != 503 {
                // 없어진 작품은 건너뛴다. 뒤의 작품까지 막히지 않게 한다.
            } catch is DecodingError {
                // 답이 잘못된 작품도 건너뛴다.
            } catch {
                break
            }
            tried.insert(path)
            if works.count == Self.batchSize {
                guard (try? archive.fill(from: works)) != nil else { return }
                works = []
            }
        }
        try? archive.fill(from: works)
    }
}

extension Archive {
    /// 받은 작품과 연결된 기록과 보고 싶은 작품에서 빠진 정보만 채운다. 사용자가 적은 내용은 바꾸지 않는다.
    public func fill(from works: [Work]) throws {
        let found = Dictionary(works.compactMap { work in work.reference.detailPath.map { ($0, work) } }) { _, last in last }
        let filled = [(Self.recordPrefix, allRecords), (Self.wishPrefix, allWishes)].flatMap { prefix, records in
            records.compactMap { record -> (key: String, record: ArchiveRecord)? in
                guard let work = record.movie?.detailPath.flatMap({ found[$0] }) else { return nil }
                let filled = record.filled(from: work.metadata, posterUrl: work.reference.posterUrl)
                return filled == record ? nil : (prefix + record.id, filled)
            }
        }
        guard !filled.isEmpty else { return }
        // 사용자가 고친 것이 아니므로 고친 항목으로 적지 않는다.
        try change {
            for (key, record) in filled {
                try database.setItem(key, encode(record))
            }
        }
    }
}

extension ArchiveRecord {
    /// 포스터 주소를 아직 모른다.
    var isPosterUnknown: Bool { poster.isMissing && movie?.hasDetails == true }

    /// 저장하지 않은 작품 정보와 포스터 주소만 채운다.
    func filled(from metadata: WorkMetadata?, posterUrl: Stored<String>?) -> ArchiveRecord {
        guard let movie else { return self }
        var result = self
        if let metadata {
            let fields = MetadataField.fields(for: movie.mediaType)
            result.movieMetadata = (movieMetadata ?? WorkMetadata()).filled(from: metadata.limited(to: fields))
        }
        if poster.isMissing, let url = posterUrl?.value {
            result.movie?.posterUrl = .value(url)
        }
        return result
    }
}

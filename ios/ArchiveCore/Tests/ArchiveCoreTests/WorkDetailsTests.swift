import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import ArchiveCore

/// 작품 번호가 9면 없는 작품으로, 8이면 읽을 수 없게 답한다.
@MainActor
private final class FakeCatalog {
    var isOffline = false
    var paths: [String] = []

    func reply(_ request: URLRequest) throws -> (Data, URLResponse) {
        guard !isOffline else { throw URLError(.notConnectedToInternet) }
        paths.append(request.url!.path)
        let id = Int(request.url!.lastPathComponent)!
        let body = id == 8 ? "{}" : #"{"mediaType":"movie","tmdbId":\#(id),"title":"T","posterUrl":"https://a.com/\#(id).jpg","genres":["드라마"],"runtime":null,"overview":"줄거리","directors":["감독"],"cast":[]}"#
        return (Data(body.utf8), HTTPURLResponse(url: request.url!, statusCode: id == 9 ? 404 : 200, httpVersion: nil, headerFields: nil)!)
    }
}

@MainActor
@Suite struct WorkDetailsTests {
    private let fake = FakeCatalog()

    private func makeDetails(_ records: [ArchiveRecord], isConnected: Bool = true) throws -> (Archive, WorkDetails) {
        let archive = try Archive(path: ":memory:")
        for record in records { try archive.save(record) }
        let tokens = MemoryTokens()
        tokens.token = isConnected ? "abc" : nil
        let server = Server(baseURL: URL(string: "https://example.com")!, tokens: tokens) { [fake] in try await fake.reply($0) }
        return (archive, WorkDetails(archive: archive, server: server))
    }

    private func movie(_ id: Int) -> WorkReference { WorkReference(mediaType: .movie, tmdbId: id) }

    @Test func 빠진_정보만_채워_저장한다() async throws {
        var edited = record("a", movie: movie(1))
        edited.movieMetadata = WorkMetadata()
        edited.movieMetadata?.directors = ["직접 적음"]
        edited.posterUrl = .null
        let (archive, details) = try makeDetails([record("gone", movie: movie(9)), edited, record("b", movie: movie(1)), record("c")])
        await details.fillMissing()
        let (a, b) = (try #require(archive.find("a")), try #require(archive.find("b")))
        #expect(a.movieMetadata?.directors == ["직접 적음"] && a.movieMetadata?.genres == ["드라마"] && a.poster == .null)
        #expect(b.movieMetadata?.directors == ["감독"] && b.poster == .value("https://a.com/1.jpg"))
        #expect(!a.hasMissingDetails && !b.hasMissingDetails && archive.find("c") == record("c"))
        await details.fillMissing()
        #expect(fake.paths == ["/api/movies/9", "/api/movies/1"])
    }

    @Test func 답이_잘못된_작품은_건너뛴다() async throws {
        let (archive, details) = try makeDetails([record("broken", movie: movie(8)), record("a", movie: movie(1))])
        await details.fillMissing()
        #expect(archive.find("broken")?.hasMissingDetails == true && archive.find("a")?.hasMissingDetails == false)
        #expect(archive.hasRecord(of: movie(1)) && !archive.hasRecord(of: movie(2)))
    }

    @Test func 끊기면_나중에_이어서_받고_연결하지_않았으면_묻지_않는다() async throws {
        let (archive, details) = try makeDetails([record("a", movie: movie(1))])
        fake.isOffline = true
        await details.fillMissing()
        #expect(archive.find("a")?.hasMissingDetails == true)
        fake.isOffline = false
        await details.fillMissing()
        #expect(archive.find("a")?.hasMissingDetails == false)

        fake.paths = []
        let (_, locked) = try makeDetails([record("a", movie: movie(1))], isConnected: false)
        await locked.fillMissing()
        #expect(fake.paths.isEmpty)
    }

    @Test func 채운_정보만_다른_기록은_파일과_같다고_본다() async throws {
        let (archive, details) = try makeDetails([record("a", movie: movie(1))])
        let file = try archive.makeBackup()
        await details.fillMissing()
        #expect(try archive.planRestore(from: file).changedCount == 0)
        var renamed = try #require(archive.find("a"))
        renamed.title = "고침"
        try archive.save(renamed)
        #expect(try archive.planRestore(from: file).changedCount == 1)
    }
}

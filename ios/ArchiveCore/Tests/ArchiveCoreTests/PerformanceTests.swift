import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import ArchiveCore

@MainActor
private final class FakeKopis {
    static let found = #"{"mediaType":"performance","externalId":"PF1","title":"뮤지컬","subtitle":"예술의전당 · 2026.12.01 ~ 2026.12.31","venue":"예술의전당","releaseYear":"2026","posterUrl":"https://kopis.or.kr/upload/a.gif""#
    var urls: [URL] = []

    func reply(_ request: URLRequest) -> (Data, URLResponse) {
        let url = request.url!
        urls.append(url)
        let body = url.path.hasSuffix("/search") ? #"{"results":[\#(Self.found)}]}"#
            : Self.found + #","genres":["뮤지컬"],"runtime":150,"overview":"","directors":[],"cast":["배우"]}"#
        return (Data(body.utf8), HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: nil)!)
    }
}

@MainActor
private final class Tokens: TokenStore { var token: String? = "t" }

@MainActor
@Suite struct PerformanceTests {
    private let fake = FakeKopis()
    private var server: Server { Server(baseURL: URL(string: "https://a.com")!, tokens: Tokens()) { [fake] in await fake.reply($0) } }
    private func category(_ id: String) -> RecordCategory { RecordCategory.defaults.first { $0.id == id }! }

    @Test func 예전에_저장한_카테고리_목록에_공연과_콘서트를_끝에_붙인다() throws {
        let old = [RecordCategory(id: "custom-1", label: "전시", icon: "🎨")] + RecordCategory.defaults.prefix(6).reversed()
        let parsed = try #require(RecordCategory.parse(String(decoding: JSONEncoder().encode(old), as: UTF8.self)))
        #expect(parsed.dropLast(2) == old[...] && parsed.suffix(2).map(\.id) == ["performance", "concert"])
    }

    @Test func 공연은_날짜_하나와_좌석을_적는다() {
        #expect(RecordFields.dateMode("performance") == .single && RecordFields.noteFields("performance") == [.place, .seat, .price, .review])
        #expect(RecordFields.dateMode("concert") == .single && RecordFields.noteFields("concert") == [.place, .seat, .price, .setlist, .review])
    }

    @Test func 공연만_날짜를_붙여_찾는다() async throws {
        let server = server
        _ = try await server.search("제목", in: category("concert"), date: "2026-12-10")
        _ = try await server.search("제목", in: category("performance"))
        _ = try await server.search("제목", in: category("movie"), date: "2026-12-10")
        #expect(fake.urls.map(\.path) == ["/api/concerts/search", "/api/performances/search", "/api/movies/search"])
        #expect(fake.urls.map { $0.query()!.contains("date=2026-12-10") } == [true, false, false])
    }

    @Test func 고른_공연의_공연장과_정보를_기록에_담는다() async throws {
        let server = server
        let work = try #require(try await server.search("뮤지컬", in: category("performance")).first)
        #expect(work.note == "예술의전당 · 2026.12.01 ~ 2026.12.31")
        let draft = RecordDraft(categoryId: "performance", date: "2026-12-10")
        draft.select(work)
        await draft.loadDetails(from: server)
        let record = try draft.build()
        #expect(record.notes?.place == "예술의전당" && record.movieMetadata?.runtime == .value(150) && record.creator == "배우")
        #expect(record.watchedDate == "2026-12-10" && record.status == nil && !record.hasMissingDetails)
        #expect(record.movie?.kopisURL?.query()?.contains("mt20Id=PF1") == true)
        let copy = try JSONDecoder().decode(ArchiveRecord.self, from: JSONEncoder().encode(record))
        #expect(copy == record && copy.workKey == "performance:PF1")
    }

    @Test func 직접_적은_장소는_공연을_바꿔도_지킨다() async throws {
        let work = try #require(try await server.search("뮤지컬", in: category("performance")).first)
        let draft = RecordDraft(categoryId: "performance")
        draft.select(work)
        draft.setTitle("직접 적은 공연")
        #expect(draft.notes.place == nil)
        draft.notes.place = "소극장"
        draft.select(work)
        #expect(draft.notes.place == "소극장")
    }

    @Test func 담아_둔_공연으로_시작하면_공연장을_새로_받는다() async throws {
        let server = server
        let work = try #require(try await server.search("뮤지컬", in: category("performance")).first)
        let draft = RecordDraft(wish: ArchiveRecord(wishing: work, in: "performance"))
        await draft.loadDetails(from: server)
        #expect(draft.notes.place == "예술의전당" && !draft.isDirty)
    }
}

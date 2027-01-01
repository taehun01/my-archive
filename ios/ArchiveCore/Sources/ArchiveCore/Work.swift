/// 검색해서 고르는 작품과 그 정보. 이름과 달리 저장할 때의 movie 필드는 드라마·책·게임에도 쓴다.
import Foundation

public enum MediaType: String, Codable, Sendable {
    case movie, tv, book, game
    /// 공연과 콘서트. 작품 번호는 공연예술통합전산망의 공연 ID다.
    case performance
}

public struct WorkReference: Codable, Equatable, Sendable {
    /// 영화는 저장할 때 비워 둔다.
    public var mediaType: MediaType
    public var tmdbId: Int?
    public var externalId: String?
    /// 예스24에서 찾은 책의 상품번호. 출처와 상품 링크를 보여 줄 때 쓴다.
    public var yes24Id: Int?
    public var releaseYear: String?
    public var posterUrl: Stored<String>

    public init(mediaType: MediaType, tmdbId: Int? = nil, externalId: String? = nil, yes24Id: Int? = nil, releaseYear: String? = nil, posterUrl: Stored<String> = .missing) {
        self.mediaType = mediaType
        self.tmdbId = tmdbId
        self.externalId = externalId
        self.yes24Id = yes24Id
        self.releaseYear = releaseYear
        self.posterUrl = posterUrl
    }

    private enum CodingKeys: String, CodingKey {
        case mediaType, tmdbId, externalId, yes24Id, releaseYear, posterUrl
    }

    public init(from decoder: any Decoder) throws {
        let box = try decoder.container(keyedBy: CodingKeys.self)
        mediaType = box.lenient(MediaType.self, .mediaType) ?? .movie
        releaseYear = box.lenient(String.self, .releaseYear) { $0.wholeMatch(of: /[0-9]{4}/) != nil }
        posterUrl = box.stored(String.self, .posterUrl, where: PosterURL.isValid)
        switch mediaType {
        case .book, .game, .performance:
            externalId = try box.decode(String.self, forKey: .externalId).trimmed
            yes24Id = box.lenient(Int.self, .yes24Id) { $0 > 0 }
            tmdbId = nil
        case .movie, .tv:
            tmdbId = try box.decode(Int.self, forKey: .tmdbId)
            externalId = nil
        }
        guard externalId != "", (tmdbId ?? 1) > 0 else {
            throw DecodingError.dataCorrupted(.init(codingPath: box.codingPath, debugDescription: "작품 번호가 없음"))
        }
    }

    public func encode(to encoder: any Encoder) throws {
        var box = encoder.container(keyedBy: CodingKeys.self)
        if mediaType != .movie {
            try box.encode(mediaType, forKey: .mediaType)
        }
        try box.encodeIfPresent(tmdbId, forKey: .tmdbId)
        try box.encodeIfPresent(externalId, forKey: .externalId)
        try box.encodeIfPresent(yes24Id, forKey: .yes24Id)
        try box.encode(releaseYear, forKey: .releaseYear)
        try box.encode(posterUrl, forKey: .posterUrl)
    }

    /// 상세 정보를 불러올 경로. 책은 기록에 저장하지 않고 Books가 따로 받으므로 없다.
    var detailPath: String? {
        switch mediaType {
        case .book: nil
        case .game: externalId.map { "/api/games/\($0)" }
        case .performance: externalId.map { "/api/performances/\($0)" }
        case .tv: tmdbId.map { "/api/tv/\($0)" }
        case .movie: tmdbId.map { "/api/movies/\($0)" }
        }
    }

    public var hasDetails: Bool { detailPath != nil }

    /// 예스24의 상품 페이지. 예스24에서 찾은 책에만 있다.
    public var yes24URL: URL? { yes24Id.flatMap { URL(string: "https://www.yes24.com/product/goods/\($0)") } }

    /// 공연예술통합전산망의 공연 페이지.
    public var kopisURL: URL? {
        guard mediaType == .performance, let externalId else { return nil }
        return URL(string: "https://kopis.or.kr/por/db/pblprfr/pblprfrView.do")?
            .appending(queryItems: [URLQueryItem(name: "menuId", value: "MNU_00020"), URLQueryItem(name: "mt20Id", value: externalId)])
    }
}

public struct WorkSeason: Decodable, Hashable, Sendable {
    public let name: String
    public let posterUrl: String?
    public let episodes: Int?
}

/// 검색 결과나 상세 정보로 받은 작품.
public struct Work: Decodable, Equatable, Sendable {
    public let title: String
    public let subtitle: String?
    /// 공연장. 새 기록의 장소에 미리 적는다.
    public let venue: String?
    public let reference: WorkReference
    public let metadata: WorkMetadata
    public let seasons: [WorkSeason]

    private enum CodingKeys: String, CodingKey {
        case title, subtitle, venue, metadata, seasons
    }

    /// 상세 정보는 작품 정보가 바깥에, 검색 결과는 metadata 안에 있다.
    public init(from decoder: any Decoder) throws {
        let box = try decoder.container(keyedBy: CodingKeys.self)
        title = try box.decode(String.self, forKey: .title)
        subtitle = box.lenient(String.self, .subtitle)
        venue = box.lenient(String.self, .venue) { !$0.isBlank }
        reference = try WorkReference(from: decoder)
        metadata = try box.lenient(WorkMetadata.self, .metadata) ?? WorkMetadata(from: decoder)
        seasons = box.lenient([WorkSeason].self, .seasons) ?? []
    }

    /// 제목 아래에 덧붙이는 말.
    public var note: String? { [.book, .performance].contains(reference.mediaType) ? subtitle : reference.releaseYear }
}

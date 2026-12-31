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

public enum MetadataField: String, CaseIterable, Sendable {
    case genres, runtime, overview, directors, cast, authors, publisher, translators, developers, publishers, episodes, pages

    public static func fields(for type: MediaType) -> [MetadataField] {
        switch type {
        case .movie: [.genres, .runtime, .overview, .directors, .cast]
        case .tv: [.genres, .runtime, .episodes, .overview, .directors, .cast]
        case .book: [.authors, .publisher, .translators, .pages, .overview]
        case .game: [.genres, .developers, .publishers, .overview]
        case .performance: [.genres, .runtime, .cast, .overview]
        }
    }
}

/// 비어 있는 항목(nil, missing)은 아직 불러오지 않은 것이다.
public struct WorkMetadata: Codable, Equatable, Sendable {
    public var genres: [String]?
    public var runtime: Stored<Int> = .missing
    public var overview: String?
    public var directors: [String]?
    public var cast: [String]?
    public var authors: [String]?
    public var publisher: String?
    public var translators: [String]?
    public var developers: [String]?
    public var publishers: [String]?
    public var episodes: Stored<Int> = .missing
    public var pages: Stored<Int> = .missing

    public init() {}

    private enum CodingKeys: String, CodingKey {
        case genres, runtime, overview, directors, cast, authors, publisher, translators, developers, publishers, episodes, pages
    }

    public init(from decoder: any Decoder) throws {
        let box = try decoder.container(keyedBy: CodingKeys.self)
        let names = { (key: CodingKeys) in box.lenient([String].self, key) }
        let count = { (key: CodingKeys) in box.stored(Int.self, key) { $0 > 0 } }
        genres = names(.genres)
        runtime = count(.runtime)
        overview = box.lenient(String.self, .overview)
        directors = names(.directors)
        cast = names(.cast)
        authors = names(.authors)
        publisher = box.lenient(String.self, .publisher)
        translators = names(.translators)
        developers = names(.developers)
        publishers = names(.publishers)
        episodes = count(.episodes)
        pages = count(.pages)
    }

    public func encode(to encoder: any Encoder) throws {
        var box = encoder.container(keyedBy: CodingKeys.self)
        try box.encodeIfPresent(genres, forKey: .genres)
        try box.encode(runtime, forKey: .runtime)
        try box.encodeIfPresent(overview, forKey: .overview)
        try box.encodeIfPresent(directors, forKey: .directors)
        try box.encodeIfPresent(cast, forKey: .cast)
        try box.encodeIfPresent(authors, forKey: .authors)
        try box.encodeIfPresent(publisher, forKey: .publisher)
        try box.encodeIfPresent(translators, forKey: .translators)
        try box.encodeIfPresent(developers, forKey: .developers)
        try box.encodeIfPresent(publishers, forKey: .publishers)
        try box.encode(episodes, forKey: .episodes)
        try box.encode(pages, forKey: .pages)
    }

    public func isMissing(_ field: MetadataField) -> Bool {
        switch field {
        case .genres: genres == nil
        case .runtime: runtime.isMissing
        case .overview: overview == nil
        case .directors: directors == nil
        case .cast: cast == nil
        case .authors: authors == nil
        case .publisher: publisher == nil
        case .translators: translators == nil
        case .developers: developers == nil
        case .publishers: publishers == nil
        case .episodes: episodes.isMissing
        case .pages: pages.isMissing
        }
    }

    /// 없는 항목만 other의 값으로 채운다.
    public func filled(from other: WorkMetadata) -> WorkMetadata {
        var result = self
        for field in MetadataField.allCases where isMissing(field) {
            result.copy(field, from: other)
        }
        return result
    }

    /// other와 다른 항목만 남긴다. 사용자가 고친 것이다.
    func changes(from other: WorkMetadata) -> WorkMetadata {
        limited(to: MetadataField.allCases.filter { field in
            !isMissing(field) && limited(to: [field]) != other.limited(to: [field])
        })
    }

    func limited(to fields: [MetadataField]) -> WorkMetadata {
        var result = WorkMetadata()
        for field in fields {
            result.copy(field, from: self)
        }
        return result
    }

    private mutating func copy(_ field: MetadataField, from other: WorkMetadata) {
        switch field {
        case .genres: genres = other.genres
        case .runtime: runtime = other.runtime
        case .overview: overview = other.overview
        case .directors: directors = other.directors
        case .cast: cast = other.cast
        case .authors: authors = other.authors
        case .publisher: publisher = other.publisher
        case .translators: translators = other.translators
        case .developers: developers = other.developers
        case .publishers: publishers = other.publishers
        case .episodes: episodes = other.episodes
        case .pages: pages = other.pages
        }
    }

    /// 상세 화면에 보여 줄 이름과 값. 값이 없는 항목은 뺀다.
    public func facts(for type: MediaType) -> [(label: String, value: String)] {
        let join = { (names: [String]?) in names?.joined(separator: ", ") ?? "" }
        let count = { (value: Stored<Int>, unit: String) in value.value.map { "\($0)\(unit)" } ?? "" }
        let all: [(label: String, value: String)] = switch type {
        case .book:
            [("저자", join(authors)), ("출판사", publisher ?? ""), ("번역", join(translators)), ("쪽수", count(pages, "쪽"))]
        case .game:
            [("장르", join(genres)), ("개발사", join(developers)), ("배급사", join(publishers))]
        case .performance:
            [("장르", join(genres)), ("공연 시간", count(runtime, "분")), ("출연진", join(cast))]
        case .movie, .tv:
            [("장르", join(genres)), (type == .tv ? "회당 시간" : "상영시간", count(runtime, "분")),
             ("회차", count(episodes, "화")), ("감독", join(directors)), ("주요 출연진", join(cast))]
        }
        return all.filter { !$0.value.isEmpty }
    }
}

extension MediaType {
    public var overviewHeading: String {
        switch self {
        case .book: "책 소개"
        case .game: "게임 소개"
        case .performance: "공연 소개"
        case .movie, .tv: "줄거리"
        }
    }
}

extension ArchiveRecord {
    /// 저장하지 않은 작품 정보를 서버에서 불러와야 하는지. 회차만 없는 예전 기록은 다시 불러오지 않는다.
    public var hasMissingDetails: Bool {
        guard let movie, movie.hasDetails else { return false }
        return MetadataField.fields(for: movie.mediaType).contains { $0 != .episodes && movieMetadata?.isMissing($0) ?? true }
    }
}

extension ArchiveRecord {
    /// 목록에 한 줄로 적는 만든 사람. 감독, 저자, 개발사 가운데 있는 것. 공연은 출연진.
    public var creator: String? {
        let metadata = movieMetadata
        let performers = movie?.mediaType == .performance ? metadata?.cast : nil
        return [metadata?.directors, metadata?.authors, metadata?.developers, performers].compactMap { $0?.first }.first
    }

    /// 목록에 적는 짧은 글. 직접 적은 감상평이나 명대사, 없으면 줄거리.
    public var excerpt: String? {
        [notes?.review, notes?.quote, movieMetadata?.overview].compactMap(\.self).first { !$0.isBlank }?
            .split(whereSeparator: \.isWhitespace).joined(separator: " ")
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

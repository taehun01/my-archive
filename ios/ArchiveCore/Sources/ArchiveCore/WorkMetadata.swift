/// 작품 정보(장르, 감독, 줄거리 등)의 항목과 값, 그것으로 화면에 적는 말.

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

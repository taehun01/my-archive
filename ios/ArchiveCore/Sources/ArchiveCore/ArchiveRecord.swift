import Foundation

public enum RecordStatus: String, Codable, Sendable, CaseIterable {
    case watching, done, dropped
}

/// 카테고리마다 적는 항목은 RecordFields.swift에서 정한다.
public struct RecordNotes: Codable, Equatable, Sendable {
    public var season: String?
    /// 본 곳(극장, 넷플릭스 등). 장소는 그곳의 이름이나 위치다.
    public var watchedOn: String?
    public var place: String?
    public var seat: String?
    /// 원
    public var price: Int?
    /// 명대사나 책의 인상 깊은 구절.
    public var quote: String?
    /// 한 줄에 한 곡.
    public var setlist: String?
    public var review: String?

    public init(
        season: String? = nil, watchedOn: String? = nil, place: String? = nil, seat: String? = nil, price: Int? = nil,
        quote: String? = nil, setlist: String? = nil, review: String? = nil
    ) {
        self.season = season
        self.watchedOn = watchedOn
        self.place = place
        self.seat = seat
        self.price = price
        self.quote = quote
        self.setlist = setlist
        self.review = review
    }

    public init(from decoder: any Decoder) throws {
        let box = try decoder.container(keyedBy: CodingKeys.self)
        let text = { (key: CodingKeys) in box.lenient(String.self, key) { !$0.isEmpty } }
        self.init(season: text(.season), watchedOn: text(.watchedOn), place: text(.place), seat: text(.seat),
                  price: box.lenient(Int.self, .price) { $0 >= 0 }, quote: text(.quote), setlist: text(.setlist), review: text(.review))
    }

    public var isEmpty: Bool { self == RecordNotes() }
    /// 시즌은 제목 아래에 따로 보여 주므로, 시즌 말고 적은 내용이 있는지.
    public var hasDetails: Bool { self != RecordNotes(season: season) }
    /// 셋리스트의 곡들. 빈 줄은 뺀다.
    public var songs: [String] {
        (setlist ?? "").split(whereSeparator: \.isNewline).map { String($0).trimmed }.filter { !$0.isEmpty }
    }
}

/// 감상 기록 하나. 웹 앱과 같은 JSON을 받아 오므로 필드 이름을 바꾸지 않는다. 웹의 recordParser.ts가 읽는 형식은 모두 읽어야 한다.
public struct ArchiveRecord: Codable, Equatable, Sendable, Identifiable {
    public let id: String
    public var categoryId: String
    public var title: String
    /// 0~5점, 0.5점 단위. 0점은 매기지 않은 것이다.
    public var rating: Double
    /// 정렬과 표시에 쓰는 대표 날짜(YYYY-MM-DD).
    public var watchedDate: String?
    public let createdAt: String
    /// 상태가 생기기 전의 기록에는 없다. 없으면 시작일과 종료일도 쓰지 않는다. 날짜를 하나만 적는 카테고리에서는 중단했을 때만 있다.
    public var status: RecordStatus?
    public var startDate: String?
    public var endDate: String?
    public var notes: RecordNotes?
    /// null은 사용자가 포스터를 뺀 것이다.
    public var posterUrl: Stored<String>
    public var movie: WorkReference?
    public var movieMetadata: WorkMetadata?

    public init(
        id: String, categoryId: String, title: String, rating: Double = 0, watchedDate: String? = nil, createdAt: String,
        status: RecordStatus? = nil, startDate: String? = nil, endDate: String? = nil, notes: RecordNotes? = nil,
        posterUrl: Stored<String> = .missing, movie: WorkReference? = nil, movieMetadata: WorkMetadata? = nil
    ) {
        self.id = id
        self.categoryId = categoryId
        self.title = title
        self.rating = rating
        self.watchedDate = watchedDate
        self.createdAt = createdAt
        self.status = status
        self.startDate = startDate
        self.endDate = endDate
        self.notes = notes
        self.posterUrl = posterUrl
        self.movie = movie
        self.movieMetadata = movieMetadata
    }

    private enum CodingKeys: String, CodingKey {
        case id, categoryId, title, rating, watchedDate, createdAt, status, startDate, endDate, notes, posterUrl, movie, movieMetadata
    }

    /// 필수값이 잘못되면 던지고, 나머지는 잘못된 값만 버린다.
    public init(from decoder: any Decoder) throws {
        let box = try decoder.container(keyedBy: CodingKeys.self)
        func required<Value: Decodable>(_ type: Value.Type, _ key: CodingKeys, where isValid: (Value) -> Bool) throws -> Value {
            let value = try box.decode(type, forKey: key)
            guard isValid(value) else {
                throw DecodingError.dataCorruptedError(forKey: key, in: box, debugDescription: "잘못된 값")
            }
            return value
        }
        id = try required(String.self, .id) { !$0.isBlank }
        categoryId = try required(String.self, .categoryId) { !$0.isBlank }
        movie = box.lenient(WorkReference.self, .movie)
        // 예스24의 책은 제목을 저장하지 않는다.
        title = movie?.yes24Id == nil ? try required(String.self, .title) { !$0.isBlank }.trimmed : box.lenient(String.self, .title)?.trimmed ?? ""
        rating = try required(Double.self, .rating, where: isValidRating)
        let date = try box.decodeIfPresent(String.self, forKey: .watchedDate)?.trimmed ?? ""
        guard date.isEmpty || CalendarDate.isValid(date) else {
            throw DecodingError.dataCorruptedError(forKey: .watchedDate, in: box, debugDescription: "잘못된 날짜")
        }
        watchedDate = date.isEmpty ? nil : date
        createdAt = box.lenient(String.self, .createdAt) { !$0.isEmpty } ?? "1970-01-01T00:00:00.000Z"
        status = box.lenient(RecordStatus.self, .status)
        startDate = status == nil ? nil : box.lenient(String.self, .startDate, where: CalendarDate.isValid)
        endDate = status == nil ? nil : box.lenient(String.self, .endDate, where: CalendarDate.isValid)
        notes = box.lenient(RecordNotes.self, .notes) { !$0.isEmpty }
        posterUrl = box.stored(String.self, .posterUrl, where: PosterURL.isValid)
        movieMetadata = box.lenient(WorkMetadata.self, .movieMetadata)
    }

    public func encode(to encoder: any Encoder) throws {
        var box = encoder.container(keyedBy: CodingKeys.self)
        try box.encode(id, forKey: .id)
        try box.encode(categoryId, forKey: .categoryId)
        if movie?.yes24Id == nil {
            try box.encode(title, forKey: .title)
        }
        try box.encode(rating, forKey: .rating)
        try box.encode(watchedDate, forKey: .watchedDate)
        try box.encode(createdAt, forKey: .createdAt)
        if let status {
            try box.encode(status, forKey: .status)
            try box.encode(startDate, forKey: .startDate)
            try box.encode(endDate, forKey: .endDate)
        }
        try box.encodeIfPresent(notes, forKey: .notes)
        try box.encode(posterUrl, forKey: .posterUrl)
        try box.encodeIfPresent(movie, forKey: .movie)
        try box.encodeIfPresent(movieMetadata, forKey: .movieMetadata)
    }

    /// 보여 줄 포스터. missing이면 작품 정보에서 찾아야 한다.
    public var poster: Stored<String> {
        posterUrl.isMissing ? movie?.posterUrl ?? .missing : posterUrl
    }
}

func isValidRating(_ value: Double) -> Bool {
    (0...5).contains(value) && (value * 2).rounded() == value * 2
}

extension ArchiveRecord {
    /// 새 기록의 id와 createdAt. 웹 앱이 만드는 것과 형식이 같다.
    static func newId() -> String { UUID().uuidString.lowercased() }
    static func timestamp(_ now: Date) -> String { now.formatted(Date.ISO8601FormatStyle(includingFractionalSeconds: true)) }
}

extension String {
    public var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
    public var isBlank: Bool { trimmed.isEmpty }
    /// 비어 있으면 nil.
    public var nonEmpty: String? { isEmpty ? nil : self }
    /// 직접 적은 제목이 같은 작품인지 견주는 값. 띄어쓰기와 대소문자를 무시한다.
    public var searchKey: String { lowercased().filter { !$0.isWhitespace } }
}

extension [String?] {
    /// 있는 것만 가운뎃점으로 잇는다. 하나도 없으면 빈 글자다.
    public var dotted: String { compactMap(\.self).joined(separator: " · ") }
}

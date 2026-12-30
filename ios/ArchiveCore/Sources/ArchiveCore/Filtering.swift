/// 진열장에서 별점, 상태, 본 해로 기록을 골라 보는 조건.

public enum RatingFilter: Hashable, Sendable {
    /// 이 점수부터 다음 정수 점수 앞까지. 4이면 4점과 4.5점.
    case stars(Int)
    case unrated

    func matches(_ rating: Double) -> Bool {
        switch self {
        case .stars(let stars): rating > 0 && Int(rating) == stars
        case .unrated: rating == 0
        }
    }
}

public struct RecordFilter: Equatable, Sendable {
    public var rating: RatingFilter?
    public var status: RecordStatus?
    /// 본 해(YYYY).
    public var year: String?

    public init(rating: RatingFilter? = nil, status: RecordStatus? = nil, year: String? = nil) {
        self.rating = rating
        self.status = status
        self.year = year
    }

    public var isEmpty: Bool { self == RecordFilter() }
}

extension ArchiveRecord {
    /// 상태로 골라 볼 때 견주는 값. 상태 없이 저장한 예전 게임은 끝냈는지 알 수 없어 nil이고, 어떤 상태에도 맞지 않는다.
    public var filterStatus: RecordStatus? {
        status == nil && RecordFields.dateMode(categoryId) == .ending ? nil : period.status
    }
}

extension [ArchiveRecord] {
    public func filtered(by filter: RecordFilter) -> [ArchiveRecord] {
        guard !filter.isEmpty else { return self }
        return self.filter { record in
            filter.rating?.matches(record.rating) ?? true
                && filter.status.map { record.filterStatus == $0 } ?? true
                && filter.year.map { record.watchedDate?.hasPrefix($0) ?? false } ?? true
        }
    }

    /// 본 해를 최근 것부터.
    public var watchedYears: [String] {
        Set(compactMap { $0.watchedDate.map { String($0.prefix(4)) } }).sorted(by: >)
    }
}

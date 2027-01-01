/// 정렬과, 같은 작품의 기록을 하나로 묶는 기준.
import Foundation

public enum RecordOrder: String, Sendable, CaseIterable {
    case recent, oldest, added, title, release, rating
}

extension ArchiveRecord {
    /// 검색으로 고른 작품은 작품 번호로, 직접 입력한 작품은 카테고리와 제목으로 구분한다.
    public var workKey: String {
        movie?.workKey ?? "\(categoryId):\(title.searchKey)"
    }
}

extension [ArchiveRecord] {
    /// 예스24에서 찾은 책이 있는지. 있으면 목록 끝에 출처를 적는다.
    public var hasYes24Books: Bool { contains { $0.movie?.yes24Id != nil } }
}

extension WorkReference {
    var workKey: String? {
        (externalId ?? tmdbId.map(String.init)).map { "\(mediaType.rawValue):\($0)" }
    }
}

extension Double {
    /// 별점을 글자로. 0점은 매기지 않은 것이다.
    public var ratingText: String { self == 0 ? "별점 없음" : "\(formatted())점" }
    /// 평균 별점을 소수 한 자리까지.
    public var averageText: String { "\(formatted(.number.precision(.fractionLength(1))))점" }
}

extension [ArchiveRecord] {
    /// 최근순과 오래된순은 감상 날짜순이다. 날짜나 출시 연도가 없는 기록은 어느 쪽이든 뒤에 온다.
    /// 다른 순서에서 값이 같으면 최근순을 따르고, 날짜까지 같으면 나중에 저장한 기록이 앞선다.
    public func sorted(by order: RecordOrder) -> [ArchiveRecord] {
        enumerated().sorted { a, b in
            switch order {
            case .recent: break
            case .oldest:
                // '~'는 숫자보다 뒤라 날짜 없는 기록이 가장 크다.
                let (dateA, dateB) = (a.element.watchedDate ?? "~", b.element.watchedDate ?? "~")
                return dateA != dateB ? dateA < dateB : a.offset < b.offset
            case .added:
                if a.element.createdAt != b.element.createdAt { return a.element.createdAt > b.element.createdAt }
            case .title:
                let result = a.element.title.compare(b.element.title, options: [.caseInsensitive, .numeric], locale: Self.korean)
                if result != .orderedSame { return result == .orderedAscending }
            case .release:
                let (yearA, yearB) = (a.element.movie?.releaseYear ?? "", b.element.movie?.releaseYear ?? "")
                if yearA != yearB { return yearA > yearB }
            case .rating:
                if a.element.rating != b.element.rating { return a.element.rating > b.element.rating }
            }
            // 날짜는 비어 있지 않으므로 날짜 없는 기록이 가장 작다.
            let (dateA, dateB) = (a.element.watchedDate ?? "", b.element.watchedDate ?? "")
            return dateA != dateB ? dateA > dateB : a.offset > b.offset
        }.map(\.element)
    }

    private static var korean: Locale { Locale(identifier: "ko_KR") }

    /// 작품마다 앞에 있는 기록 하나만 남긴다.
    public func uniqueWorks() -> [ArchiveRecord] {
        var seen = Set<String>()
        return filter { seen.insert($0.workKey).inserted }
    }

    /// 별점을 매긴 기록의 평균. 매긴 것이 없으면 nil.
    var meanRating: Double? {
        let rated = map(\.rating).filter { $0 > 0 }
        return rated.isEmpty ? nil : rated.reduce(0, +) / Double(rated.count)
    }

    /// 별점을 매긴 기록의 평균을 0.5점 단위로 맞춘다.
    public var averageRating: Double { ((meanRating ?? 0) * 2).rounded() / 2 }
}

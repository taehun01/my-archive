/// 정렬과, 같은 작품의 기록을 하나로 묶는 기준.
import Foundation

public enum RecordOrder: String, Sendable, CaseIterable {
    case recent, rating
}

extension ArchiveRecord {
    /// 검색으로 고른 작품은 작품 번호로, 직접 입력한 작품은 카테고리와 제목으로 구분한다.
    public var workKey: String {
        movie?.workKey ?? "\(categoryId):\(title.searchKey)"
    }
}

extension WorkReference {
    var workKey: String? {
        (externalId ?? tmdbId.map(String.init)).map { "\(mediaType.rawValue):\($0)" }
    }
}

extension Double {
    /// 별점을 글자로. 0점은 매기지 않은 것이다.
    public var ratingText: String { self == 0 ? "별점 없음" : "\(formatted())점" }
}

extension [ArchiveRecord] {
    /// 최근순은 감상 날짜순이고 날짜 없는 기록은 뒤에 온다. 점수나 날짜가 같으면 나중에 저장한 기록이 앞선다.
    public func sorted(by order: RecordOrder) -> [ArchiveRecord] {
        enumerated().sorted { a, b in
            if order == .rating, a.element.rating != b.element.rating {
                return a.element.rating > b.element.rating
            }
            // 날짜는 비어 있지 않으므로 날짜 없는 기록이 가장 작다.
            let (dateA, dateB) = (a.element.watchedDate ?? "", b.element.watchedDate ?? "")
            return dateA != dateB ? dateA > dateB : a.offset > b.offset
        }.map(\.element)
    }

    /// 작품마다 앞에 있는 기록 하나만 남긴다.
    public func uniqueWorks() -> [ArchiveRecord] {
        var seen = Set<String>()
        return filter { seen.insert($0.workKey).inserted }
    }

    /// 별점을 매긴 기록의 평균을 0.5점 단위로 맞춘다.
    public var averageRating: Double {
        let rated = map(\.rating).filter { $0 > 0 }
        return rated.isEmpty ? 0 : (rated.reduce(0, +) / Double(rated.count) * 2).rounded() / 2
    }
}

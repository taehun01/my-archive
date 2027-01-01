/// 카테고리마다 어떤 날짜와 항목을 적는지. 웹의 recordFields.ts에 있는 항목은 모두 있어야 한다.

/// single: 날짜 하나와 중단했는지, period: 상태와 시작일·종료일, ending: period와 같지만 상태를 엔딩으로 말한다
public enum DateMode: Sendable {
    case single, period, ending
}

public enum NoteField: String, Sendable {
    case season, watchedOn, place, seat, price, quote, setlist, review
}

public enum RecordFields {
    private static let series: Set = ["drama", "animation", "program"]

    public static func dateMode(_ categoryId: String) -> DateMode {
        switch categoryId {
        case "game": .ending
        case "book": .period
        default: series.contains(categoryId) ? .period : .single
        }
    }

    public static func noteFields(_ categoryId: String) -> [NoteField] {
        switch categoryId {
        case "movie": [.watchedOn, .place, .seat, .price, .quote, .review]
        case "book": [.place, .price, .quote, .review]
        case "game": [.place, .price, .review]
        case "performance": [.place, .seat, .price, .review]
        case "concert": [.place, .seat, .price, .setlist, .review]
        default: series.contains(categoryId) ? [.season, .watchedOn, .review] : [.place, .review]
        }
    }

    /// 본 곳에서 적지 않고 고를 수 있는 이름. 없는 곳은 직접 적는다.
    public static func watchedOnChoices(_ categoryId: String) -> [String] {
        let services = ["넷플릭스", "티빙", "웨이브", "쿠팡플레이", "디즈니+", "왓챠", "라프텔", "유튜브"]
        return switch categoryId {
        case "movie": ["극장", "TV"] + services.filter { $0 != "라프텔" }
        case "animation": ["극장", "TV"] + services
        default: ["TV"] + services.filter { $0 != "라프텔" }
        }
    }

    public static func noteLabel(_ field: NoteField, _ categoryId: String) -> String {
        switch field {
        case .season: "시즌"
        case .watchedOn: "본 곳"
        case .place: categoryId == "book" || categoryId == "game" ? "구매처" : "장소"
        case .seat: "좌석"
        case .price: "금액"
        case .quote: categoryId == "book" ? "인상 깊은 구절" : "명대사"
        case .setlist: "셋리스트"
        case .review: "감상평"
        }
    }

    /// categoryId가 nil이면 여러 카테고리다.
    public static func statusLabel(_ status: RecordStatus, _ categoryId: String?) -> String {
        switch status {
        case .watching: watchingTitle(categoryId)
        case .done: categoryId == "game" ? "엔딩 봄" : "완료"
        case .dropped: "중단"
        }
    }
}

extension RecordFields {
    /// 상태로 골라 볼 때 제목 아래에 적는 말. categoryId가 nil이면 여러 카테고리다.
    public static func statusMessage(_ status: RecordStatus, _ categoryId: String?, count: Int) -> String {
        // (있을 때 작품 수 뒤에 붙는 말, 없을 때 '작품' 앞에 붙는 말)
        let words: (some: String, none: String) = switch (status, categoryId) {
        case (.watching, "book"): ("를 읽는 중이에요", "읽는 중인")
        case (.watching, "game"): ("를 하는 중이에요", "하는 중인")
        case (.watching, _): ("를 보는 중이에요", "보는 중인")
        case (.done, "book"): ("를 다 읽었어요", "다 읽은")
        case (.done, "game"): ("의 엔딩을 봤어요", "엔딩을 본")
        case (.done, _): ("를 다 봤어요", "다 본")
        case (.dropped, "book"): ("를 읽다 말았어요", "읽다 만")
        case (.dropped, "game"): ("를 하다 말았어요", "하다 만")
        case (.dropped, _): ("를 보다 말았어요", "보다 만")
        }
        return count == 0 ? "\(words.none) 작품이 없어요" : "작품 \(count.formatted())개\(words.some)"
    }

    /// 보는 중인 작품을 모아 놓은 칸의 이름. categoryId가 nil이면 여러 카테고리다.
    public static func watchingTitle(_ categoryId: String?) -> String {
        switch categoryId {
        case "book": "읽는 중"
        case "game": "하는 중"
        default: "보는 중"
        }
    }

    /// 보던 작품을 다 봤을 때 누르는 버튼의 이름.
    public static func finishLabel(_ categoryId: String) -> String {
        switch categoryId {
        case "book": "다 읽었어요"
        case "game": "엔딩 봤어요"
        default: "다 봤어요"
        }
    }
}

public struct RecordPeriod: Equatable, Sendable {
    public var status: RecordStatus
    public var startDate: String?
    /// 날짜를 하나만 적는 카테고리에서는 감상한 날.
    public var endDate: String?
}

extension ArchiveRecord {
    /// 상태가 생기기 전에 저장한 기록은 날짜 하나를 게임은 시작일로, 나머지는 종료일로 읽는다.
    public var period: RecordPeriod {
        let mode = RecordFields.dateMode(categoryId)
        if mode != .single, let status {
            return RecordPeriod(status: status, startDate: startDate, endDate: endDate)
        }
        return mode == .ending
            ? RecordPeriod(status: .watching, startDate: watchedDate, endDate: nil)
            : RecordPeriod(status: status == .dropped ? .dropped : .done, startDate: nil, endDate: watchedDate)
    }

    /// 보는 중이라 '다 봤어요'로 끝낼 수 있는지. 날짜 하나만 적는 카테고리에는 보는 중이 없다.
    public var isInProgress: Bool { status == .watching && RecordFields.dateMode(categoryId) != .single }

    /// '4월 12일 ~ 4월 16일', '4월 12일부터', '2025년 4월 16일 수요일'
    public var periodText: String {
        let period = period
        if let start = period.startDate, let end = period.endDate, start != end {
            return "\(CalendarDate.format(start)) ~ \(CalendarDate.format(end))"
        }
        guard let date = period.endDate ?? period.startDate else { return "날짜를 남기지 않았어요" }
        return period.endDate == nil && RecordFields.dateMode(categoryId) == .period
            ? "\(CalendarDate.format(date))부터" : CalendarDate.formatFull(date)
    }

    /// 완료처럼 당연한 상태는 nil.
    public var statusNote: String? {
        let status = period.status
        switch RecordFields.dateMode(categoryId) {
        case .ending: return status == .watching ? nil : RecordFields.statusLabel(status, categoryId)
        case .single, .period: return status == .done ? nil : RecordFields.statusLabel(status, categoryId)
        }
    }

    /// 날짜와 상태를 한 줄로.
    public var periodSummary: String {
        [periodText, statusNote].dotted
    }

    /// 같은 작품의 기록들 가운데 이 기록을 가리키는 이름. 시즌이 없으면 날짜로 부른다.
    public var entryName: String { notes?.season ?? periodSummary }
}

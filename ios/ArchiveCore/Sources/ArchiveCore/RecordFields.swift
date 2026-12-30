/// 카테고리마다 어떤 날짜와 항목을 적는지. 웹의 recordFields.ts와 같아야 한다.

/// single: 날짜 하나, period: 상태와 시작일·종료일, ending: 시작일과 엔딩을 봤을 때의 종료일
public enum DateMode: Sendable {
    case single, period, ending
}

public enum NoteField: String, Sendable {
    case season, place, seat, price, quote, review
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
        case "movie": [.place, .seat, .price, .quote, .review]
        case "book", "game": [.place, .price, .review]
        default: series.contains(categoryId) ? [.season, .review] : [.place, .review]
        }
    }

    public static func noteLabel(_ field: NoteField, _ categoryId: String) -> String {
        switch field {
        case .season: "시즌"
        case .place: categoryId == "book" || categoryId == "game" ? "구매처" : "장소"
        case .seat: "좌석"
        case .price: "금액"
        case .quote: "명대사"
        case .review: "감상평"
        }
    }

    public static func statusLabel(_ status: RecordStatus, _ categoryId: String) -> String {
        switch status {
        case .watching: categoryId == "book" ? "읽는 중" : "보는 중"
        case .done: "완료"
        case .dropped: "중단"
        }
    }
}

extension RecordFields {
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
            : RecordPeriod(status: .done, startDate: nil, endDate: watchedDate)
    }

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
        case .ending: return status == .done ? "엔딩 봄" : nil
        case .single: return nil
        case .period: return status == .done ? nil : RecordFields.statusLabel(status, categoryId)
        }
    }

    /// 날짜와 상태를 한 줄로.
    public var periodSummary: String {
        [periodText, statusNote].compactMap(\.self).joined(separator: " · ")
    }

    /// 같은 작품의 기록들 가운데 이 기록을 가리키는 이름. 시즌이 없으면 날짜로 부른다.
    public var entryName: String { notes?.season ?? periodSummary }
}

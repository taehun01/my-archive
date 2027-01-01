import Foundation

/// 저장 형식(YYYY-MM-DD)의 날짜 계산과 한국어 표시. 문자열 순서가 곧 날짜 순서다.
public enum CalendarDate {
    private static let utc: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .gmt
        return calendar
    }()

    /// 기기의 달력 설정이 달라도 서기로 적는다.
    private static var local: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        return calendar
    }

    public static func today(_ now: Date = .now) -> String { string(from: now) }

    /// 기기 시간대의 날짜.
    public static func string(from date: Date) -> String {
        let parts = local.dateComponents([.year, .month, .day], from: date)
        return iso(parts.year!, parts.month!, parts.day!)
    }

    /// 기기 시간대의 그날 낮.
    public static func date(from iso: String) -> Date? {
        guard isValid(iso) else { return nil }
        let (year, month, day) = split(iso)
        return local.date(from: DateComponents(year: year, month: month, day: day, hour: 12))
    }

    public static func isValid(_ iso: String) -> Bool {
        guard iso.wholeMatch(of: /[0-9]{4}-[0-9]{2}-[0-9]{2}/) != nil else { return false }
        let (year, month, day) = split(iso)
        guard year > 0, (1...12).contains(month), day >= 1 else { return false }
        return day <= dayCount(year, month)
    }

    /// 그 달의 날수.
    static func dayCount(_ year: Int, _ month: Int) -> Int {
        [31, year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
    }

    /// 일요일부터 적는 달력에서 그 달의 1일 앞에 비는 칸의 수.
    static func leadingBlanks(_ year: Int, _ month: Int) -> Int {
        utc.component(.weekday, from: utcDate(iso(year, month, 1))) - 1
    }

    /// 올해면 '12월 24일', 다른 해면 '2025년 12월 24일'.
    public static func format(_ iso: String, today: String = today()) -> String {
        let (year, month, day) = split(iso)
        return (year == split(today).0 ? "" : "\(year)년 ") + "\(month)월 \(day)일"
    }

    public static func formatFull(_ iso: String) -> String {
        let (year, month, day) = split(iso)
        let weekday = utc.component(.weekday, from: utcDate(iso))
        return "\(year)년 \(month)월 \(day)일 \(["일", "월", "화", "수", "목", "금", "토"][weekday - 1])요일"
    }

    /// 두 날짜 사이의 날수. to가 앞서면 음수다.
    public static func days(from: String, to: String) -> Int {
        Int((utcDate(to).timeIntervalSince(utcDate(from)) / 86_400).rounded())
    }

    /// 지난 해들의 이맘때(앞뒤 7일)인지.
    static func isThisTime(_ iso: String, today: String) -> Bool {
        guard days(from: iso, to: today) > 300 else { return false }
        let (year, (_, month, day)) = (split(today).0, split(iso))
        // 해가 바뀌는 때에는 지난해나 다음 해의 같은 날이 더 가깝다.
        return (year - 1...year + 1).contains { year in
            abs(days(from: self.iso(year, month, min(day, dayCount(year, month))), to: today)) <= 7
        }
    }

    /// 오늘, 어제, 3일 전, 2주 전, 5개월 전, 3년 전, 1년 3개월 전.
    public static func formatAgo(_ iso: String, today: String = today()) -> String {
        let days = days(from: iso, to: today)
        switch days {
        case ..<0: return "\(-days)일 뒤"
        case 0: return "오늘"
        case 1: return "어제"
        default: break
        }
        let (from, to) = (split(iso), split(today))
        let months = (to.0 - from.0) * 12 + to.1 - from.1 - (to.2 < from.2 ? 1 : 0)
        if months < 1 {
            return days < 14 ? "\(days)일 전" : "\(days / 7)주 전"
        }
        return [months >= 12 ? "\(months / 12)년" : nil, months % 12 > 0 ? "\(months % 12)개월" : nil]
            .compactMap(\.self).joined(separator: " ") + " 전"
    }

    private static func split(_ iso: String) -> (Int, Int, Int) {
        let parts = iso.split(separator: "-").compactMap { Int($0) }
        return (parts[0], parts[1], parts[2])
    }

    private static func utcDate(_ iso: String) -> Date {
        let (year, month, day) = split(iso)
        return utc.date(from: DateComponents(year: year, month: month, day: day))!
    }

    private static func iso(_ year: Int, _ month: Int, _ day: Int) -> String {
        "\(year.padded(4))-\(month.padded(2))-\(day.padded(2))"
    }
}

extension Int {
    /// 저장하는 날짜처럼 앞을 0으로 채워 자릿수를 맞춘다.
    func padded(_ length: Int) -> String {
        let text = String(self)
        return String(repeating: "0", count: Swift.max(0, length - text.count)) + text
    }
}

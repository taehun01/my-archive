/// 한 달이나 한 해 동안 남긴 기록을 모아 돌아보는 리캡. 진열장의 정렬처럼 대표 날짜(watchedDate)로 나눈다.

public enum RecapSpan: String, CaseIterable, Sendable {
    case month, year
}

/// 리캡 하나의 기간. 저장한 날짜의 앞부분('2026' 또는 '2026-12')으로 나타내어, 순서와 포함 여부를 문자열로 견준다.
public struct RecapPeriod: Hashable, Comparable, Sendable, Identifiable {
    public let id: String

    /// date는 YYYY-MM-DD.
    public init(_ span: RecapSpan, containing date: String) {
        id = String(date.prefix(span == .year ? 4 : 7))
    }

    private init(year: Int, month: Int?) {
        func pad(_ value: Int, _ length: Int) -> String {
            let text = String(value)
            return String(repeating: "0", count: max(0, length - text.count)) + text
        }
        id = pad(year, 4) + (month.map { "-" + pad($0, 2) } ?? "")
    }

    public static func < (a: RecapPeriod, b: RecapPeriod) -> Bool { a.id < b.id }

    public var span: RecapSpan { id.count == 4 ? .year : .month }
    public var year: Int { Int(id.prefix(4)) ?? 0 }
    public var month: Int? { span == .month ? Int(id.suffix(2)) : nil }

    /// '2026년 12월', '2026년'
    public var title: String { "\(year)년" + (month.map { " \($0)월" } ?? "") }
    /// '12월', '2026년'
    public var shortTitle: String { month.map { "\($0)월" } ?? title }

    /// 바로 앞의 달이나 해.
    public var previous: RecapPeriod {
        guard let month else { return RecapPeriod(year: year - 1, month: nil) }
        return month == 1 ? RecapPeriod(year: year - 1, month: 12) : RecapPeriod(year: year, month: month - 1)
    }

    /// 한 해의 열두 달. 달이면 자신만.
    public var months: [RecapPeriod] {
        month == nil ? (1...12).map { RecapPeriod(year: year, month: $0) } : [self]
    }

    public func contains(_ date: String) -> Bool { date.hasPrefix(id) }
}

/// 자주 만난 사람. 같은 이름이라도 맡은 일이 다르면 따로 센다.
public struct RecapPerson: Hashable, Sendable {
    public enum Role: String, Sendable {
        case director = "감독", author = "저자", developer = "개발사", cast = "출연"
    }

    public let name: String
    public let role: Role
}

public struct RecapCount<Item: Hashable & Sendable>: Equatable, Sendable, Identifiable {
    public let item: Item
    public let count: Int

    public var id: Item { item }
}

/// 달력의 하루나 한 해의 한 달. records는 별점이 높은 것부터이고 작품이 겹치지 않는다.
public struct RecapSlot: Equatable, Sendable, Identifiable {
    /// 며칠 또는 몇 월.
    public let number: Int
    public let records: [ArchiveRecord]

    public var id: Int { number }
}

public struct Recap: Equatable, Sendable {
    public let period: RecapPeriod
    /// 이 기간의 기록을 최근순으로.
    public let records: [ArchiveRecord]
    /// 작품마다 하나씩, 최근순으로.
    public let works: [ArchiveRecord]
    /// 별점을 매긴 작품을 높은 것부터. 여러 번 봤으면 가장 높게 매긴 기록이다.
    public let rated: [ArchiveRecord]
    /// 바로 앞 기간보다 늘어난 작품 수. 앞 기간에 기록이 없으면 nil.
    /// 아직 끝나지 않은 기간은 앞 기간의 같은 날까지와 견준다.
    public let change: Int?
    /// 아직 끝나지 않은 기간인지.
    public let isOngoing: Bool
    /// 한 달이면 날마다, 한 해면 달마다 한 칸.
    public let slots: [RecapSlot]
    /// 한 달의 달력에서 1일 앞에 비는 칸의 수.
    public let leadingBlanks: Int
    /// 카테고리마다 작품 수. 많은 것부터.
    public let categories: [RecapCount<String>]
    /// 장르마다 작품 수. 많은 것부터.
    public let genres: [RecapCount<String>]
    /// 두 작품 이상에서 만난 사람. 많은 것부터.
    public let people: [RecapCount<RecapPerson>]
    /// 명대사나 감상평을 남긴 기록. 별점이 높은 것부터.
    public let words: [ArchiveRecord]

    /// all은 모든 기록.
    public init(_ period: RecapPeriod, from all: [ArchiveRecord], today: String = CalendarDate.today()) {
        self.period = period
        records = all.filter { $0.watchedDate.map(period.contains) ?? false }.sorted(by: .recent)
        works = records.uniqueWorks()
        let ranked = records.sorted(by: .rating)
        rated = ranked.uniqueWorks().filter { $0.rating > 0 }
        isOngoing = period.contains(today)

        let previous = period.previous
        let cutoff = isOngoing ? today.dropFirst(period.id.count) : "~"
        let before = all.filter { record in
            record.watchedDate.map { previous.contains($0) && $0.dropFirst(previous.id.count) <= cutoff } ?? false
        }
        change = before.isEmpty ? nil : works.count - before.uniqueWorks().count

        // 'YYYY-MM-DD'에서 달이나 날의 두 글자.
        let start = period.id.count + 1
        let grouped = Dictionary(grouping: ranked) { Int(($0.watchedDate ?? "").dropFirst(start).prefix(2)) ?? 0 }
        let count = period.month.map { CalendarDate.dayCount(period.year, $0) } ?? 12
        slots = (1...count).map { RecapSlot(number: $0, records: (grouped[$0] ?? []).uniqueWorks()) }
        leadingBlanks = period.month.map { CalendarDate.leadingBlanks(period.year, $0) } ?? 0

        categories = Self.tally(works.map { [$0.categoryId] })
        genres = Self.tally(works.map { $0.movieMetadata?.genres ?? [] })
        people = Self.tally(works.map(Self.people)).filter { $0.count > 1 }
        words = ranked.filter { $0.notes?.quote != nil || $0.notes?.review != nil }
    }

    /// 별점을 매긴 기록의 평균. 없으면 nil.
    public var average: Double? { records.meanRating }

    /// 0.5점부터 5점까지 별점마다 기록 수. 별점을 매기지 않은 기록은 뺀다.
    public var ratings: [(rating: Double, count: Int)] {
        (1...10).map { step in
            let rating = Double(step) / 2
            return (rating, records.count { $0.rating == rating })
        }
    }

    /// 영화를 본 시간(분). 중단한 영화는 어디까지 봤는지 알 수 없어 뺀다. 시리즈는 회차가 전체의 것인지 본 시즌의 것인지 알 수 없어 넣지 않는다.
    public var movieMinutes: Int { records.movieMinutes }

    /// 다 읽은 책의 쪽수.
    public var pages: Int { records.pages }

    /// 작품이 가장 많은 칸. 하나도 없으면 nil이고, 같으면 앞선 칸이다.
    public var busiest: RecapSlot? {
        slots.reduce(nil) { best, slot in slot.records.count > (best?.records.count ?? 0) ? slot : best }
    }

    /// 표지로 세울 작품. 별점이 높은 것부터 놓고, 모자라면 최근 작품으로 채운다.
    public var covers: [ArchiveRecord] { Array((rated + works).uniqueWorks().prefix(3)) }

    private static func people(of record: ArchiveRecord) -> [RecapPerson] {
        let metadata = record.movieMetadata
        let names: [(RecapPerson.Role, [String]?)] = [
            (.director, metadata?.directors), (.author, metadata?.authors), (.developer, metadata?.developers), (.cast, metadata?.cast),
        ]
        return names.flatMap { role, names in (names ?? []).map { RecapPerson(name: $0, role: role) } }
    }

    /// 작품마다 한 번씩 센다. 수가 같으면 먼저 나온 것이 앞선다.
    private static func tally<Item>(_ works: [[Item]]) -> [RecapCount<Item>] {
        var counts: [Item: Int] = [:]
        var order: [Item] = []
        for items in works {
            for item in Set(items) { counts[item, default: 0] += 1 }
            for item in items where !order.contains(item) { order.append(item) }
        }
        return order.enumerated().sorted { a, b in
            let (countA, countB) = (counts[a.element]!, counts[b.element]!)
            return countA != countB ? countA > countB : a.offset < b.offset
        }.map { RecapCount(item: $0.element, count: counts[$0.element]!) }
    }
}

extension Int {
    /// 분을 '2시간 5분'으로.
    public var durationText: String {
        let (hours, rest) = (self / 60, self % 60)
        return [hours > 0 ? "\(hours.formatted())시간" : nil, rest > 0 ? "\(rest)분" : nil].compactMap(\.self).joined(separator: " ")
    }
}

extension [ArchiveRecord] {
    var movieMinutes: Int {
        filter { $0.movie?.mediaType == .movie && $0.period.status == .done }.compactMap { $0.movieMetadata?.runtime.value }.reduce(0, +)
    }

    var pages: Int {
        filter { $0.movie?.mediaType == .book && $0.period.status == .done }.compactMap { $0.movieMetadata?.pages.value }.reduce(0, +)
    }

    /// 기록이 있는 기간을 이른 것부터. 이번 달과 올해는 기록이 없어도 넣는다.
    public func recapPeriods(_ span: RecapSpan, today: String = CalendarDate.today()) -> [RecapPeriod] {
        Set(compactMap(\.watchedDate).map { RecapPeriod(span, containing: $0) } + [RecapPeriod(span, containing: today)]).sorted()
    }

    /// 홈에 내걸 기간. 새 달의 첫 주와 새해의 첫 두 주에는 막 끝난 기간을 돌아본다.
    /// 그 기간에 기록이 없으면 기록이 있는 가장 가까운 지난 기간을 고른다.
    public func featuredRecap(_ span: RecapSpan, today: String = CalendarDate.today()) -> RecapPeriod? {
        let current = RecapPeriod(span, containing: today)
        let isFresh = span == .month ? today.suffix(2) <= "07" : today.dropFirst(5) <= "01-14"
        let filled = Set(compactMap(\.watchedDate).map { RecapPeriod(span, containing: $0) }).filter { $0 <= current }.sorted()
        return filled.last { !isFresh || $0 < current } ?? filled.last
    }
}

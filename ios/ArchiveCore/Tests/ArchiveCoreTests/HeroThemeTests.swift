import Testing
@testable import ArchiveCore

@Suite struct HeroThemeTests {
    private let today = "2026-12-30"

    private func ids(_ records: [ArchiveRecord], _ theme: HeroTheme) -> Set<String> {
        Set(records.heroWorks(theme, count: 12, today: today).map(\.id))
    }

    @Test func 별점은_작품의_평균으로_고른다() {
        let records = [
            record("a", title: "가", rating: 5), record("b1", title: "나", rating: 5), record("b2", title: "나", rating: 2),
            record("c", title: "다", rating: 4), record("d", title: "라"),
        ]
        #expect(ids(records, .favorites) == ["a", "c"])
    }

    @Test func 오래전에_본_작품은_마지막으로_본_날이_오래된_쪽에서_고른다() {
        let months = (1...12).map { record("m\($0)", title: "작품 \($0)", date: "2026-\($0 < 10 ? "0" : "")\($0)-01") }
        #expect(ids(months, .longAgo) == ["m1", "m2", "m3", "m4"])
        // 다시 본 작품은 빠지고, 날짜 없는 기록은 세지 않는다.
        let again = months + [record("again", title: "작품 1", date: "2026-12-20"), record("none", title: "날짜 없음")]
        #expect(ids(again, .longAgo) == ["m2", "m3", "m4", "m5"])
        // 기록이 적어도 30일이 지난 작품만 나온다.
        #expect(ids([months[9], months[10], record("new", title: "새", date: "2026-12-01")], .longAgo) == ["m10", "m11"])
    }

    @Test(arguments: [
        ("2025-12-30", "2026-12-30", true), ("2025-12-23", "2026-12-30", true), ("2025-12-22", "2026-12-30", false),
        ("2026-12-29", "2026-12-30", false), ("2025-01-04", "2026-12-30", true), ("2024-12-28", "2026-01-02", true),
        ("2024-02-29", "2025-03-01", true), ("2025-06-30", "2026-12-30", false),
    ])
    func 이맘때는_지난_해들의_앞뒤_7일이다(date: String, today: String, expected: Bool) {
        #expect(CalendarDate.isThisTime(date, today: today) == expected)
    }

    @Test func 알아서_바꾸면_지난번과_다른_주제를_뽑는다() {
        let records = ["가", "나", "다"].map { record($0, title: $0, rating: 5, date: "2026-12-01") }
        // 오래됐거나 이맘때 본 작품은 없다.
        let picked = { (last: HeroTheme?) in Set((0..<200).map { _ in records.heroTheme(chosen: nil, last: last, today: today) }) }
        #expect(picked(nil) == [.newest, .favorites, .random])
        #expect(picked(.newest) == [.favorites, .random])
        #expect(records.prefix(2).map(\.self).heroTheme(chosen: nil, last: .newest, today: today) == .newest)
    }

    @Test func 고른_주제에_맞는_작품이_없으면_무작위로_꺼낸다() {
        let records = [record("a", rating: 5)]
        #expect(records.heroTheme(chosen: .favorites, last: .favorites, today: today) == .favorites)
        #expect(records.heroTheme(chosen: .longAgo, last: nil, today: today) == .random)
    }
}

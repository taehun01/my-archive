import Testing
@testable import ArchiveCore

@Suite struct RecapTests {
    private let december = RecapPeriod(.month, containing: "2026-12-01")
    private let year = RecapPeriod(.year, containing: "2026-12-01")

    @Test func 기간의_이름과_앞_기간() {
        #expect(december.title == "2026년 12월" && december.shortTitle == "12월")
        #expect(year.title == "2026년" && year.shortTitle == "2026년")
        #expect(december.previous.id == "2026-11" && year.previous.id == "2025")
        #expect(RecapPeriod(.month, containing: "2026-01-31").previous.id == "2025-12")
        #expect(year.months.map(\.id).first == "2026-01" && year.months.last == december)
    }

    @Test func 그_기간의_기록만_모으고_작품을_묶는다() {
        let recap = Recap(december, from: [
            record("a1", title: "가", rating: 3, date: "2026-12-01"), record("a2", title: "가", rating: 5, date: "2026-12-31"),
            record("b", title: "나", rating: 4, date: "2026-12-10"), record("c", title: "다", date: "2026-12-20"),
            record("old", title: "라", rating: 5, date: "2026-11-30"), record("none", title: "마", rating: 5),
        ], today: "2027-02-01")
        #expect(recap.records.map(\.id) == ["a2", "c", "b", "a1"])
        #expect(recap.works.map(\.id) == ["a2", "c", "b"])
        #expect(recap.rated.map(\.id) == ["a2", "b"])
        #expect(recap.covers.map(\.id) == ["a2", "b", "c"])
        #expect(recap.average == 4)
        #expect(recap.ratings.filter { $0.count > 0 }.map(\.rating) == [3, 4, 5])
    }

    @Test func 끝나지_않은_기간은_앞_기간의_같은_날까지와_견준다() {
        let records = [
            record("a", title: "가", date: "2026-12-03"), record("b", title: "나", date: "2026-11-05"),
            record("c", title: "다", date: "2026-11-10"), record("d", title: "라", date: "2026-11-30"),
        ]
        let ongoing = Recap(december, from: records, today: "2026-12-05")
        #expect(ongoing.isOngoing && ongoing.change == 0)
        let finished = Recap(december, from: records, today: "2027-01-01")
        #expect(!finished.isOngoing && finished.change == -2)
        #expect(Recap(year, from: records, today: "2026-12-05").change == nil)
    }

    @Test func 달력은_날마다_한_해는_달마다_한_칸이다() {
        let records = [
            record("a", title: "가", rating: 3, date: "2026-12-24"), record("b", title: "나", rating: 5, date: "2026-12-24"),
            record("c", title: "다", date: "2026-02-28"),
        ]
        let month = Recap(december, from: records, today: "2026-12-29")
        #expect(month.slots.count == 31 && month.leadingBlanks == 2)
        #expect(month.slots[23].records.map(\.id) == ["b", "a"])
        #expect(month.busiest?.number == 24)
        let whole = Recap(year, from: records, today: "2026-12-29")
        #expect(whole.slots.map(\.records.count) == [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2])
        #expect(Recap(RecapPeriod(.month, containing: "2028-02-01"), from: [], today: "2026-12-29").slots.count == 29)
        #expect(Recap(year, from: [], today: "2026-12-29").busiest == nil)
    }

    @Test func 취향은_작품마다_한_번씩_센다() {
        func film(_ id: String, title: String, genres: [String], directors: [String], cast: [String] = []) -> ArchiveRecord {
            var record = record(id, title: title, date: "2026-12-10", movie: WorkReference(mediaType: .movie, tmdbId: Int(id)))
            var metadata = WorkMetadata()
            metadata.genres = genres
            metadata.directors = directors
            metadata.cast = cast
            metadata.runtime = .value(100)
            record.movieMetadata = metadata
            return record
        }
        var again = film("1", title: "괴물", genres: ["SF"], directors: ["봉준호"])
        again = ArchiveRecord(id: "again", categoryId: "movie", title: again.title, watchedDate: "2026-12-11", createdAt: "x",
                              movie: again.movie, movieMetadata: again.movieMetadata)
        let recap = Recap(december, from: [
            film("1", title: "괴물", genres: ["SF"], directors: ["봉준호"], cast: ["송강호"]), again,
            film("2", title: "기생충", genres: ["드라마"], directors: ["봉준호"], cast: ["송강호"]),
            film("3", title: "밀양", genres: ["드라마"], directors: ["이창동"]),
        ], today: "2026-12-29")
        #expect(recap.genres.map(\.item) == ["드라마", "SF"] && recap.genres.map(\.count) == [2, 1])
        #expect(recap.people.first?.item == RecapPerson(name: "봉준호", role: .director) && recap.people.first?.count == 2)
        #expect(!recap.people.contains { $0.item.name == "이창동" })
        #expect(recap.categories == [RecapCount(item: "movie", count: 3)])
        // 다시 본 영화의 시간도 더한다.
        #expect(recap.movieMinutes == 400)
    }

    @Test func 고를_수_있는_기간에는_이번_달과_올해가_늘_있다() {
        let records = [record("a", date: "2025-03-01"), record("b", date: "2026-10-01"), record("c", date: "2026-10-09"), record("d")]
        #expect(records.recapPeriods(.month, today: "2026-12-29").map(\.id) == ["2025-03", "2026-10", "2026-12"])
        #expect(records.recapPeriods(.year, today: "2027-01-01").map(\.id) == ["2025", "2026", "2027"])
    }

    @Test(arguments: [
        (RecapSpan.month, "2026-12-29", "2026-12"), (.month, "2027-01-07", "2026-12"), (.month, "2027-01-08", "2027-01"),
        (.year, "2027-01-14", "2026"), (.year, "2027-01-15", "2027"), (.month, "2027-03-20", "2027-01"),
    ])
    func 새_달과_새해_초에는_막_끝난_기간을_내건다(span: RecapSpan, today: String, expected: String) {
        let records = [record("a", date: "2026-12-29"), record("b", date: "2027-01-03")]
        #expect(records.featuredRecap(span, today: today)?.id == expected)
    }

    @Test func 막_끝난_기간이_비었으면_이번_기간을_내건다() {
        #expect([record("a", date: "2026-12-02")].featuredRecap(.month, today: "2026-12-03")?.id == "2026-12")
        #expect([record("a")].featuredRecap(.month, today: "2026-12-03") == nil)
    }
}
